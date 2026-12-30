'use strict';
/* e2e/tb-row-fit-390.test.cjs — TB-COMPARE-OVERLAP-390-1 (22 Dec 2026): in the Trial balance with Compare on, no two text boxes of one row intersect, at 390 and 1366.
 * OWNS      the stored layout guard of the Trial balance row (public/app/cap-books-tbline.js bkTbCompareWords + bkTbPhoneCompareStyle + the bk-tbm table CSS in accounts-page.css): the real accounts.html
 *           opened as the adviser on a client, Compare "Vs last year" in two states (the books reach back a year: last year, change and % drawn; they do not: "No figures last year"), at 390x844 and 1366x768 (a stand-in api
 *           answering the trial balance in the contract's shape): for every body row and the head row, the boxes of its text pieces are pairwise apart (overlap area under 2 px2), and nothing passes the viewport
 * CALLED BY SIT (sh toolset/sit-box-run.sh <box> e2e <branch> e2e/tb-row-fit-390.test.cjs) and by hand; NOT in ci.yml (the web CI job has no browser)
 * FLOW      W.run serves public/ with a stand-in api -> sign in a fixture owner -> open /accounts.html?acting=<store>&role=adviser#/tb -> measure every row the page draws; the picture of each step is saved
 * CARD      14-accounting/books */
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const STORE = 'a0000000-0000-4000-8000-000000000001', OWN = 'ent-walk';
const SIZES = [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]];
const ROWS = [
  { code: '1100', name: 'Customers (Sundry Debtors)', dr_minor: 100000, cr_minor: 0 },
  { code: '2100', name: 'Suppliers (Sundry Creditors)', dr_minor: 0, cr_minor: 45000 },
  { code: '4000', name: 'Sales of goods and services to customers', dr_minor: 0, cr_minor: 1250000 },
  { code: '1000', name: 'Bank - Main operating account', dr_minor: 1195000, cr_minor: 0 }
];
const WITH_LAST_YEAR = ROWS.map((r, i) => Object.assign({}, r, { prior_net_minor: [80000, -52000, -990000, 1000000][i], change_minor: [20000, 7000, -260000, 195000][i], change_bp: [2500, 1346, 2626, 1950][i], change_over: i === 0 }));
/** the drawn page compares periods side by side: two years, the server's balance per year and its change */
const YEARS = [{ from: '2025-01-01', as_at: '2025-12-31', before_books: false }, { from: '2026-01-01', as_at: '2026-12-22', before_books: false }];
const BY_YEAR = ROWS.map((r, i) => Object.assign({}, r, { months_minor: [[80000, 100000], [-52000, -45000], [-990000, -1250000], [1000000, 1195000]][i], columns_change_minor: [null, [20000, 7000, -260000, 195000][i]], columns_change_bp: [null, [2500, 1346, 2626, 1950][i]], columns_side: [[1, 1], [-1, -1], [-1, -1], [1, 1]][i] }));

