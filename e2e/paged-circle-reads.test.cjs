'use strict';
// @type: unit
/**
 * paged-circle-reads.test.cjs — the auditor-circle lists that used to ask ONE page now reach every row (lanePagedCircle1214, 14 Dec 2026). Every fix is RUN against a stand-in server; none is a source pin only.
 * WHY       the paid-sales picker of a bank refund asked limit 50 and stopped; the adviser's Who owes whom asked no page and showed the first 100 parties; the "Who looked" log and the focus popup were cut without a word.
 * HAND CASES 230 paid sales (pages of 100: 100 + 100 + 30) → 230 distinct refs in 3 asks, page 1,2,3 asked; 101 → 2 asks; 100 or 50 → 1 ask; 0 → none; a total that disagrees with the rows read twice → refused LIST_MOVED, never a half list.
 *           Who owes whom: 450 parties, 200 a page by cursor → 450 rows, 3 asks, the FIRST reply's totals kept untouched (never re-added), asOf carried to every page; a moved list → LIST_MOVED; other reports → one ask.
 *           Who looked: 100 looks asked, 100 back → cut said; 99 back → not said. Focus popup: 50 lines of a ledger with total 120 → "The newest 50 of 120"; 50 of 50 → nothing; no lines → nothing.
 *           ratchet: one file with a paged call and an unpaged one → only the unpaged call is raised; a `paged-ok:` mark exempts it.
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/paged-reads
 * Run: node e2e/paged-circle-reads.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os');
const appFile = (f) => path.join(__dirname, '..', 'public', 'app', f);
const app = (f) => fs.readFileSync(appFile(f), 'utf8');
const ctx = { console, setTimeout, Promise }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(require('../tests/said-kit.cjs').SAID, ctx);
ctx.esc = (x) => String(x); ctx.txf = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k]); ctx.tx = (x) => x;
for (const f of ['page-more.js', 'cap-bank-post.js', 'books-grant-reports.js', 'books-grant-visits.js']) vm.runInContext(app(f), ctx, { filename: f });
vm.runInContext(app('cap-books-focus.js').split('  helpers(wire);')[0] + '})(globalThis);', ctx, { filename: 'cap-books-focus.js' }); /* the ledger-note helper only: the popup wiring needs a page */
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

