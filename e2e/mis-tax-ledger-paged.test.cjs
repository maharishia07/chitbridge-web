'use strict';
// @type: unit
/**
 * mis-tax-ledger-paged.test.cjs — the MIS Tax band reads EVERY row of the month's tax ledger, and says so when it cannot (lanePagedCircle1214, 14 Dec 2026, ACC-291).
 * WHY       GET /api/tax/ledger is about to page its `rows` (200 a page; output, itc, net and count stay the WHOLE month's). cap-admin.js misTaxRead asked once and listed the first 200 with no word.
 * HAND CASES the new answer, 201 rows: page 1 holds 200, page 2 holds 1 → 201 rows joined, 2 asks (page 1 names no page, page 2 names page 2), the totals of the FIRST answer untouched, not cut.
 *           today's answer, 201 rows all in the first read → ONE ask, 201 rows. 5 rows → one ask. 0 rows → one ask. 450 rows → 3 asks, 450 rows.
 *           an api that stops answering rows before the count (page 2 empty) → the rows held and `cut` true; the band then says "Showing 200 of 450 chits"; a whole month draws no such sentence.
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      14-accounting/mis-tax-band
 * Run: node e2e/mis-tax-ledger-paged.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

/** misTaxRead and _misTaxRows lifted from cap-admin.js (the page is one big script; these are the functions themselves, run with a stand-in api) */
const source = app('cap-admin.js');
const grab = (re) => { const m = source.match(re); return m ? m[0] : null; };
const readSrc = grab(/async function misTaxRead\(month\) \{[\s\S]*?\n\}\n/), rowsSrc = grab(/function _misTaxRows\(ledger\) \{[\s\S]*?\n\}\n/);
t('cap-admin.js has misTaxRead and _misTaxRows', !!readSrc && !!rowsSrc, [!!readSrc, !!rowsSrc]);

/** a stand-in tax ledger: n rows; pageSize 200 = the new answer, 0 = today's (all rows at once); stopAt = rows past it never come */
function ledgerServer(n, pageSize, stopAt, mode) {
  const asked = [];
  const api = async (key, o) => {
    asked.push(o.query.page || null);
    const page = mode === 'ignore' ? 1 : Number(o.query.page || 1), size = pageSize || n || 1, from = (page - 1) * size, to = Math.min(n, from + size, stopAt == null ? n : stopAt);
    const rows = []; for (let i = from; i < to; i++) rows.push({ chit_id: 'c' + i, subject: 'Sale ' + i, side: 'output', heads: { tax: 100 + i, taxable: 1000 }, provisional: false });
    const reply = { month: o.query.month, output: n * 100, itc: 0, net: n * 100, count: n, rows };
    if (mode === 'next') reply.next = to < n && to > from ? page + 1 : null;
    return reply;
  };
  return { api, asked };
}
function reader(server) {
  const c = vm.createContext({ Promise, Object, Array, Number, String, esc: String, tx: (x) => x, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => v[k]), inr: String, escJs: String, api: server.api });
  c.window = c; c.globalThis = c; vm.runInContext(app('page-more.js'), c);
  vm.runInContext('CBPageMore = window.CBPageMore;' + (readSrc || '') + (rowsSrc || '') + ';this.misTaxRead = misTaxRead; this.misTaxRows = _misTaxRows;', c);
  return c;
}
(async () => {
  if (!readSrc || !rowsSrc) { console.log('0 passed, 1 failed'); process.exit(1); }
  for (const [n, size, asks] of [[201, 200, 2], [201, 0, 1], [450, 200, 3], [5, 200, 1], [0, 200, 1]]) {
    const s = ledgerServer(n, size), c = reader(s), L = await c.misTaxRead('2026-11');
    t(n + ' rows (' + (size ? 'paged by ' + size : "today's api") + '): every row reachable, once', (L.rows || []).length === n && new Set((L.rows || []).map((r) => r.chit_id)).size === n && !L.error, [(L.rows || []).length, L.error]);
    t(n + ' rows: ' + asks + ' ask(s), the first names no page, then 2, 3', s.asked.length === asks && s.asked[0] === null && s.asked.slice(1).every((p, i) => p === i + 2), s.asked);
    t(n + ' rows: the totals are the first answer\'s, the month is not cut', L.count === n && L.net === n * 100 && L.cut === false, [L.count, L.net, L.cut]);
    t(n + ' rows: a whole month draws no "Showing N of M" sentence', !/mis-tax-cut/.test(c.misTaxRows(L)), null);
  }
  { const s = ledgerServer(450, 200, 200), c = reader(s), L = await c.misTaxRead('2026-11'), html = c.misTaxRows(L);
    t('an api that stops at 200 of 450: the 200 held and the month cut', L.rows.length === 200 && L.cut === true, [L.rows.length, L.cut]);
    t('a cut month says "Showing 200 of 450 chits"', /data-testid="mis-tax-cut"/.test(html) && /Showing 200 of 450 chits/.test(html), html.slice(-200)); }
  { const s = ledgerServer(450, 200, null, 'next'), c = reader(s), L = await c.misTaxRead('2026-11');
    t('an api that names `next`: 450 rows, 3 asks, stops on next null', L.rows.length === 450 && s.asked.length === 3 && L.cut === false, [L.rows.length, s.asked]); }
  { const s = ledgerServer(450, 200, null, 'ignore'), c = reader(s), L = await c.misTaxRead('2026-11');
    t('an api that ignores page and repeats rows: no doubled rows, the month is cut', L.rows.length === 200 && new Set(L.rows.map((r) => r.chit_id)).size === L.rows.length && L.cut === true && s.asked.length <= 2, [L.rows.length, L.cut, s.asked]); }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
