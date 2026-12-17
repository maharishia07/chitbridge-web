#!/usr/bin/env node
/**
 * e2e/walk-client-badge.cjs - REQ-FIRM-SEAT-WRONG-DOCUMENT item 4 (A-2): an accountant inside a client's books always sees WHOSE book it is.
 *
 * OWNS      the proof that the one shell header (shell.js setWorking, filled by books-acting) shows the client's name, the tax number masked to its last three, and a colour badge made from the client's id;
 *           that switching client A -> B changes all three and the A badge is NOT in B; that the badge colour is the same for A on a fresh load (stable) and differs between A and B; that the dark initial on
 *           the badge reads at 4.5:1 or better; that every books request names the page's store in X-Books-Store (the api refuses a write whose id is not the client's); fit at 390 px.
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) · CARD 04-network/ACC-176B-ADVISER-REQUIREMENT
 * Which api: a STAND-IN with the shapes of GET /api/books-grants (grantor_name, grantor_tax_tail) and the books reads; it refuses a books request without X-Books-For, X-Books-Role: adviser and a matching X-Books-Store.
 *   NODE_PATH=$PWD/e2e/node_modules node e2e/walk-client-badge.cjs
 */
'use strict';
const W = require('./lib/walk.cjs');
const C = require('./lib/contract.cjs');
const books = require('./lib/books-api.cjs');
const T = (id) => '[data-testid="' + id + '"]';
const WIDE = { width: 1366, height: 768 }, NARROW = { width: 390, height: 844 };
const A = 'a0000000-0000-4000-8000-000000000001', B = 'a0000000-0000-4000-8000-000000000002', OWN = 'ent-walk';
const DAY = (n) => new Date(W.nowMs() + n * 86400000).toISOString();
const NAMES = { [A]: ['Store Alpha', '123'], [B]: ['Store Beta', '456'] };
const grant = (id, n) => ({ grant_id: 'c0000000-0000-4000-8000-00000000000' + n, grantor_entity: id, grantor_name: NAMES[id][0], grantor_country: 'AU', grantor_tax_tail: NAMES[id][1], grantee_entity: OWN, preset: 'adviser', state: 'live', expires_at: DAY(200) });

/** two css colours far enough apart to be told apart at a glance (sum of the channel gaps) */
const far = (one, two) => one.match(/\d+/g).slice(0, 3).reduce((gap, v, at) => gap + Math.abs(Number(v) - Number(two.match(/\d+/g)[at])), 0) > 60;

