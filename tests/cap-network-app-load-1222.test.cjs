/* cap-network-app-load-1222.test.cjs — T1: the network member app and its books door, LOADED and CALLED (22 Dec 2026, cov-cap-1222)
 * OWNS      public/app/network-books.js (Open books cell and click, the seat choice, the client in the address) and public/app/network-app.js (mount: tabs, My network, Offers, Design, the dry-run check, the deep link).
 * CALLED BY the web CI run (node tests/cap-network-app-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed. Each module runs in a vm under its REAL absolute file name (the run recorder credits nothing else).
 *           Nothing inline in a page is needed by these two files.
 * CARD      04-network/network-app-member-view
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
/** the product's own address of the client list (books-acting.js), so a change there is seen here */
const CLIENT_LIST = fs.readFileSync(path.join(APP, 'books-acting.js'), 'utf8').match(/clientList: '([^']+)'/)[1];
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
  const made = vm.createContext(box);
  /* network.html loads helpers.js first: its own emptyState, never an invented one, so this case fails if the page's helper is gone */
  const helpers = fs.readFileSync(path.join(APP, 'helpers.js'), 'utf8');
  vm.runInContext(helpers.match(/^function emptyState\([\s\S]*?^}/m)[0], made);
  return made;
}
const memoryStorage = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };

