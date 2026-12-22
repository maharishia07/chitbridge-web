/* cap-tasks-sheet-load-1222.test.cjs — T1: the Tasks & Orders SHEET (cap-tasks.js) opened and driven in a vm (22 Dec 2026, cov-05-1222)
 * OWNS      public/app/cap-tasks.js: open a row (loading, failure + retry, close), the sheet head and marks, the next-step buttons and the one shared refusal,
 *           Bill it, the step moves (accept, reject with a reason, cancel with a confirm, void, complete), the holder chip, the lines (done, deliver with the
 *           over-delivery ask), ＋ New task; its three neighbours load first, all four under their REAL absolute file names (the run recorder credits a vm-loaded
 *           script only under an absolute path).
 * CALLED BY the web CI run (node tests/cap-tasks-sheet-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page (nodes made on first ask), a recorded api, CBAction.run captured (its work function and outcome called by hand);
 *           every expected sentence is worked by hand. The board and its list are the sibling file cap-tasks-board-load-1222.test.cjs. Not done here (inline in a .html): nothing.
 * CARD      05-orders-and-workflow/tasks-and-orders
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 700));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '»');
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0)); };

const ROW = { chit_id: 'c1', kind: 'order_in', subject: 'ORD-7', stage: 'new', word: 'New', party: 'Asha' };
const LINE = { line_id: 'L1', particulars: 'Rice', qty: 5, unit: 'kg', delivered: 0, remaining: 5, price_minor: 2500, assignment: {}, settings: {}, actions: { assign_line: { ok: true }, deliver_line: { ok: true } } };
/** an order in, just arrived: Accept and Reject open, the rest refused with one shared sentence */
const chit = (over, acts) => Object.assign({
  chit_id: 'c1', kind: 'order_in', stage: 'new', word: 'New', status: 'sent', subject: 'ORD-7', party: 'Asha', total_minor: 12500, tax_minor: 2000, currency: 'INR', age_days: 2,
  channel: 'online', fulfilment: 'delivery', requested_for: '2026-01-05T09:00:00Z', address: '12 Mill Rd', remark: 'Two bags', lines_assigned_n: 1, lines: [Object.assign({}, LINE)],
}, over || {}, {
  actions: Object.assign({ accept: { ok: true }, reject: { ok: true }, complete: { ok: false, say: 'Accept first' }, cancel: { ok: false, say: 'Accept first' }, reopen: { ok: false, say: 'Accept first' }, assign_task: { ok: true } }, acts || {}),
});

