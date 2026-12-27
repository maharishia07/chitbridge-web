'use strict';
/* e2e/bands-look.cjs — the two bands a firm sees in a client's books, PAINTED, with ONE way back on every page (27 Dec 2026).
 * OWNS      pictures and a count: accounts.html (a page whose one-line head hides the breadcrumb, and one that keeps it) and the client's own page on network.html,
 *           as the adviser and as the auditor, at 1366, 1100 and 390; on each, exactly one way back can be seen (the breadcrumb's Clients, or the arrow)
 * CALLED BY a box run (Playwright image); NOT in ci.yml (the web CI job has no browser)
 * FLOW      W.run serves public/ with a stand-in api -> a fixture firm signed in -> each page opened -> counted -> e2e/shots/band-*.png
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT */
const fs = require('fs'), path = require('path');
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const NAME = 'Wattle Corner Cafe Pty Ltd', STORE = 'a0000000-0000-4000-8000-000000000001', OWN = 'ent-walk';
const SIZES = [['1366', { width: 1366, height: 768 }], ['1100', { width: 1100, height: 700 }], ['390', { width: 390, height: 844 }]];
const PAGES = [
  ['statement', (seat) => '/accounts.html?acting=' + STORE + '&role=' + seat + '#/tb'],
  ['daybook', (seat) => '/accounts.html?acting=' + STORE + '&role=' + seat + '#/daybook'],
  ['client', () => '/network.html?open=' + STORE]
];
const SHOTS = path.join(__dirname, 'shots');

W.run('bands-look', async (w) => {
  const { page, ctx, base } = w;
  fs.mkdirSync(SHOTS, { recursive: true });
  let seat = 'adviser';
  const J = (r, status, body) => C.json(r, status, body);
  const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : {}; };
  const day = (n) => new Date(W.nowMs() + n * 86400000).toISOString();
  await ctx.route(base + '/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
    if (p === '/api/books/may') return J(r, 200, books.may({ owner: false }));
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Firm', currency_code: 'AUD' } });
    if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: [], received: [{ grant_id: 'c0000000-0000-4000-8000-000000000001', grantor_entity: STORE, grantor_name: NAME, grantee_entity: OWN, preset: seat, state: 'live', expires_at: day(200), may_use: true }] });
    if (p === '/api/books-grants/log') return J(r, 200, { looks: [] });
    if (p.indexOf('/api/books/') === 0) {
      const ex = example('GET ' + p); if ('currency' in ex) ex.currency = 'AUD';
      ['entries', 'parties', 'periods'].forEach((k) => { if (Array.isArray(ex[k])) ex[k] = []; });
      return J(r, 200, ex);
    }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Firm'));
  for (const [width, size] of SIZES) for (const who of ['adviser', 'auditor']) for (const [name, address] of PAGES) {
    const tag = name + '-' + who + '-' + width;
    await w.step('BAND-' + tag, 'one way back can be seen on ' + tag, async () => {
      seat = who; await page.setViewportSize(size);
      await page.goto('about:blank');
      await page.goto(base + address(who));
      await page.waitForSelector('[data-testid="ba-band"], [data-testid="bv-band"]', { timeout: 20000 }).catch(() => null);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: path.join(SHOTS, 'band-' + tag + '.png') });
      const seen = await page.evaluate(() => Array.from(document.querySelectorAll('#ba_back, #bv_back, [data-testid="crumb-clients"]')).filter((el) => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden').map((el) => el.id || el.getAttribute('data-testid')));
      return { ok: seen.length === 1, saw: 'ways back seen: ' + (seen.join(', ') || 'NONE') };
    });
  }
});
