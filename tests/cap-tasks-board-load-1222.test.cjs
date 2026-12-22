/* cap-tasks-board-load-1222.test.cjs — T1: the Tasks & Orders BOARD (cap-tasks.js) mounted and driven in a vm (22 Dec 2026, cov-05-1222)
 * OWNS      public/app/cap-tasks.js: mount, the read (every page + the rail's stuck marks), the bar (count, folder picker, ＋ New), the folder change, the failure
 *           card, and the list's columns, sorts, filters, search and empty words; its three neighbours (cap-tasks-words, -read, -assign) load first, all four under
 *           their REAL absolute file names (the run recorder credits a vm-loaded script only under an absolute path).
 * CALLED BY the web CI run (node tests/cap-tasks-board-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page (nodes made on first ask), a recorded api, a captured CBList config; every expected sentence is worked by hand.
 *           The sheet (open, steps, lines, deliver, new task) is the sibling file cap-tasks-sheet-load-1222.test.cjs. Not done here (inline in a .html): nothing.
 * CARD      05-orders-and-workflow/tasks-and-orders
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 600));
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };

const R1 = { chit_id: 'c1', kind: 'order_in', subject: 'ORD-7', stage: 'new', word: 'New', total_minor: 12500, currency: 'INR', age_days: 2, channel: 'online', fulfilment: 'delivery', party: 'Asha', remark: 'Two bags by noon', lines_n: 2, lines_open_n: 2, requested_for: '2026-01-05T09:00:00Z', address: '12 Mill Rd' };
const R2 = { chit_id: 'c2', kind: 'task', subject: 'Call the supplier', stage: 'accepted', word: 'Accepted', lines_assigned_n: 1, assignee: { id: 'a1', name: 'Bob' } };
const R3 = { chit_id: 'c3', kind: 'order_out', subject: '1234', stage: 'closed', word: 'Closed', lines_n: 3, age_days: 0, cost_hidden: true };

/** the page around cap-tasks.js: nodes made on first ask, every api call and mounted list recorded */
function boot(replies, extra) {
  const nodes = {}, log = { api: [], mounts: [], assign: [], destroyed: 0, views: [], counts: [], toast: [] };
  const node = (id) => ({ id, innerHTML: '', textContent: '', value: '', open: false, listeners: {}, addEventListener(n, f) { this.listeners[n] = f; }, showModal() { this.open = true; }, close() { this.open = false; }, removeAttribute() {}, setAttribute() {}, focus() {} });
  const replyOf = Object.assign({
    workList: () => ({ rows: [R1, R2, R3], total: 3, counts: { orders_in: 3, tasks: 1 } }),
    railChits: () => [{ chit_id: 'c1', stuck: true, why: 'Late' }, { chit_id: 'c2', stuck: false }],
  }, replies || {});
  const box = Object.assign({
    console, esc, tx: (s) => s, txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), EP: {},
    bkMoney: (m, c) => c + ' ' + (m / 100).toFixed(2),
    document: { getElementById: (id) => nodes[id] || (nodes[id] = node(id)) },
    api: async (key, o) => { log.api.push([key, o]); const r = replyOf[key]; if (r === undefined) return {}; const v = typeof r === 'function' ? r(o) : r; if (v && v.__throw) throw v.__throw; return v; },
    CBPageMore: { readAllPages: (fetchPage) => fetchPage(null) },
    CBList: { mount: (host, cfg) => { log.mounts.push({ host, cfg }); return { destroy() { log.destroyed++; } }; } },
    CBAssign: { queue: (o) => { log.assign.push(o); return { marker: 'q', filter: { key: 'held', label: 'Held by' } }; }, slotHTML: () => '<i id="slot"></i>', chip: () => '' },
    CBQueueBack: { booksAddress: (id) => '/books?c=' + id },
    CBRoles: { refusal: (k) => 'No access: ' + k },
    location: { origin: 'https://shop.test', href: '', assign: (u) => { log.assigned = u; } },
    toast: (m) => log.toast.push(m),
  }, extra || {});
  box.window = box; box.globalThis = box; box.parent = box;
  vm.createContext(box);
  for (const f of ['cap-tasks-words.js', 'cap-tasks-read.js', 'cap-tasks-assign.js', 'cap-tasks.js']) {
    const full = path.join(APP, f);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  return { box, log, nodes };
}
const mounted = async (replies, options, extra) => {
  const p = boot(replies, extra);
  const el = { innerHTML: '' };
  p.handle = p.box.CBTasks.mount(el, options || {});
  p.el = el;
  await settle();
  p.cfg = p.log.mounts.length ? p.log.mounts[p.log.mounts.length - 1].cfg : null;
  return p;
};
const col = (cfg, key) => cfg.columns.filter((c) => c.key === key)[0];

