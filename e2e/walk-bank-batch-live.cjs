#!/usr/bin/env node
/**
 * e2e/walk-bank-batch-live.cjs — walk of Batch upload against a REAL api on a box: two owners upload statements, one upload is stopped; an accountant's firm is told plainly.
 * HAND    Alpha, file 1: 60 money-out lines 2.25, 3.25 ... 61.25 = 1,905.00, all taken by a rule. File 2: 30 lines 31.00 ... 31.29 = 934.35 taken, 10 with no rule wait.
 *         Beta: 600 lines = 12 x (2.25 ... 51.25) = 16,050.00. Stopped part way, the same file again: the two uploads together add 600 lines and 16,050.00, none twice.
 * CHECKS  at 1366 and 390, cream and dark: AA contrast of the status words and the amounts; a list that could not be read is said in words; every heading and button
 *         goes through the string layer (tx, the page's T( )); the second business shows nothing of the first; the accountant's firm sees no menu entry and one plain sentence.
 * Module paths the page loads at runtime: '/app/bank-batch-menu.js' · '/app/bank-batch-page.js'
 * CALLED BY a SIT box (not CI):  API=<api base> BASE=<page base> CODE=<tester code> node e2e/walk-bank-batch-live.cjs     OUT=<dir for pictures>
 * CARD    16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
// @type: system
const fs = require('fs'), path = require('path'), crypto = require('crypto');
if (!process.env.API || !process.env.CODE) { console.log('SKIP: API and CODE are not set: this runs on a SIT box'); process.exit(0); }
const { chromium } = require('playwright');
const API = process.env.API, BASE = process.env.BASE || process.env.API, CODE = process.env.CODE, OUT = process.env.OUT || 'e2e/shots';
const DEVICE = 'walk-bank-batch-0001', STAMP = Date.now().toString(36); /* clock-ok: a run name, not a day */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let pass = 0, fail = 0;
const ok = (cond, words) => { if (cond) { pass++; console.log('  ok  ' + words); } else { fail++; console.log('  XX  ' + words); } };

async function call(token, method, route, body, shop) {
  const headers = { 'content-type': 'application/json', 'x-device-id': DEVICE, 'idempotency-key': 'w-' + crypto.randomUUID() };
  if (token) headers.authorization = 'Bearer ' + token;
  if (shop) headers['x-cb-acting-as'] = shop.entity;
  const res = await fetch(API + route, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const answer = await res.json().catch(() => ({}));
  if (res.status >= 300) throw new Error(route + ' ' + res.status + ' ' + JSON.stringify(answer).slice(0, 300));
  return answer;
}
async function seat(tag, name) {
  const mail = 'walk-batch-' + tag + STAMP + '@test.chitbridge';
  await call('', 'POST', '/api/entities/register', { email: mail, user_id: tag + STAMP, display_name: name, context: { country: 'AU', currency_code: 'AUD', timezone: 'Australia/Sydney' } });
  await call('', 'POST', '/api/signin/ask', { mode: 'login', email: mail });
  const token = (await call('', 'POST', '/api/signin/verify', { mode: 'login', otp: CODE, email: mail })).token;
  const me = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()); /* the session's own claims */
  return { token, name, entity: me.identity_id, bridge: me.bridge_id };
}
async function client(tag, name) {
  const shop = await seat(tag, name);
  await call(shop.token, 'PUT', '/api/governance/country-setup', { country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: 'Australia/Sydney', tax: { registered: true, number: '12345679016', scheme: 'regular' }, particulars: { period: 'quarterly', basis: 'accrual' } });
  await call(shop.token, 'POST', '/api/books/enable', { walkin_grain: 'bill', start_date: '2026-07-01' });
  for (const words of ['phone plan', 'power supply', 'stationery co', 'fuel stop']) {
    const id = crypto.randomUUID();
    await call(shop.token, 'POST', '/api/books/bank/rules', { conditions: [{ act: 'save', id, side: 'out', when: { match: 'all', text: [{ field: 'description', op: 'has', value: words }] }, answer: { type: 'expense', class: 'bank_charges', tax_kind: 'gst_free', paid_from: 'bank' }, pack: 'AU@1.0.0' }] });
    await call(shop.token, 'POST', '/api/books/bank/rules', { conditions: [{ act: 'post_on', id, limit_minor: 10000 }] });
  }
  return shop;
}
async function connect(firm, shop) {
  const asked = await call(firm.token, 'POST', '/api/network/connections', { childBridgeId: shop.bridge, type: 'agency' });
  await call(shop.token, 'POST', '/api/network/connections/' + (asked.id || (asked.edge && asked.edge.id)) + '/approve', {});
  await call(shop.token, 'POST', '/api/books-grants', { grantee: firm.entity, preset: 'auditor', purpose: 'look at the books', expires_at: '2027-03-31', consent: true }); /* look only: the refused seat of the owners' walk; a firm that may post has its own walk (SEAT=firm) */
}

