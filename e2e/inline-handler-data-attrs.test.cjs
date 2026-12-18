/**
 * inline-handler-data-attrs.test.cjs — AV-F-02: seven buttons and selects pass their values through data- attributes, never inside the on*= text.
 * public/app/{books-grant-cells,cap-books-party,cap-books-tbline,cap-finance-pay,cap-period-year}.js (source pins: each handler is constant and reads this.dataset or this).
 * Offline; exit 1 on any failure. The arrows' behaviour is run in e2e/report-pick.test.cjs.
 */
// UNIT      14/Accounting
'use strict';
const fs = require('fs'),
  path = require('path');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
let failures = 0;
const check = (condition, message) => {
  console.log((condition ? '  ok ' : '  FAIL ') + message);
  if (!condition) failures++;
};
const pins = [
  ['cap-books-party.js', 'the tax-id add button', /data-kind="' \+ esc\(kind\) \+ '" data-party="' \+ esc\(partyId\) \+ '" onclick="partyTaxAdd\(this\.dataset\.kind, this\.dataset\.party\)"/],
  ['cap-books-party.js', 'the customer switcher select', /data-control="' \+ ctrl \+ '" onchange="cbPartyPick\(this\.value, this\.dataset\.control\)"/],
  ['cap-books-party.js', 'the customer Find box', /data-control="' \+ ctrl \+ '" onchange="cbPartyFind\(this, this\.dataset\.control\)"/],
  ['cap-books-tbline.js', 'the trial-balance day arrows', /data-dir="' \+ dir \+ '" onclick="bkTbStep\(Number\(this\.dataset\.dir\)\)"/],
  ['cap-finance-pay.js', 'the payables view pills', /data-view="' \+ esc\(which\) \+ '" onclick="fpView\(this\.dataset\.view\)"/],
  ['cap-period-year.js', 'the year-check fix button', /data-tab="' \+ esc\(remedy\.tab\) \+ '" onclick="show\(this\.dataset\.tab\)"/],
  ['books-grant-cells.js', 'the risk count button (label and title sit before the handler)', /title="' \+ esc\(list\.join\(', '\)\) \+ '" onclick="event\.stopPropagation\(\);CBBooksGrantCells\.riskWhy\(this\)"/]
];
pins.forEach(([file, what, pattern]) => check(pattern.test(read(file)), file + ': ' + what + ' reads its value from a data- attribute'));
const oldShapes = [
  ['cap-books-party.js', /onclick="partyTaxAdd\(\\'/],
  ['cap-books-party.js', /onclick="cbPickStep\(\\'/],
  ['cap-books-party.js', /onchange="cbPartyPick\(this\.value,\\'/],
  ['cap-books-tbline.js', /onclick="bkTbStep\(' \+/],
  ['cap-finance-pay.js', /onclick="fpView\(&quot;/],
  ['cap-period-year.js', /onclick="show\(\\'' \+ remedy/]
];
oldShapes.forEach(([file, pattern]) => check(!pattern.test(read(file)), file + ': no value is written into a handler string any more (' + pattern.source.slice(0, 28) + '...)'));
if (failures) {
  console.log(failures + ' failed');
  process.exit(1);
}
console.log('all passed');