function boot(replies, extra) {
  const nodes = {}, log = { api: [], run: [], toast: [], posted: [], delivered: [], gone: 0, mounted: [] };
  const node = (id) => ({ id, innerHTML: '', textContent: '', value: '', open: false, listeners: {}, addEventListener(n, f) { this.listeners[n] = f; }, showModal() { this.open = true; }, close() { this.open = false; }, removeAttribute() {}, setAttribute() {}, focus() {}, click() { if (this.onclick) return this.onclick(); } });
  const replyOf = Object.assign({ workList: () => ({ rows: [ROW], total: 1 }), railChits: () => [], workOne: () => chit() }, replies || {});
  const box = Object.assign({
    console, esc, tx: (s) => s, EP: {}, bkMoney: (m, c) => c + ' ' + (m / 100).toFixed(2),
    document: { getElementById: (id) => nodes[id] || (nodes[id] = node(id)) },
    api: async (key, o) => { log.api.push([key, o]); const r = replyOf[key]; if (r === undefined) return {}; const v = typeof r === 'function' ? r(o) : r; if (v && v.__throw) throw v.__throw; return v; },
    CBPageMore: { readAllPages: (fetchPage) => fetchPage(null) },
    CBList: { mount: () => ({ destroy() {} }) },
    CBAssign: { queue: () => ({}), slotHTML: () => '', chip: (row, o) => '[chip ' + row.id + '|' + row.holders.map((h) => h.name).join(',') + '|' + o.plug + '|' + o.said + ']' },
    CBAction: { run: (btn, fn, opts) => { log.run.push({ btn, fn, opts }); return 'ran'; } },
    CBThread: { mount: (el, o) => { log.mounted.push(o); return { destroy() { log.gone++; } }; } },
    CBQueueBack: { booksAddress: (id) => '/books?c=' + id },
    location: { origin: 'https://shop.test', href: '', assign() {} },
    toast: (m) => log.toast.push(m),
    postDeliverLines: async (key, id, lines) => { log.delivered.push([key, id, lines]); return { ok: true }; },
  }, extra || {});
  box.window = box; box.globalThis = box;
  if (!extra || !extra.parent) box.parent = box;
  box.parent.postMessage = box.parent.postMessage || ((m, o) => log.posted.push([m, o]));
  vm.createContext(box);
  for (const f of ['cap-tasks-words.js', 'cap-tasks-read.js', 'cap-tasks-assign.js', 'cap-tasks.js']) {
    const full = path.join(APP, f);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  return { box, log, nodes };
}
/** a board mounted and the row c1 opened; the sheet's html is nodes.tk_sheet.innerHTML */
async function opened(open, mountOpts, replies, extra) {
  const p = boot(Object.assign({ workOne: () => open }, replies || {}), extra);
  p.handle = p.box.CBTasks.mount({ innerHTML: '' }, mountOpts || {});
  await settle();
  await p.handle.open('c1');
  await settle();
  p.sheet = () => p.nodes.tk_sheet.innerHTML;
  p.click = async (id) => { p.nodes[id].onclick(); await settle(); };
  return p;
}
const lastCall = (p, key) => p.log.api.filter((a) => a[0] === key).pop();

(async () => {
  await say('open: the sheet shows at once with the row\'s own name while it reads, then the head, marks, address, remark, stuck why and the head line say the row', async () => {
    const p = boot({ workOne: () => chit(), railChits: () => [{ chit_id: 'c1', stuck: true, why: 'Late' }] });
    p.handle = p.box.CBTasks.mount({ innerHTML: '' }, {});
    await settle();
    const reading = p.handle.open('c1');
    has(p.nodes.tk_sheet.innerHTML, 'id="tk_x" aria-label="Close" title="Close">✕</button><h2 data-testid="tk-subject">ORD-7</h2><div class="loadwrap"><span class="spin"></span> Loading</div>');
    assert.strictEqual(p.nodes.tk_sheet.open, true);
    await reading;
    same(lastCall(p, 'workOne'), ['workOne', { params: { id: 'c1' } }]);
    const html = p.nodes.tk_sheet.innerHTML;
    has(html, '<h2 data-testid="tk-subject">ORD-7</h2>');
    has(html, '<span class="tag amber" data-testid="tk-word-c1">New</span> <span class="tag red" data-testid="tk-stuck-c1" title="Late">Stuck</span>');
    has(html, '<span class="sub" data-testid="tk-head">Asha · <span class="mono">INR 125.00</span> · <span class="sub mono" data-testid="tk-tax">incl. tax INR 20.00</span> · 2 d · 🌐 Online · Delivery · for 2026-01-05</span>');
    has(html, '<div class="sub" data-testid="tk-address">📍 12 Mill Rd</div>');
    has(html, '<div class="sub" data-testid="tk-remark">Two bags</div>');
    has(html, '<div class="tk-stuck" data-testid="tk-stuck-why"><span class="tag red">Stuck</span> Late</div>');
    has(html, '<div id="tk_out" class="tk-out" role="status" data-testid="tk-out"></div>');
    has(html, '[chip c1||task|true] <span class="sub" data-testid="tk-who">1 line held</span>');
    same(p.log.mounted[0], { chit_id: 'c1', party: 'Asha', kinds: ['info'], context: { host: 'tasks' }, lines: [{ line_id: 'L1', label: 'Rice' }] });
    p.nodes.tk_x.onclick();
    assert.strictEqual(p.nodes.tk_sheet.open, false);
    assert.strictEqual(p.nodes.tk_sheet.innerHTML, '');
    assert.strictEqual(p.log.gone, 1, 'the thread is torn down with the sheet');
  });

  await say('open: a failed read says so with Try again; the retry reads the row again; the cancel key and a click on the backdrop close the sheet', async () => {
    let fail = true;
    const p = await opened(null, {}, { workOne: () => (fail ? { __throw: new Error('x') } : chit()) });
    has(p.sheet(), 'data-testid="tk-sheet-fail"><div class="t">Couldn\'t read this one</div>');
    has(p.sheet(), '<h2>ORD-7</h2>');
    fail = false;
    await p.click('tk_sheet_retry');
    has(p.sheet(), 'data-testid="tk-steps"');
    let stopped = 0;
    p.nodes.tk_sheet.listeners.cancel({ preventDefault: () => stopped++ });
    assert.strictEqual(stopped, 1);
    assert.strictEqual(p.nodes.tk_sheet.open, false);
    p.nodes.tk_sheet.open = true;
    p.nodes.tk_sheet.listeners.click({ target: {} });
    assert.strictEqual(p.nodes.tk_sheet.open, true, 'a click inside the sheet leaves it');
    p.nodes.tk_sheet.listeners.click({ target: p.nodes.tk_sheet });
    assert.strictEqual(p.nodes.tk_sheet.open, false);
  });

  await say('the next steps: Accept and Bill it in the brief\'s order, a refusal said by three buttons is said once above them, a lone one stays on its button', async () => {
    const p = await opened(chit());
    const html = p.sheet();
    assert.ok(html.indexOf('id="tk_do_accept"') < html.indexOf('id="tk_do_bill"') && html.indexOf('id="tk_do_bill"') < html.indexOf('id="tk_do_reject"'));
    has(html, '<div class="sub" data-testid="tk-steps-why">Accept first</div>');
    has(html, 'id="tk_do_complete" data-testid="tk_do_complete" aria-disabled="true" disabled title="Accept first">Delivered</button>');
    lacks(html, 'tk_do_complete-why');
    has(html, 'data-testid="tk_do_bill-why">Accept the order first</span>');
    has(html, '>Reject</button>');
    const lone = await opened(chit({}, { cancel: { ok: false, say: 'Already paid' }, complete: { ok: false, say: 'Other' }, reopen: { ok: false, say: 'Else' } }));
    lacks(lone.sheet(), 'tk-steps-why');
    has(lone.sheet(), 'data-testid="tk_do_cancel-why">Already paid</span>');
    const words = (kind, extra) => opened(chit(Object.assign({ kind }, extra), { complete: { ok: true } })).then((q) => q.sheet());
    has(await words('order_in', { fulfilment: 'pickup' }), '>Handed over</button>');
    has(await words('order_out'), '>Received</button>');
    const task = await words('task');
    has(task, '>Start</button>');
    has(task, '>Done</button>');
    lacks(task, 'tk_do_bill');
  });

  await say('Bill it: greyed with its sentence while the order is new, billed or closed or the server says no; open once accepted and the till opens at the order', async () => {
    const reason = async (over, acts) => (await opened(chit(over, acts))).sheet();
    has(await reason({ billed: true }), 'data-testid="tk_do_bill-why">Already billed</span>');
    has(await reason({ stage: 'closed' }), 'data-testid="tk_do_bill-why">This order is closed</span>');
    has(await reason({}, { bill: { ok: false, say: 'Server says no' } }), 'data-testid="tk_do_bill-why">Server says no</span>');
    const p = await opened(chit({ stage: 'accepted', word: 'Accepted' }, { accept: { ok: false, say: 'Done already' } }));
    has(p.sheet(), 'id="tk_do_bill" data-testid="tk_do_bill" title="Bill it">Bill it</button><span class="why">on the till</span>');
    await p.click('tk_do_bill');
    assert.strictEqual(p.box.location.href, '/till.html?bill=c1');
    const posted = [];
    const hosted = await opened(chit({ stage: 'accepted', word: 'Accepted' }, { accept: { ok: false, say: 'x' } }), { embed: true }, {}, { parent: { postMessage: (m, o) => posted.push([m, o]) } });
    await hosted.click('tk_do_bill');
    same(posted[0], [{ cb: 'tasks', event: 'open', chit_id: 'c1', kind: 'order_in', stage: 'accepted', word: 'Accepted' }, 'https://shop.test']);
    same(posted[1][0], { cb: 'tasks', event: 'bill', chit_id: 'c1', kind: 'order_in', stage: 'accepted', word: 'Accepted', party: 'Asha' });
    lacks(hosted.sheet(), 'on the till');
  });

  await say('a step: Accept sends the status, says what happened and reads the board again; Delivered and Reopen send theirs; the work function and outcome are the screen\'s', async () => {
    const p = await opened(chit({}, { complete: { ok: true }, reopen: { ok: true } }));
    await p.click('tk_do_accept');
    const run = p.log.run[0];
    assert.strictEqual(run.btn, p.nodes.tk_do_accept);
    assert.strictEqual(run.opts.key, 'tk-accept-c1');
    assert.strictEqual(run.opts.failed, 'That step didn\'t go through');
    assert.strictEqual(run.opts.out, 'tk_out');
    await run.fn();
    same(lastCall(p, 'status'), ['status', { params: { id: 'c1' }, body: { status: 'accepted' } }]);
    const reads = p.log.api.filter((a) => a[0] === 'workList').length;
    await run.opts.outcome();
    await settle();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Accepted.');
    assert.ok(p.log.api.filter((a) => a[0] === 'workList').length > reads, 'the board is read again');
    await p.click('tk_do_complete');
    await p.log.run[1].fn();
    same(lastCall(p, 'status')[1].body, { status: 'completed' });
    p.log.run[1].opts.outcome();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Delivered.');
    await p.click('tk_do_reopen');
    await p.log.run[2].fn();
    same(lastCall(p, 'status')[1].body, { status: 'in_progress' });
    const task = await opened(chit({ kind: 'task' }, { complete: { ok: true } }));
    await task.click('tk_do_complete');
    task.log.run[0].opts.outcome();
    assert.strictEqual(task.nodes.tk_out.textContent, 'Done.');
  });

  await say('a step that needs a reason asks for it first: empty says so, a typed one goes with the status as its note', async () => {
    const p = await opened(chit({}, { reject: { ok: true, needs: ['reason'] } }));
    await p.click('tk_do_reject');
    assert.strictEqual(p.log.run.length, 0);
    has(p.nodes.tk_more.innerHTML, 'for="tk_reason">Why is it refused?</label>');
    has(p.nodes.tk_more.innerHTML, 'id="tk_reason" data-testid="tk-reason" maxlength="500"');
    p.nodes.tk_reason.value = '   ';
    p.nodes.tk_reason_go.onclick();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Type the reason first.');
    assert.strictEqual(p.log.run.length, 0);
    p.nodes.tk_reason.value = ' no stock ';
    p.nodes.tk_reason_go.onclick();
    assert.strictEqual(p.log.run[0].btn, p.nodes.tk_reason_go);
    await p.log.run[0].fn();
    same(lastCall(p, 'status'), ['status', { params: { id: 'c1' }, body: { status: 'rejected', note: 'no stock' } }]);
    const open = await opened(chit({}, { complete: { ok: true, needs: ['reason'] } }));
    await open.click('tk_do_complete');
    has(open.nodes.tk_more.innerHTML, 'Lines are still open — why close it?');
  });

  await say('Cancel asks "Cancel this?" first (danger); the buyer\'s cancel goes through the sender\'s void door and asks why', async () => {
    const p = await opened(chit({ stage: 'accepted' }, { cancel: { ok: true } }));
    await p.click('tk_do_cancel');
    same(p.log.run[0].opts.confirm, { title: 'Cancel this?', body: 'ORD-7 stops here. The other party is told.', yes: 'Cancel it', danger: true });
    await p.log.run[0].fn();
    same(lastCall(p, 'status')[1].body, { status: 'cancelled' });
    const voided = await opened(chit({ stage: 'accepted' }, { cancel: { ok: true, via: 'void' } }));
    await voided.click('tk_do_cancel');
    await voided.log.run[0].fn();
    same(lastCall(voided, 'voidChit'), ['voidChit', { params: { id: 'c1' }, body: { reason: '' } }]);
    const why = await opened(chit({ stage: 'accepted' }, { cancel: { ok: true, via: 'void', needs: ['reason'] } }));
    await why.click('tk_do_cancel');
    has(why.nodes.tk_more.innerHTML, 'Why is it cancelled?');
    why.nodes.tk_reason.value = 'wrong shop';
    why.nodes.tk_reason_go.onclick();
    await why.log.run[0].fn();
    same(lastCall(why, 'voidChit')[1].body, { reason: 'wrong shop' });
  });

  await say('the holder: the person holding the order or a line is on the chip; a refused assign says why beside it; no lines says so', async () => {
    const held = await opened(chit({ assignee: { id: 'a1', name: 'Bob' }, lines_assigned_n: 0 }, { assign_task: { ok: false, say: 'Not yours' } }));
    has(held.sheet(), '[chip c1|Bob|task|false] <span class="why" data-testid="tk-assign-why">Not yours</span>');
    lacks(held.sheet(), 'tk-who');
    const line = Object.assign({}, LINE, { assignment: { assignee_actor_id: 'a2', assignee_name: 'Cy' } });
    const lined = await opened(chit({ lines: [line] }));
    has(lined.sheet(), '[chip L1|Cy|line|true]');
    has(lined.sheet(), 'data-testid="tk-line-who-L1">Cy</span>');
    has((await opened(chit({ lines: [] }))).sheet(), '<div class="sub">No lines on this one</div>');
    const calls = await opened(chit(), {}, {});
    assert.strictEqual(calls.box.CBTasks.repeatedWhy({ complete: { ok: false, say: 'A' }, cancel: { ok: false, say: 'A' } }), '');
    assert.strictEqual(calls.box.CBTasks.repeatedWhy({ accept: { ok: false, why: 'B' }, reject: { ok: false, say: 'B' }, reopen: { ok: false, say: 'B' }, cancel: { ok: true } }), 'B');
  });

  await say('a line: its name, quantity, state, price and what is left; Done and Reopen move it; a line with nothing left cannot be delivered', async () => {
    const p = await opened(chit());
    const html = p.sheet();
    has(html, 'data-testid="tk-line-L1"><div class="tk-line-top"><b>Rice</b> <span class="mono">5 kg</span><span class="tag amber" data-testid="tk-line-state-L1">Open</span>');
    has(html, 'data-testid="tk-line-who-L1">Unassigned</span><span class="sub mono">INR 25.00</span></div><div class="tk-line-sub sub">Delivered 0 · left 5</div>');
    has(html, 'id="tk_ld_L1" data-testid="tk_ld_L1" title="Done">Done</button>');
    await p.click('tk_ld_L1');
    assert.strictEqual(p.log.run[0].opts.key, 'tk-line-L1-done');
    assert.strictEqual(p.log.run[0].opts.failed, 'Couldn\'t save the line');
    await p.log.run[0].fn();
    same(lastCall(p, 'wlAssign'), ['wlAssign', { params: { id: 'c1' }, body: { edits: [{ line_id: 'L1', assignee_actor_id: null, assignee_name: null, assignee_type: null, state: 'done' }] } }]);
    p.log.run[0].opts.outcome();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Line done.');
    const done = Object.assign({}, LINE, { remaining: 0, delivered: 5, settings: { state: 'done' }, assignment: { assignee_actor_id: 'a2', assignee_name: 'Cy' } });
    const q = await opened(chit({ lines: [done] }));
    has(q.sheet(), '<div class="tk-line done" data-testid="tk-line-L1">');
    has(q.sheet(), 'data-testid="tk-line-state-L1">Done</span>');
    has(q.sheet(), 'title="Nothing left to deliver">Deliver</button>');
    await q.click('tk_ld_L1');
    await q.log.run[0].fn();
    same(lastCall(q, 'wlAssign')[1].body.edits[0], { line_id: 'L1', assignee_actor_id: 'a2', assignee_name: 'Cy', assignee_type: 'human', state: 'open' });
    q.log.run[0].opts.outcome();
    assert.strictEqual(q.nodes.tk_out.textContent, 'Line reopened.');
    const sent = Object.assign({}, LINE, { remaining: 0, delivered: 5 });
    has((await opened(chit({ lines: [sent] }, { accept: { ok: false, say: 'x' } }))).sheet(), 'data-testid="tk-line-state-L1">Delivered</span>');
  });

  await say('Deliver: the quantity left is offered; nothing typed is asked for; more than ordered asks once more; then it is recorded on the line', async () => {
    const p = await opened(chit());
    await p.click('tk_lv_L1');
    has(p.nodes.tk_lmore_L1.innerHTML, 'for="tk_dq_L1">How much went out? <span class="mono">kg</span></label>');
    has(p.nodes.tk_lmore_L1.innerHTML, 'data-testid="tk-deliver-qty" inputmode="decimal" value="5"');
    has(p.nodes.tk_lmore_L1.innerHTML, 'data-testid="tk-deliver-go">Record</button>');
    p.nodes.tk_dq_L1.value = 'abc';
    p.nodes.tk_dq_L1_go.onclick();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Type a quantity first.');
    p.nodes.tk_dq_L1.value = '0';
    p.nodes.tk_dq_L1_go.onclick();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Type a quantity first.');
    p.nodes.tk_dq_L1.value = '7';
    p.nodes.tk_dq_L1_go.onclick();
    assert.strictEqual(p.nodes.tk_out.textContent, '7 against 5 ordered. Press again to record it anyway.');
    assert.strictEqual(p.log.run.length, 0);
    p.nodes.tk_dq_L1_go.onclick();
    assert.strictEqual(p.log.run[0].opts.key, 'tk-deliver-L1');
    assert.strictEqual(p.log.run[0].opts.failed, 'Couldn\'t record it');
    await p.log.run[0].fn();
    same(p.log.delivered[0], ['wlDeliver', 'c1', [{ line_id: 'L1', quantity: 7, unit: 'kg' }]]);
    p.log.run[0].opts.outcome();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Recorded 7 kg.');
    p.nodes.tk_dq_L1.value = '3';
    p.nodes.tk_dq_L1_go.onclick();
    assert.strictEqual(p.log.run.length, 2, 'within the order: recorded at once');
    const buyer = Object.assign({}, LINE, { theirs: 4, delivered: 1, remaining: 3 });
    const b = await opened(chit({ kind: 'order_out', lines: [buyer] }, { complete: { ok: true } }));
    await b.click('tk_lv_L1');
    has(b.nodes.tk_lmore_L1.innerHTML, 'How much came in?');
    has(b.nodes.tk_lmore_L1.innerHTML, 'value="3"');
    has(b.nodes.tk_lmore_L1.innerHTML, 'data-testid="tk-deliver-go">Received</button>');
    has(b.sheet(), 'Seller says 4 delivered');
  });

  await say('＋ New: a sheet with one question; empty says so; Enter adds; the task is created to self, the sheet closes, the Tasks folder opens', async () => {
    const p = boot({ workList: () => ({ rows: [], total: 0 }) });
    p.handle = p.box.CBTasks.mount({ innerHTML: '' }, {});
    await settle();
    p.nodes.tk_new.onclick();
    has(p.nodes.tk_sheet.innerHTML, '<h2 data-testid="tk-new-title">New task</h2>');
    has(p.nodes.tk_sheet.innerHTML, 'data-required-msg="Type what needs doing first."');
    p.nodes.tk_new_go.onclick();
    assert.strictEqual(p.nodes.tk_out.textContent, 'Type what needs doing first.');
    assert.strictEqual(p.log.run.length, 0);
    p.nodes.tk_new_what.value = '  Order paper ';
    let prevented = 0;
    p.nodes.tk_new_what.onkeydown({ key: 'Enter', preventDefault: () => prevented++ });
    assert.strictEqual(prevented, 1);
    p.nodes.tk_new_what.onkeydown({ key: 'a', preventDefault: () => prevented++ });
    assert.strictEqual(prevented, 1);
    assert.strictEqual(p.log.run[0].opts.key, 'tk-new');
    assert.strictEqual(p.log.run[0].opts.failed, 'Couldn\'t add the task');
    await p.log.run[0].fn();
    same(lastCall(p, 'createChit'), ['createChit', { body: { recipients: [{ name: 'self', role: 'to' }], manual_subject: 'Order paper', subject: 'Order paper', purpose: 'general', line_items: [] } }]);
    p.log.run[0].opts.outcome();
    await settle();
    same(p.log.toast, ['Task added.']);
    assert.strictEqual(p.nodes.tk_sheet.open, false);
    assert.strictEqual(lastCall(p, 'workList')[1].query.view, 'tasks');
  });

  await say('mount with open=<chit>: the named row opens over the list once the board is read', async () => {
    const p = boot({ workOne: () => chit() });
    p.handle = p.box.CBTasks.mount({ innerHTML: '' }, { open: 'c1' });
    await settle();
    assert.strictEqual(lastCall(p, 'workOne')[1].params.id, 'c1');
    has(p.nodes.tk_sheet.innerHTML, 'data-testid="tk-steps"');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