/** a made-up statement: rows of [date, words, amount in cents] */
function statement(rows) {
  let balance = 30000000;
  const money = (cents) => (cents / 100).toFixed(2);
  return Buffer.from('Bank Account,Date,Narrative,Debit Amount,Credit Amount,Balance\n' + rows.map(([date, words, cents]) => { balance -= cents; return ['032000123456', date, words, money(cents), '', money(balance)].join(','); }).join('\n') + '\n');
}
const RULED = ['PHONE PLAN', 'POWER SUPPLY', 'STATIONERY CO', 'FUEL STOP'];
const many = (count, date, mark, cents) => Array.from({ length: count }, (_, at) => [date, RULED[at % 4] + ' ' + mark + at, cents(at)]);
const FILES = {
  one: { name: 'alpha-july-statement-money-out-1905.csv', rows: many(60, '01/08/2026', 'A', (at) => 225 + at * 100) },
  two: { name: 'alpha-september.csv', rows: many(30, '20/09/2026', 'W', (at) => 3100 + at).concat(Array.from({ length: 10 }, (_, at) => ['20/09/2026', 'GARDEN SHED W' + (30 + at), 3130 + at])) },
  big: { name: 'beta-year-statement-money-out-16050.csv', rows: many(600, '03/08/2026', 'B', (at) => 225 + (at % 50) * 100) }
};

const errors = [];
async function open(browser, who, size, shop, extra) {
  const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, colorScheme: size.dark ? 'dark' : 'light' });
  await context.addInitScript(([session, device]) => { try { localStorage.setItem('cb_sess', session); localStorage.setItem('cb_device_id', device); } catch (e) { /* no store */ } }, [JSON.stringify({ token: who.token, role: 'entity', name: who.name, entity: who.name }), DEVICE]);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  if (extra) await extra(context);
  await page.goto(BASE + '/accounts.html' + (shop ? '?acting=' + shop.entity : '') + '#bankbatch');
  return { context, page };
}
const ready = (page) => page.waitForSelector('[data-testid=bbat-new]', { timeout: 60000 }).catch(async (failure) => {
  await page.screenshot({ path: path.join(OUT, 'stuck-' + page.viewportSize().width + '.png') });
  console.log('  .. stuck at ' + page.url() + ' · ' + (await page.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 300));
  throw failure;
});
const picture = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
const rows = (page) => page.$$('[data-testid=bbat-row]');
async function upload(page, file) {
  await page.click('[data-testid=bbat-new]');
  await page.waitForSelector('[data-testid=bbat-drop]', { timeout: 30000 });
  await page.setInputFiles('[data-testid=bbat-file]', { name: file.name, mimeType: 'text/csv', buffer: statement(file.rows) });
  await page.waitForSelector('[data-testid=bbat-go]', { timeout: 30000 });
  await page.click('[data-testid=bbat-go]');
  await page.waitForSelector('[data-testid=bbat-row]', { timeout: 60000 });
  await sleep(2000);
}
const list = async (who) => (await call(who.token, 'GET', '/api/books/bank/batches?limit=20'));
async function settled(who) {
  for (let turn = 0; turn < 200; turn++) { if (!(await list(who)).running) return; await sleep(3000); }
}
/** the AA contrast ratio of every matched element against the first painted ground behind it; the lowest one */
const lowestContrast = (page, selector) => page.$$eval(selector, (found) => {
  const channels = (css) => (css.match(/[\d.]+/g) || []).map(Number);
  const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ground = (node) => { for (let at = node; at; at = at.parentElement) { const c = channels(getComputedStyle(at).backgroundColor); if (c.length && (c.length < 4 || c[3] > 0.5)) return c; } return [255, 255, 255]; };
  return found.filter((node) => node.offsetParent && node.textContent.trim()).reduce((low, node) => {
    const a = light(channels(getComputedStyle(node).color)), b = light(ground(node));
    return Math.min(low, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05));
  }, 99);
});
const money = (rowsOf) => rowsOf.reduce((sum, row) => sum + Number(row.amount_minor), 0); /* sum-ok: a check against the hand figure */

