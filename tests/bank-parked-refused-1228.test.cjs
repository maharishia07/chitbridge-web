'use strict';
// @type: unit
/**
 * bank-parked-refused-1228.test.cjs - a refused read of the parked lines never looks like "nothing parked" (the owner's firm, 28 Dec 2026).
 * OWNS      a 403 or 404 of GET /books/suspense/items draws the failure card where the strip stands; only the cost-blind refusal (said elsewhere on the page) draws nothing.
 * CALLED BY node tests/bank-parked-refused-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
/* the parked lines are read by the Suspense ledger's list; the card stands above that ledger */
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-suspense-list.js'), 'utf8');

async function stripAfter(failure) {
  const placed = [];
  const host = { parentNode: { insertBefore: (panel) => placed.push(panel) } };
  const box = {
    EP: {}, BK: { lt: { model: [{ ctrl: [], groups: [{ accts: [{ code: '2900', role: 'suspense' }] }] }] } }, tx: (words) => words,
    scrErr: (error) => '<p data-testid="card">' + error.status + '</p>',
    api: () => Promise.reject(failure),
    document: { getElementById: (id) => (id === 'lg_out' ? host : null), createElement: () => ({ innerHTML: '' }) }
  };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(source, box);
  await box.bkSuspenseAged({ to: '2026-12-28' }, { code: '2900' });
  return placed.map((panel) => panel.innerHTML).join('');
}

(async () => {
  for (const failure of [{ status: 403, code: 'NOT_ALLOWED' }, { status: 404 }, { status: 500 }]) {
    assert.ok((await stripAfter(failure)).includes('data-testid="card"'), failure.status + ' is said');
    console.log('ok  a ' + failure.status + ' is a card, never nothing');
  }
  assert.strictEqual(await stripAfter({ status: 403, code: 'COST_BLIND' }), '');
  console.log('ok  cost-blind: the page says it elsewhere');
})().catch((error) => { console.error(error); process.exitCode = 1; });
