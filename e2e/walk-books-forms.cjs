#!/usr/bin/env node
/**
 * e2e/walk-books-forms.cjs — THE NEW FORMS OF THE BOOKS PAGES, WALKED with the switch ON (cb_books_form = head,plchart,ledgerwin,bas,bs,daybook,ledgerpick,findings).
 * The owner sees these forms every day and no other walk sets the key, so without this walk they are proven nowhere.
 *
 * OWNS      seven pages (How we are doing, Day book, Ledgers, Trial balance, Profit and loss, Balance sheet, BAS) × two seats (owner, the adviser firm acting) × two widths
 *           (1138×640 and 390×844): the page paints with ITS NEW FORM's own mark, one figure worked out by hand is on it, no text is cut, nothing scrolls sideways, no page error.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · the PR's CI walk
 * OWNER     cb-qa
 * CARD      14-accounting/books
 * Which api: a STAND-IN answering in the page with the builders of lib/books-api.cjs; a route with no builder here answers with the contract's own example (lib/contract.cjs).
 *   node e2e/walk-books-forms.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
/* FORM_OFF=<part> switches one form off: every step that proves that form must then be red. A mark that stays green is no mark. */
const PARTS = ['head', 'plchart', 'ledgerwin', 'bas', 'bs', 'daybook', 'ledgerpick', 'findings'].filter((part) => part !== process.env.FORM_OFF).join(',');
const WIDTHS = [{ width: 1138, height: 640 }, { width: 390, height: 844 }];
const STORE = 'a0000000-0000-4000-8000-000000000001', GRANT = 'c0000000-0000-4000-8000-000000000001';
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };
const acct = (code, name, nature, role, parent) => ({ account_id: '00000000-0000-4000-8000-' + String(code).padStart(12, '0'), code, name, is_group: false, tally_group: name, nature, role, parent_code: parent, active: true });
const CHART = { accounts: [acct('1400', 'Cash on hand', 'asset', 'cash', 'G1'), acct('4000', 'Sales', 'income', 'sales', 'G4'), acct('6010', 'Rent', 'expense', 'rent', 'G6')] };
/* HAND FIGURES. Profit: 195,000.00 income - 115,715.02 expense = 79,284.98. Net assets: 140,610.05 - 14,009.72 = 126,600.33. Trial balance: 140,610.05 each side.
 * One sale of 1,234.50 in the day book and on the Cash ledger (opening 0, so it closes at 1,234.50). To collect: 1,180.00. BAS G1: 11,000 minor = 110.00. */