async function walkAt(browser, size) {
  const label = size.width + (size.dark ? '-dark' : '');
  console.log('== ' + label);
  const tag = 'w' + size.width + (size.dark ? 'd' : '');
  const firm = await seat(tag + 'f', 'Harbour Accounting (demo)');
  const alpha = await client(tag + 'a', 'Load Show Alpha (demo)'), beta = await client(tag + 'b', 'Load Show Beta (demo)');
  await connect(firm, alpha);
  await connect(firm, beta);

  let seen = await open(browser, alpha, size);
  await ready(seen.page);
  await upload(seen.page, FILES.one);
  await upload(seen.page, FILES.two);
  await settled(alpha);
  await seen.context.close();

  seen = await open(browser, beta, size);
  await ready(seen.page);
  ok((await rows(seen.page)).length === 0, label + ': the second business shows none of the first one\'s uploads');
  await upload(seen.page, FILES.big);
  await seen.page.click('[data-testid=bbat-pause]:visible');
  await seen.page.waitForSelector('[data-testid=bbat-stop]:visible', { timeout: 40000 });
  await sleep(2000);
  await picture(seen.page, label + '-1-paused');
  await seen.page.click('[data-testid=bbat-stop]:visible');
  await sleep(5000);
  await picture(seen.page, label + '-2-stopped');
  const stopped = (await list(beta)).rows[0];
  ok(stopped.state === 'stopped' && stopped.added < 600, label + ': stopped part way (' + stopped.added + ' of 600 added)');
  await upload(seen.page, FILES.big);
  await settled(beta);
  await sleep(6000);
  await picture(seen.page, label + '-3-again');
  const after = (await list(beta)).rows;
  const added = after.reduce((sum, row) => sum + row.added, 0); /* sum-ok: a count of lines */
  ok(added === 600 && money(after) === 1605000, label + ': the stopped and the second upload together: 600 lines, 16,050.00, none twice (' + added + ' lines, ' + money(after) + ' minor)');
  await seen.context.close();

  seen = await open(browser, alpha, size);
  await ready(seen.page);
  await sleep(3000);
  await picture(seen.page, label + '-4-both-files');
  await seen.page.goto(BASE + '/accounts.html?again=1#/bankbatch'); /* the address our own links write */
  ok(await seen.page.waitForSelector('[data-testid=bbat-row]', { timeout: 60000 }).then(() => true, () => false), label + ': opened by the address #/bankbatch the list is drawn, never "Reading…" for good');
  const mine = (await list(alpha)).rows;
  const byName = (file) => mine.find((row) => row.file_name === file.name) || {};
  ok(byName(FILES.one).added === 60 && Number(byName(FILES.one).amount_minor) === 190500, label + ': file 1 adds 60 lines, 1,905.00');
  ok(byName(FILES.two).added === 30 && Number(byName(FILES.two).amount_minor) === 93435 && byName(FILES.two).wait === 10, label + ': file 2 adds 30 lines, 934.35, and 10 wait');
  const ratio = await lowestContrast(seen.page, '.bbat-st, .bbat-name, [data-testid=bbat-row] .btn, [data-testid=bbat-done]');
  ok(ratio >= 4.5, label + ': AA contrast of the status words, names, counts and buttons (lowest ' + ratio.toFixed(2) + ')');
  ok(await seen.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), label + ': no sideways scroll');
  const marked = await seen.page.evaluate(() => {
    const plain = window.tx, plainMany = window.txn;
    const afresh = () => { BBAT_PAGE.body.innerHTML = ''; window.bbatDraw(); }; /* built again from nothing: a kept button would keep its old words */
    window.tx = (...said) => '§' + plain(...said);
    window.txn = (...said) => '§' + plainMany(...said);
    afresh();
    const said = [...document.querySelectorAll('[data-testid=bbat-new], [data-testid=bbat-row] .btn, [data-testid=bbat-row] .bbat-st')].map((node) => node.textContent);
    window.tx = plain;
    window.txn = plainMany;
    afresh();
    return said.filter((words) => words.trim() && !words.includes('§'));
  });
  ok(!marked.length, label + ': the words go through the string layer' + (marked.length ? ' (not: ' + marked.join(' | ') + ')' : ''));
  await seen.context.close();

  seen = await open(browser, firm, size, alpha);
  const told = await seen.page.waitForSelector('[data-testid=bbat-refused]', { timeout: 60000 }).then((node) => node.innerText()).catch(() => '');
  await sleep(3000);
  ok(/owner of these books/.test(told) && !/not part of this access|no endpoint/.test(await seen.page.innerText('body')), label + ': the accountant is told plainly who can upload');
  ok(await seen.page.evaluate(() => ![...document.querySelectorAll('#nav .nav-btn')].some((node) => node.dataset.view === 'bankbatch')), label + ': the accountant\'s menu has no Batch upload entry');
  await picture(seen.page, label + '-5-accountant');
  await seen.context.close();

  seen = await open(browser, alpha, size, null, (context) => context.route('**/api/books/bank/batches**', (route) => route.abort()));
  const failed = await seen.page.waitForSelector('[data-testid=bbat-failed]', { timeout: 60000 }).then((node) => node.innerText()).catch(() => '');
  ok(failed.trim().length > 10 && !/TypeError|Failed to fetch|undefined/.test(failed), label + ': a list that could not be read is said in words ("' + failed.replace(/\s+/g, ' ').slice(0, 90) + '")');
  await picture(seen.page, label + '-6-unreadable');
  await seen.context.close();
}

