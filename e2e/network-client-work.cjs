#!/usr/bin/env node
/* network-client-work.cjs - requirement 23 step e: "Client work" and "Returns due" as views of the Network page: the firm's own client list (app/books-practice.js) drawn there, against a stand-in api inside the page.
 * Proof at 7 and 150 clients, 1366 / 1100 / 390: the views are in the dropdown; the list holds every client; Returns due puts the nearest return first; Add a client opens the sheet; a client opens and Back returns to the chosen view.
 * NOT proved here: figures against a server. Pictures: e2e/shots/network-{work,returns}-{7,150}-{1366,1100,390}.png
 * Run: node e2e/network-client-work.cjs */
'use strict';
const { chromium } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const { serve } = require('./lib/serve.cjs');
const { SEVEN, MANY, answer, token } = require('./lib/firm-bank-standin.cjs');
const SHOTS = path.join(__dirname, 'shots');
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else fail++; console.log((cond ? '  ok  ' : '  XX  ') + what); };
const reply = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
const grants = (clients) => ({ received: clients.map((c) => ({ grantor_entity: c.entity_id, grantor_name: c.name, state: 'live', preset: 'auditor' })), given: [] });

/** who works on each client: every fourth is mine, every third of the rest is a colleague's, the others nobody's */
const held = (n) => (n % 4 === 0 ? [{ actor_id: 'ent-firm', name: 'You (demo)' }] : n % 3 === 0 ? [{ actor_id: 'actor-asha', name: 'Asha (demo)' }] : []);
const ASK = { edge_id: 'edge-1', name: 'Fernbrook Dairy (demo)', country: 'AU' };

function practice(clients) {
  const out = answer(clients);
  out.clients.forEach((c, n) => { c.holders = held(n); });
  out.may_assign = true;
  return out;
}
const PEOPLE = [{ actor_id: 'ent-firm', display_name: 'You (demo)', job_assignable: true, open_load: 2 }, { actor_id: 'actor-asha', display_name: 'Asha (demo)', job_assignable: true, open_load: 1 }];

