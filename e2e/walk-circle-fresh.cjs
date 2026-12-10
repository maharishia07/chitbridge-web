#!/usr/bin/env node
// @type: system
/**
 * e2e/walk-circle-fresh.cjs — THE AUDITOR CIRCLE WALKED ON A FRESH AU SHOP, FROM REGISTRATION, ON A RUNNING SIT SITE (Athi 10 Dec 2026: "a fable walk for a shop in the screen
 * ... from registration ... say if there is an error ... interval of 30 seconds across various screens").
 * OWNS     one path on the shared skeleton (e2e/lib/walk.cjs, opts.base = the running site): register -> country setup -> books on -> To do -> Bank (a 5-line statement, one line answered)
 *          -> Day book -> Ledgers -> Trial balance -> P&L -> Balance sheet -> GST/BAS -> How we are doing -> Receivables (+ New sales invoice, new customer) -> Payables (+ New bill, new supplier)
 *          -> CRM customer page -> Finance cash/dues. After each screen settles it waits DWELL (default 30000 ms with --show, 0 headless) so a person can read it.
 * CHECKS   every step: the screen painted, NO data-cb-error-code card, NO console error, NO failed /api request (4xx/5xx; an expected refusal is named in the step), no NaN/undefined in the text.
 * SIGN-IN  the tester code of the box (~/.cb-sit-users.json servers.<box>.sign_in, the same file toolset/actors/signin.cjs reads), typed by the script into the page's own register form; never printed.
 * RUN      node e2e/walk-circle-fresh.cjs --show [--dwell=30000] [--base=https://34-100-222-202.sslip.io] [--box=sit-au]     (own test shop circlewalk-<hhmm>@test.chitbridge; never production)
 * CARD     qa/real-data-flow-walks
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const W = require('./lib/walk.cjs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'https://34-100-222-202.sslip.io'), BOX = arg('box', 'sit-au');
const DWELL = Number(arg('dwell', W.SHOW ? 30000 : 0));
const hhmm = new Date().toTimeString().slice(0, 5).replace(':', '');
const HANDLE = 'circlewalk-' + hhmm, EMAIL = HANDLE + '@test.chitbridge', BIZ = 'Harbour Walk Cafe Pty Ltd - demo';
const TZ = 'Australia/Sydney', SHOTS = path.join(__dirname, 'shots');

/** today's tester code of the box (never printed): the template from the local seat file, {yymmdd} filled in the box's zone */
function testerCode() {
  const sec = require(os.homedir() + '/.cb-sit-users.json').servers[BOX].sign_in;
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
  return sec.tester_code_template.replace('{yymmdd}', p[0].slice(2) + p[1] + p[2]).replace('{yyyymmdd}', p[0] + p[1] + p[2]);
}
const dmy = (back) => { const d = new Date(Date.now() - back * 864e5); const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d); return p; };
/** a 5-line statement, example narrations only */
function statementFile() {
  const rows = [['DEPOSIT-OSKO PAYMENT 2001 EXAMPLE CATERING PTY LTD', '', '1100.00', '6100.00'], ['PAYMENT BY AUTHORITY TO EXAMPLE PROPERTY RENT', '1650.00', '', '4450.00'],
    ['ACCOUNT SERVICING FEE', '22.00', '', '4428.00'], ['CREDIT INTEREST', '', '12.50', '4440.50'], ['DEPOSIT-OSKO PAYMENT EXAMPLE CUSTOMER INV3001', '', '330.00', '4770.50']];
  const csv = 'Bank Account,Date,Description,Debit Amount,Credit Amount,Balance,Categories,Serial\n' + rows.map((r, i) => '032-000 123456,' + dmy(7 - i) + ',' + r[0] + ',' + r[1] + ',' + r[2] + ',' + r[3] + ',OTHER,').join('\n') + '\n';
  const f = path.join(os.tmpdir(), 'circlewalk-statement-' + hhmm + '.csv'); fs.writeFileSync(f, csv); return f;
}

