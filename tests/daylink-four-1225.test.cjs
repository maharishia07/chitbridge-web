/* tests/daylink-four-1225.test.cjs: the faults seen on the Sunday path, 25 Dec 2026 (ACC-553 to ACC-556 and Athi's T-account question).
 * HAND: the finding's own data: Harbour Motor vehicle, 152 entries, 100 to a page, the pressed one is MJ/2026-27/000112 (page 2). Bank "This month": opening 1 Dec 52,000.12, 911.69 out, closing 51,088.43.
 * GUARD: look only in the first page, give a T line no press, say "money in" on an expense, or keep the bulk note on Trial balance, and this fails.   CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const books = read('cap-books.js'), tsrc = read('cap-books-taccount.js'), views = read('accounts-page-views.js');
const fails = [];
const check = async (name, fn) => { try { await fn(); } catch (e) { fails.push(name + ': ' + e.message.split('\n')[0]); } };

/** the real bkLgOpenWanted over a ledger of 152 lines read 100 at a time */
function ledger() {
  const all = Array.from({ length: 152 }, (unused, at) => ({ entry_id: 'e' + (at + 1), entry_no: 'MJ/2026-27/' + String(at + 1).padStart(6, '0') }));
  all.forEach((line, at) => { line._ix = at; });
  const opened = [], said = [], marked = [];
  const BK = { lt: { sel: { code: '6120' }, api: { mark: (id) => marked.push(id), open: (id, on) => opened.push([id, on]) }, r: { lines: all.slice(0, 100), next: 'p2' }, wantEntry: null } };
  const ctx = { BK, BK_ALL_PAGES: 100, cbStoreRead: () => 'S', tx: (s) => s, toast: (s) => said.push(s), bkLgMore: async () => { BK.lt.r.lines = all.slice(); BK.lt.r.next = null; } };
  vm.createContext(ctx);
  const from = books.indexOf('function bkLgOpenWanted('), to = books.indexOf('/* ── the list: a CBList declaration', from);
  vm.runInContext(tsrc + '\n' + books.slice(from, to), ctx);
  return { ctx, BK, opened, said, marked };
}
/** the real T file with the page's few helpers */
function tac() {
  const ctx = { window: { CBMoney: require('../public/engine/money.js') }, esc: String, escJs: String, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), txn: (a, b, n) => (n === 1 ? a : b).replace('{count}', n), bkDate: String, bkMoney: (m) => (m / 100).toFixed(2), BK_CASHBANK: /^1[45]\d\d/, BK: { lt: { sel: { code: '1500' } } }, bkLgOtherWords: () => 'Sales', bkEntryHeadWord: () => 'Entry' };
  vm.createContext(ctx);
  vm.runInContext(tsrc + '\nthis.f = { bkTSplit, bkTHTML };', ctx);
  return ctx.f;
}
const line = (dr, cr, extra) => Object.assign({ date: '2026-12-01', dr_minor: dr, cr_minor: cr, entry_no: 'MJ/1', entry_id: 'id' + dr + '-' + cr }, extra || {});
const draw = (code, opening, closing, lines) => { const f = tac(), reply = { account: { code, name: 'L' }, opening_minor: opening, closing_minor: closing, lines, from: '2026-12-01', to: '2026-12-25' }; return f.bkTHTML(reply, f.bkTSplit(reply, 'AUD'), 'AUD', 'tac', null); };

