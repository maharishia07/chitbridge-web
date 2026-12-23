/* cap-traceability-load-1222.test.cjs — T1: the Traceability screen (cap-traceability.js: recall set, to source, by batch), LOADED and CALLED (22 Dec 2026, cov-07-1222)
 * OWNS      public/app/cap-traceability.js: the number, money, symbol and short-id helpers, the screen (controls, batch picker, empty, loading, error, result), the recall set (banner,
 *           saved money, tree, mass-balance flags), the to-source path, the batch chips and the two runs (by id and by batch number); loaded under its REAL absolute file name
 *           (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand.
 * CALLED BY the web CI run (node tests/cap-traceability-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page (UI state, a recorded api, a counted redraw). Not done here (inline in a .html): nothing.
 * CARD      10-inventory-and-procurement/traceability
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 900));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'unexpected «' + part + '»');
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };
const count = (html, part) => String(html).split(part).length - 1;

function page(extra) {
  const log = { api: [], toast: [], draws: 0, bg: 0, batches: { batches: [] }, reply: {}, fail: null };
  const box = Object.assign({
    console, esc, escJs: (s) => String(s), tx: (s) => s, EP: {}, UI: {}, moneyCode: () => 'AUD', fmtMoney: (v, c) => c + ' ' + v,
    CBLocale: { number: (n) => 'N' + n }, loader: (t) => 'LOADER(' + t + ')', emptyState: (icon, title) => 'EMPTY(' + title + ')',
    renderApp: () => { log.draws++; }, bgRenderApp: () => { log.bg++; }, toast: (m) => log.toast.push(m),
    apiEveryPage: async (key, field) => { log.api.push([key, field]); if (log.fail) throw log.fail; return log.batches; },
    api: async (key, o) => { log.api.push([key, o]); if (log.fail) throw log.fail; return log.reply; },
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, 'cap-traceability.js');
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log };
}
const NODES = [
  { chit_id: 'c1', to_name: 'Dairy', product: 'Milk', qty: 10, unit: 'L', is_origin: true },
  { chit_id: 'c2', to_name: 'Shop A', sender_name: 'Dairy', product: 'Milk', qty: 4, unit: 'L' },
  { chit_id: 'c3', to_name: 'Shop B', balance: { status: 'red', out: 12, in: 10, delta: 2, base_unit: 'L' } },
];
const FWD = { dir: 'forward', nodes: NODES, edges: [{ from: 'c1', to: 'c2' }, { from: 'c1', to: 'c3' }], terminals: [{ chit_id: 'c2' }, { chit_id: 'c3' }], reachable_count: 3, depth_max: 1, flagged: 1 };

(async () => {
  await say('the endpoints are registered and the small helpers answer: a whole number or the default, money in the shop\'s currency, the symbol, a short id', async () => {
    const p = page();
    same([p.box.EP.traceWalk, p.box.EP.traceBatches, p.box.EP.traceByBatch].map((e) => e.p), ['/api/chits/:id/trace', '/api/chits/trace/batches', '/api/chits/trace/by-batch']);
    same(['12', 'x', '-3', '', '0', '7.9', 4].map((v) => p.box._traceNum(v, 5)), [12, 5, 5, 5, 0, 7, 4]);
    assert.strictEqual(p.box._traceRs(5000, 'INR'), 'INR 5000');
    assert.strictEqual(p.box._traceRs(0), 'AUD 0');
    assert.strictEqual(p.box._traceRs(undefined, ''), 'AUD 0');
    assert.strictEqual(p.box._traceSym(), '₹');
    assert.strictEqual(page({ curSym: () => '$' }).box._traceSym(), '$');
    assert.strictEqual(page({ curSym: () => { throw new Error('x'); } }).box._traceSym(), '₹');
    same(['abc', 'abcdefgh', 'abcdefghijkl', null].map((v) => p.box._traceShort(v)), ['abc', 'abcdefgh', '…ghijkl', '']);
    assert.strictEqual(page({ EP: undefined }).box.EP, undefined, 'no endpoint table, nothing to register');
  });

  await say('the screen at rest: both id boxes, the cost and blanket numbers (defaults 5000 and 200), the empty prompt, and the batch list asks to be read once', async () => {
    const p = page();
    p.box.UI.traceId = 'c<1';
    const html = p.box.traceabilityScreen();
    has(html, 'id="traceIdIn" value="c&lt;1" placeholder="Paste a batch / chit id"');
    has(html, 'onclick="runTrace(\'forward\')" style="padding:9px 14px">🚨 Recall set');
    has(html, '<span class=arw>◂</span> To source</button>');
    has(html, '₹ / node&nbsp;<input data-cbsid="INS003-I02" value="5000"');
    has(html, 'blanket-recall size&nbsp;<input data-cbsid="INS003-I03" value="200"');
    has(html, 'id="traceBatchIn" value="" placeholder="batch number, e.g. FG-PC-6621"');
    has(html, 'onclick="runTraceByBatch()" style="padding:8px 13px">🔎 Trace by batch #</button>');
    has(html, 'EMPTY(Flag a batch to trace it)');
    has(html, 'Loading your batches…');
    same(p.log.api, [['traceBatches', 'batches']]);
    await settle();
    same(p.box.UI.traceBatches, []);
    assert.strictEqual(p.log.bg, 1);
    has(p.box.traceabilityScreen(), 'No traceable batches yet — seed a chain, then reload.');
    p.box.UI.traceCost = 0; p.box.UI.traceBlanket = 0; p.box.UI.traceBatchQ = 'FG"1';
    const typed = p.box.traceabilityScreen();
    has(typed, 'value="0" oninput="UI.traceCost=');
    has(typed, 'value="FG&quot;1"');
  });

  await say('loadTraceBatches: keeps the batches read, none on a failed read, and redraws in the background only when the app can', async () => {
    const p = page();
    p.log.batches = { batches: [{ chit_id: 'c1' }] };
    await p.box.loadTraceBatches();
    same(p.box.UI.traceBatches, [{ chit_id: 'c1' }]);
    p.log.fail = new Error('down');
    await p.box.loadTraceBatches();
    same(p.box.UI.traceBatches, []);
    assert.strictEqual(p.log.bg, 2);
    p.log.fail = null; p.log.batches = null;
    await p.box.loadTraceBatches();
    same(p.box.UI.traceBatches, []);
    const bare = page({ renderApp: undefined });
    await bare.box.loadTraceBatches();
    assert.strictEqual(bare.log.bg, 0);
  });

  await say('the batch picker: each batch with its product or receiver, ORIGIN badge, quantity and sender, and its id; clicking one traces it', async () => {
    const p = page();
    p.box.UI.traceBatches = [{ chit_id: "c'1", product: 'Milk <1>', qty: 5, unit: 'L', sender_name: 'Dairy', is_origin: true }, { chit_id: 'c2', to_name: 'Shop' }, { chit_id: 'c3', qty: 7 }];
    const html = p.box.traceabilityScreen();
    has(html, 'YOUR BATCHES — click one to trace');
    has(html, "onclick=\"UI.traceId='c'1';runTrace('forward')\" title=\"Click to trace this batch\"");
    has(html, '<b style="font-size:var(--fs-2)">Milk &lt;1&gt;</b><span style="font-size:var(--fs-1);font-weight:800;color:var(--blue-2);background:var(--blue-tint-bg);border-radius:5px;padding:1px 5px">ORIGIN</span>');
    has(html, '<div style="font-size:var(--fs-1);color:var(--grey)">5 L · from Dairy</div>');
    has(html, '<b style="font-size:var(--fs-2)">Shop</b></div><div style="font-family:monospace');
    has(html, '<b style="font-size:var(--fs-2)">batch</b>');
    has(html, '<div style="font-size:var(--fs-1);color:var(--grey)">7</div>');
    assert.strictEqual(count(html, 'ORIGIN'), 1);
    assert.strictEqual(page().log.api.length, 0);
  });

  await say('the screen\'s body: walking, an error in its own box, the recall set, the path back to source', async () => {
    const p = page();
    p.box.UI.traceBatches = [];
    p.box.UI.traceLoading = true;
    has(p.box.traceabilityScreen(), 'LOADER(Walking the chain…)');
    p.box.UI.traceLoading = false;
    p.box.UI.traceResult = { error: 'No <access>' };
    has(p.box.traceabilityScreen(), 'color:var(--disp-2)">No &lt;access&gt;</div>');
    p.box.UI.traceResult = FWD;
    has(p.box.traceabilityScreen(), '🚨 Recall set — 3 places hold this batch');
    p.box.UI.traceResult = { dir: 'backward', hops: 1, path: ['c1'], nodes: [] };
    has(p.box.traceabilityScreen(), '1 hop from the flagged node back to origin');
    p.box.UI.traceResult = { dir: 'sideways' };
    has(p.box.traceabilityScreen(), 'EMPTY(Flag a batch to trace it)');
  });

  await say('the recall set: places, hops and endpoints in words, the money saved against a blanket recall, the mass-balance count, and the tree label', async () => {
    const p = page();
    const html = p.box._traceFwd(FWD);
    has(html, '🚨 Recall set — 3 places hold this batch</div>');
    has(html, '1 hop deep · 2 exposed endpoints</div>');
    has(html, 'AUD 985000 saved<span style="font-weight:600;color:var(--grey);font-size:var(--fs-2)"> — recall these 3, not a blanket ~200</span>');
    has(html, '⚠ 1 node fail mass-balance — more went OUT than came IN</div>');
    has(html, 'WHO HOLDS IT — recall tree');
    p.box.UI.traceCost = 10; p.box.UI.traceBlanket = 1;
    const one = p.box._traceFwd({ nodes: [{ chit_id: 'a' }], edges: [], terminals: [{ chit_id: 'a' }], flagged: 2, depth_max: 0, reconstructed: true, by_batch: 'FG<1' });
    has(one, '1 place hold this batch');
    has(one, '0 hops deep · 1 exposed endpoint</div>');
    has(one, 'AUD 0 saved');
    has(one, '⚠ 2 nodes fail mass-balance');
    has(one, 'RECONSTRUCTED FROM BATCH “FG&lt;1” — no links used');
    lacks(p.box._traceFwd({ nodes: [], flagged: 0 }), 'mass-balance');
    has(p.box._traceFwd({ nodes: [{ chit_id: 'a' }, { chit_id: 'b' }] }), '2 places hold this batch');
  });

  await say('the tree: parents before children, the origin and the exposed ends badged, a failed mass balance said in full, each node once even in a loop', async () => {
    const p = page();
    const tree = p.box._traceTree(FWD);
    assert.ok(tree.indexOf('Dairy') < tree.indexOf('Shop A') && tree.indexOf('Shop A') < tree.indexOf('Shop B'), 'order');
    assert.strictEqual(count(tree, '>ORIGIN</span>'), 1);
    assert.strictEqual(count(tree, '>EXPOSED</span>'), 2);
    has(tree, '⚠ OUT &gt; IN</span>');
    has(tree, 'claimed N12 out, received N10 in — <u>N2 L unaccounted</u>');
    has(tree, 'from Dairy · <b style="color:var(--ink-2)">4 L</b> · Milk · <span style="font-family:monospace;font-size:var(--fs-1);opacity:.6">c2</span>');
    has(tree, 'margin-inline-start:8px;border-inline-start:1.5px solid var(--line);padding-inline-start:15px');
    const loop = p.box._traceTree({ nodes: [{ chit_id: 'x1', to_name: 'One' }, { chit_id: 'x2', to_name: 'Two' }], edges: [{ from: 'x1', to: 'x2' }, { from: 'x2', to: 'x1' }], start: 'x1' });
    assert.strictEqual(count(loop, '>One</span>'), 1);
    assert.strictEqual(count(loop, '>Two</span>'), 1);
    const forest = p.box._traceTree({ nodes: [{ chit_id: 'a', product: 'P' }, { chit_id: 'b' }], edges: [] });
    has(forest, '>P</span>');
    assert.strictEqual(p.box._traceTree({}), '');
    const lone = p.box._traceTree({ nodes: [], edges: [], start: 'zzzzzzzzzzzz' });
    has(lone, '>…zzzzzz</span>');
  });

  await say('_traceNode: the receiver, else the product, else the short id; who sent it, how much, what, and the id; a red balance gets its own line', async () => {
    const p = page();
    has(p.box._traceNode({ chit_id: 'k1', to_name: 'A <b>' }, false), '>A &lt;b&gt;</span>');
    has(p.box._traceNode({ chit_id: 'k1', product: 'Salt' }, false), '>Salt</span>');
    has(p.box._traceNode({ chit_id: 'abcdefghijkl' }, false), '>…ghijkl</span>');
    const plain = p.box._traceNode({ chit_id: 'k1', to_name: 'A', qty: 2 }, false);
    has(plain, '<b style="color:var(--ink-2)">2</b>');
    lacks(plain, 'unaccounted');
    lacks(plain, 'EXPOSED');
    const green = p.box._traceNode({ chit_id: 'k1', to_name: 'A', balance: { status: 'green' } }, true);
    has(green, '>EXPOSED</span>');
    lacks(green, 'OUT &gt; IN');
    const red = p.box._traceNode({ chit_id: 'k1', to_name: 'A', balance: { status: 'red', out: 3, in: 1, delta: 2 } }, false);
    has(red, 'claimed N3 out, received N1 in — <u>N2  unaccounted</u>');
    has(red, ';background:var(--danger-tint);border-radius:9px;color:var(--on-card)">');
  });

  await say('the way back: how many hops, then each step tagged SOURCE, HOP n and FLAGGED with arrows between, a step not read named "(no product)"', async () => {
    const p = page();
    const html = p.box._traceBwd({ hops: 2, path: ['c1', 'c2', 'c3'], nodes: [{ chit_id: 'c1', product: 'Seed', is_origin: true }, { chit_id: 'c2', product: 'Flour', qty: 3, unit: 'kg' }] });
    has(html, '2 hops from the flagged node back to origin');
    has(html, '>SOURCE</span>');
    has(html, '>HOP 1</span>');
    has(html, '>FLAGGED</span>');
    assert.strictEqual(count(html, '↓'), 2);
    has(html, '<b style="font-weight:700">Seed</b>');
    has(html, '<b style="font-weight:700">Flour</b> · 3 kg');
    has(html, '<b style="font-weight:700">(no product)</b>');
    assert.ok(html.indexOf('SOURCE') < html.indexOf('HOP 1') && html.indexOf('HOP 1') < html.indexOf('FLAGGED'));
    has(p.box._traceBwd({ hops: 0, path: [] }), '0 hops from');
  });

  await say('_traceChip: product and quantity, the id\'s tail, an ORIGIN or EXPOSED badge with its colours', async () => {
    const p = page();
    const origin = p.box._traceChip({ chit_id: 'abcdefghijkl', product: 'Flour <x>', qty: 3, unit: 'kg', is_origin: true }, false);
    has(origin, 'border:1px solid var(--blue-tint-bg);background:var(--blue-tint-bg)');
    has(origin, '<b style="font-weight:700">Flour &lt;x&gt;</b> · 3 kg<span');
    has(origin, '>…ghijkl</span><span');
    has(origin, '>ORIGIN</span>');
    const term = p.box._traceChip({ chit_id: 'c9', qty: 0 }, true);
    has(term, 'border:1px solid var(--disp);background:var(--danger-tint)');
    has(term, '(no product)</b> · 0<span');
    has(term, '>EXPOSED</span>');
    const calm = p.box._traceChip({ chit_id: 'c9' }, false);
    has(calm, 'border:1px solid var(--line);background:#fff');
    lacks(calm, 'EXPOSED');
    lacks(calm, 'ORIGIN');
  });

  await say('runTrace: an empty box says what to paste; otherwise it shows walking, asks for the id in the chosen direction, and keeps the answer or the failure words', async () => {
    const p = page();
    p.box.runTrace('forward');
    same(p.log.toast, ['Paste a batch / chit id to trace.']);
    assert.strictEqual(p.log.api.length, 0);
    p.box.UI.traceId = '  c9  ';
    p.log.reply = { nodes: [] };
    p.box.runTrace('backward');
    assert.strictEqual(p.box.UI.traceLoading, true);
    assert.strictEqual(p.box.UI.traceResult, undefined);
    assert.strictEqual(p.log.draws, 1);
    same(p.log.api[0], ['traceWalk', { params: { id: 'c9' }, query: { dir: 'backward' } }]);
    await settle();
    assert.strictEqual(p.box.UI.traceLoading, false);
    same(p.box.UI.traceResult, { nodes: [], dir: 'backward' });
    assert.strictEqual(p.log.draws, 2);
    p.log.reply = null;
    p.box.runTrace('forward');
    await settle();
    same(p.box.UI.traceResult, { dir: 'forward' });
    p.log.fail = new Error('Not yours');
    p.box.runTrace('forward');
    await settle();
    same(p.box.UI.traceResult, { error: 'Not yours' });
    p.log.fail = {};
    p.box.runTrace('forward');
    await settle();
    same(p.box.UI.traceResult, { error: 'Trace failed — is this a batch you oversee?' });
    const quiet = page({ renderApp: undefined, toast: undefined });
    quiet.box.runTrace('forward');
    quiet.box.UI.traceId = 'z';
    quiet.box.runTrace('forward');
    await settle();
    assert.strictEqual(quiet.box.UI.traceLoading, false);
  });

  await say('runTraceByBatch: an empty box says what to type; otherwise the batch number is sent and the answer is shown as a forward recall set; a failure says so', async () => {
    const p = page();
    p.box.runTraceByBatch();
    same(p.log.toast, ['Type a batch number to reconstruct.']);
    p.box.UI.traceBatchQ = ' FG-1 ';
    p.log.reply = { nodes: [], reconstructed: true };
    p.box.runTraceByBatch();
    assert.strictEqual(p.box.UI.traceLoading, true);
    same(p.log.api[0], ['traceByBatch', { query: { q: 'FG-1' } }]);
    await settle();
    same(p.box.UI.traceResult, { nodes: [], reconstructed: true, dir: 'forward' });
    assert.strictEqual(p.log.draws, 2);
    p.log.reply = null;
    p.box.runTraceByBatch();
    await settle();
    same(p.box.UI.traceResult, { dir: 'forward' });
    p.log.fail = new Error('No such batch');
    p.box.runTraceByBatch();
    await settle();
    same(p.box.UI.traceResult, { error: 'No such batch' });
    p.log.fail = {};
    p.box.runTraceByBatch();
    await settle();
    same(p.box.UI.traceResult, { error: 'Batch trace failed' });
    const quiet = page({ renderApp: undefined, toast: undefined });
    quiet.box.runTraceByBatch();
    quiet.box.UI.traceBatchQ = 'q';
    quiet.box.runTraceByBatch();
    await settle();
    assert.strictEqual(quiet.box.UI.traceLoading, false);
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