const L = (code, name, m, prior, share) => ({ code, name, role: 'x', amount_minor: m, prior_minor: prior, change_bp: 2500, share_bp: share, prior_share_bp: null });
const PL = {
  currency: 'AUD', from: '2026-07-01', to: '2026-11-16', income: [], expense: [], total_income_minor: 19500000, total_expense_minor: 11571502, profit_minor: 7928498, profit_share_bp: 4066, total_income_share_bp: 10000, total_expense_share_bp: 5934,
  period: { preset: 'ytd', step: 0, can_next: false, from: '2026-07-01', to: '2026-11-16' }, presets: [{ id: 'ytd', label: 'This year to date' }],
  compare: { how: 'year', from: '2025-07-01', to: '2025-11-16', total_income_minor: 15600000, total_expense_minor: 9000000, profit_minor: 6600000, income_change_bp: 2500, expense_change_bp: 2857, profit_change_bp: 2013 },
  by_line: { income: [{ line: 'revenue', label: 'Revenue', side: 'income', amount_minor: 19500000, prior_minor: 15600000, change_bp: 2500, share_bp: 10000, accounts: [L('4000', 'Sales', 19500000, 15600000, 10000)] }],
    expense: [{ line: 'other', label: 'Other expenses', side: 'expense', amount_minor: 11571502, prior_minor: 9000000, change_bp: 2857, share_bp: 5934, accounts: [L('6010', 'Rent', 11571502, 9000000, 5934)] }] }
};
/* the same profit by month, as the API answers ?by=month: 30,000.00 (July) + 12,345.00 (August) + 36,939.98 (September) = 79,284.98; income 195,000.00 and expense 115,715.02 as the year says */
const column = (from, to, income, expense) => ({ from, to, total_income_minor: income, total_expense_minor: expense, profit_minor: income - expense });
function byMonth() {
  const out = JSON.parse(JSON.stringify(PL)); Object.assign(out, { by: 'month', compare: null, columns: [column('2026-07-01', '2026-07-31', 6500000, 3500000), column('2026-08-01', '2026-08-31', 6000000, 4765500), column('2026-09-01', '2026-09-30', 7000000, 3306002)] });
  out.by_line.income[0].accounts[0].columns_minor = [6500000, 6000000, 7000000]; out.by_line.income[0].columns_minor = [6500000, 6000000, 7000000];
  out.by_line.expense[0].accounts[0].columns_minor = [3500000, 4765500, 3306002]; out.by_line.expense[0].columns_minor = [3500000, 4765500, 3306002];
  return out;
}
const item = (code, name, m, group, gname) => ({ code, name, role: 'x', amount_minor: m, prior_month_minor: m, prior_year_minor: m, group: { code: group, name: gname } });
const grp = (code, name, m) => ({ code, name, amount_minor: m, prior_month_minor: m, prior_year_minor: m });
const BS = {
  currency: 'AUD', asOf: '2026-11-16', fy_from: '2026-07-01', as_at: { kind: 'today', step: 0, as_at: '2026-11-16', can_next: false },
  assets: [item('1400', 'Cash on hand', 14061005, 'G1', 'Current Assets')], total_assets_minor: 14061005, liabilities: [item('2200', 'GST payable to the ATO', 1400972, 'G2', 'Current Liabilities')], equity: [item('3000', 'Owners capital', 12660033, 'G3', 'Equity')],
  total_liabilities_minor: 1400972, total_equity_minor: 12660033, total_liab_equity_minor: 14061005, profit_to_date_minor: 0, net_assets_minor: 12660033, net_assets_ok: true, groups_ok: true, balanced: true,
  groups: { assets: [grp('G1', 'Current Assets', 14061005)], liabilities: [grp('G2', 'Current Liabilities', 1400972)], equity: [grp('G3', 'Equity', 12660033)] }, compare: null, by_line: { assets: [], liabilities: [] }
};
const TB = { currency: 'AUD', asOf: '2026-11-16', fy_from: '2026-07-01', rows: [{ code: '1400', name: 'Cash on hand', group: 'Cash', dr_minor: 14061005, cr_minor: 0 }, { code: '4000', name: 'Sales', group: 'Revenue', dr_minor: 0, cr_minor: 14061005 }], total_dr_minor: 14061005, total_cr_minor: 14061005, balanced: true };
const SALE = books.entry({ entry_id: 'e0000000-0000-4000-8000-000000000001', entry_no: 'SV/2026-27/000001', posting_date: '2026-11-10', event_type: 'sale_bill', narration: 'Counter sale', currency: 'AUD',
  lines: [{ code: '1400', name: 'Cash on hand', dr_minor: 123450, cr_minor: 0, currency: 'AUD' }, { code: '4000', name: 'Sales', dr_minor: 0, cr_minor: 123450, currency: 'AUD' }] });

function answer(r, seen) {
  const q = r.request(), u = new URL(q.url()), p = u.pathname, m = q.method();
  if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD' } });
  if (p === '/api/books/health') return J(r, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: [], received: [{ grant_id: GRANT, grantor_entity: STORE, grantor_name: 'Bondi Grocer', grantee_entity: 'ent-walk', preset: 'adviser', posting: 'adviser_posts', state: 'live', edge_live: true, expires_at: W.dayPlus ? W.dayPlus(200) : '2027-06-30' }] });
  if (p === '/api/books/accounts') return J(r, 200, CHART);
  if (p === '/api/books/pl') return J(r, 200, u.searchParams.get('by') ? byMonth() : u.searchParams.get('compare') === 'none' ? Object.assign({}, PL, { compare: null }) : PL);
  if (p === '/api/books/bs') return J(r, 200, BS);
  if (p === '/api/books/trial-balance') return J(r, 200, TB);
  if (p === '/api/books/daybook') return J(r, 200, books.daybook([SALE], { currency: 'AUD', country: 'AU', from: u.searchParams.get('from') || '2026-07-01', to: u.searchParams.get('to') || '2026-11-16' }));
  if (/^\/api\/books\/ledger\//.test(p)) return J(r, 200, books.ledger(p.split('/').pop(), 'Cash on hand', [{ date: '2026-11-10', what: 'Counter sale', ref: 'SV/2026-27/000001', dr_minor: 123450, cr_minor: 0 }], { currency: 'AUD' }));
  if (p === '/api/books/overview') { const o = example('GET /api/books/overview'); o.currency = 'AUD'; o.to_collect = { minor: 118000, parties: 1, owed_minor: 118000, paid_ahead_minor: 0 }; return J(r, 200, o); }
  if (p === '/api/books/dues') return J(r, 200, books.dues([], { currency: 'AUD' }));
  if (p === '/api/books/returns') { const t = example('GET /api/books/returns'); ['needs', 'why', 'staggers', 'emirates'].forEach((k) => delete t[k]); t.periods = [t.period]; t.asked = { frequency: 'quarterly', simpler: true }; return J(r, 200, t); }
  if (p === '/api/books/may') return J(r, 200, books.may({ owner: !u.searchParams.get('acting') && !q.headers()['x-books-for'] }));
  if (p === '/api/books/periods') return J(r, 200, books.periods([]));
  if (p === '/api/books/todo') return J(r, 200, []);
  if (p === '/api/governance/country-setup') return J(r, 200, Object.assign(example('GET /api/governance/country-setup') || {}, { country: { code: 'AU', name: 'Australia' }, tax: { registered: true, number: '53004931591', input_credit: true }, asked: { basis: 'accrual' } }));
  const fallback = example(m + ' ' + p);
  if (fallback) return J(r, 200, fallback);
  seen.add(m + ' ' + p);
  return J(r, 404, { error: 'not found' });
}

