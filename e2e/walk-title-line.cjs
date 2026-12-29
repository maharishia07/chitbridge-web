#!/usr/bin/env node
/**
 * e2e/walk-title-line.cjs — nothing of the title line lies over the pane below it: Profit and loss (its choices stand there), Receivables, Payables and How we are doing,
 * at 1138x640, 1366x768 and 1920x1080, light and dark.
 *
 * OWNS      the measure of the title bar against the pane
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs)
 * OWNER     cb-finance
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * Which api: a STAND-IN answering in the page. /config.js is answered by this walk; any request to a production host is aborted and fails the run.
 *   node e2e/walk-title-line.cjs
 */
'use strict';
const path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const J = C.json;
const SHOTS = path.join(__dirname, 'shots');
const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : null; };
const MONTHS = [['2026-07-01', '2026-07-31'], ['2026-08-01', '2026-08-31'], ['2026-09-01', '2026-09-30'], ['2026-10-01', '2026-10-31'], ['2026-11-01', '2026-11-30'], ['2026-12-01', '2026-12-26']];
const reply = () => ({ currency: 'AUD', from: '2026-07-01', to: '2026-12-26', by: 'month', period: { through: '2026-12-26', can_next: false }, total_income_minor: 6000000, total_expense_minor: 1800000, profit_minor: 4200000, profit_share_bp: 7000,
  total_income_share_bp: 10000, total_expense_share_bp: 3000, income: [], expense: [], columns: MONTHS.map(([from, to]) => ({ from, to, income_minor: 1000000, expense_minor: 300000, profit_minor: 700000 })) });

function answer(route) {
  const q = route.request(), p = new URL(q.url()).pathname, m = q.method();
  if (p === '/api/entities/me') return J(route, 200, { entity: { display_name: 'Bondi Grocer', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', langs: ['en'], cur: ['AUD'] } } });
  if (p === '/api/books/health') return J(route, 200, books.health({ currency: 'AUD', year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 }, country: books.csStatus('AU', 'Australia') }));
  if (p === '/api/books/pl') return J(route, 200, reply());
  if (p === '/api/books/may') return J(route, 200, books.may({ owner: true }));
  if (p === '/api/books/periods') return J(route, 200, books.periods([]));
  if (p === '/api/books/todo') return J(route, 200, []);
  const fallback = example(m + ' ' + p);
  return fallback ? J(route, 200, fallback) : J(route, 404, { error: 'not found' });
}

/** in the page: the title bar, what is drawn in its own line, and where the pane starts */
const measure = () => {
  const bar = document.querySelector('.titlebar'), pane = document.getElementById('bk_body'), more = document.getElementById('bk_title_more');
  const shown = (node) => node && node.offsetWidth > 1 && node.offsetHeight > 1;
  if (!shown(pane)) return { pane: false };
  const top = Math.round(pane.getBoundingClientRect().top);
  const parts = shown(bar) ? Array.from(bar.querySelectorAll('*')).filter(shown) : [];
  const lowest = parts.reduce((low, node) => Math.max(low, Math.round(node.getBoundingClientRect().bottom)), 0);
  const choices = document.querySelector('[data-testid="pl-bar"]'), pick = choices && choices.querySelector('.cbl-tbtn, select');
  /* a box cuts its words when it is narrower than the same box left to its own width */
  const cut = choices ? Array.from(choices.querySelectorAll('select')).filter((one) => {
    const free = one.cloneNode(true);
    free.style.cssText = 'width:auto;max-width:none;min-width:0;flex:0 0 auto';
    /* Export is a list of actions: the box only ever shows its own word, so only that word has to be whole */
    if (/-export$/.test(one.getAttribute('data-testid') || '')) Array.from(free.options).forEach((item) => { if (item.index !== one.selectedIndex) item.textContent = ''; });
    one.parentNode.appendChild(free);
    const wanted = free.offsetWidth;
    free.remove();
    return one.offsetWidth < wanted - 1;
  }).map((one) => (one.options[one.selectedIndex] || {}).textContent || '').concat(Array.from(choices.querySelectorAll('.cbl-tbtn')).filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent)) : [];
  return { cut, pane: true, paneTop: top, lowest, barEnds: shown(bar) ? Math.round(bar.getBoundingClientRect().bottom) : 0, inTitle: !!(more && more.children.length),
    choices: choices ? Math.round(choices.getBoundingClientRect().height) : 0, choice: pick ? Math.round(pick.getBoundingClientRect().height) : 0, sideways: document.documentElement.scrollWidth - window.innerWidth };
};

W.run('title-line', async (w) => {
  for (const vp of [{ width: 1138, height: 640 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    const ctx = await w.browser.newContext({ viewport: vp, timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    const production = [];
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/railway\.app/, (r) => { production.push(r.request().url()); return r.abort(); });
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route('**/api/**', answer);
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_books_form', 'plmonths'); } catch (_) {} }, JSON.parse(W.session('Bondi Grocer', 'Bondi Grocer')));
    const page = await ctx.newPage();
    for (const tab of ['pl', 'receivables', 'payables', 'overview']) {
      await w.step(vp.width + '-' + tab, 'the title line lies over nothing on ' + tab + ' at ' + vp.width + ', light and dark', async () => {
        await page.goto(w.base + '/accounts.html#' + tab);
        if (tab === 'pl') await page.waitForSelector('[data-testid="plm-income"]', { timeout: 30000 });
        await page.waitForTimeout(2000);
        const saw = {};
        for (const theme of ['light', 'dark']) {
          await page.evaluate((name) => document.documentElement.setAttribute('data-theme', name), theme);
          await page.waitForTimeout(300);
          saw[theme] = await page.evaluate(measure);
          await page.screenshot({ path: path.join(SHOTS, 'title-' + tab + '-' + vp.width + '-' + theme + '.png') });
        }
        if (production.length) throw new Error('a request went to a production host');
        const fine = (s) => s.pane && s.lowest <= s.paneTop + 1 && s.barEnds <= s.paneTop + 1 && s.sideways <= 1 && (tab !== 'pl' || (s.choice > 0 && s.choices < s.choice * 1.6 && !s.cut.length));
        return { ok: fine(saw.light) && fine(saw.dark), saw: JSON.stringify(saw) };
      });
    }
    await ctx.close();
  }
});
