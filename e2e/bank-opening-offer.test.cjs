'use strict';
// @type: unit
/**
 * bank-opening-offer.test.cjs - the Bank page's walk 2 Dec 2026 findings W-16 and W-17, no browser.
 *
 * FINDINGS  W-16 (a statement opening at 20,000.00 over books that hold 0.00 on the books' first days offers "Use 20,000.00 as your opening bank balance (books start 2 Dec)" through the
 *           existing Opening balances page, instead of only "Is it the right bank account?") · W-17 (a line dated after today is said, not silently read).
 * OWNS      the proof of the rule in public/app/bank-opening-offer.js both ways (offered / not offered), that cap-bank.js paints the offer and the note, and that the seed reaches the existing opening grid.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-opening-offer.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const O = require(pub('app/bank-opening-offer.js'));
const { pageText } = require('./lib/page-text.cjs');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* W-16 the walk case: books switched on 2 Dec, December statement from 3 Dec opens at 20,000.00 over books 0.00 */
const walk = { statementCurrency: 'AUD', statementOpeningMinor: 2000000, booksOpeningMinor: 0, statementFrom: '2026-12-03', booksStart: '2026-12-02', today: '2026-12-02' };
assert.deepStrictEqual(O.offerOf(walk), { minor: 2000000, date: '2026-12-02', before: 0 }); /* before: 0 = no lines dated before the books start (W-53, offerOf now says how many) */ /* from 3 Dec: the day before it */
assert.strictEqual(O.offerOf(Object.assign({}, walk, { statementFrom: '2026-12-10', today: '2026-12-12' })).date, '2026-12-09');
ok("W-16: the walk case is offered, the figure and the books' start day");
assert.strictEqual(O.offerOf(Object.assign({}, walk, { statementFrom: '2026-12-02' })).date, '2026-12-02');
ok('W-16: a statement starting ON the first day is offered too');
/* and the other direction: the old question stays for everything else */
const no = (what, change) => {
  assert.strictEqual(O.offerOf(Object.assign({}, walk, change)), null, what);
  ok('W-16: no offer - ' + what);
};
assert.ok(O.offerOf(Object.assign({}, walk, { statementFrom: '2027-03-03', today: '2027-03-04' })), 'no source for a window: a statement after the start over books of exactly 0 is offered');
/* the books' start from the api: null (a shop with no entries and no #1629) is no offer; a start from entries is the offer */
no('books_start is null (no entries)', { booksStart: null });
assert.ok(O.offerOf(Object.assign({}, walk, { booksStart: '2026-12-01', statementFrom: '2026-12-03' })), 'books_start from entries: the offer shows');
no('the books already hold a figure', { booksOpeningMinor: 500000 });
no('the bank is overdrawn (a negative opening)', { statementOpeningMinor: -2000000 });
/* W-53 (walk 3 Dec): a statement from 2 Dec, books start 3 Dec: offered at the books' start with the RUNNING balance (opening 20,000.00 + the 550.00 line of 2 Dec = 20,550.00), the early line counted for the note */
const early = { statementCurrency: 'AUD', statementOpeningMinor: 2000000, booksOpeningMinor: 0, statementFrom: '2026-12-02', booksStart: '2026-12-03', today: '2026-12-03', lines: [{ date: '2026-12-02', credit_minor: 55000, debit_minor: 0 }, { date: '2026-12-03', credit_minor: 0, debit_minor: 1500 }] };
assert.deepStrictEqual(O.offerOf(early), { minor: 2055000, date: '2026-12-03', before: 1 });
ok("W-53: a statement starting before the books' start is offered at the start with the running balance, the early line counted");
assert.strictEqual(O.offerOf(Object.assign({}, early, { lines: [{ date: '2026-12-02', credit_minor: 0, debit_minor: 3000000 }] })), null, 'a running balance that is not above nothing is no offer');
ok('W-53: no offer when the running balance at the start is not positive');
no("the books' start is not known", { booksStart: null });
no("the books' start is after today", { booksStart: '2026-12-09', statementFrom: '2026-12-10' });
no('the statement is in another currency than the books', { statementCurrency: 'NZD', booksCurrency: 'AUD' });
assert.ok(O.offerOf(Object.assign({}, walk, { statementCurrency: 'aud', booksCurrency: 'AUD' })), 'the same currency, any case, still offers');
no('the books figure was not read (null)', { booksOpeningMinor: null });
no('CUR-1 D0: no currency is named on either side (not comparable, never offered)', { statementCurrency: '', booksCurrency: '' });
no('CUR-1 D0: a statement opening that is not a whole figure', { statementOpeningMinor: 2000000.5 });
assert.strictEqual(O.runningAt(Object.assign({}, early, { statementCurrency: '' }), '2026-12-03').minor, null, 'CUR-1 D0: running balance with no currency is not known');
no("the statement names no currency (the books' account currency never stands in: CUR-1 D0)", { statementCurrency: '', booksCurrency: 'AUD' });
assert.strictEqual(O.offerNeedsCurrency(Object.assign({}, walk, { statementCurrency: '', booksCurrency: 'AUD' })), true, 'an offer that waits only for the currency says so');
assert.strictEqual(O.offerNeedsCurrency(walk), false, 'a named currency needs no asking');
assert.strictEqual(O.offerNeedsCurrency(Object.assign({}, walk, { statementCurrency: '', booksOpeningMinor: 500000 })), false, 'no offer for another reason is not a currency question');

/* W-17 */
const lines = [{ date: '2026-12-01' }, { date: '2026-12-02' }, { date: '2026-12-03' }, { date: '2026-12-05' }];
assert.deepStrictEqual(O.afterToday(lines, '2026-12-02'), { count: 2, last: '2026-12-05' });
assert.strictEqual(O.afterToday(lines.slice(0, 2), '2026-12-02'), null);
ok('W-17: lines after today are counted with the latest day; none after today says nothing');