W.run('client-badge', async (w) => {
  const { page, ctx, base } = w;
  const S = { calls: [] };
  const J = (r, status, body) => C.json(r, status, body);
  const wrong = [];
  await ctx.route(base + '/api/**', async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname, h = q.headers();
    S.calls.push({ p, h });
    if (p === '/api/network-design/stores') return J(r, 200, { stores: [{ entity_id: A, name: 'Store Alpha', city: 'Sydney', km: 4, purpose: 'Tea' }, { entity_id: B, name: 'Store Beta', city: 'Perth', km: 9, purpose: 'Snacks' }] });
    if (p === '/api/books-grants' && q.method() === 'GET') return J(r, 200, { given: [], received: [grant(A, 1), grant(B, 2)] });
    if (p.indexOf('/api/books') === 0) {
      if (h['x-books-for'] && (h['x-books-role'] !== 'adviser' || h['x-books-store'] !== h['x-books-for'])) wrong.push(p + ' for ' + h['x-books-for'] + ' store ' + h['x-books-store']);
      if (p === '/api/books/health') return J(r, 200, books.health());
      return J(r, 200, {});
    }
    if (p === '/api/entities/me') return J(r, 200, { entity: { display_name: 'Fixture Shop', currency_code: 'AUD' } });
    if (p === '/api/folders') return J(r, 200, { folders: [] });
    return J(r, 200, {});
  });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_sess', s); } catch (_) {} }, W.session('Fixture Owner', 'Fixture Shop'));

  const header = () => page.evaluate(() => {
    const link = document.querySelector('[data-testid="shell-working"]'), badge = document.querySelector('[data-testid="shell-working-badge"]');
    const lumOf = (css) => { const v = css.match(/[\d.]+/g).slice(0, 3).map((x) => { x = Number(x) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const L = badge ? [lumOf(getComputedStyle(badge).backgroundColor), lumOf(getComputedStyle(badge).color)] : null;
    return { name: link ? (link.querySelector('b') || {}).textContent : null, tax: (document.querySelector('[data-testid="shell-working-tax"]') || {}).textContent || '', colour: badge ? getComputedStyle(badge).backgroundColor : null, initial: badge ? badge.textContent : null, client: badge ? badge.getAttribute('data-client') : null, badges: document.querySelectorAll('[data-testid="shell-working-badge"]').length, contrast: L === null ? null : (Math.max(L[0], L[1]) + 0.05) / (Math.min(L[0], L[1]) + 0.05), right: link ? Math.round(link.getBoundingClientRect().right) : 0, width: innerWidth };
  });
  await page.setViewportSize(WIDE);
  let a, b;
  await w.step('B1', 'the accountant opens client Alpha from the client list: the header names it, shows the ABN masked to its last 3 and a badge with its initial', async () => {
    await page.goto(base + '/network.html'); await page.waitForSelector(T('nw-books-' + A), { timeout: 20000 });
    await page.click(T('nw-books-' + A)); await page.waitForSelector(T('shell-working-badge'), { timeout: 20000 });
    a = await header();
    return { ok: a.name === 'Store Alpha' && /ABN/.test(a.tax) && /123$/.test(a.tax) && !/\d{4}/.test(a.tax) && a.initial === 'SA' && a.client === A && a.badges === 1, saw: JSON.stringify(a) };
  });
  await w.step('B2', 'the badge reads: dark initial on its colour at 4.5:1 or better', async () => ({ ok: a.contrast >= 4.5, saw: 'contrast ' + (a.contrast && a.contrast.toFixed(1)) + ' on ' + a.colour }));
  await w.step('B3', 'switch Alpha -> Beta: back to the client list, open Beta: name, number and colour change; the Alpha badge is NOT in Beta', async () => {
    await page.goto(base + '/network.html'); await page.waitForSelector(T('nw-books-' + B), { timeout: 20000 });
    await page.click(T('nw-books-' + B)); await page.waitForFunction((n) => { const el = document.querySelector('[data-testid="shell-working"] b'); return el && el.textContent === n; }, 'Store Beta', { timeout: 20000 });
    b = await header();
    return { ok: b.name === 'Store Beta' && /456$/.test(b.tax) && b.client === B && b.badges === 1 && far(a.colour, b.colour) && (await page.locator('[data-client="' + A + '"]').count()) === 0 && !/123/.test(b.tax), saw: JSON.stringify(b) };
  });
  await w.step('B3b', 'the same switch on the books screen itself (Prepare opens accounts.html for Beta): the header there is Beta too, no Alpha badge', async () => {
    await page.goto(base + '/accounts.html?acting=' + B + '&role=adviser#/daybook'); await page.waitForSelector(T('shell-working-badge'), { timeout: 20000 });
    const onBooks = await header();
    return { ok: onBooks.name === 'Store Beta' && onBooks.client === B && /456$/.test(onBooks.tax) && (await page.locator('[data-client="' + A + '"]').count()) === 0, saw: JSON.stringify(onBooks) };
  });
  await w.step('B4', 'every books request of Beta names Beta in X-Books-Store (the api refuses any other id on a write)', async () => {
    const last = S.calls.filter((c) => c.h['x-books-for'] === B);
    return { ok: last.length > 0 && wrong.length === 0, saw: last.length + ' requests for Beta; wrong: ' + (wrong.join('; ') || 'none') };
  });
  await w.step('B5', 'the same client has the same colour on a fresh load (stable), and Alpha still differs from Beta', async () => {
    await page.goto(base + '/accounts.html?acting=' + A + '&role=adviser#/daybook'); await page.waitForSelector(T('shell-working-badge'), { timeout: 20000 });
    const again = await header();
    return { ok: again.colour === a.colour && again.colour !== b.colour, saw: again.colour + ' vs ' + b.colour + ' (Alpha, again, vs Beta)' };
  });
  await w.step('B6', 'at 390 px the header with the badge and the number still ends inside the screen', async () => {
    await page.setViewportSize(NARROW); await page.waitForTimeout(400);
    const n = await header();
    return { ok: n.right <= n.width && n.badges === 1, saw: 'right ' + n.right + ' of ' + n.width };
  });
});
