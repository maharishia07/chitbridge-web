/* suppliers-load-1222.test.cjs — T1: the Suppliers list (cap-suppliers.js), LOADED and CALLED (22 Dec 2026, cov-07-1222)
 * OWNS      public/app/cap-suppliers.js: the name and kind helpers, the "can you order" reading, the list (columns, next, row actions, filters, sorts, search, head), the read,
 *           the add-a-supplier dialog and its save (by User ID or email, or a local name, with the 404 "add as local" way out); loaded under its REAL absolute file name
 *           (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand. Its sibling: supplies-load-1222.test.cjs.
 * CALLED BY the web CI run (node tests/suppliers-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page (nodes by id, a fake dialog), a recorded api, a captured CBList config, CBAction.run answered by the test. Not done here (inline in a .html): nothing.
 * CARD      12-suppliers-and-purchasing/suppliers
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

function page(file, extra) {
  const log = { api: [], run: [], toast: [], mounts: [], logs: [], modal: [], closed: 0, timers: [], created: 0 };
  const nodes = {};
  const box = Object.assign({
    console, esc, escJs: (s) => String(s), tx: (s) => s, txf, EP: {}, cblog: (l, m) => log.logs.push([l, m]), toast: (m) => log.toast.push(m),
    txn: (one, many, n, o) => (n === 1 ? one : many).replace('{count}', n).replace('{c}', o.c),
    partyNameOf: (x) => x.nickname || x.display_name || '',
    apiEveryPage: async (key, field) => { log.api.push([key, field]); return log.rows === undefined ? [] : log.rows; },
    api: async (key, o) => { log.api.push([key, o]); if (log.fail) throw log.fail; return log.reply; },
    CBList: { mount: (host, cfg) => { log.mounts.push({ host, cfg }); return { destroy() { log.destroyed = (log.destroyed || 0) + 1; }, refresh() { log.refresh = (log.refresh || 0) + 1; } }; } },
    CBAction: { run: (btn, fn, opts) => { log.run.push({ btn, fn, opts }); return Promise.resolve(log.answer || { ok: true, value: {} }); } },
    document: {
      getElementById: (id) => nodes[id] || null, querySelector: (sel) => 'BTN[' + sel + ']',
      createElement: () => { log.created++; return log.fakeNode ? log.fakeNode() : { style: {}, innerHTML: '', setAttribute() {}, appendChild() {} }; },
      body: { appendChild: () => {} },
    },
    setTimeout: (fn) => { log.timers.push(fn); },
    modal: (html, wide) => log.modal.push([html, wide]), closeModal: () => { log.closed++; },
    fmtMoney: (n, code) => code + ' ' + n, moneyCode: () => 'INR',
  }, extra || {});
  box.window = box; box.globalThis = box;
  box.taxNumberShown = require('./support-tax-number.cjs')(() => null);
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log, nodes };
}
const col = (cols, key) => cols.filter((c) => c.key === key)[0];
const S1 = { supplier_list_id: 's1', nickname: 'Acme', category: 'Dairy', preferred: true, user_id: 'acme@x.test', on_rail: true, has_catalogue: true, facts: { gstin: '29ABC', gstin_rung: 'verified', country: 'IN' } };

(async () => {
  await say('supName, supKindOf and isUserId: the name or a dash, the list a supplier belongs to, what looks like a User ID or an email', async () => {
    const p = page('cap-suppliers.js');
    assert.strictEqual(p.box.supName({ nickname: 'Acme' }), 'Acme');
    assert.strictEqual(p.box.supName({}), '—');
    assert.strictEqual(p.box.supKindOf({ supply_kind: 'own_use' }), 'own_use');
    assert.strictEqual(p.box.supKindOf({ supply_kind: 'resale' }), 'resale');
    assert.strictEqual(p.box.supKindOf(null), 'resale');
    assert.strictEqual(p.box.isUserId('a@b.co'), true);
    assert.strictEqual(p.box.isUserId('  a@b.co  '), true);
    assert.strictEqual(p.box.isUserId('abcdefgh'), true);
    assert.strictEqual(p.box.isUserId('abcdefg'), false, 'seven letters is a name');
    assert.strictEqual(p.box.isUserId('Acme Dairy Ltd'), false, 'spaces make it a name');
    assert.strictEqual(p.box.isUserId(null), false);
  });

  await say('ready: one-sided first, then off the network, then with or without a catalogue — each with its words and tone', async () => {
    const p = page('cap-suppliers.js');
    const ready = (x) => JSON.parse(JSON.stringify(p.box.CBSuppliers.ready(x)));
    same(ready({ one_sided: { why: 'They have no account' }, on_rail: false }), { k: 'one', text: 'Orders stay with you', why: 'They have no account', tone: 'amber' });
    same(ready({ on_rail: false }), { k: 'off', text: 'Not on the network', why: 'Record what you buy from them by hand.', tone: '' });
    same(ready({ has_catalogue: true }), { k: 'cat', text: 'Can order · catalogue', why: 'Their catalogue is published: order from it in Tasks & Orders.', tone: 'green' });
    same(ready({ one_sided: {} }), { k: 'nocat', text: 'On the network · no catalogue', why: 'They have published no catalogue, so what they stock is not known.', tone: 'amber' });
  });

  const mounted = async (rows, extra) => {
    const p = page('cap-suppliers.js', extra);
    p.log.rows = rows;
    const host = { innerHTML: '', querySelector: (sel) => ({ sel }) };
    p.handle = p.box.CBSuppliers.mount(host);
    p.host = host;
    await settle();
    p.cfg = p.log.mounts[0].cfg;
    return p;
  };

  await say('mount: draws the slot, reads every page of the list (an array or {suppliers}), and a failed read is the error state with a log line', async () => {
    const p = await mounted([S1]);
    assert.strictEqual(p.host.innerHTML, '<div id="ops_sup" class="op-list" data-testid="ops-suppliers"></div>');
    same(p.log.mounts[0].host, { sel: '#ops_sup' });
    same(p.log.api, [['supList', 'suppliers']]);
    assert.strictEqual(p.cfg.rows().length, 1);
    assert.strictEqual(p.cfg.state(), null);
    assert.strictEqual(p.cfg.id(S1), 's1');
    assert.strictEqual(p.cfg.rowTid(S1), 'sup-row-s1');
    same(p.cfg.error(), { title: 'Could not read your suppliers.', sub: 'Nothing was changed. Try again in a moment.' });
    same(p.cfg.empty, { title: 'No suppliers yet.', sub: 'Add one by their User ID or email, or just a name.' });
    p.box.CBSuppliers.mount(p.host);
    assert.strictEqual(p.log.destroyed, 1);
    const wrapped = await mounted({ suppliers: [S1, S1] });
    assert.strictEqual(wrapped.cfg.rows().length, 2);
    const nothing = await mounted(null);
    same(nothing.cfg.rows(), []);
    const sick = page('cap-suppliers.js', { apiEveryPage: async () => { throw new Error('offline'); } });
    sick.box.CBSuppliers.mount({ innerHTML: '', querySelector: () => ({}) });
    assert.strictEqual(sick.log.mounts[0].cfg.state(), 'loading');
    await settle();
    assert.strictEqual(sick.log.mounts[0].cfg.state(), 'error');
    same(sick.log.logs, [['error', 'suppliers: GET /api/relationships/suppliers failed — offline']]);
    sick.box.CBSuppliers.load();
    assert.ok(sick.log.mounts[0].cfg.onRetry, 'a retry is offered');
  });

  await say('the columns: name with the star and category, the order tag, the network id or off-rail, the tax number with its word and proof', async () => {
    const p = await mounted([S1]);
    const cols = p.cfg.columns();
    same(cols.map((c) => c.key), ['name', 'ready', 'cbid', 'tax']);
    assert.strictEqual(col(cols, 'name').cell(S1), '<span title="Preferred" aria-label="Preferred">★</span> Acme <span class="tag">Dairy</span>');
    assert.strictEqual(col(cols, 'name').cell({ display_name: 'Bolt & Co' }), 'Bolt & Co'.replace('&', '&amp;'));
    assert.strictEqual(col(cols, 'ready').tid(S1), 'sup-ready-s1');
    assert.strictEqual(col(cols, 'ready').cell(S1), '<span class="tag green">Can order · catalogue</span>');
    assert.strictEqual(col(cols, 'ready').cell({ on_rail: false }), '<span class="tag">Not on the network</span>');
    assert.strictEqual(col(cols, 'cbid').cell(S1), '<span class="mono">acme@x.test</span>');
    assert.strictEqual(col(cols, 'cbid').cell({ bridge_id: 'BR-1' }), '<span class="mono">BR-1</span>');
    assert.strictEqual(col(cols, 'cbid').cell({ user_id: 'u', on_rail: false }), '<span class="sub">off-rail</span>');
    assert.strictEqual(col(cols, 'cbid').cell({}), '<span class="sub">off-rail</span>');
    assert.strictEqual(col(cols, 'tax').cell({}), '<span class="sub">—</span>');
    assert.strictEqual(col(cols, 'tax').cell(S1), '<span class="sub">Tax number</span> <span class="mono">29ABC</span> <span class="sub">· verified</span>');
    p.box.taxIdWord = (c) => 'GSTIN-' + c;
    assert.strictEqual(col(cols, 'tax').cell({ facts: { gstin: 'G1', country: 'IN' } }), '<span class="sub">GSTIN-IN</span> <span class="mono">G1</span>');
  });

  await say('next: the why of the order reading, the certificates line and the notes when there are any', async () => {
    const p = await mounted([S1]);
    assert.strictEqual(p.cfg.next(S1), '<div data-testid="sup-next-s1"><div>Their catalogue is published: order from it in Tasks &amp; Orders.</div><div class="sub">Required certificates are checked in a later release.</div></div>');
    has(p.cfg.next({ supplier_list_id: 's2', notes: 'Pays <net 30>' }), '<div class="sub">Pays &lt;net 30&gt;</div></div>');
  });

  await say('filters, search, sorts and views: kind and order tags, search over names and ids, starred first, A-Z, ready first; To sell is the first view', async () => {
    const p = await mounted([S1]);
    const own = { supplier_list_id: 's2', nickname: 'Zed', supply_kind: 'own_use', on_rail: false };
    const nocat = { supplier_list_id: 's3', nickname: 'Beta', on_rail: true };
    const one = { supplier_list_id: 's4', nickname: 'Alpha', one_sided: { why: 'x' }, preferred: true };
    const [kind, ready] = p.cfg.filters;
    assert.strictEqual(kind.match(own, 'own_use'), true);
    assert.strictEqual(kind.match(own, 'resale'), false);
    assert.strictEqual(kind.match(S1, 'resale'), true);
    same(['cat', 'nocat', 'off', 'one'].map((v) => [S1, nocat, own, one].filter((x) => ready.match(x, v)).map((x) => x.supplier_list_id)), [['s1'], ['s3'], ['s2'], ['s4']]);
    assert.strictEqual(p.cfg.search(S1), 'Acme Dairy acme@x.test 29ABC');
    assert.strictEqual(p.cfg.search({ display_name: 'Q', bridge_id: 'B' }), 'Q B');
    const rows = [S1, own, nocat, one];
    const by = (key) => p.cfg.sorts.filter((s) => s.key === key)[0];
    same(rows.slice().sort(by('pref').cmp).map((x) => x.supplier_list_id), ['s1', 's4', 's3', 's2']);
    same(rows.slice().sort(by('az').cmp).map((x) => x.supplier_list_id), ['s1', 's4', 's3', 's2']);
    same(rows.slice().sort(by('ready').cmp).map((x) => x.supplier_list_id), ['s1', 's3', 's4', 's2']);
    same(p.cfg.views.items.map((v) => [v.key, v.filt.kind]), [['trade', 'resale'], ['other', 'own_use']]);
    same(p.cfg.preset, { filt: { kind: 'resale' } });
  });

  await say('the row actions: Preferred flips the star, Move switches list, Remove asks first; each reloads the list only when it worked', async () => {
    const p = await mounted([S1]);
    const acts = p.cfg.actions;
    same(acts.map((a) => [a.id, a.tid]), [['preferred', 'sup-pref'], ['supply_kind', 'sup-move'], ['remove', 'sup-remove']]);
    acts[0].run(S1);
    let call = p.log.run[0];
    assert.strictEqual(call.btn, 'BTN[[data-act="preferred"][data-actrow="s1"]]');
    assert.strictEqual(call.opts.key, 'sup-preferred-s1');
    assert.strictEqual(call.opts.done, 'No longer preferred');
    assert.strictEqual(call.opts.failed, 'Could not change the supplier — try again');
    await call.fn();
    same(p.log.api.filter((a) => a[0] === 'supPatch').pop(), ['supPatch', { params: { id: 's1' }, body: { preferred: false } }]);
    await settle();
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'supList').length, 2, 'a good change reloads');
    acts[0].run({ supplier_list_id: 's9' });
    assert.strictEqual(p.log.run[1].opts.done, 'Marked preferred');
    acts[1].run(S1);
    await p.log.run[2].fn();
    same(p.log.api.filter((a) => a[0] === 'supPatch').pop()[1].body, { supply_kind: 'own_use' });
    assert.strictEqual(p.log.run[2].opts.done, 'Moved');
    acts[1].run({ supplier_list_id: 's2', supply_kind: 'own_use' });
    await p.log.run[3].fn();
    same(p.log.api.filter((a) => a[0] === 'supPatch').pop()[1].body, { supply_kind: 'resale' });
    await settle();
    p.log.answer = { ok: false };
    const before = p.log.api.filter((a) => a[0] === 'supList').length;
    acts[2].run(S1);
    call = p.log.run[4];
    assert.strictEqual(call.opts.key, 'sup-remove-s1');
    assert.strictEqual(call.opts.confirm.title, 'Remove Acme from your list?');
    assert.strictEqual(call.opts.confirm.body, 'Their business and your past bills are untouched — only your list entry goes.');
    same([call.opts.confirm.yes, call.opts.confirm.danger, call.opts.done, call.opts.failed], ['Remove', true, 'Supplier removed', 'Could not remove the supplier — try again']);
    await call.fn();
    same(p.log.api.filter((a) => a[0] === 'supDel').pop(), ['supDel', { params: { id: 's1' } }]);
    await settle();
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'supList').length, before, 'a refused change does not reload');
    p.log.answer = { ok: true };
    acts[2].run(S1);
    await settle();
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'supList').length, before + 1);
  });

  const dialog = () => {
    const ctrl = { go: {}, q: { value: '', focused: 0, focus() { this.focused++; } }, checked: null, closes: 0, shown: 0, attrs: {} };
    const out = { textContent: '', innerHTML: '', button: {}, querySelector() { return this.button; } };
    const node = {
      className: '', innerHTML: '', setAttribute(k, v) { ctrl.attrs[k] = v; }, close() { ctrl.closes++; }, showModal() { ctrl.shown++; }, xs: [{}, {}],
      querySelectorAll() { return this.xs; },
      querySelector(sel) { return sel === '[data-testid="sup-add-go"]' ? ctrl.go : sel === '#sp_q' ? ctrl.q : sel === '#sp_out' ? out : sel === 'input[name="sp_kind"]:checked' ? ctrl.checked : null; },
    };
    return { node, ctrl, out };
  };

  await say('head and openAdd: the + Add supplier button opens one reused dialog with the list kind pre-chosen; its close buttons close it; no showModal falls back to the open attribute', async () => {
    const d = dialog();
    const p = await mounted([S1], {});
    p.log.fakeNode = () => d.node;
    const head = p.cfg.head();
    assert.strictEqual(head.title, 'Suppliers');
    same(head.chips, [{ text: '1 supplier', tid: 'sup-count' }]);
    const el = { innerHTML: '', firstChild: {} };
    head.slot(el);
    has(el.innerHTML, 'data-testid="sup-add-open">+ Add supplier</button>');
    el.firstChild.onclick();
    assert.strictEqual(p.log.created, 1);
    assert.strictEqual(d.node.className, 'sheet');
    assert.strictEqual(d.ctrl.attrs['data-testid'], 'sup-add-dlg');
    has(d.node.innerHTML, '<h2>Add a supplier</h2>');
    has(d.node.innerHTML, 'name="sp_kind" value="resale" checked data-testid="sup-add-trade"');
    assert.ok(!d.node.innerHTML.includes('value="own_use" checked'));
    assert.strictEqual(d.ctrl.shown, 1);
    assert.strictEqual(d.ctrl.q.focused, 1);
    d.node.xs[0].onclick();
    assert.strictEqual(d.ctrl.closes, 1);
    el.firstChild.onclick();
    assert.strictEqual(p.log.created, 1, 'the dialog is made once');
    delete d.node.showModal;
    el.firstChild.onclick();
    assert.strictEqual(d.ctrl.attrs.open, '');
    const none = await mounted([]);
    same(none.cfg.head().chips, []);
    same((await mounted([S1, S1])).cfg.head().chips, [{ text: '2 suppliers', tid: 'sup-count' }]);
  });

  await say('add: nothing typed asks for it; a name adds a local supplier; a User ID or email links one; the kind chosen comes along and the list reloads', async () => {
    const d = dialog();
    const p = await mounted([S1]);
    p.log.fakeNode = () => d.node;
    const open = () => { const el = { innerHTML: '', firstChild: {} }; p.cfg.head().slot(el); el.firstChild.onclick(); };
    open();
    d.ctrl.go.onclick();
    assert.strictEqual(d.out.textContent, 'Type their name, User ID or email.');
    assert.strictEqual(p.log.run.length, 0);
    d.ctrl.q.value = '  Acme Dairy  ';
    d.ctrl.go.onclick();
    let call = p.log.run[0];
    assert.strictEqual(call.btn, d.ctrl.go);
    assert.strictEqual(call.opts.key, 'sup-add');
    assert.strictEqual(call.opts.busy, 'Adding…');
    await call.fn();
    same(p.log.api.filter((a) => a[0] === 'supAdd').pop(), ['supAdd', { body: { name: 'Acme Dairy', supply_kind: 'resale' } }]);
    await settle();
    same(p.log.toast, ['Supplier added']);
    assert.strictEqual(d.ctrl.closes, 1);
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'supList').length, 2, 'the list is read again');
    p.log.answer = { ok: true, value: { supplier: { one_sided: { why: 'no account' } }, message: 'Added Acme' } };
    d.ctrl.q.value = 'acme@x.test';
    d.ctrl.checked = { value: 'own_use' };
    d.ctrl.go.onclick();
    call = p.log.run[1];
    await call.fn();
    same(p.log.api.filter((a) => a[0] === 'supAdd').pop(), ['supAdd', { body: { supplier_bridge_id: 'acme@x.test', supply_kind: 'own_use' } }]);
    await settle();
    same(p.log.toast, ['Supplier added', 'Added Acme']);
    assert.strictEqual(d.ctrl.closes, 2);
    same(p.log.logs, [['error', 'suppliers: added one-sided: no account']]);
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'supList').length, 3);
    p.log.answer = { ok: true };
    d.ctrl.checked = null;
    d.ctrl.q.value = 'Plain';
    d.ctrl.go.onclick();
    await settle();
    assert.strictEqual(p.log.toast[2], 'Supplier added');
    p.log.answer = { ok: false };
    d.ctrl.go.onclick();
    await settle();
    assert.strictEqual(p.log.toast.length, 3, 'a refused add says nothing more here');
    open();
    has(d.node.innerHTML, 'value="resale" checked');
    d.ctrl.q.onkeydown({ key: 'a' });
    const runs = p.log.run.length;
    d.ctrl.q.onkeydown({ key: 'Enter' });
    assert.strictEqual(p.log.run.length, runs + 1, 'Enter adds');
  });

  await say('add, a failed link: a 404 for a User ID offers "Add as a local supplier", which adds the name; any other failure shows the words as they are', async () => {
    const d = dialog();
    const p = await mounted([S1]);
    p.log.fakeNode = () => d.node;
    const el = { innerHTML: '', firstChild: {} };
    p.cfg.head().slot(el);
    el.firstChild.onclick();
    d.ctrl.q.value = 'ghost@x.test';
    d.ctrl.go.onclick();
    const fail = p.log.run[0].opts.onFail;
    fail('Not found', { status: 500 });
    assert.strictEqual(d.out.textContent, 'Not found');
    fail('Not found', { status: 404 });
    has(d.out.innerHTML, 'No business with that User ID or email. <button data-cbsid="BUS002-B04" type="button" class="act quiet" data-testid="sup-add-local">Add as a local supplier</button>');
    d.out.button.onclick();
    const local = p.log.run[1];
    await local.fn();
    same(p.log.api.filter((a) => a[0] === 'supAdd').pop(), ['supAdd', { body: { name: 'ghost@x.test', supply_kind: 'resale' } }]);
    local.opts.onFail('Nope', { status: 404 });
    assert.strictEqual(d.out.textContent, 'Nope', 'a local add has no second way out');
  });


  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
