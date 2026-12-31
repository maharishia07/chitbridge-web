'use strict';
/**
 * tests/ledger-whole-range-1133.test.cjs — REQ-1133: GET /api/books/ledger/:account now answers ONE page when nothing is asked, so every web caller that needs the whole window reads it page after page (CBPageMore.readAllPages).
 * HAND CASES: 250 lines, 100 a page -> 3 requests (no cursor, then the cursor each answer gave), every line once in order, the FIRST answer's opening and closing kept, next null at the end; a one-page window = 1 request;
 *   a run of answers that never ends stops at the page cap (no endless loop); the bank receipts read (every line of 90 days) goes through readAllPages with the helper's page size, no bare booksLedger read. The bank match (cap-bank.js) and the stock count list (cap-period-stock.js) read page after page too (3 Dec); SWEEP: every booksLedger read in public/app either asks a page (limit) or goes through readAllPages, none asks the default first page and stops.
 * OWNS    the proof that the bank match and the stock list are not cut to the first page of the ledger.
 * CALLED BY npm test (tests/*.test.cjs)       CARD    16-finance/bank-reconciliation-and-bank-rails
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
const read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read('page-more.js'), ctx, { filename: 'page-more.js' });
const P = ctx.CBPageMore;
let pass = 0;
const ok = (m) => { pass++; console.log('  ok  ' + m); };
const LINES = Array.from({ length: 250 }, (_, i) => ({ ref: 'JV/' + (i + 1), running_minor: 100 * (i + 1) }));
const serve = (size, asked) => (after) => {
  asked.push(after);
  const from = after ? Number(after) : 0, end = from + size;
  return Promise.resolve({ opening_minor: 0, closing_minor: 25000, lines: LINES.slice(from, end), next: end < LINES.length ? String(end) : null, more: end < LINES.length });
};
(async () => {
  const asked = [];
  const all = await P.readAllPages(serve(100, asked), 'lines');
  assert.deepStrictEqual(asked, [undefined, '100', '200']); ok('250 lines at 100 a page = 3 requests, each asking the cursor the last answer gave');
  assert.deepStrictEqual(Array.from(all.lines, (l) => l.ref), /* Array.from: the lines come from the vm realm */ LINES.map((l) => l.ref)); ok('every line once, in order');
  assert.strictEqual(all.closing_minor, 25000); assert.strictEqual(all.next, null); assert.strictEqual(all.more, false); ok('the range figures of the first answer are kept; next is null at the end');
  const one = []; await P.readAllPages(serve(500, one), 'lines');
  assert.strictEqual(one.length, 1); ok('a window that fits one page = one request');
  const never = []; await P.readAllPages((after) => { never.push(after); return Promise.resolve({ lines: [], next: 'again' }); }, 'lines', 5);
  assert.strictEqual(never.length, 5); ok('an answer that never ends stops at the page cap');
  const sheet = read('cap-bank-sheet.js');
  assert.ok(/CBPageMore\.readAllPages\(/.test(sheet) && !/limit: [0-9]/.test(sheet), 'cap-bank-sheet.js no longer reads the receipts ledger through readAllPages');
  assert.ok(!/api\('booksLedger', \{ params: \{[^}]*\}, query: (?!Object\.assign)/.test(sheet), 'cap-bank-sheet.js has a bare booksLedger read again (the first page only)');
  ok('the bank receipts (every line of the 90 days) read the ledger page after page, none bare');
  assert.ok(/await bankSoLedger\(/.test(read('cap-bank.js')), 'the bank match reads through bankSoLedger (cap-bank-brs.js)');
  for (const name of ['cap-bank-brs.js', 'cap-period-stock.js']) {
    assert.ok(/CBPageMore\.readAllPages\(\(after, limit\) => api\('booksLedger'/.test(read(name)), name + ' reads the ledger without following next (the first page only)');
  }
  ok('the bank match and the stock count list follow next through CBPageMore.readAllPages');
  const bare = [];
  for (const name of fs.readdirSync(APP).filter((file) => file.endsWith('.js'))) {
    read(name).split('\n').forEach((line, index) => {
      if (/api\('booksLedger'/.test(line) && !/readAllPages\(/.test(line) && !/limit: /.test(line)) bare.push(name + ':' + (index + 1));
    });
  }
  assert.deepStrictEqual(bare, [], 'a booksLedger read asks no page and does not follow next: ' + bare.join(', '));
  ok('sweep: every booksLedger read in public/app asks a page or follows next');
  /* THE ORDER RULE of the side-by-side reads (31 Dec 2026). The period's ledger answers AFTER the near one. HAND CASE: two entries outside the statement's days; HAND/A says it was made from a bank line, HAND/B does not.
     Expected: only HAND/B is a near entry, because "was it made here" is asked of the period's ledger once it is in. CONTROL: with the rule's line taken out, HAND/A gets in, so the case can fail. */
  const outside = (ref) => ({ ref, date: '2026-09-28', dr_minor: 0, cr_minor: 1700, source: {} });
  const lift = (file, head) => { const source = read(file), at = source.indexOf(head), end = source.indexOf('\n}', at); assert.ok(at >= 0 && end > at, head + ' is not in ' + file); return source.slice(at, end + 2); };
  const nearAfter = async (nearSource) => {
    const page = {
      BANK_PAGE: { acct: '1500', from: '2026-09-01', to: '2026-09-25' }, BANK_NEAR_UNREAD: { said: '' }, BANK_NEAR_DAYS: 14, CBPageMore: P, setTimeout,
      bkbLedgerWindow: (from, to) => ({ from, to }), bksLiveLines: (lines) => lines || [], bankLedgerLines: () => [], CBBankWaiting: { load: async () => ({}) },
      bankSoLedger: () => new Promise((done) => setTimeout(() => done({ lines: [Object.assign(outside('HAND/A'), { evidence: { bank_line: { via: 'posted' } } })] }), 50)),
      api: async () => ({ lines: [outside('HAND/A'), outside('HAND/B')], next: null }),
    };
    vm.createContext(page);
    vm.runInContext([lift('cap-bank.js', 'async function bankLedger()'), nearSource, lift('cap-bank-answered.js', 'function bankNearRows('), lift('cap-bank-line-undo.js', 'function bankEntryMadeHere(')].join('\n'), page);
    await page.bankLedger();
    return Array.from(page.BANK_PAGE.near, (row) => row.entry_no);
  };
  const reader = lift('cap-bank-answered.js', 'async function bankNearRead('), without = reader.replace(/\n\s*await ledgerRead;[^\n]*/, '');
  assert.deepStrictEqual(await nearAfter(reader), ['HAND/B']); ok('the period ledger answers last: the entry made from a bank line is not a near one');
  assert.notStrictEqual(without, reader, 'the line that waits for the period ledger is gone from bankNearRead');
  assert.deepStrictEqual(await nearAfter(without), ['HAND/A', 'HAND/B']); ok('control: without that wait the same case sees it as near');
  console.log('\nall ok (' + pass + ')');
})().catch((e) => { console.log('  FAIL ' + (e.stack || e.message)); process.exitCode = 1; });
