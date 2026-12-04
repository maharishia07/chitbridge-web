/* tests/page-more.test.cjs: the ONE pager (public/app/page-more.js, REQ-1133b) walks a 250-row list correctly, 100 a page (lanePage, 2 Dec 2026).
 * HAND CASES: pages 1..3 hold 100/100/50; every row once, in the api's order, no gap or repeat at a boundary; the total is the server's 250 on every page; a page that repeats a row adds it once; a page that adds nothing ends the list;
 * a failed page says so and can be asked again; a ticked row stays ticked across pages and "Selected only" shows exactly the ticked set (each once, in order); reset() goes back to page 1; keepScroll puts the position back; nearEnd is true within one screen of the end.
 * Runs the real public/app/page-more.js in a vm. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let fail = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + e.message); } };
const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'page-more.js'), 'utf8'), ctx, { filename: 'page-more.js' });
const P = ctx.CBPageMore;
const ALL = []; for (let n = 1; n <= 250; n++) ALL.push({ id: 'R' + String(n).padStart(3, '0'), minor: 100 * n });
const SIZE = 100;
const serve = (log) => (page) => { log && log.push(page); return Promise.resolve({ rows: ALL.slice((page - 1) * SIZE, page * SIZE), total: ALL.length }); };
const make = (extra) => P.create(Object.assign({ keyOf: (r) => r.id, fetch: serve(), first: { rows: ALL.slice(0, SIZE), total: 250 } }, extra || {}));
const drain = async (pg) => { for (let guard = 0; guard < 10 && pg.hasMore(); guard++) await pg.more(); };
const sum = (rows) => rows.reduce((a, r) => a + r.minor, 0);
(async () => {
  await t('page 1 is the first 100 and more is promised', () => { const pg = make(); assert.strictEqual(pg.rows().length, 100); assert.ok(pg.hasMore()); assert.strictEqual(pg.total(), 250); });
  await t('every row exactly once, in order, across the two later pages (100 + 100 + 50)', async () => {
    const log = [], pg = make({ fetch: serve(log) }); await drain(pg);
    assert.deepStrictEqual(log, [2, 3]);
    assert.deepStrictEqual(pg.rows().map((r) => r.id), ALL.map((r) => r.id));
    assert.ok(!pg.hasMore()); assert.strictEqual(pg.total(), 250);
  });
  await t('the last page figure equals the unpaged figure (the total is the server\'s, the sum of rows matches)', async () => { const pg = make(); await drain(pg); assert.strictEqual(sum(pg.rows()), sum(ALL)); });
  await t('a page that repeats rows adds each once', async () => {
    const pg = make({ fetch: () => Promise.resolve({ rows: ALL.slice(90, 190), total: 250 }) }); const added = await pg.more();
    assert.strictEqual(added.length, 90); assert.strictEqual(new Set(pg.rows().map((r) => r.id)).size, pg.rows().length);
  });
  await t('a page that adds nothing ends the list: never asked again', async () => {
    let asked = 0; const pg = make({ fetch: () => { asked++; return Promise.resolve({ rows: [], total: 250 }); } });
    await pg.more(); assert.ok(!pg.hasMore()); await pg.more(); assert.strictEqual(asked, 1);
  });
  await t('a failed page is reported, nothing lost, and can be asked again', async () => {
    let ok = false; const pg = make({ fetch: (p) => (ok ? serve()(p) : Promise.reject(new Error('down'))) });
    await pg.more(); assert.ok(pg.failed()); assert.strictEqual(pg.rows().length, 100);
    ok = true; await pg.more(); assert.ok(!pg.failed()); assert.strictEqual(pg.rows().length, 200);
  });
  await t('two asks at once make one call', async () => { const log = [], pg = make({ fetch: serve(log) }); await Promise.all([pg.more(), pg.more()]); assert.deepStrictEqual(log, [2]); });
  await t('Selected only: ticks on page 1 and page 3 show alone, each once, in order, with the other pages gone from view', async () => {
    const pg = make(); pg.toggle(ALL[3]); pg.toggle(ALL[210]); pg.toggle(ALL[7]); await drain(pg);
    pg.toggle(ALL[7]); /* un-tick */ pg.selectedOnly(true);
    assert.deepStrictEqual(pg.visible().map((r) => r.id), [ALL[3].id, ALL[210].id]); assert.strictEqual(pg.selectedCount(), 2);
    pg.selectedOnly(false); assert.strictEqual(pg.visible().length, 250);
  });
  await t('the till shape: more + next (no total) pages by the cursor the answer gave, and stops when more is false (REQ-1133)', async () => {
    const asked = [], serveNext = (page, next) => { asked.push(next); const from = next == null ? 0 : Number(next); const rows = ALL.slice(from, from + SIZE); const end = from + SIZE; return Promise.resolve({ rows, more: end < ALL.length, next: end < ALL.length ? end : null }); };
    const pg = P.create({ keyOf: (r) => r.id, fetch: serveNext, first: { rows: ALL.slice(0, SIZE), more: true, next: SIZE } });
    assert.ok(pg.hasMore()); assert.strictEqual(pg.total(), 100);
    await drain(pg);
    assert.deepStrictEqual(asked, [100, 200]); assert.deepStrictEqual(pg.rows().map((r) => r.id), ALL.map((r) => r.id)); assert.ok(!pg.hasMore());
  });
  await t('a ticked row whose page is not loaded still shows under Selected only', () => {
    const pg = make(); pg.toggle(ALL[210]); pg.selectedOnly(true); assert.deepStrictEqual(pg.visible().map((r) => r.id), [ALL[210].id]);
  });
  await t('reset() goes back to page 1 (a new question) and keeps no old rows', async () => {
    const pg = make(); await drain(pg); pg.reset(); assert.strictEqual(pg.rows().length, 0); await pg.more(); assert.strictEqual(pg.rows()[0].id, 'R001');
  });
  await t('keepScroll puts the position back after a repaint that resets it', () => {
    const box = { scrollTop: 480 }; P.keepScroll(box, () => { box.scrollTop = 0; }); assert.strictEqual(box.scrollTop, 480);
  });
  await t('nearEnd: true within one screen of the end, false far above', () => {
    assert.ok(P.nearEnd({ scrollHeight: 5000, scrollTop: 4100, clientHeight: 500 })); assert.ok(!P.nearEnd({ scrollHeight: 5000, scrollTop: 100, clientHeight: 500 }));
  });
  console.log(fail ? '\n' + fail + ' FAILED' : '\nall ok'); process.exit(fail ? 1 : 0);
})();
