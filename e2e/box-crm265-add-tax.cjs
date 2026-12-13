#!/usr/bin/env node
/**
 * e2e/box-crm265-add-tax.cjs - CRM-265 proven by clicks on a SIT box (11 Dec 2026): add a supplier in CRM with a spaced ABN, then New bill for that supplier does NOT ask for the ABN;
 * a bad ABN is refused in the sheet. Runs INSIDE the box's browser container (e2e/box-crm265-run.sh), against the box's own site and api.
 * OWNS     one fresh AU test shop (made through the same routes the pages call), the supplier add by clicks, the bill by clicks, shots at 1366 and 390.
 * MODE     --mode=fixed serves THIS branch's cap-crm-add.js into the page (a route over the one file; the box's other web files are its own);
 *          --mode=base serves develop's, and the walk must then see NO tax box and the bill ASK for the ABN (the proof that the change is what fixes it).
 * SIGN-IN  the tester code is read from the api container by the runner (env TC), never printed. Sample ABNs only: 12 345 679 016 (good), 12 345 678 901 (bad check digits).
 * RUN      BOX_RUN=1 TC=<template> node e2e/box-crm265-add-tax.cjs --mode=fixed --base=https://<box>.sslip.io --box=sit-au
 * CARD     11-crm-and-marketing/crm-parties
 */
'use strict';
const fs = require('fs'), path = require('path');
const PW = require('@playwright/test');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', ''), MODE = arg('mode', 'fixed'), TZ = 'Australia/Sydney', SHOTS = path.join(__dirname, 'shots');
const GOOD = '12 345 679 016', BAD = '12 345 678 901', SUPPLIER = 'Harbour Supplies Pty Ltd';
const hhmm = new Date().toTimeString().slice(0, 5).replace(':', '') + String(Date.now() % 100);
const HANDLE = 'crm265' + MODE + '-' + hhmm, EMAIL = HANDLE + '@test.chitbridge', DEVICE = 'crm265-' + HANDLE;
const results = [];
const check = (name, ok, saw) => { results.push({ name, ok: !!ok, saw: String(saw || '').slice(0, 300) }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (saw ? ' :: ' + String(saw).slice(0, 300) : '')); };

