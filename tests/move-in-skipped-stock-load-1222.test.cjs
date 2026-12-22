/* move-in-skipped-stock-load-1222.test.cjs — T1: Move in's skipped rows and trial-balance proof (cap-move-in-skipped.js) and the Stock list (cap-stock.js), LOADED and CALLED (22 Dec 2026, cov-07-1222)
 * OWNS      public/app/cap-move-in-skipped.js: the Action/Line/What/Why columns, the skipped list, the proof sentence and count, the proof list, the .csv download, start again;
 *           public/app/cap-stock.js: CBStock.mount and its read, columns, batch lines, head, filters, sorts, search and empty and error words.
 *           Both load under their REAL absolute file names (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand.
 * CALLED BY the web CI run (node tests/move-in-skipped-stock-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page, a recorded api, a captured CBList config. Dates for the expiry words are made from today (the expired one is year 2000, the far one 2999).
 *           Not done here (inline in a .html): nothing.
 * CARD      14-accounting/move-in-from-xero-quickbooks · 13-inventory-and-stock/stock-on-hand
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 700));
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };
const txf = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k]);
const ymd = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

function page(file, extra) {
  const log = { mounts: [], resets: [], blobs: [], revoked: [], timers: [], logs: [], clicks: 0, appended: [], removed: 0, fresh: 0, st: [], api: [], destroyed: 0, refresh: 0 };
  const nodes = {};
  const box = Object.assign({
    console, esc, tx: (s) => s, txf, EP: {}, cblog: (lvl, m) => log.logs.push([lvl, m]),
    txn: (one, many, n, o) => (n === 1 ? one : many).replace('{count}', n).replace('{match}', o.match),
    bkDrCr: (v, c) => 'DC' + v + c, bkCur: () => 'AUD',
    document: {
      getElementById: (id) => nodes[id] || null,
      createElement: () => ({ click: () => { log.clicks++; }, remove: () => { log.removed++; if (log.removeBoom) throw new Error(log.removeBoom); } }),
      body: { appendChild: (n) => log.appended.push(n) },
    },
    CBList: { reset: (k) => log.resets.push(k), mount: (host, cfg) => { log.mounts.push({ host, cfg }); return { refresh: () => { log.refresh++; }, destroy: () => { log.destroyed++; } }; } },
    Blob: class { constructor(parts, o) { this.parts = parts; this.type = o.type; } },
    URL: { createObjectURL: (b) => { log.blobs.push(b); return 'blob:1'; }, revokeObjectURL: (u) => log.revoked.push(u) },
    setTimeout: (fn) => { log.timers.push(fn); },
    miFresh: () => { log.fresh++; },
    MOVE_IN_VIEW: { out: null, f: {}, st: { reset: () => log.st.push('reset'), paint: () => log.st.push('paint') } },
    api: async (key, o) => { log.api.push([key, o]); return {}; },
    CBLocale: { date: (d) => 'D(' + d + ')', number: (n) => 'N' + n },
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log, nodes };
}
const col = (cols, key) => cols.filter((c) => c.key === key)[0];

(async () => {
  await say('the skipped list columns: Line, What, Action (Held when a code stands, else Skipped), Why', async () => {
    const p = page('cap-move-in-skipped.js');
    const cols = p.box.miSkippedColumns();
    same(cols.map((c) => c.key), ['line', 'what', 'state', 'why']);
    same(cols.map((c) => c.prio), [4, 1, 2, 3]);
    assert.strictEqual(col(cols, 'line').cell({ line: 7 }), '7');
    assert.strictEqual(col(cols, 'what').cell({ what: 'Invoice 5' }), 'Invoice 5');
    assert.strictEqual(col(cols, 'what').cell({}), '');
    assert.strictEqual(col(cols, 'why').cell({ why: 'No date' }), 'No date');
    assert.strictEqual(col(cols, 'why').cell({ why: null }), '');
    assert.strictEqual(col(cols, 'state').cell({ line: 3, code: 'ACC' }), '<span class="step amber" data-testid="mi-state-3">Held</span>');
    assert.strictEqual(col(cols, 'state').cell({ line: 4 }), '<span class="step " data-testid="mi-state-4">Skipped</span>');
  });

  await say('miPaintSkipped: no box or no result paints nothing; no rows says so; rows mount the list with their line as the id', async () => {
    const p = page('cap-move-in-skipped.js');
    p.box.miPaintSkipped();
    p.nodes.mi_skipped = { innerHTML: '' };
    p.box.miPaintSkipped();
    assert.strictEqual(p.nodes.mi_skipped.innerHTML, '');
    p.box.MOVE_IN_VIEW.out = { rows: [] };
    p.box.miPaintSkipped();
    assert.strictEqual(p.nodes.mi_skipped.innerHTML, '<div style="color:var(--grey);font-size:var(--fs-1)">Nothing was skipped</div>');
    const rows = [{ line: 9, what: 'Bill', why: 'No supplier' }, { line: 2, what: 'Pay', why: 'Bad date' }];
    p.box.MOVE_IN_VIEW.out = { rows };
    p.box.miPaintSkipped();
    same(p.log.resets, ['movein-skipped']);
    const cfg = p.log.mounts[0].cfg;
    assert.strictEqual(p.log.mounts[0].host, p.nodes.mi_skipped);
    assert.strictEqual(cfg.key, 'movein-skipped');
    assert.strictEqual(cfg.rows(), rows);
    assert.strictEqual(cfg.id(rows[0]), 9);
    assert.strictEqual(cfg.rowTid(rows[0]), 'mi-skip-9');
    assert.strictEqual(cfg.search(rows[0]), 'Bill No supplier');
    assert.strictEqual(cfg.sorts[0].cmp(rows[0], rows[1]), 7);
    assert.strictEqual(cfg.sorts[0].label, 'File order');
    assert.strictEqual(cfg.empty.title, 'Nothing was skipped');
    same(cfg.columns.map((c) => c.key), ['line', 'what', 'state', 'why']);
    p.box.MOVE_IN_VIEW.out = { rows: undefined };
    p.box.miPaintSkipped();
    has(p.nodes.mi_skipped.innerHTML, 'Nothing was skipped');
  });

  await say('miProofCountHTML and miProofHTML: how many ledgers match, the server\'s state in words, room for the list only when there are differences', async () => {
    const p = page('cap-move-in-skipped.js');
    assert.strictEqual(p.box.miProofCountHTML({ compared: 0 }), '');
    assert.strictEqual(p.box.miProofCountHTML({}), '');
    assert.strictEqual(p.box.miProofCountHTML({ compared: 3, differences: [{}] }), '<div data-testid="mi-proof-count" style="margin-bottom:6px">2 of 3 accounts match</div>');
    has(p.box.miProofCountHTML({ compared: 1 }), '1 of 1 account matches');
    has(p.box.miProofCountHTML({ compared: 1, differences: [{}, {}] }), '0 of 1 account matches');
    assert.strictEqual(p.box.miProofHTML(null), '');
    assert.strictEqual(p.box.miProofHTML({}), '');
    const ok = p.box.miProofHTML({ compare: { state: 'matched', compared: 2, differences: [] } });
    has(ok, 'data-testid="mi-proof-state" data-state="matched" style="font-weight:600;margin-bottom:6px">Our books match their trial balance, ledger by ledger.</div>');
    has(ok, '2 of 2 accounts match');
    has(ok, 'id="mi_proof" data-testid="mi-proof-list" style="min-height:0px"');
    const diff = p.box.miProofHTML({ compare: { state: 'explained', compared: 2, differences: [{}] } });
    has(diff, 'Our books differ from their trial balance, and every difference is explained.');
    has(diff, 'style="min-height:160px"');
    has(p.box.miProofHTML({ compare: { state: 'odd', compared: 0 } }), '>The proof was read.</div>');
  });

  await say('miProofColumns and miPaintProof: ledger, theirs, ours, difference as debit/credit, the reason in words; the list mounts only with differences', async () => {
    const p = page('cap-move-in-skipped.js');
    const cols = p.box.miProofColumns();
    same(cols.map((c) => c.key), ['ledger', 'theirs', 'ours', 'difference', 'why']);
    const row = { code: '1-100', name: 'Cash', theirs_minor: 100, ours_minor: 80, difference_minor: 20, explained_by: 'suspense' };
    assert.strictEqual(col(cols, 'ledger').cell(row), '1-100 Cash');
    assert.strictEqual(col(cols, 'ledger').cell({ name: 'Cash' }), 'Cash');
    assert.strictEqual(col(cols, 'theirs').cell(row), 'DC100AUD');
    assert.strictEqual(col(cols, 'ours').cell(row), 'DC80AUD');
    assert.strictEqual(col(cols, 'difference').cell(row), 'DC20AUD');
    assert.strictEqual(col(cols, 'why').cell(row), 'Sits in Suspense until the rest arrives.');
    assert.strictEqual(col(cols, 'why').cell({ explained_by: 'unmapped_account' }), 'They have a ledger we do not: move the chart of accounts in first.');
    assert.strictEqual(col(cols, 'why').cell({ explained_by: 'unexplained' }), 'Not explained yet.');
    assert.strictEqual(col(cols, 'why').cell({ explained_by: 'other' }), '');
    p.box.miPaintProof();
    p.nodes.mi_proof = { innerHTML: '' };
    p.box.miPaintProof();
    p.box.MOVE_IN_VIEW.out = { compare: { differences: [] } };
    p.box.miPaintProof();
    assert.strictEqual(p.log.mounts.length, 0);
    const differences = [{ code: 'B', name: 'Bank' }, { name: 'Alpha', explained_by: 'suspense' }, { code: 'A', name: 'Cash' }];
    p.box.MOVE_IN_VIEW.out = { compare: { differences } };
    p.box.miPaintProof();
    same(p.log.resets, ['movein-proof']);
    const cfg = p.log.mounts[0].cfg;
    assert.strictEqual(cfg.rows(), differences);
    assert.strictEqual(cfg.id(differences[0]), 'B');
    assert.strictEqual(cfg.id(differences[1]), 'Alpha');
    assert.strictEqual(cfg.rowTid(differences[1]), 'mi-proof-Alpha');
    assert.strictEqual(cfg.search(differences[1]), ' Alpha suspense');
    assert.ok(cfg.sorts[0].cmp(differences[2], differences[0]) < 0, 'A before B');
    assert.ok(cfg.sorts[0].cmp(differences[2], differences[1]) < 0, 'A before Alpha');
  });

  await say('miDownload: a .csv of line, what, why with quotes doubled, named for the kind; the link is cleaned up after, and a failed clean-up is logged', async () => {
    const p = page('cap-move-in-skipped.js');
    p.box.MOVE_IN_VIEW.out = { rows: [{ line: 2, what: 'a "b"', why: null }, { line: 5, what: 'x', why: 'no, date' }] };
    p.box.MOVE_IN_VIEW.f = { kind: 'bank' };
    p.box.miDownload();
    assert.strictEqual(p.log.blobs[0].type, 'text/csv');
    assert.strictEqual(p.log.blobs[0].parts[0], 'line,what,why\n"2","a ""b""",""\n"5","x","no, date"\n');
    assert.strictEqual(p.log.appended[0].download, 'skipped-bank.csv');
    assert.strictEqual(p.log.appended[0].href, 'blob:1');
    assert.strictEqual(p.log.clicks, 1);
    p.log.timers[0]();
    same(p.log.revoked, ['blob:1']);
    assert.strictEqual(p.log.removed, 1);
    p.box.MOVE_IN_VIEW.out = null;
    p.box.MOVE_IN_VIEW.f = {};
    p.box.miDownload();
    assert.strictEqual(p.log.blobs[1].parts[0], 'line,what,why\n');
    assert.strictEqual(p.log.appended[1].download, 'skipped-rows.csv');
    p.log.removeBoom = 'link gone';
    p.log.timers[1]();
    same(p.log.logs, [['warn', 'move-in: the skipped-rows download link was not cleaned up — link gone']]);
    const quiet = page('cap-move-in-skipped.js', { cblog: undefined });
    quiet.log.removeBoom = 'x';
    quiet.box.MOVE_IN_VIEW.f = {};
    quiet.box.miDownload();
    quiet.log.timers[0]();
    assert.strictEqual(quiet.log.removed, 1);
  });

  await say('miAgain: starts fresh and resets and repaints the screen when there is one', async () => {
    const p = page('cap-move-in-skipped.js');
    p.box.miAgain();
    same(p.log.st, ['reset', 'paint']);
    assert.strictEqual(p.log.fresh, 1);
    p.box.MOVE_IN_VIEW.st = null;
    p.box.miAgain();
    assert.strictEqual(p.log.fresh, 2);
    same(p.log.st, ['reset', 'paint']);
  });

  const BAL = { p1: { name: 'Rice', unit: 'kg', qty: '5', lots: [{ lot: 'L1', qty: 4, expires_at: '2000-01-01' }, { lot: 'L2', qty: 1, expires_at: '2999-01-01' }] }, p2: { name: 'Salt', qty: -2 }, p3: null, p4: { qty: 0 } };
  const stock = async (reply, extra) => {
    const p = page('cap-stock.js', Object.assign({ api: async (key, o) => { p.log.api.push([key, o]); if (reply && reply.__throw) throw reply.__throw; return reply; } }, extra || {}));
    const host = { innerHTML: '', querySelector: (sel) => ({ sel }) };
    p.host = host;
    p.handle = p.box.CBStock.mount(host);
    await settle();
    p.cfg = p.log.mounts[p.log.mounts.length - 1].cfg;
    return p;
  };

  await say('CBStock.mount: registers the endpoint, draws the slot, reads the shop\'s stock with batches, and keeps each item\'s name, unit, number and batches', async () => {
    const p = await stock({ balances: BAL });
    assert.strictEqual(p.box.EP.stockOnHand.p, '/api/till/stock');
    assert.strictEqual(p.host.innerHTML, '<div id="ops_stock" class="op-list" data-testid="ops-stock"></div>');
    same(p.log.mounts[0].host, { sel: '#ops_stock' });
    same(p.log.api, [['stockOnHand', { query: { detail: '1' } }]]);
    same(p.cfg.rows().map((r) => [r.id, r.name, r.unit, r.qty, r.lots.length]), [['p1', 'Rice', 'kg', 5, 2], ['p2', 'Salt', null, -2, 0], ['p3', null, null, 0, 0], ['p4', null, null, 0, 0]]);
    assert.strictEqual(p.cfg.state(), null);
    assert.strictEqual(p.cfg.key, 'ops-stock');
    assert.strictEqual(p.cfg.id({ id: 'p1' }), 'p1');
    assert.strictEqual(p.cfg.rowTid({ id: 'p1' }), 'stock-row-p1');
    assert.strictEqual(p.log.refresh, 2, 'the list is refreshed as the read starts and as it ends');
    p.box.CBStock.mount(p.host);
    assert.strictEqual(p.log.destroyed, 1, 'a second mount drops the first list');
    assert.strictEqual(p.log.api.length, 1, 'rows are kept, so no second read');
  });

  await say('CBStock: loading, error (the 429 busy sentence when the shell has one), not-ready and plain empty words; retry reads again', async () => {
    const waiting = page('cap-stock.js', { api: () => new Promise(() => {}) });
    waiting.box.CBStock.mount({ innerHTML: '', querySelector: () => ({}) });
    assert.strictEqual(waiting.log.mounts[0].cfg.state(), 'loading');
    const sick = await stock({ __throw: new Error('boom') });
    assert.strictEqual(sick.cfg.state(), 'error');
    same(sick.log.logs, [['error', 'stock: GET /api/till/stock failed — boom']]);
    same(sick.cfg.error(), { title: 'Could not read your stock.', sub: 'Nothing was changed. Try again in a moment.' });
    const busy = await stock({ __throw: Object.assign(new Error('slow'), { status: 429, retryAfter: 7 }) }, { CBShell: { busySentence: (s) => 'Busy, wait ' + s + 's' } });
    same(busy.cfg.error(), { title: 'Busy, wait 7s' });
    const off = await stock({ not_ready: true, says: 'Switch it on in Settings' });
    same(off.cfg.empty(), { title: 'Switch it on in Settings' });
    const off2 = await stock({ not_ready: true });
    same(off2.cfg.empty(), { title: 'Stock is not switched on for this shop yet.' });
    const none = await stock({ balances: {} });
    same(none.cfg.empty(), { title: 'No stock moved yet.', sub: 'A product shows here once a delivery is received or a sale is made.' });
    same(none.cfg.head(), { title: 'Stock', chips: [], notices: [] });
    sick.box.CBStock.load();
    sick.cfg.onRetry();
    await settle();
    assert.ok(sick.log.api.length >= 2, 'the retry read again');
  });

  await say('the columns: item name (or its short id), on hand with the unit and the below-zero and none-left tags, batches with the soonest expiry', async () => {
    const p = await stock({ balances: BAL });
    const cols = p.cfg.columns();
    same(cols.map((c) => c.key), ['name', 'qty', 'lots']);
    const rows = p.cfg.rows();
    assert.strictEqual(col(cols, 'name').cell(rows[0]), 'Rice');
    assert.strictEqual(col(cols, 'name').cell({ id: 'abcdefghij', name: null }), 'No name yet (abcdefgh)');
    assert.strictEqual(col(cols, 'qty').tid(rows[0]), 'stock-qty-p1');
    assert.strictEqual(col(cols, 'qty').cell(rows[0]), 'N5 <span class="sub">kg</span>');
    assert.strictEqual(col(cols, 'qty').cell(rows[1]), '<span class="tag red" data-testid="stock-below-p2">⚠ N-2 · below zero</span>');
    assert.strictEqual(col(cols, 'qty').cell(rows[3]), '<span class="tag amber">N0 · none left</span>');
    assert.strictEqual(col(cols, 'lots').cell(rows[1]), '<span class="sub">not kept by batch</span>');
    assert.strictEqual(col(cols, 'lots').cell(rows[0]), '2 batches · <span class="tag red">expired D(2000-01-01)</span>');
    const soon = ymd(10), far = '2999-01-01';
    assert.strictEqual(col(cols, 'lots').cell({ lots: [{ expires_at: soon }] }), '1 batch · <span class="tag amber">expires D(' + soon + ')</span>');
    assert.strictEqual(col(cols, 'lots').cell({ lots: [{ expires_at: far }] }), '1 batch · <span class="sub">expires D(' + far + ')</span>');
    assert.strictEqual(col(cols, 'lots').cell({ lots: [{ expires_at: null }] }), '1 batch · <span class="sub">no expiry kept</span>');
    assert.strictEqual(col(cols, 'name').sort, 'az');
    assert.strictEqual(col(cols, 'qty').sort, 'least');
    assert.strictEqual(col(cols, 'lots').sort, 'expiry');
  });

  await say('next: a product without batches says one count for all of it; with batches each line shows lot, number, unit and its expiry', async () => {
    const p = await stock({ balances: BAL });
    const rows = p.cfg.rows();
    assert.strictEqual(p.cfg.next(rows[1]), '<div class="sub" data-testid="stock-next-p2">This product is not kept by batch — one count for all of it.</div>');
    assert.strictEqual(p.cfg.next(rows[0]), '<div data-testid="stock-next-p1"><div class="op-lot"><b class="mono">L1</b> · N4 kg · <span class="tag red">expired D(2000-01-01)</span></div><div class="op-lot"><b class="mono">L2</b> · N1 kg · <span class="sub">expires D(2999-01-01)</span></div></div>');
    assert.strictEqual(p.cfg.next({ id: 'q', lots: [{ lot: 'Z', qty: 2, expires_at: null }] }), '<div data-testid="stock-next-q"><div class="op-lot"><b class="mono">Z</b> · N2 · <span class="sub">no expiry kept</span></div></div>');
  });

  await say('head, search, filters and sorts: counts and the below-zero notice; search over name, unit and lots; amount and expiry filters; four orders', async () => {
    const p = await stock({ balances: BAL });
    const rows = p.cfg.rows();
    same(p.cfg.head(), { title: 'Stock', chips: [{ text: '4 items', tid: 'stock-count' }], notices: [{ text: '1 below zero — count it', cls: 'bad', tid: 'stock-below-notice' }] });
    p.box.stockWord = () => 'Inventory';
    assert.strictEqual(p.cfg.head().title, 'Inventory');
    const two = await stock({ balances: { a: { qty: -1 }, b: { qty: -3 } } });
    same(two.cfg.head().notices.map((n) => n.text), ['2 below zero — count them']);
    const one = await stock({ balances: { a: { qty: 1 } } });
    same(one.cfg.head().chips.map((c) => c.text), ['1 item']);
    assert.strictEqual(p.cfg.search(rows[0]), 'Rice kg L1 L2');
    assert.strictEqual(p.cfg.search(rows[1]), 'Salt');
    const [howMuch, expiry] = p.cfg.filters;
    same(howMuch.options.map((o) => o.v), ['below', 'none', 'on']);
    same(rows.map((r) => ['below', 'none', 'on'].filter((v) => howMuch.match(r, v))[0]), ['on', 'below', 'none', 'none']);
    const soonRow = { lots: [{ expires_at: ymd(5) }] }, goneRow = { lots: [{ expires_at: '2000-01-01' }] }, calmRow = { lots: [{ expires_at: '2999-01-01' }] };
    assert.strictEqual(expiry.match(goneRow, 'gone'), true);
    assert.strictEqual(expiry.match(soonRow, 'gone'), false);
    assert.strictEqual(expiry.match(soonRow, 'soon'), true);
    assert.strictEqual(expiry.match(calmRow, 'soon'), false);
    assert.strictEqual(expiry.match({ lots: [] }, 'soon'), false);
    const by = (key) => p.cfg.sorts.filter((s) => s.key === key)[0];
    same(rows.slice().sort(by('least').cmp).map((r) => r.id), ['p2', 'p3', 'p4', 'p1']);
    same(rows.slice().sort(by('most').cmp).map((r) => r.id), ['p1', 'p3', 'p4', 'p2']);
    same(rows.slice().sort(by('expiry').cmp).map((r) => r.id), ['p1', 'p2', 'p3', 'p4']);
    same(rows.slice().sort(by('az').cmp).map((r) => r.id), ['p3', 'p4', 'p1', 'p2']);
  });

  await say('CBStock.resay refreshes the mounted list; load while busy does nothing; the plain translators work without the page\'s tx and CBLocale', async () => {
    const p = await stock({ balances: BAL });
    const before = p.log.refresh;
    p.box.CBStock.resay();
    assert.strictEqual(p.log.refresh, before + 1);
    const bare = page('cap-stock.js', { tx: undefined, txf: undefined, CBLocale: undefined, api: async () => ({ balances: { z: { name: 'Zed', qty: 2, lots: [{ lot: 'L', qty: 2, expires_at: '2000-01-01' }] } } }) });
    delete bare.box.tx; delete bare.box.txf; delete bare.box.CBLocale;
    bare.box.CBStock.mount({ innerHTML: '', querySelector: () => ({}) });
    await settle();
    const c = bare.log.mounts[0].cfg;
    assert.strictEqual(c.columns()[1].cell(c.rows()[0]), '2');
    assert.strictEqual(c.columns()[2].cell(c.rows()[0]), '1 batch · <span class="tag red">expired 2000-01-01</span>');
    const idle = page('cap-stock.js', { api: () => new Promise(() => {}) });
    idle.box.CBStock.mount({ innerHTML: '', querySelector: () => ({}) });
    assert.strictEqual(idle.box.CBStock.load(), undefined, 'a read is already running');
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