(async () => {
  await say('mount: reads the folder page and the rail\'s stuck marks, draws the bar, the list slot and the sheet, and registers its endpoints', async () => {
    const p = await mounted();
    same(p.log.api, [['workList', { query: { view: 'orders_in', limit: 100, page: 1 } }], ['railChits', undefined]]);
    has(p.el.innerHTML, '<div class="tk-top" id="tk_bar" data-testid="tk-bar"></div><i id="slot"></i><div class="tk-list" id="tk_list" data-testid="tk-list"></div><dialog class="sheet tk-sheet" id="tk_sheet"');
    has(p.nodes.tk_bar.innerHTML, '<span class="tk-count" data-testid="tk-count"><b>3</b> rows</span>');
    has(p.nodes.tk_bar.innerHTML, 'id="tk_new" data-testid="tk-new">＋ New</button>');
    assert.ok(!p.nodes.tk_bar.innerHTML.includes('tk_view'), 'the folder picker is for the embedded board only');
    assert.strictEqual(p.log.mounts.length, 1);
    assert.strictEqual(p.log.mounts[0].host, p.nodes.tk_list);
    assert.strictEqual(p.box.EP.workList.p, '/api/work/list');
    assert.strictEqual(p.box.EP.voidChit.p, '/api/chits/:id/void');
    assert.strictEqual(p.box.EP.createChit.m, 'POST');
    assert.strictEqual(p.box.CB_WORK_EP.workOne.p, '/api/work/:id');
    same(Object.keys(p.box.CBTasks), ['mount', 'VIEWS', 'EP', 'actRow', 'headLine', 'repeatedWhy', 'lineHTML']);
    same(p.box.CBTasks.VIEWS, ['orders_in', 'orders_out', 'tasks', 'done']);
  });

  await say('the rail marks: a chit the rail calls stuck carries its why; a list without the mark clears it; a failed rail read leaves the rows alone', async () => {
    const p = await mounted();
    const rows = p.cfg.rows();
    assert.strictEqual(rows[0].stuck, true);
    assert.strictEqual(rows[0].stuck_why, 'Late');
    assert.strictEqual(rows[1].stuck, false);
    assert.strictEqual(rows[1].stuck_why, null);
    const noWhy = await mounted({ railChits: () => ({ items: [{ chit_id: 'c1', stuck: true }] }) });
    assert.strictEqual(noWhy.cfg.rows()[0].stuck_why, 'Waiting too long');
    const down = await mounted({ railChits: () => ({ __throw: new Error('rail down') }) });
    assert.strictEqual(down.cfg.rows().length, 3);
    const tasks = await mounted({}, { view: 'tasks' });
    same(tasks.log.api.map((a) => a[0]), ['workList']);
  });

  await say('the columns: what, where, amount, held by, asked for, age, items, address, remark and kind each say what the row holds', async () => {
    const p = await mounted();
    const c = p.cfg;
    same(c.columns.map((x) => x.key), ['what', 'word', 'amount', 'who', 'for', 'age', 'lines', 'address', 'remark', 'kind']);
    same(c.defaultCols, ['what', 'word', 'amount']);
    assert.strictEqual(col(c, 'word').hfilter, 'state');
    assert.strictEqual(col(c, 'who').hfilter, 'held');
    assert.strictEqual(col(c, 'kind').hfilter, 'kind');
    assert.strictEqual(col(c, 'amount').num, true);
    assert.strictEqual(col(c, 'what').label, 'What');
    assert.strictEqual(col(c, 'what').cell(R1), '<b>Two bags by noon</b> <span class="sub" data-testid="tk-code-c1">ORD-7</span> <span class="sub">Asha</span> <span class="sub" data-testid="tk-how-c1">🌐 Online · Delivery</span>');
    assert.strictEqual(col(c, 'what').cell(R2), '<b>Call the supplier</b>');
    assert.strictEqual(col(c, 'what').cell(R3), '<b>3 items</b> <span class="sub" data-testid="tk-code-c3">1234</span>');
    assert.strictEqual(col(c, 'what').cell({ chit_id: 'c4' }), '<b>Untitled</b>');
    assert.strictEqual(col(c, 'what').cell({ chit_id: 'c5', subject: '55', lines_n: 1 }), '<b>1 item</b> <span class="sub" data-testid="tk-code-c5">55</span>');
    const long = 'x'.repeat(61), edge = 'y'.repeat(60);
    assert.strictEqual(col(c, 'what').cell({ chit_id: 'c6', subject: '9', remark: long }), '<b>' + 'x'.repeat(57) + '…</b> <span class="sub" data-testid="tk-code-c6">9</span>');
    assert.strictEqual(col(c, 'what').cell({ chit_id: 'c7', subject: '9', remark: edge }), '<b>' + edge + '</b> <span class="sub" data-testid="tk-code-c7">9</span>');
    assert.strictEqual(col(c, 'what').value(R2), 'Call the supplier');
    assert.strictEqual(col(c, 'what').value({}), '');
    assert.strictEqual(col(c, 'word').cell(p.cfg.rows()[0]), '<span class="tag amber" data-testid="tk-word-c1">New</span> <span class="tag red" data-testid="tk-stuck-c1" title="Late">Stuck</span>');
    assert.strictEqual(col(c, 'word').value({}), '');
    assert.strictEqual(col(c, 'amount').cell(R1), 'INR 125.00');
    assert.strictEqual(col(c, 'amount').cell(R3), 'hidden');
    assert.strictEqual(col(c, 'amount').cell(R2), '');
    assert.strictEqual(col(c, 'amount').value(R1), 12500);
    assert.strictEqual(col(c, 'amount').value({}), 0);
    assert.strictEqual(col(c, 'who').cell(R2), '1 line held');
    assert.strictEqual(col(c, 'who').value(R1), 'Unassigned');
    assert.strictEqual(col(c, 'for').cell(R1), '2026-01-05');
    assert.strictEqual(col(c, 'for').value(R1), '2026-01-05T09:00:00Z');
    assert.strictEqual(col(c, 'age').cell(R1), '2 d');
    assert.strictEqual(col(c, 'age').cell(R3), 'Today');
    assert.strictEqual(col(c, 'age').value(R1), 2);
    assert.strictEqual(col(c, 'lines').cell(R1), '2 of 2 open');
    assert.strictEqual(col(c, 'address').cell(R1), '12 Mill Rd');
    assert.strictEqual(col(c, 'address').cell(R2), '');
    assert.strictEqual(col(c, 'remark').cell(R1), 'Two bags by noon');
    assert.strictEqual(col(c, 'kind').cell(R1), 'Order in');
    assert.strictEqual(col(c, 'kind').cell({ kind: 'odd' }), 'odd');
    const client = col(c, 'what').cell({ chit_id: 'c8', client: { entity_id: 'e5', name: 'Zed' } });
    has(client, 'href="/books?c=e5" data-testid="tk-client-c8"><b>Zed</b>');
  });

  await say('the list\'s own rules: sorts, search, filters (kind, where it is with Stuck, held by), key, ids and the client row opening its books', async () => {
    const p = await mounted();
    const c = p.cfg;
    assert.strictEqual(c.key, 'tasks-orders_in');
    assert.strictEqual(c.marker, 'q', 'the work-queue capability is merged in');
    assert.strictEqual(c.id(R1), 'c1');
    assert.strictEqual(c.rowTid(R1), 'tk-row-c1');
    same(c.sorts.map((s) => [s.key, s.label]), [['age', 'Newest first'], ['for', 'Asked for'], ['amount', 'Amount'], ['what', 'Name']]);
    const sorter = (key) => c.sorts.filter((s) => s.key === key)[0].cmp;
    assert.strictEqual(sorter('age')({ age_days: 5 }, { age_days: 2 }), 3);
    assert.strictEqual(sorter('amount')({ total_minor: 100 }, { total_minor: 300 }), 200);
    assert.ok(sorter('for')({ requested_for: '2026-01-01' }, { requested_for: '2026-02-01' }) < 0);
    assert.ok(sorter('for')({ requested_for: '2026-01-01' }, {}) < 0, 'no asked-for day sorts after a day');
    assert.ok(sorter('what')({ subject: 'Alpha' }, { subject: 'Beta' }) < 0);
    same(c.search({ subject: 'S', party: 'P', ref: 'R', word: 'W', remark: 'M', address: 'A', channel: 'counter', assignee: { name: 'Bob' }, client: { name: 'Zed', country: 'AU' } }).split(/\s+/).filter(Boolean), ['S', 'P', 'Zed', 'AU', 'R', 'W', 'Bob', 'M', 'A', '▤', 'Counter']);
    same(c.filters.map((f) => f.key), ['kind', 'state', 'held']);
    const kind = c.filters[0], state = c.filters[1];
    assert.strictEqual(kind.all, 'Any kind');
    same(kind.options, [{ v: 'order_in', label: 'Order in' }, { v: 'order_out', label: 'Order out' }, { v: 'task', label: 'Task' }]);
    assert.strictEqual(kind.match({ kind: 'task' }, 'task'), true);
    assert.strictEqual(kind.match({ kind: 'task' }, 'order_in'), false);
    assert.strictEqual(state.all, 'Anywhere');
    same(state.options, [{ v: 'new', label: 'New' }, { v: 'accepted', label: 'Accepted' }, { v: 'closed', label: 'Closed' }, { v: 'stuck', label: 'Stuck' }]);
    assert.strictEqual(state.match({ stage: 'new' }, 'new'), true);
    assert.strictEqual(state.match({ stage: 'new', stuck: false }, 'stuck'), false);
    assert.strictEqual(state.match({ stage: 'new', stuck: true }, 'stuck'), true);
    c.onOpen({ chit_id: 'c9', client: { entity_id: 'e5' } });
    assert.strictEqual(p.log.assigned, '/books?c=e5');
    assert.strictEqual(p.log.assign[0].key, 'tasks-orders_in');
  });

  await say('the empty words and the opening columns follow the folder: tasks lead with the holder, an empty list says what to do next', async () => {
    const empty = { workList: () => ({ rows: [], total: 0 }) };
    const orders = await mounted(empty);
    same(orders.cfg.empty, { title: 'No orders here', sub: 'New orders show here as they come in. Add work with New task above.' });
    const tasks = await mounted(empty, { view: 'tasks' });
    same(tasks.cfg.empty, { title: 'No tasks waiting', sub: 'Add one with New task above.' });
    same(tasks.cfg.defaultCols, ['what', 'word', 'who']);
    const done = await mounted(empty, { view: 'done' });
    same(done.cfg.empty, { title: 'Nothing closed yet', sub: 'Work you finish shows here.' });
    same(done.cfg.filters.map((f) => f.key), ['kind', 'state', 'held']);
    same(done.cfg.filters[1].options, []);
    const bad = await mounted(empty, { view: 'nonsense' });
    assert.strictEqual(bad.cfg.key, 'tasks-orders_in', 'an unknown folder is the first one');
  });

  await say('the bar says how many rows are shown of how many; a truncated shop says it cannot count; the embedded board offers the folders with their counts', async () => {
    const more = await mounted({ workList: () => ({ rows: [R1, R2, R3], total: 7 }) });
    has(more.nodes.tk_bar.innerHTML, '<b>7</b> rows · first 3 shown');
    const one = await mounted({ workList: () => ({ rows: [R1], total: 1 }) });
    has(one.nodes.tk_bar.innerHTML, '<b>1</b> row</span>');
    const cut = await mounted({ workList: () => ({ rows: [R1], truncated: true }) });
    has(cut.nodes.tk_bar.innerHTML, 'data-testid="tk-count">Too many to count</span>');
    const seen = [];
    const hosted = await mounted({}, { embed: true, view: 'tasks', onCounts: (n) => seen.push(n), onView: (v) => hosted.views.push(v), open: null });
    hosted.views = [];
    const bar = hosted.nodes.tk_bar.innerHTML;
    has(bar, '<select data-cbsid="TSK003-S01" class="inp tk-pick" id="tk_view" data-testid="tk-view" aria-label="Folder">');
    has(bar, '<option value="orders_in">orders_in (3)</option>');
    has(bar, '<option value="orders_out">orders_out</option>');
    has(bar, '<option value="tasks" selected>tasks (1)</option>');
    assert.ok(!bar.includes('tk_new'), 'the embedded board has no ＋ New of its own');
    same(seen[0], { orders_in: 3, tasks: 1 });
    hosted.nodes.tk_view.value = 'done';
    hosted.nodes.tk_view.onchange();
    await settle();
    same(hosted.views, ['done']);
    const lastRead = () => hosted.log.api.filter((a) => a[0] === 'workList').pop()[1].query.view;
    assert.strictEqual(lastRead(), 'done');
    await hosted.handle.show('nonsense');
    assert.strictEqual(lastRead(), 'orders_in');
    assert.ok(hosted.log.destroyed >= 2, 'the old list is torn down each time');
    const boom = await mounted({}, { embed: true, onCounts: () => { throw new Error('host bug'); } });
    assert.strictEqual(boom.log.mounts.length, 1, 'a failing host callback does not stop the board');
  });

  await say('a failed read draws the retry card (the refusal sentence for a 403) and Try again reads again', async () => {
    let fail = true;
    const p = await mounted({ workList: () => (fail ? { __throw: Object.assign(new Error('x'), { status: 500 }) } : { rows: [R2], total: 1 }) });
    has(p.el.innerHTML, 'data-testid="tk-fail"><div class="t">Couldn\'t read your orders</div>');
    fail = false;
    p.nodes.tk_retry.onclick();
    await settle();
    has(p.el.innerHTML, 'id="tk_bar"');
    assert.strictEqual(p.log.mounts[p.log.mounts.length - 1].cfg.rows().length, 1);
    const refused = await mounted({ workList: () => ({ __throw: Object.assign(new Error('no'), { status: 403 }) }) });
    has(refused.el.innerHTML, 'data-testid="tk-fail"><div class="t">No access: any</div>');
    const loaded = await mounted();
    loaded.box.api = async () => { throw Object.assign(new Error('late'), { status: 500 }); };
    await loaded.handle.reload();
    has(loaded.el.innerHTML, 'tk-retry');
  });

  await say('actRow: a step is a button; a refused one is greyed with its sentence (or a quiet one without it); a row with no verdict is open', () => {
    const { box } = boot();
    const act = box.CBTasks.actRow;
    assert.strictEqual(act('tk_do_accept', 'Accept', null, '<i>x</i>', '', 'TSK003-B08'), '<div class="tk-act"><button data-cbsid="TSK003-B08" type="button" class="act quiet" id="tk_do_accept" data-testid="tk_do_accept" title="Accept">Accept</button><i>x</i></div>');
    assert.strictEqual(act('a', 'A', { ok: true }, '', 'primary', 'S1'), '<div class="tk-act"><button data-cbsid="S1" type="button" class="act primary" id="a" data-testid="a" title="A">A</button></div>');
    assert.strictEqual(act('b', 'B', { ok: false, say: 'Not yet <now>' }, '<i>x</i>', '', 'S2'), '<div class="tk-act no"><button data-cbsid="S2" type="button" class="act quiet" id="b" data-testid="b" aria-disabled="true" disabled title="Not yet &lt;now&gt;">B</button><span class="why" data-testid="b-why">Not yet &lt;now&gt;</span></div>');
    has(act('c', 'C', { ok: false, why: 'Because' }, '', '', 'S3'), '<span class="why" data-testid="c-why">Because</span>');
    assert.ok(!act('d', 'D', { ok: false, say: 'Hidden' }, '', '', 'S4', true).includes('class="why"'));
    has(act('e', 'E', { ok: false }, '', '', 'S5'), 'data-testid="e-why"></span>');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
