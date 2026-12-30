#!/usr/bin/env node
/* start-page.cjs - requirement 23: each login's own start page, in a real browser against a stand-in api inside the page (nothing leaves the browser).
 * Proof: set it on a page, sign in again at the index and land there; another login of the same business lands on the index; a page this login may not open = the index with one sentence
 * and a way to remove it; press again = the usual first page; a typed address with a place of its own is never overtaken; the Network page keeps its last view.
 * The store is the stand-in's own: one row of preferences per login, as PATCH /me/prefs/ui writes the caller's own row. The sign-in window itself is not driven: afterSignIn is what it calls.
 * Covers public/app/start-page.js, network-bank.js (netview). Run: node e2e/start-page.cjs */
'use strict';
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { serve } = require('./lib/serve.cjs');
const { SEVEN, answer, token } = require('./lib/firm-bank-standin.cjs');
const SHOTS = path.join(__dirname, 'shots');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else fail++; console.log((cond ? '  ok  ' : '  XX  ') + what); };
const reply = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const OWNER = { money: true, owner: true, entries: null };
const COUNTER = { money: false, owner: false, entries: ['till', 'tasks', 'crm', 'account'] };
const rows = {}; /* login -> its own ui_prefs */
const logins = { lena: { seat: OWNER, practice: true }, tara: { seat: COUNTER, practice: false } };