/** a stand-in books api for one customer's paid sales: page + total + limit, no cursor, like GET /books/party/:id/bills */
function billsServer(n, lie) {
  const asked = [];
  const api = async (key, o) => {
    asked.push(o.query.page);
    const limit = Number(o.query.limit), page = Number(o.query.page || 1), from = (page - 1) * limit, bills = [];
    for (let i = from; i < Math.min(n, from + limit); i++) bills.push({ ref: 'S' + i, bill_no: 'INV-' + i, amount_minor: 100 + i });
    return { bills, total: lie ? n + 5 : n, page, limit };
  };
  return { api, asked };
}
/** a stand-in for GET /books/dues: parties by keyset cursor, the totals of the WHOLE set on every reply */
function duesServer(n, lie) {
  const asked = [], parties = Array.from({ length: n }, (_, i) => ({ party_id: 'P' + String(i).padStart(5, '0'), balance_minor: 1000 + i }));
  const totals = { customers_minor: parties.reduce((a, p) => a + p.balance_minor, 0) };
  const run = async (query) => {
    asked.push(Object.assign({}, query));
    const size = Number(query.limit || 100), from = query.after ? Number(query.after) : 0, rows = parties.slice(from, from + size);
    return { asOf: '2026-12-14', parties: rows, total: lie ? n + 3 : n, totals, next: from + size < n ? String(from + size) : null };
  };
  return { run, asked, totals };
}
(async () => {
  for (const [n, asks] of [[230, 3], [101, 2], [100, 1], [50, 1], [0, 1]]) {
    const s = billsServer(n), sales = await ctx.CBBankPost.adapter({ api: s.api }).paidSales('P1');
    t(n + ' paid sales: every one reachable, once', sales.length === n && new Set(sales.map((x) => x.ref)).size === n, sales.length);
    t(n + ' paid sales: ' + asks + ' ask(s), pages in order', s.asked.length === asks && s.asked.every((p, i) => p === i + 1), s.asked);
  }
  let refused = null; try { await ctx.CBBankPost.adapter({ api: billsServer(230, true).api }).paidSales('P1'); } catch (failure) { refused = failure; }
  t('a list whose total disagrees with the rows is refused LIST_MOVED, never half shown', !!refused && refused.code === 'LIST_MOVED', refused && refused.code);

  const kit = ctx.CBBooksGrantKit; kit.viewState = { period: { from: '2026-07-01', to: '2027-06-30' }, day: '', since: null }; /* the screen's own state: the period in force */
  const dues = { k: 'dues', ep: 'readDues', day: 'asOf', more: { control: '1' } };
  const d = duesServer(450), got = await kit.readReport(dues, d.run);
  t('Who owes whom: 450 parties, all reachable, once', got.parties.length === 450 && new Set(got.parties.map((p) => p.party_id)).size === 450, got.parties.length);
  t('Who owes whom: 3 asks of 200, the control flag rides on every ask', d.asked.length === 3 && d.asked.every((q) => q.control === '1' && Number(q.limit) === 200), d.asked);
  t('Who owes whom: totals are the server\'s whole-set figure, not re-added', got.totals.customers_minor === d.totals.customers_minor && got.total === 450, got.totals);
  t('Who owes whom: asOf is repeated on the later pages', d.asked.slice(1).every((q) => q.asOf === '2026-12-14'), d.asked);
  let moved = null; try { await kit.readReport(dues, duesServer(450, true).run); } catch (failure) { moved = failure; }
  t('Who owes whom: a moved list is refused LIST_MOVED (status 409)', !!moved && moved.code === 'LIST_MOVED' && moved.status === 409, moved && moved.code);
  const other = []; await kit.readReport({ k: 'periods', ep: 'readPeriods', day: null }, async (q) => { other.push(q); return { periods: [] }; });
  t('another report is ONE ask', other.length === 1, other);

  const visits = ctx.CBBooksGrantVisits;
  t('Who looked: a full page of looks says it may be cut', visits.cutOf({ looks: new Array(100).fill({}) }, 100) === true);
  t('Who looked: 99 looks is the whole log', visits.cutOf({ looks: new Array(99).fill({}) }, 100) === false);
  { /* the drawing: a stand-in page holding the notes drawn above the list */
    const notes = [];
    ctx.document = { querySelector: () => notes.length ? { remove: () => { notes.length = 0; } } : null };
    const host = { insertAdjacentHTML: (where, html) => notes.push({ where, html }) };
    visits.paintCut(host, true); t('paintCut: cut → the note is drawn once, above the list, with its test id', notes.length === 1 && notes[0].where === 'beforebegin' && /data-testid="bg-looks-cut"/.test(notes[0].html), notes);
    visits.paintCut(host, true); t('paintCut: called again while cut → still ONE note, never two', notes.length === 1, notes.length);
    visits.paintCut(host, false); t('paintCut: called again not cut → the old note is removed', notes.length === 0, notes.length);
    visits.paintCut(host, false); t('paintCut: not cut and nothing drawn → nothing drawn', notes.length === 0, notes.length);
  }
  { const panel = {}; visits.keep(panel, { looks: new Array(visits.ASKED).fill({}) }); t('Who looked: the panel keeps the cut flag of a full page of ASKED looks', visits.ASKED === 100 && panel.looksCut === true, panel); }
  const note = ctx.CBFocusLedger.cutNote;
  t('focus popup: 50 of 120 says so, with the server\'s total', /The newest 50 of 120/.test(note({ lines: new Array(50).fill({}), total: 120 })) && /focus-ledger-cut/.test(note({ lines: new Array(50).fill({}), total: 120 })));
  t('focus popup: 50 of 50 and no lines say nothing', note({ lines: new Array(50).fill({}), total: 50 }) === '' && note({ lines: [], total: 9 }) === '' && note({}) === '');

  const tool = require('../tools/paged-reads-web.cjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'circle-'));
  fs.mkdirSync(path.join(dir, 'public', 'app'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'public', 'app', 'cap-books-x.js'), ['a', 'b', 'c', 'd', 'e', 'f'].join('\n'));
  const screen = (calls) => ({ screens: [{ file: 'public/app/cap-books-x.js', calls }] });
  const call = (line, follows) => ({ line, route: 'GET /api/books/loans', unasked: 'default', asks_page: false, follows });
  t('ratchet: the unpaged call of a file with a paged one is raised, the paged one is not', JSON.stringify(tool.circleOnePage(screen([call(1, true), call(4, false)]), dir)) === '["public/app/cap-books-x.js|GET /api/books/loans"]' && tool.circleOnePage(screen([call(1, true)]), dir).length === 0);
  fs.writeFileSync(path.join(dir, 'public', 'app', 'cap-books-x.js'), ['a', 'b', 'c // paged-ok: one row is wanted', 'd'].join('\n'));
  t('ratchet: a paged-ok mark exempts that call', tool.circleOnePage(screen([call(3, false)]), dir).length === 0);
  t('ratchet: a circle call not in the list fails the check', tool.checkRatchet({ whole_range: 0, whole_range_calls: 0, whole_range_files: [] }, ['public/app/cap-books-x.js|GET /api/books/loans']).length >= 1);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('  FAIL crashed ' + e.stack); process.exit(1); });