function standIn(clients, writes) {
  return (route) => {
    const at = new URL(route.request().url());
    if (at.pathname === '/api/actors') return reply(route, { actors: PEOPLE, total: PEOPLE.length, limit: 200, may_assign: true });
    if (at.pathname === '/api/chits/assign-bulk') { writes.push(route.request().postDataJSON()); return reply(route, { ok: true, assigned: 1, skipped: [], previous: [] }); }
    if (at.pathname === '/api/books-grants/journals') return reply(route, { rows: [], total: 0, page: 1, limit: 200, has_more: false });
    if (at.pathname === '/api/books-grants/practice') return reply(route, practice(clients));
    if (at.pathname === '/api/books-grants') return reply(route, grants(clients));
    if (at.pathname === '/api/network/asks') return reply(route, { to_me: [ASK] });
    if (at.pathname === '/api/entities/me') return reply(route, { entity: { display_name: 'Wattle Ridge Practice (demo)', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', cur: 'AUD' }, is_practice: true } });
    return reply(route, route.request().method() === 'GET' ? {} : { ok: true });
  };
}

async function look(browser, web, clients, width) {
  const tag = clients.length + ' @' + width;
  const context = await browser.newContext({ viewport: { width, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [], writes = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', standIn(clients, writes));
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_api_base', location.origin);
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
    localStorage.setItem('cb_locale', 'en-AU');
  }, token());
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, 'network-' + name + '-' + clients.length + '-' + width + '.png') });
  await page.goto(web.url('/network.html?api=' + encodeURIComponent(web.url('')) + '#work'));
  const list = page.locator('[data-testid="practice-list"] [data-row]');
  const drawn = await list.first().waitFor({ timeout: 25000 }).then(() => true, () => false);
  ok(drawn, tag + ' · Client work is drawn (errors: ' + errors.slice(0, 2).join(' | ') + ')');
  await shot('work');
  if (!drawn) return context.close();
  const view = page.locator('[data-testid="nw-view"]');
  ok((await view.inputValue()) === 'work', tag + ' · the dropdown says Client work');
  ok((await view.count()) === 1, tag + ' · one dropdown');
  ok((await page.locator('[data-testid="practice"]').textContent()).indexOf(clients.length + ' clients') >= 0, tag + ' · every client is counted');
  ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width + 1, tag + ' · no sideways scroll');
  await page.locator('[data-testid="practice-add-client"]').click();
  ok(await page.locator('[data-testid="ac-name"]').isVisible(), tag + ' · Add a client opens its sheet here');
  await page.locator('[data-testid="ac-cancel"]').click();
  const words = async () => ((await page.locator('[data-testid="practice"]').textContent()) || '');
  const workSays = await words();
  ok(/Waiting for you/.test(workSays) && /Still to check/.test(workSays) && !/Money:/.test(workSays), tag + ' · Client work is grouped by what is left to do, no money heading');
  ok((await page.locator('[data-testid="practice-waiting-row"]').count()) === 1, tag + ' · the business waiting to connect is shown with Accept and Refuse');
  const mine = page.locator('[data-testid="assign-views"] button', { hasText: 'Mine' }).first();
  if (await mine.count()) {
    await mine.click();
    await page.waitForTimeout(800);
    const shownRows = await list.count();
    ok(shownRows > 0 && shownRows <= Math.ceil(clients.length / 4), tag + ' · Mine narrows the list to the clients I work on (' + shownRows + ')');
    await shot('mine');
    await mine.click();
    await page.waitForTimeout(800);
  } else ok(false, tag + ' · the Mine view is offered');
  if (width > 700) {
    await page.locator('[data-testid="assign-chip"]').first().click().catch((error) => errors.push('chip: ' + error.message.slice(0, 120)));
    const asha = page.locator('[data-testid="assign-person-actor-asha"]');
    const picker = await asha.waitFor({ timeout: 8000 }).then(() => true, () => false);
    ok(picker, tag + ' · a press on who works on it opens the people');
    if (picker) await asha.click();
    await page.waitForTimeout(1200);
    ok(writes.length === 1, tag + ' · choosing a person writes the assignment once (' + writes.length + ')');
  }
  const journals = page.locator('[data-testid="practice"] button', { hasText: 'Journals' }).first();
  if (await journals.count()) {
    await journals.click();
    await page.waitForTimeout(1500);
    await shot('journals');
    const back = page.locator('[data-testid="practice"] button, [data-testid="practice"] a', { hasText: /Back|←/ });
    const backs = await back.count();
    ok(backs === 1, tag + ' · Journals has one way back (' + backs + ')');
    ok(backs === 1 && /Back to Client work/.test(await back.first().textContent()), tag + ' · and it names the view it was opened from');
    if (backs) await back.first().click();
    await page.waitForTimeout(1500);
    ok((await list.count()) > 0, tag + ' · back from Journals to the client list (' + page.url().slice(-30) + ')');
  } else ok(false, tag + ' · Journals is offered');
  await view.selectOption('due');
  await page.waitForTimeout(1500);
  ok((await view.inputValue()) === 'due' && page.url().endsWith('#due'), tag + ' · Returns due is chosen');
  const dueSays = await words();
  ok(/Overdue/.test(dueSays) && /Due this week/.test(dueSays) && /Due later/.test(dueSays) && !/Money:/.test(dueSays), tag + ' · Returns due is grouped by due date, no money heading');
  const firstRow = (await list.first().textContent().catch(() => '')) || '';
  ok(/days late/.test(firstRow), tag + ' · the oldest late return stands first (' + firstRow.slice(0, 60) + ')');
  await shot('returns');
  await list.first().locator('a').first().click().catch((error) => errors.push('open: ' + error.message.slice(0, 120)));
  await page.waitForTimeout(2000);
  ok(/open=|\/accounts|audit/.test(page.url()), tag + ' · a client opens: ' + page.url().slice(-70));
  await page.goBack();
  await page.waitForTimeout(3000);
  ok((await view.count()) === 1 && (await view.inputValue().catch(() => '')) === 'due',tag + ' · Back returns to Returns due (' + page.url().slice(-40) + ')');
  ok(errors.length === 0, tag + ' · no script errors' + (errors.length ? ' — ' + errors[0] : ''));
  await context.close();
}

/** nobody's clients: an ordinary shop, a practice with none yet, and a list that cannot be read */
async function none(browser, web, who) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', (route) => {
    const at = new URL(route.request().url());
    if (at.pathname === '/api/entities/me') return reply(route, { entity: { display_name: 'Heath Lane Store (demo)', currency_code: 'AUD', country: 'AU', locale: { format: 'en-AU', cur: 'AUD' }, is_practice: who.practice } });
    if (at.pathname === '/api/books-grants/practice') return who.failed ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : reply(route, { own_trade: !who.practice, clients: [] });
    if (at.pathname === '/api/books-grants') return reply(route, grants([]));
    if (at.pathname === '/api/network/asks') return reply(route, { to_me: [] });
    return reply(route, route.request().method() === 'GET' ? {} : { ok: true });
  });
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_api_base', location.origin);
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Heath Lane Store (demo)' }));
    localStorage.setItem('cb_locale', 'en-AU');
  }, token());
  let visit = 0; /* a new address each time: a change after # alone does not load the page */
  const open = (view) => page.goto(web.url('/network.html?api=' + encodeURIComponent(web.url('')) + '&visit=' + (visit += 1) + view));
  const seen = (selector) => page.locator(selector).first().waitFor({ timeout: 25000 }).then(() => true, () => false);
  await who.expect({ open, seen, page });
  ok(errors.length === 0, who.tag + ' · no script errors' + (errors.length ? ' — ' + errors[0] : ''));
  await context.close();
}