/* each page: its address, the mark only the new form draws (none named: the class on the page is all the mark there is), the hand figure, and at which width the form is by design off */
const PAGES = [
  { id: 'overview', hash: 'overview', ready: '[data-testid="ov-headline"]', form: '[data-testid="ov-findings"]', part: 'findings', figure: 'A$1,180.00' },
  { id: 'daybook', hash: 'daybook', ready: 'text=Debit a/c', phone: { ready: '[data-testid="db-reason"]' }, form: 'text=Debit a/c', part: 'daybook', figure: '1,234.50' /* the one-row form writes the currency once, over the table */, offAt: 390 },
  { id: 'ledgers', hash: 'ledgers/1400', ready: '#lt_pane', form: '[data-testid="lp-box"]', part: 'ledgerpick', figure: 'A$1,234.50', phone: { form: null } },
  { id: 'ledgerlist', hash: 'ledgers', ready: '#lt_pane', form: null, part: 'ledgerpick', figure: 'All ledgers · 3', only: 390 /* no code in the address: a phone shows the list of ledgers, three in this chart */ },
  { id: 'tb', hash: 'tb', ready: '[data-testid="tb-open-1400"]', form: null, part: 'head', figure: 'A$140,610.05', head: true },
  { id: 'pl', hash: 'pl', ready: '[data-testid="pl-table"]', form: '[data-testid="pl-cols-chart"]', part: 'plchart', onChart: '12,345' /* the middle month's figure: the old chart writes the first, the last and the highest only */, figure: 'A$79,284.98', head: true, pick: ['#pl_by', 'month'] },
  { id: 'bs', hash: 'bs', ready: '[data-testid="bs-cards"]', form: '[data-testid="bs-cards"]', part: 'bs', figure: 'A$126,600.33', head: true },
  { id: 'bas', hash: 'gstclose', ready: '[data-testid="pr-box-G1"]', form: '.pe-beside', part: 'bas', figure: 'A$110.00' }
];
const look = (page, figure) => page.evaluate((want) => {
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  /* KNOWN, row UX-281 (P3): on a phone the acting chip and the crumb cut the client's name; this exclusion goes when that row closes */
  const cut = [...document.querySelectorAll('body *')].filter((e) => {
    if (e.closest('[data-testid="crumb-client"], [data-testid^="acting-"], header') && window.innerWidth < 500) return false;
    if (!shown(e) || !([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))) return false;
    const s = getComputedStyle(e);
    return s.overflowX !== 'visible' && s.overflowX !== 'auto' && s.overflowX !== 'scroll' && e.scrollWidth > e.clientWidth + 1;
  }).map((e) => (e.dataset.testid || e.className || e.tagName) + ':' + e.textContent.trim().slice(0, 30));
  return { figure: (document.body.innerText || '').includes(want), sideways: document.documentElement.scrollWidth - window.innerWidth, cut: [...new Set(cut)].slice(0, 4) };
}, figure);