(async () => {
  /* ───────── network-books.js ───────── */
  function booksWorld(over) {
    const w = { hist: [], assigned: [], closed: [], sheets: [], mounts: [], painted: 0, sheetClosed: 0, store: memoryStorage(), doors: {}, focused: 0 };
    w.page = Object.assign({ held: {}, ended: {}, seats: {}, stores: [], mine: null, opened: null, view: '', period: null, o: { base: '', token: 't' }, el: { innerHTML: '', firstChild: {}, querySelector: () => ({ focus() { w.focused++; } }) } }, over || {});
    w.buttons = [];
    const box = make({
      localStorage: w.store,
      cbStoreRead: (key) => w.store.getItem(key),
      location: { pathname: '/network.html', search: '', assign: (href) => w.assigned.push(href) },
      history: { pushState: (s, t, url) => w.hist.push(['push', s.cbClient, url]), replaceState: (s, t, url) => w.hist.push(['replace', s.cbClient, url]) },
      CBBooksGrantApi: { endedWords: (x) => 'ended:' + (x == null ? '' : x), doorsFor: (state, id) => w.doors[id] || {}, closedFrame: (el, name, code) => w.closed.push([name, code]) },
      CBBooksActing: { roleOf: () => 'auditor', clientStores: (stores, held, id) => stores.filter((s) => String(s.entity_id) !== id), clientList: CLIENT_LIST },
      CBPeriodPick: { toAddress: (p) => '&fy=' + p.fy, fromAddress: (search) => (String(search).includes('fy=2026') ? { fy: 2026 } : null) },
      CBBooksGrantView: { mount: (host, opts) => { w.mounts.push(opts); return { setView: (v, p) => w.hist.push(['setView', v, p && p.fy]) }; } }
    });
    into(box, 'network-books.js');
    w.api = box.CBNetworkBooks.create({ N: w.page, T: (s) => s, $: () => ({ querySelectorAll: () => w.buttons }), call() {}, sheet: (html) => w.sheets.push(html), closeSheet: () => { w.sheetClosed++; }, mountList() {}, paint: () => { w.painted++; } });
    w.box = box;
    return w;
  }

  await say('booksCell: a store with a live grant gets the Open books button, any other says why in the grant api\'s words', () => {
    const w = booksWorld({ held: { 7: {} }, ended: { 8: 'gone' } });
    assert.strictEqual(w.api.booksCell({ entity_id: 7 }), '<button data-cbsid="NET001-B04" type="button" class="act quiet" id="nw_books_7" data-open-books="7" data-testid="nw-books-7">Open books</button>');
    assert.strictEqual(w.api.booksCell({ entity_id: 8 }), '<span class="sub" data-testid="nw-ended-8">ended:gone</span>');
  });

  await say('openBooksClick: a press on an Open books button opens that client under the granted seat, remembers it for the address, and repaints; any other press does nothing', () => {
    const w = booksWorld({ held: { 7: { grantor_name: 'Beta Ltd' } }, seats: { 7: { auditor: { posting: true } } }, stores: [{ entity_id: 7, name: 'Beta' }] });
    w.doors['7'] = { open: 'auditor' };
    w.api.openBooksClick({ target: { closest: () => null } });
    assert.strictEqual(w.painted, 0);
    w.api.openBooksClick({ target: { closest: () => ({ getAttribute: () => '7' }) } });
    same(w.page.opened, { id: '7', name: 'Beta Ltd', role: 'auditor', posting: true });
    same(w.page.seatToKeep, { id: '7', preset: 'auditor' });
    same(w.hist, [['push', '7', '/network.html?open=7']]);
    assert.strictEqual(w.page.pushed, 1);
    assert.strictEqual(w.painted, 1);
  });

  await say('openSeat: no door of this login says why by the server\'s code (not for you, ended, none); a stored seat the server no longer allows is forgotten', () => {
    const w = booksWorld({ seats: { 7: {} }, ended: { 8: 'x' } });
    w.doors['7'] = { refused: true, stale: true };
    w.doors['8'] = { refused: true };
    w.doors['9'] = { refused: true };
    w.store.setItem('cb_seat:7', 'adviser');
    w.api.openSeat('7', 'Seven');
    w.api.openSeat('8', 'Eight');
    w.api.openSeat('9', 'Nine');
    same(w.closed, [['Seven', 'BOOKS_GRANT_NOT_FOR_YOU'], ['Eight', 'BOOKS_GRANT_ENDED'], ['Nine', 'BOOKS_GRANT_NONE']]);
    assert.strictEqual(w.store.getItem('cb_seat:7'), null);
    assert.strictEqual(w.page.el.innerHTML, '<div data-testid="nw-refused"></div>');
    assert.strictEqual(w.page.opened, null);
  });

  await say('openSeat with two kinds of access asks once; the answer opens the client as that seat and is kept only after the first books read answers', () => {
    const w = booksWorld({ held: { 7: {} }, seats: { 7: { auditor: { posting: false }, adviser: { posting: true } } } });
    w.buttons = [{ getAttribute: () => 'auditor' }, { getAttribute: () => 'adviser' }];
    w.api.openSeat('7', 'Beta Ltd');
    has(w.sheets[0], 'How do you want to open Beta Ltd?</h2>');
    has(w.sheets[0], 'data-seat="auditor"');
    has(w.sheets[0], 'Open as accountant');
    w.buttons[1].onclick();
    assert.strictEqual(w.sheetClosed, 1);
    same(w.page.seatToKeep, { id: '7', preset: 'adviser' });
    assert.strictEqual(w.page.opened.posting, true);
    assert.strictEqual(w.store.getItem('cb_seat:7'), null, 'not kept before the read answered');
    w.api.paintOpened({});
    const opts = w.mounts[0];
    opts.onRead();
    assert.strictEqual(w.store.getItem('cb_seat:7'), 'adviser');
    assert.strictEqual(w.page.seatToKeep, null);
    assert.strictEqual(opts.member, w.page.opened);
    opts.onView('daybook', { fy: 2026 });
    assert.strictEqual(w.page.view, 'daybook');
    assert.strictEqual(w.hist[w.hist.length - 1][2], '/network.html?open=7&view=daybook&fy=2026');
  });

  await say('NET-112: the "← Clients" button goes where the crumb "Clients" goes, however the client was opened (one way back, one place)', () => {
    const w = booksWorld({ held: { 7: {} }, seats: { 7: { auditor: {} } }, cameFromHome: true });
    w.doors['7'] = { open: 'auditor' };
    w.api.openSeat('7', 'Beta');
    w.api.paintOpened({});
    w.mounts[0].onBack();
    same(w.assigned, ['/network.html#work']); /* requirement 23 (30 Dec): the client list is Network > Client work */
    w.page.cameFromHome = false;
    w.mounts[0].onBack(); /* opened with "Open books" in Network: the same place */
    same(w.assigned, ['/network.html#work', '/network.html#work']);
  });

  await say('onPop: Back and Forward restore the client and the screen the address names; no client in the address closes the open one', () => {
    const w = booksWorld({ held: { 7: { grantor_name: 'Beta Ltd' } }, seats: { 7: { auditor: {} } } });
    w.box.location.search = '?open=7&view=daybook&fy=2026';
    w.page.opened = { id: '7' };
    w.page.handle = { setView: (v, p) => w.hist.push(['setView', v, p && p.fy]) };
    w.api.onPop();
    same(w.hist, [['setView', 'daybook', 2026]]);
    assert.strictEqual(w.page.view, 'daybook');
    w.box.location.search = '';
    w.api.onPop();
    assert.strictEqual(w.page.opened, null);
    assert.strictEqual(w.painted, 1);
  });

  /* ───────── network-app.js ───────── */
  function appWorld(o) {
    o = o || {};
    const w = { calls: [], nodes: {}, lists: [], failed: [], toggles: [], runs: [], mounts: [], ended: [], hist: [], assigned: [], listeners: {} };
    const node = (id) => w.nodes[id] || (w.nodes[id] = { id, innerHTML: '', textContent: '', className: '', open: false, attrs: {}, inserted: [], listeners: {}, firstChild: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, setAttribute(k, v) { this.attrs[k] = v; }, querySelector: () => ({}), querySelectorAll: () => [], showModal() { this.open = true; }, close() { this.open = false; }, insertAdjacentHTML(pos, html) { this.inserted.push(html); }, focus() {} });
    w.node = node;
    const bodies = Object.assign({
      '/api/network-offers': { store: { networks: [
        { brand_id: 'b1', brand_name: 'Alpha Brands', policy: 'open', membership: { state: 'active' }, offers: [{ id: 'o1', name: 'Spring', applies: true, until: '2026-12-31T00:00:00Z', live: true }, { id: 'o2', name: 'Autumn', applies: false, live: false }] },
        { brand_id: 'b2', brand_name: 'Beta Group', membership: { state: 'invited' } }
      ], price_notices: [] }, may_design: { ok: true } },
      '/api/network-design/stores': { stores: [{ entity_id: 5, name: 'Beta', city: 'Pune', km: 12.4, purpose: 'Depot' }, { entity_id: 6, name: 'Gamma', is_me: true }] },
      '/api/network-design': { draft: { nodes: [{ key: 'r', name: 'HQ', root: true, parent_key: null, owned: true }, { key: 'c', name: 'Depot', parent_key: 'r', owned: false }] } }
    }, o.bodies || {});
    w.bodies = bodies;
    const held = o.held || { live: { 5: { grantor_name: 'Beta Ltd' } }, ended: {}, seats: { 5: { auditor: { posting: false } } }, mine: null, firms: [] };
    const box = make({
      document: { addEventListener() {}, getElementById: node, documentElement: { classList: { toggle: (cls, on) => w.toggles.push([cls, on]) } }, createElement: () => ({}), head: { appendChild() {} } },
      location: { pathname: '/network.html', search: o.search || '', assign: (h) => w.assigned.push(h) },
      history: { pushState: (s, t, url) => w.hist.push(['push', url]), replaceState: (s, t, url) => w.hist.push(['replace', url]) },
      localStorage: memoryStorage(),
      addEventListener: (type, fn) => { w.listeners[type] = fn; },
      shopDay: (d) => 'D' + String(d).slice(0, 10),
      fetch: async (url, init) => {
        const p = String(url).replace('https://api.example.com', '');
        w.calls.push([init.method, p, init.body, init.headers.Authorization]);
        const b = bodies[p] || {};
        return b.__status ? { ok: false, status: b.__status, json: async () => b } : { ok: true, status: 200, json: async () => b };
      },
      CBBooksGrantApi: { heldSplit: async () => held, withHeld: (stores) => stores, visible: (stores) => stores, clientColumns: (cols) => cols, endedToggle: () => '', wireEnded() {}, endedWords: (x) => 'ended:' + (x == null ? '' : x), doorsFor: () => ({ open: 'auditor' }), closedFrame() {} },
      CBBooksActing: { roleOf: () => 'auditor', clientStores: (stores) => stores, ownStore: (token, label) => ({ token, label }), clientList: CLIENT_LIST },
      CBBooksGrantMember: { mount: (host, opts) => w.mounts.push(['member', opts]) },
      CBBooksGrantView: { mount: (host, opts) => { w.mounts.push(['view', opts]); return { setView() {} }; } },
      CBPeriodPick: { fromAddress: () => null, toAddress: () => '' },
      CBList: { reset() {}, mount: (host, cfg) => { w.lists.push(cfg); return { destroy() {} }; } },
      CBShell: { readFailed: (el, opts) => w.failed.push(opts) },
      CBAction: { run: (el, fn, opts) => { w.runs.push({ el, opts, result: fn() }); } }
    });
    into(box, 'network-books.js');
    into(box, 'network-bank.js');
    into(box, 'network-app.js');
    w.el = node('host');
    w.start = async (opts) => { w.handle = box.CBNetworkApp.mount(w.el, Object.assign({ token: 'tok', base: 'https://api.example.com', onEnded: (j) => w.ended.push(j.message) }, opts || {})); await settle(); return w.handle; };
    w.box = box;
    return w;
  }
  const colOf = (cfg, key) => cfg.columns.filter((c) => c.key === key)[0];

  await say('mount: reads the offers, the stores and the grants with the person\'s token, draws the four tabs and the networks this store sits in', async () => {
    const w = appWorld();
    await w.start();
    same(w.calls.map((c) => c[0] + ' ' + c[1]), ['GET /api/network-offers', 'GET /api/network-design/stores', 'GET /api/entities/me']); /* the last: a firm's remembered view, asked once */
    assert.ok(w.calls.every((c) => c[3] === 'Bearer tok'));
    has(w.el.innerHTML, 'class="nw-tab on" data-tab="mine" data-testid="nw-tab-mine" aria-selected="true">My network</button>');
    has(w.el.innerHTML, 'data-testid="nw-tab-books"');
    lacks(w.el.innerHTML, 'nw-tab no');
    const body = w.nodes.nw_body.innerHTML;
    has(body, '<div class="nw-net" data-testid="nw-net-b1"><b>Alpha Brands</b> <span class="tag green">In</span><div class="sub">Your parent: Alpha Brands</div></div>');
    has(body, '<span class="tag amber">Invited you</span>');
    has(body, 'data-testid="nw-books-door">Who can see my books</button>');
    has(body, 'data-testid="nw-view"'); /* requirement 23: the view picker is the list's heading */
    has(body, '<option value="all" selected>All clients</option>');
    has(body, 'id="nw_stores" data-testid="nw-stores"');
    assert.ok(typeof w.listeners.popstate === 'function');
  });

  await say('My network list: columns, cells, sorts and search of the stores this login can see, and Open books for the one it holds a grant on', async () => {
    const w = appWorld();
    await w.start();
    const cfg = w.lists[0];
    assert.strictEqual(cfg.key, 'network-stores');
    assert.strictEqual(cfg.columns.map((c) => c.key).join(), 'name,city,km,purpose,books');
    assert.strictEqual(cfg.rows().length, 2);
    assert.strictEqual(cfg.rowTid({ entity_id: 5 }), 'nw-store-5');
    assert.strictEqual(cfg.search({ name: 'Beta', city: 'Pune', purpose: 'Depot' }), 'Beta Pune Depot');
    assert.strictEqual(colOf(cfg, 'name').cell({ name: 'Beta <b>', is_me: true }), '<b>Beta &lt;b&gt;</b> <span class="tag">You</span>');
    assert.strictEqual(colOf(cfg, 'name').cell({ name: 'Beta' }), '<b>Beta</b>');
    assert.strictEqual(colOf(cfg, 'city').cell({ city: 'Pune' }), 'Pune');
    assert.strictEqual(colOf(cfg, 'city').cell({}), '—');
    assert.strictEqual(colOf(cfg, 'km').cell({ km: 12.4 }), '12 km');
    assert.strictEqual(colOf(cfg, 'km').cell({ km: null }), '—');
    assert.strictEqual(colOf(cfg, 'km').value({ km: 12.4 }), '12.4');
    assert.strictEqual(colOf(cfg, 'km').value({}), '');
    assert.strictEqual(colOf(cfg, 'purpose').cell({}), '—');
    assert.strictEqual(colOf(cfg, 'books').value({ entity_id: 5 }), 'open');
    assert.strictEqual(colOf(cfg, 'books').value({ entity_id: 6 }), '');
    has(colOf(cfg, 'books').cell({ entity_id: 5 }), 'data-open-books="5"');
    has(colOf(cfg, 'books').cell({ entity_id: 6 }), 'data-testid="nw-ended-6">ended:</span>');
    const sort = (key) => cfg.sorts.filter((s) => s.key === key)[0].cmp;
    assert.ok(sort('name')({ name: 'Alpha' }, { name: 'Beta' }) < 0);
    assert.ok(sort('city')({ city: 'Pune' }, { city: 'Agra' }) > 0);
    assert.strictEqual(sort('km')({ km: 2 }, { km: 5 }), -3);
    assert.ok(sort('km')({ km: null }, { km: 5 }) > 0, 'a store with no distance sorts last');
    assert.strictEqual(cfg.empty.title, 'No stores to show');
    /* the press on its Open books opens the client under the granted seat: firm seats hide the shop's own rail */
    w.nodes.nw_stores.listeners.click({ target: { closest: () => ({ getAttribute: () => '5' }) } });
    const view = w.mounts.filter((m) => m[0] === 'view')[0][1];
    assert.strictEqual(view.member.name, 'Beta Ltd');
    assert.strictEqual(view.member.role, 'auditor');
    assert.deepStrictEqual(w.toggles[w.toggles.length - 1], ['nw-in-client', true]);
    assert.strictEqual(w.hist[0][1], '/network.html?open=5');
  });

  await say('a store in no network and with no grant says so; the empty page names the firm its books are open to', async () => {
    const none = { live: {}, ended: {}, seats: {}, mine: null, firms: ['Smith & Co'] };
    const w = appWorld({ bodies: { '/api/network-offers': { store: { networks: [] } }, '/api/network-design/stores': { stores: [] } }, held: none });
    await w.start();
    const body = w.nodes.nw_body.innerHTML;
    has(body, '<div class="t">Not in a network yet</div>');
    has(body, 'When a brand adds this shop to its network, it shows here.');
    has(body, '<div class="sub" data-testid="nw-firms">Your books are open to Smith &amp; Co.</div>');
    lacks(body, 'data-testid="nw-view"');
    w.nodes.nw_books_door.onclick();
    assert.strictEqual(w.mounts[0][0], 'member');
    same(w.mounts[0][1].ownStore, { token: 'tok', label: 'Your books' });
    const two = appWorld({ bodies: { '/api/network-offers': { store: { networks: [] } }, '/api/network-design/stores': { stores: [] } }, held: { live: {}, ended: {}, seats: {}, firms: ['A', 'B'] } });
    await two.start();
    has(two.nodes.nw_body.innerHTML, 'Your books are open to your accountant.');
  });

  await say('My books tab: hands the member screen the active parents only, and the door the Home card asked for once', async () => {
    const w = appWorld({ held: { live: {}, ended: {}, seats: {}, firms: [] } });
    await w.start({ tab: 'books', view: 'requests' });
    const opts = w.mounts[0][1];
    same(opts.parents(), [{ id: 'b1', name: 'Alpha Brands' }]);
    assert.strictEqual(opts.view, 'requests');
  });

  await say('Offers tab: one row per offer with its brand, On or Off at the counter and the end day; a press opens the sheet whose two buttons send the choice and say so', async () => {
    const w = appWorld();
    await w.start({ tab: 'offers' });
    const cfg = w.lists[0];
    assert.strictEqual(cfg.key, 'network-offers');
    const rows = cfg.rows();
    assert.strictEqual(rows.map((r) => r.id + '/' + r.brand).join(), 'o1/Alpha Brands,o2/Alpha Brands');
    assert.strictEqual(colOf(cfg, 'name').cell(rows[0]), '<b>Spring</b>');
    assert.strictEqual(colOf(cfg, 'applies').cell(rows[0]), '<span class="tag green">On</span>');
    assert.strictEqual(colOf(cfg, 'applies').cell(rows[1]), '<span class="tag">Off</span>');
    assert.strictEqual(colOf(cfg, 'applies').value(rows[1]), 'Off');
    assert.strictEqual(colOf(cfg, 'until').cell(rows[0]), 'D2026-12-31');
    assert.strictEqual(colOf(cfg, 'until').cell(rows[1]), '—');
    assert.strictEqual(cfg.search(rows[0]), 'Spring Alpha Brands');
    cfg.onOpen(rows[1]);
    const sheet = w.nodes.nw_sheet;
    has(sheet.innerHTML, '<h2 data-testid="nw-offer-title">Autumn</h2><div class="sub">Alpha Brands · not live</div>');
    assert.strictEqual(sheet.open, true);
    w.nodes.nw_in.onclick();
    assert.strictEqual(w.runs[0].opts.key, 'nw-choice-o2');
    const sent = w.calls[w.calls.length - 1];
    same(sent.slice(0, 3), ['POST', '/api/network-offers/o2/choice', '{"choice":"in"}']);
    const before = w.calls.length;
    w.runs[0].opts.outcome();
    assert.strictEqual(w.nodes.nw_out.textContent, 'Now on at your counter.');
    await settle();
    assert.ok(w.calls.length > before, 'the offers are read again after a choice');
    w.nodes.nw_outb.onclick();
    same(w.calls[w.calls.length - 1].slice(1, 3), ['/api/network-offers/o2/choice', '{"choice":"out"}']);
    w.runs[1].opts.outcome();
    assert.strictEqual(w.nodes.nw_out.textContent, 'Turned off at your counter.');
  });

  await say('Design tab: the saved draft is drawn as a tree, the dry-run check posts nothing but the question and lists what would break', async () => {
    const w = appWorld();
    await w.start({ tab: 'design' });
    assert.strictEqual(w.nodes.nw_tree.innerHTML, '<div class="nw-node" style="padding-inline-start:0px" data-testid="nw-node-r"><b>HQ</b> <span class="tag">Own</span></div><div class="nw-node" style="padding-inline-start:18px" data-testid="nw-node-c"><b>Depot</b> <span class="tag">Partner</span></div>');
    has(w.nodes.nw_body.innerHTML, '<a class="act quiet" href="/app.html#/network" data-testid="nw-builder">Open the builder</a>');
    w.nodes.nw_check.onclick();
    const run = w.runs[0];
    assert.strictEqual(run.opts.key, 'nw-check');
    same(w.calls[w.calls.length - 1].slice(0, 3), ['POST', '/api/network-design/validate', '{}']);
    run.opts.outcome({ ok: false, says: 'One break', breaks: [{ name: 'Depot', reason: 'no key' }], notes: ['n <1>'] });
    assert.strictEqual(w.nodes.nw_dout.attrs['data-tone'], 'error');
    assert.strictEqual(w.nodes.nw_dout.textContent, 'One break');
    assert.strictEqual(w.nodes.nw_dout.inserted[0], '<ul class="nw-breaks" data-testid="nw-breaks"><li data-testid="nw-break"><b>Depot</b> — no key</li><li>n &lt;1&gt;</li></ul>');
    run.opts.outcome({ ok: true });
    assert.strictEqual(w.nodes.nw_dout.attrs['data-tone'], 'ok');
    assert.strictEqual(w.nodes.nw_dout.inserted.length, 1);
  });

  await say('Design tab for a login that may not design: greyed with the server\'s sentence, the check disabled; no draft says so', async () => {
    const w = appWorld({ bodies: { '/api/network-offers': { store: { networks: [] }, may_design: { ok: false, why: 'Only the owner designs.' } }, '/api/network-design': { draft: null } } });
    await w.start({ tab: 'design' });
    const body = w.nodes.nw_body.innerHTML;
    has(body, '<div class="nw-why" data-testid="nw-design-why">Only the owner designs.</div>');
    has(body, 'data-testid="nw-check" disabled aria-disabled="true" title="Only the owner designs.">Check this design</button>');
    has(body, '<span class="act quiet" aria-disabled="true" data-testid="nw-builder">Open the builder</span>');
    has(w.el.innerHTML, 'class="nw-tab on no" data-tab="design"');
    assert.ok(!w.nodes.nw_check || !w.nodes.nw_check.onclick);
    has(w.nodes.nw_tree.innerHTML, 'No design yet');
  });

  await say('a failed read is said as that, with the person\'s own refusal; an ended login is told; an unreadable grant list is never "not in a network"', async () => {
    const w = appWorld({ bodies: { '/api/network-offers': { __status: 500, message: 'bad' } } });
    await w.start();
    has(w.el.innerHTML, 'data-testid="nw-fail"');
    assert.strictEqual(w.failed[0].what, 'Your network');
    const ended = appWorld({ bodies: { '/api/network-offers': { __status: 401, message: 'session over' } } });
    await ended.start();
    same(ended.ended, ['session over']);
    const unread = appWorld({ bodies: { '/api/network-offers': { store: { networks: [] } }, '/api/network-design/stores': { stores: [] } }, held: { unread: true } });
    await unread.start();
    assert.strictEqual(unread.failed[0].what, 'Your clients');
    assert.strictEqual(unread.failed[0].status, 0);
  });

  await say('a link from the practice list (?open=<client>&view=daybook) opens that client at once, at that screen, and its Back goes home', async () => {
    const w = appWorld({ search: '?open=5&view=daybook' });
    w.box.location.search = '?open=5&view=daybook';
    await w.start();
    const view = w.mounts.filter((m) => m[0] === 'view')[0][1];
    assert.strictEqual(view.view, 'daybook');
    assert.strictEqual(view.member.name, 'Beta Ltd');
    assert.strictEqual(w.hist.length, 0, 'the address already names this client and screen: no new history entry');
    view.onBack();
    same(w.assigned, ['/network.html#work']); /* requirement 23 (30 Dec): the client list is Network > Client work */
    const other = appWorld({ search: '?open=99' });
    await other.start();
    assert.strictEqual(other.mounts.filter((m) => m[0] === 'view').length, 0, 'a client this firm holds no grant for is ignored');
  });

  if (failed) { console.log(failed + ' failed'); process.exitCode = 1; } else console.log('all ok');
})();
