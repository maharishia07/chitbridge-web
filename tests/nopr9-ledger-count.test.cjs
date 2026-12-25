/**
 * tests/nopr9-ledger-count.test.cjs — R5#17 (recheck R6, 29 Nov): the Ledgers switch said "With activity · 14" over 16 listed ledgers. ONE count: bkLtCounts asks the rule the tree itself asks
 * (bkLtActive) and counts the control accounts the tree always lists. Hand figures: 2 control ledgers + 14 moved + 2 quiet; "With activity" lists 2 + 14 = 16, "All ledgers" 18.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-books-tree.js'), 'utf8');
const lift = (name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0, i = text.indexOf('{', at); const from = at; for (; i < text.length; i++) { if (text[i] === '{') depth++; if (text[i] === '}' && --depth === 0) break; } return text.slice(from, i + 1); };
const accts = [], act = {};
for (let n = 0; n < 16; n++) { accts.push({ code: 4000 + n }); if (n < 14) act[String(4000 + n)] = true; }
const ctx = { BK: { lt: { all: false, bal: { act }, sel: null, model: [{ ctrl: [{ code: 1100 }, { code: 2100 }], groups: [{ accts }] }] } } };
vm.createContext(ctx);
vm.runInContext(['bkLtShown', 'bkLtMoved', 'bkLtActive', 'bkLtCounts'].map(lift).join('\n'), ctx);
const c = vm.runInContext('bkLtCounts()', ctx);
assert.deepStrictEqual([c.active, c.total], [16, 18], 'with activity = 14 moved + 2 control; all = 18');
const listed = accts.filter((a) => vm.runInContext('bkLtShown(' + a.code + ')', ctx)).length + 2;
assert.strictEqual(c.active, listed, 'the count is the number of ledgers the tree lists');
ctx.BK.lt.sel = { code: '4015' }; /* the open ledger always shows, and counts */
assert.strictEqual(vm.runInContext('bkLtCounts()', ctx).active, 17);
console.log('nopr9-ledger-count: ok');

/* ── LAP (11 Dec, loop L2): the owner and the firm count the same ledgers. The count asks the window bkRange('lg') = the later of the year's first day and the books' start (bkDbPeriod);
 * a firm opening Ledgers first had not read the books' start, so its window opened on 1 Jul and the opening-only equity ledger (posted before the books start) counted as moved: 9 against the owner's 8.
 * Hand fixture (A$): 3000 Owner equity 5,000.00 Cr posted 30 Nov (the opening, no later line); 1500 bank moves on 5 Dec. Books start 1 Dec, today 11 Dec, year starts 1 Jul.
 * Ledgers = 1 control + 3 listed = 4; active = 1 control + 1500 = 2, never 3000. ── */
const booksText = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-books.js'), 'utf8');
const liftFrom = (src, name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name); let depth = 0, i = src.indexOf('{', at); for (; i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && --depth === 0) break; } return src.slice(at, i + 1); };
const tbRow = (code, dr, cr) => ({ code, dr_minor: dr, cr_minor: cr });
function viewerCount(booksStartKnownAtBoot) {
  const BK = { lt: { all: false, sel: null, model: [{ ctrl: [{ code: 1300 }], groups: [{ accts: [{ code: 1500 }, { code: 3000 }, { code: 4000 }] }] }] }, lk: booksStartKnownAtBoot ? { booksStart: '2026-12-01' } : {}, year: { from: '2026-07-01' } };
  const painted = [];
  const sandbox = {
    BK, painted, UI: { vp: 'desk' }, document: { getElementById: () => ({ classList: { add() {}, remove() {} } }) }, tx: (s) => s, bkCloseSheetOnMove() {}, bkTabMark() {}, bkFailedRead() {}, CBShopTime: { today: () => '2026-12-11' },
    bkPeriodsLoad: async () => { BK.lk.booksStart = '2026-12-01'; return BK.lk; },
    api: async (name, o) => { const asOf = o.query.asOf; return { currency: 'AUD', rows: asOf < '2026-11-30' ? [] : asOf < '2026-12-05' ? [tbRow(3000, 0, 500000)] : [tbRow(3000, 0, 500000), tbRow(1500, 12300, 0)] }; }
  };
  sandbox.ui = { words: (english) => english, escape: (text) => text, style() {} };
  sandbox.CBLocale = { number: () => '1' };
  sandbox.CBMoney = require('../public/engine/money.js');
  vm.createContext(sandbox);
  ['ui-field.js', 'ui-money.js'].forEach((name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8') + (name === 'ui-money.js' ? '\nthis.CBUiMoney = CBUiMoney;' : ''), sandbox)); /* the screen adds through CBUiMoney */
  const lifted = ['bkTotalsWord', 'bkOpeningTotals', 'bkBalances', 'bkLtMoved', 'bkLtActive', 'bkLtCounts'].map((n) => (n === 'bkBalances' ? 'async ' : '') + liftFrom(text, n)).concat(['bkRange', 'bkDbPeriod', 'bkLastYearWithEntries', 'bkDayBefore', 'bkBooksStart', 'bkTabWaitsForBooksStart', 'bkTab', 'bkToday'].map((n) => liftFrom(booksText, n)));
  vm.runInContext(lifted.join('\n') + '\nfunction bkFyFrom() { return BK.year.from; }\nBK.views = { ledgers: async function () { BK.lt.bal = await bkBalances(bkRange("lg")); painted.push(JSON.stringify(bkLtCounts())); } };', sandbox);
  vm.runInContext('bkTab("ledgers")', sandbox);
  return new Promise((done) => setTimeout(() => done(painted[0]), 30));
}
(async () => {
  const owner = await viewerCount(true), firm = await viewerCount(false);
  assert.deepStrictEqual(JSON.parse(owner), { total: 4, active: 2 }, 'owner: control ledger + 1500 only (the opening-only 3000 is not activity)');
  assert.strictEqual(firm, owner, 'a firm opening Ledgers first counts the same ledgers as the owner (bkTab waits for the books start for the Ledgers too)');
  console.log('nopr9-ledger-count: owner = firm ok');
})().catch((e) => { console.error(e); process.exit(1); });
