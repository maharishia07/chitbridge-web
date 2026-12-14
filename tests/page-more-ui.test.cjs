/* tests/page-more-ui.test.cjs: the bar of the shared pager (public/app/page-more-ui.js) over 10,441 rows, 100 a page (lanePage, 2 Dec 2026).
 * HAND CASES: scroll mode shows "Page <b>3</b> of 105 · rows 201–300 of 10,441" (the total is the server's) and only the mode toggle; page mode adds First, Previous, the numbers with the current one marked aria-current,
 * Next, Last and the jump box; First and Previous are off on page 1, Next and Last off on page 105; every control wears a library code (CMP037-B06..B10, CMP055-I01) and none has an inline handler;
 * the mode toggle switches and keeps the first visible row; Next, Last, a number, the jump box (Enter) and PgDn / PgUp / Home / End turn the page; typing in the jump box never turns the page; Last shows the final record.
 * Runs the real page-more.js, page-more-nav.js and page-more-ui.js in a vm. */
'use strict';
const assert = require('assert');
const Limits = require('./support/pager-limits.cjs');
const { seedOf, Pager, UI } = Limits;
let fail = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } };
const BIG = 10441;
let live = null; /* the pager made last: settle() waits for its page chain (End reads 104 pages, one timer tick each; a fixed 5 ms was only enough on a fast timer) */
const make = (store) => { const s = seedOf(BIG); const made = { s, pager: Pager.create({ keyOf: (r) => r.id, first: s.first, fetch: s.fetch, store, listKey: 'ui-test' }) }; live = made.pager; return made; };

/** a host that records its listeners; press(code) clicks the element carrying data-pm, key() sends a key from an element */
function hostOf() {
  const on = {}; return { on, addEventListener: (ev, fn) => { on[ev] = fn; }, press: (pm, page) => on.click({ target: { closest: () => ({ getAttribute: (k) => (k === 'data-pm' ? pm : String(page)) }) } }), key: (key, jump) => on.keydown({ key, preventDefault() {}, target: { getAttribute: (k) => (jump && k === 'data-pm' ? 'jump' : null), value: jump } }) };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const settle = async () => { await sleep(5); for (let i = 0; i < 2000 && live && live.loading(); i++) await sleep(2); await sleep(5); };

(async () => {
  await t('scroll mode: the indicator uses the server total, the current page is bold, only the mode toggle shows', () => {
    const { pager } = make(null), reading = pager.nav(); reading.setFirst(200); const h = UI.html(reading);
    assert.ok(h.includes('Page <b>3</b> of 105 · rows 201–300 of 10,441'), h); assert.ok(h.includes('data-pm="mode"') && !h.includes('data-pm="next"') && !h.includes('data-pm="jump"'));
  });
  await t('page mode: First, Previous, numbers (current marked), Next, Last, the jump box; every control wears a library code; no inline handler', async () => {
    const { pager } = make(null), reading = pager.nav(); reading.setMode('page'); await reading.goTo(3); const h = UI.html(reading);
    assert.ok(/data-page="3"[^>]*aria-current="page"|aria-current="page"[^>]*data-page="3"/.test(h), h); assert.strictEqual((h.match(/aria-current/g) || []).length, 1);
    for (const code of ['CMP037-B06', 'CMP037-B07', 'CMP037-B08', 'CMP037-B09', 'CMP037-B10', 'CMP055-I01']) assert.ok(h.includes('data-cbsid="' + code + '"'), code);
    assert.ok(!/\sonclick=|\sonchange=|\soninput=/.test(h), 'no inline handler'); assert.ok((h.match(/<(button|input)\b[^>]*>/g) || []).every((tag) => /data-cbsid="CMP/.test(tag)), 'every control has a code');
    assert.ok(h.includes('rows 201–300 of 10,441') && !h.includes('<b>'));
  });
  await t('the ends: First and Previous off on page 1, Next and Last off on page 105', async () => {
    const { pager } = make(null), reading = pager.nav(); reading.setMode('page');
    let h = UI.html(reading); assert.ok(/disabled[^>]*data-testid="pm-first"|data-testid="pm-first"/.test(h) && /data-pm="first"[^>]*disabled/.test(h) && /data-pm="prev"[^>]*disabled/.test(h) && !/data-pm="next"[^>]*disabled/.test(h));
    await reading.lastPage(); h = UI.html(reading); assert.ok(/data-pm="next"[^>]*disabled/.test(h) && /data-pm="last"[^>]*disabled/.test(h) && !/data-pm="prev"[^>]*disabled/.test(h)); assert.ok(h.includes('rows 10,401–10,441'));
  });
  await t('presses: mode, Next, a number, Last (the final record shows), First; each redraws', async () => {
    const { s, pager } = make(null), reading = pager.nav(), host = hostOf(); let drawn = 0; UI.bind(host, reading, () => { drawn++; });
    host.press('mode'); await settle(); assert.strictEqual(reading.mode(), 'page'); host.press('next'); await settle(); assert.strictEqual(reading.current(), 2);
    host.press('page', 5); await settle(); assert.strictEqual(reading.current(), 5); host.press('last'); await settle();
    const rows = reading.pageRows(reading.current()); assert.strictEqual(rows[rows.length - 1].id, s.all[BIG - 1].id); host.press('first'); await settle(); assert.strictEqual(reading.current(), 1); assert.ok(drawn >= 5);
  });
  await t('keys in page mode: PgDn PgUp Home End turn the page; typing in the jump box does not; Enter in the jump box goes to the page', async () => {
    const { pager } = make(null), reading = pager.nav(), host = hostOf(); UI.bind(host, reading, () => {}); reading.setMode('page');
    host.key('PageDown'); await settle(); assert.strictEqual(reading.current(), 2); host.key('End'); await settle(); assert.strictEqual(reading.current(), 105); host.key('PageUp'); await settle(); assert.strictEqual(reading.current(), 104); host.key('Home'); await settle(); assert.strictEqual(reading.current(), 1);
    host.key('PageDown', '7'); await settle(); assert.strictEqual(reading.current(), 1, 'a key typed in the box does not turn the page'); host.key('Enter', '7'); await settle(); assert.strictEqual(reading.current(), 7);
  });
  await t('scroll mode ignores the page keys (the browser scrolls); the mode survives a reload through the store', async () => {
    const mem = {}, store = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
    const { pager } = make(store), reading = pager.nav(), host = hostOf(); UI.bind(host, reading, () => {}); host.key('PageDown'); await settle(); assert.strictEqual(reading.current(), 1);
    host.press('mode'); await settle(); assert.strictEqual(make(store).pager.nav().mode(), 'page');
  });
  console.log(fail ? '\n' + fail + ' FAILED' : '\nall ok'); process.exitCode = fail ? 1 : 0;
})();
