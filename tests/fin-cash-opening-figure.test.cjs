/**
 * fin-cash-opening-figure.test.cjs — FABLE-1130-5: Finance ▸ Cash showed the word "Opening" with no amount (the api's opening_minor was never printed).
 * Static check: the fc-opening-row span prints fcBal(answer.opening_minor). Fails if the figure is removed. Run: node tests/fin-cash-opening-figure.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-finance-cash.js'), 'utf8');
const row = (src.match(/data-testid="fc-opening-row">[\s\S]*?<\/span>/) || [''])[0];
const ok = /fcBal\(answer\.opening_minor,/.test(row);
console.log(ok ? '   ok   Opening row prints answer.opening_minor' : '   FAIL Opening row has no figure: ' + row.slice(0, 200));
process.exit(ok ? 0 : 1);
