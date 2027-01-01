/* guard-only-misc-load-1221.test.cjs — T1: three more scripts whose only linked checks read their TEXT, now LOADED and CALLED (21 Dec 2026, cov-guardonly-1221)
 * OWNS      one vm load per script (real file name) and hand-worked answers for: test-menu-tree (the product as a menu: groups, doors, run / bad / generated counts),
 *           cb-sw (the service worker: what it precaches, what it deletes, which requests it answers from the network, the cache or not at all), register-country (the sign-up form's own checks and the country pack line).
 * CALLED BY the web CI run (node tests/guard-only-misc-load-1221.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const ROOT = path.resolve(__dirname, '..');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function load(rel, extra) {
  const file = path.join(ROOT, 'public', rel);
  const box = { console, esc, URL, tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '')) };
  box.window = box; box.globalThis = box; box.self = box; Object.assign(box, extra || {});
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  return box;
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

(async () => {
  await say('test-menu-tree: cases are filed under their menu group and door; each door counts what ran, what failed and what was only generated', () => {
    const b = load('app/test-menu-tree.js');
    const cases = [
      { case_key: 'k2', menu: 'Rail › Task' }, { case_key: 'k1', menu: 'Rail › Task', generated: true }, { case_key: 'k3', menu: 'Rail › Folders' },
      { case_key: 'k4', menu: 'Books' }, { case_key: 'k5' }, { case_key: 'k6', menu: '› Odd' }
    ];
    const last = { k1: { status: 'pass' }, k2: { status: 'fail' }, k3: { status: 'blocked' } };
    const tree = b.testMenuTree(cases, last);
    assert.deepStrictEqual([tree.groups.map((g) => g.name), tree.offMenu, tree.total, tree.doors], [['Rail', 'Books', 'Elsewhere'], 1, 5, 4]);
    const rail = tree.groups[0];
    assert.deepStrictEqual(rail.doors.map((d) => [d.name, d.total, d.run, d.bad, d.gen]), [['Task', 2, 2, 1, 1], ['Folders', 1, 1, 1, 0]]);
    assert.deepStrictEqual([rail.total, rail.run, rail.bad, rail.gen], [3, 3, 2, 1]);
    /* a tester walks a door in the same order both times: sorted by case key */
    assert.deepStrictEqual(rail.doors[0].cases.map((c) => c.case_key), ['k1', 'k2']);
    /* a menu with no door is its own door; no group name is Elsewhere with the door named */
    assert.deepStrictEqual(tree.groups[1].doors.map((d) => [d.name, d.run]), [['Books', 0]]);
    assert.deepStrictEqual(tree.groups[2].doors.map((d) => d.name), ['Odd']);
    const empty = b.testMenuTree(null);
    assert.deepStrictEqual([empty.groups.length, empty.offMenu, empty.total, empty.doors], [0, 0, 0, 0]);
    assert.deepStrictEqual(b.testMenuEvidence([{ case_key: 'a', generated: true }, { case_key: 'b' }], { a: { status: 'blocked' } }), { total: 2, run: 1, bad: 1, gen: 1 });
    assert.ok(b.TEST_MENU_RETIRED_NOTE.includes('Retired is not deleted') && b.TEST_MENU_RETIRED_NOTE.includes('less than 90%'));
  });

  await say('cb-sw: install precaches best-effort, activate drops only old cb- caches, and only same-origin GETs without credentials and the fonts are answered', async () => {
    function worker(href) {
      const log = { opened: [], added: [], puts: [], deleted: [], claimed: 0, skipped: 0 }, handlers = {}, matches = {};
      const cacheOf = (name) => ({ add: async (u) => { if (u === '/shop.html') throw new Error('missing'); log.added.push(name + ':' + u); }, put: async (req) => { log.puts.push([name, req.url]); } });
      const net = { next: null };
      const w = load('cb-sw.js', {
        location: { href, origin: 'https://shop.test' }, addEventListener: (type, fn) => { handlers[type] = fn; },
        skipWaiting: () => { log.skipped++; }, clients: { claim: async () => { log.claimed++; } },
        caches: { open: async (name) => { log.opened.push(name); return cacheOf(name); }, keys: async () => ['cb-shell-v8', 'cb-shop-v8', 'cb-ext-v8', 'cb-shell-v7', 'cb-ext-v6', 'other'], delete: async (k) => { log.deleted.push(k); return true; }, match: async (req) => matches[req.url || req] },
        fetch: (req) => (net.next instanceof Error ? Promise.reject(net.next) : Promise.resolve(net.next)), Response: { error: () => 'ERR' }
      });
      return { w, log, handlers, matches, net };
    }
    const request = (url, extra) => Object.assign({ url, method: 'GET', mode: 'cors', headers: { has: (h) => !!(extra && extra.auth && h === 'Authorization'), get: () => null } }, extra || {});
    const answer = (h, req) => { let given; h.fetch({ request: req, respondWith: (p) => { given = p; } }); return given; };
    const office = worker('https://shop.test/cb-sw.js');
    const installing = {};
    office.handlers.install({ waitUntil: (p) => { installing.p = p; } });
    await installing.p;
    assert.deepStrictEqual([office.log.skipped, office.log.opened, office.log.added.length], [1, ['cb-shell-v8'], 17]); /* 18 listed, /shop.html is missing: the install goes on */
    assert.ok(office.log.added.includes('cb-shell-v8:/app.html') && !office.log.added.some((x) => x.endsWith('/shop.html')));
    const activating = {};
    office.handlers.activate({ waitUntil: (p) => { activating.p = p; } });
    await activating.p;
    assert.deepStrictEqual([office.log.deleted, office.log.claimed], [['cb-shell-v7', 'cb-ext-v6'], 1]);
    /* a write, the api, and a signed request are never touched */
    assert.strictEqual(answer(office.handlers, request('https://shop.test/app.html', { method: 'POST' })), undefined);
    assert.strictEqual(answer(office.handlers, request('https://shop.test/api/books/day')), undefined);
    assert.strictEqual(answer(office.handlers, request('https://shop.test/app/core.js', { auth: true })), undefined);
    assert.strictEqual(answer(office.handlers, request('https://example.com/x.js')), undefined);
    /* the shell is network-first and the good answer is kept; one marked no-store is not */
    const good = { ok: true, headers: { get: () => null }, clone: () => 'copy' };
    office.net.next = good;
    assert.strictEqual(await answer(office.handlers, request('https://shop.test/app/core.js')), good);
    await tick();
    assert.deepStrictEqual(office.log.puts, [['cb-shell-v8', 'https://shop.test/app/core.js']]);
    const secret = { ok: true, headers: { get: () => 'private, no-store' }, clone: () => 'copy' };
    office.net.next = secret;
    assert.strictEqual(await answer(office.handlers, request('https://shop.test/app/other.js')), secret);
    await tick();
    assert.strictEqual(office.log.puts.length, 1);
    /* offline: the cached copy; a page with no copy opens the app; anything else is an error */
    office.net.next = new Error('offline');
    office.matches['https://shop.test/app/core.js'] = 'CACHED';
    assert.strictEqual(await answer(office.handlers, request('https://shop.test/app/core.js')), 'CACHED');
    office.matches['/app.html'] = 'APP';
    assert.strictEqual(await answer(office.handlers, request('https://shop.test/books', { mode: 'navigate' })), 'APP');
    assert.strictEqual(await answer(office.handlers, request('https://shop.test/nothing.js')), 'ERR');
    /* fonts: cache first, else the network and kept in the font cache */
    office.matches['https://fonts.googleapis.com/css'] = 'FONT';
    assert.strictEqual(await answer(office.handlers, request('https://fonts.googleapis.com/css')), 'FONT');
    const fontRes = { clone: () => 'copy' };
    office.net.next = fontRes;
    assert.strictEqual(await answer(office.handlers, request('https://fonts.gstatic.com/a.woff2')), fontRes);
    await tick();
    assert.deepStrictEqual(office.log.puts[1], ['cb-ext-v8', 'https://fonts.gstatic.com/a.woff2']);
    /* the shop's own worker (?set=customer): its own cache and pre-cache, and it falls back to the shop, never the back office */
    const shop = worker('https://shop.test/cb-sw.js?set=customer');
    const shopInstall = {};
    shop.handlers.install({ waitUntil: (p) => { shopInstall.p = p; } });
    await shopInstall.p;
    assert.deepStrictEqual([shop.log.opened, shop.log.added.length], [['cb-shop-v8'], 7]); /* 8 listed, /shop.html missing */
    assert.ok(!shop.log.added.some((x) => x.includes('/app.html')));
    shop.net.next = new Error('offline');
    shop.matches['/shop.html'] = 'SHOP';
    shop.matches['/app.html'] = 'BACK OFFICE';
    assert.strictEqual(await answer(shop.handlers, request('https://shop.test/anything', { mode: 'navigate' })), 'SHOP');
  });

  await say('register-country: the form says the first thing wrong before the round trip, the pack line reads from the server\'s row, the default setup is never one that is not ready', () => {
    const packs = { AU: { currency: 'AUD', fy_start_month: 7, tax: { name: 'GST', id: 'ABN' } }, XX: { currency: 'XXX' } };
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const b = load('app/register-country.js', {
      monthNames: () => months, regPackOf: (c) => packs[c] || null, regCountryName: (c) => ({ AU: 'Australia', XX: 'Xland' }[c] || c),
      regCountrySource: (c, inst, name) => 'from ' + inst + ' for ' + name, regInstCountry: () => 'your phone',
      ui: { field: { emailWhy: (e) => (String(e).includes('@') ? '' : 'Bad email') } }
    });
    assert.strictEqual(b.regCountryWhy({ choicesErr: true, spin: true }), 'The countries are not loaded yet. Try again in a moment.');
    assert.strictEqual(b.regCountryWhy({}), 'The countries are not loaded yet. Try again in a moment.');
    assert.strictEqual(b.regCountryWhy({ spin: true, country: '' }), 'Pick your country first.');
    assert.strictEqual(b.regCountryWhy({ spin: true, country: 'AU' }), '');
    assert.strictEqual(b.regFyWords(7), 'July–June');
    assert.strictEqual(b.regFyWords(1), 'January–December');
    assert.strictEqual(b.regFyWords(4), 'April–March');
    assert.strictEqual(b.regFyWords(0), '');
    assert.strictEqual(b.regTaxWords({ name: 'GST', id: 'ABN' }), 'GST (ABN)');
    assert.strictEqual(b.regTaxWords({ scheme: 'VAT' }), 'VAT');
    assert.strictEqual(b.regTaxWords(null), '');
    assert.strictEqual(b.regPackLine({ country: 'AU' }), 'Australia pack · AUD · FY July–June · GST (ABN)');
    assert.strictEqual(b.regPackLine({ country: 'XX' }), 'Xland pack · XXX');
    assert.strictEqual(b.regPackLine({ country: '' }), '');
    assert.strictEqual(b.regPackLine({ country: 'ZZ' }), '');
    assert.strictEqual(b.regSuggestedWords('AU'), 'Suggested: Australia · from your phone for Australia');
    assert.strictEqual(b.regDefaultSetup([{ key: 'a', is_default: true, ready: false }, { key: 'b', ready: true }, { key: 'c', is_default: true }]), 'c');
    assert.strictEqual(b.regDefaultSetup([{ key: 'a', ready: false }]), null);
    assert.strictEqual(b.regDefaultSetup([{ key: 'x', ready: false }, { key: 'y' }]), 'y');
    assert.strictEqual(b.regDefaultSetup([]), null);
    /* the User ID rule, the same three sentences as the server */
    assert.ok(b.regUserIdWhy('ravi@shop').includes('cannot contain "@"'));
    assert.ok(b.regUserIdWhy('a.b').includes('cannot contain "."'));
    assert.strictEqual(b.regUserIdWhy('short1'), 'A User ID is at least 8 characters. "short1" is 6.');
    assert.ok(b.regUserIdWhy('corner hardware').includes('cannot contain a space'));
    assert.ok(b.regUserIdWhy('corner_shop1').startsWith('A User ID cannot contain "_".'));
    assert.ok(b.regUserIdWhy('corner-shop-').includes('starts and ends with a letter or number'));
    assert.ok(b.regUserIdWhy('-corner-shop').includes('starts and ends with a letter or number'));
    assert.strictEqual(b.regUserIdWhy('corner-hardware'), '');
    /* the same five demands on the function that says them now: each fault under the id of its own field (app/register-steps.js) */
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'public', 'app/register-steps.js'), 'utf8'), b);
    const why = (shop, name, email) => b.regDetailFaults({ spin: true, country: 'AU', shop, name, email });
    assert.ok(why('A', 'corner-hardware', 'a@b.example.com').r_shop.startsWith('Type your business name'));
    assert.strictEqual(why('Shop', '', 'a@b.example.com').r_name, 'Type a User ID.');
    assert.strictEqual(Object.keys(why('Shop', 'Corner-Hardware', 'a@b.example.com')).length, 0);
    assert.strictEqual(why('Shop', 'Corner-Hardware', 'nope').r_email, 'Bad email');
    assert.ok(why('Shop', ' Ravi@x ', 'a@b.example.com').r_name.includes('cannot contain "@"'));
  });

  console.log(failed ? failed + ' FAILED' : 'all ok');
  process.exit(failed ? 1 : 0);
})();
