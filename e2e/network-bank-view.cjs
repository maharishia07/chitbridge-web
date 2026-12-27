#!/usr/bin/env node
/* network-bank-view.cjs - requirement 23: "Bank against books" as a view of the Network page, painted in a real browser against a stand-in api inside the page (nothing leaves the browser).
 * Proof at 7 and 150 clients: the four counts equal the rows each one lists; the list holds every client; the views are a dropdown; one row above the list from 1100 px up; at 390 the counts
 * and Client + Difference stand without sideways scroll; Filters narrows the list; Requests shows its number; "Add a client" is not drawn until its function is there; "All clients" and
 * "Client admin" (today's work list, unchanged) stay reachable. Pictures: e2e/shots/network-bank-{7,150}-{1366,1138,1100,390}.png
 * NOT proved here: that a difference equals the client's own Bank page (that needs a server with books). Covers public/app/network-bank.js, books-practice-bank.js (row form).
 * Run: node e2e/network-bank-view.cjs */
'use strict';
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { serve } = require('./lib/serve.cjs');
const { SEVEN, MANY, answer, token, id } = require('./lib/firm-bank-standin.cjs');
const SHOTS = path.join(__dirname, 'shots');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else fail++; console.log((cond ? '  ok  ' : '  XX  ') + what); };
const reply = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const grants = (clients) => ({ received: clients.map((c) => ({ grantor_entity: c.entity_id, grantor_name: c.name, state: 'live', preset: 'auditor' })), given: [] });
const ASKS = { to_me: [{ edge_id: 'e1', name: 'Kestrel Print Works (demo)' }, { edge_id: 'e2', name: 'Gull Street Dental (demo)' }] };

function standIn(clients) {
  return (route) => {
    const at = new URL(route.request().url());
    if (at.pathname === '/api/books-grants/practice') return reply(route, answer(clients));
    if (at.pathname === '/api/books-grants') return reply(route, grants(clients));
    if (at.pathname === '/api/network/asks') return reply(route, ASKS);
    if (at.pathname === '/api/entities/me') return reply(route, { is_practice: true, entity: { display_name: 'Wattle Ridge Practice (demo)', currency_code: 'AUD', country: 'AU' } });
    return reply(route, route.request().method() === 'GET' ? {} : { ok: true });
  };
}