W.run('tb-row-fit-390', async (w) => {
  const { page, ctx, base } = w;
  let mode = 'none';
  const J = (r, status, body) => C.json(r, status, body);
  const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : {}; };
  const day = (n) => new Date(W.nowMs() + n * 86400000).toISOString();
  await ctx.route(base + '/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
    if (p === '/api/books/may') return J(r, 200, books.may({ owner: false }));
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD' } });
    if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: [], received: [{ grant_id: 'c0000000-0000-4000-8000-000000000001', grantor_entity: STORE, grantor_name: 'Wattle Corner Cafe', grantee_entity: OWN, preset: 'adviser', state: 'live', expires_at: day(200), may_use: true }] });
    if (p === '/api/books-grants/log') return J(r, 200, { looks: [] });
    if (p === '/api/books/trial-balance' && new URL(q.url()).searchParams.get('by')) return J(r, 200, books.trialBalance(BY_YEAR, { currency: 'AUD', compare: { how: 'periods', by: 'year' }, series: YEARS }));
    if (p === '/api/books/trial-balance') return J(r, 200, mode === 'year' ? books.trialBalance(WITH_LAST_YEAR, { currency: 'AUD', compare: { how: 'year', as_at: '2025-12-22' } }) : books.trialBalance(ROWS, { currency: 'AUD', compare: null }));
    if (p.indexOf('/api/books/') === 0) {
      const ex = example('GET ' + p); if ('currency' in ex) ex.currency = 'AUD';
      ['entries', 'parties', 'periods'].forEach((k) => { if (Array.isArray(ex[k])) ex[k] = []; });
      return J(r, 200, ex);
    }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  /** every text piece of every row (head and body), its box; the rows whose pieces overlap; the widest right edge */
  const measure = (table) => page.evaluate((table) => {
    const first = document.querySelector('#bk_body ' + table + ' tbody td.num:nth-of-type(5)'), out = { cmp: document.querySelectorAll('#bk_body ' + table + ' tbody td.num:nth-of-type(n+5)').length, heads: document.querySelectorAll('#bk_body ' + table + ' thead th.num').length, lab: window.innerWidth > 620 ? 'wide' : !first ? '' : getComputedStyle(first).display === 'none' ? 'hidden' : getComputedStyle(first, '::before').content.replace(/"/g, ''), rows: 0, pieces: 0, clash: [], over: 0, scroll: document.documentElement.scrollWidth - window.innerWidth };
    document.querySelectorAll('#bk_body ' + table + ' tr').forEach((tr) => {
      const boxes = [];
      const walker = document.createTreeWalker(tr, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const el = node.parentElement, cs = el && getComputedStyle(el);
        if (!el || cs.display === 'none' || cs.visibility === 'hidden') continue;
        const range = document.createRange(); range.selectNodeContents(node);
        Array.from(range.getClientRects()).forEach((b) => { if (b.width > 0 && b.height > 0) boxes.push({ t: node.textContent.trim().slice(0, 24), l: b.left, r: b.right, tp: b.top, bt: b.bottom }); });
      }
      if (!boxes.length) return;
      out.rows++; out.pieces += boxes.length;
      boxes.forEach((b) => { if (b.r > window.innerWidth + 1) out.over++; });
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j], dx = Math.min(a.r, b.r) - Math.max(a.l, b.l), dy = Math.min(a.bt, b.bt) - Math.max(a.tp, b.tp);
        if (dx > 1 && dy > 1 && dx * dy >= 2) out.clash.push(a.t + ' x ' + b.t);
      }
    });
    return out;
  }, table);
  /** the one comparison control of the row: Compare (or Show) and "Vs last year" (it replaced the box #tb_compare); the page opens with no comparison until one is picked */
  const pickLastYear = async () => { await page.click('[data-testid="tbr-compare"]'); await page.click('[data-testid="tbr-compare-year"]'); };
  for (const [label, size] of SIZES) for (const kind of ['none', 'year']) {
    await w.step('TBROW-' + label + '-' + kind, 'Trial balance as the adviser at ' + label + ' px, Compare "Vs last year", ' + (kind === 'year' ? 'last year\'s books present' : 'no last-year books') + ': no two text boxes of a row intersect', async () => {
      mode = kind; await page.setViewportSize(size);
      await page.goto(base + '/accounts.html?acting=' + STORE + '&role=adviser&shows=' + kind + '#/tb');
      await page.waitForSelector('#bk_body table.bk-tbm tbody tr', { timeout: 20000 }).catch(() => null);
      await pickLastYear();
      await page.waitForTimeout(600);
      const m = await measure('table.bk-tbm');
      const ok = m.cmp === ROWS.length * 3 && m.lab === (label === '1366' ? 'wide' : kind === 'year' ? 'Last year' : 'hidden') && m.rows >= ROWS.length && m.pieces > m.rows && m.clash.length === 0 && m.over === 0 && m.scroll <= 1;
      return { ok, saw: JSON.stringify(m) };
    });
  }
  /* the drawn page (books-tb-drawn.js), on where the site says CB_BOOKS_DRAWN: compared by years, the same measure */
  await ctx.addInitScript(() => { if (/[?&]drawn=1/.test(location.search)) window.CB_BOOKS_DRAWN = true; });
  for (const [label, size] of SIZES) {
    await w.step('TBROW-' + label + '-drawn', 'The drawn trial balance at ' + label + ' px, compared by years: no two text boxes of a row intersect', async () => {
      await page.setViewportSize(size);
      await page.goto('about:blank'); /* the same address again is no fresh page: the panel of the step before would still be open */
      await page.goto(base + '/accounts.html?acting=' + STORE + '&role=adviser&drawn=1#/tb');
      await page.waitForSelector('#bk_body [data-testid="tbd-table"] tbody tr', { timeout: 20000 }).catch(() => null);
      await page.click('[data-testid="cmp-by"]');
      await page.click('[data-testid="cmp-by-year"]');
      await page.waitForTimeout(600);
      await page.keyboard.press('Escape');
      const m = await measure('[data-testid="tbd-table"]');
      const ok = m.heads >= 3 && m.rows >= ROWS.length && m.pieces > m.rows && m.clash.length === 0 && m.over === 0 && m.scroll <= 1;
      return { ok, saw: JSON.stringify(m) };
    });
  }
});
