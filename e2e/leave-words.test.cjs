'use strict';
// @type: unit
/**
 * leave-words.test.cjs - a LENGTH OF TIME written and read (public/app/shop-time.js lengthText and lengthOf; PAY-SUITE S14, 23 Dec 2026).
 * HAND: 1,053 minutes is 17 h 33 min (17 x 60 = 1,020, and 33); 597 is 9 h 57 min; 456 is 7 h 36 min.
 * Undo test: drop the minus, or let 60 minutes through, and this goes red.
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = { Intl, Number, String, Math, Object, Date, console };
root.window = root;
vm.createContext(root);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'shop-time.js'), 'utf8'), root);
const time = root.CBShopTime;
let fail = 0;
const same = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log((ok ? '  ok ' : '  FAIL ') + what + (ok ? '' : '  got ' + JSON.stringify(got) + ', want ' + JSON.stringify(want))); if (!ok) fail++; };
const text = (minutes) => time.lengthText(minutes).replace(/\u00a0/g, '_');

[[1053, '17_h 33_min'], [597, '9_h 57_min'], [456, '7_h 36_min'], [60, '1_h'], [59, '59_min'], [0, '0_min'], [-456, '\u22127_h 36_min'], [60000, '1000_h']].forEach(([minutes, want]) => same(minutes + ' minutes', text(minutes), want));
[undefined, null, '456', 7.5, NaN].forEach((bad) => same('no whole number (' + bad + ') is a dash, never NaN', time.lengthText(bad), '\u2014'));

same('7 and 36 are 456', time.lengthOf('7', '36'), { minutes: 456 });
same('an empty minutes box is none', time.lengthOf('8', ''), { minutes: 480 });
same('an empty hours box is none', time.lengthOf('', ' 45 '), { minutes: 45 });
[['', ''], ['0', '0']].forEach((none) => same('nothing typed is asked for in words', time.lengthOf(none[0], none[1]), { refuse: 'Type how long, in hours and minutes.' }));
[['7', '60'], ['7.6', ''], ['seven', '0'], ['-7', '36'], ['7', '3.5'], ['1e3', '0']].forEach((bad) => same('refused: ' + bad.join(' h '), time.lengthOf(bad[0], bad[1]), { refuse: 'Type whole hours, and minutes from 0 to 59.' }));
process.exit(fail ? 1 : 0);
