/* tests/acc497b-drill-sum-1222.test.cjs — ACC-497b (22 Dec 2026): the entries a statement figure drills to ADD UP to the figure clicked, even when the ledger has more than one page.
 * HAND-COMPUTED  a ledger of 25 entries, opening 0: 20 sales credits of 150.00 (20 x 150.00 = 3,000.00 Cr) and 5 refunds debits of 40.00 (5 x 40.00 = 200.00 Dr) → closing 2,800.00 Cr (280000 minor), the figure clicked.
 *   read with a page of 10 the drill needs 3 reads (10 + 10 + 5), shows all 25 lines, and its total line says "All 25 entries make this figure · movement in the period A$2,800.00 Cr"; the lines drawn, added by sign, are 2,800.00.
 *   a ledger of 4 entries is one read; a ledger past the page cap says the rest is in the ledger itself.
 * LAYERS (DISCIPLINES §7): walk · the 1366 and 390 pictures, cream and dark, are taken on the booked box (PM/CIRCLE-INVENTORY CI-35) · AA contrast: the total line is drawn in the page's own ink, no colour of its own ·
 *   a read that could not be read says so in words, per ledger (asserted below) · every word goes through the string layer, tx/txn/txf (asserted below).
 *   P&L: opening 500.00 Cr, closing 3,300.00 Cr → the line clicked is the movement 2,800.00 Cr; the Balance sheet line is the as-at balance 3,300.00 Cr.
 *   FIT: at 390 the amount's right edge stays inside the viewport (round.cjs measures it on the box: amount_inside).
 * GUARD: put back the single read of ten (limit 10), or drop the total line, and this fails.   CARD 14-accounting/books-reports-drill */
'use strict';
/* modules under test: public/app/cap-books-drill.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-books-drill.js'), 'utf8');
const ledger = (credits, debits) => [].concat(Array.from({ length: credits }, (_, i) => ({ date: 'c' + i, what: 'Sale ' + i, cr_minor: 15000 })), Array.from({ length: debits }, (_, i) => ({ date: 'd' + i, what: 'Refund ' + i, dr_minor: 4000 })));
function world(lines, closing, pageCap) {
  const reads = [];
  const ctx = {
    BK_PAGE: 10, BK_ALL_PAGES: pageCap || 100, esc: (s) => String(s), escJs: String, tx: (s) => s, txf: (s) => s, txn: (a, b, n, v) => (n === 1 ? a : b).replace('{count}', v.count),
    bkDate: String, bkErr: String, bkDrillEntryNo: () => '', bkCarriedWords: () => '', bkMoney: (m) => 'A$' + (m / 100).toFixed(2), bkDrCr: (m, c) => 'A$' + (Math.abs(m) / 100).toLocaleString('en-AU', { minimumFractionDigits: 2 }) + (m < 0 ? ' Cr' : ' Dr'),
    window: { CBMoney: { diffMinor: (a, b) => a - b } }, api: async (name, opts) => { reads.push(opts.query); const at = opts.query.after ? Number(opts.query.after) : 0, end = Math.min(lines.length, at + opts.query.limit); return { currency: 'AUD', lines: lines.slice(at, end), total: lines.length, closing_minor: closing, next: end < lines.length ? String(end) : null }; }
  };
  vm.createContext(ctx); vm.runInContext(src + '\nthis.f = { bkDrillReadAll, bkDrillBody };', ctx);
  return { ctx, reads };
}
(async () => {
  const lines = ledger(20, 5), w = world(lines, -280000);
  const reply = await w.ctx.f.bkDrillReadAll('4000', '2026-07-01', '2027-06-30');
  assert.strictEqual(w.reads.length, 3, '10 + 10 + 5 = three reads'); assert.strictEqual(reply.lines.length, 25); assert.ok(!reply.next);
  assert.ok(w.reads.every((q) => q.limit === 10 && !('order' in q)), 'oldest first, never the cut "limit 10, newest" of before');
  const html = w.ctx.f.bkDrillBody('4000', reply, 'a', 'b', 'pl', 'Profit and loss', null);
  assert.strictEqual((html.match(/data-testid="drill-line-4000-/g) || []).length, 25, 'every entry is drawn');
  assert.ok(/<div class="bk-drill-lines" role="region" tabindex="0" aria-label="Entries · 4000" data-testid="drill-lines-4000">/.test(html) && html.indexOf('</div></div><div style="margin-top:4px">') > 0, 'LW25-06: the entries stand in a named box of their own, the figure line under it');
  assert.ok(/All 25 entries make this figure · movement in the period A\$2,800\.00 Cr/.test(html), 'the total line carries the figure');
  const drawn = reply.lines.reduce((sum, line) => sum + (line.cr_minor || 0) - (line.dr_minor || 0), 0);
  assert.strictEqual(drawn, 280000, '20 x 150.00 - 5 x 40.00 = 2,800.00: the entries add up to the figure');
  assert.strictEqual(drawn, -(-280000) * 1, 'the same value the total line shows');
  const pl = await w.ctx.f.bkDrillReadAll('4000', 'a', 'b'); pl.opening_minor = -50000; pl.closing_minor = -330000;
  assert.ok(/movement in the period A\$2,800\.00 Cr/.test(w.ctx.f.bkDrillBody('4000', pl, 'a', 'b', 'pl', 'Profit and loss', null)), 'a Profit and loss line: the period movement (3,300.00 less 500.00 Cr = 2,800.00), not the ledger balance');
  assert.ok(/balance A\$3,300\.00 Cr/.test(w.ctx.f.bkDrillBody('4000', pl, 'a', 'b', 'bs', 'Balance sheet', null)), 'a Balance sheet line: the balance as at the end');
  const small = world(ledger(4, 0), -60000); const r2 = await small.ctx.f.bkDrillReadAll('4000', 'a', 'b');
  assert.strictEqual(small.reads.length, 1); assert.ok(!/more entries are in the ledger itself/.test(small.ctx.f.bkDrillBody('4000', r2, 'a', 'b', 'pl', 'P', null)));
  const capped = world(ledger(40, 0), -600000, 2); const r3 = await capped.ctx.f.bkDrillReadAll('4000', 'a', 'b');
  assert.strictEqual(capped.reads.length, 2); assert.ok(/more entries are in the ledger itself/.test(capped.ctx.f.bkDrillBody('4000', r3, 'a', 'b', 'pl', 'P', null)));
  const words = world([], 0); const failed = words.ctx.f.bkDrillBody('4000', { failed: 'could not be read' }, 'a', 'b', 'pl', 'P', null);
  assert.ok(/drill-failed-4000/.test(failed) && /could not be read/.test(failed), 'a ledger that could not be read says so in words');
  const said = []; const loud = world(lines, -280000); loud.ctx.txn = (a, b, n, v) => { said.push(a); return a.replace('{count}', v.count); };
  const r4 = await loud.ctx.f.bkDrillReadAll('4000', 'a', 'b'); loud.ctx.f.bkDrillBody('4000', r4, 'a', 'b', 'pl', 'P', null); assert.ok(said.length >= 1, 'the total line words go through the string layer (txn)');
  /* FIT at 390: the amount never shrinks, the text column ellipsizes, the block is at most one screen wide (the box run measures the amount's right edge against the viewport at 390) */
  assert.ok(/class="num" style="white-space:nowrap;flex:none"/.test(html) && /text-overflow:ellipsis;text-align:start;min-width:0/.test(html) && /max-width:calc\(100vw - 56px\)/.test(html), 'the drill row keeps its amount on screen');
  console.log('acc497b-drill-sum: ok');
})().catch((e) => { console.error(e); process.exit(1); });