async function open(browser, web, clients, width) {
  const context = await browser.newContext({ viewport: { width, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', standIn(clients));
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_api_base', location.origin);
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
    localStorage.setItem('cb_locale', 'en-AU');
  }, token());
  await page.goto(web.url('/network.html?api=' + encodeURIComponent(web.url('')) + '#bank'));
  return { context, page, errors };
}

const rows = (page) => page.locator('.bpb-row').count();

async function counts(page, tag) {
  for (const pick of ['agree', 'differ', 'unchecked', 'all']) {
    const tile = page.locator('[data-testid="firmbank-tile-' + pick + '"]');
    const said = Number(await tile.locator('b').textContent());
    await tile.click();
    const listed = await rows(page);
    ok(said === listed, tag + ' · ' + pick + ': count ' + said + ' = rows ' + listed);
  }
}

async function layout(page, tag, width) {
  const at = await page.evaluate(() => ({
    top: Math.round(document.querySelector('.bpb-row').getBoundingClientRect().top),
    row: Math.round(document.querySelector('.bpb-one').getBoundingClientRect().height),
    wide: document.documentElement.scrollWidth
  }));
  ok(at.wide <= width + 1, tag + ' · no sideways scroll (' + at.wide + ')');
  if (width >= 1100) ok(at.row <= 52, tag + ' · one row above the list (' + at.row + ' px)');
  if (width === 1366) ok(at.top <= 170, tag + ' · first client row at ' + at.top + ' px');
  if (width === 390) ok((await page.locator('.bpb-row td.bpb-wide').first().isVisible()) === false, tag + ' · a phone shows Client and Difference');
  /* what the drawing shows and a count cannot: the month squares are painted, the chosen count is boxed, a client's name stands on one line on a wide screen */
  const look = await page.evaluate(() => ({
    square: getComputedStyle(document.querySelector('.bpb-sq i:not(.none):not(.early)')).backgroundColor,
    boxed: getComputedStyle(document.querySelector('.bpb-t button[aria-pressed=true]')).borderTopWidth,
    name: Math.round(document.querySelector('.bpb-row .bpb-name b').getClientRects().length)
  }));
  ok(look.square !== 'rgba(0, 0, 0, 0)', tag + ' · the month squares are painted (' + look.square + ')');
  ok(look.boxed === '2px', tag + ' · the chosen count is boxed');
  const missing = page.locator('.bpb-sq i.none');
  if (width > 700 && (await missing.count())) ok((await missing.first().evaluate((node) => getComputedStyle(node).borderTopStyle)) === 'dashed', tag + ' · a missing month is drawn as a dashed square');
  if (width >= 1100) ok(await page.evaluate(() => { const box = document.querySelector('.bpb-wrap'); return box.scrollWidth <= box.clientWidth + 1; }), tag + ' · every column is in sight, Why too');
  if (width >= 1100) ok((await page.locator('.bpb-row .bpb-name b').first().evaluate((node) => node.offsetHeight)) <= 26, tag + ' · a client name stands on one line');
}

async function rowButtons(page, tag, clients) {
  ok((await page.locator('[data-testid="nw-requests"]').textContent()).trim() === 'Requests 2', tag + ' · Requests with its number');
  ok((await page.locator('[data-testid="nw-add-client"]').count()) === 0, tag + ' · no Add a client button until its function is there');
  await page.locator('[data-testid="firmbank-filters"] summary').click();
  await page.locator('[data-testid="firmbank-filt-status"]').selectOption('help');
  ok((await rows(page)) === 0, tag + ' · the Status filter narrows the list');
  await page.locator('[data-testid="firmbank-filt-status"]').selectOption('');
  ok((await rows(page)) === clients.length, tag + ' · and gives it back');
  await page.locator('[data-testid="firmbank-filters"] summary').click();
}

async function otherViews(page, tag) {
  await page.locator('[data-testid="nw-view"]').selectOption('all');
  ok(await page.waitForSelector('[data-testid="nw-stores"]', { timeout: 10000 }).then(() => true, () => false), tag + ' · All clients is the list as before');
  await page.locator('[data-testid="nw-view"]').selectOption('admin');
  ok(await page.waitForSelector('[data-testid="firmbank-back"]', { timeout: 25000 }).then(() => true, () => false), tag + ' · Client admin opens the work list, not the bank view');
}

async function look(browser, web, clients, width) {
  const tag = clients.length + ' @' + width;
  const { context, page, errors } = await open(browser, web, clients, width);
  const drawn = await page.waitForSelector('[data-testid="firmbank"]', { timeout: 25000 }).then(() => true, () => false);
  ok(drawn, tag + ' · the view is drawn (errors: ' + errors.slice(0, 2).join(' | ') + ')');
  await page.screenshot({ path: path.join(SHOTS, 'network-bank-' + clients.length + '-' + width + '.png') });
  if (drawn) {
    ok((await page.locator('[data-testid="nw-view"]').inputValue()) === 'bank', tag + ' · the dropdown says Bank against books');
    ok((await page.locator('[data-testid="firmbank-list"]').count()) === 0, tag + ' · no second way to a list inside the view');
    ok((await rows(page)) === clients.length, tag + ' · every client is listed');
    await layout(page, tag, width);
    await counts(page, tag);
    await rowButtons(page, tag, clients);
    if (clients.length === 7) ok((await page.locator('[data-testid="firmbank-row-' + id(2) + '"]').textContent()).indexOf('1,078.00') >= 0, tag + ' · the difference is the server\'s figure');
    await otherViews(page, tag);
    ok(errors.length === 0, tag + ' · no script errors' + (errors.length ? ' — ' + errors[0] : ''));
  }
  await context.close();
}

(async () => {
  const web = await serve(), browser = await chromium.launch();
  try {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const clients of [SEVEN, MANY]) {
      for (const width of [1366, 1138, 1100, 390]) await look(browser, web, clients, width);
    }
  } finally {
    await browser.close();
    web.srv.close();
  }
  console.log('\n  network-bank-view: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
