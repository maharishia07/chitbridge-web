'use strict';
// @type: unit
/**
 * acc447b-waiting.test.cjs - ACC-447b: a bank line sent to the owner reads "Waiting for the owner" (from the server's open actions, also after a reload), is not "to answer", and the band never says Matched while it waits or when the read failed.
 *
 * OWNS      (1) the OLD behaviour, which fails on develop: a line the server holds counts in "to answer" and the band says Matched · (2) CBBankWaiting reads the open actions' client_ref (bank:...) and nothing else; the owner seat and the adviser seat read the same list with their own headers (the read function is the seat's) ·
 *           (3) a failed read, or a list not read to its end (101 open actions, 100 came back), is state 'unknown' and no line waits by guess · (4) the status chip: Waiting for the owner / Not known / Matched / In progress
 * CALLED BY ci.yml: node e2e/acc447b-waiting.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const app = (f) => path.join(__dirname, '..', 'public', 'app', f);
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
  /* (1) the old behaviour: a held line is "to answer", and the band says Matched */
  const ctx = { bkbGroupOf: (status) => (status === 'bank-only' ? 'books' : 'matched'), bkshItemOf: () => null, bankBeforeStart: () => ({ at: {} }) };
  const oneLine = fs.readFileSync(app('cap-bank.js'), 'utf8').split('\n').filter((line) => line.startsWith('const bkbBeforeBooks = '))[0];
  ctx.bkbBeforeBooks = oneLine ? new Function('ctx', 'with (ctx) { return (' + oneLine.replace(/^const bkbBeforeBooks = /, '').replace(/;\s*(\/\*.*\*\/)?\s*$/, '') + '); }')(ctx) : () => false;
  const group = new Function('ctx', 'with (ctx) { return (' + lift('cap-bank.js', 'const bkbRowGroup = (item) => {').replace(/^const bkbRowGroup = /, '').replace(/;$/, '') + '); }')(ctx);
  assert.strictEqual(group({ status: 'bank-only', i: 0, waiting: true }), 'waiting', 'a line the server holds for the owner still counts in "to answer"');
  assert.strictEqual(group({ status: 'bank-only', i: 1, waiting: false }), 'books');
  ok('a line the server holds is "waiting" (not to answer); any other open line stays to answer');
  /* the page's REAL bankLineCounts (cap-bank-rows.js, the whole file) over lines of the named groups */
  const countsOf = (groups) => {
    const rows = [].concat(...Object.keys(groups).map((group) => Array.from({ length: groups[group] }, () => ({ group }))));
    const page = require('vm').createContext({ BANK_PAGE: { rows }, bkbRowGroup: (found) => found.group });
    require('vm').runInContext(fs.readFileSync(app('cap-bank-rows.js'), 'utf8'), page);
    return page.bankLineCounts;
  };
  const chips = (counts, state) => {
    const text = lift('cap-bank-opening.js', 'function bankSummaryChipsHtml(before, mismatch) {');
    const run = new Function('bankLineCounts', 'CBBankWaiting', 'tx', 'bkbE', text + '; return bankSummaryChipsHtml;');
    return run(countsOf(counts), { state: () => state }, (words) => words, (words) => words)(false, false);
  };
  const said = (html) => /data-testid="bank-summary-status">([^<]*)</.exec(html)[1];
  assert.strictEqual(said(chips({ waiting: 1 }, 'known')), 'Waiting for the owner', 'the band says Matched while a line waits for the owner');
  assert.strictEqual(said(chips({}, 'unknown')), 'Not known', 'the band says Matched after a failed read');
  assert.strictEqual(said(chips({}, 'known')), 'Matched');
  assert.strictEqual(said(chips({ books: 2, waiting: 1 }, 'known')), 'In progress');
  ok('the band says Waiting for the owner while a line waits, Not known when the list could not be read, Matched only when nothing waits and the list was read');

  /* (2) the open actions' bank refs, as the api's list sends them */
  const W = require(app('bank-waiting.js'));
  const open = { actions: [{ action_id: 'x1', state: 'waiting_review', client_ref: REF }, { action_id: 'x2', state: 'waiting_accept', client_ref: 'manual:entry-7' }, { action_id: 'x3', state: 'open' }] };
  assert.deepStrictEqual(Object.keys(W.refsOf(open)), [REF]);
  assert.deepStrictEqual(W.refsOf(null), {});
  ok('only an open action with a bank client_ref makes a line wait (waiting_review too: the owner may accept it unreviewed)');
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
  assert.strictEqual(W.state(), 'known');
  ok('after the owner accepts, the action is not open and the line no longer waits');

  /* (3) a failed read, and a list not read to its end */
  W.reset();
  await W.load(async () => { throw new Error('refused'); });
  assert.strictEqual(W.state(), 'unknown');
  assert.strictEqual(W.holdsRef(REF), false);
  ok('a failed read is "unknown", never an empty list that reads as nothing waiting');
  const many = Array.from({ length: 101 }, (_, n) => ({ action_id: 'a' + n, state: 'waiting_review', client_ref: n === 100 ? REF : 'bank:' + String(n).padStart(24, '0') + '-1' }));
  const pageOf = (size) => async (page) => ({ actions: many.slice((page - 1) * size, page * size), total: 101, page, limit: size });
  W.reset();
  await W.load(() => W.readPages(pageOf(100)));
  assert.strictEqual(W.state(), 'known');
  assert.strictEqual(W.holdsRef(REF), true);
  ok('101 open actions: every page is read, and the 101st line waits');
  W.reset();
  await W.load(async () => ({ actions: many.slice(0, 100), total: 101 })); /* a reply that stopped at the first page */
  assert.strictEqual(W.state(), 'unknown');
  assert.strictEqual(W.holdsRef(REF), false);
  const stuck = await W.readPages(async () => ({ actions: [], total: 101 }));
  assert.strictEqual(stuck.complete, false);
  ok('a list shorter than the server\'s own total is "unknown", never "known"');
  console.log(ran + ' ok');
})().catch((failure) => { console.error('FAIL', failure && failure.message); process.exit(1); });
