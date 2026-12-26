/**
 * add-fto.js
 *
 * イベントに FTO を追加する。
 * スクランブルは TNoodle で生成できないため、create-season.js の後に import-scrambles.js で投入する。
 */

var contestRef = require('./contestref.js').ref;

var updateEvents = function() {
    contestRef.child('events').child('efto').set({
        'attempts': 5,
        'format': 'time',
        'hasInspection': true,
        'method': 'average',
        'name': 'FTO',
        'scramblePuzzle': 'fto'
    }, function(error) {
        if (error) {
            console.error(error);
            process.exit(1);
        } else {
            // WCA の並びに合わせて Clock (110) と Megaminx (120) の間に置く
            contestRef.child('events').child('efto').setPriority(115, function(error) {
                if (error) {
                    console.error(error);
                    process.exit(1);
                } else {
                    process.exit(0);
                }
            });
        }
    });
}

var main = function() {
    contestRef.child('events').once('value', function(snap) {
        var Events = snap.exportVal();
        console.dir(Events);

        updateEvents();
    });
};

main();
