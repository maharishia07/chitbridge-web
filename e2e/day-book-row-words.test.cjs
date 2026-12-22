'use strict';
// @type: unit
/**
 * day-book-row-words.test.cjs - FW-10 (Fable walk 18 Dec 2026): a Day book row named neither the customer nor the invoice number ("Sale · Sales · 2,200.00").
 *
 * OWNS      the proof of ONE row label (day-book-kind.js dayBookRowParts / dayBookRowWords): the entry's own word + the party + the document number, each only when the entry has it and
 *           the word does not already say it; and the guard that every reader goes through it (the owner Day book's Description and its word modes, the statement head, the auditor's Day book).
 * CALLED BY ci.yml (the unit checks): node e2e/day-book-row-words.test.cjs
 * FLOW      load day-book-kind.js in a vm -> label an entry in each shape the books hold -> read the readers' source for the one call
 * CARD      14-accounting (Day book), 26-reporting-mis-and-bi
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const sandbox = {}; vm.createContext(sandbox);
vm.runInContext(app('day-book-kind.js') + ';this.words = dayBookRowWords; this.parts = dayBookRowParts; this.ref = dayBookPartyRef;', sandbox);
const sale = { narration: 'Sale', source: { kind: 'bill', ref: 'SV/2026-27/0003' }, lines: [{ party_id: 'p1', party_name: 'Harbour Cafe Pty Ltd' }, { code: '4001' }] };
check(sandbox.words(sale) === 'Sale · Harbour Cafe Pty Ltd · SV/2026-27/0003', 'a sale names its customer and its invoice number (hand: word, party, number)');
check(sandbox.words({ narration: 'Sale', source: { kind: 'bill', ref: 'SV/1' }, lines: [{ code: '4001' }] }) === 'Sale · SV/1', 'no party on the entry: the word and the number only');
check(sandbox.words({ narration: 'Opening balances moved in', source: {}, lines: [] }) === 'Opening balances moved in', 'an opening or a hand journal says its own words and nothing invented');
check(sandbox.words({ narration: 'Sale to Harbour Cafe Pty Ltd SV/1', source: { ref: 'SV/1' }, lines: [{ party_name: 'Harbour Cafe Pty Ltd' }] }) === 'Sale to Harbour Cafe Pty Ltd SV/1', 'a narration that already says the party and the number is not repeated');
check(sandbox.words({ source: { kind: 'day', count: 12, ref: 'C1/1' }, lines: [{ party_name: 'Walk-in' }] }) === 'Walk-in day', 'a walk-in day says its own word, no party, no number');
check(sandbox.words({ source: { kind: 'receipt', ref: 'R1' }, lines: [{ party_name: 'Harbour Cafe Pty Ltd' }] }) === 'Received · Harbour Cafe Pty Ltd · R1', 'a receipt: its word, the payer, the number');
check(sandbox.words({ narration: 'Purchase', source: { ref: 'B-9' }, lines: [{ party_name: 'Bean Co' }] }) === 'Purchase · Bean Co · B-9','a purchase names its supplier and the supplier\'s number');
check(sandbox.ref(sale) === 'Harbour Cafe Pty Ltd · SV/2026-27/0003' && sandbox.ref({ narration: 'Opening', lines: [] }) === 'Opening', 'the auditor Day book line (dayBookPartyRef) is unchanged and reads the same parts');
/* FW3-03: a bank-statement row with no party names the ledger it counted to; any other party-less row does not */
check(sandbox.words({ narration: 'Bank statement 2026-12-02: CRUSTY LOAF BREAD', source: {}, lines: [{ name: 'Business bank account', role: 'bank' }, { name: 'Cost of goods sold' }] }).indexOf('Cost of goods sold') >= 0, 'a bank row with no party names its ledger');
check(sandbox.words({ narration: 'Sale', source: { kind: 'bill', ref: 'SV/1' }, lines: [{ name: 'Sales' }] }) === 'Sale · SV/1', 'a party-less sale still says no ledger (FW-10)');
/* the guard: the readers go through the one label, never their own narration || … */
const view = app('cap-daybook-view.js'), books = app('cap-books.js');
check(/root\.dayBookRowWords\(entry\)/.test(view) && !/entry\.narration \|\|/.test(view), 'the owner Day book Description reads dayBookRowWords, not entry.narration');
const auditor = app('books-grant-reports.js');
check(/dayBookPartyRef\(/.test(auditor), 'the auditor Day book reads the same parts (dayBookPartyRef over dayBookRowParts)');
/* cap-books.js is not touched here: its two head-word copies (bkEntryHeadWord, bkEntryWord) wait for a readability-ratchet slot (the touch rule needs that file better) */
console.log(failures ? failures + ' FAILED' : 'all ok');
process.exitCode = failures ? 1 : 0;
