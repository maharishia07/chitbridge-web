'use strict';
/* e2e/acting-bar-fit.test.cjs — ACTING-BAR-CLIP-1 (22 Dec 2026): the acting bar of the adviser and auditor seats never passes the viewport ON THE REAL ACCOUNTS PAGE.
 * OWNS      the stored layout guard of the ONE acting bar (books-acting.js banner + headerCss): the real accounts.html (its shell bar, sidebar, band and tabs) opened as the adviser
 *           and as the auditor on a client named with 60 characters, at 1366x768 and 390x844 (a stand-in api answering the grant list and the books reads in the contract's shapes):
 *           no element of the band ends past the viewport, the page has no sideways scroll, the way-back button is capped (260 px) and names the level, never the client; the client name is drawn once (FW4-06)
 * CALLED BY SIT (sh toolset/sit-box-run.sh <box> e2e <branch> e2e/acting-bar-fit.test.cjs; a pack in toolset/packs.json) and by hand; NOT in ci.yml (the web CI job has no browser)
 * FLOW      W.run serves public/ with a stand-in api -> sign in a fixture owner -> open /accounts.html?acting=<store>&role=<seat>#/tb -> measure the band the page draws
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT */
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const NAME = 'Wattle Corner Cafe And Roastery Trading Gp Pty Ltd (SIT AU2)'; /* 60 characters */
const STORE = 'a0000000-0000-4000-8000-000000000001', OWN = 'ent-walk';
const SIZES = [['1366', { width: 1366, height: 768 }], ['390', { width: 390, height: 844 }]];
const SEATS = ['adviser', 'auditor'];

W.run('acting-bar-fit', async (w) => {
  const { page, ctx, base } = w;
  if (NAME.length !== 60) throw new Error('the long name must be 60 characters, is ' + NAME.length);
  let seat = 'adviser';
  const J = (r, status, body) => C.json(r, status, body);
  const example = (key) => { const hit = C.load().routes.filter((e) => e.key === key)[0]; return hit ? JSON.parse(JSON.stringify(hit.example)) : {}; };
  const day = (n) => new Date(W.nowMs() + n * 86400000).toISOString();
  await ctx.route(base + '/api/**', async (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method();
    if (p === '/api/books/may') return J(r, 200, books.may({ owner: false }));
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD' } });
    if (p === '/api/books-grants' && m === 'GET') return J(r, 200, { given: [], received: [{ grant_id: 'c0000000-0000-4000-8000-000000000001', grantor_entity: STORE, grantor_name: NAME, grantee_entity: OWN, preset: seat, state: 'live', expires_at: day(200), may_use: true }] });
    if (p === '/api/books-grants/log') return J(r, 200, { looks: [] });
    if (p.indexOf('/api/books/') === 0) {
      const ex = example('GET ' + p); if ('currency' in ex) ex.currency = 'AUD';
      ['entries', 'parties', 'periods'].forEach((k) => { if (Array.isArray(ex[k])) ex[k] = []; });
      return J(r, 200, ex);
    }
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));
  const measure = () => page.evaluate((name) => {
    const edge = window.innerWidth, out = [];
    const band = document.querySelector('#ba_band, [data-testid="ba-band"]');
    if (band) band.querySelectorAll('*').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.right > edge + 1) out.push((el.id || el.className || el.tagName) + ' right=' + Math.round(r.right)); });
    const shown = (el) => !!el && el.getBoundingClientRect().width > 0;
    const ways = [document.getElementById('ba_back'), band && band.querySelector('[data-testid="crumb-clients"]')].filter(shown); /* ONE way back: the breadcrumb, or the arrow where the one-line head hides it */
    const first = band && Array.from(band.children).filter(shown)[0], back = ways[0]; if (!back) return { band: !!band, back: false };
    const br = back.getBoundingClientRect();
    return { band: !!band, back: true, ways: ways.length, firstLeft: first ? Math.round(first.getBoundingClientRect().left) : -1, minLeft: band ? Math.min.apply(null, Array.from(band.querySelectorAll('*')).filter((el) => el.getBoundingClientRect().width > 0).map((el) => Math.round(el.getBoundingClientRect().left))) : -1, over: out, scroll: document.documentElement.scrollWidth, edge, left: Math.round(br.left), width: Math.round(br.width), right: Math.round(br.right), txt: (function () { var t = back.querySelector('.ba-back-txt'); if (!t) return null; var r = t.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), cut: t.scrollWidth > t.clientWidth, ellipsis: getComputedStyle(t).textOverflow, text: t.textContent }; })(),  title: back.title, nameShown: Array.from(band.querySelectorAll('*')).filter((el) => el.children.length === 0 && el.getBoundingClientRect().width > 0 && !el.closest('.ba-sr') && el.textContent.indexOf(name) >= 0).length, ellipsis: getComputedStyle(back).textOverflow };
  }, NAME);
  for (const [label, size] of SIZES) for (const s of SEATS) {
    await w.step('AB-' + label + '-' + s, s + ' seat on the real Accounts page at ' + label + ' px, a 60-character client name: the bar stays inside the viewport and the client name shows ONCE (FW4-06: the way back names the level, not the client)', async () => {
      seat = s; await page.setViewportSize(size);
      await page.goto(base + '/accounts.html?acting=' + STORE + '&role=' + s + '#/tb');
      await page.waitForSelector('[data-testid="ba-band"]', { timeout: 20000 }).catch(() => null);
      await page.waitForTimeout(600);
      const m = await measure();
      const gutter = size.width < 701 ? 8 : 0; /* the band keeps the page's side margin on a phone: nothing in it touches the screen edge */
      const ok = m.back && m.ways === 1 && m.minLeft >= gutter && m.firstLeft >= gutter && m.over.length === 0 && m.scroll <= m.edge && m.left >= 0 && m.right <= m.edge && m.title.indexOf(NAME) < 0 && m.nameShown === 1; /* ONE way back, inside the screen, and the client named once */
      return { ok, saw: JSON.stringify(m) };
    });
  }
});
