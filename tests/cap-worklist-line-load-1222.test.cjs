/* cap-worklist-line-load-1222.test.cjs — T1: the Work list's LINE CARD actions (cap-worklist.js 934-1928, not the card's big html), LOADED and CALLED (22 Dec 2026, cov-06-1222)
 * OWNS      public/app/cap-worklist.js: opening a line from outside (wlOpenLine), reading its card (wlLine), painting the card and keeping what was typed
 *           (wlPaintCard, wlKeepFields, wlRestoreFields), the input builder (wlInput), closing, the cost and delivery saves (wlActSave and its rows), marking
 *           done and the assignment save; run with the register words and register section (raida-words.js, cap-worklist-raida.js) in ONE vm under REAL
 *           absolute file names (the run recorder credits a vm-loaded script only under an absolute path); every answer worked by hand.
 * CALLED BY the web CI run (node tests/cap-worklist-line-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network. The card's own html (wlLineHTML, ~400 lines of markup) is replaced by a marker here: a separate pass. Not done here (inline in a .html): nothing.
 * CARD      05-orders-and-workflow/worklist
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 600));

const WORKLIST = { migrated: true, people: [{ name: 'Asha', actor_id: 'a1', lines: [{ line_id: 'l1', chit_id: 'c1', state: 'open', due_date: '2026-01-05' }, { line_id: 'l2', chit_id: 'c1', state: 'done' }] }] };

function page(replies, extra) {
  const nodes = {}, log = { api: [], modal: [], toast: [], closed: 0, mounted: [] };
  const box = Object.assign({
    console, esc, escJs: (s) => String(s), tx: (s) => s, EP: {}, CBLocale: { date: () => 'DATE' },
    document: { getElementById: (id) => nodes[id] || null, querySelector: (sel) => (sel === '.shell' ? nodes.shell || null : sel === '#modalhost .modal' ? nodes.modalbox || null : null) },
    modal: (html, wide, opts) => log.modal.push([html, wide, opts]),
    closeModal: () => { log.closed++; },
    toast: (m) => log.toast.push(m),
    api: async (key, o) => { log.api.push([key, o]); const r = (replies || {})[key]; const v = typeof r === 'function' ? r(o) : r; if (v && v.__throw) throw v.__throw; return v; },
    registerOffWords: () => '', RAIDA_KINDS: undefined,
  }, extra || {});
  delete box.RAIDA_KINDS;
  box.apiEveryPage = (key, rowsKey, opts) => box.api(key, opts); /* the whole-list reader (tests/api-every-page.test.cjs holds its paging): here one call */
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  for (const f of ['raida-words.js', 'cap-worklist.js', 'cap-worklist-raida.js']) {
    const full = path.join(APP, f);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  box.wlLineHTML = (loading) => 'CARD:' + loading;
  return { box, log, nodes };
}
const field = (value) => ({ value });
const rowOf = (over) => Object.assign({ line_id: 'l1', chit_id: 'c1', actor_id: 'a1', who: 'Asha', due_date: '2026-01-05', state: 'open' }, over || {});

