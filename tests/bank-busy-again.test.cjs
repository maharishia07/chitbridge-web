/* tests/bank-busy-again.test.cjs — FIN-210 (REQ-BACKGROUND-RUN B8, B25): a busy server is waited for and sent the SAME call again, never one call per line; the accepted marks go with each part. */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const app = path.join(__dirname, '..', 'public', 'app');
const Post = require(path.join(app, 'bank-preview-post.js'));

const lines = ['a', 'b', 'c'].map((key) => ({ key: key, event: { type: 'expense_paid' } }));
const emptyPreview = () => ({ results: {}, billPick: {}, notBill: {}, dupAck: {}, ticks: {}, interest: {}, loan: {}, currency: 'AUD', receipt: {}, keep: {}, invoice: {}, feeTax: {} });
const busy = () => Object.assign(new Error('The server is busy. Wait 5 seconds, then send it again.'), { status: 503, retryAfter: 5 });

/** a door that is busy `times` times, then adds everything; what it was sent and how long was waited */
function door(times, failure) {
  const seen = { calls: [], waits: [] };
  const opts = {
    post: { many: async (items) => { seen.calls.push(items.map((one) => one.key).join(',')); if (seen.calls.length <= times) throw (failure || busy()); return items.map((one, at) => ({ ok: true, entry_no: 'E' + at })); } },
    wait: async (ms) => { seen.waits.push(ms); }
  };
  return { opts: opts, seen: seen };
}

(async () => {
  /* B8: one 503 gives one more call with the same lines, after the time the server named */
  let one = door(1), preview = emptyPreview();
  assert.strictEqual(await Post.postRun(one.opts, preview, lines), true);
  assert.deepStrictEqual(one.seen.calls, ['a,b,c', 'a,b,c']);
  assert.deepStrictEqual(one.seen.waits, [5000]);
  assert.deepStrictEqual(lines.map((line) => preview.results[line.key].entry_no), ['E0', 'E1', 'E2']);
  /* still busy after five calls: the lines stay with the server's own words, and the sender is NOT told to go line by line */
  one = door(99); preview = emptyPreview();
  assert.strictEqual(await Post.postRun(one.opts, preview, lines), true);
  assert.strictEqual(one.seen.calls.length, 5);
  assert.deepStrictEqual(lines.map((line) => preview.results[line.key].ok), [false, false, false]);
  assert.strictEqual(preview.results.a.why, busy().message);
  /* any other failure: as before, line by line, no wait (503 without a time is "arrives after the next update") */
  one = door(99, Object.assign(new Error('not set up'), { status: 503, retryAfter: 0 }));
  assert.strictEqual(await Post.postRun(one.opts, emptyPreview(), lines), false);
  assert.strictEqual(one.seen.calls.length, 1);
  assert.deepStrictEqual(one.seen.waits, []);
  assert.ok(fs.readFileSync(path.join(app, 'cap-bank-post.js'), 'utf8').includes('failure.status === 503 && failure.retryAfter > 0) throw failure'), 'the adapter hands a busy answer up, it does not turn it into line-by-line');

  /* B25: after a part, each line that went in is marked with its entry; a held, a refused and a not yet sent line is not */
  const marks = [], results = {};
  const page = { BKSH: { ctl: { view: () => ({ results: results, items: [{ key: 'r0', rule: 'learned', learned_id: 'x1' }] }) } }, console: console, setTimeout: setTimeout };
  const rows = [0, 1, 2, 3].map((i) => ({ i: i, key: 'row' + i, how: 'typed', status: 'unmatched' }));
  Object.assign(page, {
    bkshBook: () => ({ parsed: { lines: rows }, rows: rows }),
    bkshPairing: () => ({ line_refs: ['r0', 'r1', 'r2', 'r3'] }),
    bankStoreBatch: (run) => run(),
    bkshHowRule: (row, ref) => (page.BKSH.ruleOf[ref] ? Object.assign({}, row, { how: 'rule:' + page.BKSH.ruleOf[ref] }) : row),
    bankAccept: (row) => { marks.push([row.key, row.how, row.books[0].entry_no]); rows[row.i].status = 'accepted'; }
  });
  vm.createContext(page);
  vm.runInContext(fs.readFileSync(path.join(app, 'bank-bulk.js'), 'utf8'), page);
  Object.assign(results, { r0: { ok: true, entry_no: 'E1' }, r1: { ok: true, held: true }, r2: { ok: false, why: 'no' } });
  vm.runInContext('bulkAcceptPart()', page);
  assert.deepStrictEqual(marks, [['row0', 'rule:x1', 'E1']]);
  /* the second part: only the new line is marked, the first is not marked twice */
  results.r3 = { ok: true, duplicate: true, entry_no: 'E4' };
  vm.runInContext('bulkAcceptPart()', page);
  assert.deepStrictEqual(marks.slice(1), [['row3', 'typed', 'E4']]);
  console.log('bank-busy-again: OK');
})().catch((failure) => { console.error(failure); process.exit(1); });
