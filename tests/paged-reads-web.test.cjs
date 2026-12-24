'use strict';
/**
 * tests/paged-reads-web.test.cjs — the web half of the paged-read check (tools/paged-reads-web.cjs): a screen that reads a list route with no limit/page is counted, one that asks a page is not.
 * Run: node tests/paged-reads-web.test.cjs
 * MIN fail-closed: a screen not in the ratchet that reads a list whole FAILS the check; the ratchet cannot be raised.
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { liftFns } = require('../e2e/lib/lift-fn.cjs');
const { scan, countsOf, checkRatchet, pathOf } = require('../tools/paged-reads-web.cjs');

let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };

/** a throwaway web root: two screens, one list route that answers every row when nothing is asked, one that bounds it */
function world(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-web-'));
  fs.mkdirSync(path.join(root, 'public', 'app'), { recursive: true });
  fs.mkdirSync(path.join(root, 'e2e', 'fixtures'), { recursive: true });
  fs.writeFileSync(path.join(root, 'e2e', 'fixtures', 'paged-read-routes.json'), JSON.stringify({ routes: [
    { key: 'GET /api/things', path: '/api/things', mode: 'offset', default: 50, max: 200, unasked: 'everything' },
    { key: 'GET /api/small', path: '/api/small', mode: 'offset', default: 20, max: 50, unasked: 'bounded' }
  ] }));
  Object.entries(files).forEach(([name, text]) => fs.writeFileSync(path.join(root, 'public', 'app', name), text));
  return root;
}
const classOf = (found, file) => (found.screens.find((screen) => screen.file === 'public/app/' + file) || {}).class;

check('a registry key asked with no page is a whole-range screen; with page and limit it is not', () => {
  const found = scan(world({
    'a.js': "var EP = { thingsList: { m: 'GET', p: '/api/things' } };\nasync function load() { return api('thingsList'); }",
    'b.js': "var EP = { thingsList: { m: 'GET', p: '/api/things' } };\nasync function load(p) { return api('thingsList', { query: { page: p, limit: 50 } }); }\nfunction more() { return '<button data-cbl-more>'; }"
  }));
  assert.strictEqual(classOf(found, 'a.js'), 'whole range');
  assert.strictEqual(classOf(found, 'b.js'), 'lazy');
});
check('a paged call with no "more" control is first page only; an unasked read of a bounded route is default page only', () => {
  const found = scan(world({
    'c.js': "async function load() { return fetch('/api/things?page=1&limit=50'); }",
    'd.js': "async function load() { return fetch('/api/small'); }"
  }));
  assert.strictEqual(classOf(found, 'c.js'), 'first page only');
  assert.strictEqual(classOf(found, 'd.js'), 'default page only');
});
check('a path in a comment, and a write to the same path, are not calls', () => {
  const found = scan(world({ 'e.js': "// GET /api/things lists everything\n/* fetch('/api/things') */\napi('POST', '/api/things', { body: 1 });" }));
  assert.strictEqual(found.screens.length, 0);
});
check('a path built from parts matches its route; a trailing slash is a parameter', () => {
  assert.strictEqual(pathOf('/api/things/' + '${id}' + '?x=1'), '/api/things/:p');
  assert.strictEqual(pathOf('/api/things/'), '/api/things/:p');
});
check('a script of public/lab is scanned too; a save there, and a fetch whose method stands after the path, are not reads', () => {
  const root = world({ 'f.js': "fetch(API + '/api/things' + id, {\n  method: 'POST',\n  body: 1\n}).then(done);" });
  fs.mkdirSync(path.join(root, 'public', 'lab'));
  fs.writeFileSync(path.join(root, 'public', 'lab', 'g.js'), "async function save() { return apiFetch('POST', API + '/api/things', {}); }\nasync function load() { return apiFetch('GET', API + '/api/things'); }");
  const found = scan(root);
  assert.deepStrictEqual(found.screens.map((screen) => [screen.file, screen.class, screen.calls.length]), [['public/lab/g.js', 'whole range', 1]]);
});
check('a GET fetch before another call that writes is still a read; a read through the page-number helper is all pages', () => {
  const found = scan(world({
    'h.js': "fetch('/api/things').then(show);\nfetch('/api/other', { method: 'POST' });",
    'i.js': "CBPageMore.readAllByPage(function (page) { return fetch('/api/things?limit=200&page=' + page).then(read); }, 'things', 'total');"
  }));
  assert.strictEqual(classOf(found, 'h.js'), 'whole range');
  assert.strictEqual(classOf(found, 'i.js'), 'all pages');
});
check('the ratchet: a screen not in it that reads a list whole fails; nothing fails at the committed count', () => {
  const counts = countsOf(scan());
  assert.deepStrictEqual(checkRatchet(counts), []);
  /* the committed ratchet may sit ABOVE today's count (paging work lowered the count; the file is only ever lowered by hand with --write-ratchet): the breach is measured from the ratchet itself, not from today's count */
  const ratchet = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'paged-reads-web.ratchet.json'), 'utf8'));
  const worse = Object.assign({}, counts, { whole_range: ratchet.whole_range + 1, whole_range_files: counts.whole_range_files.concat('public/app/brand-new.js') });
  assert.ok(checkRatchet(worse).length >= 2);
});

