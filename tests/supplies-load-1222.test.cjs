/* supplies-load-1222.test.cjs — T1: the Supplies screen (cap-supplies.js), LOADED and CALLED (22 Dec 2026, cov-07-1222)
 * OWNS      public/app/cap-supplies.js: the screen shell, the read and paint, the empty and row markup, add a supply, record a purchase (lines, checks), record a delivery, used some;
 *           loaded under its REAL absolute file name (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand. Its sibling: suppliers-load-1222.test.cjs.
 * CALLED BY the web CI run (node tests/supplies-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake page (nodes by id, a fake dialog), a recorded api, a captured CBList config, CBAction.run answered by the test. Not done here (inline in a .html): nothing.
 * CARD      10-supplies-and-expenses/supplies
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
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log, nodes };
}

(async () => {
  const supplies = async (reply, extra) => {
    const p = page('cap-supplies.js', Object.assign({ scr: (t, id, k) => 'SCR(' + [t, id, k].join('|') + ')', scrErr: (e, k, retry) => 'ERR(' + [e.message, k, retry].join('|') + ')' }, extra || {}));
    p.log.reply = reply;
    p.nodes.sup_body = { innerHTML: '' };
    return p;
  };

  await say('suppliesScreen and supLoad: the shell, a paint of what is known, one read at a time, the rows and the not-ready note, a failed read kept as the error', async () => {
    const p = await supplies({ supplies: [{ name: 'Tape' }], not_ready: null });
    assert.strictEqual(p.box.suppliesScreen(), 'SCR(🧴 Supplies|sup_body|supplies)');
    assert.strictEqual(p.log.timers.length, 0);
    const pending = p.box.supLoad();
    await p.box.supLoad();
    await pending;
    same(p.log.api, [['supplyList', undefined]]);
    assert.strictEqual(p.box.SUP.rows.length, 1);
    has(p.nodes.sup_body.innerHTML, 'data-testid="supply-count"');
    p.box.suppliesScreen();
    assert.strictEqual(p.log.timers[0], p.box.supPaint);
    p.log.reply = { not_ready: 'Ask your owner' };
    await p.box.supLoad();
    same(p.box.SUP.rows, []);
    has(p.nodes.sup_body.innerHTML, 'Supplies are not switched on yet</div><div style="font-size:var(--fs-1);margin-top:6px;max-width:42ch;margin-inline:auto;line-height:1.6">Ask your owner');
    p.log.reply = null;
    p.log.fail = new Error('down');
    await p.box.supLoad();
    assert.strictEqual(p.nodes.sup_body.innerHTML, 'ERR(down|supplies|supLoad())');
    delete p.nodes.sup_body;
    p.box.supPaint();
  });

  await say('supPaint and supEmpty: the two buttons and the note; nothing yet; the count line with how many are counted; each row', async () => {
    const p = await supplies();
    p.box.SUP.rows = [];
    p.box.SUP.err = null;
    p.box.supPaint();
    const html = p.nodes.sup_body.innerHTML;
    has(html, 'data-testid="supply-add" onclick="supAddModal()">+ Add a supply</button>');
    has(html, 'data-testid="supply-buy" onclick="supBuyModal()">🧾 Record a purchase</button>');
    has(html, 'What you buy to SELL lives in the Catalogue.');
    has(html, '<div style="font-weight:700;color:var(--ink);margin-top:6px">Nothing here yet</div>');
    p.box.SUP.rows = [{ name: 'Tape', keep_stock: true, supply_item_id: 'i1' }, { name: 'Pens', keep_stock: false }];
    p.box.supPaint();
    has(p.nodes.sup_body.innerHTML, 'data-testid="supply-count">2 supplies · 1 counted</div>');
    assert.strictEqual(p.nodes.sup_body.innerHTML.split('data-testid="supply-row"').length, 3);
    p.box.SUP.rows = [{ name: 'Tape' }];
    p.box.supPaint();
    has(p.nodes.sup_body.innerHTML, '1 supply · 0 counted');
    assert.strictEqual(p.box.supEmpty('X', 'T<', 'n'), '<div style="text-align:center;padding:38px 16px;color:var(--grey)"><div style="font-size:var(--fs-6)">X</div><div style="font-weight:700;color:var(--ink);margin-top:6px">T&lt;</div><div style="font-size:var(--fs-1);margin-top:6px;max-width:42ch;margin-inline:auto;line-height:1.6">n</div></div>');
  });

  await say('supRow: the name and unit, the last cost in the shop\'s currency and who from, counted or expensed, and Used some only for counted ones', async () => {
    const p = await supplies();
    const full = p.box.supRow({ name: 'Tape <big>', unit: 'roll', last_cost: 250, last_from: 'Shop & Co', keep_stock: true, supply_item_id: 'i1' });
    has(full, 'Tape &lt;big&gt; <span style="color:var(--grey);font-weight:400">· roll</span>');
    has(full, 'INR 250 · Shop &amp; Co');
    has(full, 'color:var(--ok-2)">counted</span>');
    has(full, 'data-testid="supply-use" onclick="supUseModal(\'i1\',\'Tape <big>\')">Used some</button>');
    const bare = p.box.supRow({ name: 'Pens' });
    has(bare, '<span style="color:var(--grey)">not bought yet</span>');
    has(bare, 'expensed</span>');
    assert.ok(!bare.includes('supply-use'));
    has(bare, 'data-testid="supply-row"');
    const raw = (await supplies(undefined, { fmtMoney: () => { throw new Error('x'); } })).box.supRow({ name: 'A', last_cost: 5 });
    has(raw, '>5</div>');
    const money = (await supplies(undefined, { fmtMoney: () => { throw new Error('x'); }, money: (n) => '$' + n })).box.supRow({ name: 'A', last_cost: 5 });
    has(money, '>$5</div>');
  });

  await say('supAddModal and supAdd: the dialog has the name, unit and count box; a name is needed; the add sends it trimmed and reloads, or says why not', async () => {
    const p = await supplies({ supplies: [] });
    p.box.supAddModal();
    assert.strictEqual(p.log.modal[0][1], false);
    has(p.log.modal[0][0], 'id="sup_name" data-testid="supply-name" placeholder="What is it?"');
    has(p.log.modal[0][0], 'id="sup_keep" data-testid="supply-keep"');
    has(p.log.modal[0][0], 'data-testid="supply-save" onclick="supAdd()">Add</button>');
    await p.box.supAdd();
    same(p.log.toast, ['It needs a name']);
    p.nodes.sup_name = { value: '  Tape  ' };
    p.nodes.sup_unit = { value: ' roll ' };
    p.nodes.sup_keep = { checked: true };
    await p.box.supAdd();
    same(p.log.api[0], ['supplyAdd', { body: { name: 'Tape', unit: 'roll', keep_stock: true } }]);
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.toast[1], 'Added');
    p.nodes.sup_unit = { value: ' ' };
    p.nodes.sup_keep = {};
    await p.box.supAdd();
    same(p.log.api[2][1].body, { name: 'Tape', unit: null, keep_stock: false });
    p.log.fail = new Error('No room');
    await p.box.supAdd();
    assert.strictEqual(p.log.toast[p.log.toast.length - 1], 'No room');
    p.log.fail = {};
    await p.box.supAdd();
    assert.strictEqual(p.log.toast[p.log.toast.length - 1], 'Could not add it');
  });

  const lineNode = (l, f, value) => ({ getAttribute: (k) => (k === 'data-l' ? l : f), value });
  await say('supBuyModal, supAddLine and supReadLines: the form with the known names and who from; a line per press; the typed lines read back, whole or only the usable ones', async () => {
    const p = await supplies();
    p.box.SUP.rows = [{ name: 'Tape' }, { name: 'A"B' }];
    p.nodes.sup_lines = { children: [], appendChild(n) { this.children.push(n); }, querySelectorAll: () => [] };
    p.box.supBuyModal('Corner <shop>');
    has(p.log.modal[0][0], 'data-testid="supply-from" placeholder="Who from" style="flex:1" value="Corner &lt;shop&gt;"');
    has(p.log.modal[0][0], '<datalist id="sup_known"><option value="Tape"><option value="A&quot;B"></datalist>');
    assert.strictEqual(p.nodes.sup_lines.children.length, 1);
    has(p.nodes.sup_lines.children[0].innerHTML, 'data-l="0" data-f="name" data-testid="supply-l-name" placeholder="What"');
    p.box.supAddLine();
    has(p.nodes.sup_lines.children[1].innerHTML, 'data-l="1" data-f="qty"');
    assert.strictEqual(p.nodes.sup_lines.children[0].style.cssText, 'display:flex;gap:6px;margin-bottom:6px');
    assert.strictEqual(p.box.SUP_LINE, 2);
    delete p.nodes.sup_lines;
    p.box.supAddLine();
    assert.strictEqual(p.box.SUP_LINE, 2, 'no lines box, no new line');
    same(p.box.supReadLines(), []);
    const items = [lineNode('0', 'name', 'Pens'), lineNode('0', 'qty', '3'), lineNode('0', 'unit', 'box'), lineNode('0', 'cost', '12'), lineNode('1', 'name', ''), lineNode('1', 'qty', ''), lineNode('1', 'cost', ''), lineNode('2', 'name', 'Glue'), lineNode('2', 'qty', '0')];
    p.nodes.sup_lines = { querySelectorAll: () => items };
    same(p.box.supReadLines(), [{ name: 'Pens', qty: '3', unit: 'box', cost: '12' }]);
    same(p.box.supReadLines(true), [{ name: 'Pens', qty: '3', unit: 'box', cost: '12' }, { name: 'Glue', qty: '0' }]);
  });

  await say('supBuy: a reference and a counted line are needed, a half-typed or negative-cost line stops it; a good one is sent once with null for what was left empty', async () => {
    const p = await supplies({ says: 'Recorded 1 line' });
    const lines = (list) => { p.nodes.sup_lines = { querySelectorAll: () => list }; };
    p.nodes.sup_from = { value: ' Corner ' }; p.nodes.sup_ref = { value: '' };
    lines([lineNode('0', 'name', 'Pens'), lineNode('0', 'qty', '3')]);
    await p.box.supBuy();
    assert.strictEqual(p.log.toast[0], 'Give it a reference — the bill number, or the date and the shop');
    p.nodes.sup_ref = { value: 'B1' };
    lines([]);
    await p.box.supBuy();
    assert.strictEqual(p.log.toast[1], 'Add at least one line with a quantity');
    lines([lineNode('0', 'name', 'Pens'), lineNode('0', 'qty', '3'), lineNode('1', 'name', 'Glue'), lineNode('1', 'qty', '0')]);
    await p.box.supBuy();
    assert.strictEqual(p.log.toast[2], 'A line has no name, no quantity or a bad cost — fix it or clear it first');
    lines([lineNode('0', 'name', 'Pens'), lineNode('0', 'qty', '3'), lineNode('0', 'cost', '-1')]);
    await p.box.supBuy();
    assert.strictEqual(p.log.toast[3], 'A line has no name, no quantity or a bad cost — fix it or clear it first');
    assert.strictEqual(p.log.api.length, 0);
    lines([lineNode('0', 'name', ' Pens '), lineNode('0', 'qty', '3'), lineNode('0', 'unit', ' box '), lineNode('0', 'cost', '12'), lineNode('1', 'name', 'Tape'), lineNode('1', 'qty', '2'), lineNode('1', 'unit', ''), lineNode('1', 'cost', '')]);
    await p.box.supBuy();
    same(p.log.api[0], ['supplyBuy', { body: { from: 'Corner', ref: 'B1', lines: [{ name: 'Pens', qty: 3, unit: 'box', cost: 12 }, { name: 'Tape', qty: 2, unit: null, cost: null }] } }]);
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.toast[4], 'Recorded 1 line');
    p.nodes.sup_from = { value: '' };
    p.log.reply = {};
    await p.box.supBuy();
    assert.strictEqual(p.log.api.filter((a) => a[0] === 'supplyBuy')[1][1].body.from, null);
    assert.strictEqual(p.log.toast[5], 'Recorded');
    p.log.fail = new Error('Bill seen');
    await p.box.supBuy();
    assert.strictEqual(p.log.toast[6], 'Bill seen');
    p.log.fail = {};
    await p.box.supBuy();
    assert.strictEqual(p.log.toast[7], 'Could not record it');
  });

  await say('supRecordDelivery: needs the compose screen; otherwise it opens a receipt to yourself, named for the supplier or "local supplier"', async () => {
    const p = await supplies();
    p.box.supRecordDelivery('Shop', 's1');
    same(p.log.toast, ['Compose is not loaded yet — try once more']);
    const sent = [];
    p.box.compose = (o) => sent.push(o);
    p.box.supRecordDelivery('Shop', 's1');
    same(sent[0], { subject: 'Delivery — Shop', recipients: [{ name: 'Self', role: 'to', self: true }], purpose: 'receipt', business_json: { doc: 'receipt', source: { entity_id: 's1', name: 'Shop', off_rail: true } }, origin: 'Recording what you bought from Shop' });
    p.box.supRecordDelivery('', null);
    assert.strictEqual(sent[1].subject, 'Delivery — local supplier');
    same(sent[1].business_json.source, { entity_id: null, name: null, off_rail: true });
  });

  await say('supUseModal and supUse: the dialog names the supply and carries its id; a count above zero is sent and reloads, else it asks how many', async () => {
    const p = await supplies({ supplies: [] });
    p.box.supUseModal('i1', 'Tape <x>');
    has(p.log.modal[0][0], 'font-size:var(--fs-4)">Tape &lt;x&gt;</div>');
    has(p.log.modal[0][0], 'data-testid="supply-use-save" onclick="supUse(\'i1\')">Record</button>');
    await p.box.supUse('i1');
    same(p.log.toast, ['How many?']);
    p.nodes.sup_use_qty = { value: '0' };
    await p.box.supUse('i1');
    p.nodes.sup_use_qty = { value: '4' };
    await p.box.supUse('i1');
    same(p.log.api[0], ['supplyUse', { params: { id: 'i1' }, body: { qty: 4 } }]);
    assert.strictEqual(p.log.closed, 1);
    assert.strictEqual(p.log.toast[2], 'Recorded');
    p.log.fail = new Error('Too many');
    await p.box.supUse('i1');
    assert.strictEqual(p.log.toast[3], 'Too many');
    p.log.fail = {};
    await p.box.supUse('i1');
    assert.strictEqual(p.log.toast[4], 'Could not record it');
  });


  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
