/**
 * seed-dev.js
 *
 * 検証環境 (tribox-contest-dev) に動作確認用のデータを入れる。本番には接続できない。
 *
 *   node contestmanager/seed-dev.js            書き込む内容の件数だけを表示する
 *   node contestmanager/seed-dev.js --write    書き込む
 *   node contestmanager/seed-dev.js --clean    シードユーザーとその記録の件数だけを表示する
 *   node contestmanager/seed-dev.js --clean --write    シードユーザーとその記録を削除する
 *   --key=<path>    サービスアカウントの秘密鍵 (既定は secret/serviceAccountKey.dev.json)
 *
 * 環境変数 SEED_EMAIL と SEED_PASSWORD (12文字以上) を渡すと、シードユーザーでログインできるようにする。
 * SEED_EMAIL が foo@example.com なら、foo+seed01@example.com から順に割り当てる。
 *
 * シードユーザー以外の記録がある節・種目には書き込まない。
 * 足りない節とスクランブルは作るが、既存のものは上書きしない。これらは --clean でも残る。
 */

var path = require('path');

var PROJECT_ID = 'tribox-contest-dev';
var WEEK = 7 * 24 * 60 * 60 * 1000;
var DUMMY_UID = 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx';
var BF_BO5_FROM = 2027101;

