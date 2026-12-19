'use strict';
/* The owner 10 Dec 2026: the books-start dialog showed "3 Dec" in the date box when it should be empty. Cause: ui-date-face.js gave every date box the placeholder dateWords('2026-12-03'), a greyed example day that reads as a value.
   Now the placeholder is a hint ("Pick a day"), never a day. The box's value stays empty until a person picks one.
   Run: node tests/date-face-placeholder.test.cjs */
const fs = require('fs'), assert = require('assert');
const face = fs.readFileSync(__dirname + '/../public/app/ui-date-face.js', 'utf8');
assert(!/placeholder\s*=\s*field\.dateWords\(/.test(face), 'no example day as a placeholder');
assert(/box\.placeholder = root\.tx \? root\.tx\('Pick a day'\)/.test(face), 'the placeholder is the hint "Pick a day"');
const start = fs.readFileSync(__dirname + '/../public/app/books-start.js', 'utf8');
assert(/ui\.field\(Object\.assign\(\{ mount: 'ACC002-U04', kind: 'date', id: BOX_ID, label: 'Books start on'/.test(start) && !/value:/.test(start.slice(start.indexOf('function startBoxHTML'), start.indexOf('rememberChosenDay'))), 'the switch-on field is given no value: empty = start today');
console.log('  ok  the date box shows a hint, not a day; the books-start box is empty');