(async () => {
  await say('wlOpenLine: no line is nothing; the list is read first when it is not; a done line makes the list show done lines; a line not on it says so', async () => {
    const p = page({ worklist: WORKLIST, wlChit: { header: {} }, wlActors: { actors: [{ id: 'a1' }] } });
    p.nodes.modalhost = { innerHTML: '<x>', querySelectorAll: () => [] };
    await p.box.wlOpenLine('c1', '');
    assert.strictEqual(p.log.api.length, 0);
    await p.box.wlOpenLine('c1', 'l1');
    same(p.log.api.map((a) => a[0]), ['worklist', 'wlChit', 'wlActors']);
    same(p.log.api[1][1], { params: { id: 'c1' } });
    assert.strictEqual(p.box.WLL.row.line_id, 'l1');
    assert.strictEqual(p.box.WLL.row.who, 'Asha');
    same(p.box.WLL.actors, [{ id: 'a1' }]);
    assert.strictEqual(p.box.WL.showDone, undefined);
    await p.box.wlOpenLine('c1', 'l2');
    assert.strictEqual(p.box.WL.showDone, true, 'a done line shows the done lines');
    assert.strictEqual(p.box.WLL.row.line_id, 'l2');
    await p.box.wlOpenLine('c1', 'nope');
    same(p.log.toast, ['That line is not on the worklist — open it from My work.']);
    assert.strictEqual(p.box.WLL.row.line_id, 'l2');
    const sick = page({ worklist: { __throw: new Error('down') } });
    await sick.box.wlOpenLine('c1', 'l1');
    same(sick.log.toast, ['That line is not on the worklist — open it from My work.']);
  });

  await say('wlLine: the card shows loading, then reads the chit and the people once; a failed read is marked failed; the actors may come as a list or items', async () => {
    const p = page({ wlChit: { header: { x: 1 } }, wlActors: { items: [{ id: 'a2' }] } });
    p.box.WL.data = WORKLIST;
    p.nodes.modalhost = { innerHTML: '<x>', querySelectorAll: () => [] };
    p.box.WLL.tab = 'raida'; p.box.WLL.raida = { stale: 1 }; p.box.WLL.raidaClosing = 'r1';
    await p.box.wlLine('nope');
    assert.strictEqual(p.box.WLL.row, null);
    await p.box.wlLine('l1');
    same(p.log.modal.map((m) => m[0]), ['CARD:true', 'CARD:false']);
    assert.strictEqual(p.box.WLL.tab, null);
    assert.strictEqual(p.box.WLL.raida, null);
    assert.strictEqual(p.box.WLL.raidaClosing, null);
    same(p.box.WLL.det, { header: { x: 1 } });
    same(p.box.WLL.actors, [{ id: 'a2' }]);
    assert.strictEqual(p.box.WLL.failed, false);
    assert.strictEqual(p.box.WLL.loading, false);
    await p.box.wlLine('l1');
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'wlActors').length, 1, 'the people are read once');
    const arr = page({ wlChit: {}, wlActors: [{ id: 'a3' }] });
    arr.box.WL.data = WORKLIST;
    await arr.box.wlLine('l1');
    same(arr.box.WLL.actors, [{ id: 'a3' }]);
    const none = page({ wlChit: {}, wlActors: { __throw: new Error('x') } });
    none.box.WL.data = WORKLIST;
    await none.box.wlLine('l1');
    same(none.box.WLL.actors, []);
    const bad = page({ wlChit: { __throw: new Error('x') } });
    bad.box.WL.data = WORKLIST;
    await bad.box.wlLine('l1');
    assert.strictEqual(bad.box.WLL.failed, true);
    assert.strictEqual(bad.box.WLL.loading, false);
    assert.strictEqual(bad.log.modal.length, 1, 'no host open: no second paint');
  });

  await say('wlPaintCard: the card opens movable and wide (not on a phone), capped to the shell\'s width, with what was typed put back and the threads mounted', () => {
    const p = page({}, { UI: { vp: 'desk' }, SESSION: { entity: 'Shop One' }, CBThread: { mountAll: (host, o) => p.log.mounted.push([host, o]) } });
    const typed = field('5'), box = { style: { width: '820px' } };
    p.nodes.modalhost = { innerHTML: '<x>', querySelectorAll: () => [{ id: 'wl_amt', value: '5', type: 'number' }, { id: 'wl_chk', value: 'on', type: 'checkbox' }, { id: 'wl_skip', value: 'zz', type: 'text' }] };
    p.nodes.shell = { getBoundingClientRect: () => ({ width: 400.4 }) };
    p.nodes.modalbox = box;
    p.nodes.wl_amt = typed;
    p.box.WLL._clearBox = 'wl_skip';
    typed.value = '';
    p.box.wlPaintCard(true);
    same(p.log.modal[0], ['CARD:true', true, { pop: 'POP084', key: 'cb_wl_line', minW: 320, minH: 240, minimise: true }]);
    assert.strictEqual(box.style.maxWidth, '400px');
    assert.strictEqual(box.style.width, '400px');
    assert.strictEqual(typed.value, '5');
    assert.strictEqual(p.box.WLL._clearBox, null);
    assert.strictEqual(p.log.mounted[0][0], p.nodes.modalhost);
    same(p.log.mounted[0][1], { context: { host: 'worklist' }, me: 'Shop One' });
    const phone = page({}, { UI: { vp: 'mob' } });
    phone.box.wlPaintCard(false);
    assert.strictEqual(phone.log.modal[0][1], false);
    const narrow = page({});
    narrow.nodes.modalbox = { style: { width: '300px' } };
    narrow.nodes.shell = { getBoundingClientRect: () => ({ width: 500 }) };
    narrow.box.wlPaintCard(false);
    assert.strictEqual(narrow.nodes.modalbox.style.width, '300px', 'a card narrower than the shell keeps its size');
    assert.strictEqual(narrow.nodes.modalbox.style.maxWidth, '500px');
  });

  await say('wlKeepFields and wlRestoreFields: the typed text of each field except the one cleared on purpose and ticks; a blank or missing value is never put back; a failing page is no fields', () => {
    const p = page({});
    same(p.box.wlKeepFields(), {});
    p.nodes.modalhost = { querySelectorAll: () => [{ id: 'a', value: '1', type: 'text' }, { id: 'b', value: '2', type: 'radio' }, { id: 'c', value: '3', type: 'text' }] };
    same(p.box.wlKeepFields(), { a: '1', c: '3' });
    same(p.box.wlKeepFields('c'), { a: '1' });
    p.nodes.modalhost = { querySelectorAll: () => { throw new Error('gone'); } };
    same(p.box.wlKeepFields(), {});
    const a = field('server'), b = field('server');
    p.nodes.a = a; p.nodes.b = b;
    p.box.wlRestoreFields({ a: 'typed', b: '', zz: 'x' });
    assert.strictEqual(a.value, 'typed');
    assert.strictEqual(b.value, 'server');
    p.box.wlRestoreFields(null);
  });

  await say('wlInput: a text box or a note box with its stamp, id, test id, placeholder, value, size and the typing handler escaped', () => {
    const { box } = page({});
    const note = box.wlInput('wl_note', { lines: 3, stamp: 'RAL002-I10', testid: 'wl-note', placeholder: 'say "it"' });
    has(note, '<textarea data-cbsid="RAL002-I10" id="wl_note" data-testid="wl-note" rows="3" placeholder="say &quot;it&quot;" style="width:100%;');
    has(note, 'resize:vertical;min-height:86px"></textarea>');
    const plain = box.wlInput('wl_x');
    assert.strictEqual(plain, '<input id="wl_x" style="flex:1 1 auto;min-width:0;font-size:14px;padding:10px 12px;border:1px solid var(--line);border-radius:9px;font-variant-numeric:tabular-nums">');
    const num = box.wlInput('wl_amt', { stamp: 'RAL002-I12', testid: 'wl-amt', type: 'number', grow: 2, big: true, value: 0, placeholder: 'cost in INR', oninput: 'f("a")' });
    has(num, '<input data-cbsid="RAL002-I12" id="wl_amt" data-testid="wl-amt" oninput="f(&quot;a&quot;)" type="number" step="any" inputmode="decimal" value="0" placeholder="cost in INR" style="flex:2 1 auto;min-width:0;font-size:19px;font-weight:800;');
  });

  await say('wlCardClose: closes the card and reads the list again only when something on the card was saved', async () => {
    const p = page({ worklist: WORKLIST });
    p.box.wlCardClose();
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.api.length, 0);
    p.box.WLL.dirty = true;
    p.box.wlCardClose();
    assert.strictEqual(p.log.closed, 2);
    assert.strictEqual(p.box.WLL.dirty, false);
    assert.strictEqual(p.log.api[0][0], 'worklist');
    await new Promise((r) => setTimeout(r, 5));
  });

  await say('the cost and delivery rows: typed text is trimmed; a cost needs a name and a quantity or amount; a delivery needs a quantity that is not zero', () => {
    const p = page({});
    const set = (o) => Object.keys(o).forEach((k) => { p.nodes[k] = field(o[k]); });
    assert.strictEqual(p.box.wlActFieldText('wl_what'), '');
    set({ wl_what: '  Spanner ', wl_cqty: '', wl_cunit: '', wl_amt: '350' });
    same(p.box.wlActCostRow('l1'), { row: { line_id: 'l1', kind: 'add', particulars: 'Spanner', quantity: 0, unit: null, amount: 350 } });
    set({ wl_cqty: '2', wl_cunit: 'kg', wl_amt: '' });
    same(p.box.wlActCostRow('l1').row, { line_id: 'l1', kind: 'add', particulars: 'Spanner', quantity: 2, unit: 'kg', amount: null });
    set({ wl_what: ' ' });
    same(p.box.wlActCostRow('l1'), { refusal: 'Say what the cost was for' });
    set({ wl_what: 'Oil', wl_cqty: '', wl_amt: '' });
    same(p.box.wlActCostRow('l1'), { refusal: 'Give a quantity or an amount' });
    set({ wl_qty: '2.5', wl_ref: '' });
    same(p.box.wlActDeliveryRow({ line_id: 'l1', unit: 'kg' }), { row: { line_id: 'l1', quantity: 2.5, unit: 'kg', reference: null } });
    set({ wl_ref: ' DN-4 ' });
    same(p.box.wlActDeliveryRow({ line_id: 'l1' }).row, { line_id: 'l1', quantity: 2.5, unit: null, reference: 'DN-4' });
    set({ wl_qty: 'abc' });
    same(p.box.wlActDeliveryRow({ line_id: 'l1' }), { refusal: 'A delivery needs a quantity' });
    set({ wl_qty: '0' });
    same(p.box.wlActDeliveryRow({ line_id: 'l1' }), { refusal: 'A delivery needs a quantity' });
    set({ wl_qty: '' });
    same(p.box.wlActDeliveryRow({ line_id: 'l1' }), { refusal: 'A delivery needs a quantity' });
  });

  await say('wlActSave: a cost is added to the line and the form cleared (the card stays open, the list is marked to re-read); a delivery closes the card and re-reads; a refusal or a failure is a toast; one save at a time', async () => {
    const p = page({ wlDeliver: { progress: { delivered: 3 } }, worklist: WORKLIST });
    const set = (o) => Object.keys(o).forEach((k) => { p.nodes[k] = field(o[k]); });
    p.box.WLL.row = rowOf();
    p.box.WLL.det = {};
    set({ wl_what: 'Spanner', wl_cqty: '', wl_cunit: '', wl_amt: '350', wl_mat: 'm1', wl_qty: '' });
    await p.box.wlActSave('cost');
    same(p.log.api[0], ['wlDeliver', { params: { id: 'c1' }, body: { rows: [{ line_id: 'l1', kind: 'add', particulars: 'Spanner', quantity: 0, unit: null, amount: 350 }] } }]);
    same(p.log.toast, ['Added to the line']);
    assert.strictEqual(p.nodes.wl_what.value, '');
    assert.strictEqual(p.nodes.wl_amt.value, '');
    assert.strictEqual(p.nodes.wl_mat.value, '');
    same(p.box.WLL.det.line_delivery, { delivered: 3 });
    assert.strictEqual(p.box.WLL.dirty, true);
    assert.strictEqual(p.log.closed, 0);
    assert.strictEqual(p.log.modal.length, 1, 'the card is painted again');
    assert.strictEqual(p.box.WLL.saving, false);
    set({ wl_qty: '4', wl_ref: '' });
    p.box.WLL.row = rowOf({ unit: 'kg' });
    await p.box.wlActSave('delivery');
    same(p.log.api[1][1].body, { rows: [{ line_id: 'l1', quantity: 4, unit: 'kg', reference: null }] });
    assert.strictEqual(p.log.toast[1], 'Delivery recorded');
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.api[2][0], 'worklist');
    set({ wl_qty: '0' });
    await p.box.wlActSave('delivery');
    assert.strictEqual(p.log.toast[2], 'A delivery needs a quantity');
    assert.strictEqual(p.log.api.length, 3);
    p.box.api = async () => { throw new Error('x'); };
    set({ wl_qty: '1' });
    await p.box.wlActSave('delivery');
    assert.strictEqual(p.log.toast[3], 'Could not record that');
    p.box.failWords = (e, what) => 'FW:' + what;
    await p.box.wlActSave('delivery');
    assert.strictEqual(p.log.toast[4], 'FW:Could not record that');
    p.box.WLL.saving = true;
    await p.box.wlActSave('delivery');
    assert.strictEqual(p.log.toast.length, 5, 'a second save while one runs is ignored');
    p.box.WLL.saving = false; p.box.WLL.row = null;
    await p.box.wlActSave('delivery');
    assert.strictEqual(p.log.toast.length, 5);
    p.box.wlActAfterCost(null);
  });

  await say('wlSetState, wlLineSave and wlAssignSave: done and reopen keep the holder and day; a saved edit closes the card, says so and re-reads; a failure says why and leaves the card', async () => {
    const p = page({ wlAssign: {}, worklist: WORKLIST });
    p.box.WLL.row = rowOf();
    await p.box.wlSetState('done');
    same(p.log.api[0], ['wlAssign', { params: { id: 'c1' }, body: { edits: [{ line_id: 'l1', state: 'done', assignee_actor_id: 'a1', assignee_name: 'Asha', due_date: '2026-01-05' }] } }]);
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.toast[0], 'Marked done');
    assert.strictEqual(p.log.api[1][0], 'worklist');
    p.box.WLL.row = rowOf({ who: 'Unassigned', actor_id: undefined, due_date: undefined });
    await p.box.wlSetState('open');
    same(p.log.api[2][1].body.edits[0], { line_id: 'l1', state: 'open', assignee_actor_id: null, assignee_name: null, due_date: null });
    assert.strictEqual(p.log.toast[1], 'Reopened');
    p.nodes.wl_who = { value: 'a2', selectedIndex: 1, options: [{ text: 'Nobody' }, { text: 'Bob' }] };
    p.nodes.wl_due = { value: '2026-02-02' };
    p.box.WLL.row = rowOf({ state: undefined });
    await p.box.wlLineSave();
    same(p.log.api[4][1].body.edits[0], { line_id: 'l1', state: 'open', assignee_actor_id: 'a2', assignee_name: 'Bob', due_date: '2026-02-02' });
    assert.strictEqual(p.log.toast[2], 'Updated');
    p.nodes.wl_who = { value: '', selectedIndex: -1, options: [] };
    p.nodes.wl_due = { value: '' };
    await p.box.wlLineSave();
    same(p.log.api[6][1].body.edits[0], { line_id: 'l1', state: 'open', assignee_actor_id: null, assignee_name: null, due_date: null });
    const closed = p.log.closed;
    p.box.api = async () => { throw new Error('refused'); };
    await p.box.wlAssignSave({ state: 'done' }, 'ok');
    assert.strictEqual(p.log.toast[p.log.toast.length - 1], 'refused');
    p.box.api = async () => { throw {}; };
    await p.box.wlAssignSave({ state: 'done' }, 'ok');
    assert.strictEqual(p.log.toast[p.log.toast.length - 1], 'Could not save that');
    assert.strictEqual(p.log.closed, closed);
    p.box.WLL.row = null;
    await p.box.wlSetState('done');
    await p.box.wlLineSave();
    await p.box.wlAssignSave({}, 'x');
  });

  await say('wlOpen: opens the chit detail when the page has it, else does nothing', () => {
    const opened = [];
    const p = page({}, { openChitDetail: (id) => opened.push(id) });
    p.box.wlOpen('c9');
    same(opened, ['c9']);
    page({}).box.wlOpen('c9');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
