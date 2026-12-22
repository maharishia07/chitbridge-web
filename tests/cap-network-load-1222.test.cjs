/* cap-network-load-1222.test.cjs — T1: the network screens (the member's small app, its books door, the design builder and the member's browse) LOADED and CALLED (22 Dec 2026, cov-cap-1222)
 * OWNS      public/app/network-books.js (Open books cell and click, the seat choice, the client in the address), public/app/network-app.js (mount: tabs, My network,
 *           Offers, Design, the dry-run check, the deep link), public/app/cap-network.js (the draft tree: slug, add, rename, capabilities, the narrowing plan and its map,
 *           delete, legacy upgrade) and public/app/cap-network-member.js (who-has-it grouping, the request steps), each run in a vm under its REAL file name
 *           (the run recorder credits a vm-loaded script only under an absolute path), with the page's few neighbours stubbed and a hand-worked answer for each call.
 * CALLED BY the web CI run (node tests/cap-network-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed.
 *           Not done here (inline in a .html, listed in the PR): nothing the four files need lives in a page; the builder screens (networkScreen and its panels) stay unrun.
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
  /* ───────── network-books.js ───────── */
  function booksWorld(over) {
    const w = { hist: [], assigned: [], closed: [], sheets: [], mounts: [], painted: 0, sheetClosed: 0, store: memoryStorage(), doors: {}, focused: 0 };
    w.page = Object.assign({ held: {}, ended: {}, seats: {}, stores: [], mine: null, opened: null, view: '', period: null, el: { innerHTML: '', firstChild: {}, querySelector: () => ({ focus() { w.focused++; } }) } }, over || {});
    w.buttons = [];
    const box = make({
      localStorage: w.store,
      cbStoreRead: (key) => w.store.getItem(key),
      location: { pathname: '/network.html', search: '', assign: (href) => w.assigned.push(href) },
      history: { pushState: (s, t, url) => w.hist.push(['push', s.cbClient, url]), replaceState: (s, t, url) => w.hist.push(['replace', s.cbClient, url]) },
      CBBooksGrantApi: { endedWords: (x) => 'ended:' + (x == null ? '' : x), doorsFor: (state, id) => w.doors[id] || {}, closedFrame: (el, name, code) => w.closed.push([name, code]) },
      CBBooksActing: { roleOf: () => 'auditor', clientStores: (stores, held, id) => stores.filter((s) => String(s.entity_id) !== id) },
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

  await say('the "← Clients" button goes back to the practice Home for a client opened from it; otherwise it closes the client and puts focus back on its Open books', () => {
    const w = booksWorld({ held: { 7: {} }, seats: { 7: { auditor: {} } }, cameFromHome: true });
    w.doors['7'] = { open: 'auditor' };
    w.api.openSeat('7', 'Beta');
    w.api.paintOpened({});
    w.mounts[0].onBack();
    same(w.assigned, ['/']);
    w.page.cameFromHome = false;
    w.mounts[0].onBack();
    assert.strictEqual(w.page.opened, null);
    assert.strictEqual(w.focused, 1);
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
      document: { getElementById: node, documentElement: { classList: { toggle: (cls, on) => w.toggles.push([cls, on]) } }, createElement: () => ({}), head: { appendChild() {} } },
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
      CBBooksActing: { roleOf: () => 'auditor', clientStores: (stores) => stores, ownStore: (token, label) => ({ token, label }) },
      CBBooksGrantMember: { mount: (host, opts) => w.mounts.push(['member', opts]) },
      CBBooksGrantView: { mount: (host, opts) => { w.mounts.push(['view', opts]); return { setView() {} }; } },
      CBPeriodPick: { fromAddress: () => null, toAddress: () => '' },
      CBList: { reset() {}, mount: (host, cfg) => { w.lists.push(cfg); return { destroy() {} }; } },
      CBShell: { readFailed: (el, opts) => w.failed.push(opts) },
      CBAction: { run: (el, fn, opts) => { w.runs.push({ el, opts, result: fn() }); } }
    });
    into(box, 'network-books.js');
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
    same(w.calls.map((c) => c[0] + ' ' + c[1]), ['GET /api/network-offers', 'GET /api/network-design/stores']);
    assert.ok(w.calls.every((c) => c[3] === 'Bearer tok'));
    has(w.el.innerHTML, 'class="nw-tab on" data-tab="mine" data-testid="nw-tab-mine" aria-selected="true">My network</button>');
    has(w.el.innerHTML, 'data-testid="nw-tab-books"');
    lacks(w.el.innerHTML, 'nw-tab no');
    const body = w.nodes.nw_body.innerHTML;
    has(body, '<div class="nw-net" data-testid="nw-net-b1"><b>Alpha Brands</b> <span class="tag green">In</span><div class="sub">Your parent: Alpha Brands</div></div>');
    has(body, '<span class="tag amber">Invited you</span>');
    has(body, 'data-testid="nw-books-door">Who can see my books</button>');
    has(body, '<h2 class="sub" data-testid="nw-clients-head">Your clients</h2>');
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
    lacks(body, 'nw-clients-head');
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
    has(w.el.innerHTML, 'class="nw-tab no" data-tab="design"');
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
    same(w.assigned, ['/']);
    const other = appWorld({ search: '?open=99' });
    await other.start();
    assert.strictEqual(other.mounts.filter((m) => m[0] === 'view').length, 0, 'a client this firm holds no grant for is ignored');
  });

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
