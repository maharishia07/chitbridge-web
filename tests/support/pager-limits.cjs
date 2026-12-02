/* tests/support/pager-limits.cjs: the LIMIT SUITE of the one shared pager (public/app/page-more.js, REQ-1133b). A screen that pages with CBPageMore enrols with ONE line:
 *     require('./support/pager-limits.cjs').enrol('suspense', { keyOf: (r) => r.entry_no, make: (seed) => CBPageMore.create({ ... fetch: seed.fetch, first: seed.first }), amountOf: (r) => r.amount_minor });
 * seed(n, pageSize) hands the screen a server with n rows: { fetch(page) → { rows, total }, first (page 1), all (the rows, in the server's order), filtered(f) }.
 * LIMITS: 0 rows · exactly 1 page · page + 1 row · 10,441 rows (tallytest's size; the auditor's 150 shops) · deep scroll then back to the top · a question change mid-scroll (no stale rows, a late old reply leaks nothing) · Selected only with ticks across pages · a slow network · a failed page (kept rows, retry) · the End key past the loaded rows.
 * METRICS per enrolled screen (printed; written to PAGER_LIMITS_OUT as JSON when set): reachable ÷ seeded · duplicates · gaps · totals match · ms to first rows · ms to the last record at 10k · scroll-back kept.
 * NOT MEASURED HERE (needs the browser proof on SIT): DOM rows kept at 10k, the space under the last record in px, the real throttled network, the error sentence the screen shows. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'app', 'page-more.js'), 'utf8'), ctx, { filename: 'page-more.js' });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'app', 'page-more-nav.js'), 'utf8'), ctx, { filename: 'page-more-nav.js' });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'app', 'page-more-ui.js'), 'utf8'), ctx, { filename: 'page-more-ui.js' });
const Pager = ctx.CBPageMore;
const SIZE = 100, BIG = 10441, results = [];

/** a stand-in server: rows R00001.., amount 100 × n, paged by ?page */
function seedOf(n, delay, filterFn) {
  const all = []; for (let i = 1; i <= n; i++) all.push({ id: 'R' + String(i).padStart(6, '0'), amount_minor: 100 * i, tag: i % 2 ? 'odd' : 'even' });
  const serve = (rows) => ({
    all: rows,
    first: { rows: rows.slice(0, SIZE), total: rows.length },
    fetch: (page) => new Promise((resolve) => setTimeout(() => resolve({ rows: rows.slice((page - 1) * SIZE, page * SIZE), total: rows.length }), delay || 0)),
    filtered: (tag) => serve(rows.filter((r) => r.tag === tag)),
  });
  return serve(filterFn ? all.filter(filterFn) : all);
}
const sum = (rows) => rows.reduce((a, r) => a + r.amount_minor, 0);