const NOBODY = [
  { tag: 'a shop with no client', practice: false, expect: async ({ open, seen, page }) => {
    for (const view of ['#work', '#due', '#bank']) {
      await open(view);
      ok(await seen('[data-testid="nw-none"]'), 'a shop with no client · ' + view + ' opens on My network');
      ok(page.url().indexOf('#') < 0 && (await page.locator('[data-testid="nw-view"]').count()) === 0, 'a shop with no client · ' + view + ' leaves no client view and no word in the address');
    }
  } },
  { tag: 'a practice with no client yet', practice: true, expect: async ({ open, seen }) => {
    await open('#work');
    ok(await seen('[data-testid="practice-add-client"]'), 'a practice with no client yet · Client work offers Add a client');
    ok(await seen('text=Add your first client'), 'a practice with no client yet · and says so in words');
  } },
  { tag: 'a list that cannot be read', practice: true, failed: true, expect: async ({ open, seen }) => {
    await open('#work');
    ok(await seen('[data-testid="practice-failed"]'), 'a list that cannot be read · said on the page, not a bare box');
  } }
];

/** an assignment made while looking at everyone: the person is still looking at everyone afterwards */
async function viewKept(browser, web) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [], writes = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', standIn(SEVEN, writes));
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_api_base', location.origin);
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
    localStorage.setItem('cb_locale', 'en-AU');
  }, token());
  await page.goto(web.url('/network.html?api=' + encodeURIComponent(web.url('')) + '#work'));
  const list = page.locator('[data-testid="practice-list"] [data-row]'), everyone = page.locator('[data-testid="assign-views-held-all"]');
  await everyone.click({ timeout: 25000 }).catch((error) => errors.push('everyone: ' + error.message.slice(0, 120)));
  await page.waitForTimeout(800);
  await page.locator('[data-testid="assign-held"][data-as-held="0"]').first().click({ timeout: 8000 }).catch((error) => errors.push('held by: ' + error.message.slice(0, 120)));
  await page.locator('[data-testid="assign-person-actor-asha"]').click({ timeout: 8000 }).catch((error) => errors.push('person: ' + error.message.slice(0, 120)));
  await page.waitForTimeout(2000);
  ok(writes.length === 1, 'after an assignment · written once (' + writes.length + ')');
  ok((await everyone.getAttribute('aria-selected').catch(() => '')) === 'true' && (await list.count()) === SEVEN.length, 'after an assignment · still looking at everyone (' + (await list.count()) + ' rows)');
  ok(errors.length === 0, 'after an assignment · no script errors' + (errors.length ? ' — ' + errors[0] : ''));
  await context.close();
}

/** two firms one after the other in one browser: nothing of the first firm's clients is left for the second */
async function twoFirms(browser, web) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  const other = 'x.' + Buffer.from(JSON.stringify({ identity_id: 'ent-firm-b', identity_type: 'entity', exp: 4102444800 })).toString('base64url') + '.x';
  const theirs = SEVEN.map((c) => Object.assign(JSON.parse(JSON.stringify(c)), { entity_id: 'b-' + c.entity_id, name: 'Northgate ' + c.entity_id.slice(-4) + ' (demo)' }));
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  await page.route('**/api/**', (route) => standIn((route.request().headers().authorization || '').indexOf(other) >= 0 ? theirs : SEVEN, [])(route));
  await page.goto(web.url('/network.html?api=' + encodeURIComponent(web.url(''))));
  let visit = 0;
  const signIn = async (tok, id, view) => {
    await page.evaluate(([t, i]) => {
      localStorage.setItem('cb_api_base', location.origin);
      localStorage.setItem('cb_sess', JSON.stringify({ token: t, identity_id: i, identity_type: 'entity', display_name: 'A practice (demo)' }));
      localStorage.setItem('cb_locale', 'en-AU');
    }, [tok, id]);
    await page.goto(web.url('/network.html?api=' + encodeURIComponent(web.url('')) + '&visit=' + (visit += 1) + view));
    await page.locator('[data-testid="practice-list"] [data-row], [data-testid="firm-bank"] [data-row]').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1500);
    return (await page.locator('body').textContent()) || '';
  };
  const names = (says, list) => list.filter((c) => says.indexOf(c.name) >= 0).length;
  for (const view of ['#work', '#bank']) {
    const first = await signIn(token(), 'ent-firm', view);
    ok(names(first, SEVEN) > 0 && names(first, theirs) === 0, 'two firms · ' + view + ' · the first firm sees its own clients');
    const second = await signIn(other, 'ent-firm-b', view);
    ok(names(second, theirs) > 0 && names(second, SEVEN) === 0, 'two firms · ' + view + ' · the second firm sees its own clients and none of the first\'s');
  }
  ok(errors.length === 0, 'two firms · no script errors' + (errors.length ? ' — ' + errors[0] : ''));
  await context.close();
}

(async () => {
  const web = await serve(), browser = await chromium.launch();
  try {
    fs.mkdirSync(SHOTS, { recursive: true });
    for (const clients of [SEVEN, MANY]) {
      for (const width of [1366, 1100, 390]) await look(browser, web, clients, width);
    }
    for (const who of NOBODY) await none(browser, web, who);
    await viewKept(browser, web);
    await twoFirms(browser, web);
  } finally {
    await browser.close();
    web.srv.close();
  }
  console.log('\n  network-client-work: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