/* ── AS THE ACCOUNTING FIRM (SEAT=firm) ──
 * HAND    300 money-out lines: 290 ruled, 2.25 to 51.25 five times over (50 amounts) and 2.25 to 41.25 once = 5 x 1,337.50 + 870.00 = 7,557.50; 10 with no rule wait.
 *         Stopped part way, the same file again: the two uploads together add 290 lines and 7,557.50; in the second, added + already there + waiting + to come = 300. */
const firmFile = { name: 'harbour-client-statement-money-out-7557.csv', rows: many(290, '05/08/2026', 'F', (at) => 225 + (at % 50) * 100).concat(Array.from({ length: 10 }, (_, at) => ['05/08/2026', 'GARDEN SHED F' + at, 9900 + at])) };
const acting = async (firm, shop, role) => {
  const res = await fetch(API + '/api/books/bank/batches?limit=20', { headers: { authorization: 'Bearer ' + firm.token, 'x-device-id': DEVICE, 'x-books-for': shop.entity, 'x-books-role': role || 'adviser' } });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};
async function grantedClient(firm, tag, name, terms) {
  const shop = await client(tag, name);
  const asked = await call(firm.token, 'POST', '/api/network/connections', { childBridgeId: shop.bridge, type: 'agency' });
  await call(shop.token, 'POST', '/api/network/connections/' + (asked.id || (asked.edge && asked.edge.id)) + '/approve', {});
  await call(shop.token, 'POST', '/api/books-grants', Object.assign({ grantee: firm.entity, purpose: 'accountant of the books', expires_at: '2027-03-31', consent: true }, terms));
  return shop;
}
/** the owner's own upload, so a list a firm may read has a line in it */
async function ownersUpload(shop) {
  const account = (await list(shop)).accounts[0].code;
  const text = statement(many(3, '06/08/2026', 'O', (at) => 1225 + at * 100)).toString();
  const kept = await call(shop.token, 'POST', '/api/books/bank/statement-files', { account, currency: 'AUD', name: 'owner-own-upload.csv', text, period_from: '2026-08-06', period_to: '2026-08-06', sha256: crypto.createHash('sha256').update(text, 'utf8').digest('hex') });
  await call(shop.token, 'POST', '/api/books/bank/batches', { account, file_id: kept.file.id });
  await settled(shop);
}
const FIVE = (row) => [row.total, row.added, row.there, row.wait, row.todo];
const adds = (row) => row.added + row.there + row.wait + row.todo === row.total; /* sum-ok: counts of lines */
const menuEntry = (page) => page.evaluate(() => !!document.querySelector('#nav .nav-btn[data-view="bankbatch"]'));
const bodyText = async (page) => (await page.innerText('body')).replace(/\s+/g, ' ');
/** the figures of the first opened line as the page shows them */
const shown = (page) => page.evaluate(() => { const box = document.querySelector('[data-testid=bbat-facts]'); return box ? [...box.children].map((one) => one.querySelector('b').textContent + ' ' + one.querySelector('span').textContent).join(' | ') : ''; });
const openFirst = async (page) => { if (!(await page.$('[data-testid=bbat-facts]:visible'))) await page.click('[data-testid=bbat-row] button, [data-testid=bbat-row]'); await page.waitForSelector('[data-testid=bbat-facts]', { timeout: 15000 }); };