function standIn(who) {
  return (route) => {
    const at = new URL(route.request().url()), method = route.request().method();
    if (at.pathname === '/api/entities/me/prefs/ui') {
      Object.entries(route.request().postDataJSON()).forEach(([key, value]) => { if (value) rows[who][key] = value; else delete rows[who][key]; });
      return reply(route, { ok: true });
    }
    if (at.pathname === '/api/entities/me') return reply(route, { entity: { display_name: 'Wattle Ridge Practice (demo)', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', cur: 'AUD' }, is_practice: logins[who].practice, seat: logins[who].seat, ui_prefs: Object.assign({}, rows[who]) } });
    if (at.pathname === '/api/books-grants/practice') return reply(route, answer(SEVEN));
    if (at.pathname === '/api/books-grants') return reply(route, { received: SEVEN.map((c) => ({ grantor_entity: c.entity_id, grantor_name: c.name, state: 'live', preset: 'auditor' })), given: [] });
    if (at.pathname === '/api/network/asks') return reply(route, { to_me: [] });
    return reply(route, method === 'GET' ? {} : { ok: true });
  };
}

async function session(browser, web, who, width) {
  rows[who] = rows[who] || {};
  const context = await browser.newContext({ viewport: { width: width || 1366, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', standIn(who));
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_api_base', location.origin);
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
  }, token());
  return { context, page, errors };
}

const button = (page) => page.locator('[data-testid="start-here"]');
const pressed = (page, value) => page.waitForSelector('[data-testid="start-here"][aria-pressed="' + value + '"]', { timeout: 15000 }).then(() => true, () => false);
/* what the sign-in window does on the index once the person is in */
async function signIn(page, web) {
  await page.goto(web.url('/index.html'));
  await page.waitForFunction(() => !!window.CBStartPage && !!window.CBShell, null, { timeout: 25000 });
  const went = await page.evaluate(() => window.CBStartPage.afterSignIn(JSON.parse(localStorage.getItem('cb_sess')).token, location.origin));
  if (went === 'closed') { await page.reload(); await page.waitForSelector('[data-testid="start-closed"]', { timeout: 15000 }).catch(() => {}); } /* the index's own mount says the sentence */
  return went;
}

async function setAndLand(browser, web, width) {
  rows.lena = {};
  const { context, page, errors } = await session(browser, web, 'lena', width);
  await page.goto(web.url('/network.html#bank'));
  ok(await pressed(page, false), 'Network, bank view: the button offers "Start here next time"');
  await button(page).click();
  ok(await pressed(page, true), 'pressed: it says "My start page"');
  ok(rows.lena.start === 'network-bank', 'saved on the login\'s own row as an id, never an address (' + rows.lena.start + ')');
  await page.screenshot({ path: path.join(SHOTS, 'start-page-set-' + width + '.png') });
  ok((await signIn(page, web)) === true, 'the next sign-in at the index goes on');
  await page.waitForURL(/network\.html#bank$/, { timeout: 15000 }).catch(() => {});
  ok(/network\.html#bank$/.test(page.url()), 'and lands on the start page (' + page.url().split('/').pop() + ')');
  await pressed(page, true);
  await page.waitForSelector('[data-testid="firmbank"]', { timeout: 25000 }).catch(() => {});
  await page.screenshot({ path: path.join(SHOTS, 'start-page-next-sign-in-' + width + '.png') });
  ok(errors.length === 0, 'no script errors' + (errors.length ? ' — ' + errors[0] : ''));
  await context.close();
}

async function otherLogin(browser, web) {
  const { context, page } = await session(browser, web, 'tara');
  ok((await signIn(page, web)) === false && /index\.html$/.test(page.url()), 'another login of the same business stays on the index');
  ok(rows.lena.start === 'network-bank' && !rows.tara.start, 'and the first login\'s choice is untouched');
  await context.close();
}

async function notOpen(browser, web, width) {
  rows.tara = { start: 'finance' };
  const { context, page } = await session(browser, web, 'tara', width);
  ok((await signIn(page, web)) === 'closed' && /index\.html$/.test(page.url()), 'a page the login may no longer open: the index');
  ok((await page.locator('[data-testid="start-closed"]').textContent()).indexOf('Your start page is not open to you now.') === 0, 'with one plain sentence');
  await page.screenshot({ path: path.join(SHOTS, 'start-page-closed-' + width + '.png') });
  await page.locator('[data-testid="start-remove"]').click();
  await page.waitForSelector('[data-testid="start-closed"]', { state: 'detached', timeout: 10000 }).catch(() => {});
  ok(!rows.tara.start && (await page.locator('[data-testid="start-closed"]').count()) === 0, 'and it can be removed there');
  await context.close();
}

async function backToUsual(browser, web) {
  const { context, page } = await session(browser, web, 'lena', 390);
  await page.goto(web.url('/network.html#bank'));
  ok(await pressed(page, true), 'at 390 the star shows it is the start page');
  ok((await button(page).boundingBox()).width <= 60, 'at 390 the star stands alone');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 391), 'at 390 no sideways scroll');
  await page.screenshot({ path: path.join(SHOTS, 'start-page-390.png') });
  await button(page).click();
  ok((await pressed(page, false)) && !rows.lena.start, 'press again: back to the usual first page');
  ok((await signIn(page, web)) === false && /index\.html$/.test(page.url()), 'and the next sign-in stays on the index');
  rows.lena.start = 'network-bank';
  await page.goto(web.url('/index.html?journals=1'));
  await page.waitForFunction(() => !!window.CBStartPage, null, { timeout: 25000 });
  ok((await page.evaluate(() => window.CBStartPage.afterSignIn('t', location.origin))) === false, 'an address with a place of its own is never overtaken');
  await context.close();
}

async function keptView(browser, web) {
  rows.lena = {};
  const { context, page } = await session(browser, web, 'lena');
  await page.goto(web.url('/network.html'));
  await page.locator('[data-testid="nw-view"]').selectOption('bank');
  await page.waitForSelector('[data-testid="firmbank"]', { timeout: 25000 }).catch(() => {});
  ok(rows.lena.netview === 'bank', 'the view chosen is kept (' + rows.lena.netview + ')');
  await page.goto(web.url('/network.html'));
  ok(await page.waitForSelector('[data-testid="firmbank"]', { timeout: 25000 }).then(() => true, () => false), 'Network opens on the view last chosen');
  await page.locator('[data-testid="nw-view"]').selectOption('all');
  await page.waitForSelector('[data-testid="nw-stores"]', { timeout: 15000 }).catch(() => {});
  await page.goto(web.url('/network.html'));
  ok(await page.waitForSelector('[data-testid="nw-stores"]', { timeout: 25000 }).then(() => true, () => false) && rows.lena.netview === 'all', 'and on All clients after that was chosen');
  await context.close();
}

/* the app's own sign-in (app.html): the real form, the same choice followed; a link typed before signing in is never overtaken */
async function appSignIn(browser, web, address, lands, what) {
  rows.lena = { start: 'network-bank' };
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', (route) => {
    const at = new URL(route.request().url());
    if (at.pathname === '/api/entities/register') return reply(route, { email: 'lena@example.com' });
    if (at.pathname === '/api/entities/verify') return reply(route, { token: token(), entity: { display_name: 'Wattle Ridge Practice (demo)' } });
    return standIn('lena')(route);
  });
  await page.addInitScript(() => { localStorage.setItem('cb_api_base', location.origin); });
  await page.goto(web.url(address));
  await page.locator('#l_id').fill('lena@example.com');
  await page.locator('#l_go').click();
  await page.locator('#l_otp').fill('123456');
  await page.locator('#l_go').click();
  await page.waitForURL(lands, { timeout: 25000 }).catch(() => {});
  ok(lands.test(page.url()), what + ' (' + page.url().split('/').pop() + ')' + (errors.length ? ' — ' + errors[0] : ''));
  await context.close();
}

(async () => {
  const web = await serve(), browser = await chromium.launch();
  try {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const width of [390, 1366]) { await notOpen(browser, web, width); await setAndLand(browser, web, width); }
    for (const step of [otherLogin, backToUsual, keptView]) await step(browser, web);
    await appSignIn(browser, web, '/app.html', /network\.html#bank$/, 'signing in on app.html lands on the start page');
    await appSignIn(browser, web, '/app.html#/app/chit/abc', /app\.html/, 'a link typed before signing in is not overtaken');
  } finally {
    await browser.close();
    web.srv.close();
  }
  console.log('\n  start-page: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
