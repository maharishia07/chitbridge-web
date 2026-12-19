'use strict';
// @type: unit
/**
 * bank-before-books-start.test.cjs - W-06 (walk 5 Dec 2026), no browser. After the opening balance is recorded on the books' start day, a statement wholly before that day is said to be in the opening already (no Needs you, no difference, no sign-off); a mixed statement reads only its later lines, through the ONE adjuster the Add sheet uses (bankOpeningAfterParse).
 * OWNS      the proof of bankReadThroughOpening and bankBeforeBooksStartHtml, both directions (wholly before · mixed · none before)
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank-opening.js'), 'utf8');
const bodyOf = (name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' exists'); const open = src.indexOf('{', at); let depth = 0, end = open; for (; end < src.length; end++) { if (src[end] === '{') depth++; else if (src[end] === '}' && --depth === 0) break; } return src.slice(at, end + 1); };
const BANK_PAGE = { stmtCur: 'AUD', openingSaved: { day: '2026-12-05', figure: 'A$12,360.00', date: '05 Dec' } };
const run = new Function('BANK_PAGE', 'bankOpeningSaved', 'bkbE', 'txf', 'CBBankOpening', 'bkbAcctCur', bodyOf('bankOpeningAfterParse') + bodyOf('bankReadThroughOpening') + bodyOf('bankBeforeBooksStartHtml') + 'return { bankReadThroughOpening, bankBeforeBooksStartHtml };');
const unit = run(BANK_PAGE, () => BANK_PAGE.openingSaved, (t) => t, (t, v) => t.replace('{figure}', v.figure).replace('{date}', v.date), require('../public/app/bank-opening-offer.js'), () => 'AUD');
const line = (date, credit, debit) => ({ date, credit_minor: credit || 0, debit_minor: debit || 0 });
BANK_PAGE.parsedRaw = { opening_minor: 1000000, closing_minor: 1236000, lines: [line('2026-11-03', 110000), line('2026-11-05', 0, 33000), line('2026-11-10', 220000), line('2026-11-12', 0, 66000), line('2026-11-17', 55000), line('2026-11-20', 0, 50000)] };
BANK_PAGE.parsed = BANK_PAGE.parsedRaw;
assert.strictEqual(unit.bankReadThroughOpening(), true, 'wholly before: the page reads the adjusted statement');
assert.strictEqual(BANK_PAGE.parsed.lines.length, 0, 'no line is left to answer');
assert.strictEqual(BANK_PAGE.parsed.opening_minor, 1236000, 'the opening becomes the running balance (10,000 + 2,360)');
assert.ok(/Before your books start/.test(unit.bankBeforeBooksStartHtml()), 'the words are said');
BANK_PAGE.parsedRaw = { opening_minor: 1236000, lines: [line('2026-12-05', 110000), line('2026-11-20', 0, 5000)] };
BANK_PAGE.parsed = BANK_PAGE.parsedRaw;
assert.strictEqual(unit.bankReadThroughOpening(), true, 'mixed: changed');
assert.strictEqual(BANK_PAGE.parsed.lines.length, 1, 'only the line on or after the day stays');
assert.strictEqual(unit.bankBeforeBooksStartHtml(), '', 'a mixed statement is reconciled as usual: no words');
BANK_PAGE.parsedRaw = { opening_minor: 1000000, lines: [line('2026-12-06', 100)] };
BANK_PAGE.parsed = BANK_PAGE.parsedRaw;
assert.strictEqual(unit.bankReadThroughOpening(), false, 'none before the day: unchanged');
/* CUR-1 D0: a statement whose currency is not named is not comparable with the opening: it is left as read, never summed */
const bare = { stmtCur: undefined, openingSaved: BANK_PAGE.openingSaved, parsedRaw: { opening_minor: 1000000, lines: [line('2026-11-03', 110000)] } };
bare.parsed = bare.parsedRaw;
const noCurrency = run(bare, () => bare.openingSaved, (t) => t, (t) => t, require('../public/app/bank-opening-offer.js'), () => '');
assert.strictEqual(noCurrency.bankReadThroughOpening(), true, 'no currency named: the early lines still leave the Add list (a date fact, never posted twice)');
assert.strictEqual(bare.parsed.lines.length, 0, 'the early line is off the list');
assert.strictEqual(bare.parsed.opening_minor, null, 'the opening is not worked out without a currency');
assert.strictEqual(bare.parsed.opening_unworked, true, 'and it says so');
const bank = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-bank.js'), 'utf8');
assert.ok(/parsedRaw: parsed\b/.test(bank), 'bankTake keeps the file as read (cap-bank.js sets it in one Object.assign(BANK_PAGE, { ..., parsedRaw: parsed, parsed, ... }))');
console.log('ok bank-before-books-start: 9 checks');