var SP = { 1: 20, 2: 15, 3: 12, 4: 10, 5: 8, 6: 7, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

var DEFAULT_EVENTS = ['e333', 'e222', 'e444', 'e555', 'e666', 'e777', 'e333bf', 'e333fm', 'e333oh',
    'eminx', 'epyram', 'eskewb', 'esq1', 'eclock'];

// speed: 速さの倍率 (小さいほど速い)、rate: 参加率
var USERS = [
    { name: 'テスト いちご', organization: 'シード大学', speed: 1.0, rate: 0.95 },
    { name: 'テスト みかん', organization: 'シード高校', speed: 1.1, rate: 0.9 },
    { name: 'テスト りんご', organization: '', speed: 1.25, rate: 0.85 },
    { name: 'Test Grape', organization: 'Seed Cubing Club', speed: 1.4, rate: 0.8 },
    { name: 'テスト もも', organization: 'シード中学校', speed: 1.6, rate: 0.8 },
    { name: 'テスト なし', organization: '', speed: 1.8, rate: 0.7 },
    { name: 'Test Lemon', organization: '', speed: 2.1, rate: 0.7 },
    { name: 'テスト とても長い表示名の表示確認用ユーザーのパイナップル', organization: '所属もとても長いシードユーザーの表示確認用サークル', speed: 2.5, rate: 0.6 },
    { name: 'テスト すいか', organization: 'シード小学校', speed: 3.0, rate: 0.5 },
    { name: 'テスト メロン', organization: '', speed: 4.0, rate: 0.35 },
    { name: 'テスト さくらんぼ', organization: 'シード大学', speed: 1.05, rate: 0.95 },
    { name: 'テスト ぶどう', organization: '', speed: 1.15, rate: 0.9 },
    { name: 'Test Peach', organization: 'Seed Cubing Club', speed: 1.2, rate: 0.9 },
    { name: 'テスト キウイ', organization: 'シード高校', speed: 1.3, rate: 0.85 },
    { name: 'テスト バナナ', organization: '', speed: 1.35, rate: 0.85 },
    { name: 'テスト マンゴー', organization: 'シード大学', speed: 1.45, rate: 0.85 },
    { name: 'Test Orange', organization: '', speed: 1.5, rate: 0.8 },
    { name: 'テスト ゆず', organization: 'シード高校', speed: 1.55, rate: 0.8 },
    { name: 'テスト かき', organization: '', speed: 1.7, rate: 0.8 },
    { name: 'テスト びわ', organization: 'シード中学校', speed: 1.75, rate: 0.75 },
    { name: 'Test Cherry', organization: 'Seed Cubing Club', speed: 1.9, rate: 0.75 },
    { name: 'テスト すもも', organization: '', speed: 2.0, rate: 0.75 },
    { name: 'テスト あんず', organization: 'シード小学校', speed: 2.2, rate: 0.7 },
    { name: 'テスト いちじく', organization: '', speed: 2.3, rate: 0.7 },
    { name: 'Test Lime', organization: '', speed: 2.4, rate: 0.65 },
    { name: 'テスト ざくろ', organization: 'シード中学校', speed: 2.6, rate: 0.65 },
    { name: 'テスト ライチ', organization: '', speed: 2.8, rate: 0.6 },
    { name: 'テスト かりん', organization: 'シード小学校', speed: 3.2, rate: 0.55 },
    { name: 'Test Berry', organization: '', speed: 3.5, rate: 0.5 },
    { name: 'テスト ココナッツ', organization: '', speed: 5.0, rate: 0.4 }
].map(function(u, i) {
    var no = ('0' + (i + 1)).slice(-2);
    return Object.assign({ uid: 'seed-user-' + no, username: 'seed_user' + no }, u);
});
var SEED_UIDS = USERS.map(function(u) { return u.uid; });

// speed が 1.0 のユーザーのおおよそのタイム (秒)
var BASE_TIMES = {
    e333: 8, e222: 2.5, e444: 32, e555: 58, e666: 110, e777: 165, e333bf: 40, e333oh: 14,
    eminx: 55, epyram: 3.5, eskewb: 3.8, esq1: 11, eclock: 6, e444bf: 240, e555bf: 500, efto: 30
};

var PUZZLE_TYPES = { '333oh': '333', '333bf': '333', '333fm': '333', '444bf': '444', '555bf': '555' };


// 同じキーからは毎回同じ乱数列を作る
var createRandom = function(key) {
    var h = 2166136261;
    for (var i = 0; i < key.length; i++) {
        h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    }
    return function() {
        h = (h + 0x6D2B79F5) | 0;
        var t = Math.imul(h ^ (h >>> 15), 1 | h);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

var pick = function(random, arr) {
    return arr[Math.floor(random() * arr.length)];
};

var range = function(n) {
    return Array.from({ length: n }, function(_, i) { return i; });
};

var round3 = function(n) {
    return Math.round(n * 1000) / 1000;
};


// ================================================================
// 節

var seasonStart = function(year, season) {
    var t = Date.UTC(year, season === 1 ? 0 : 6, 1, 12);
    while (new Date(t).getUTCDay() !== 0) {
        t += WEEK / 7;
    }
    return t;
};

// 指定時刻に開催中の節
var contestAt = function(time) {
    var d = new Date(time);
    var year = d.getUTCFullYear();
    var season = d.getUTCMonth() < 6 ? 1 : 2;
    var start = seasonStart(year, season);
    if (time < start) {
        if (season === 1) {
            year--;
            season = 2;
        } else {
            season = 1;
        }
        start = seasonStart(year, season);
    }
    var number = Math.floor((time - start) / WEEK) + 1;
    var beginAt = start + (number - 1) * WEEK;
    return {
        contestId: parseInt('' + year + season + ('0' + number).slice(-2), 10),
        beginAt: beginAt,
        endAt: beginAt + WEEK,
        contestName: 'TORIBO Contest ' + year + ' ' + (season === 1 ? '前半期' : '後半期') + ' 第' + number + '節',
        year: year,
        season: season,
        number: number
    };
};

// 直前の節が属するシーズンの第1節から、開催中の節まで
var targetContests = function(now) {
    var current = contestAt(now);
    var last = contestAt(current.beginAt - 1);
    var list = [];
    for (var t = seasonStart(last.year, last.season); t <= current.beginAt; t += WEEK) {
        list.push(contestAt(t));
    }
    return list;
};


// ================================================================
// スクランブル (ランダムムーブ)

var AXES = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };

var cubeScramble = function(random, length, moves) {
    var res = [], prevAxis = -1;
    while (res.length < length) {
        var move = pick(random, moves);
        var axis = AXES[move.replace(/[0-9w]/g, '')];
        if (axis === prevAxis) {
            continue;
        }
        prevAxis = axis;
        res.push(move + pick(random, ['', "'", '2']));
    }
    return res.join(' ');
};

var FACES = ['U', 'D', 'R', 'L', 'F', 'B'];
var WIDE3 = ['Uw', 'Rw', 'Fw'];
var WIDE6 = ['Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw'];

var cornerScramble = function(random, length) {
    var res = [], prev = '';
    while (res.length < length) {
        var move = pick(random, ['U', 'L', 'R', 'B']);
        if (move !== prev) {
            prev = move;
            res.push(move + pick(random, ['', "'"]));
        }
    }
    return res.join(' ');
};

var signed = function(random) {
    return pick(random, range(6)) + pick(random, ['+', '-']);
};

var createScramble = function(random, puzzle) {
    switch (puzzle) {
        case '222': return cubeScramble(random, 11, ['U', 'R', 'F']);
        case '444': return cubeScramble(random, 44, FACES.concat(WIDE3));
        case '555': return cubeScramble(random, 60, FACES.concat(WIDE6));
        case '666': return cubeScramble(random, 80, FACES.concat(WIDE6, ['3Uw', '3Rw', '3Fw']));
        case '777': return cubeScramble(random, 100, FACES.concat(WIDE6, WIDE6.map(function(m) { return '3' + m; })));
        case 'pyram': return cornerScramble(random, 9) + ' ' + ['u', 'l', 'r', 'b'].map(function(m) {
            return m + pick(random, ['', "'"]);
        }).join(' ');
        case 'skewb': return cornerScramble(random, 9);
        case 'minx': return range(7).map(function() {
            return range(10).map(function(i) {
                return (i % 2 === 0 ? 'R' : 'D') + pick(random, ['++', '--']);
            }).join(' ') + ' ' + pick(random, ['U', "U'"]);
        }).join('\n');
        // (1,0) のあとは 90 度単位で回すので、必ずスライスできる
        case 'sq1': return '(1,0) / ' + range(11).map(function() {
            return pick(random, ['(3,0)', '(0,3)', '(3,3)', '(-3,0)', '(0,-3)', '(-3,3)', '(6,3)', '(3,-3)']);
        }).join(' / ');
        case 'clock': return ['UR', 'DR', 'DL', 'UL', 'U', 'R', 'D', 'L', 'ALL'].map(function(m) {
            return m + signed(random);
        }).join(' ') + ' y2 ' + ['U', 'R', 'D', 'L', 'ALL'].map(function(m) {
            return m + signed(random);
        }).join(' ');
        case '333':
        case '333ni':
        case '333fm': return cubeScramble(random, 20, FACES);
        default: return null;
    }
};

var createScrambles = function(random, event, attempts) {
    var list = range(attempts).map(function() { return createScramble(random, event.scramblePuzzle); });
    return list[0] === null ? null : list;
};


// ================================================================
// 記録

var attemptsOf = function(event, eid, contestId) {
    return eid === 'e333bf' && contestId < BF_BO5_FROM ? Math.min(3, event.attempts) : event.attempts;
};

var timeOf = function(d) {
    if (d.condition === 'DNF') {
        return Infinity;
    }
    return d.condition === '+2' ? d.record + 2 : d.record;
};

// collect-results.js の calcResult と同じ結果を返す
var calcResult = function(event, details) {
    var times = details.map(timeOf);
    var ok = times.filter(isFinite);
    var best = ok.length ? times.indexOf(Math.min.apply(null, ok)) : 0;
    var dnf = event.format === 'number' ? 9999 : 9999.999;

    if (event.method === 'best') {
        return ok.length
            ? { record: times[best], best: best, condition: 'OK' }
            : { record: dnf, best: best, condition: 'DNF' };
    }

    var allowedDNF = event.method === 'average' ? 1 : 0;
    var countDNF = times.length - ok.length;
    var worst = countDNF ? times.lastIndexOf(Infinity) : times.indexOf(Math.max.apply(null, ok));
    if (allowedDNF < countDNF) {
        return { record: dnf, best: best, worst: worst, condition: 'DNF' };
    }
    var counted = ok.slice();
    if (event.method === 'average') {
        var sorted = ok.slice().sort(function(a, b) { return a - b; });
        counted = countDNF ? sorted.slice(1) : sorted.slice(1, -1);
    }
    var sum = counted.reduce(function(a, b) { return a + b; }, 0);
    return { record: round3(sum / counted.length), best: best, worst: worst, condition: 'OK' };
};

// contestconfirm.html の優先度と同じ形
var toFixedForPriority = function(n) {
    var parts = String(n).split('.');
    return ('000' + parts[0]).slice(-3) + ((parts[1] || '') + '000').slice(0, 3);
};

// スクランブルの逆手順に打ち消し合う手を足した、正しい解答
var createSolution = function(scramble, extraPairs) {
    var moves = scramble.trim().split(/\s+/).reverse().map(function(m) {
        if (m.slice(-1) === '2') {
            return m;
        }
        return m.slice(-1) === "'" ? m.slice(0, -1) : m + "'";
    });
    range(extraPairs).forEach(function() {
        moves.push('U', "U'");
    });
    return moves;
};

var createDetails = function(random, user, event, eid, attempts, progress, scrambles) {
    if (eid === 'e333fm') {
        if (random() < 0.08) {
            return [{ record: 9999, condition: 'DNF', solution: 'R U F', note: 'シードデータ' }];
        }
        var solution = createSolution(scrambles[0], Math.floor((user.speed - 1) * 4 + random() * 4));
        return [{ record: solution.length, condition: 'OK', solution: solution.join(' '), note: 'シードデータ' }];
    }
    var dnfRate = eid.slice(-2) === 'bf' ? 0.4 : 0.04;
    var center = (BASE_TIMES[eid] || 30) * user.speed * (1.12 - 0.12 * progress);
    return range(attempts).map(function() {
        var r = random();
        return {
            record: round3(center * (0.85 + (random() + random()) * 0.17)),
            condition: r < dnfRate ? 'DNF' : (r < dnfRate + 0.04 ? '+2' : 'OK')
        };
    });
};

var createPuzzle = function(random, user, eid, catalog) {
    var type = eid.slice(1);
    type = PUZZLE_TYPES[type] || type;
    var options = catalog.filter(function(o) { return (o.f & 1) && o.e.indexOf(type) !== -1; });
    if (!options.length || random() < 0.05) {
        return { type: 'unknown' };
    }
    var favorite = createRandom(user.uid + type);
    var option = random() < 0.85 ? pick(favorite, options.slice(0, 15)) : pick(random, options);
    return { type: 'database', product: Number(option.id) };
};

var isRealResult = function(uid, result) {
    return SEED_UIDS.indexOf(uid) === -1 && !result._dummy;
};

// 順位とシーズンポイント (collect-results.js と同じ付け方)
var setPlaces = function(results) {
    var entries = Object.keys(results).map(function(uid) { return results[uid]; });
    entries.sort(function(a, b) { return a['.priority'] < b['.priority'] ? -1 : (a['.priority'] > b['.priority'] ? 1 : 0); });
    var finished = entries.filter(function(r) { return r.result.condition === 'OK'; });
    finished.forEach(function(r, i) {
        var prev = finished[i - 1];
        r.place = prev && prev['.priority'] === r['.priority'] ? prev.place : i + 1;
        if (SP[r.place]) {
            r.seasonPoint = SP[r.place];
        }
    });
    entries.forEach(function(r) {
        if (r.result.condition === 'DNF') {
            r.place = finished.length + 1;
        }
    });
};


// ================================================================
// 書き込む内容

/**
 * state: { events, contests, usernames, scrambles: { cid: ... }, results: { cid: ... } }
 * 戻り値の updates は、ルートに対する複数パスの update の配列
 */
var buildPlan = function(state, now, catalog) {
    var targets = targetContests(now);
    var current = targets[targets.length - 1];
    var last = targets[targets.length - 2];
    var stats = { users: USERS.length, contestsCreated: 0, results: 0, skipped: [] };
    var updates = [];
    var lastUsedPuzzles = {};
    var contests = state.contests || {};

    USERS.forEach(function(u) {
        var used = (state.usernames || {})[u.username];
        if (used && used.uid !== u.uid) {
            throw new Error('ユーザ名が使用済みです: ' + u.username);
        }
        lastUsedPuzzles[u.uid] = {};
    });

    targets.forEach(function(base, index) {
        var cid = 'c' + base.contestId;
        var contest = contests[cid];
        var update = {};

        if (!contest) {
            contest = Object.assign({}, base, {
                events: DEFAULT_EVENTS.filter(function(eid) { return state.events[eid]; })
            });
            update['contests/' + cid] = contest;
            stats.contestsCreated++;
        }
        var ended = contest.endAt <= now;
        if (ended && !contest.resultsStatus) {
            if (update['contests/' + cid]) {
                contest.resultsStatus = 'public';
            } else {
                update['contests/' + cid + '/resultsStatus'] = 'public';
            }
        }

        var currentResults = state.results[cid] || {};
        var currentScrambles = state.scrambles[cid] || {};
        var eventIds = Object.keys(contest.events || {}).map(function(k) { return contest.events[k]; });

        eventIds.forEach(function(eid) {
            var event = state.events[eid];
            if (!event) {
                return;
            }
            var attempts = attemptsOf(event, eid, base.contestId);
            var scrambles = currentScrambles[eid];
            if (!scrambles) {
                scrambles = createScrambles(createRandom(cid + eid), event, attempts);
                if (scrambles) {
                    update['scrambles/' + cid + '/' + eid] = scrambles;
                }
            }

            var resultPath = 'results/' + cid + '/' + eid;
            var existing = currentResults[eid] || {};
            if (!Object.keys(existing).length) {
                update[resultPath + '/' + DUMMY_UID] = { _dummy: true };
            }
            if (Object.keys(existing).some(function(uid) { return isRealResult(uid, existing[uid]); })) {
                stats.skipped.push(cid + '/' + eid);
                return;
            }
            // 開催中の FMC は集計前の特別な形になるので入れない
            if (eid === 'e333fm' && (!ended || !scrambles)) {
                return;
            }

            var results = {};
            USERS.forEach(function(user) {
                var random = createRandom([cid, eid, user.uid].join('/'));
                if (user.rate * (ended ? 1 : 0.5) < random()) {
                    return;
                }
                var details = createDetails(random, user, event, eid, attempts, index / targets.length, scrambles);
                var result = calcResult(event, details);
                var puzzle = createPuzzle(random, user, eid, catalog);
                var beginAt = ended
                    ? contest.beginAt + Math.floor(random() * (WEEK - 2 * 60 * 60 * 1000))
                    : contest.beginAt + Math.floor(random() * (now - contest.beginAt) * 0.5);
                var endAt = beginAt + 30 * 60 * 1000;
                results[user.uid] = {
                    '.priority': toFixedForPriority(result.record) + '+' + toFixedForPriority(details[result.best].record),
                    beginAt: beginAt,
                    endAt: ended ? endAt : Math.min(endAt, now),
                    type: eid === 'e333fm' ? 'solution' : pick(random, ['timer', 'timer', 'form']),
                    details: details,
                    result: result,
                    puzzle: puzzle
                };
                lastUsedPuzzles[user.uid][eid] = puzzle;
            });
            if (ended) {
                setPlaces(results);
            }
            Object.keys(results).forEach(function(uid) {
                update[resultPath + '/' + uid] = results[uid];
                if (ended) {
                    update['userhistories/' + uid + '/' + cid + '/' + eid] = { hasCompeted: true };
                }
                stats.results++;
            });
        });
        updates.push(update);
    });

    var createdAt = targets[0].beginAt;
    var userUpdate = {};
    USERS.forEach(function(u) {
        var user = {
            createdAt: createdAt,
            username: u.username,
            displayname: u.name,
            organization: u.organization,
            bio: '動作確認用のシードユーザーです。',
            lastUsedPuzzles: lastUsedPuzzles[u.uid]
        };
        userUpdate['usernames/' + u.username] = { uid: u.uid, createdAt: createdAt };
        userUpdate['users/' + u.uid] = user;
        userUpdate['usersecrets/' + u.uid] = { loggedinAt: createdAt };
    });
    // 結果ページはユーザーが存在する前提なので、先に書き込む
    updates.unshift(userUpdate);
    updates.push({ inProgress: { contest: 'c' + current.contestId, lastContest: 'c' + last.contestId } });

    stats.from = 'c' + targets[0].contestId;
    stats.to = 'c' + current.contestId;
    return { updates: updates, stats: stats };
};

var buildCleanPlan = function(state) {
    var updates = [];
    var count = 0;
    Object.keys(state.results).forEach(function(cid) {
        var update = {};
        Object.keys(state.results[cid] || {}).forEach(function(eid) {
            SEED_UIDS.forEach(function(uid) {
                if ((state.results[cid][eid] || {})[uid]) {
                    update['results/' + cid + '/' + eid + '/' + uid] = null;
                    count++;
                }
            });
        });
        if (Object.keys(update).length) {
            updates.push(update);
        }
    });
    var userUpdate = {};
    USERS.forEach(function(u) {
        var username = (state.usernames || {})[u.username];
        if (username && username.uid === u.uid) {
            userUpdate['usernames/' + u.username] = null;
        }
        userUpdate['users/' + u.uid] = null;
        userUpdate['usersecrets/' + u.uid] = null;
        userUpdate['userhistories/' + u.uid] = null;
    });
    updates.push(userUpdate);
    return { updates: updates, stats: { users: USERS.length, results: count } };
};


// ================================================================
// ログイン用のアカウント (Firebase Authentication)

// 環境変数がどちらもなければ null
var createAccounts = function(email, password) {
    if (!email && !password) {
        return null;
    }
    if (!/^[^@\s+]+@[^@\s]+$/.test(email || '')) {
        throw new Error('SEED_EMAIL には + を含まないメールアドレスを指定してください。');
    }
    if ((password || '').length < 12) {
        throw new Error('SEED_PASSWORD は12文字以上にしてください。');
    }
    var parts = email.split('@');
    return USERS.map(function(u) {
        return {
            uid: u.uid,
            email: parts[0] + '+seed' + u.uid.slice(-2) + '@' + parts[1],
            password: password
        };
    });
};

var saveAccounts = async function(auth, accounts) {
    for (var account of accounts) {
        var props = { email: account.email, password: account.password };
        try {
            await auth.updateUser(account.uid, props);
        } catch (e) {
            if (e.code !== 'auth/user-not-found') {
                throw e;
            }
            await auth.createUser(Object.assign({ uid: account.uid }, props));
        }
    }
};

var deleteAccounts = async function(auth) {
    var res = await auth.deleteUsers(SEED_UIDS);
    if (res.failureCount) {
        throw new Error('ログイン用のアカウントを削除できませんでした: ' + res.failureCount + '件');
    }
};


// ================================================================

var connect = function(keyPath) {
    var serviceAccount;
    try {
        serviceAccount = require(path.resolve(keyPath));
    } catch (e) {
        throw new Error('秘密鍵を読み込めません。--key で場所を指定してください。');
    }
    if (serviceAccount.project_id !== PROJECT_ID) {
        throw new Error('秘密鍵が ' + PROJECT_ID + ' のものではないので中止します。');
    }
    var admin = require('firebase-admin');
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        databaseURL: 'https://' + PROJECT_ID + '.firebaseio.com'
    });
    return admin;
};