(async () => {
  await check('ACC-553 the pressed entry on page 2 is read to and opened', async () => {
    const l = ledger();
    l.BK.lt.wantEntry = { id: 'e112', no: 'MJ/2026-27/000112' };
    await l.ctx.bkLgOpenWanted(l.BK.lt.r.lines);
    assert.deepStrictEqual(l.opened, [['111', true]]);
    assert.deepStrictEqual(l.marked, ['111'], 'the row is drawn and brought into view (the grid draws 50 at a time)');
  });
  await check('ACC-553 an entry that is nowhere is said', async () => {
    const l = ledger();
    l.BK.lt.wantEntry = { id: 'zz', no: '' };
    await l.ctx.bkLgOpenWanted(l.BK.lt.r.lines);
    assert.strictEqual(l.opened.length, 0);
    assert.strictEqual(l.said.length, 1);
  });
  await check('ACC-554 a line with no chit opens by press and by keyboard', () => {
    const row = /<div class="tac-row"[^>]*data-testid="tac-debit-0"[^>]*>/.exec(draw('6120', 0, 5000, [line(5000, 0)]))[0];
    assert.ok(/onclick="bkTOpen\(this\)"/.test(row), 'press');
    assert.ok(/tabindex="0"/.test(row) && /onkeydown="bkTKey\(event,this\)"/.test(row), 'keyboard');
  });
  await check('ACC-554 a chit line keeps its sheet', () => {
    assert.ok(/openChitSheet\('c1'\)/.test(draw('6120', 0, 5000, [line(5000, 0, { source_chit_id: 'c1' })])));
  });
  await check('ACC-555 money in / money out only on a bank or cash ledger', () => {
    for (const code of ['6120', '2100', '2210']) { const html = draw(code, 0, 0, []); assert.ok(!/money (in|out)/.test(html), code); assert.ok(/>Debit<\/div>/.test(html) && />Credit<\/div>/.test(html), code); }
    for (const code of ['1400', '1500']) assert.ok(/Debit · money in/.test(draw(code, 0, 0, [])) && /Credit · money out/.test(draw(code, 0, 0, [])), code);
  });
  await check('Athi 25 Dec: the carried lines say opening and closing in words', () => {
    const html = draw('1500', 5200012, 5108843, [line(0, 91169)]);
    assert.ok(/Balance b\/d \(opening balance\)/.test(html) && /Balance c\/d \(closing balance\)/.test(html) && /Balance b\/d \(next period’s opening\)/.test(html));
    assert.ok(!/opening balance/.test(draw('6120', 0, 5000, [line(5000, 0)])), 'a ledger that opens at zero has no opening line');
  });
  await check('Athi 25 Dec: the T keeps the Statement head (period and Opening · Closing)', () => {
    const el = () => ({ style: {}, classList: { has: false, toggle(name, on) { this.has = on; } }, innerHTML: '', hidden: true });
    const nodes = { lg_out: el(), lg_pager: el(), lg_t: el(), lg_t0: el(), lg_t1: el() };
    const ctx = { document: { getElementById: (id) => nodes[id] }, BK: { lt: { sel: { code: '1500' } } }, cbStoreRead: () => 'T', esc: String, bkLtTitle: () => '1500 Bank' };
    vm.createContext(ctx);
    vm.runInContext(tsrc + '\nbkTPaint = function () {};\nbkTApply();', ctx);
    assert.strictEqual(nodes.lg_out.style.display, '');
    assert.strictEqual(nodes.lg_out.classList.has, true);
    assert.ok(/#lg_out\.lg-tview > :not\(\.cbl-title\)\{display:none/.test(read('cap-books-taccount.css')), 'only the head row shows');
  });
  await check('ACC-556 leaving the Bank page by the menu takes the note away', () => {
    const cleared = [];
    const ctx = { location: { hash: '#bank' }, history: { replaceState() {}, pushState() {} }, window: {}, bulkSummarySet: (v) => cleared.push(v) };
    vm.createContext(ctx);
    const from = views.indexOf('const HASH_ALIAS'), to = views.indexOf('/**\n * P2-3', from);
    vm.runInContext(views.slice(from, to), ctx);
    ctx.chromeAddress(['bank', 'Bank']);
    assert.strictEqual(cleared.length, 0, 'stays on Bank');
    ctx.chromeAddress(['tb', 'Trial balance']);
    assert.deepStrictEqual(cleared, [null]);
  });
  if (fails.length) { console.error('daylink-four-1225 FAILED ' + fails.length + '\n  ' + fails.join('\n  ')); process.exitCode = 1; return; }
  console.log('daylink-four-1225: ok');
})();
