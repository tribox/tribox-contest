/**
 * set-bf-bo5.js
 *
 * 2027-01 用
 * 3x3x3 目隠しの試技数を 5 (Best of 5) に変更する。
 */

var contestRef = require('./contestref.js').ref;

contestRef.child('events').child('e333bf').child('attempts').set(5, function(error) {
    if (error) {
        console.error(error);
        process.exit(1);
    } else {
        console.log('e333bf: attempts = 5');
        process.exit(0);
    }
});
