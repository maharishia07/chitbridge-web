// @guard
'use strict';
/**
 * The orders of a ledger's lines (public/app/cap-books-ledger-order.js): Amount by size, Balance by the ledger's own side, the foot's words, and the rest of a paged ledger read before another order is shown.
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
const assert = require('node:assert');
const order = require('../public/app/cap-books-ledger-order.js');

let failed = 0;
async function check(name, run) {
  try { await run(); console.log('  ok    ' + name); } catch (failure) { failed++; console.log('  FAIL  ' + name + ' :: ' + String(failure.message).split('\n')[0]); }
}
/* a ledger of `total` lines given 100 at a time; `failAt` = the cursor whose read fails */
function paged(total, failAt) {
  const lines = (from) => Array.from({ length: Math.min(100, total - from) }, (_, i) => ({ n: from + i }));
  const held = { lines: lines(0), next: total > 100 ? 100 : null, total };
  const seen = { reads: 0, failed: 0, painted: [] };
  const page = {
    held: () => seen.gone ? null : held,
    pending: () => null,
    next: async (from) => { seen.reads++; if (from === failAt) throw new Error('no'); return { lines: lines(from), next: from + 100 < total ? from + 100 : null }; },
    join: (into, reply) => { into.lines = into.lines.concat(reply.lines); into.next = reply.next; },
    told: () => {},
    failed: () => { seen.failed++; },
    painted: (_, shown) => { seen.painted.push(shown); }
  };
  return { held, seen, page };
}

(async () => {
  await check('a sales ledger (credit): biggest first is the biggest by size, whatever the sign', () => {
    assert.deepStrictEqual([-5, -245000000, -700].map(order.size).sort((a, b) => b - a), [245000000, 700, 5]);
  });
  await check('a balance on the ledger\'s own side counts up; crossed to the other side it counts below zero', () => {
    assert.deepStrictEqual([order.ownSide(-500, 'income'), order.ownSide(200, 'income'), order.ownSide(500, 'asset'), order.ownSide(-200, 'asset'), order.ownSide(-7, 'liability'), order.ownSide(-7, 'equity'), order.ownSide(7, 'expense')], [500, -200, 500, -200, 7, 7, 7]);
  });
  await check('the foot says the order in force, and says when it holds for the entries read only', () => {
    assert.deepStrictEqual([order.words(null, true), order.words({ key: 'date', dir: 1 }, true), order.words({ key: 'date', dir: -1 }, false), order.words({ key: 'amount', dir: -1 }, true), order.words({ key: 'entry', dir: 1 }, false)],
      [['oldest first'], ['oldest first'], ['newest first'], ['by amount', 'of the entries read only'], ['by entry no.']]);
  });
  await check('oldest first reads nothing', () => {
    const shop = paged(170);
    assert.strictEqual(order.waits(shop.page, { key: 'date', dir: 1 }), null);
    assert.strictEqual(shop.seen.reads, 0);
  });
  await check('another order waits until all 170 are read, then may be shown', async () => {
    const shop = paged(170);
    const wait = order.waits(shop.page, { key: 'amount', dir: -1 });
    assert.strictEqual(shop.held.lines.length, 100);
    assert.strictEqual(await wait, true);
    assert.deepStrictEqual([shop.held.lines.length, shop.held.next], [170, null]);
  });
  await check('a failed page keeps the old order, says so, and leaves the rows as they were', async () => {
    const shop = paged(350, 200);
    assert.strictEqual(await order.waits(shop.page, { key: 'amount', dir: -1 }), false);
    assert.deepStrictEqual([shop.held.lines.length, shop.seen.failed, shop.seen.painted], [100, 1, [null]]);
  });
  await check('a press on another heading stops the reading', async () => {
    const shop = paged(900);
    const first = order.waits(shop.page, { key: 'amount', dir: -1 });
    order.waits(shop.page, { key: 'date', dir: 1 });
    assert.strictEqual(await first, false);
    assert.ok(shop.seen.reads <= 1, 'read ' + shop.seen.reads + ' pages');
  });
  await check('above 2,000 lines it stops at 2,000 and still shows the order (the foot then says of those read)', async () => {
    const shop = paged(5000);
    assert.strictEqual(await order.waits(shop.page, { key: 'amount', dir: -1 }), true);
    assert.deepStrictEqual([shop.held.lines.length, shop.held.next !== null], [order.CAP, true]);
  });
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exitCode = failed ? 1 : 0;
})();
