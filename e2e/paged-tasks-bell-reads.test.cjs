'use strict';
// @type: unit
/**
 * paged-tasks-bell-reads.test.cjs — the work list reads every page, and the bell finds a note past the newest 200 (lanePagedCircle1214, PR 2, 14 Dec 2026). Run against stand-in servers.
 * WHY       cap-tasks.js asked one page of 100 and said "first 100 shown" with no way on; rail-bell-rows.js looked for a colleague's note only in the newest 200 notes.
 * HAND CASES work list: 250 rows, pages of 100 (100 + 100 + 50) → 250 distinct rows, pages 1,2,3 asked, counts of the FIRST reply kept; 100 rows → 1 ask; a truncated shop (no total) → 1 ask;
 *           a list of 6000 rows stops at 50 pages (5000 rows) and the total still says 6000 so the bar says "first 5000 shown".
 *           bell: the note sits on page 3 of 450 notes (200 a page) → found in 3 asks and the client opens; a note on no page → "removed" said after the last page; 10050 notes (51 pages) and
 *           the note on none of the first 50 → the "too far back" words, never "removed".
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * Run: node e2e/paged-tasks-bell-reads.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

/** the work list's reader (cap-tasks-read.js), run with a stand-in api */
const grab = /everyPage\(call, board\.view, LIMIT\)/.test(app('cap-tasks.js')) ? true : null; /* the screen's load goes through the read */
t('cap-tasks.js reads through CBTasksRead.everyPage', !!grab, null);
function workServer(n, opts) {
  const asked = [];
  const call = async (key, o) => {
    asked.push(o.query.page);
    const size = Number(o.query.limit), page = Number(o.query.page), rows = [];
    for (let i = (page - 1) * size; i < Math.min(n, page * size); i++) rows.push({ chit_id: 'C' + i });
    return (opts && opts.truncated) ? { rows, truncated: true, total: null, counts: null } : { view: 'tasks', page, rows, truncated: false, total: n, counts: { tasks: n, first: page === 1 } };
  };
  return { call, asked };
}
const pager = vm.createContext({ Promise, Object, Array, Number }); vm.runInContext(app('page-more.js'), pager);
pager.window = pager; pager.root = pager;
function reader(server) {
  const c = vm.createContext({ Promise, Object, Array, Number }); c.window = c; c.globalThis = c;
  vm.runInContext(app('page-more.js'), c); vm.runInContext(app('cap-tasks-read.js'), c);
  return () => c.CBTasksRead.everyPage(server.call, 'tasks', 100);
}
(async () => {
  for (const [n, asks] of grab ?  [[250, 3], [100, 1], [101, 2], [0, 1]] : []) {
    const s = workServer(n), got = await reader(s)();
    t(n + ' work rows: every one reachable, once', got.rows.length === n && new Set(got.rows.map((r) => r.chit_id)).size === n, got.rows.length);
    t(n + ' work rows: ' + asks + ' ask(s), pages in order', s.asked.length === asks && s.asked.every((p, i) => p === i + 1), s.asked);
    if (n === 250) t('counts are the first reply\'s, untouched', got.counts.first === true && got.total === 250, got.counts);
  }
  if (grab) { const s = workServer(150, { truncated: true }), got = await reader(s)(); t('a truncated shop (no total) is one page, said truncated', s.asked.length === 1 && got.truncated === true, s.asked); }
  if (grab) { const s = workServer(6000), got = await reader(s)(); t('6000 rows: stops at 50 pages, the total still says 6000', s.asked.length === 50 && got.rows.length === 5000 && got.total === 6000, [s.asked.length, got.rows.length]); }

  /** the bell: a firm's note reply finds its client in whichever page of the notes holds it */
  function bellRun(totalNotes, noteAt) {
    const asked = [], toasts = [], went = [];
    const WORDS = { noteGone: 'GONE', noteFar: 'FAR' };
    const bellKit = { BELL_WORDS: WORDS, bellText: (x) => x, call: async (opts, key, o) => {
      asked.push(o.query.page);
      const page = Number(o.query.page), flags = [];
      for (let i = (page - 1) * 200; i < Math.min(totalNotes, page * 200); i++) flags.push({ kind: 'note', subject_id: i === noteAt ? 'E1' : 'x' + i, subject_entity: 'CL' + i, label: 'n' + i });
      return { flags, total: totalNotes, page };
    } };
    const r = { CBBellKit: bellKit, toast: (m) => toasts.push(m), location: { assign: (u) => went.push(u) } };
    r.window = r; r.globalThis = r; const c = vm.createContext(r);
    vm.runInContext(app('rail-bell-rows.js'), c);
    const node = { closest: () => ({ getAttribute: (k) => (k === 'data-note-id' ? 'E1' : null) }) };
    bellKit.pressRow({}, {}, node, () => {});
    return new Promise((res) => setTimeout(() => res({ asked, toasts, went }), 50));
  }
  { const r = await bellRun(450, 430); t('the note on page 3 of 450: found in 3 asks, the client opens', r.asked.join() === '1,2,3' && r.went.length === 1 && /open=CL430/.test(r.went[0]) && !r.toasts.length, r); }
  { const r = await bellRun(450, -1); t('a note on no page: "removed" after the last page (3 asks)', r.asked.length === 3 && r.toasts.join() === 'GONE' && !r.went.length, r); }
  { const r = await bellRun(10050, -1); t('past 50 pages: the "too far back" words, never "removed"', r.asked.length === 50 && r.toasts.join() === 'FAR' && !r.went.length, r); }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