/* ── the six lists the api will page by default (REQ-1133 H2, 24 Dec 2026): every web reader reads them to the last page ──
 * definitions, actors, combo templates, shop stock, an enquiry thread and the network store: no call asks for the whole list in one unpaged read. The readers that do not go through
 * apiEveryPage (its own check: tests/api-every-page.test.cjs) run here as the real function text, in a vm. HAND CASE: 450 rows at 200 a page = pages 1, 2, 3, every row once.
 * MIN fail-closed: a page that does not come never leaves a part of the list shown as the whole. */
const PUB = path.join(__dirname, '..', 'public');
const read = (rel) => fs.readFileSync(path.join(PUB, rel), 'utf8');
const say = async (name, fn) => { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };

const SIX = ['GET /api/definitions', 'GET /api/actors', 'GET /api/combo-templates', 'GET /api/integrations/stock/:handle', 'GET /api/catalogue/enquiry/:item_id', 'GET /api/catalogue/network-store/:networkId'];
/* a path held in a constant or a wrapper: the literal asks nothing itself, the calls made with it do */
const HELD_PATHS = { 'public/app/assign-bar.js|GET /api/actors': 1, 'public/offer-lab-next.html|GET /api/definitions': 1 };

const ROWS = []; for (let n = 1; n <= 450; n++) ROWS.push({ id: 'r' + n, definition_id: 'r' + n, product_id: 'r' + n, name: 'n' + n, rules: {}, created_at: '2026-12-24' });
const numberOf = (url, name) => Number((new RegExp('[?&]' + name + '=(\\d+)').exec(url) || [])[1]);
/** a paged list as the api answers it: one page and the total; `lost` is a page that fails */
function server(key, lost) {
  const pages = [];
  const answer = (url) => {
    const page = numberOf(url, 'page'), limit = numberOf(url, 'limit');
    pages.push(page);
    if (page === lost) return { ok: false, status: 500, body: { error: 'x' } };
    return { ok: true, status: 200, body: { [key]: ROWS.slice((page - 1) * limit, page * limit), total: ROWS.length, page, limit, categories: ['Food'] } };
  };
  return { pages, answer, fetch: async (url) => { const got = answer(url); return { ok: got.ok, status: got.status, json: async () => got.body }; } };
}
const EVERY = read('app/list-ctl.js').match(/function every\(fetchPage, key\) \{[\s\S]*?\n  \}\n/)[0];
const LAB_EVERY = read('offer-lab-next.html').match(/const labEveryPage = .*\n/)[0];
const pageWorld = (extras) => vm.createContext(Object.assign({ API: '', console: { warn() {} }, encodeURIComponent }, extras));
const idsOf = (rows) => [...rows].map((row) => row.id || row.product_id);
const ALL_IDS = ROWS.map((row) => row.id);

