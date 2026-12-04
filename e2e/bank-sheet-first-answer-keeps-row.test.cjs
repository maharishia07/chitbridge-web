'use strict';
// @type: unit
/**
 * bank-sheet-first-answer-keeps-row.test.cjs - W3-10 (auditor walk 3 Dec 2026), no browser. On the Bank page, the FIRST press under an open line ("Someone or something else", or any answer) folded the row and opened nothing.
 * FINDING   bkshPageFollows() repaints the whole page only when the pairs / moved months changed since the last look (BKSH.pairSig). A controller made without a baseline left pairSig undefined, so the first
 *           press of any kind counted as "changed": bankExplain + bankPaint + bankList ran, the list was mounted again, the open row and its "someone else" flag were gone.
 * OWNS      the proof that (1) the follow-up repaints on a real change, (2) it does NOT repaint when nothing changed since the baseline, (3) every place that makes or loads the controller takes the baseline.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const sheet = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-sheet.js'), 'utf8');
const bodyOf = (name) => { const at = sheet.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' exists'); const open = sheet.indexOf('{', at); let depth = 0, end = open; for (; end < sheet.length; end++) { if (sheet[end] === '{') depth++; else if (sheet[end] === '}' && --depth === 0) break; } return sheet.slice(at, end + 1); };

let painted = 0, explained = 0;
const BKSH = { ctl: { pairs: {}, moved: {}, pairsMade() { return this.pairs; }, movedMonths() { return this.moved; } }, pairSig: undefined };
const run = new Function('BKSH', 'bankExplain', 'bankPaint', bodyOf('bkshPairSig') + '\n' + bodyOf('bkshPageFollows') + '\nreturn { bkshPairSig, bkshPageFollows };');
const unit = run(BKSH, () => { explained++; }, () => { painted++; });

BKSH.pairSig = unit.bkshPairSig(); /* the baseline the sheet now takes after it makes or loads the controller */
unit.bkshPageFollows();
assert.strictEqual(painted + explained, 0, 'a press that changed no pair and no month does not repaint the page (the open row stays)');
BKSH.ctl.pairs = { a: 'b' };
unit.bkshPageFollows();
assert.deepStrictEqual([explained, painted], [1, 1], 'a pair made (Same payment) still repaints the page once');
unit.bkshPageFollows();
assert.deepStrictEqual([explained, painted], [1, 1], 'and only once for that change');

const sites = sheet.split('BKSH.pairSig = bkshPairSig();').length - 1;
assert.ok(sites >= 2, 'the baseline is taken where the controller is loaded (bkshPrime) and where the sheet is opened (bankSheetOpen): ' + sites);
assert.ok(/bkshPrime[\s\S]*?BKSH\.pairSig = bkshPairSig\(\)[\s\S]*?bkshTodo\(\)/.test(sheet), 'bkshPrime sets the baseline before it paints the page');
console.log('ok bank-sheet-first-answer-keeps-row: 5 checks');
