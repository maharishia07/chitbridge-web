#!/usr/bin/env node
/**
 * e2e/box-cc1217-party-number.cjs - CC-8 follow-up proven by clicks on a SIT box, in ANY country (17 Dec 2026): the tax number typed ONCE on the CRM add sheet (the party list's one home)
 * is what New bill reads, so the bill never asks for it again; the posted bill then shows on that same party's row (the CC-2 reading: the figure lands on the supplier picked).
 * OWNS     one fresh test shop per country (made through the routes the pages call), the supplier add by clicks, the bill by clicks, shots.
 * COUNTRY  --country=IN|AU|AE|NZ. The pack decides the word and the check; this file holds made-up sample numbers per country and no tax word of its own (it reads the box's label back).
 *          A country whose pack names no tax-id word (NZ today) has no box on the sheet: the run says so (n/a-why) and checks only that the bill still asks in words.
 * SIGN-IN  tester code read by the runner from the api container (env TC), never printed.
 * RUN      BOX_RUN=1 TC=<template> node e2e/box-cc1217-party-number.cjs --country=IN --base=https://<box>.sslip.io
 * CARD     11-crm-and-marketing/crm-parties
 */
'use strict';
const fs = require('fs'), path = require('path');
const PW = require('@playwright/test');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', ''), CC = String(arg('country', 'IN')).toUpperCase(), SHOTS = path.join(__dirname, 'shots');
/* made-up samples that pass the pack's own check (the walk's numbers); bill = tax-inclusive gross; shown = how the page writes the amount */
const T = {
  IN: { cur: 'INR', tz: 'Asia/Kolkata', loc: 'en-IN', fy: 4, start: '2026-04-01', shop: '27AAPFU0939F1ZV', supplier: 'Harbour Supplies Pvt Ltd', good: '27AABCK1234F1ZZ', bad: '27AABCK1234F1ZY', rate: 18, bill: '354.00', shown: /354\.00/, setup: {} },
  AU: { cur: 'AUD', tz: 'Australia/Sydney', loc: 'en-AU', fy: 7, start: '2026-07-01', shop: '00000000019', supplier: 'Harbour Supplies Pty Ltd', good: '12 345 679 016', bad: '12 345 678 901', rate: 10, bill: '220.00', shown: /220\.00/, setup: { particulars: { basis: 'cash', period: 'quarterly' } } },
  AE: { cur: 'AED', tz: 'Asia/Dubai', loc: 'en-AE', fy: 1, start: '2026-01-01', shop: '100123456700003', supplier: 'Harbour Supplies LLC', good: '100234567800003', bad: '1002345678', rate: 5, bill: '210.00', shown: /210\.00/, setup: { particulars: { period: '4', zone: 'no', form: 'llc', region: 'Dubai' } } },
  NZ: { cur: 'NZD', tz: 'Pacific/Auckland', loc: 'en-NZ', fy: 4, start: '2026-04-01', shop: '49091850', supplier: 'Harbour Supplies Ltd', good: '49-091-850', bad: '', rate: 15, bill: '230.00', shown: /230\.00/, setup: { particulars: { period: '2-monthly-A' } } }
}[CC];
const hhmm = new Date().toTimeString().slice(0, 5).replace(':', '') + String(Date.now() % 100);
const HANDLE = 'cc1217' + CC.toLowerCase() + '-' + hhmm, EMAIL = HANDLE + '@test.chitbridge', DEVICE = 'cc1217-' + HANDLE;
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
  const reg = await call('POST', '/api/entities/register', null, { email: EMAIL, user_id: HANDLE, display_name: 'Harbour Walk Cafe - demo', context: { country: CC, currency_code: T.cur, timezone: T.tz } });
  console.log('register -> ' + reg.status);
  await call('POST', '/api/signin/ask', null, { mode: 'login', email: EMAIL });
  const verify = await call('POST', '/api/signin/verify', null, { mode: 'login', email: EMAIL, otp: testerCode() });
  if (!verify.body || !verify.body.token) throw new Error('sign-in refused ' + verify.status);
  const token = verify.body.token;
  const setup = await call('PUT', '/api/governance/country-setup', token, Object.assign({ country: CC, currency: T.cur, fy_start_month: T.fy, timezone: T.tz, tax: { registered: true, number: T.shop, scheme: 'regular' }, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } }, T.setup));
  const books = await call('POST', '/api/books/enable', token, { start_date: T.start });
  console.log('country-setup -> ' + setup.status + ' · books/enable -> ' + books.status + ' ' + JSON.stringify(books.body || {}).slice(0, 160));
  const me = (await call('GET', '/api/entities/me', token)).body.entity || {};
  return { token, me, booksOn: books.status === 200 };
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { token, me, booksOn } = await makeShop();
  if (!booksOn) { check('the books switch on for this country with the made-up answers', false, 'books/enable refused: needs more country answers (not the point of this run)'); process.exit(3); }
  const browser = await PW.chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, locale: T.loc, timezoneId: T.tz });
  const sess = JSON.stringify({ token, role: 'entity', name: me.display_name || HANDLE, entity: me.display_name || HANDLE, bridgeId: me.bridge_id || null, shop: 'open' });
  await ctx.addInitScript(([dev, ss]) => { try { localStorage.setItem('cb_device_id', dev); localStorage.setItem('cb_sess', ss); } catch (_) {} }, [DEVICE, sess]);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 120)));
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, CC + '-' + name + '.png'), fullPage: false });

  /* 1 - the add sheet: the pack's word on the number box (or no box where the pack names no word) */
  await page.goto(BASE + '/crm.html'); await page.waitForSelector('[data-testid=crm-add]', { timeout: 30000 });
  await page.getByTestId('crm-add').click();
  await page.getByTestId('crm-addq').fill(T.supplier); await page.waitForTimeout(1200);
  await page.getByTestId('crm-add-role-supplier').click();
  const boxCount = await page.getByTestId('crm-addtax').count();
  const label = boxCount ? (await page.locator('label:has([data-testid=crm-addtax])').first().innerText()).replace(/\s+/g, ' ').trim() : '';
  await shot('01-sheet');
  if (boxCount) {
    check(CC + ': the sheet has ONE tax box, labelled with the pack word', boxCount === 1 && label.length > 3, 'boxes ' + boxCount + ' label "' + label + '"');
    if (T.bad) {
      await page.getByTestId('crm-addtax').fill(T.bad); await page.getByTestId('crm-add-local-go').click(); await page.waitForTimeout(2500);
      const why = (await page.getByTestId('crm-addtax-why').innerText().catch(() => '')).trim();
      check(CC + ': a number that fails the pack check is refused in the sheet (sheet stays open)', !!why && (await page.getByTestId('crm-add-sheet').isVisible().catch(() => false)), '"' + why + '"');
    }
    await page.getByTestId('crm-addtax').fill(T.good); await page.getByTestId('crm-add-local-go').click(); await page.waitForTimeout(3000);
    check(CC + ': the good number is taken and the sheet closes', !(await page.getByTestId('crm-add-sheet').isVisible().catch(() => false)), '');
  } else {
    const wordOnPage = await page.evaluate(() => (typeof taxIdWord === 'function' ? taxIdWord() : '(no taxIdWord)')).catch(() => '?');
    check('n/a-why ' + CC + ': the sheet draws no number box, the number cannot be kept on the party yet', true, 'boxes 0 · the page word is [' + wordOnPage + ']');
    await page.getByTestId('crm-add-local-go').click(); await page.waitForTimeout(3000);
  }
  const list = await call('GET', '/api/crm/parties?q=' + encodeURIComponent('Harbour Supplies'), token);
  const row = ((list.body && list.body.parties) || []).filter((p) => /Harbour Supplies/.test(p.display_name || p.name || ''))[0] || {};
  if (boxCount) check(CC + ': the party holds the number (one home: the party list row)', (row.tax_ids || []).length === 1, JSON.stringify(row.tax_ids || []));

  /* 2 - New bill for that supplier: it reads the number, it does not ask again */
  await page.goto(BASE + '/accounts.html#payables'); await page.waitForSelector('#content', { timeout: 30000 }); await page.waitForTimeout(2500);
  await page.getByTestId('en-door-supplier_bill').click({ timeout: 20000 });
  await page.waitForSelector('[data-testid=doc-amount]', { timeout: 20000 });
  const party = page.locator('#bd_party');
  const value = await party.locator('option').evaluateAll((o, w) => { const hit = o.find((x) => x.textContent.indexOf(w) >= 0); return hit ? hit.value : null; }, 'Harbour Supplies');
  if (value !== null) await party.selectOption(value);
  const tax = page.locator('#bd_tax');
  const startRate = await tax.count() ? await tax.inputValue() : '';
  if (await tax.count()) await tax.selectOption(String(T.rate)).catch(() => {});
  await page.getByTestId('doc-amount').fill(T.bill); await page.waitForTimeout(500);
  await shot('02-bill-form');
  if (boxCount) check(CC + ': the Tax box starts on the pack rate for a supplier whose number is on file (not on "No tax")', startRate === String(T.rate), 'starts on [' + startRate + '], rate ' + T.rate);
  await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await page.waitForTimeout(4500);
  const said = (await page.locator('[data-testid=doc-said]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  await shot('03-bill-after-save');
  if (boxCount) check(CC + ': New bill for that supplier does NOT ask for the number again', !/needed to claim/i.test(said) && said === '', said ? 'form said: ' + said : 'saved, no question');
  else check(CC + ': (no stored number) the bill asks in words, naming the box', /needed to claim/i.test(said), said);

  /* 3 - the figure lands on the party picked (CC-2): its own row in the one party list */
  if (boxCount) {
    const after = await call('GET', '/api/crm/parties?q=' + encodeURIComponent('Harbour Supplies'), token);
    const mine = ((after.body && after.body.parties) || []).filter((p) => /Harbour Supplies/.test(p.display_name || p.name || ''))[0] || {};
    check(CC + ': the bill shows on THAT supplier (' + T.bill + ' owed)', T.shown.test(String((mine.dues || {}).net_label || '')), String((mine.dues || {}).net_label));
  }
  check('no page error', errors.length === 0, errors.join(' | '));
  fs.writeFileSync(path.join(SHOTS, CC + '-cc1217-result.json'), JSON.stringify({ country: CC, base: BASE, results }, null, 1));
  await browser.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.log('SCRIPT ERROR ' + (e && e.stack || e)); process.exit(2); });
