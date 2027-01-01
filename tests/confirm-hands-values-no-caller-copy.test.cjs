'use strict';
/* DUP-AUDIT circle row 11 (17 Dec 2026): the confirm sheet is removed before onOk, so the ONE helper (confirmAsk in app.html, CBConfirm in cb-words.js) reads the sheet
   and hands the values to onOk; no caller keeps its own copy of what was typed. Fails if a helper stops passing values, or a caller goes back to its own copy (ENTRY_SHEET.why, a day read after close). */
const fs = require('fs'), assert = require('assert');
const rd = (f) => fs.readFileSync(__dirname + '/../' + f, 'utf8');
assert(/closeModal\(\);\s*onOk\(values\)/.test(rd('public/app.html')), 'confirmAsk hands the values to onOk');
assert(/if \(yes\) onOk\(values\)/.test(rd('public/app/cb-words.js')), 'CBConfirm hands the values to onOk');
const entry = rd('public/app/cap-entry.js');
assert(!/ENTRY_SHEET\.why/.test(entry.replace(/\/\*[\s\S]*?\*\//g, '')), 'cap-entry keeps no ENTRY_SHEET.why copy of the reason');
assert(/function \(values\)[\s\S]{0,120}values\.en_reason/.test(entry), 'the Reverse question reads the reason from values');
const start = rd('public/app/books-start.js'), at = start.indexOf('function askNewStartDay');
assert(/async function \(values\)\s*\{\s*keepDay\(values && values\[BOX_ID\]\)/.test(start.slice(at)), 'the Change dialog reads the day from values');
console.log('  ok  confirm hands values to onOk; no caller keeps its own copy');
