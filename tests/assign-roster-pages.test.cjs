/* tests/assign-roster-pages.test.cjs — PG-3: the Assign popover's people list (GET /api/actors) reads EVERY page, so a firm with more than 200 people never loses one.
 * Pure: a fake window and a fake fetch that serves 450 actors by ?page=&limit= (the api's total · page · limit envelope); the page loop is CBList.every (list-ctl.js, the one follower), here stood in by its documented contract.
 * HAND-COMPUTED  450 actors, 200 a page → 3 requests (pages 1, 2, 3 = 200 + 200 + 50); every 3rd actor is assignable (job_assignable) → 150 people on the roster; the first answer's `suggested` rides to every row (actor-7 is the suggested one).
 * REAL: assign-bar.js is loaded as shipped. Run: node tests/assign-roster-pages.test.cjs */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'assign-bar.js'), 'utf8').replace(/\}\)\(typeof window[^\n]*$/, '})(window);');
let ok = 0;
const check = (what, fn) => Promise.resolve(fn()).then(() => { ok++; console.log('  ok   ' + what); });
const ACTORS = Array.from({ length: 450 }, (_, i) => ({ id: 'actor-' + i, display_name: 'Person ' + i, job_assignable: i % 3 === 0, open_load: i }));
function build(serve) {
  const urls = [];
  const win = {
    esc: (s) => String(s), tx: (s) => s, Promise, setTimeout, clearTimeout, location: { hostname: 'localhost', origin: 'http://localhost' },
    localStorage: { getItem: (k) => (k === 'cb_sess' ? JSON.stringify({ actor_id: 'actor-0', token: 't' }) : null) },
    CBList: { reset() {}, every(fetchPage, key) { const all = []; const step = (page) => Promise.resolve(fetchPage(page)).then((reply) => { const rows = (reply && reply[key]) || []; all.push(...rows); return rows.length && reply.total != null && all.length < reply.total && page < 200 ? step(page + 1) : all; }); return step(1); } },
    fetch(url) { urls.push(url); return Promise.resolve(serve(url)); }
  };
  new Function('window', src)(win);
  return { win, urls };
}
const answer = (url) => {
  const q = new URL(url, 'http://x').searchParams, page = Number(q.get('page') || 1), limit = Number(q.get('limit') || 450);
  const rows = ACTORS.slice((page - 1) * limit, page * limit);
  return { ok: true, status: 200, json: () => Promise.resolve({ actors: rows, total: ACTORS.length, page, limit, suggested: 'actor-7', may_assign: true }) };
};
(async () => {
  const a = build(answer);
  await check('450 people are read in three pages of 200, never one unpaged read', async () => {
    const list = await a.win.CBAssign.roster();
    assert.strictEqual(a.urls.length, 3);
    assert.ok(a.urls.every((u) => /[?&]limit=200(&|$)/.test(u) && /[?&]page=\d/.test(u)), a.urls.join(' '));
    assert.strictEqual(list.length, 150, 'every 3rd person is assignable');
  });
  await check('a person on the last page (actor-447) is on the roster', async () => {
    const list = await a.win.CBAssign.roster();
    assert.ok(list.some((p) => p.id === 'actor-447'));
  });
  const b = build((url) => (/page=2/.test(url) ? { ok: false, status: 500, json: () => Promise.resolve({ detail: 'Could not read the people.' }) } : answer(url)));
  await check('a page that fails gives no half roster: an empty list, never 200 people', async () => {
    const list = await b.win.CBAssign.roster();
    assert.strictEqual(list.length, 0);
  });
  await check('the source asks CBList.every (the one follower), no page loop of its own', () => {
    assert.ok(/CBList\.every\(/.test(src) && !/page\s*\+\+/.test(src));
  });
  console.log(ok + ' checks');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