async function sixLists() {
  await say('no web call reads one of the six lists whole without following its pages', () => {
    const open = {};
    scan().screens.forEach((screen) => screen.calls.filter((call) => SIX.includes(call.route) && !(call.asks_page && call.follows)).forEach((call) => {
      const key = screen.file + '|' + call.route;
      open[key] = (open[key] || 0) + 1;
    }));
    assert.deepStrictEqual(open, HELD_PATHS);
  });
  await say('the scan still sees the readers of each list (a scan that sees none proves nothing)', () => {
    const seen = new Set(scan().screens.flatMap((screen) => screen.calls.map((call) => call.route)));
    SIX.forEach((route) => assert.ok(seen.has(route), route + ' has no reader in the scan'));
  });
  await say('the held paths are read page by page: the person list and the saved offers', () => {
    assert.ok(/CBList\.every\(function \(page\) \{ return call\('GET', ACTORS_PATH \+ '\?page=' \+ page/.test(read('app/assign-bar.js')));
    const gets = read('offer-lab-next.html').match(/defFetch\('GET', '\?[^)]*\)/g);
    assert.deepStrictEqual(gets, ["defFetch('GET', '?kind=offer&limit=200&page=' + page)"]);
  });

  const storePage = (web) => {
    const nodes = {};
    const box = pageWorld({ NET: 'net', STATE: { all: [] }, fetch: web.fetch, renderCats() {}, renderBody() {}, document: { getElementById: (id) => (nodes[id] = nodes[id] || {}) } });
    vm.runInContext(read('app/page-more.js') + '\n' + liftFns('public/store.html', ['load']) + '\nthis.load = load;', box);
    return { box, nodes };
  };
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
  await say('the network store: 450 products come through three pages, with the first page\'s categories', async () => {
    const web = server('products'), page = storePage(web);
    page.box.load(); await settled();
    assert.deepStrictEqual(web.pages, [1, 2, 3]);
    assert.deepStrictEqual(idsOf(page.box.STATE.all), ALL_IDS);
    assert.deepStrictEqual([...page.box.STATE.categories], ['Food']);
  });
  await say('the network store: a page that does not come says "Not loaded", never a part of the store as the whole', async () => {
    const page = storePage(server('products', 2));
    page.box.load(); await settled();
    assert.strictEqual(page.box.STATE.all.length, 0);
    assert.ok(/Not loaded/.test(page.nodes.body.innerHTML));
  });

  const labPage = (web, more) => {
    const box = pageWorld(Object.assign({ fetch: web.fetch, savedToken: () => 't', savedLive: () => true, CATNAMES: { old: 'Old' }, SAVED: ['old'], SUBKIND_TITLE: {}, S: { biz: 'mine' }, COMBO_LIB: { items: ['old'] }, render() {},
      defFetch: async (method, query) => web.answer(query), apiFetch: async (method, url) => web.answer(url) }, more));
    vm.runInContext(EVERY + '\nvar CBList = { every: every };\n' + LAB_EVERY + liftFns('public/offer-lab-next.html', ['loadCatNames', 'loadSaved']) + '\n' + liftFns('public/lab/combo-mode.js', ['comboLibLoad']), box);
    return box;
  };
  await say('the Offer Lab: category names, saved offers and the combo library hold all 450 rows', async () => {
    const names = server('definitions'), offers = server('definitions'), combos = server('templates');
    const one = labPage(names); await one.loadCatNames();
    assert.strictEqual(Object.keys(one.CATNAMES).length, 450); assert.strictEqual(one.CATNAMES.r450, 'n450');
    const two = labPage(offers); await two.loadSaved();
    assert.deepStrictEqual(idsOf(two.SAVED), ALL_IDS);
    const three = labPage(combos); await three.comboLibLoad(true);
    assert.deepStrictEqual(idsOf(three.COMBO_LIB.items), ALL_IDS);
    [names, offers, combos].forEach((web) => assert.deepStrictEqual(web.pages, [1, 2, 3]));
  });
  await say('the Offer Lab: when a page does not come, or there is no line, what is on screen stays', async () => {
    const one = labPage(server('definitions', 3)); await one.loadCatNames(); await one.loadSaved();
    assert.strictEqual(one.CATNAMES.old, 'Old'); assert.deepStrictEqual([...one.SAVED], ['old']);
    const offline = async () => ({ ok: true, queued: true, body: {} });
    const two = labPage(server('templates'), { apiFetch: offline, defFetch: offline }); await two.comboLibLoad(true); await two.loadSaved();
    assert.deepStrictEqual([...two.COMBO_LIB.items], ['old']); assert.deepStrictEqual([...two.SAVED], ['old']);
  });
}
sixLists().then(() => {
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exitCode = fail ? 1 : 0;
});