/** today's tester code in the box's zone (the template comes from the runner's env, never printed) */
function testerCode() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: arg('codetz', 'Etc/UTC'), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
  return process.env.TC.replace('{yymmdd}', p[0].slice(2) + p[1] + p[2]).replace('{yyyymmdd}', p[0] + p[1] + p[2]);
}
async function call(method, p, token, body) {
  const res = await fetch(BASE + p, { method, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEVICE }, token ? { authorization: 'Bearer ' + token } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await res.json(); } catch (_) { json = null; }
  return { status: res.status, body: json };
}
/** the shop is made by the routes the pages call: register, sign in (the tester code), country, books on */
async function makeShop() {
  const reg = await call('POST', '/api/entities/register', null, { email: EMAIL, user_id: HANDLE, display_name: 'Harbour Walk Cafe Pty Ltd - demo', context: { country: 'AU', currency_code: 'AUD', timezone: TZ } });
  console.log('register -> ' + reg.status);
  await call('POST', '/api/signin/ask', null, { mode: 'login', email: EMAIL });
  const verify = await call('POST', '/api/signin/verify', null, { mode: 'login', email: EMAIL, otp: testerCode() });
  if (!verify.body || !verify.body.token) throw new Error('sign-in refused ' + verify.status);
  const token = verify.body.token;
  const setup = await call('PUT', '/api/governance/country-setup', token, { country: 'AU', currency: 'AUD', fy_start_month: 7, timezone: TZ, tax: { registered: true, number: '00000000019', scheme: 'regular' }, particulars: { basis: 'cash', period: 'quarterly' }, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } });
  const books = await call('POST', '/api/books/enable', token, { start_date: '2026-07-01' });
  console.log('country-setup -> ' + setup.status + ' · books/enable -> ' + books.status);
  const me = (await call('GET', '/api/entities/me', token)).body.entity || {};
  return { token, me };
}
const source = (name) => fs.readFileSync(path.join(__dirname, 'cap-crm-add.' + name + '.js'), 'utf8');

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { token, me } = await makeShop();
  const browser = await PW.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-AU', timezoneId: TZ });
  const sess = JSON.stringify({ token, role: 'entity', name: me.display_name || HANDLE, entity: me.display_name || HANDLE, bridgeId: me.bridge_id || null, shop: 'open' });
  await ctx.addInitScript(([dev, ss]) => { try { localStorage.setItem('cb_device_id', dev); localStorage.setItem('cb_sess', ss); } catch (_) {} }, [DEVICE, sess]);
  await ctx.route(/\/app\/cap-crm-add\.js(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: source(MODE === 'fixed' ? 'fixed' : 'base') }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120)));
  const shot = (name, viewport) => page.screenshot({ path: path.join(SHOTS, MODE + '-' + name + '.png'), fullPage: false });
  const setView = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); };

  /* 1 - the sheet, at 1366 and at 390 */
  await page.goto(BASE + '/crm.html'); await page.waitForSelector('[data-testid=crm-add]', { timeout: 30000 });
  await page.getByTestId('crm-add').click();
  await page.getByTestId('crm-addq').fill(SUPPLIER); await page.waitForTimeout(1200);
  await page.getByTestId('crm-add-role-supplier').click();
  const boxCount = await page.getByTestId('crm-addtax').count();
  const label = boxCount ? (await page.locator('label:has([data-testid=crm-addtax])').first().innerText()).replace(/\s+/g, ' ').trim() : '';
  await shot('01-sheet-1366');
  await setView(390, 844); await shot('02-sheet-390'); await setView(1366, 800);
  if (MODE === 'fixed') {
    check('the sheet has ONE tax box labelled with the AU pack word', boxCount === 1 && /^ABN\b/.test(label), 'boxes ' + boxCount + ' label "' + label + '"');
    /* 2 - a bad ABN is refused in the sheet */
    await page.getByTestId('crm-addtax').fill(BAD);
    await page.getByTestId('crm-add-local-go').click(); await page.waitForTimeout(2500);
    const why = (await page.getByTestId('crm-addtax-why').innerText().catch(() => '')).trim();
    const open = await page.getByTestId('crm-add-sheet').isVisible().catch(() => false);
    check('a bad ABN is refused in the sheet (sentence under the box, sheet stays open)', open && /ABN/i.test(why), 'sheet open ' + open + ' · "' + why + '"');
    await shot('03-bad-abn-refused-1366'); await setView(390, 844); await shot('04-bad-abn-refused-390'); await setView(1366, 800);
    /* 3 - the spaced ABN is taken */
    await page.getByTestId('crm-addtax').fill(GOOD);
    await page.getByTestId('crm-add-local-go').click(); await page.waitForTimeout(3000);
    const closed = !(await page.getByTestId('crm-add-sheet').isVisible().catch(() => false));
    check('the spaced ABN is accepted and the sheet closes', closed, 'closed ' + closed);
    await shot('05-added-1366');
  } else {
    check('base (develop): the sheet has NO tax box', boxCount === 0, 'boxes ' + boxCount);
    await page.getByTestId('crm-add-local-go').click(); await page.waitForTimeout(3000);
  }
  const list = await call('GET', '/api/crm/parties?q=' + encodeURIComponent('Harbour Supplies'), token);
  const row = ((list.body && list.body.parties) || []).filter((p) => /Harbour Supplies/.test(p.display_name || p.name || ''))[0] || {};
  const stored = JSON.stringify(row.tax_ids || []);
  if (MODE === 'fixed') check('the supplier holds the ABN cleaned, as ABN', /"ABN"/.test(stored) && /12345679016/.test(stored), stored);
  else check('base (develop): the supplier holds no ABN', stored === '[]', stored);

  /* 4 - New bill for that supplier */
  await page.goto(BASE + '/accounts.html#payables'); await page.waitForSelector('#content', { timeout: 30000 }); await page.waitForTimeout(2500);
  await page.getByTestId('en-door-supplier_bill').click({ timeout: 20000 });
  await page.waitForSelector('[data-testid=doc-amount]', { timeout: 20000 });
  const party = page.locator('#bd_party');
  const value = await party.locator('option').evaluateAll((o, w) => { const hit = o.find((x) => x.textContent.indexOf(w) >= 0); return hit ? hit.value : null; }, 'Harbour Supplies');
  if (value !== null) await party.selectOption(value);
  const tax = page.locator('#bd_tax');
  if (await tax.count()) await tax.selectOption({ index: (await tax.locator('option').evaluateAll((o) => o.findIndex((x) => Number(x.value) === 10))) }).catch(() => {});
  await page.getByTestId('doc-amount').fill('220.00'); await page.waitForTimeout(500);
  await shot('06-bill-form-1366');
  await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await page.waitForTimeout(4500);
  const said = (await page.locator('[data-testid=doc-said]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  await shot('07-bill-after-save-1366'); await setView(390, 844); await shot('08-bill-after-save-390');
  if (MODE === 'fixed') check('New bill for that supplier does NOT ask for the ABN', !/ABN/i.test(said), said ? 'form said: ' + said : 'saved, no question');
  else check('base (develop): New bill asks for the ABN', /ABN/i.test(said), said);
  check('no page error', errors.length === 0, errors.join(' | '));
  fs.writeFileSync(path.join(SHOTS, MODE + '-result.json'), JSON.stringify({ mode: MODE, base: BASE, results }, null, 1));
  await browser.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.log('SCRIPT ERROR ' + (e && e.stack || e)); process.exit(2); });
