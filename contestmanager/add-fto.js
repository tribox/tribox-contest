/**
 * add-fto.js
 *
 * イベントに FTO を追加する。
 * スクランブルの生成には TNoodle v1.3.0 以降が必要。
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
