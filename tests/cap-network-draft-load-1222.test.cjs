/* cap-network-draft-load-1222.test.cjs — T1: the network design draft and the member browse, LOADED and CALLED (22 Dec 2026, cov-cap-1222)
 * OWNS      public/app/cap-network.js (the draft tree: slug, add, rename, capabilities, the narrowing plan and its map, delete, legacy upgrade) and public/app/cap-network-member.js (who-has-it grouping, the request steps).
 * CALLED BY the web CI run (node tests/cap-network-draft-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed. Each module runs in a vm under its REAL absolute file name (the run recorder credits nothing else).
 *           Not done here: the builder screens (networkScreen and its panels) stay unrun; no .html inline logic is needed.
 * CARD      04-network/network-app-member-view
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const escJs = (s) => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const txf = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '{' + k + '}'));
/** a vm context has its own Object/Array: compare by value */
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 500));
const lacks = (html, part) => assert.ok(!String(html).includes(part), 'should not hold «' + part + '» in ' + String(html).slice(0, 500));
const settle = async () => { for (let i = 0; i < 8; i++) await new Promise((resolve) => setImmediate(resolve)); };
/** run public/app/<file> inside an existing box under its real absolute name */
function into(box, file) {
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return box;
}
function make(extra) {
  const box = Object.assign({ console, esc, escJs, tx: (s) => s, txf, URLSearchParams, setTimeout, clearTimeout }, extra || {});
  box.window = box; box.globalThis = box;
  return vm.createContext(box);
}
const memoryStorage = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };

(async () => {
  /* ───────── cap-network-member.js ───────── */
  function memberWorld(ui) {
    const w = { painted: [], timers: [], apis: [], logged: [] };
    const avail = { innerHTML: '' };
    w.avail = avail;
    w.UI = Object.assign({ _brSel: { name: 'Beta', entity_id: 'e9' }, _brStores: { stores: [{ entity_id: 'e9', is_me: false }] } }, ui || {});
    w.box = make({ UI: w.UI, document: { getElementById: (id) => (id === 'netAvailBody' ? avail : null) }, CBLocale: { number: (n) => String(n) }, setTimeout: (fn) => { w.timers.push(fn); return w.timers.length; }, clearTimeout() {}, api: async (key, opts) => { w.apis.push([key, opts.query.q]); return { rows: [], summary: 'done' }; }, CBCatUI: {}, CBSteps: { create: (cfg) => cfg } });
    into(w.box, 'cap-network-member.js');
    return w;
  }
  const ROW_A = { store: 'North', name: 'Pump', code: 'P-1', qty: 5, km: 3, city: 'Pune', eta: { declared: true, days: 1, basis: 'own van' }, source: 'count', freshness: { label: 'today', stale: false }, price: 120, price_currency: 'INR', entity_id: 'e1', bridge_id: 'B1' };
  const ROW_B = { store: 'South', name: 'Pump', code: 'p-1', qty: null, km: null, eta: {}, freshness: {}, price: null, entity_id: 'e2' };
  const ROW_C = { store: 'East', name: 'Lamp', code: '', qty: 0, km: 9, eta: {}, freshness: { stale: true, label: '20 days ago' }, price: 40, price_currency: 'INR', entity_id: 'e3' };

  await say('_netAvailBody: the four states before an answer; an answer grouped by product (code first), the most answerable product first, each group heading its totals', () => {
    const w = memberWorld({ _avQ: 'p' });
    has(w.box._netAvailBody(), 'Type a product name or code.');
    w.UI._avQ = 'pump'; w.UI._avBusy = true;
    has(w.box._netAvailBody(), 'Asking every store…');
    w.UI._avBusy = false;
    assert.strictEqual(w.box._netAvailBody(), '');
    w.UI._avRes = { error: 'down <1>' };
    has(w.box._netAvailBody(), 'down &lt;1&gt;');
    w.UI._avRes = { not_in_network: true };
    has(w.box._netAvailBody(), 'This business is not part of a network');
    w.UI._avRes = { rows: [] };
    has(w.box._netAvailBody(), 'No store in your network carries anything matching “pump”.');
    w.UI._avRes = { summary: 'Asked 3 stores', rows: [ROW_C, ROW_B, ROW_A] };
    const html = w.box._netAvailBody();
    has(html, '>Asked 3 stores</div>');
    assert.ok(html.indexOf('>Pump</b>') < html.indexOf('>Lamp</b>'), 'the product somebody has in stock comes first');
    has(html, '5 across 1 store<span style="font-weight:400;color:var(--warn-2)"> · 1 unknown</span>');
    has(html, 'nobody has reported any');
    has(html, "netAvailToggle('c:p-1')");
    has(html, "netAvailToggle('n:lamp')");
    lacks(html, 'Request from North');
  });

  await say('_netAvailBody: an open product lists its stores, quantity, when, price in the store\'s own currency, where the figure came from, and the request button', () => {
    const w = memberWorld({ _avQ: 'pump', _avOpen: 'c:p-1', _avRes: { summary: 's', rows: [ROW_A, ROW_B, Object.assign({}, ROW_C, { code: 'p-1' })] } });
    let html = w.box._netAvailBody();
    has(html, '<b style="margin-inline-start:auto;font-size:var(--fs-3);color:var(--ok-2)">5 in stock</b>');
    has(html, 'tomorrow <span style="font-weight:400;color:var(--grey)">· own van</span>');
    has(html, '3 km');
    has(html, 'INR 120</span>');
    has(html, 'count · today');
    has(html, "netAskFor('e1','North','Pump','B1',120)");
    has(html, '>Request from North</button>');
    has(html, 'not reported');
    has(html, 'distance unknown');
    has(html, 'no price set');
    has(html, 'how soon: not declared · </div>');
    has(html, 'Unknown is not zero');
    has(html, "netAskFor('e2','South','Pump','',null)");
    has(html, '>Ask if they have it</button>');
    has(html, 'This figure is 20 days ago. Acting on it is a guess.');
    has(html, '0 in stock');
    w.UI._avRes = { summary: 's', rows: [Object.assign({}, ROW_A, { is_me: true, eta: { declared: true, days: 0, basis: 'b' } })] };
    html = w.box._netAvailBody();
    has(html, 'This is your own stock.');
    has(html, '>YOU</span>');
    has(html, 'today <span');
    lacks(html, 'Request from');
    w.UI._avRes = { summary: 's', rows: [Object.assign({}, ROW_A, { eta: { declared: true, days: 4, basis: 'b' } })], truncated: { of: 40, asked: 25 } };
    has(w.box._netAvailBody(), 'in 4 days');
    has(w.box._netAvailBody(), 'Asked the first 25 of 40 stores.');
    w.UI._avRes.truncated = { shown: 200 };
    has(w.box._netAvailBody(), 'Showing the first 200 matches across the network — narrow the search to see the rest.');
  });

  await say('netAvailToggle opens one product and closes it on a second press; netAvailSearch waits for two letters, then asks after a pause and paints the answer', async () => {
    const w = memberWorld({ _avQ: 'pump', _avRes: { summary: 's', rows: [ROW_A, ROW_C] } });
    w.box.netAvailToggle('c:p-1');
    assert.strictEqual(w.UI._avOpen, 'c:p-1');
    has(w.avail.innerHTML, '5 in stock');
    w.box.netAvailToggle('c:p-1');
    assert.strictEqual(w.UI._avOpen, null);
    w.box.netAvailSearch('p');
    assert.strictEqual(w.UI._avRes, null);
    assert.strictEqual(w.UI._avBusy, false);
    w.box.netAvailSearch(' lamp ');
    assert.strictEqual(w.UI._avBusy, true);
    has(w.avail.innerHTML, 'Asking every store…');
    assert.strictEqual(w.apis.length, 0, 'a keystroke is not a question: nothing is asked before the pause ends');
    w.timers[w.timers.length - 1]();
    await settle();
    same(w.apis, [['netAvail', 'lamp']]);
    assert.strictEqual(w.UI._avBusy, false);
    assert.strictEqual(w.UI._avRes.summary, 'done');
  });

  await say('the store request: the guard names the first thing missing, the labels follow the step, the subject defaults to the store, and ordering from your own store is refused', () => {
    const w = memberWorld();
    const steps = w.box._netStepsFor();
    assert.strictEqual(steps.steps.map((s) => s.k).join(), 'items,details,review');
    assert.strictEqual(steps.guard('items'), 'Add at least one item.');
    w.UI._netCart = { lines: () => 2 };
    assert.strictEqual(steps.guard('items'), null);
    assert.strictEqual(steps.guard('details'), 'A subject is required.');
    w.UI._netOrder = { subject: 'Need pumps', by: '', addr: '', note: '' };
    assert.strictEqual(steps.guard('details'), null);
    assert.strictEqual(steps.nextLabel('items'), 'Check out →');
    assert.strictEqual(steps.nextLabel('details'), null);
    assert.strictEqual(steps.sendLabel(), 'Send request to Beta');
    w.UI._brStores.stores[0].is_me = true;
    assert.strictEqual(w.box.netIsMe(), true);
    assert.strictEqual(steps.guard('review'), 'This is your own store — pick another.');
    w.UI._brSel = null;
    assert.strictEqual(w.box.netIsMe(), false);
    assert.strictEqual(w.box._netDefaultSubject(), 'Request — store');
    assert.strictEqual(steps.sendLabel(), 'Send request to them');
  });

  await say('the request details step opens with the subject "Request — <store>", escaped; the cart options ask for stock; releasing the cart destroys the cart and the flow', () => {
    const w = memberWorld();
    w.UI._brSel = { name: 'Beta "East"', entity_id: 'e9' };
    const html = w.box._netStepDetails();
    has(html, 'value="Request — Beta &quot;East&quot;"');
    has(html, 'data-testid="net-subject"');
    has(html, 'data-testid="net-by"');
    has(html, 'data-testid="net-addr"');
    has(html, 'data-testid="net-note"');
    assert.strictEqual(w.UI._netOrder.subject, 'Request — Beta "East"');
    const opts = w.box._netCartOpts();
    assert.strictEqual(opts.listEl, 'cbpick_net');
    assert.strictEqual(opts.hideAvail, false);
    assert.strictEqual(opts.staleDays, 14);
    const log = [];
    w.UI._netFlow = { next: () => log.push('next'), paintFoot: () => log.push('foot'), destroy: () => log.push('flow-destroyed') };
    w.UI._netCart = { destroy: () => log.push('cart-destroyed') };
    opts.onCheckout(); opts.onChange();
    w.box._netCartRelease();
    same(log, ['next', 'foot', 'cart-destroyed', 'flow-destroyed']);
    assert.strictEqual(w.UI._netCart, null);
    assert.strictEqual(w.UI._netOrder, null);
    assert.strictEqual(w.box._netStepItems(), '');
  });

  /* ───────── cap-network.js ───────── */
  function netWorld() {
    const w = { renders: 0, prompts: [], answers: [], confirms: [], toasts: [], modals: [], store: memoryStorage(), closed: 0 };
    w.UI = { net: null, vp: 'desk' };
    w.SESSION = { token: null, entityId: 'ent1', entity: 'Acme Timers' };
    w.box = make({
      UI: w.UI, SESSION: w.SESSION, localStorage: w.store, CBCatalogue: require(path.join(APP, 'catalogue-model.js')),
      renderApp: () => { w.renders++; }, document: { getElementById: () => null, addEventListener() {}, visibilityState: 'visible' }, addEventListener() {},
      promptAsk: (title, opts, cb) => { w.prompts.push([title, opts]); cb(w.answers.shift()); },
      confirmAsk: (title, msg, label, cb) => { w.confirms.push([title, msg, label]); cb(); },
      toast: (t) => w.toasts.push(t), modal: (html) => w.modals.push(html), closeModal: () => { w.closed++; }
    });
    into(w.box, 'cap-network.js');
    w.tree = () => {
      w.UI.net = { id: 'net-1', purpose: 'p', built: true, sel: 'R', nodes: [
        { key: 'R', name: 'Acme Timers', parent_key: null, owned: true, root: true, holds: [] },
        { key: 'D', name: 'Dept', parent_key: 'R', owned: true, holds: ['catalogue'], exposure: 'public' },
        { key: 'S', name: 'Store', parent_key: 'D', owned: true, holds: ['catalogue'], exposure: 'public' },
        { key: 'P', name: 'Partner Co', parent_key: 'R', owned: false, holds: [] }
      ] };
      return w.UI.net;
    };
    return w;
  }

  await say('small helpers: a capability\'s meta, the systems a leg can come via, the handle slug, the draft keys and the dirty flag', () => {
    const w = netWorld(), b = w.box;
    assert.strictEqual(b._capMeta('catalogue').label, 'Catalogue');
    assert.strictEqual(b._capMeta('nope'), null);
    same(b._viaFor('compute'), ['AI', 'ERP']);
    same(b._viaFor('system'), ['ERP', 'IoT']);
    assert.strictEqual(b._netSlug("Men's Wear  & Co."), 'mens-wear-co');
    assert.strictEqual(b._netSlug(null), '');
    assert.strictEqual(b._netSlug('--x--'), 'x');
    assert.strictEqual(b._netSlug('a'.repeat(50)), 'a'.repeat(40));
    assert.strictEqual(b._netDraftKey(), 'cb_netdraft_ent1');
    assert.strictEqual(b._netDirtyKey(), 'cb_netdirty_ent1');
    w.SESSION.entityId = null; w.SESSION.entity = null;
    assert.strictEqual(b._netDraftKey(), 'cb_netdraft_anon');
    w.SESSION.entityId = 'ent1';
    assert.strictEqual(b._netLoggedIn(), false);
    w.SESSION.token = 't';
    assert.strictEqual(b._netLoggedIn(), true);
    w.SESSION.token = null;
    assert.strictEqual(b._netIsDirty(), false);
    b._netSetDirty(true);
    assert.strictEqual(w.store.getItem('cb_netdirty_ent1'), '1');
    assert.strictEqual(b._netIsDirty(), true);
    b._netSetDirty(false);
    assert.strictEqual(b._netIsDirty(), false);
    same(b._netStripView({ sel: 'k', tab: 't', openCap: 1, catTab: 2, collapsed: {}, nodes: [1] }), { nodes: [1] });
  });

  await say('_netInit upgrades an old draft: a note becomes the purpose, held capabilities get their defaults, the storefront is private until chosen; _ensureOrder moves the old method out of the catalogue', () => {
    const w = netWorld();
    w.UI.net = { nodes: [{ key: 'a', name: 'A', note: 'was a note', holds: ['catalogue', 'storefront', 'transact', 'dispute', 'tradeready', 'coassist'], coassist: { human: 3, iot: 2, erp: 2, ai: 1 } }] };
    w.box._netInit();
    const n = w.UI.net.nodes[0];
    assert.strictEqual(n.owned, true);
    assert.strictEqual(n.purpose, 'was a note');
    assert.strictEqual('note' in n, false);
    same(n.catalogue, { template: 'custom', fields: [] });
    same(n.order, { method: 'cart', maxItems: null, collectBack: [], inlets: [], attachments: [], states: [], notes: '' });
    assert.strictEqual(n.exposure, undefined);
    same(n.transact, { flow: 'both', copyOperator: true });
    same(n.tradeready, { mode: 'inherit', certs: [] });
    same(n.dispute, { informed: true });
    same(n.coassist, { human: { count: 3, roles: [] }, iot: { connections: [{ type: 'Direct sensor', count: 1, devices: 2 }] }, erp: { connectors: [{ system: 'SAP', label: '' }, { system: 'SAP', label: '' }] }, ai: { count: 1, role: '', autonomy: 'authorize' } });
    const legacy = { catalogue: { method: 'qty', maxItems: 5 }, order: null };
    const order = w.box._ensureOrder(legacy);
    assert.strictEqual(order.method, 'qty');
    assert.strictEqual(order.maxItems, 5);
    assert.strictEqual('method' in legacy.catalogue, false);
    const chan = { order: { method: 'cart', chitChannel: 'email' } };
    same(w.box._ensureOrder(chan).inlets, [{ channel: 'email', handle: '' }]);
    assert.strictEqual('chitChannel' in chan.order, false);
  });

  await say('netNewNetwork, netAddChild, netAddPartner, netRename: each asks first, then draws and keeps the draft on the device', () => {
    const w = netWorld();
    w.answers.push('Acme network');
    w.box.netNewNetwork();
    assert.strictEqual(w.prompts[0][0], 'Name this network');
    assert.strictEqual(w.prompts[0][1].value, 'Acme Timers network');
    const net = w.UI.net;
    assert.strictEqual(net.purpose, 'Acme network');
    assert.strictEqual(net.nodes.length, 1);
    assert.strictEqual(net.nodes[0].name, 'Acme Timers');
    assert.strictEqual(net.nodes[0].root, true);
    assert.strictEqual(net.nodes[0].purpose, 'This entity — the top of the network.');
    assert.strictEqual(net.sel, net.nodes[0].key);
    assert.strictEqual(JSON.parse(w.store.getItem('cb_netdraft_ent1')).purpose, 'Acme network');
    assert.strictEqual(w.store.getItem('cb_netdirty_ent1'), '1');
    const rootKey = net.nodes[0].key;
    w.answers.push('Depot');
    w.box.netAddChild(rootKey);
    assert.strictEqual(w.prompts[1][0], 'New owned node');
    has(w.prompts[1][1].hint, 'You hold its key');
    const depot = net.nodes[1];
    assert.strictEqual(depot.name + '/' + depot.owned + '/' + depot.parent_key, 'Depot/true/' + rootKey);
    same(depot.holds, ['catalogue']);
    same(depot.catalogue, { template: 'custom', fields: [] });
    assert.strictEqual(net.sel, depot.key);
    assert.strictEqual(net.tab, 'general');
    assert.strictEqual(net.built, false);
    w.answers.push('Alpha Ltd');
    w.box.netAddPartner(rootKey);
    assert.strictEqual(w.prompts[2][0], 'New partner');
    has(w.prompts[2][1].hint, 'You will <b>not</b> hold its key');
    assert.strictEqual(net.nodes[2].owned, false);
    w.box.netAddChild('missing');
    assert.strictEqual(w.prompts.length, 3, 'no such parent, nothing asked');
    w.answers.push('Warehouse');
    w.box.netRename(depot.key);
    assert.strictEqual(w.prompts[3][1].value, 'Depot');
    assert.strictEqual(depot.name, 'Warehouse');
    assert.ok(w.renders >= 4);
  });

  await say('node settings: purpose, partner reference trimmed, a capability yes adds it with its defaults and opens its tab, no takes it off and leaves the tab', () => {
    const w = netWorld();
    w.tree();
    const b = w.box, S = w.UI.net.nodes[2];
    b.netSetPurpose('S', 'sells watches');
    assert.strictEqual(S.purpose, 'sells watches');
    b.netSetPartnerRef('P', '  ref-1 ');
    assert.strictEqual(w.UI.net.nodes[3].partner_ref, 'ref-1');
    b.netCapYes('S', 'storefront');
    b.netCapYes('S', 'dispute');
    b.netCapYes('S', 'transact');
    b.netCapYes('S', 'tradeready');
    b.netCapYes('S', 'coassist');
    b.netCapYes('S', 'dispute');
    assert.strictEqual(S.holds.join(), 'catalogue,storefront,dispute,transact,tradeready,coassist');
    assert.strictEqual(S.order.method, 'cart');
    same(S.dispute, { informed: true });
    same(S.transact, { flow: 'both', copyOperator: true });
    same(S.tradeready, { mode: 'inherit', certs: [] });
    assert.strictEqual(S.coassist.ai.autonomy, 'authorize');
    assert.strictEqual(w.UI.net.tab, 'dispute', 'the last one switched on is the tab in front');
    assert.strictEqual(w.UI.net.built, false);
    b.netCapNo('S', 'storefront');
    assert.strictEqual(S.holds.indexOf('storefront'), -1);
    assert.strictEqual(w.UI.net.tab, 'storefront');
    b.netSetPurpose('missing', 'x');
  });

  await say('the order states and limits: add, name, move within range only, a number or nothing for the maximum', () => {
    const w = netWorld();
    w.tree();
    const b = w.box, S = w.UI.net.nodes[2];
    b.netAddState('S'); b.netAddState('S');
    b.netSetState('S', 0, 'open'); b.netSetState('S', 1, 'fulfilled'); b.netSetState('S', 5, 'ignored');
    b.netMoveState('S', 0, 1);
    assert.strictEqual(S.order.states.map((s) => s.name).join(), 'fulfilled,open');
    b.netMoveState('S', 0, -1);
    b.netMoveState('S', 1, 1);
    assert.strictEqual(S.order.states.map((s) => s.name).join(), 'fulfilled,open');
    b.netDelState('S', 0);
    assert.strictEqual(S.order.states.map((s) => s.name).join(), 'open');
    b.netSetOrderMax('S', '12');
    assert.strictEqual(S.order.maxItems, 12);
    b.netSetOrderMax('S', '');
    assert.strictEqual(S.order.maxItems, null);
    b.netSetOrderMax('S', 'abc');
    assert.strictEqual(S.order.maxItems, null);
    b.netSetOrderMethod('S', 'qty');
    assert.strictEqual(S.order.method, 'qty');
  });

  await say('narrowing a store closes what is inside it: the plan is computed first and applied only on confirm; a leaf changes at once', () => {
    const w = netWorld();
    const net = w.tree();
    const b = w.box;
    same(b._netPlanNarrow('D', 'private').map((c) => c.key + ':' + c.from + '>' + c.to), ['D:public>private', 'S:public>private']);
    same(b._netPlanNarrow(null, 'protected').map((c) => c.key + ':' + c.from + '>' + c.to), ['D:public>protected', 'S:public>protected']);
    same(b._netPlanNarrow('S', 'public'), []);
    assert.strictEqual(b._netRootNode().key, 'R');
    assert.strictEqual(b._netDescendants('R').join(), 'D,S,P');
    b.netSetExposure('D', 'private');
    assert.strictEqual(net.nodes[1].exposure, 'public', 'nothing moves before the person agrees');
    assert.strictEqual(w.modals.length, 1);
    has(w.modals[0], 'Closing &quot;Dept&quot; closes what is inside it');
    has(w.modals[0], '<b>2 stores</b> will change: Dept, Store.');
    has(w.modals[0], 'netRunNarrow()');
    b.netCancelNarrow();
    assert.strictEqual(net.nodes[1].exposure, 'public');
    b.netSetExposure('D', 'private');
    b.netRunNarrow();
    assert.strictEqual(net.nodes[1].exposure + '/' + net.nodes[2].exposure, 'private/private');
    assert.strictEqual(net.built, false);
    b.netSetExposure('S', 'protected');
    assert.strictEqual(net.nodes[2].exposure, 'protected', 'a store with nothing under it changes at once, with no question');
    assert.strictEqual(w.modals.length, 2);
  });

  await say('_netChangeMap: the whole tree, the moving rows striking the old word through and naming the new, the rest in their own word', () => {
    const w = netWorld();
    w.tree();
    const html = w.box._netChangeMap([{ key: 'D', name: 'Dept', from: 'public', to: 'protected' }]);
    has(html, '◆ Acme Timers');
    has(html, '└ Dept');
    has(html, '<s style="color:var(--disp-2)">Public</s>');
    has(html, '<span class=arw>→</span> Network only</b>');
    has(html, '>Public</span></span></div>');
    has(html, 'background:var(--warn-tint);');
    assert.strictEqual(html.split('background:var(--warn-tint);').length - 1, 1);
  });

  await say('netDelete: the top node stays; a branch is removed with what is under it after asking, and says when stores are live; positions sort arranged first, then by name', () => {
    const w = netWorld();
    const net = w.tree();
    const b = w.box;
    b.netDelete('R');
    same(w.toasts, ['The top node is your entity — it stays.']);
    net.sel = 'S';
    b.netDelete('D');
    assert.strictEqual(w.confirms[0][0], 'Remove node');
    has(w.confirms[0][1], 'Remove <b>Dept</b> and its 1 sub-node from the design?');
    has(w.confirms[0][1], 'Nothing was created yet, so nothing is lost.');
    assert.strictEqual(net.nodes.map((n) => n.key).join(), 'R,P');
    assert.strictEqual(net.sel, 'R');
    const live = netWorld();
    const net2 = live.tree();
    net2.nodes[2].built = { user_id: 'acme.store' };
    live.box.netDelete('D');
    assert.strictEqual(live.confirms[0][0], 'Remove from the design?');
    has(live.confirms[0][1], '<b>1 of these is a live store</b>');
    assert.strictEqual(b._netPos({ pos: 2 }), 2);
    assert.strictEqual(b._netPos({ sort_order: '3' }), 3);
    assert.strictEqual(b._netPos({}), Number.MAX_SAFE_INTEGER);
    const list = [{ name: 'beta' }, { name: 'Alpha', pos: 1 }, { name: 'zed', pos: 0 }, { name: 'Alpha2' }];
    assert.strictEqual(list.sort(b._netByName).map((n) => n.name).join(), 'zed,Alpha,Alpha2,beta');
  });

  await say('_netHandleOf: a built store keeps its own id; the top and a partner have none; an owned store is the network name, a dot and its slug', () => {
    const w = netWorld();
    w.tree();
    const b = w.box;
    assert.strictEqual(b._netHandleOf({ built: { user_id: 'x.y' } }), 'x.y');
    assert.strictEqual(b._netHandleOf({ root: true, owned: true, name: 'A' }), '');
    assert.strictEqual(b._netHandleOf({ owned: false, name: 'A' }), '');
    assert.strictEqual(b._netHandleOf({ owned: true, name: "Men's Depot" }), 'acme-timers.mens-depot');
    assert.strictEqual(b._netRootIsSet(), false);
    w.UI.net.root_handle = 'acme';
    assert.strictEqual(b._netHandleOf({ owned: true, name: "Men's Depot" }), 'acme.mens-depot');
    assert.strictEqual(b._netRootIsSet(), true);
    assert.strictEqual(b._netHandleOf({ owned: true, name: '' }), '');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
