'use strict';
// @type: unit
/**
 * acc447b-waiting.test.cjs - ACC-447b: a bank line sent to the owner reads "Waiting for the owner" (from the server's open actions, also after a reload), is not "to answer", and the band never says Matched while it waits or when the read failed.
 *
 * OWNS      (1) CBBankWaiting reads the open actions' client_ref (bank:...) and nothing else; the owner seat and the adviser seat read the same list with their own headers (one reader, the read function is the seat's) ·
 *           (2) a failed read is state 'unknown' and no line waits by guess · (3) a line the server holds is group 'waiting', not 'books' (not to answer), a line it does not hold stays 'books' · (4) the status chip: Waiting for the owner / Not known / Matched / In progress
 * CALLED BY ci.yml: node e2e/acc447b-waiting.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (f) => path.join(__dirname, '..', 'public', 'app', f);
const W = require(app('bank-waiting.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
/** the source of a top-level function or const arrow of a file, lifted by its first line to the closing line */
const lift = (file, head) => {
  const src = fs.readFileSync(app(file), 'utf8'), at = src.indexOf(head);
  assert.ok(at >= 0, 'not found: ' + head);
  const end = src.indexOf('\n}', at);
  return src.slice(at, end + 2) + (head.startsWith('const') ? ';' : '');
};
const REF = 'bank:' + 'a'.repeat(24) + '-1', OTHER = 'bank:' + 'b'.repeat(24) + '-1';

(async () => {
  /* (1) the open actions' bank refs, as the api's list sends them */
  const open = { actions: [{ action_id: 'x1', state: 'waiting_accept', client_ref: REF }, { action_id: 'x2', state: 'waiting_review', client_ref: 'manual:entry-7' }, { action_id: 'x3', state: 'open' }] };
  assert.deepStrictEqual(Object.keys(W.refsOf(open)), [REF]);
  assert.deepStrictEqual(W.refsOf(null), {});
  ok('only an open action with a bank client_ref makes a line wait');
  let reads = 0;
  W.reset();
  assert.strictEqual(W.state(), 'unread');
  await W.load(async () => { reads++; return open; });
  assert.strictEqual(W.holdsRef(REF), true);
  assert.strictEqual(W.holdsRef(OTHER), false);
  assert.strictEqual(W.state(), 'known');
  await W.load(async () => { reads++; return open; });
  assert.strictEqual(reads, 1);
  ok('the server\'s list says which line waits; a second ask inside the hold does not read again');
  W.reset();
  await W.load(async () => ({ actions: [] })); /* the reload after the owner accepted: the action is no longer open */
  assert.strictEqual(W.holdsRef(REF), false);
  ok('after the owner accepts, the action is not open and the line no longer waits');

  /* (2) a failed read */
  W.reset();
  await W.load(async () => { throw new Error('refused'); });
  assert.strictEqual(W.state(), 'unknown');
  assert.strictEqual(W.holdsRef(REF), false);
  ok('a failed read is "unknown", never an empty list that reads as nothing waiting');

  /* (3) the group of a row */
  W.reset();
  await W.load(async () => open);
  const ctx = { bkbGroupOf: (status) => (status === 'bank-only' ? 'books' : 'matched'), bkshItemOf: () => null, bankBeforeStart: () => ({ at: {} }) };
  const oneLine = fs.readFileSync(app('cap-bank.js'), 'utf8').split('\n').filter((line) => line.startsWith('const bkbBeforeBooks = '))[0];
  ctx.bkbBeforeBooks = new Function('ctx', 'with (ctx) { return (' + oneLine.replace(/^const bkbBeforeBooks = /, '').replace(/;\s*(\/\*.*\*\/)?\s*$/, '') + '); }')(ctx);
  const group = new Function('ctx', 'with (ctx) { return (' + lift('cap-bank.js', 'const bkbRowGroup = (item) => {').replace(/^const bkbRowGroup = /, '').replace(/;$/, '') + '); }')(ctx);
  assert.strictEqual(group({ status: 'bank-only', i: 0, waiting: true }), 'waiting');
  assert.strictEqual(group({ status: 'bank-only', i: 1, waiting: false }), 'books');
  ok('a line the server holds is "waiting" (not to answer); any other open line stays to answer');

  /* (4) the status chip */
  const chips = (counts, state) => {
    const text = lift('cap-bank-opening.js', 'function bankSummaryChipsHtml(before, mismatch) {');
    const run = new Function('bkbCount', 'CBBankWaiting', 'tx', 'bkbE', text + '; return bankSummaryChipsHtml;');
    return run((key) => counts[key] || 0, { state: () => state }, (words) => words, (words) => words)(false, false);
  };
  const said = (html) => /data-testid="bank-summary-status">([^<]*)</.exec(html)[1];
  assert.strictEqual(said(chips({ waiting: 1 }, 'known')), 'Waiting for the owner');
  assert.strictEqual(said(chips({}, 'unknown')), 'Not known');
  assert.strictEqual(said(chips({}, 'known')), 'Matched');
  assert.strictEqual(said(chips({ books: 2, waiting: 1 }, 'known')), 'In progress');
  ok('the band says Waiting for the owner while a line waits, Not known when the list could not be read, Matched only when nothing waits and the list was read');
  console.log(ran + ' ok');
})().catch((failure) => { console.error('FAIL', failure && failure.message); process.exit(1); });