async function walkFirm(browser, size) {
  const label = 'firm-' + size.width;
  console.log('== ' + label);
  const tag = 'f' + size.width;
  const firm = await seat(tag + 'f', 'Harbour Accounting (demo)');
  const posts = await grantedClient(firm, tag + 'a', 'Posting Client (demo)', { preset: 'adviser', posting: 'adviser_posts' });
  const prepares = await grantedClient(firm, tag + 'b', 'Prepare Client (demo)', { preset: 'adviser', posting: 'owner_approves' });
  const looks = await grantedClient(firm, tag + 'c', 'Look Only Client (demo)', { preset: 'auditor' });
  const blind = await grantedClient(firm, tag + 'd', 'No Costs Client (demo)', { preset: 'adviser', posting: 'adviser_posts', can_see_costs: false });
  for (const shop of [prepares, looks, blind]) await ownersUpload(shop);

  const consoleSaid = [];
  const watch = (page) => page.on('console', (m) => { if (m.type() === 'error') consoleSaid.push(m.text().slice(0, 200)); });
  let seen = await open(browser, firm, size, posts, async (context) => context.on('page', watch));
  await seen.page.evaluate(() => { location.hash = '#bank'; });
  const came = await seen.page.waitForFunction(() => !!document.querySelector('#nav .nav-btn[data-view="bankbatch"]'), null, { timeout: 30000 }).then(() => true).catch(() => false);
  ok(came, label + ': the menu entry comes by itself for a client who lets the firm post');
  await seen.page.evaluate(() => { location.hash = '#bankbatch'; });
  await ready(seen.page);
  await picture(seen.page, label + '-1-empty');
  await seen.page.click('[data-testid=bbat-new]');
  await seen.page.waitForSelector('[data-testid=bbat-drop]', { timeout: 30000 });
  await seen.page.setInputFiles('[data-testid=bbat-file]', { name: firmFile.name, mimeType: 'text/csv', buffer: statement(firmFile.rows) });
  await seen.page.waitForSelector('[data-testid=bbat-go]', { timeout: 30000 });
  await picture(seen.page, label + '-2-sheet');
  await seen.page.click('[data-testid=bbat-go]');
  await seen.page.waitForSelector('[data-testid=bbat-row]', { timeout: 60000 });
  await openFirst(seen.page);
  for (let turn = 0; turn < 60; turn++) { if ((await acting(firm, posts)).body.rows[0].added > 0) break; await sleep(500); } /* some lines are in before it is paused */
  await seen.page.click('[data-testid=bbat-pause]:visible');
  await seen.page.waitForSelector('[data-testid=bbat-go]:visible', { timeout: 40000 });
  await sleep(3000);
  let row = (await acting(firm, posts)).body.rows[0];
  ok(row.state === 'paused' && adds(row) && row.added > 0 && row.todo > 0, label + ': paused, read back from the server: lines, added, there, waiting, to come = ' + FIVE(row).join(', '));
  const onPage = await shown(seen.page);
  console.log('  .. on the page: ' + onPage);
  ok(onPage.includes(row.added + ' added to the books') && onPage.includes(row.todo + ' still to come'), label + ': the paused page shows what the server holds, the line in hand included');
  await picture(seen.page, label + '-3-paused');
  const wasAdded = row.added;
  await seen.page.click('[data-testid=bbat-go]:visible');
  await sleep(4000);
  row = (await acting(firm, posts)).body.rows[0];
  ok(row.added > wasAdded && adds(row), label + ': go on: added moved from ' + wasAdded + ' to ' + row.added + ' (' + row.state + ')');
  await seen.page.click('[data-testid=bbat-pause]:visible');
  await seen.page.waitForSelector('[data-testid=bbat-stop]:visible', { timeout: 40000 });
  await seen.page.click('[data-testid=bbat-stop]:visible');
  await sleep(5000);
  const stopped = (await acting(firm, posts)).body.rows[0];
  ok(stopped.state === 'stopped' && adds(stopped) && stopped.added < 290, label + ': stopped, read back: ' + FIVE(stopped).join(', ') + ', added ' + stopped.amount_minor + ' minor');
  console.log('  .. on the page: ' + (await shown(seen.page)));
  await picture(seen.page, label + '-4-stopped');
  await upload(seen.page, firmFile);
  for (let turn = 0; turn < 200; turn++) { if (!(await acting(firm, posts)).body.running) break; await sleep(3000); }
  await sleep(6000);
  const both = (await acting(firm, posts)).body.rows;
  const again = both[0];
  ok(again.state === 'finished' && adds(again) && again.there === stopped.added && again.wait === 10 && both.reduce((sum, one) => sum + one.added, 0) === 290 && money(both) === 755750, /* sum-ok: a count of lines */
    label + ': the same file again: ' + FIVE(again).join(', ') + '; both together 290 lines, ' + money(both) + ' minor');
  await openFirst(seen.page);
  console.log('  .. on the page: ' + (await shown(seen.page)));
  console.log('  .. starters as the list names them: ' + both.map((one) => (one.by_owner ? 'Owner' : one.by_name)).join(' · '));
  await picture(seen.page, label + '-5-again');
  ok(await seen.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), label + ': no sideways scroll');
  ok(!consoleSaid.length, label + ': no console error for the posting client' + (consoleSaid.length ? ': ' + [...new Set(consoleSaid)].slice(0, 4).join(' | ') : ''));
  await seen.context.close();

  for (const [kind, shop, role] of [['prepare', prepares, 'adviser'], ['look', looks, 'auditor'], ['blind', blind, 'adviser']]) {
    consoleSaid.length = 0;
    seen = await open(browser, firm, size, shop, async (context) => context.on('page', watch));
    await sleep(14000);
    const server = await acting(firm, shop, role);
    const entry = await menuEntry(seen.page);
    const offers = await seen.page.$$eval('[data-testid=bbat-new], [data-testid=bbat-pause], [data-testid=bbat-go], [data-testid=bbat-stop]', (found) => found.filter((node) => node.offsetParent).map((node) => node.textContent.trim()));
    console.log('  .. ' + kind + ': server list ' + server.status + ', menu entry ' + entry + ', buttons [' + offers.join(', ') + '], page says: ' + (await bodyText(seen.page)).split('Batch upload').slice(-1)[0].slice(0, 320));
    await picture(seen.page, label + '-6-' + kind);
    ok(!offers.length, label + ': ' + kind + ': no button the server would refuse is offered');
    ok(/accountant whose access posts bank lines/.test(await bodyText(seen.page)), label + ': ' + kind + ': the page says who can start one');
    ok(!consoleSaid.length, label + ': ' + kind + ': no console error' + (consoleSaid.length ? ': ' + [...new Set(consoleSaid)].slice(0, 4).join(' | ') : ''));
    await seen.context.close();
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const sizes = [{ width: 1366, height: 760 }, { width: 390, height: 780 }].concat(process.env.SEAT === 'firm' ? [] : [{ width: 1366, height: 760, dark: true }]);
  for (const size of sizes) {
    await (process.env.SEAT === 'firm' ? walkFirm : walkAt)(browser, size).catch((e) => { fail++; console.log('  XX  ' + size.width + ': ' + String(e.message || e).slice(0, 400)); });
  }
  ok(!errors.length, 'no page error' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 6).join(' | ') : ''));
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
