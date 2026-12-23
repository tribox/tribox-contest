/**
 * import-scrambles.js
 *
 * TNoodle で生成できない競技のスクランブルを、テキストファイルからシーズン単位で投入する。
 * create-season.js でシーズンを作成した後に実行すること。
 * (先に実行すると create-season.js が他の競技のスクランブルを生成しなくなる)
 *
 * ファイルは 1 行に 1 スクランブル。シーズン内のコンテストを contestId 昇順に並べ、
 * 先頭から試技数ずつ割り当てる。行数は「節数 × 試技数」と一致しなければならない。
 *
 * Usage:
 *   node import-scrambles.js efto 20271 fto.txt           # dry-run
 *   node import-scrambles.js efto 20271 fto.txt --apply   # 書き込み
 *   node import-scrambles.js efto 20271 --check           # 未投入のコンテストを一覧
 */

var fs = require('fs');

var contestRef = require('./contestref.js').ref;

var MOVE = "(?:BR|BL|U|F|R|L|B|D)'?";
var ScramblePatterns = {
    'efto': new RegExp('^' + MOVE + '(?: ' + MOVE + ')*$')
};

var usage = function() {
    console.error('Usage: node import-scrambles.js <eventId> <season> <file> [--apply]');
    console.error('       node import-scrambles.js <eventId> <season> --check');
    process.exit(1);
};

var fail = function(message) {
    console.error('Error: ' + message);
    process.exit(1);
};

var readScrambles = function(file, pattern) {
    var text = fs.readFileSync(file, 'utf8');
    if (text.charCodeAt(0) === 0xFEFF) {
        text = text.slice(1);
    }
    var lines = text.split('\n').map(function(line) {
        return line.replace(/\r$/, '');
    });
    if (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
    }
    lines.forEach(function(line, i) {
        if (!pattern.test(line)) {
            fail('line ' + (i + 1) + ': invalid scramble: ' + JSON.stringify(line));
        }
    });
    return lines;
};

var getSeasonContestIds = function(contests, year, season, eventId) {
    var ids = Object.keys(contests || {}).filter(function(cid) {
        var c = contests[cid];
        return c.year === year && c.season === season;
    }).sort();
    ids.forEach(function(cid) {
        var events = contests[cid].events || [];
        if (events.indexOf(eventId) === -1) {
            fail(cid + ' does not include ' + eventId);
        }
    });
    return ids;
};

var getExisting = function(contestIds, eventId) {
    return Promise.all(contestIds.map(function(cid) {
        return contestRef.child('scrambles').child(cid).child(eventId).once('value').then(function(snap) {
            return snap.exists();
        });
    }));
};

var main = async function() {
    var args = process.argv.slice(2);
    var eventId = args[0];
    var seasonArg = args[1];
    var checkOnly = false;
    var apply = false;
    var file = null;

    if (args.length === 3 && args[2] === '--check') {
        checkOnly = true;
    } else if (args.length === 3 || (args.length === 4 && args[3] === '--apply')) {
        file = args[2];
        apply = args.length === 4;
        if (file.indexOf('--') === 0) {
            usage();
        }
    } else {
        usage();
    }
    if (!/^[0-9]{4}(1|2)$/.test(seasonArg)) {
        usage();
    }
    var pattern = ScramblePatterns[eventId];
    if (!pattern) {
        fail('no scramble pattern defined for ' + eventId);
    }
    var year = parseInt(seasonArg.substr(0, 4));
    var season = parseInt(seasonArg.substr(4));

    var eventSnap = await contestRef.child('events').child(eventId).once('value');
    var event = eventSnap.val();
    if (!event || !Number.isInteger(event.attempts) || event.attempts <= 0) {
        fail('event not found or invalid attempts: ' + eventId);
    }

    var contestsSnap = await contestRef.child('contests').once('value');
    var contestIds = getSeasonContestIds(contestsSnap.val(), year, season, eventId);
    if (contestIds.length === 0) {
        fail('no contests found for season ' + seasonArg);
    }

    var existing = await getExisting(contestIds, eventId);

    if (checkOnly) {
        var missing = contestIds.filter(function(cid, i) { return !existing[i]; });
        console.log(contestIds.length + ' contests, ' + missing.length + ' missing ' + eventId + ' scrambles');
        missing.forEach(function(cid) { console.log('  ' + cid); });
        process.exit(missing.length === 0 ? 0 : 2);
    }

    var already = contestIds.filter(function(cid, i) { return existing[i]; });
    if (already.length > 0) {
        fail(eventId + ' scrambles already exist: ' + already.join(', '));
    }

    var scrambles = readScrambles(file, pattern);
    var required = contestIds.length * event.attempts;
    if (scrambles.length !== required) {
        fail('expected ' + required + ' scrambles (' + contestIds.length + ' contests x ' + event.attempts + '), got ' + scrambles.length);
    }

    var updates = {};
    contestIds.forEach(function(cid, i) {
        updates['scrambles/' + cid + '/' + eventId] = scrambles.slice(i * event.attempts, (i + 1) * event.attempts);
    });

    contestIds.forEach(function(cid) {
        console.log(cid);
        updates['scrambles/' + cid + '/' + eventId].forEach(function(s, j) {
            console.log('  ' + (j + 1) + '. ' + s);
        });
    });

    if (!apply) {
        console.log('Dry-run: nothing written. Re-run with --apply to write.');
        process.exit(0);
    }

    await contestRef.update(updates);
    console.log('Imported ' + scrambles.length + ' scrambles into ' + contestIds.length + ' contests.');
    process.exit(0);
};

main().catch(function(err) {
    console.error(err);
    process.exit(1);
});