W.run('books-forms', async (w) => {
  for (const seat of ['owner', 'firm']) {
    for (const vp of WIDTHS) {
      const ctx = await w.browser.newContext({ viewport: vp, locale: 'en', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      const unserved = new Set();
      await ctx.route('**/api/**', (r) => answer(r, unserved));
      await ctx.addInitScript(([s, parts]) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', parts); } catch (_) {} }, [JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')), PARTS]);
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', (e) => errs.push(String(e && e.message || e)));
      const query = seat === 'firm' ? '?acting=' + STORE + '&role=adviser' : '';
      for (const page0 of PAGES.filter((one) => !one.only || one.only === vp.width)) {
        const P = vp.width < 700 ? Object.assign({}, page0, page0.phone) : page0;
        const id = seat + '-' + vp.width + '-' + P.id;
        /* what a step proves of the NEW form: the head is the firm's, on a wide screen (books-head.js); a form off by design proves nothing */
        const proves = P.offAt === vp.width || (!P.form && !(P.head && seat === 'firm' && vp.width >= 700)) ? 'page and figure only, the new form is not proven here' : 'its mark';
        await w.step(id, P.id + ', ' + seat + ' at ' + vp.width + ': ' + proves + ', the hand figure ' + P.figure + ', no text cut, no sideways scroll', async () => {
          errs.length = 0;
          await page.goto('about:blank');
          await page.goto(w.base + '/accounts.html' + query + '#' + P.hash);
          await page.waitForSelector(P.ready, { state: P.ready === '#lt_pane' ? 'attached' : 'visible', timeout: 30000 }).catch(async (x) => { console.log('SCREEN ' + id + ' ' + (await page.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ').slice(0, 400) + ' ERR ' + errs.join(' | ').slice(0, 200)); await page.screenshot({ path: path.join(SHOTS, 'books-forms-' + id + '.png') }); throw x; });
          if (P.pick) { await page.selectOption(P.pick[0], P.pick[1]); await page.waitForSelector(P.form, { timeout: 15000 }).catch(() => {}); }
          await page.waitForFunction((want) => (document.body.innerText || '').includes(want), P.figure, { timeout: 8000 }).catch(() => {});
          await page.waitForTimeout(700);
          const designedOff = P.offAt === vp.width;
          const written = P.onChart ? await page.evaluate(() => [...document.querySelectorAll('[data-testid="pl-cols-chart"] svg text')].map((t) => t.textContent).join(' ')) : '';
          const mark = !P.form || designedOff || ((await page.locator(P.form).count()) > 0 && (!P.onChart || written.includes(P.onChart)));
          const firmHead = seat !== 'firm' || !P.head || vp.width < 700 || (await page.locator('[data-testid="bk-head"]').count()) > 0;
          const seen = await look(page, P.figure);
          await page.screenshot({ path: path.join(SHOTS, 'books-forms-' + id + '.png') }).catch(() => {});
          return { ok: mark && firmHead && seen.figure && seen.sideways <= 1 && !seen.cut.length && !errs.length,
            saw: 'mark ' + mark + (designedOff ? ' (off by design on a phone)' : '') + (P.head ? ' · head drawn ' + (await page.locator('[data-testid="bk-head"]').count()) : '') + (P.onChart ? ' · chart writes ' + written.slice(0, 120) : '') + ' · figure ' + seen.figure + ' · sideways ' + seen.sideways + ' · cut ' + (seen.cut.join(' | ') || 'none') + (errs.length ? ' · error ' + errs[0].slice(0, 120) : '') };
        });
      }
      if (vp.width > 700) await w.step(seat + '-' + vp.width + '-ledgerwin', /* the own window is a wide screen's: a phone shows the ledger whole */ 'the ledger box opens the ledger\'s own window, ' + seat + ' at ' + vp.width, async () => {
        errs.length = 0;
        await page.goto('about:blank');
        await page.goto(w.base + '/accounts.html' + query + '#ledgers/1400');
        await page.waitForSelector('#lt_pane', { state: 'attached', timeout: 30000 });
        await page.waitForTimeout(1500);
        await page.locator('button.fp-btn[title*="ledger large"]').first().click({ timeout: 6000 });
        await page.waitForSelector('[data-testid="ledger-window-title"]', { timeout: 8000 });
        const seen = await look(page, 'A$1,234.50');
        await page.screenshot({ path: path.join(SHOTS, 'books-forms-' + seat + '-' + vp.width + '-ledgerwin.png') }).catch(() => {});
        return { ok: seen.figure && seen.sideways <= 1 && !seen.cut.length && !errs.length, saw: 'figure ' + seen.figure + ' · sideways ' + seen.sideways + ' · cut ' + (seen.cut.join(' | ') || 'none') + (errs.length ? ' · error ' + errs[0].slice(0, 120) : '') };
      });
      if (unserved.size) console.log('not served (' + seat + ' ' + vp.width + '): ' + [...unserved].join(' , '));
      await ctx.close();
    }
  }
});