var main = async function() {
    var write = false, clean = false;
    var keyPath = path.join(__dirname, 'secret/serviceAccountKey.dev.json');
    process.argv.slice(2).forEach(function(arg) {
        if (arg === '--write') {
            write = true;
        } else if (arg === '--clean') {
            clean = true;
        } else if (/^--key=./.test(arg)) {
            keyPath = arg.slice('--key='.length);
        } else {
            throw new Error('不明なオプションです: ' + arg);
        }
    });

    var accounts = clean ? null : createAccounts(process.env.SEED_EMAIL, process.env.SEED_PASSWORD);
    var admin = connect(keyPath);
    var ref = admin.database().ref();
    var read = async function(p) {
        return (await ref.child(p).once('value')).val();
    };

    var now = Date.now();
    var state = {
        events: await read('events'),
        contests: await read('contests'),
        usernames: await read('usernames'),
        scrambles: {},
        results: {}
    };
    if (!state.events) {
        throw new Error('events がありません。先に firebase/contestapp.initialdata.json をインポートしてください。');
    }

    var plan;
    if (clean) {
        for (var cid of Object.keys(state.contests || {})) {
            state.results[cid] = await read('results/' + cid);
        }
        plan = buildCleanPlan(state);
    } else {
        for (var target of targetContests(now)) {
            var id = 'c' + target.contestId;
            state.scrambles[id] = await read('scrambles/' + id);
            state.results[id] = await read('results/' + id);
        }
        plan = buildPlan(state, now, require('../src/public/data/puzzles.json').options);
    }

    console.log('接続先: ' + PROJECT_ID);
    console.log(plan.stats);
    if (!clean) {
        console.log('ログイン用のアカウント: ' + (accounts ? accounts.length + '件' : 'なし'));
    }
    if (!write) {
        console.log('書き込んでいません。実行するには --write を付けてください。');
        return;
    }
    for (var update of plan.updates) {
        if (Object.keys(update).length) {
            await ref.update(update);
        }
    }
    if (clean) {
        await deleteAccounts(admin.auth());
    } else if (accounts) {
        await saveAccounts(admin.auth(), accounts);
    }
    console.log(clean ? '削除しました。' : '書き込みました。');
};

if (require.main === module) {
    main().then(function() {
        process.exit(0);
    }, function(error) {
        console.error(error.message);
        process.exit(1);
    });
}

exports.buildPlan = buildPlan;
exports.buildCleanPlan = buildCleanPlan;
exports.createAccounts = createAccounts;
exports.saveAccounts = saveAccounts;
exports.deleteAccounts = deleteAccounts;
exports.calcResult = calcResult;
exports.targetContests = targetContests;