/* the wiring: undo any of these and the page goes back to only asking "Is it the right bank account?" */
const bank = fs.readFileSync(pub('app/cap-bank.js'), 'utf8'),
  words = fs.readFileSync(pub('app/cap-bank-opening.js'), 'utf8'),
  opening = fs.readFileSync(pub('app/cap-opening.js'), 'utf8'),
  html = pageText('accounts.html');
assert.ok(/bankOpeningOffer\(stated\.minor, books\)/.test(bank) && /function bankOpeningOffer\(stated, books\)/.test(words) && /bankReviewButton\('bank-opening-use'/.test(bank + words) && /Record \{figure\} as the opening balance on \{start\} \(books start\)/.test(bank + words) && /CBBankOpening\.offerOf\(/.test(words), 'cap-bank.js paints the offer from the rule');
assert.ok(/function bankOpeningUse\(\)[\s\S]*?OPENING\.seed = [\s\S]*?bkTab\('opening'\)/.test(words), 'the press opens the existing opening page with a seed');
/* W-53 (6f5a2d381 / 6b72431c4): "Record" posts, but only after ONE confirm and only through the existing POST /opening (booksOpening, balanced, one ref); "Review first" (bankOpeningUse) and cap-bank.js never post: the owner saves on the opening page */
const useBody = (words.match(/function bankOpeningUse\(\) \{[\s\S]*?\n\}/) || [''])[0];
assert.ok(useBody && !/api\(/.test(useBody) && !/api\(['"]booksOpening['"]/.test(bank), 'Review first and cap-bank.js never post the opening');
assert.ok(/function bankOpeningRecord\(\)[\s\S]*?confirmAsk\([\s\S]*?bankOpeningRecordGo\)/.test(words) && (words.match(/api\('booksOpening'/g) || []).length === 1 && /require_balanced: true/.test(words), 'Record posts once, after one confirm, through the existing balanced opening route');
assert.ok(/bankLaterNote\(parsed\)/.test(words) && /bankWarnings\(parsed\)/.test(words) && /CBBankOpening\.afterToday\(/.test(words) && /dated after today/.test(words), 'cap-bank.js says a line dated after today');
assert.ok(/function obSeedApply\(\)/.test(opening) && /obSeedApply\(\);\s*obRender\(\)/.test(opening) && /row\.dr = seed\.dr_minor/.test(opening), 'the opening grid takes the seed');
assert.ok(/bank-opening-offer\.js"><\/script><script type="cb-late" data-late-group="bank" src="\/app\/cap-bank-opening\.js"><\/script><script type="cb-late" data-late-group="bank" src="\/app\/cap-bank\.js"/.test(html), 'accounts.html loads the helper before cap-bank.js');
assert.ok(words.includes('function bankOpeningSaved()') && words.includes('saved === undefined || saved) return { offer: null'), 'an opening already saved for this account: no offer');
assert.ok(words.includes('Opening balance already set: {figure} on {date}') && words.includes('data-testid="bank-opening-view"') && bank.includes('bankOpeningAnswer(facts)'), 'the saved case says so and offers View, never a dead button');
ok('the page paints the offer and the note; the seed fills the existing opening grid; accounts.html loads the helper first');

/* CUR-1 D0: the two Amount sorts (bank lines, cheques) never throw on a blank or non-whole figure, never compare across currencies, and put an unreadable figure last */
{
  const M = require(pub('engine/money.js')), vm = require('vm'), ctx = { CBMoney: M, Number, String };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(pub('app/ui-money.js'), 'utf8') + '\nthis.CBUiMoney = CBUiMoney;', ctx);
  const one = ctx.CBUiMoney.amountOrder;
  /* ONE comparator: neither caller keeps a copy (rule 2b); both read CBUiMoney.amountOrder */
  ['bank-lines.js', 'cap-finance-cheques.js'].forEach((file) => {
    const src = fs.readFileSync(pub('app/' + file), 'utf8');
    assert.ok(/amountOrder/.test(src) && !/isSafeInteger\(a\.amount_minor/.test(src) && !/function (fq)?[aA]mountOrder/.test(src), file + ': reads the one ordering helper, holds no local copy');
  });
  [['bank lines and cheques', one]].forEach(([what, order]) => {
    const row = (amount_minor, currency) => ({ amount_minor, currency });
    const sort = (list) => list.slice().sort(order).map((r) => (r.currency || '') + ':' + r.amount_minor);
    assert.deepStrictEqual(sort([row(500, 'AUD'), row(100, 'AUD'), row(300, 'AUD')]), ['AUD:100', 'AUD:300', 'AUD:500'], what + ': one currency, smallest first');
    assert.deepStrictEqual(sort([row(undefined, 'AUD'), row(100, 'AUD'), row(null, 'AUD')]), ['AUD:100', 'AUD:undefined', 'AUD:null'], what + ': a blank figure sorts last and never throws');
    assert.deepStrictEqual(sort([row(1.5, 'AUD'), row(100, 'AUD')]), ['AUD:100', 'AUD:1.5'], what + ': a non-whole figure sorts last and never throws');
    assert.deepStrictEqual(sort([row(100, 'NZD'), row(900, 'AUD'), row(200, 'AUD')]), ['AUD:200', 'AUD:900', 'NZD:100'], what + ': mixed currencies are grouped by currency, never compared');
    assert.deepStrictEqual(sort([row(100, 'AUD'), row(50, undefined)]), [':50', 'AUD:100'], what + ': a row with no currency is its own group');
    ok('CUR-1 D0 sort: ' + what + ' (null, non-whole, mixed currencies)');
  });
}
console.log(ran + ' checks');