W.run('circle-fresh', Object.assign(async (w) => {
  const { page } = w, t0 = Date.now(), findings = [];
  /* the watch: everything the page said since the step began */
  let W_ = { cons: [], bad: [], pe: 0 };
  page.on('console', (m) => { if (m.type() === 'error') W_.cons.push(m.text().slice(0, 160)); });
  page.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400) W_.bad.push(r.status() + ' ' + r.request().method() + ' ' + u.replace(BASE, '').slice(0, 90)); });
  page.on('requestfailed', (q) => { if (q.url().includes('/api/')) W_.bad.push('NETFAIL ' + q.method() + ' ' + q.url().replace(BASE, '').slice(0, 90)); });
  const txt = (sel) => page.locator(sel).first().innerText({ timeout: 4000 }).then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const body = () => page.evaluate(() => (document.getElementById('content') || document.body).innerText.replace(/[ \t]+/g, ' ').trim()).catch(() => '');
  const has = (sel) => page.locator(sel).first().isVisible().catch(() => false);
  const settle = async () => { await page.waitForFunction(() => !document.querySelector('.bk-skel,.loadwrap,[aria-busy="true"]'), null, { timeout: 25000 }).catch(() => {}); await page.waitForTimeout(900); };
  const hash = async (v) => { await page.evaluate((x) => { location.hash = x; }, v); await page.waitForTimeout(500); await settle(); };
  const go = async (url, ready) => { await page.goto(BASE + url); if (ready) await page.waitForSelector(ready, { timeout: 25000 }); await settle(); };

  /** one screen: run fn, then the five checks, then DWELL; `allow` = regexes of refusals this step expects (named in the step text) */
  async function screen(id, text, fn, allow) {
    W_ = { cons: [], bad: [], pe: w.errs.length };
    await w.step(id, text, async () => {
      const r = await fn();
      const t = await body(), why = [];
      const card = await page.locator('[data-cb-error-code]').first().getAttribute('data-cb-error-code').catch(() => null);
      if (card) why.push('error card ' + card + ': ' + (await txt('[data-cb-error-code]')).slice(0, 100));
      const bad = W_.bad.filter((b) => !(allow || []).some((a) => a.test(b)));
      if (bad.length) why.push('failed request ' + bad.slice(0, 3).join(' | '));
      if (W_.cons.length) why.push('console error ' + W_.cons.slice(0, 2).join(' | '));
      if (w.errs.length > W_.pe) why.push('page error ' + w.errs.slice(W_.pe).join(' | ').slice(0, 140));
      if (/\bNaN\b|\bundefined\b|\[object/.test(t)) why.push('NaN/undefined in the text: ' + (/.{0,30}(NaN|undefined|\[object).{0,30}/.exec(t) || [''])[0]);
      const ok = !!(r && r.ok) && !why.length;
      if (!ok) findings.push(id + ': ' + [r && !r.ok ? 'not painted/expected: ' + r.saw : '', why.join('; ')].filter(Boolean).join(' — '));
      if (W.SHOW && DWELL) { await page.evaluate((s) => { const d = document.getElementById('__walkbanner'); if (d) d.textContent += '   (looking time ' + s + ' s)'; }, DWELL / 1000).catch(() => {}); await page.waitForTimeout(DWELL); }
      return { ok, saw: (r && r.saw || '') + (why.length ? '  ## ' + why.join('; ') : '') };
    });
  }

  /* 1 ── REGISTER (the form, the tester code typed by the script) */
  await screen('C01', 'Register "' + BIZ + '" (AU) as ' + EMAIL + ' -> verify', async () => {
    await page.goto(BASE + '/app.html#/welcome');
    await page.getByTestId('onb-getstarted').waitFor({ state: 'visible', timeout: 25000 }); await page.getByTestId('onb-getstarted').click();
    await page.getByTestId('onb-role-business').click(); await page.locator('[data-testid^="onb-bp-"]').first().click(); await page.getByTestId('onb-continue').click();
    const sel = page.getByTestId('reg-country'); await sel.waitFor({ state: 'visible', timeout: 20000 }); await sel.selectOption('AU');
    await page.getByTestId('reg-shop-name').fill(BIZ); await page.getByTestId('reg-name').fill(HANDLE); await page.getByTestId('reg-email').fill(EMAIL);
    await page.getByTestId('reg-submit').click();
    const otp = page.getByTestId('reg-otp'); await otp.waitFor({ state: 'visible', timeout: 20000 });
    const agree = page.getByTestId('reg-agree'); if (await agree.count() && !(await agree.isChecked().catch(() => true))) await agree.check();
    await otp.fill(testerCode()); await page.getByTestId('reg-submit').click();
    await page.waitForURL(/#\/(app|country)/, { timeout: 25000 });
    return { ok: true, saw: 'registered ' + EMAIL + ', landed on ' + page.url().replace(BASE, '') };
  });

  /* 2 ── COUNTRY SETUP */
  await screen('C02', 'Country setup: AU · GST registered · cash basis · quarterly BAS · year from July', async () => {
    if (!/#\/country/.test(page.url())) return { ok: false, saw: 'no country step; on ' + page.url().replace(BASE, '') };
    await page.getByTestId('cs-rows').waitFor({ state: 'visible', timeout: 20000 });
    const set = async (id, val, change) => { const s = page.getByTestId(id); if (!(await s.isVisible().catch(() => false)) && change) await page.getByTestId(change).click().catch(() => {}); if (await s.isVisible().catch(() => false)) { await s.selectOption(val).catch(async () => { await s.fill(String(val)); }); return true; } return false; };
    const said = [];
    said.push('country ' + (await page.getByTestId('cs-country').inputValue().catch(() => '?')));
    said.push('fy ' + (await set('cs-fy', '7', 'cs-change-fy')));
    said.push('gst ' + (await set('cs-tax-reg', 'yes', 'cs-change-tax').catch(() => false)));
    const num = page.getByTestId('cs-tax-number'); if (await num.isVisible().catch(() => false)) await num.fill('00000000019');
    said.push('period ' + (await set('cs-ask-period', 'quarterly'))); said.push('basis ' + (await set('cs-ask-basis', 'cash')));
    const shot = await txt('[data-testid="cs-rows"]');
    const saved = page.waitForResponse((r) => /country-setup/.test(r.url()) && r.request().method() === 'PUT', { timeout: 30000 }).catch(() => null);
    await page.getByTestId('cs-save').click(); const res = await saved;
    if (res && res.status() === 503) await page.getByTestId('cs-open').click();
    await page.waitForURL(/#\/app/, { timeout: 20000 });
    return { ok: !!res && res.status() < 400, saw: 'set ' + said.join(', ') + ' · saved ' + (res && res.status()) + ' · form said: ' + shot.slice(0, 140) };
  });

  /* 3 ── BOOKS ON (To do offers the switch) */
  await screen('C03', 'Switch the books on (Accounts › To do › Not started yet · switch on)', async () => {
    await go('/accounts.html#todo', '#content'); await settle();
    const sw = page.getByTestId('todo-switch-on');
    if (!(await sw.isVisible().catch(() => false))) return { ok: /Books up to date/.test(await body()), saw: 'no switch shown: ' + (await body()).slice(0, 120) };
    await sw.click(); await page.waitForTimeout(1200);
    const dlg = page.locator('[role=dialog] button:visible, .modal button:visible').filter({ hasText: /^(Switch on|Turn on|Start|Save|Yes|Confirm|Continue)/ }).first();
    const dtxt = await txt('[role=dialog], .modal, .sheet');
    if (await dlg.count()) await dlg.click();
    await page.waitForTimeout(3500); await go('/accounts.html#todo', '#content');
    return { ok: /Books up to date|To do/.test(await body()) && !(await has('[data-testid="todo-not-started"]')), saw: 'dialog: ' + dtxt.slice(0, 120) + ' · now: ' + (await body()).slice(0, 100) };
  });

  await screen('C04', 'Accounts home / To do', async () => { await hash('todo'); const b = await body(); return { ok: /To do/.test(b) && b.length > 20, saw: b.slice(0, 160) }; });

  /* 5 ── BANK */
  await screen('C05', 'Bank home', async () => { await hash('bank'); await page.waitForSelector('[data-testid=bank-file],[data-testid=bank-home-status],[data-testid=bank-stmts-add],[data-testid=bank-form]', { timeout: 25000 }).catch(() => {}); const b = await body(); return { ok: /bank/i.test(b) && b.length > 30, saw: b.slice(0, 180) }; });
  const csv = statementFile();
  await screen('C06', 'Bank: add a 5-line statement (example narrations)', async () => {
    if (!(await has('[data-testid=bank-file]'))) { const add = page.getByTestId('bank-stmts-add'); if (await add.count()) await add.click().catch(() => {}); await page.waitForTimeout(800); }
    await page.waitForSelector('[data-testid=bank-file]', { state: 'attached', timeout: 15000 });
    await page.setInputFiles('[data-testid=bank-file]', csv); await page.waitForTimeout(3000);
    if (await has('[data-testid=bank-currency]')) { await page.fill('[data-testid=bank-currency]', 'AUD'); await page.click('[data-testid=bank-currency-go]'); }
    await page.waitForSelector('[data-testid^=bank-row-],[data-testid=bank-line],[data-testid=bank-list]', { timeout: 30000 }).catch(() => {}); await settle();
    const rows = await page.locator('[data-testid^=bank-row-],[data-testid=bank-line]').count(); const b = await body();
    return { ok: rows >= 5 || /EXAMPLE|RENT|INTEREST/.test(b), saw: rows + ' lines; ' + b.slice(0, 200) };
  }, [/books-start|before/i]);
  await screen('C07', 'Bank: answer one line through the flow (the account fee), save', async () => {
    const row = page.locator('[data-testid^=bank-row-]').filter({ hasText: /SERVICING|FEE/i }).first();
    if (!(await row.count())) return { ok: false, saw: 'the fee line is not listed' };
    const caret = row.locator('[data-caret]').first(); if (await caret.count()) await caret.click(); else await row.click(); await page.waitForTimeout(900);
    const add = page.locator('[data-testid=bank-add]:visible, [data-testid=bank-sheet-add]:visible').first(); if (await add.count()) await add.click(); await page.waitForTimeout(2500);
    const save = page.locator('button:visible').filter({ hasText: /^(Save|Add to books|Post)/ }).first();
    const sheet = await txt('[role=dialog], .modal, [data-testid=bank-sheet-lines]');
    if (!(await save.count())) return { ok: false, saw: 'no save control; sheet said: ' + sheet.slice(0, 200) };
    await save.click(); await page.waitForTimeout(4500);
    return { ok: true, saw: 'saved; sheet said: ' + sheet.slice(0, 140) + ' · list now: ' + (await body()).slice(0, 100) };
  });

  /* 8 ── THE BOOKS VIEWS */
  const view = (id, label, h, re) => screen(id, label, async () => { await hash(h); const b = await body(); return { ok: re.test(b) && b.length > 30, saw: b.slice(0, 200) }; });
  await view('C08', 'Day book (View as)', 'daybook', /Day ?book|entries|Nothing/i);
  await view('C09', 'Ledgers', 'ledgers', /Ledger|account/i);
  await view('C10', 'Trial balance', 'tb', /Trial|debit|credit|Total/i);
  await view('C11', 'Profit and loss', 'pl', /Profit|income|expense|sales/i);
  await view('C12', 'Balance sheet', 'bs', /Balance|assets|liabilit/i);
  await view('C13', 'GST / BAS return', 'gstclose', /GST|BAS|return|period/i);
  await view('C14', 'How we are doing (dashboard)', 'overview', /doing|sales|profit|week|month/i);
  await view('C15', 'Receivables', 'receivables', /Receivable|owed|customer|No one/i);

  /* 16 ── NEW SALES INVOICE, new customer (the customer is made in CRM first: the form lists only parties that exist) */
  await screen('C16', 'CRM: add a new customer (local party), then Receivables › New sales invoice', async () => {
    await go('/crm.html#/parties', '[data-testid=crm-add]');
    await page.getByTestId('crm-add').click(); await page.getByTestId('crm-addq').fill('Example Customer Pty Ltd'); await page.waitForTimeout(1500);
    const local = page.getByTestId('crm-add-local'); if (await local.count()) await local.click().catch(() => {});
    const role = page.getByTestId('crm-add-role-customer'); if (await role.isVisible().catch(() => false)) await role.click();
    const goBtn = page.getByTestId('crm-add-local-go'); if (await goBtn.isVisible().catch(() => false)) await goBtn.click(); await page.waitForTimeout(2000);
    await go('/accounts.html#receivables', '#content');
    await page.getByTestId('en-door-sale_invoice').click(); await page.waitForSelector('[data-testid=doc-amount]', { timeout: 15000 });
    const party = page.locator('#bd_party'); const tag = await party.evaluate((e) => e.tagName).catch(() => '');
    if (tag === 'SELECT') await party.selectOption({ index: 1 }).catch(() => {}); else { await party.click().catch(() => {}); await page.locator('[role=option]:visible').filter({ hasText: /Example Customer/ }).first().click().catch(() => {}); }
    await page.getByTestId('doc-amount').fill('330.00'); await page.waitForTimeout(400);
    await page.locator('button:visible').filter({ hasText: /^Save invoice/ }).first().click(); await page.waitForTimeout(4000);
    const said = await txt('[data-testid=doc-said]'); const b = await body();
    return { ok: !said && /Example Customer|330/.test(b), saw: (said ? 'form said: ' + said : 'saved') + ' · ' + b.slice(0, 160) };
  });
  await view('C17', 'Payables', 'payables', /Payable|owe|supplier|bill|No one/i);
  await screen('C18', 'CRM: add a new supplier, then Payables › New bill', async () => {
    await go('/crm.html#/parties', '[data-testid=crm-add]');
    await page.getByTestId('crm-add').click(); await page.getByTestId('crm-addq').fill('Example Supplies Pty Ltd'); await page.waitForTimeout(1500);
    const local = page.getByTestId('crm-add-local'); if (await local.count()) await local.click().catch(() => {});
    const role = page.getByTestId('crm-add-role-supplier'); if (await role.isVisible().catch(() => false)) await role.click();
    const goBtn = page.getByTestId('crm-add-local-go'); if (await goBtn.isVisible().catch(() => false)) await goBtn.click(); await page.waitForTimeout(2000);
    await go('/accounts.html#payables', '#content');
    await page.getByTestId('en-door-supplier_bill').click(); await page.waitForSelector('[data-testid=doc-amount]', { timeout: 15000 });
    const party = page.locator('#bd_party'); const tag = await party.evaluate((e) => e.tagName).catch(() => '');
    if (tag === 'SELECT') await party.selectOption({ index: 1 }).catch(() => {}); else { await party.click().catch(() => {}); await page.locator('[role=option]:visible').filter({ hasText: /Example Supplies/ }).first().click().catch(() => {}); }
    await page.getByTestId('doc-amount').fill('220.00'); await page.waitForTimeout(400);
    await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await page.waitForTimeout(4000);
    const said = await txt('[data-testid=doc-said]'); const b = await body();
    return { ok: !said && /Example Supplies|220/.test(b), saw: (said ? 'form said: ' + said : 'saved') + ' · ' + b.slice(0, 160) };
  });
  await screen('C19', 'CRM customer page (Example Customer Pty Ltd)', async () => {
    await go('/crm.html#/parties', '[data-testid=crm-add]');
    const row = page.locator('a, [data-testid^=crm-row], tr, li').filter({ hasText: /Example Customer/ }).first();
    if (await row.count()) await row.click(); await page.waitForTimeout(2500); await settle(); const b = await body();
    return { ok: /Example Customer/.test(b) && b.length > 40, saw: b.slice(0, 200) };
  });
  await screen('C20', 'Finance: cash and dues', async () => { await go('/finance.html#/cash'); await page.waitForTimeout(1500); const b = await body(); return { ok: b.length > 40 && /cash|due|owed|collect/i.test(b), saw: b.slice(0, 200) }; });

  const secs = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(path.join(SHOTS, 'walk-circle-fresh-findings.txt'), 'seat ' + EMAIL + ' · ' + secs + ' s\n' + findings.join('\n') + '\n');
  console.log('total ' + secs + ' s · findings ' + findings.length + (findings.length ? '\n' + findings.join('\n') : ''));
}, { opts: { base: BASE, locale: 'en-AU', timezoneId: TZ, viewport: { width: 1340, height: 800 } } }));