async function enrol(name, screen) {
  const metrics = { screen: name }; let failed = 0;
  const t = async (label, fn) => { try { await fn(); console.log('  ok   [' + name + '] ' + label); } catch (e) { failed++; console.log('  FAIL [' + name + '] ' + label + '\n         ' + e.message); } };
  const build = (server) => screen.make(Object.assign({}, server, { keyOf: screen.keyOf }));
  const ids = (rows) => rows.map(screen.keyOf);

  await t('0 rows: nothing to draw, no more promised, no spinner left (loading() false)', () => { const p = build(seedOf(0)); assert.deepStrictEqual([p.rows().length, p.hasMore(), p.loading(), p.total()], [0, false, false, 0]); });
  await t('exactly 1 page: all there, no next page asked', async () => { let asked = 0; const s = seedOf(SIZE); const p = build(Object.assign({}, s, { fetch: (pg) => { asked++; return s.fetch(pg); } })); await p.more(); assert.ok(!p.hasMore() && p.rows().length === SIZE && asked === 0); });
  await t('page + 1 row: the extra row is reachable once on page 2', async () => { const p = build(seedOf(SIZE + 1)); assert.ok(p.hasMore()); const added = await p.more(); assert.deepStrictEqual([added.length, p.rows().length, p.hasMore()], [1, SIZE + 1, false]); });

  await t('10,441 rows: every row reachable once, in order, totals match the unpaged figure', async () => {
    const s = seedOf(BIG), p = build(s), t0 = Date.now(); const firstMs = Date.now() - t0; await p.all(); const lastMs = Date.now() - t0;
    const got = ids(p.rows()), want = ids(s.all), seen = new Set(got);
    metrics.seeded = BIG; metrics.reachable = got.length; metrics.reachable_pct = Math.round((1000 * got.length) / BIG) / 10; metrics.duplicates = got.length - seen.size; metrics.gaps = want.filter((k) => !seen.has(k)).length;
    metrics.totals_match = !!screen.amountOf ? sum(p.rows()) === sum(s.all) : null; metrics.ms_first_rows = firstMs; metrics.ms_last_record = lastMs;
    assert.deepStrictEqual([metrics.reachable_pct, metrics.duplicates, metrics.gaps], [100, 0, 0]); assert.deepStrictEqual(got, want); assert.strictEqual(p.total(), BIG); if (screen.amountOf) assert.ok(metrics.totals_match);
  });
  await t('deep scroll to the last record and back: the position is kept across the repaint', async () => {
    const p = build(seedOf(1000)); await p.all(); const box = { scrollTop: 0, scrollHeight: 50000, clientHeight: 500 };
    box.scrollTop = 49500; assert.ok(Pager.nearEnd(box)); Pager.keepScroll(box, () => { box.scrollTop = 0; }); metrics.scroll_back_kept = box.scrollTop === 49500;
    box.scrollTop = 0; assert.ok(!Pager.nearEnd(box)); assert.ok(metrics.scroll_back_kept); assert.strictEqual(p.rows()[999] && screen.keyOf(p.rows()[999]), screen.keyOf(seedOf(1000).all[999]));
  });
  await t('a scroll near the end asks the next page once, even if the scroll event fires many times', async () => {
    const s = seedOf(1000, 15); let asked = 0; const p = build(Object.assign({}, s, { fetch: (pg) => { asked++; return s.fetch(pg); } })); let handler; const drawn = [];
    p.watch({ addEventListener: (ev, fn) => { handler = fn; }, scrollHeight: 1000, scrollTop: 800, clientHeight: 500 }, (added) => drawn.push(...added));
    for (let i = 0; i < 5; i++) handler(); await new Promise((r) => setTimeout(r, 60)); assert.strictEqual(asked, 1); assert.strictEqual(drawn.length, SIZE);
  });
  await t('a question change mid-scroll goes back to page 1: no stale rows, and a late reply of the old question leaks nothing', async () => {
    const s = seedOf(1000, 20), p = build(s); const late = p.more(); const odd = s.filtered('odd'); p.reset(odd.first); await late;
    assert.deepStrictEqual(ids(p.rows()), ids(odd.first.rows)); assert.ok(p.rows().every((r) => r.tag === 'odd'));
  });
  await t('Selected only: ticks spread across pages show alone, once each, even for pages not loaded', async () => {
    const s = seedOf(1000), p = build(s); [s.all[2], s.all[150], s.all[777]].forEach((r) => p.toggle(r)); p.selectedOnly(true);
    assert.deepStrictEqual(ids(p.visible()), ids([s.all[2], s.all[150], s.all[777]]).sort((a, b) => (ids(s.all).indexOf(a) - ids(s.all).indexOf(b)))); await p.all();
    assert.deepStrictEqual(ids(p.visible()), ids([s.all[2], s.all[150], s.all[777]])); assert.strictEqual(p.selectedCount(), 3); p.selectedOnly(false); assert.strictEqual(p.visible().length, 1000);
  });
  await t('a slow network: the pages arrive in order, one at a time', async () => { const s = seedOf(450, 30), p = build(s); const t0 = Date.now(); await p.all(); assert.ok(Date.now() - t0 >= 90); assert.deepStrictEqual(ids(p.rows()), ids(s.all)); });
  await t('a failed page: the rows read stay, the failure is reported (failed()), a retry gets the page', async () => {
    const s = seedOf(300); let down = true; const p = build(Object.assign({}, s, { fetch: (pg) => (down ? Promise.reject(new Error('down')) : s.fetch(pg)) }));
    await p.more(); assert.ok(p.failed()); assert.strictEqual(p.rows().length, SIZE); assert.ok(p.hasMore()); down = false; await p.more(); assert.ok(!p.failed()); assert.strictEqual(p.rows().length, 200);
  });
  await t('the End key past the loaded rows: every page is fetched, no invisible fence (all())', async () => { const s = seedOf(999), p = build(s); const added = await p.all(); assert.strictEqual(added.length, 999 - SIZE); assert.ok(!p.hasMore()); });


  await t('both modes: the indicator uses the server total, and the highlighted page is right at page boundaries (rows 1, 100, 101, 10441)', async () => {
    const s = seedOf(BIG), p = build(s), nav = p.nav();
    const at = (i) => { nav.setFirst(i); return nav.current(); };
    assert.deepStrictEqual([at(0), at(99), at(100), at(BIG - 1)], [1, 1, 2, 105]); assert.strictEqual(nav.pages(), 105);
    nav.setFirst(200); assert.strictEqual(nav.indicator().text, 'Page 3 of 105 · rows 201–300 of 10,441'); assert.ok(nav.buttons().includes(3) && nav.buttons()[0] === 1 && nav.buttons().slice(-1)[0] === 105);
    nav.setFirst(BIG - 1); assert.strictEqual(nav.indicator().text, 'Page 105 of 105 · rows 10,401–10,441 of 10,441');
  });
  await t('page by page: Last shows the final record, First the first, Next/Prev turn one page, a jump goes to the page', async () => {
    const s = seedOf(BIG), p = build(s), nav = p.nav(); nav.setMode('page');
    const last = await nav.lastPage(); assert.strictEqual(screen.keyOf(last[last.length - 1]), screen.keyOf(s.all[BIG - 1])); assert.strictEqual(last.length, 41); assert.strictEqual(nav.current(), 105);
    const top = await nav.firstPage(); assert.strictEqual(screen.keyOf(top[0]), screen.keyOf(s.all[0])); assert.strictEqual(nav.current(), 1);
    await nav.next(); assert.strictEqual(nav.current(), 2); await nav.prev(); assert.strictEqual(nav.current(), 1);
    const jump = await nav.goTo(7); assert.strictEqual(screen.keyOf(jump[0]), screen.keyOf(s.all[600])); assert.strictEqual((await nav.goTo(9999)).length, 41); assert.strictEqual((await nav.goTo(-4))[0].id === undefined, false);
  });
  await t('PgUp PgDn Home End in page mode turn the page; in scroll mode End reaches every row', async () => {
    const s = seedOf(450), p = build(s), nav = p.nav(); nav.setMode('page');
    await nav.key('PageDown'); assert.strictEqual(nav.current(), 2); await nav.key('End'); assert.strictEqual(nav.current(), 5); await nav.key('PageUp'); assert.strictEqual(nav.current(), 4); await nav.key('Home'); assert.strictEqual(nav.current(), 1);
    nav.setMode('scroll'); await nav.key('End'); assert.strictEqual(p.rows().length, 450);
  });
  await t('switching mode keeps the first visible row; the choice is remembered per list (scroll by default)', async () => {
    const mem = {}, store = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = v; } };
    const s = seedOf(1000), p = Pager.create({ keyOf: screen.keyOf, first: s.first, fetch: s.fetch, store, listKey: name }), nav = p.nav();
    assert.strictEqual(nav.mode(), 'scroll'); await nav.goTo(4); nav.setFirst(345); const before = nav.first();
    const switched = nav.setMode('page'); assert.deepStrictEqual([switched.mode, switched.first, nav.current()], ['page', before, 4]); assert.strictEqual(mem['cbpm:' + name], 'page');
    assert.strictEqual(nav.setMode('scroll').first, 345); const again = Pager.create({ keyOf: screen.keyOf, first: s.first, fetch: s.fetch, store, listKey: name }); assert.strictEqual(again.nav().mode(), 'scroll');
    nav.setMode('page'); assert.strictEqual(Pager.create({ keyOf: screen.keyOf, first: s.first, fetch: s.fetch, store, listKey: name }).nav().mode(), 'page');
  });
  await t('Selected only works in both modes over the same ticks', async () => {
    const s = seedOf(1000), p = build(s), nav = p.nav(); [s.all[5], s.all[505]].forEach((r) => p.toggle(r)); p.selectedOnly(true);
    for (const m of ['scroll', 'page']) { nav.setMode(m); assert.deepStrictEqual(ids(p.visible()), ids([s.all[5], s.all[505]])); }
  });

  metrics.pass = failed === 0; results.push(metrics);
  console.log('  metrics [' + name + '] ' + JSON.stringify(metrics));
  if (process.env.PAGER_LIMITS_OUT) fs.writeFileSync(process.env.PAGER_LIMITS_OUT, JSON.stringify(results, null, 1));
  if (failed) process.exitCode = 1;
  return metrics;
}
module.exports = { enrol, seedOf, Pager, UI: ctx.CBPageUI };
