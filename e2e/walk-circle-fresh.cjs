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
/* this laptop has no bundled browser download: the walk drives the installed Chrome (channel) instead; the skeleton is untouched */
const PW = require('@playwright/test'), launch0 = PW.chromium.launch.bind(PW.chromium);
if (!process.env.BOX_RUN) PW.chromium.launch = (o) => launch0(Object.assign({ channel: process.env.WALK_CHANNEL || 'chrome' }, o));   /* BOX_RUN=1: inside the box's browser container (Athi 10 Dec: nothing heavy on the laptop), the bundled browser is used */
const W = require('./lib/walk.cjs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', 'https://34-100-222-202.sslip.io'), BOX = arg('box', 'sit-au');
/* ══ ONE COUNTRY TABLE (Athi 11 Dec: "use the free servers for IN AE NZ walks"): --country=AU|IN|AE|NZ (default AU = the table the AU walk always used, unchanged).
   Rates come from the engines PACK (taxPacks.packFor(c).rates, read 11 Dec: AU [0,10] · IN [0,0.25,3,5,12,18,28] · AE [0,5] · NZ [0,15]); the walk uses ONE standard rate per country (AU 10 · IN 18 · AE 5 · NZ 15)
   and every amount is chosen so tax = gross x rate / (100 + rate) is exact to the cent (hand figures in docs/walks/WALK-2026-12-11-circle-IN-AE-NZ.md, written before the run).
   Sample tax numbers pass the api's own check (profile.taxIdRefusal) and belong to no one; AU keeps its walk numbers. n/a-why: a step a country does not have says so in a NOTE line, never silently. ══ */
const CTRY = {
  AU: { name: 'Australia', cur: 'AUD', tz: 'Australia/Sydney', loc: 'en-AU', fyMonth: 7, fyIso: '2026-07-01', fyText: '1 Jul 2026', biz: 'Harbour Walk Cafe Pty Ltd - demo', cust: 'Example Customer Pty Ltd', sup: 'Example Supplies Pty Ltd',
    taxNo: '00000000019', supNums: ['51 824 753 556', '53004085616'], supGstin: '51824753556', idWord: 'ABN', taxWord: 'GST', retWord: 'BAS', retMenu: 'GST / BAS', rate: 10, scheme: 'regular', basis: 'cash', period: 'quarterly',
    picks: [['GST', /^(yes|registered)/i], ['BAS', /quarter/i], ['basis', /^cash/i]], narr: 'DEPOSIT-OSKO PAYMENT', acct: '032-000 123456', fee: 22, inv: 330, bill: 220, taxAcc: ['2210'], taxAccWord: 'GST paid (2210)' },
  IN: { name: 'India', cur: 'INR', tz: 'Asia/Kolkata', loc: 'en-IN', fyMonth: 4, fyIso: '2026-04-01', fyText: '1 Apr 2026', biz: 'Harbour Walk Cafe Pvt Ltd - demo', cust: 'Example Customer Pvt Ltd', sup: 'Example Supplies Pvt Ltd',
    taxNo: '27AAPFU0939F1ZV', supNums: ['27AABCK1234F1ZZ'], supGstin: '27AABCK1234F1ZZ', idWord: 'GSTIN', taxWord: 'GST', retWord: 'GSTR-3B', retMenu: 'GST return', rate: 18, scheme: 'regular', basis: null, period: null,
    picks: [['GST', /^(yes|registered)/i]], narr: 'DEPOSIT-TRANSFER', acct: '000-123456', fee: 59, inv: 590, bill: 354, taxAcc: ['2210', '2211'], halves: true, taxAccWord: 'Input CGST 2210 + Input SGST 2211' },
  AE: { name: 'United Arab Emirates', cur: 'AED', tz: 'Asia/Dubai', loc: 'en-AE', fyMonth: 1, fyIso: '2026-01-01', fyText: '1 Jan 2026', biz: 'Harbour Walk Cafe LLC - demo', cust: 'Example Customer LLC', sup: 'Example Supplies LLC',
    taxNo: '100123456700003', supNums: ['100234567800003'], supGstin: '100234567800003', idWord: 'TRN', taxWord: 'VAT', retWord: 'VAT return', retMenu: 'VAT return', rate: 5, scheme: 'regular', basis: null, period: 'quarterly',
    picks: [['VAT', /^(yes|registered)/i], ['emirate', /^dubai$/i], ['return period', /^every month$/i], ['zone', /^no, mainland/i], ['legal form', /^limited liability/i]], narr: 'DEPOSIT-TRANSFER', acct: '000-123456', fee: 21, feeKind: /^standard/i, inv: 315, bill: 210, taxAcc: ['2210'], taxAccWord: 'Input VAT (2210)' },
  NZ: { name: 'New Zealand', cur: 'NZD', tz: 'Pacific/Auckland', loc: 'en-NZ', fyMonth: 4, fyIso: '2026-04-01', fyText: '1 Apr 2026', biz: 'Harbour Walk Cafe Ltd - demo', cust: 'Example Customer Ltd', sup: 'Example Supplies Ltd',
    taxNo: '49091850', supNums: ['49-091-850'], supGstin: '49091850', idWord: 'IRD', taxWord: 'GST', retWord: 'GST return', retMenu: 'GST return', rate: 15, scheme: 'regular', basis: null, period: null,
    picks: [['GST', /^(yes|registered)/i], ['return period', /^every two months \(periods end Jan/i]], narr: 'DEPOSIT-TRANSFER', acct: '12-3456-1234567-00', fee: 23, feeKind: /^taxable/i, inv: 345, bill: 230, taxAcc: ['2210'], taxAccWord: 'Input GST (2210)' }
};
const CC = String(arg('country', 'AU')).toUpperCase(), T = CTRY[CC];
if (!T) { console.error('--country must be one of ' + Object.keys(CTRY).join('|')); process.exit(2); }
const taxOf = (g) => Math.round(g * T.rate / (100 + T.rate) * 100) / 100;   /* tax-inclusive price: tax = gross x rate / (100 + rate), exact for the amounts in the table */
const BOXTZ = { 'sit-au': 'Australia/Sydney', 'sit-in': 'Asia/Kolkata', 'sit-grund': 'Etc/UTC', 'sit-x3': 'Etc/UTC', 'sit-root': 'Asia/Kolkata', 'sit-ae2': 'Asia/Dubai' };   /* the zone each box's daily tester code is cut in (~/.cb-sit-users.json tester_code_rule, read 11 Dec) */
const m2 = (n) => Number(n).toFixed(2);
const FEE_NORATE = process.argv.includes('--fee-norate');   /* IN run 2 (11 Dec): picking GST 18% on the bank fee read "No GST (gst 18)" and left Add disabled (APP, shot diag-09-c07-no-save); --fee-norate keeps the walk going with the first non-rate answer, and the hand figure for the input tax then counts the bill only */
const DIAG = process.argv.includes('--diag'), READY = process.argv.includes('--ready-shop') || process.argv.includes('--crm422'), CRM422 = process.argv.includes('--crm422');   /* --ready-shop: register + country + books on (start 1 July) through the app's own api routes, the browser opens signed in and walks C05-C20 */
const PROVE_ONLY = process.argv.includes('--prove-only');   /* register + country + books on + the prove rows only (C23-C25 skip what they do not need) */
const FROM = Number((/^C?(\d+)$/.exec(arg('from', '')) || [])[1] || 0);   /* --ready-shop --from=C16: skip the steps before it (the api-made shop has no statement then) */
const SHOW_FROM = Number((/^C?(\d+)$/.exec(arg('show-from', '')) || [])[1] || 0);   /* --show-from=C07: steps before it run quick (no looking time), from it on the panel's Speed applies (default 10 s) */
const DWELL = Number(arg('dwell', W.SHOW ? 30000 : 0));
const hhmm = new Date().toTimeString().slice(0, 5).replace(':', '');
const HANDLE = (CC === 'AU' ? 'circlewalk-' : 'circlewalk' + CC.toLowerCase() + '-') + hhmm, EMAIL = HANDLE + '@test.chitbridge', BIZ = T.biz;
const TZ = T.tz, CODETZ = BOXTZ[BOX] || TZ, SHOTS = path.join(__dirname, 'shots');

/** today's tester code of the box (never printed): the template from the local seat file, {yymmdd} filled in the box's zone */
function testerCode() {
  const fill = (t) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: CODETZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-'); return t.replace('{yymmdd}', p[0].slice(2) + p[1] + p[2]).replace('{yyyymmdd}', p[0] + p[1] + p[2]); };
  if (process.env.TC) return fill(process.env.TC);   /* on the box: the code is read from the api container's own env by the runner (never printed) */
  const sec = require(os.homedir() + '/.cb-sit-users.json').servers[BOX].sign_in;
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: CODETZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-');
  return sec.tester_code_template.replace('{yymmdd}', p[0].slice(2) + p[1] + p[2]).replace('{yyyymmdd}', p[0] + p[1] + p[2]);
}
const BOOKS_START = (() => { const v = arg('books-start', ''); if (!v) return { text: T.fyText, iso: T.fyIso }; const p = new Intl.DateTimeFormat('en-CA', { timeZone: T.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).split('-'); if (v === 'today') return { text: Number(p[2]) + ' ' + new Date(Date.UTC(2026, Number(p[1]) - 1, 1)).toLocaleString('en', { month: 'short', timeZone: 'UTC' }) + ' ' + p[0], iso: p.join('-') }; return { text: v, iso: new Date(v + ' UTC').toISOString().slice(0, 10) }; })();   /* --books-start=today|"1 Jul 2026": what is typed at Switch-on (default the country's year start); iso = what start_date must read back (ACC-512) */
const STMT_BACK = Number(arg('stmt-back', 0));   /* --stmt-back=7: the 5 statement lines are dated 7..3 days ago instead of today (ACC-510: lines before the books start) */
const dmy = (back) => { const d = new Date(Date.now() - back * 864e5); const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(d); return p; };
/** a 5-line statement, example narrations only */
function statementFile() {
  /* 5 lines: opening 5,000.00 (the balance before line 1); fee = T.fee; the last line = the invoice gross T.inv paid in. Balances run from the amounts, so AU reads exactly as before. */
  const data = [['EXAMPLE CATERING', '', 1100], ['PAYMENT BY AUTHORITY TO EXAMPLE PROPERTY RENT', 1650, ''], ['ACCOUNT SERVICING FEE', T.fee, ''], ['CREDIT INTEREST', '', 12.5], ['EXAMPLE CUSTOMER INV3001', '', T.inv]];
  let bal = 5000; const rows = data.map((r, i) => { bal += (r[2] || 0) - (r[1] || 0); const desc = i === 0 ? T.narr + ' 2001 ' + r[0] : i === 4 ? T.narr + ' ' + r[0] : r[0]; return [desc, r[1] === '' ? '' : m2(r[1]), r[2] === '' ? '' : m2(r[2]), m2(bal)]; });
  const csv = 'Bank Account,Date,Description,Debit Amount,Credit Amount,Balance,Categories,Serial\n' + rows.map((r, i) => T.acct + ',' + dmy(STMT_BACK ? STMT_BACK - i : 0) + ',' + r[0] + ',' + r[1] + ',' + r[2] + ',' + r[3] + ',OTHER,').join('\n') + '\n';
  const f = path.join(os.tmpdir(), 'circlewalk-statement-' + hhmm + '.csv'); fs.writeFileSync(f, csv); return f;
}

const PANEL_FILE = [path.join(__dirname, 'walk-panel.js'), 'C:/dev/.wt/showwalk-docs/toolset/walk-mocks/walk-panel.js', 'C:/dev/toolset/walk-mocks/walk-panel.js'].find((x) => fs.existsSync(x) && /wspeed/.test(fs.readFileSync(x, 'utf8'))) || 'C:/dev/toolset/walk-mocks/walk-panel.js';   /* the one with the speed selector, else the standard one */
const PANEL_SRC = fs.readFileSync(PANEL_FILE, 'utf8');   /* the STANDARD walk panel (Athi 3 Dec: app left 75%, "Walk · Claude" right 25%) */
const PANEL_CODE = 'window.__walkPaint=function(){(function(fetch){' + PANEL_SRC + ';})(window.fetch.bind(window))};window.__walkPaint();';

W.run('circle-fresh', Object.assign(async (w) => {
  const { page } = w, t0 = Date.now(), findings = [];
  /* the watch: everything the page said since the step began */
  let W_ = { cons: [], bad: [], pe: 0 };
  page.on('console', (m) => { if (m.type() === 'error') W_.cons.push(m.text().slice(0, 160)); });
  page.on('response', (r) => { const u = r.url(); if (r.status() === 422 && u.includes('/api/crm/parties')) r.text().then((t) => findings.push('CRM422 ' + new Date().toISOString().slice(11, 19) + ' ' + u.replace(BASE, '') + ' body: ' + t.slice(0, 500) + ' · script state: ' + (() => { try { return JSON.stringify(made); } catch (_) { return 'before the steps ran'; } })())).catch(() => {}); if (u.includes('/api/') && !u.includes('/events/stream') && r.status() >= 400) W_.bad.push(r.status() + ' ' + r.request().method() + ' ' + u.replace(BASE, '').slice(0, 90)); });
  page.on('requestfailed', (q) => { if (q.url().includes('/api/') && !q.url().includes('/events/stream')) W_.bad.push('NETFAIL ' + q.method() + ' ' + q.url().replace(BASE, '').slice(0, 90)); });
  const txt = (sel) => page.locator(sel).first().innerText({ timeout: 4000 }).then((s) => s.replace(/\s+/g, ' ').trim()).catch(() => '');
  const body = () => page.evaluate(() => (document.getElementById('content') || document.body).innerText.replace(/[ \t]+/g, ' ').trim()).catch(() => '');
  const has = (sel) => page.locator(sel).first().isVisible().catch(() => false);
  const settle = async () => { await page.waitForFunction(() => !document.querySelector('.bk-skel,.loadwrap,[aria-busy="true"]'), null, { timeout: 25000 }).catch(() => {}); await page.waitForTimeout(900); };

  /* the panel: docked right 25%, the app 75% on the left; every caption, PASS/FAIL and what it saw goes in the panel (the skeleton's banner is hidden) */
  let NODOCK = false;   /* C24/C25 measure the app alone at 390: the panel must not come back after a navigation */
  const dock = async () => {
    if (NODOCK) return;
    try {
      await page.evaluate((dwellMs) => { try { if (!localStorage.walk_speed_ms) localStorage.walk_speed_ms = String(dwellMs); } catch (_) {} try { localStorage.walk_geom = JSON.stringify({ l: Math.round(innerWidth * 0.75), t: 0, w: Math.round(innerWidth * 0.25), h: innerHeight }); } catch (_) {} if (!document.getElementById('__walkdock')) { const st = document.createElement('style'); st.id = '__walkdock'; st.textContent = 'html{width:75vw !important;overflow-x:hidden !important}#__walkbanner{display:none !important}'; document.documentElement.appendChild(st); } }, SHOW_FROM ? 10000 : (DWELL || 30000));
      if (!(await page.evaluate(() => !!document.getElementById('walkpanel') || !document.body))) { await page.evaluate(PANEL_CODE); await page.evaluate(() => { const p = document.getElementById('walkpanel'); if (p) Object.assign(p.style, { left: '75vw', top: '0', width: '25vw', height: '100vh', right: 'auto', bottom: 'auto', borderRadius: '0' }); }); }
    } catch (_) { /* navigating - the next call docks it */ }
  };
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) setTimeout(dock, 900); });
  const say = async (t) => { await dock(); await page.evaluate((m) => { if (window.walkSay) window.walkSay(m); }, t).catch(() => {}); };

  /** one screen: run fn, then the checks, then DWELL; `allow` = regexes of refusals this step expects (named in the step text) */
  let matrixHTML = '';
  let n = 0;
  let enableBody = '';   /* ACC-512: what the screen sent to POST /api/books/enable */
  const made = { invoice: false, bill: false, fee: false, statement: false };
  async function screen(id, text, fn, allow) {
    if (PROVE_ONLY && !/^C(0[123]b?|06b?|2[345])$/.test(id)) return;
    if (READY && Number(id.slice(1)) < (FROM || 5)) return;   /* --ready-shop: C01-C04 were done by api */
    W_ = { cons: [], bad: [], pe: w.errs.length }; n++;
    await say('Step ' + n + ' · ' + id + '\n' + text);
    await w.step(id, text, async () => {
      let r, thrown = '';
      try { r = await fn(); } catch (e) { thrown = String(e && e.message || e).split('\n')[0].slice(0, 200); r = { ok: false, saw: 'script stopped: ' + thrown }; }
      const t = await body(), why = [];
      const card = await page.locator('[data-cb-error-code]').first().getAttribute('data-cb-error-code').catch(() => null);
      if (card && /^cash_basis_/.test(card)) findings.push('NOTE ' + id + ': a cash-basis eligibility WARNING (' + card + ', AU pack 1.0.9, never a block, saved 200) is drawn with the error-card attribute data-cb-error-code: ' + (await txt('[data-cb-error-code]')).slice(0, 200));
      else if (card) why.push('error card ' + card + ': ' + (await txt('[data-cb-error-code]')).slice(0, 100));
      const bad = W_.bad.filter((b) => !(allow || []).some((a) => a.test(b)));
      if (bad.length) why.push('failed request ' + bad.slice(0, 3).join(' | '));
      W_.cons = W_.cons.filter((c) => !/ERR_FAILED|blockedbyclient|127\.0\.0\.1|ERR_CONNECTION_REFUSED/.test(c)); if (W_.cons.length) why.push('console error ' + W_.cons.slice(0, 2).join(' | '));
      if (w.errs.length > W_.pe) why.push('page error ' + w.errs.slice(W_.pe).join(' | ').slice(0, 140));
      if (/\bNaN\b|\bundefined\b|\[object/.test(t)) why.push('NaN/undefined in the text: ' + (/.{0,30}(NaN|undefined|\[object).{0,30}/.exec(t) || [''])[0]);
      const ok = !!(r && r.ok) && !why.length;
      if (!ok) findings.push(id + ': ' + [r && !r.ok ? 'not as expected: ' + r.saw : '', why.join('; ')].filter(Boolean).join(' — '));
      const saw = (r && r.saw || '') + (why.length ? '  ## ' + why.join('; ') : '');
      await say((ok ? 'PASS' : 'FAIL') + ' · ' + id + '\n' + saw.slice(0, 600) + (W.SHOW && DWELL && (!SHOW_FROM || Number(id.slice(1)) >= SHOW_FROM) ? '\n(looking time: the Speed selector above)' : ''));
      if (W.SHOW && DWELL && (!SHOW_FROM || Number(id.slice(1)) >= SHOW_FROM)) { /* the looking time follows the panel's Speed selector, read every second, so a change applies at once */ const t1 = Date.now(); for (;;) { const want = await page.evaluate(() => Number(localStorage.walk_speed_ms) || 0).catch(() => 0) || DWELL; if (Date.now() - t1 >= want) break; await page.waitForTimeout(1000); } }
      return { ok, saw };
    });
  }

  /** click through the app, never by URL: the Accounts left menu (by its id, else its words) */
  const menuByScript = [];   /* menu items the person could not click because the ledger tree covered them (ACC-511): pressed through the page's own onclick */
  let snapN = 0; const PRE = {}, REACH = [];
  const snap = async (tag) => { try { snapN++; await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-diag-' + String(snapN).padStart(2, '0') + '-' + tag.replace(/[^\w-]+/g, '_').slice(0, 30) + '.png') }); } catch (_) {} };
  const reachDump = async (label) => {
    const rows = await page.evaluate(() => [...document.querySelectorAll('a[href],button,[role=menuitem],[role=link],[data-href],[role=tab]')].filter((e) => e.offsetParent !== null || e.getClientRects().length).map((e) => ({ t: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28), h: e.getAttribute('href') || e.getAttribute('data-href') || '', i: e.getAttribute('data-testid') || '' })).filter((r) => r.t || r.h).slice(0, 60));
    const line = rows.map((r) => r.t + (r.h ? ' [' + r.h + ']' : '') + (r.i ? ' {' + r.i + '}' : '')).join(' ; ');
    findings.push('REACH ' + label + ': ' + line.slice(0, 1400)); REACH.push({ label, rows });
    return rows;
  };
  const goApp = async (href, pillar) => {
    href = '/' + String(href).replace(/^\/+/, '');
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 }); await page.waitForTimeout(3500);
    const p1 = await page.evaluate((p) => { const e = Array.from(document.querySelectorAll('[aria-expanded]')).find((x) => (x.innerText || '').indexOf(p) >= 0); if (!e) return false; if (e.getAttribute('aria-expanded') !== 'true') e.click(); return true; }, pillar);
    if (!p1) { findings.push('NAV: Home has no pillar row "' + pillar + '" (looked for [aria-expanded] holding it)'); return ''; }
    await page.waitForTimeout(2500); await snap('goapp-' + pillar);
    const find = () => page.evaluate((hh) => { const a = Array.from(document.querySelectorAll('a[href]')).find((x) => x.getAttribute('href') === hh && x.getBoundingClientRect().width > 0); if (a) { a.click(); return true; } return false; }, href);
    let ok = await find(), via = 'pillar ' + pillar + ' > tile';
    if (!ok) { await page.evaluate(() => { Array.from(document.querySelectorAll('button, a, summary, [role="button"]')).filter((e) => /^(Coming|All of)/.test((e.innerText || '').trim())).forEach((e) => e.click()); }); await page.waitForTimeout(2500); await snap('goapp-' + pillar + '-all'); ok = await find(); via = 'pillar ' + pillar + ' > All of / Coming > tile'; }
    if (!ok) { findings.push('NAV: after opening ' + pillar + ' and its All of / Coming buttons no visible a[href="' + href + '"] on Home'); return ''; }
    await page.waitForTimeout(2500); await settle(); return via;
  };
  /** the bill / invoice form's own Tax select (books-doc.js bd_tax): the pack's one taxed rate is the default (AU, AE, NZ); India lists several, so the person picks; says what the form offered */
  const pickDocTax = async (which) => {
    const sel = page.locator('#bd_tax'); if (!(await sel.count())) { findings.push('NOTE ' + which + ': the form has no Tax select (n/a-why: the default rate applies)'); return; }
    const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()])), cur = await sel.inputValue().catch(() => '');
    findings.push('NOTE ' + which + ' Tax select offers ' + opts.map((o) => o[0] + '=' + o[1]).join(' | ') + ' · value before: [' + cur + ']');
    { const noGst = T.rate > 0 && (cur === '' || Number(cur) === 0); findings.push((noGst ? 'STILL BROKEN ' : 'PROVEN ') + 'ACC-514 ' + which + ': the Tax box starts on [' + cur + '] (' + ((opts.find((o) => o[0] === cur) || [])[1] || 'blank') + '); the pack rate is ' + T.rate + '%'); }
    if (cur !== '' && Number(cur) === T.rate) return;
    const hit = opts.find((o) => o[0] !== '' && Number(o[0]) === T.rate); if (hit) { await sel.selectOption(hit[0]).catch(() => {}); findings.push('NOTE ' + which + ': picked the pack rate ' + hit[1] + ' (the form did not default it)'); } else findings.push('APP? ' + which + ': the Tax select has no ' + T.rate + '% option');
  };
  const typeName = async (name) => {
    const q = page.getByTestId('crm-addq'); await q.fill(name, { timeout: 10000 }); await page.waitForTimeout(1200);
    const v = await q.inputValue().catch(() => '');
    if (v !== name) { findings.push('APP? CRM add box: typed "' + name + '" by fill, the box reads "' + v + '"'); await q.fill(''); await q.pressSequentially(name, { delay: 40 }); await page.waitForTimeout(1200); findings.push('CRM add box typed key by key: reads "' + (await q.inputValue().catch(() => '')) + '"'); }
    else findings.push('CRM add box typed "' + name + '": reads back the same');
    await q.fill(''); await q.pressSequentially('sSnk/ s s', { delay: 60 }); await page.waitForTimeout(800); findings.push('KEY PROBE in the CRM add box: typed "sSnk/ s s" key by key, the box reads "' + (await q.inputValue().catch(() => '')) + '"');
    await q.fill(name); await page.waitForTimeout(800);
  };
  const menu = async (id, label) => {
    const tree = page.locator('button:visible').filter({ hasText: /^\s*[⟨<]\s*$/ }).first(); if (await tree.count()) { await tree.click().catch(() => {}); await page.waitForTimeout(600); }
    const byId = page.locator('[data-testid="acc-nav-' + id + '"]').first();
    const byText = page.locator('.nav-btn, nav button').filter({ hasText: new RegExp('^\\s*' + label + '\\s*$', 'i') }).first();
    const shown = async () => (await byId.isVisible().catch(() => false)) || (await byText.isVisible().catch(() => false));
    if (!(await shown())) { /* the menu groups (BOOKS · OUTSTANDINGS · PERIOD END · SETUP) are folded: open them one by one, as a person does */
      const heads = page.locator('button, [role=button]').filter({ hasText: /^\s*(BOOKS|OUTSTANDINGS|PERIOD END|SETUP)\s*$/i });
      const k = await heads.count();
      for (let i = 0; i < k && !(await shown()); i++) { await heads.nth(i).click().catch(() => {}); await page.waitForTimeout(500); }
    }
    const target = (await byId.isVisible().catch(() => false)) ? byId : byText;
    let e1txt = '';
    try { await target.click({ timeout: 5000 }); }
    catch (e1) { e1txt = String(e1 && e1.message || e1).replace(/\s+/g, ' ').slice(0, 260); await snap('menu-click-fail-' + id); const t2 = page.locator('button:visible').filter({ hasText: /^\s*[⟨<]\s*$/ }).first(); if (await t2.count()) { await t2.click().catch(() => {}); await page.waitForTimeout(800); }
      try { await target.click({ timeout: 15000 }); findings.push('SCRIPT/slow page: menu "' + id + '" clicked on the second try after a wait (first error: ' + e1txt.slice(0, 120) + ')'); } catch (e2) { const e2txt = String(e2 && e2.message || e2).replace(/\s+/g, ' ').slice(0, 300), named = /intercepts pointer events/.test(e2txt + ' ' + e1txt); await snap('menu-click-fail2-' + id); findings.push((named ? 'APP (ACC-511): menu "' + id + '" is covered, Playwright names the interceptor' : 'SCRIPT/slow page: menu "' + id + '" not clickable in 20 s, no interceptor named') + ' · ' + e2txt); await target.evaluate((el) => el.click()); if (named) menuByScript.push(id); } }
    await page.waitForTimeout(600); await settle();
  };
  /** another app (CRM, Finance) the way a person goes: a link to it on the page, else the app switcher in the top bar, else Home then its tile; says which door */
  const openApp = async (hrefPart, words) => {
    const here = () => page.url().includes(hrefPart);
    const finish = async (how) => { await page.waitForTimeout(1200); await settle(); return how; };
    const link = () => page.locator('a[href*="' + hrefPart + '"]:visible').first();
    if (here()) return 'already there';
    { const pil = /crm/.test(hrefPart) ? 'Customers' : 'Money'; try { const how = await goApp(hrefPart, pil); if (how && here()) return how; } catch (e) { findings.push('NAV goApp error: ' + String(e.message).slice(0, 100)); } }
    if (await link().count()) { await link().click(); return finish('link'); }
    /* the app switcher in the top bar (the button that names the app you are in) */
    const sw = page.locator('header button:visible, [class*=top] button:visible, [class*=bar] button:visible').filter({ hasText: /Accounts|CRM|Finance|Customers|Settings|Counter/ }).first();
    if (await sw.count()) { await sw.click().catch(() => {}); await page.waitForTimeout(800); if (await link().count()) { await link().click(); return finish('switcher link'); } const item = page.locator('[role=menuitem]:visible, [role=option]:visible, li:visible, a:visible, button:visible').filter({ hasText: words }).first(); if (await item.count()) { await item.click(); await page.waitForTimeout(1500); if (here() || await link().count() === 0) return finish('switcher'); } await page.keyboard.press('Escape').catch(() => {}); }
    /* Home: the area groups (Sell · Customers · Buy & stock · Money ...) open, the app's own links sit inside */
    const home = page.locator('button:visible, a:visible').filter({ hasText: /^\s*⌂?\s*Home\s*$/ }).first();
    {
      if (await home.count()) { await home.click(); await page.waitForTimeout(1800); } await settle();
      const grp = /crm/.test(hrefPart) ? 'Customers' : /finance/.test(hrefPart) ? 'Money' : /accounts/.test(hrefPart) ? 'Money' : 'Customers';
      const head = page.locator('button:visible, [role=button]:visible, summary:visible, h2:visible, h3:visible').filter({ hasText: new RegExp('^\\s*' + grp + '\\b') }).first();
      if (await head.count()) { await head.click().catch(() => {}); await page.waitForTimeout(1800); }
      await page.getByText(new RegExp('^\s*All of ' + grp)).first().waitFor({ timeout: 8000 }).catch(() => {});
      await snap('open-' + grp);
      { const panelText = await page.evaluate(() => [...document.querySelectorAll('.ix-panel:not([hidden])')].map((p) => (p.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 260)).join(' || ')); findings.push('PANEL of ' + grp + ' (open): ' + panelText);
        const pl = page.locator('.ix-panel:not([hidden]) a:visible, .ix-panel:not([hidden]) .cbsh-box:visible, .ix-panel:not([hidden]) .cbsh-sc:visible').filter({ hasText: words }).first();
        if (await pl.count()) { await pl.click({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(2500); await settle(); if (here()) return finish('Home panel card'); const inner = page.locator('a[href$="' + hrefPart + '"]:visible').first(); if (await inner.count()) { await inner.click(); return finish('Home panel card then link'); } } }
      const allWords = page.getByText(new RegExp('^\\s*All of ' + grp)).first();
      if (await allWords.count()) { await allWords.evaluate((el) => { el.scrollIntoView({ block: 'center', inline: 'nearest' }); let p = el.parentElement; while (p) { if (p.scrollHeight > p.clientHeight + 2) { p.scrollTop = p.scrollHeight; } p = p.parentElement; } }).catch(() => {}); await page.waitForTimeout(600); const popup = w.ctx.waitForEvent('page', { timeout: 5000 }).catch(() => null); await allWords.click({ timeout: 8000 }).catch(() => {}); const np = await popup; if (np) { await np.waitForLoadState('domcontentloaded').catch(() => {}); const u = np.url(); await np.close().catch(() => {}); if (u && u !== 'about:blank') { findings.push('NOTE: the Home door All of ' + grp + ' opened a NEW TAB (' + u.replace(BASE, '') + '); followed in this tab'); await page.goto(u); } } await page.waitForTimeout(2500); await settle();
        if (!here() && !(await page.locator('dialog[open]').count())) { await allWords.evaluate((el) => { const c = el.closest('a,button,[role=button],[onclick]') || el; c.click(); }).catch(() => {}); await page.waitForTimeout(2500); await settle(); }
        if (here()) return finish('Home group "All of ' + grp + '"');
        await snap('all-of-' + grp);
        const dlg = page.locator('dialog[open]').first();
        if (await dlg.count()) {
          const cards = await dlg.evaluate((d) => [...d.querySelectorAll('.cbsh-box,.cbsh-sc,a[href]')].map((c) => (c.tagName + ':' + (c.getAttribute('href') || '') + ':' + (c.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50))).slice(0, 20));
          findings.push('SHEET of All of ' + grp + ' holds: ' + cards.join(' | '));
          const inSheet = (await dlg.locator('a[href$="' + hrefPart + '"]:visible').count()) ? dlg.locator('a[href$="' + hrefPart + '"]:visible').first() : dlg.locator('a[href*="' + hrefPart + '"]:visible').first();
          if (await inSheet.count()) { await inSheet.click(); return finish('sheet link'); }
          const card = dlg.locator('.cbsh-box:visible, .cbsh-sc:visible, a:visible, button:visible').filter({ hasText: words }).first();
          if (await card.count()) { await card.scrollIntoViewIfNeeded().catch(() => {}); await card.click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2500); await settle(); if (here()) return finish('sheet card'); const inner = page.locator('a[href*="' + hrefPart + '"]:visible').first(); if (await inner.count()) { await inner.click(); return finish('sheet card then link'); } }
        } }
      if (await link().count()) { await link().click(); return finish('Home group link'); }
      const tile = page.locator('a:visible, button:visible, [role=link]:visible').filter({ hasText: words }).first();
      if (await tile.count()) { await tile.click(); await page.waitForTimeout(1500); if (here()) return finish('Home tile'); }
    }
    try { await reachDump('openApp-failed-' + hrefPart); } catch (_) {}
    try {
      const dump = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => /^\s*All of /.test((e.childNodes[0] && e.childNodes[0].nodeValue) || '') || /^\s*All of /.test(e.textContent || '') && e.children.length === 0).slice(0, 4).map((e) => ({ tag: e.tagName, role: e.getAttribute('role'), href: e.getAttribute('href'), target: e.getAttribute('target'), onclick: !!e.getAttribute('onclick'), cls: e.className, dataSheet: e.getAttribute('data-sheet'), hidden: e.hidden, visible: !!e.offsetParent, text: (e.textContent || '').trim().slice(0, 40), parent: e.parentElement && e.parentElement.className })));
      findings.push('DOM DUMP of the All-of element(s): ' + JSON.stringify(dump));
      findings.push('DOM DUMP popups seen this run: ' + (w.ctx.pages().length) + ' page(s); dialogs open: ' + (await page.locator('dialog[open]').count()));
      await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-openapp-fail.png') }).catch(() => {});
    } catch (_) {}
    const seen = await page.evaluate(() => [...document.querySelectorAll('a[href]')].filter((a) => a.offsetParent).map((a) => a.getAttribute('href')).slice(0, 14).join(' '));
    throw new Error('no way found to open ' + hrefPart + ' by clicking; on ' + page.url().replace(BASE, '') + '; visible links: ' + seen);
  };

  if (READY) {   /* the shop is made by the same routes the pages call, with the one device id the browser will carry (else 401 DEVICE_MISMATCH) */
    process.env.VIDEO_BOX = BOX; process.env.CB_DEVICE_ID = 'cwdev-' + HANDLE + '-' + hhmm;
    const L = require('C:/dev/toolset/sitfull/lib.cjs'), line = (k, r) => { console.log('SETUP ' + k + ' -> ' + (r && r.status) + ' ' + JSON.stringify(r && r.body).slice(0, 200)); return r; };
    line('register', await L.raw(BOX, 'POST', '/api/entities/register', null, { email: EMAIL, user_id: HANDLE, display_name: BIZ, context: { country: CC, currency_code: T.cur, timezone: TZ } }));
    const c = await L.signIn(BOX, EMAIL);
    const probe = async (stage) => { for (const q of ['?heads=1', '?heads=1&limit=20', '']) { const r = await c.get('/api/crm/parties' + q); console.log('CRM422PROBE stage=' + stage + ' GET /api/crm/parties' + q + ' -> ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 420)); } }; await probe('after register, before country');
    line('country-setup', await c.put('/api/governance/country-setup', { country: CC, currency: T.cur, fy_start_month: T.fyMonth, timezone: TZ, tax: { registered: true, number: T.taxNo, scheme: T.scheme }, particulars: (T.basis || T.period) ? { basis: T.basis || undefined, period: T.period || undefined } : {}, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } }));
    if (CRM422) await probe('after country-setup, before books');
    line('books/enable start_date ' + T.fyIso, await c.post('/api/books/enable', { start_date: T.fyIso }));
    const bf = line('books/backfill (ACC-512: did 1 July take?)', await c.get('/api/books/backfill'));
    if (CRM422) { await probe('after books on (1 July)'); console.log('CRM422PROBE done'); await w.ctx.browser().close().catch(() => {}); process.exit(0); }
    const me = (await c.get('/api/entities/me')).body.entity || {};
    findings.push('SETUP: books start through the api = ' + JSON.stringify((bf.body || {}).start_day) + ' (sent ' + T.fyIso + ')');
    const sess = JSON.stringify({ token: c.token, role: 'entity', name: me.display_name || BIZ, entity: me.display_name || BIZ, bridgeId: me.bridge_id || null, shop: 'open' });
    await w.ctx.addInitScript(([dev, ss]) => { try { localStorage.setItem('cb_device_id', dev); localStorage.setItem('cb_sess', ss); } catch (_) {} }, [process.env.CB_DEVICE_ID, sess]);
    await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 30000 }); await settle(); await dock();
  }
  /* 1 ── THE INDEX PAGE, then Register as a new owner would */
  await screen('C01', 'Open the site Index page, press Register / Start, register "' + BIZ + '" (' + CC + ') as ' + EMAIL + ' -> verify', async () => {
    await page.goto(BASE + '/'); await page.waitForTimeout(2500); await dock();
    const door = async () => page.locator('a:visible, button:visible').filter({ hasText: /register|get started|start|new shop|create (a |an )?(shop|entity|account|business)|new here/i }).first();
    let how = 'Index door';
    if (!(await (await door()).count())) { const av = page.locator('[data-testid=icon-avatar], [data-testid*=avatar], button:visible:text("Sign in"), a:visible:text("Sign in")').first(); if (await av.count()) { await av.click(); await page.waitForTimeout(1200); how = 'avatar Sign in, then link'; } }
    const d = await door();
    if (await d.count()) { const label = (await d.innerText().catch(() => '')).trim().slice(0, 40); await d.click(); how += ' "' + label + '"'; }
    else { findings.push('C01: the Index page offers no Register / Start door (looked for register, get started, new shop, create ..., new here; also the avatar Sign in) — went to /app.html#/welcome'); await page.goto(BASE + '/app.html#/welcome'); how = 'NO DOOR on the Index page; opened /app.html#/welcome'; }
    await page.waitForTimeout(1500);
    if (!(await has('[data-testid=onb-getstarted]')) && !(await has('[data-testid=reg-country]'))) { const c = page.getByText('Create an entity').first(); if (await c.count()) await c.click(); }
    if (await has('[data-testid=onb-getstarted]')) await page.getByTestId('onb-getstarted').click();
    if (await has('[data-testid=onb-role-business]')) { await page.getByTestId('onb-role-business').click(); await page.locator('[data-testid^="onb-bp-"]').first().click(); await page.getByTestId('onb-continue').click(); }
    const sel = page.getByTestId('reg-country'); await sel.waitFor({ state: 'visible', timeout: 20000 }); await sel.selectOption(CC);
    await page.getByTestId('reg-shop-name').fill(BIZ); await page.getByTestId('reg-name').fill(HANDLE); await page.getByTestId('reg-email').fill(EMAIL);
    await page.getByTestId('reg-submit').click();
    const otp = page.getByTestId('reg-otp'); await otp.waitFor({ state: 'visible', timeout: 20000 });
    const agree = page.getByTestId('reg-agree'); if (await agree.count() && !(await agree.isChecked().catch(() => true))) await agree.check();
    await otp.fill(testerCode()); await page.getByTestId('reg-submit').click();
    if (await page.getByText(/already has a ChitBridge sign-in/).first().isVisible({ timeout: 6000 }).catch(() => false)) { findings.push('SCRIPT: this seat email already existed (same minute as an earlier probe); pressed Continue'); await page.getByRole('button', { name: /Continue/ }).click().catch(() => {}); }
    { const later = page.getByTestId('reg-second-later'); if (await later.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false)) { findings.push('C01: the second-contact step (mobile number, ATHI-DECISIONS bf8e9752f phone optional) shows; pressed Not now (reg-second-later). Page said: ' + (await txt('[data-testid=reg-second]')).slice(0, 160)); await snap('c01-second-contact'); await later.click(); await page.waitForTimeout(1500); } }
    { const skip = page.getByTestId('reg-lock-skip'); if (await skip.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false)) { findings.push('C01: the lock-PIN step (OWNER-LOCK L1, testid reg-lock-skip) shows after the second-contact step; pressed Skip (the script predates it, 17 Dec patch)'); await snap('c01-lock-pin'); await skip.click(); await page.waitForTimeout(1500); } }
    await page.waitForFunction(() => /#\/(app|country)/.test(location.hash) || /Start here|Add your business/.test((document.body || { innerText: '' }).innerText), null, { timeout: 25000 });
    return { ok: true, saw: how + ' · registered ' + EMAIL + ', landed on ' + page.url().replace(BASE, '') };
  });

  /* 2 ── COUNTRY SETUP */
  await screen('C02', 'Country setup: ' + CC + ' · ' + T.taxWord + ' registered' + (T.basis ? ' · ' + T.basis + ' basis' : ' · pack-default basis') + (T.period ? ' · ' + T.period + ' ' + T.retWord : '') + ' · year from ' + new Date(2026, T.fyMonth - 1, 1).toLocaleString('en', { month: 'long' }), async () => {
    if (!(await has('[data-testid=cs-rows]'))) { const add = page.locator('button:visible, a:visible').filter({ hasText: /Add your business/ }).first(); if (await add.count()) { await add.click(); await page.waitForTimeout(2000); } }
    await page.waitForFunction(() => !/^\s*(Skip to content\s*)?Loading/i.test((document.body || { innerText: '' }).innerText) , null, { timeout: 20000 }).catch(() => {}); await settle();
    if (!(await has('[data-testid=cs-rows]'))) { const c = page.locator('nav button:visible, nav a:visible, button:visible, a:visible').filter({ hasText: /^\s*Country\s*$/ }).first(); await c.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {}); if (await c.count()) { await c.click(); await page.waitForTimeout(2500); } }
    if (!(await has('[data-testid=cs-rows]'))) return { ok: false, saw: 'no country step after pressing Add your business; on ' + page.url().replace(BASE, '') + ' · ' + (await body()).slice(0, 160) };
    await page.getByTestId('cs-rows').waitFor({ state: 'visible', timeout: 20000 });
    const pickBy = async (re) => { const sels = page.locator('[data-testid=cs-rows] select'); const k = await sels.count(); for (let i = 0; i < k; i++) { const sel = sels.nth(i); const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()])); const hit = opts.find((o) => re.test(o[1])); if (hit) { await sel.selectOption(hit[0], { timeout: 5000 }); await page.waitForTimeout(1500); return hit[1]; } } return 'no option like ' + re; };
    const said = [];
    said.push('country ' + (await txt('[data-testid=cs-rows]')).slice(-70));
    { const sl = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cs-rows] select')].map((x) => [...x.options].map((o) => o.textContent.trim()).join('/')).join(' || ')); findings.push('NOTE C02 selects the form offers (' + CC + '): ' + sl); }
    for (const [nm, re] of T.picks) said.push(nm + ' ' + (await pickBy(re).catch((e) => 'err ' + e.message.slice(0, 40))));
    { /* drift guard (17 Dec): the form is read live; any select still on its empty/placeholder option means the pack asks something the per-country answers table (picks) does not answer */ const open = await page.evaluate(() => [...document.querySelectorAll('[data-testid=cs-rows] select')].filter((x) => !x.value).map((x) => (x.closest('label,div') || x).innerText.split('\n')[0].slice(0, 60))); if (open.length) { findings.push('SCRIPT-DRIFT C02 (' + CC + '): the setup form still asks, unanswered by T.picks: ' + open.join(' | ') + ' (add a row to the CTRY table)'); said.push('UNANSWERED ' + open.join('/')); } }
    const num = page.getByTestId('cs-tax-number'); if (await num.isVisible().catch(() => false)) await num.fill(T.taxNo);
    if (!T.basis) findings.push('NOTE C02: ' + CC + ' has no cash-basis pick in this walk (n/a-why: ' + (CC === 'IN' ? 'India GST is on the invoice/supply; the pack offers one basis' : CC === 'AE' ? 'UAE VAT is on the tax-point (invoice) basis' : 'NZ walk uses the pack default, the invoice basis (GST101A)') + ')');
    const shot = await txt('[data-testid="cs-rows"]');
    const saved = page.waitForResponse((r) => /country-setup/.test(r.url()) && r.request().method() === 'PUT', { timeout: 30000 }).catch(() => null);
    await page.getByTestId('cs-save').click(); const res = await saved;
    if (res && res.status() === 503) await page.getByTestId('cs-open').click();
    await page.waitForTimeout(1500); const ready = page.locator('[data-testid=cs-ready-link],[data-testid=cs-open]').first(); if (/#\/country/.test(page.url()) && await ready.isVisible().catch(() => false)) { said.push('pressed ' + (await ready.innerText().catch(() => 'the open link'))); await ready.click(); }
    await page.waitForURL(/#\/app/, { timeout: 20000 }).catch(() => said.push('STAYED on ' + page.url().replace(BASE, '') + ' after Saved (no way on from this step)'));
    return { ok: !!res && res.status() < 400, saw: 'set ' + said.join(', ') + ' · saved ' + (res && res.status()) + ' · form said: ' + shot.slice(0, 140) };
  });

  /* 3 ── from the Home page open Accounts (the app's own door), then switch the books on */
  if (DIAG) {   /* --diag: after register + country, press the Accounts page's own Switch on and print every call, refusal and console error (no screens after that) */
    const log = [];
    page.on('response', async (r) => { const u = r.url(); if (!u.includes('/api/') || u.includes('/events/stream')) return; let b = ''; if (r.status() >= 400 || /books\/enable|country-setup|books\/status/.test(u)) b = (await r.text().catch(() => '')).slice(0, 300); log.push('API ' + r.request().method() + ' ' + u.replace(BASE, '') + ' -> ' + r.status() + (b ? ' ' + b : '')); });
    page.on('requestfailed', (q) => log.push('NETFAIL ' + q.method() + ' ' + q.url().slice(0, 110) + ' · ' + (q.failure() && q.failure().errorText)));
    page.on('console', (m) => { if (m.type() === 'error') log.push('CONSOLE ' + m.text().slice(0, 140) + ' @ ' + (m.location().url || '').slice(0, 90)); });
    page.on('pageerror', (e) => log.push('PAGEERROR ' + String(e.message).slice(0, 200)));
    const shot = (n) => page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-diag-' + n + '.png') }).catch(() => {});
    const me = await page.evaluate(async () => { try { const t = JSON.parse(localStorage.cb_sess).token; const h = { authorization: 'Bearer ' + t }; const out = {}; for (const p of ['/api/governance/country-setup', '/api/books/status', '/api/books/accounts']) { const r = await fetch(p, { headers: h }); out[p] = r.status + ' ' + (await r.text()).slice(0, 160); } return out; } catch (e) { return String(e); } });
    console.log('DIAG state before: ' + JSON.stringify(me));
    await page.goto(BASE + '/accounts.html'); await page.waitForTimeout(4000); await shot('1-accounts');
    console.log('DIAG page: ' + (await body()).slice(0, 200));
    const sw = page.locator('button:visible').filter({ hasText: /^Switch on$/ }).first();
    console.log('DIAG switch buttons: ' + (await sw.count()));
    if (await sw.count()) { await sw.click(); await page.waitForTimeout(3000); await shot('2-after-click'); console.log('DIAG dialog/after click: ' + (await txt('[role=dialog], dialog, .modal, .sheet, .ui-dialog')).slice(0, 300) + ' || page: ' + (await body()).slice(0, 200)); const cf = page.locator('[role=dialog] button:visible, dialog button:visible, .modal button:visible, .sheet button:visible, .ui-dialog button:visible').filter({ hasText: /^(Switch on|Turn on|Start|Save|Yes|Confirm|Continue|OK)/i }).last(); console.log('DIAG confirm buttons: ' + (await cf.count())); if (await cf.count()) { await cf.click(); await page.waitForTimeout(8000); await shot('3-after-confirm'); } }
    console.log('DIAG page after: ' + (await body()).slice(0, 200));
    console.log('DIAG calls:\n' + log.join('\n'));
    return;
  }
  await screen('C03', 'Home › Switch on your books (then Accounts opens)', async () => {
    const home = page.locator('button:visible, a:visible').filter({ hasText: /^\s*⌂?\s*Home\s*$/ }).first();
    if (await home.count()) { await home.click(); await page.waitForTimeout(2000); await settle(); }
    const tile = page.locator('button:visible, a:visible, [role=button]:visible').filter({ hasText: /Switch on your books/ }).first();
    let how = 'Home tile';
    if (await tile.count()) { await tile.click(); await page.waitForTimeout(2000); }
    else { how = 'no Start-here tile; Accounts door'; await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }); }
    const sw = page.locator('button:visible, [data-testid=todo-switch-on]').filter({ hasText: /^Switch on$/ }).first();
    await page.evaluate(() => { window.__clicks = []; document.addEventListener('click', (e) => { window.__clicks.push((e.target && e.target.tagName) + ' ' + ((e.target && (e.target.innerText || e.target.id)) || '').slice(0, 30)); }, true); }).catch(() => {});
    page.on('request', (q) => { if (q.method() === 'POST' && q.url().includes('/api/books/enable')) enableBody = String(q.postData() || '').slice(0, 200); });
    const apiBefore = W_.bad.length, consBefore = W_.cons.length;
    if (await sw.count()) { await sw.click(); await page.waitForTimeout(1800); }
    const dateBox = page.locator('[data-testid=ledger-start-date], #' + 'bk_start_day, input[type=date]:visible').first();
    let opened = await dateBox.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false);
    for (let again = 0; !opened && again < 2; again++) { /* the button can be pressed before the page is ready (3 runs in 4 opened first time): press it again */
      const cap = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Switch on$/.test(x.innerText.trim()) && x.offsetParent); if (!b) return 'button gone; clicks seen: ' + JSON.stringify(window.__clicks || []); const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return 'button disabled=' + b.disabled + ' aria-disabled=' + b.getAttribute('aria-disabled') + ' box=' + Math.round(r.x) + ',' + Math.round(r.y) + ' topmost=' + (top ? top.tagName + ' ' + (top.innerText || top.id || '').slice(0, 30) : 'none') + ' covered=' + (top !== b && !b.contains(top)) + ' clicks seen=' + JSON.stringify(window.__clicks || []) + ' dialogs=' + document.querySelectorAll('[role=dialog],dialog,.modal,.sheet').length; });
      const failShot = path.join(SHOTS, 'walk-circle-fresh-switchon-nodialog-' + again + '.png'); await page.screenshot({ path: failShot }).catch(() => {});
      const note = 'C03 FAILED PRESS #' + (again + 1) + ': ' + cap + ' · api since press: ' + JSON.stringify(W_.bad.slice(apiBefore)) + ' · console since press: ' + JSON.stringify(W_.cons.slice(consBefore)) + ' · shot ' + failShot; findings.push(note); how += ' · ' + note.slice(0, 260);
      await settle(); const b2 = page.locator('button:visible').filter({ hasText: /^Switch on$/ }).first(); if (!(await b2.count())) break; await b2.click().catch(() => {}); how += ' · pressed Switch on again'; opened = await dateBox.waitFor({ state: 'visible', timeout: 8000 }).then(() => true).catch(() => false); }
    if (await dateBox.count()) { const pre = await page.evaluate(() => { const e = document.getElementById('cbledger-start') || document.querySelector('[data-testid=ledger-start-date]'); return e ? ['tag=' + e.tagName, 'type=' + e.type, 'value=[' + e.value + ']', 'min=' + e.min, 'max=' + e.max, 'placeholder=' + e.placeholder, 'text=' + (e.innerText || '').slice(0, 40)].join(' ') : 'no box'; }); console.log('DIALOG DATE BOX before typing: ' + pre); how += ' · date box was: ' + pre; await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-switchon-dialog.png') }).catch(() => {});
      await dateBox.click().catch(() => {}); await dateBox.fill(BOOKS_START.text).catch(() => {}); await page.keyboard.press('Tab').catch(() => {}); await page.waitForTimeout(600);
      { const rb = await page.evaluate(() => { const e = document.getElementById('cbledger-start') || document.querySelector('[data-testid=ledger-start-date]'); return e ? 'box shows [' + e.value + '], native [' + ((document.querySelector('input[type=date][data-cbdf],input[type=date]') || {}).value || '') + ']' : 'no box'; }); findings.push('C03 typed "' + BOOKS_START.text + '" + Tab: ' + rb); } how += ' · start date ' + BOOKS_START.text; }
    const dtxt = await txt('[role=dialog], .modal, .sheet, dialog, .ui-dialog') || await page.evaluate(() => { const d = document.querySelector('[data-testid=ledger-start-date]'); const c = d && d.closest('div[class],section,form'); return c ? c.parentElement.innerText.replace(/\s+/g, ' ').slice(0, 200) : ''; });
    const confirm = page.locator('button:visible').filter({ hasText: /^(Switch on|Turn on|Start|Save|Yes|Confirm|Continue|OK)/i }).last();
    if (await confirm.count()) await confirm.click(); else if (dtxt) findings.push('C03: a dialog showed but no confirm button was found: ' + dtxt.slice(0, 120));
    await page.waitForTimeout(1500); const refusal = await page.evaluate(() => { const e = document.querySelector('[data-cb-error-code],[role=alert],.pe-bad'); return e ? e.innerText.replace(/\s+/g, ' ').slice(0, 160) : ''; }); if (refusal) how += ' · screen said: ' + refusal;
    let up = await page.waitForSelector('[data-testid="acc-nav-todo"]', { timeout: 20000 }).then(() => true).catch(() => false);
    if (!up) { await openApp('accounts.html', /Accounts|Books|Ledger/i).catch(() => {}); up = await page.waitForSelector('[data-testid="acc-nav-todo"]', { timeout: 15000 }).then(() => true).catch(() => false); how += ' + opened Accounts'; }
    await settle();
    return { ok: up && !/not switched on/i.test(await body()), saw: how + ' · dialog: ' + dtxt.slice(0, 160) + ' · after: ' + (await body()).slice(0, 100) };
  });

  /* ACC-512 (permanent row): the typed books-start date must reach start_date; read back from the server (GET /api/books/backfill start_day), never from the box */
  await screen('C03b', 'Books start read-back: typed ' + BOOKS_START.text + ', server must hold ' + BOOKS_START.iso + ' (ACC-512)', async () => {
    const rb = await page.evaluate(async () => { try { const t = JSON.parse(localStorage.cb_sess).token, h = { authorization: 'Bearer ' + t }; const r = await fetch('/api/books/backfill', { headers: h }), r2 = await fetch('/api/books/bank/statement-files?limit=1', { headers: h }), t2 = await r2.text(); const bs = /"books_start":"?([0-9-]{10})/.exec(t2); return r.status + ' ' + (await r.text()).slice(0, 300) + ' || statement-files ' + r2.status + ' books_start=[' + (bs ? bs[1] : '') + ']'; } catch (e) { return 'err ' + e.message; } });
    const m = /"start_day":"?(\d{4}-\d{2}-\d{2})/.exec(rb), got = m ? m[1] : '';
    const bsm = /books_start=\[([0-9-]*)\]/.exec(rb), screenStart = bsm ? bsm[1] : '', ok = got === BOOKS_START.iso && (!screenStart || screenStart === BOOKS_START.iso);
    findings.push((ok ? 'PROVEN ' : 'STILL BROKEN ') + 'ACC-512: typed ' + BOOKS_START.text + ' (expect ' + BOOKS_START.iso + '), POST /api/books/enable sent ' + (enableBody || 'NOTHING SEEN') + ', GET /api/books/backfill start_day = [' + got + '], the books start the Bank screen reads (statement-files books_start) = [' + screenStart + '] raw ' + rb.slice(0, 160));
    return { ok, saw: 'sent ' + (enableBody || '-') + ' · start_day [' + got + '] expected ' + BOOKS_START.iso };
  });

  await screen('C04', 'Accounts home / To do (left menu)', async () => { await menu('todo', 'To do'); const b = await body(); return { ok: /To do|books start|owed|Nothing|up to date/i.test(b) && b.length > 10, saw: b.slice(0, 160) }; });

  /* 5 ── BANK */
  await screen('C05', 'Bank home (left menu)', async () => { await menu('bank', 'Bank'); await page.waitForSelector('[data-testid=bank-file],[data-testid=bank-home-status],[data-testid=bank-stmts-add],[data-testid=bank-form]', { timeout: 25000 }).catch(() => {}); const b = await body(); return { ok: /bank/i.test(b) && b.length > 30, saw: b.slice(0, 180) }; });
  const CLOSE = 5000 + 1100 - 1650 - T.fee + 12.5 + T.inv, CLOSE_TXT = CLOSE.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const csv = statementFile();
  await screen('C06', 'Bank: add a 5-line statement (example narrations)', async () => {
    if (!(await has('[data-testid=bank-file]'))) { const add = page.getByTestId('bank-stmts-add'); if (await add.count()) await add.click().catch(() => {}); await page.waitForTimeout(800); }
    await page.waitForSelector('[data-testid=bank-file]', { state: 'attached', timeout: 15000 });
    await page.setInputFiles('[data-testid=bank-file]', csv); await page.waitForTimeout(3000);
    if (await has('[data-testid=bank-currency]')) { await page.fill('[data-testid=bank-currency]', T.cur); await page.click('[data-testid=bank-currency-go]'); }
    await page.waitForSelector('[data-testid^=bank-row-],[data-testid=bank-line],[data-testid=bank-list]', { timeout: 30000 }).catch(() => {}); await settle();
    const rows = await page.locator('[data-testid^=bank-row-],[data-testid=bank-line]').count(); const b = await body();
    made.statement = rows >= 5 || /EXAMPLE|RENT|INTEREST/.test(b) || (/\b5 lines\b/.test(b) && b.includes(CLOSE_TXT)); PRE.bankText = await page.evaluate(() => document.body.innerText); await snap('c06-statement');
    return { ok: made.statement, saw: rows + ' lines; ' + b.slice(0, 200) };
  }, [/books-start|before/i]);
  /* ACC-510 (permanent row; run with --books-start=today --stmt-back=7 so the 5 lines are dated BEFORE the books start): one story, not two */
  await screen('C06b', 'Bank: lines dated before the books start say ONE thing (ACC-510)', async () => {
    const b = await body(), before = /before your books start|dated before/i.test(b), toGo = /\b\d+ lines? (are |is )?to go\b|\bto go\b/i.test(b), unexpl = /unexplained/i.test(b);
    await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc510-bank.png'), fullPage: false }).catch(() => {});
    const applies = STMT_BACK > 0 && BOOKS_START.iso === new Intl.DateTimeFormat('en-CA', { timeZone: T.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const two = before && (toGo || unexpl);
    findings.push((!applies ? 'NOT APPLICABLE (run without --books-start=today --stmt-back=7) ' : two ? 'STILL BROKEN ' : 'PROVEN ') + 'ACC-510: page says before-start=' + before + ', "to go"=' + toGo + ', "Unexplained"=' + unexpl + ' · text: ' + b.replace(/\s+/g, ' ').slice(0, 700));
    return { ok: !two, saw: 'before-start ' + before + ' · to go ' + toGo + ' · unexplained ' + unexpl + ' · ' + b.replace(/\s+/g, ' ').slice(0, 300) };
  });

  await screen('C07', 'Bank: answer one line through the flow (the account fee: pick its answer card), save', async () => {
    const recordOpening = async (why) => {
      const rec = page.locator('[data-testid=bank-opening-record]:visible').first();
      if (!(await rec.count())) return false;
      findings.push('C07 owner order: ' + why + ', recording the opening balance first: "' + (await rec.innerText()).replace(/\s+/g, ' ').slice(0, 80) + '"');
      await rec.click().catch(() => {}); await page.waitForTimeout(1500);
      const ok = page.locator('[data-testid=confirm-ok]:visible').first(); if (await ok.count()) await ok.click().catch(() => {});
      await page.waitForTimeout(4000); made.opening = true; await snap('c07-opening-recorded'); return true;
    };
    await recordOpening('summary page');
    for (let go = 0; go < 3 && !(await page.locator('[data-testid^=bank-row-]').filter({ hasText: /SERVICING|FEE/i }).count()); go++) {
      const btn = page.locator('button:visible, a:visible').filter({ hasText: /^\s*See all \d+ lines/ }).first();
      findings.push('C07 summary buttons: ' + (await page.evaluate(() => Array.from(document.querySelectorAll('button')).filter((e) => e.offsetParent && !e.disabled).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 50).slice(0, 14).join(' | '))));
      if (!(await btn.count())) break; await btn.click().catch(() => {}); await page.waitForTimeout(2200); await snap('c07-open-lines-' + go);
    }
    if (!made.opening) await recordOpening('line list');
    const row = page.locator('[data-testid^=bank-row-]').filter({ hasText: /SERVICING|FEE/i }).first();
    if (!(await row.count())) return { ok: false, saw: 'the fee line is not listed: ' + (await body()).slice(0, 160) };
    const caret = row.locator('[data-caret]').first(); if (await caret.count()) await caret.click(); else await row.click(); await page.waitForTimeout(1200);
    const cardNames = () => page.evaluate(() => { const q = [...document.querySelectorAll('*')].find((e) => e.children.length === 0 && /^Pick one\.?$/.test((e.textContent || '').trim()) && e.offsetParent); if (!q) return []; const y = q.getBoundingClientRect().y; return [...document.querySelectorAll('button')].filter((b) => b.offsetParent && b.getBoundingClientRect().y >= y - 2).map((b) => b.innerText.split('\n')[0].trim()).filter((x) => x && !/^Collapse$/.test(x)); });
    const saveBtn = () => page.locator('button:visible:not([disabled])').filter({ hasText: /^(Save|Add to books|Add to your books|Add it|Add this|Add entry|Add \d+ lines?|Add$|Post|Done)/ }).first();
    const names = [], picked = [];
    /* 17 Dec: FIN-116 (public/app/bank-preview-ui-asks.js taxKindBox): a money-out line carries no tax until the owner says what kind; the question reads 'Does this carry <VAT|GST>? Say what kind it is.' with a select (data-act=taxkind1, options = the pack's kinds) and 'Use this'. The pack's pick is answered from T.feeKind; the hand figures (input tax on the fee) assume the fee is taxed at the pack rate. */
    const answerTaxKind = async () => { const sel = page.locator('select[data-act=taxkind1]:visible').first(); if (!(await sel.count())) return false; const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent.trim()])); const want = T.feeKind && opts.find((o) => T.feeKind.test(o[1])); if (want) await sel.selectOption(want[0]).catch(() => {}); findings.push('C07 tax-kind question (FIN-116) offered: ' + opts.map((o) => o[1]).join(' / ') + ' · answered ' + (want ? want[1] : 'the pack suggestion already selected')); const use = page.locator('button[data-act=taxuse]:visible').first(); if (await use.count()) { await use.click().catch(() => {}); await page.waitForTimeout(2200); await snap('c07-taxkind'); picked.push('tax kind ' + (want ? want[1] : 'suggested')); return true; } return false; };
    await answerTaxKind();
    for (let round = 0; round < 5 && !(await saveBtn().count()); round++) {
      await answerTaxKind();
      const here = await cardNames(); names.push(here.join(' | '));
      const pick = here.find((n) => /fee|charge|cost/i.test(n)) || here.find((n) => /something else|other/i.test(n)) || here.find((n) => !/^(Moved between|Cash taken|Tax paid|A loan repayment|Back|Cancel)/i.test(n));
      if (!pick) break;
      picked.push(pick); const card = page.locator('button:visible').filter({ hasText: pick }).first(); await card.scrollIntoViewIfNeeded().catch(() => {}); await card.click().catch(() => {}); await page.waitForTimeout(2200); await snap('c07-after-' + pick);
    }
    for (let extra = 0; extra < 3 && !(await saveBtn().count()); extra++) {
      const next = (await cardNames()).find((n) => !/^(Moved between|Cash taken|Tax paid|A loan repayment|Something else|Back|Cancel)/i.test(n));
      if (next) { picked.push(next); await page.locator('button:visible').filter({ hasText: next }).first().click().catch(() => {}); await page.waitForTimeout(2000); } else break;
    }
    for (let q2 = 0; q2 < 3 && !(await saveBtn().count()); q2++) {
      const btns = await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^=bank-row-] button, [data-testid=bank-list] button, [data-testid=bank-list] [role=button]')).filter((e) => e.offsetParent && !e.disabled).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 90));
      findings.push('C07 round ' + q2 + ' buttons: ' + btns.slice(0, 24).join(' | '));
      const want = btns.find((t) => /bank fee|fee|charge|bank cost|expense|cost/i.test(t) && !/something else|speak|^back|cancel/i.test(t)) || btns.find((t) => /^(I paid|Money paid|A payment|I bought|A purchase)/i.test(t));
      if (!want) break;
      picked.push(want); await page.locator('button:visible').filter({ hasText: want }).first().click().catch(() => {}); await page.waitForTimeout(2200); await snap('c07-q2-' + q2);
    }
    await answerTaxKind();
    if (!(await saveBtn().count())) {
      const nm = page.locator('button:visible').filter({ hasText: /^\s*Name the party or account yourself/ }).first();
      if (await nm.count()) {
        await nm.scrollIntoViewIfNeeded().catch(() => {}); await nm.click().catch(() => {}); await page.waitForTimeout(1500); await snap('c07-name-open');
        const sels = page.locator('select:visible').filter({ has: page.locator('option', { hasText: /^Choose/ }) });
        const nSel = await sels.count(); findings.push('C07 account selects visible: ' + nSel);
        if (nSel >= 2) {
          const s1 = sels.nth(0), s2 = sels.nth(1);
          const o1 = await s1.locator('option').allInnerTexts(); findings.push('C07 group options: ' + o1.join(' | '));
          const g = o1.find((t) => /bank.*(fee|charge)|merchant fee/i.test(t)) || o1.find((t) => /^(?!.*not an expense).*(expense|cost)/i.test(t)) || o1.find((t) => t && !/^Choose/.test(t));
          if (g) { await s1.selectOption({ label: g }).catch(() => {}); await page.waitForTimeout(1200); }
          const o2 = await s2.locator('option').allInnerTexts(); findings.push('C07 account options after "' + g + '": ' + o2.slice(0, 30).join(' | '));
          const a2 = (CC !== 'AU' && !FEE_NORATE && o2.find((t) => new RegExp('^' + T.taxWord + ' ' + T.rate + '(\.0+)?%$', 'i').test(t))) || o2.find((t) => /bank (fees?|charges?)|bank/i.test(t)) || o2.find((t) => /fees?|charges?/i.test(t)) || o2.find((t) => t && !/^Choose/.test(t));
          if (a2) { await s2.selectOption({ label: a2 }).catch(() => {}); await page.waitForTimeout(1000); picked.push(g + ' > ' + a2); }
          await snap('c07-account-chosen');
          const use = page.locator('button:visible').filter({ hasText: /^\s*Use this account/ }).first(); if (await use.count()) { await use.click().catch(() => {}); await page.waitForTimeout(2500); await snap('c07-used'); }
        }
      }
    }
    if (!(await saveBtn().count())) {
      const am = page.locator('button:visible').filter({ hasText: /^\s*Add missing/ }).first();
      if (await am.count()) { await am.scrollIntoViewIfNeeded().catch(() => {}); await am.click().catch(() => {}); await page.waitForTimeout(2500); await snap('c07-add-missing'); picked.push('Add missing'); findings.push('C07 after Add missing, buttons: ' + (await page.evaluate(() => Array.from(document.querySelectorAll('button, [role=button]')).filter((e) => e.offsetParent && !e.disabled).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 60).slice(0, 30).join(' | ')))); }
    }
    const more = page.locator('[data-testid=bank-add]:visible, [data-testid=bank-sheet-add]:visible').first(); if ((await more.count()) && !/Press the Add button/.test(await body())) { await more.click().catch(() => {}); await page.waitForTimeout(1500); }
    const save = page.locator('button:visible:not([disabled])').filter({ hasText: /^(Save|Add to books|Add to your books|Add it|Add this|Add entry|Add \d+ lines?|Add$|Post|Done)/ }).first();
    const domDump = async (tag) => {
      const d = await page.evaluate(() => {
        const vis = (e) => e.offsetParent !== null;
        const btns = Array.from(document.querySelectorAll('button,[role=button],a')).filter(vis).map((e) => (e.getAttribute('data-testid') || '-') + '|' + (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50) + '|disabled=' + (e.disabled === true || e.getAttribute('aria-disabled') === 'true') + '|title=' + (e.getAttribute('title') || '')).filter((s) => /add|record|opening|review|right|sign|save|post/i.test(s));
        const ban = document.querySelector('[data-testid=bank-opening-record]');
        const banBox = ban ? (ban.closest('div,section') || ban.parentElement) : null;
        const lst = document.querySelector('[data-testid=bank-list]');
        const addEl = Array.from(document.querySelectorAll('button')).filter((e) => /^\s*Add\b/.test(e.innerText || '') && vis(e));
        return { btns, banner: banBox ? banBox.innerText.replace(/\s+/g, ' ').slice(0, 300) : 'NO BANNER', bannerHtml: banBox ? banBox.outerHTML.slice(0, 1200) : '', addHtml: addEl.map((e) => e.outerHTML.slice(0, 400)), listHtmlTail: lst ? lst.innerHTML.slice(-2500) : 'NO LIST', hasPressAdd: /Press the Add button/.test(document.body.innerText) };
      }).catch((e) => ({ err: String(e) }));
      findings.push('C07 DOM ' + tag + ' buttons: ' + JSON.stringify(d.btns));
      findings.push('C07 DOM ' + tag + ' banner: ' + d.banner + ' || html ' + d.bannerHtml);
      findings.push('C07 DOM ' + tag + ' Add elements: ' + JSON.stringify(d.addHtml) + ' · says press Add: ' + d.hasPressAdd);
      findings.push('C07 DOM ' + tag + ' list html tail: ' + String(d.listHtmlTail).replace(/\s+/g, ' ').slice(-2000));
      await snap('c07-dom-' + tag);
    };
    await domDump('before-banner');
    if (!(await save.count())) {
      const rec = page.locator('[data-testid=bank-opening-record]:visible').first();
      if (await rec.count()) { findings.push('C07: Add not enabled; banner present, pressing "' + (await rec.innerText()).replace(/\s+/g, ' ').slice(0, 80) + '" as an owner would'); await rec.click().catch(() => {}); await page.waitForTimeout(1500); { const ok = page.locator('[data-testid=confirm-ok]:visible').first(); if (await ok.count()) { findings.push('C07: confirm dialog pressed (confirm-ok)'); await ok.click().catch(() => {}); } } await page.waitForTimeout(4000); await domDump('after-banner'); }
    }
    findings.push('C07 enabled buttons before save: ' + (await page.evaluate(() => Array.from(document.querySelectorAll('button')).filter((e) => e.offsetParent && !e.disabled).map((e) => (e.innerText || '').replace(/s+/g, ' ').trim().slice(0, 40)).filter(Boolean).join(' | '))));
    if (!(await save.count())) { await reachDump('C07-no-save'); await snap('c07-no-save'); }
    const said = (await txt('[data-testid=bank-list]')).slice(0, 220);
    if (!(await save.count())) return { ok: false, saw: 'picked ' + JSON.stringify(picked) + ' but no enabled save; questions seen: ' + names.join(' // ') + ' · the fee line now reads: ' + ((await txt('[data-testid=bank-list]')).split('ACCOUNT SERVICING FEE')[1] || '').slice(0, 320) + ' · list: ' + said };
    await save.click(); await page.waitForTimeout(4500);
    let finalPressed = '';
    { const fin = page.locator('button:visible:not([disabled])').filter({ hasText: /^\s*Add this line to your books\s*$/ }).first();
      if (await fin.count()) { finalPressed = (await fin.innerText()).replace(/\s+/g, ' ').trim(); await snap('c07-final-add'); await fin.click().catch(() => {}); await page.waitForTimeout(5000); await snap('c07-after-final-add'); findings.push('C07: second press in the Add to your books sheet: "' + finalPressed + '"'); }
      const still = await page.locator('button:visible').filter({ hasText: /^\s*Add this line to your books/ }).count(); if (still) { findings.push('C07: the sheet still shows its final Add button after pressing it'); return { ok: false, saw: 'final Add pressed but the sheet is still open' }; } }
    { const cl = page.locator('[role=dialog] button:visible, dialog button:visible, .modal button:visible, button:visible').filter({ hasText: /^\s*Close\s*$/ }).last(); if (await cl.count()) { await cl.click().catch(() => {}); await page.waitForTimeout(1200); findings.push('C07: closed the Add to your books sheet (it stays open after the add: 1 added, other lines still need answers)'); } }
    made.fee = true;
    return { ok: true, saw: 'picked ' + JSON.stringify(picked) + ', saved · list now: ' + (await body()).slice(0, 120) };
  });

  /* 8 ── THE BOOKS VIEWS, by the left menu */
  let DAYBOOK_DEFAULT_OK = true;
  const pickDaybookView = async () => {
    const sel = page.locator('select:visible').first(); if (!(await sel.count())) return;
    const opts = await sel.locator('option').allInnerTexts(); const cur = await sel.evaluate((e) => e.options[e.selectedIndex] && e.options[e.selectedIndex].text).catch(() => '');
    findings.push('C08 Day book "View as" default: ' + cur + ' (options: ' + opts.join(' | ') + ')');
    { const t0 = await body(); const fee = new RegExp('(?<![\\d,])' + m2(T.fee).replace('.', '\\.')).test(t0), open = /(?<![\d,])5,000\.00/.test(t0); DAYBOOK_DEFAULT_OK = fee && open; findings.push((DAYBOOK_DEFAULT_OK ? 'APP CHECK ok' : 'APP: Day book DEFAULT view (' + cur + ') does not show each entry amount') + ' · fee entry ' + m2(T.fee) + ' on screen: ' + fee + ' · opening entry 5,000.00 on screen: ' + open); await snap('c08-daybook-default'); }
    const d = opts.find((o) => /^D\b/.test(o)); if (d && cur !== d) { await sel.selectOption({ label: d }).catch(() => {}); await page.waitForTimeout(2000); }
  };
  const view = (id, label, mid, mlabel, re) => screen(id, label + ' (left menu)', async () => { if (!/accounts\.html/.test(page.url())) { await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }).catch(() => {}); } await menu(mid, mlabel); if (mid === 'daybook') await pickDaybookView(); const b = await body(); if (mid === 'overview') { await page.waitForTimeout(2500); const ob = await body(); const tile = CC !== 'AU' || /GST\s*1A\s*[\u2212\u2013\-]\s*1B/.test(ob); if (CC !== 'AU') findings.push('NOTE C14: the "GST 1A - 1B" note line is an AU BAS label (n/a-why: ' + CC + ' has no 1A/1B; its return is ' + T.retWord + '); the tile figure is read by the values pass instead'); findings.push((tile ? 'APP CHECK ok' : 'APP: the BAS owed tile on How we are doing has no "GST 1A − 1B" note line (cap-books-overview.js gstTile, AU pack 1.0.9)') + ' · BAS owed text: ' + (ob.match(/BAS owed[\s\S]{0,160}/i) || ['no BAS owed tile'])[0].replace(/\s+/g, ' ')); await snap('c14-bas-owed-tile'); const owedTxt = (ob.match(/BAS owed[\s\S]{0,160}/i) || [''])[0], hasFig = /\d[\d,]*\.\d\d/.test(owedTxt); if (!tile && !hasFig) findings.push('NOTE C14: label n/a (no figure): the BAS owed tile carries no return figure for the due-day period, so the GST 1A − 1B line is not drawn (web #1134 note)'); if (!tile && hasFig) return { ok: false, saw: 'APP: the BAS owed tile has no "GST 1A − 1B" note line; shot walk-circle-fresh-diag-NN-c14-bas-owed-tile · ' + ob.replace(/\s+/g, ' ').slice(0, 140) }; } if (mid === 'daybook' && !DAYBOOK_DEFAULT_OK) return { ok: false, saw: 'APP: the Day book default view does not show each entry amount (fee ' + m2(T.fee) + ' and opening 5,000.00 missing); shot walk-circle-fresh-diag-NN-c08-daybook-default' }; return { ok: re.test(b) && b.length > 30, saw: b.slice(0, 200) }; });
  await view('C08', 'Day book (View as)', 'daybook', 'Day book', /Day ?book|entries|Nothing|View as|shown|end of list/i);
  await view('C09', 'Ledgers', 'ledgers', 'Ledgers', /Ledger|account/i);
  await view('C10', 'Trial balance', 'tb', 'Trial balance', /Trial|debit|credit|Total/i);
  await view('C11', 'Profit and loss', 'pl', 'Profit and loss', /Profit|income|expense|sales/i);
  await view('C12', 'Balance sheet', 'bs', 'Balance sheet', /Balance|assets|liabilit/i);
  await view('C13', T.retMenu.replace(/ return$/, '') + ' return (Tax close & pay)', 'gstclose', 'Tax close & pay', /GST|BAS|return|period|tax/i);
  await view('C14', 'How we are doing (dashboard)', 'overview', 'How we are doing', /doing|sales|profit|week|month/i);
  await view('C15', 'Receivables', 'receivables', 'Receivables', /Receivable|owe|customer|Nobody|New sales invoice/i);

  /* 16 ── a new customer (CRM, by its door), then Receivables › New sales invoice */
  await screen('C16', 'Open CRM, add a new customer; back in Accounts › Receivables press New sales invoice', async () => {
    const how = await openApp('crm.html', /CRM|Customers|Parties/i);
    await page.waitForSelector('[data-testid=crm-add]', { timeout: 25000 }).catch(async () => { const p = page.locator('a:visible, button:visible').filter({ hasText: /^(Parties|Customers|People)/ }).first(); if (await p.count()) await p.click(); await page.waitForSelector('[data-testid=crm-add]', { timeout: 15000 }); });
    await page.getByTestId('crm-add').click(); await typeName(T.cust);
    const local = page.getByTestId('crm-add-local'); if (await local.count()) await local.click().catch(() => {});
    const role = page.getByTestId('crm-add-role-customer'); if (await role.isVisible().catch(() => false)) await role.click();
    const goBtn = page.getByTestId('crm-add-local-go'); if (await goBtn.isVisible().catch(() => false)) await goBtn.click(); await page.waitForTimeout(2000);
    await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }); await menu('receivables', 'Receivables');
    await page.getByTestId('en-door-sale_invoice').click(); await page.waitForSelector('[data-testid=doc-amount]', { timeout: 15000 });
    const party = page.locator('#bd_party'); const tag = await party.evaluate((e) => e.tagName).catch(() => '');
    if (tag === 'SELECT') await party.selectOption({ index: 1 }).catch(() => {}); else { await party.click().catch(() => {}); await page.locator('[role=option]:visible').filter({ hasText: /Example Customer/ }).first().click().catch(() => {}); }
    await pickDocTax('C16'); await snap('c16-invoice-form'); await page.getByTestId('doc-amount').fill(m2(T.inv)); await page.waitForTimeout(400);
    await page.locator('button:visible').filter({ hasText: /^Save invoice/ }).first().click(); await page.waitForTimeout(4000);
    const said = await txt('[data-testid=doc-said]'); const b = await body();
    made.invoice = !said;
    return { ok: !said, saw: '(CRM via ' + how + ') ' + (said ? 'form said: ' + said : 'saved') + ' · ' + b.slice(0, 160) };
  });
  await view('C17', 'Payables', 'payables', 'Payables', /Payable|owe|supplier|bill|No one/i);
  await screen('C18', 'CRM: add a new supplier; Accounts › Payables press New bill', async () => {
    await openApp('crm.html', /CRM|Customers|Parties/i);
    await page.waitForSelector('[data-testid=crm-add]', { timeout: 25000 });
    try {
      await page.getByTestId('crm-add').click({ timeout: 10000 }); await typeName(T.sup); await snap('c18-add-open');
      const local = page.getByTestId('crm-add-local'); if (await local.count()) await local.click({ timeout: 8000 }).catch(() => {});
      const role = page.getByTestId('crm-add-role-supplier'); if (await role.isVisible().catch(() => false)) await role.click({ timeout: 8000 });
      const goBtn = page.getByTestId('crm-add-local-go'); if (await goBtn.isVisible().catch(() => false)) await goBtn.click({ timeout: 8000 }); await page.waitForTimeout(2000); await snap('c18-added');
    } catch (e) { findings.push('SCRIPT C18: the CRM supplier add did not take by clicks (' + String(e.message).split('\n')[0].slice(0, 100) + '); the api fallback makes the supplier'); await snap('c18-add-failed'); await page.keyboard.press('Escape').catch(() => {}); }
    await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }); await menu('payables', 'Payables');
    await page.getByTestId('en-door-supplier_bill').click(); await page.waitForSelector('[data-testid=doc-amount]', { timeout: 15000 });
    const party = page.locator('#bd_party'); const tag = await party.evaluate((e) => e.tagName).catch(() => '');
    if (tag === 'SELECT') await party.selectOption({ index: 1 }).catch(() => {}); else { await party.click().catch(() => {}); await page.locator('[role=option]:visible').filter({ hasText: /Example Supplies/ }).first().click().catch(() => {}); }
    await pickDocTax('C18'); await snap('c18-bill-form'); await page.getByTestId('doc-amount').fill(m2(T.bill)); await page.waitForTimeout(400);
    await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await page.waitForTimeout(4000);
    let said = await txt('[data-testid=doc-said]'); let b = await body();
    const IDRE = new RegExp(T.idWord + '|tax number|supplier number', 'i'); /* 17 Dec: NZ now says "The supplier's tax number is needed to claim GST" (no IRD word) */
    if (IDRE.test(said || '')) {
      findings.push('APP (supplier ABN): the bill says "' + String(said).slice(0, 110) + '" although the supplier was just made in CRM; leaders ask it once on the supplier');
      const inputs = await page.evaluate(() => [...document.querySelectorAll('input:not([type=hidden]),textarea')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || '') + '|' + e.id + '|' + (e.getAttribute('placeholder') || '') + '|' + (e.getAttribute('aria-label') || '')).slice(0, 14));
      findings.push('BILL FORM inputs (testid|id|placeholder|aria): ' + inputs.join(' ; '));
      const abn = page.locator('input[data-testid*="abn" i], input[id*="abn" i], input[data-testid*="tax" i], input[id*="tax" i], input[data-testid*="number" i], input[id*="number" i], input[placeholder*="ABN" i], input[aria-label*="number" i], input[aria-label*="ABN" i]').first();
      { const more = page.locator('summary:visible, button:visible').filter({ hasText: /^\s*More\b/ }).first(); const boxOpen = await abn.isVisible().catch(() => false); findings.push('C18: after the refusal the supplier number box is ' + (boxOpen ? 'ALREADY VISIBLE (More opened by the page, web #1126); not pressing More again' : 'hidden; pressing More')); if (!boxOpen && await more.count()) { await more.click().catch(() => {}); await page.waitForTimeout(800); findings.push('NOTE (APP clarity): the bill form refuses with "Type it in the supplier number box above" but that box is folded behind "More" (one extra click, not named in the message)'); } }
      for (const num of T.supNums) {
        if (!(await abn.count())) { findings.push('SCRIPT C18: no ABN box found'); break; }
        let fillErr = ''; await abn.fill(num, { timeout: 8000 }).catch((e) => { fillErr = String(e.message).split('\n')[0].slice(0, 120); }); await page.keyboard.press('Tab').catch(() => {}); await page.waitForTimeout(500); { const val = await abn.inputValue().catch(() => 'n/a'); findings.push('C18 box (id ' + (await abn.getAttribute('id').catch(() => '?')) + ') value right before Save bill: "' + val + '"' + (fillErr ? ' · FILL FAILED (SCRIPT): ' + fillErr : '')); await snap('c18-abn-box-before-save'); }
        await page.locator('button:visible').filter({ hasText: /^Save bill/ }).first().click(); await page.waitForTimeout(4000); said = await txt('[data-testid=doc-said]'); b = await body();
        findings.push('C18 ABN ' + num + ' typed in the supplier number box; the form then says: ' + (said || 'nothing (saved)')); await snap('c18-abn-' + num.replace(/\s/g, ''));
        if (!IDRE.test(said || '')) break;
      }
    }
    if (!said) { W_.bad = W_.bad.filter((x) => !(x.includes('400 POST') && x.includes('books/events'))); W_.cons = W_.cons.filter((c) => !/status of 400/.test(c)); }
    made.bill = !said;
    return { ok: !said, saw: (said ? 'form said: ' + said : 'saved') + ' · ' + b.slice(0, 160) };
  });
  const apiMake = async (kind) => {
    await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 25000 }).catch(() => {}); await settle();
    let classes = [];
    if (kind === 'supplier_bill') { try { await menu('payables', 'Payables'); await page.getByTestId('en-door-supplier_bill').click({ timeout: 8000 }); await page.waitForSelector('#bd_account', { timeout: 10000 }); classes = await page.evaluate(() => Array.from(document.querySelectorAll('#bd_account option')).map((o) => o.value).filter(Boolean)); await page.keyboard.press('Escape').catch(() => {}); } catch (e) { findings.push('SCRIPT: could not read the bill form account options: ' + String(e.message).split('\n')[0].slice(0, 80)); } }
    return page.evaluate(async ({ kind, classes, T }) => {
      const sale = kind === 'sale_invoice', name = sale ? T.cust : T.sup, out = {};
      try {
        let id = ''; out.identity = ''; out.partyId = ''; out.entity = '';
        try { const added = await api(sale ? 'custAdd' : 'supAdd', { body: { name } }); const m = (added && (added.customer || added.supplier)) || added || {}; id = m.customer_list_id || m.supplier_list_id || m.id || m.party_id || ''; out.identity = m.customer_identity_id || ''; out.partyId = m.party_id || ''; out.entity = m.supplier_entity_id || ''; out.added = JSON.stringify(m).slice(0, 140); } catch (e) { out.addErr = String(e && e.message || e).slice(0, 120); }
        if (!id) { const found = await api('crmParties', { query: { q: name, limit: 4 } }); const rows = (found && (found.parties || found.items || found.rows)) || []; const p = rows[0] || {}; id = p.customer_list_id || p.supplier_list_id || p.id || p.party_id || ''; out.partyId = p.party_id || out.partyId; out.identity = p.customer_identity_id || out.identity; out.found = JSON.stringify(p).slice(0, 140); }
        const body = { event: kind, client_ref: 'cwapi-' + kind + '-' + Date.now(), date: new Date().toISOString().slice(0, 10), price_includes_tax: 'true', lines: [{ name: sale ? 'Services' : 'Supplies', qty: 1, unit_price: sale ? T.inv : T.bill, gst_rate: T.rate }] };
        const ids = [...new Set([id, out.identity, out.partyId, out.entity].filter(Boolean))]; out.tried = [];
        for (const pid of ids) for (const cls of (sale ? [''] : classes.length ? classes.slice(0, 8) : [''])) {
          const b = JSON.parse(JSON.stringify(body)); b.client_ref = body.client_ref + '-' + out.tried.length; b[sale ? 'customer' : 'supplier'] = pid; if (!sale) { b.supplier_gstin = T.supGstin; if (cls) b.class = cls; }
          try { const r = await api('booksEventPost', { body: b }); out.ok = true; out.reply = JSON.stringify(r).slice(0, 160); out.used = String(pid).slice(0, 8) + '/' + (cls || '-'); return out; }
          catch (e) { out.tried.push(String(pid).slice(0, 8) + '/' + (cls || '-') + ': ' + String((e && (e.detail || e.message || e.code)) || JSON.stringify(e)).slice(0, 110)); }
        }
        out.err = 'every try refused';
      } catch (e) { out.err = String((e && (e.message || e.detail)) || e).slice(0, 220); }
      return out;
    }, { kind, classes, T });
  };
  await screen('C16b', 'Invoice ' + m2(T.inv) + ' made via api (script) because C16 could not be driven by clicks', async () => {
    if (made.invoice) { await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); return { ok: true, saw: 'not needed: C16 saved it by clicks' }; }
    const r = await apiMake('sale_invoice'); made.invoice = !!r.ok; findings.push('SCRIPT: invoice made via api (script): ' + JSON.stringify(r));
    return { ok: !!r.ok, saw: 'made via api (script) ' + JSON.stringify(r).slice(0, 220) };
  });
  await screen('C18b', 'Bill ' + m2(T.bill) + ' made via api (script) because C18 could not be driven by clicks', async () => {
    if (made.bill) { await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); return { ok: true, saw: 'not needed: C18 saved it by clicks' }; }
    const r = await apiMake('supplier_bill'); made.bill = !!r.ok; findings.push('SCRIPT: bill made via api (script): ' + JSON.stringify(r));
    return { ok: !!r.ok, saw: 'made via api (script) ' + JSON.stringify(r).slice(0, 220) };
  });
  await screen('C19', 'CRM customer page (' + T.cust + ')', async () => {
    await openApp('crm.html', /CRM|Customers|Parties/i); await page.waitForSelector('[data-testid=crm-add]', { timeout: 25000 });
    await page.getByText(/Example Customer/).first().waitFor({ timeout: 20000 }).catch(() => {});
    const row = page.locator('a:visible, [data-testid^=crm-row]:visible, tr:visible, li:visible').filter({ hasText: /Example Customer/ }).first();
    if (await row.count()) await row.click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(2500); await settle(); await snap('c19-customer'); const b = await body();
    return { ok: /Example Customer/.test(b) && b.length > 40, saw: b.slice(0, 200) };
  });
  await screen('C20', 'Finance: cash and dues', async () => {
    /* PROBE: is there ANY route a user can click to reach finance.html? every place is listed; a hit is an element whose link or words say Finance */
    const hit = (rows) => rows.filter((r) => /finance\.html/.test(r.h) || /^\s*(Finance|Cash and dues|Collections)\b/i.test(r.t));
    const routes = [];
    await page.goto(BASE + '/'); await page.waitForTimeout(2500); await settle(); await snap('c20-home');
    routes.push(['Home page', hit(await reachDump('home'))]);
    for (const g of ['Money', 'Customers', 'Sell']) { const hd = page.locator('[data-testid=ix2-row-' + ({ Money: 'money', Customers: 'customers', Sell: 'sell' })[g] + ']').first(); if (await hd.count()) { await hd.click().catch(() => {}); await page.waitForTimeout(1500); await snap('c20-row-' + g); routes.push(['Home row ' + g, hit(await reachDump('home-row-' + g))]); const all = page.getByText(new RegExp('^\\s*All of ' + g)).first(); if (await all.count() && await all.isVisible().catch(() => false)) { await all.click().catch(() => {}); await page.waitForTimeout(1500); await snap('c20-sheet-' + g); routes.push(['Home sheet All of ' + g, hit(await reachDump('home-sheet-' + g))]); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(500); } } }
    const sw = page.locator('header button:visible, [class*=top] button:visible, [class*=bar] button:visible').first();
    for (const tid of ['shell-menu', 'shell-apps', 'cb-main-menu', 'shell-switcher']) { const b = page.locator('[data-testid=' + tid + ']').first(); if (await b.count()) { await b.click().catch(() => {}); await page.waitForTimeout(1000); await snap('c20-' + tid); routes.push(['Top bar ' + tid, hit(await reachDump('topbar-' + tid))]); await page.keyboard.press('Escape').catch(() => {}); } }
    if (await sw.count()) { await sw.click().catch(() => {}); await page.waitForTimeout(1000); await snap('c20-topbar-first'); routes.push(['Top bar first button', hit(await reachDump('topbar-first'))]); await page.keyboard.press('Escape').catch(() => {}); }
    await page.goto(BASE + '/accounts.html'); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); await settle(); await snap('c20-accounts'); routes.push(['Accounts screen', hit(await reachDump('accounts'))]);
    await page.goto(BASE + '/crm.html'); await page.waitForTimeout(2500); await settle(); await snap('c20-crm'); routes.push(['CRM screen', hit(await reachDump('crm'))]);
    const found = routes.filter(([, h]) => h.length);
    findings.push(found.length ? 'FINANCE REACH: yes by clicking, via ' + found.map(([n, h]) => n + ' -> ' + h.map((r) => r.t + (r.h ? ' [' + r.h + ']' : '')).join(', ')).join(' | ') : 'APP P1 FINANCE NOT REACHABLE BY CLICKING: none of [' + routes.map(([n]) => n).join(', ') + '] holds a Finance link or word (finance.html); see the REACH lines and shots walk-circle-fresh-diag-*-c20-*.png');
    await page.goto(BASE + '/'); await page.waitForTimeout(2000); await settle();
    await openApp('finance.html', /Finance|Cash/i); await page.waitForTimeout(1500);
    const c = page.locator('a:visible, button:visible, [role=tab]:visible').filter({ hasText: /^\s*Cash/i }).first(); if (await c.count()) { await c.click(); await page.waitForTimeout(1500); }
    await settle(); const b = await body();
    return { ok: b.length > 40 && /cash|due|owed|collect/i.test(b), saw: b.slice(0, 200) };
  });


  /* ══ VALUES PASS (Athi 10 Dec: "check all the values across all the system"): the figures are computed by hand from this walk's own inputs BEFORE any screen is read;
     each screen that must show a figure is then read and the cell says ✓ (the hand figure is on the screen) or ✗ (it is not). The compare helper's money reader (toolset/pathcheck/compare.cjs norm) is reused;
     a screen that does not have to show a figure is "·" (never a mismatch). A cell the walk could not reach says "n/r" (SCRIPT), never ✗. ══ */
  const CM = (() => { try { return require('C:/dev/toolset/pathcheck/compare.cjs'); } catch (_) { return null; } })();
  const moneyOf = (t) => [...new Set((String(t).match(/-?\(?\s?(?:A?\$)?\s?\d[\d,]*\.\d\d\)?/g) || []).map((m) => (CM ? CM.norm(m.replace(/[()\-]/g, ''), true) : m.replace(/[^\d.]/g, ''))))];
  const FEE_TAX_BOOKED = FEE_NORATE ? 0 : taxOf(T.fee), FEE_TAX = taxOf(T.fee), INV_TAX = taxOf(T.inv), BILL_TAX = taxOf(T.bill), IN_TAX = FEE_TAX + BILL_TAX;
  const HAND = [   /* id, what, hand value, computed here from the table (the statement lines are in statementFile(); the invoice and the bill are typed in C16 / C18); the same figures are written in the walk doc BEFORE the run */
    { id: 'F1', what: 'statement closing balance', v: (5000 + 1100 - 1650 - T.fee + 12.5 + T.inv).toFixed(2), on: made.statement ? ['Bank'] : [] },
    { id: 'F2', what: 'statement opening balance', v: (5000).toFixed(2), on: made.statement ? ['Bank'] : [] },
    { id: 'F3', what: 'bank fee entry total (Dr fees ' + m2(T.fee - FEE_TAX) + ' + Dr ' + T.taxWord + ' paid ' + m2(FEE_TAX) + ' = Cr bank ' + m2(T.fee) + ')', v: m2(T.fee), on: made.fee ? ['Day book'] : [] },
    { id: 'F3b', what: T.taxAccWord + ' at the end: fee ' + m2(T.fee) + ' x ' + T.rate + '/' + (100 + T.rate) + ' = ' + m2(FEE_TAX) + ' plus the bill ' + m2(T.bill) + ' x ' + T.rate + '/' + (100 + T.rate) + ' = ' + m2(BILL_TAX) + (T.halves ? ', in two equal halves (CGST = SGST)' : ''), v: m2(T.halves ? (FEE_TAX_BOOKED + BILL_TAX) / 2 : FEE_TAX_BOOKED + BILL_TAX), on: made.fee && made.bill ? ['Trial balance'] : [] },
    { id: 'F9', what: 'bank account 1500 after the fee (5,000.00 - ' + m2(T.fee) + ')', v: (5000 - T.fee).toFixed(2), on: made.fee && made.opening ? ['Trial balance'] : [] },
    { id: 'F4', what: 'invoice to Example Customer (tax incl.)', v: m2(T.inv), on: made.invoice ? ['Receivables', 'Day book', 'Ledger 1300', 'Trial balance', 'Balance sheet', 'How we are doing', 'CRM customer', 'Finance cash'] : [] },
    { id: 'F5', what: 'bill from Example Supplies (tax incl.)', v: m2(T.bill), on: made.bill ? ['Payables', 'Day book', 'Ledger 2100', 'Trial balance', 'Balance sheet', 'How we are doing', 'CRM supplier'] : [] },
    { id: 'F8', what: 'cash position after the invoice and the bill (' + m2(T.inv) + ' - ' + m2(T.bill) + ')', v: (T.inv - T.bill + (made.opening ? 5000 : 0) - (made.fee ? T.fee : 0)).toFixed(2), on: made.invoice && made.bill ? ['Finance cash'] : [] },
    { id: 'F6', what: T.taxWord + ' in the invoice (' + m2(T.inv) + ' x ' + T.rate + '/' + (100 + T.rate) + ')', v: m2(INV_TAX), on: [] },
    { id: 'F7', what: T.taxWord + ' in the bill (' + m2(T.bill) + ' x ' + T.rate + '/' + (100 + T.rate) + ')', v: m2(BILL_TAX), on: [] }
  ];
  if (T.halves) HAND.push({ id: 'F6h', what: 'IN equal-halves rule (ATHI-DECISIONS 2 Oct): invoice ' + T.taxWord + ' ' + m2(INV_TAX) + ' = Output CGST 2200 ' + m2(INV_TAX / 2) + ' + Output SGST 2201 ' + m2(INV_TAX / 2), v: m2(INV_TAX / 2), on: made.invoice ? ['Trial balance'] : [] });
  const SCREENS = ['Bank', 'Day book', 'Ledger 1300', 'Ledger 2100', 'Trial balance', 'Profit and loss', 'Balance sheet', T.retMenu, 'How we are doing', 'To do', 'Home', 'Receivables', 'Payables', 'CRM customer', 'CRM supplier', 'Finance cash'];
  const SEEN = {};   /* screen -> { amounts: [...], text } | { err } */
  const readHere = async () => { const t = await body(); return { amounts: moneyOf(t), text: t.slice(0, 200) }; };
  const toAcc = async () => { if (!/accounts\.html/.test(page.url())) await openApp('accounts.html', /Accounts|Books|Ledger/i); await page.waitForSelector('#content', { timeout: 25000 }).catch(() => {}); };
  const viaMenu = async (name, id, label) => { try { await toAcc(); await menu(id, label); if (id === 'daybook') await pickDaybookView(); if (name === 'Bank') { await page.waitForTimeout(1500); const home = await readHere(); const st = page.locator('button:visible, a:visible, [role=button]:visible, div:visible').filter({ hasText: /Business bank account|December 2026|Dec 2026/ }).first(); if (await st.count()) { await st.click({ timeout: 5000 }).catch(() => {}); await page.waitForSelector('[data-testid=bank-list],[data-testid=bank-res]', { timeout: 15000 }).catch(() => {}); await settle(); } const sheet = await readHere(); SEEN[name] = { amounts: [...new Set(home.amounts.concat(sheet.amounts).concat(PRE.bankText ? moneyOf(PRE.bankText) : []))], text: sheet.text }; } else SEEN[name] = await readHere(); } catch (e) { SEEN[name] = { err: String(e.message).split('\n')[0].slice(0, 90) }; } };
  await screen('C21', 'VALUES: hand figures first, then every screen that shows them is read and compared', async () => {
    await viaMenu('Bank', 'bank', 'Bank'); await viaMenu('Day book', 'daybook', 'Day book');
    for (const [nm, code] of [['Ledger 1300', '1300'], ['Ledger 2100', '2100']]) { try { await toAcc(); await menu('ledgers', 'Ledgers'); const row = page.getByText(new RegExp('^\\s*' + code + '\\b')).first(); await row.click({ timeout: 8000 }); await page.waitForTimeout(1800); await settle(); SEEN[nm] = await readHere(); } catch (e) { SEEN[nm] = { err: String(e.message).split('\n')[0].slice(0, 90) }; } }
    await viaMenu('Trial balance', 'tb', 'Trial balance'); await snap('values-trial-balance'); await viaMenu('Profit and loss', 'pl', 'Profit and loss'); await viaMenu('Balance sheet', 'bs', 'Balance sheet');
    await viaMenu(T.retMenu, 'gstclose', 'Tax close & pay'); await snap('values-return'); findings.push('RETURN screen text (' + T.retWord + '): ' + ((SEEN[T.retMenu] && SEEN[T.retMenu].text) || '').slice(0, 200)); await viaMenu('How we are doing', 'overview', 'How we are doing'); await viaMenu('To do', 'todo', 'To do');
    await viaMenu('Receivables', 'receivables', 'Receivables'); await viaMenu('Payables', 'payables', 'Payables');
    try { const home = page.locator('button:visible, a:visible').filter({ hasText: /^\s*⌂?\s*Home\s*$/ }).first(); await home.click({ timeout: 8000 }); await page.waitForTimeout(2200); await settle(); SEEN.Home = await readHere(); } catch (e) { SEEN.Home = { err: String(e.message).split('\n')[0].slice(0, 90) }; }
    for (const [nm, who] of [['CRM customer', 'Example Customer'], ['CRM supplier', 'Example Supplies']]) { try { await page.goto(BASE + '/crm.html'); await page.waitForSelector('[data-testid=crm-add]', { timeout: 20000 }); const row = page.locator('a:visible, [data-testid^=crm-row]:visible, tr:visible, li:visible').filter({ hasText: who }).first(); await row.click({ timeout: 8000 }); await page.waitForTimeout(2500); await settle(); SEEN[nm] = await readHere(); await snap('values-' + nm.replace(/s+/g, '-')); } catch (e) { SEEN[nm] = { err: String(e.message).split('\n')[0].slice(0, 90) }; } }
    try { await openApp('finance.html', /Finance|Cash/i); const c = page.locator('a:visible, button:visible, [role=tab]:visible').filter({ hasText: /^\s*Cash/i }).first(); if (await c.count()) { await c.click(); await page.waitForTimeout(1800); } await settle(); await page.waitForFunction(() => /\d[\d,]*\.\d\d/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {}); await snap('finance-cash'); { const t = await page.evaluate(() => document.body.innerText.replace(/[ 	]+/g, ' ').trim()).catch(() => ''); SEEN['Finance cash'] = { amounts: moneyOf(t), text: t.slice(0, 200) }; } } catch (e) { SEEN['Finance cash'] = { err: String(e.message).split('\n')[0].slice(0, 90) }; }
    let cells = 0, bad = 0, nr = 0; const lines = [];
    for (const sc of SCREENS) if (!SEEN[sc] || SEEN[sc].err) findings.push('VALUES screen not read: ' + sc + ' · ' + ((SEEN[sc] && SEEN[sc].err) || 'never visited'));
    const NEEDS = { F1: 'statement', F2: 'statement', F3: 'fee', F3b: 'fee', F9: 'fee', F4: 'invoice', F5: 'bill', F6: 'invoice', F7: 'bill', F8: 'bill' }, STEP = { statement: 'C06 (statement read)', fee: 'C07 (fee line)', invoice: 'C16 (invoice)', bill: 'C18 (bill)' };
    for (const h of HAND) if (NEEDS[h.id] && !made[NEEDS[h.id]]) { nr++; findings.push('VALUES ' + h.id + ' (' + h.what + ' = ' + h.v + ') not reached (script): ' + STEP[NEEDS[h.id]] + ' did not run or did not finish in this run'); }
    const cell = (h, sc) => { const r = SEEN[sc]; if (!h.on.includes(sc)) return { t: (r && r.amounts && r.amounts.includes(h.v)) ? h.v + ' (shown, not required)' : '·', k: '' }; cells++; if (!r || r.err) { nr++; return { t: 'n/r: ' + ((r && r.err) || 'not read'), k: 'nr' }; } if (r.amounts.includes(h.v)) return { t: h.v + ' ✓', k: 'ok' }; bad++; return { t: 'not shown ✗ (screen has ' + r.amounts.slice(0, 4).join(', ') + ')', k: 'bad' }; };
    const grid = HAND.map((h) => ({ h, row: SCREENS.map((sc) => cell(h, sc)) }));
    for (const g of grid) for (let i = 0; i < SCREENS.length; i++) if (g.row[i].k === 'bad') findings.push('VALUES ' + g.h.id + ' (' + g.h.what + ' = ' + g.h.v + ') not on ' + SCREENS[i] + ' — APP unless the screenshot shows the screen was not the one named (then SCRIPT); screen amounts: ' + (SEEN[SCREENS[i]].amounts || []).slice(0, 6).join(', '));
    matrixHTML = '<h2 style="padding:8px 24px;margin:0">Values: hand figures x screens (✓ equal · ✗ not shown · n/r not reached by the script · · not required)</h2><div style="overflow:auto;padding:0 24px 24px"><table style="font-size:13px"><tr><td></td>' + SCREENS.map((x) => '<td><b>' + x + '</b></td>').join('') + '</tr>' + grid.map((g) => '<tr><td><b>' + g.h.id + '</b> ' + g.h.what + ' = ' + g.h.v + '</td>' + g.row.map((c) => '<td style="color:' + (c.k === 'ok' ? '#157347' : c.k === 'bad' ? '#b02a37' : c.k === 'nr' ? '#7a6a00' : '#888') + '">' + String(c.t).replace(/</g, '&lt;') + '</td>').join('') + '</tr>').join('') + '</table></div>';
    for (const g of grid) lines.push(g.h.id + ' ' + g.h.v + ': ' + SCREENS.map((sc, i) => sc + '=' + (g.row[i].k === 'ok' ? 'ok' : g.row[i].k === 'bad' ? 'BAD' : g.row[i].k === 'nr' ? 'n/r' : '·')).join(' '));
    fs.writeFileSync(path.join(SHOTS, 'walk-circle-fresh-values.txt'), lines.join('\n') + '\nfigures ' + HAND.length + ' · cells required ' + cells + ' · mismatches ' + bad + ' · not reached ' + nr + '\n');
    console.log('VALUES figures ' + HAND.length + ' · cells ' + cells + ' · mismatches ' + bad + ' · not reached ' + nr + '\n' + lines.join('\n'));
    return { ok: bad === 0 && nr === 0, saw: 'figures ' + HAND.length + ' · cells checked ' + cells + ' · mismatches ' + bad + ' · not reached (script) ' + nr + ' · matrix on the results page, rows in e2e/shots/walk-circle-fresh-values.txt' };
  });
  await screen('C22', 'Settings › Your identity: the copy icon sits on the value row (web #1124), no separate Copy row; shots at 1366 and 390', async () => {
    const out = [];
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3000);
    let how = 'Home > Setup';
    const setup = page.locator('[data-testid=ix2-foot-setup]').first();
    if (await setup.count()) { await setup.click().catch(() => {}); await page.waitForTimeout(2500); } else how = 'no Setup link on Home';
    let idLink = page.getByText(/^\s*Your identity\s*$/).first();
    if (!(await idLink.count())) { findings.push('NAV: Your identity not on Home › Setup; looking in the Settings menu (web #1129, SET-96)'); await page.goto(BASE + '/settings.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500); idLink = page.locator('a:visible, button:visible, [role=link]:visible, [role=menuitem]:visible').filter({ hasText: /^\s*Your identity\s*$/ }).first(); if (await idLink.count()) how = 'Settings menu'; }
    if (await idLink.count()) { await idLink.click().catch(() => {}); await page.waitForTimeout(2500); how += ' > Your identity'; }
    else if (await page.locator('a:visible, button:visible, [role=link]:visible').filter({ hasText: /^\s*Your business\s*$/ }).first().count()) { await page.locator('a:visible, button:visible, [role=link]:visible').filter({ hasText: /^\s*Your business\s*$/ }).first().click().catch(() => {}); await page.waitForTimeout(2500); how += ' > Your business (no menu entry named Your identity: SET-96)'; findings.push('NAV (SET-96): no "Your identity" entry in the Settings menu; reached through Your business'); const hv = await page.evaluate(() => { const h = Array.from(document.querySelectorAll('h1,h2,h3')).find((e) => /Your identity/.test(e.innerText || '')); if (!h) return 'heading not found'; const r = h.getBoundingClientRect(); return 'heading at y=' + Math.round(r.y) + ' of ' + innerHeight + (r.y > innerHeight - 40 ? ' (below the fold)' : ' (visible)'); }); findings.push('NAV (SET-96): Your identity ' + hv); }
    else { how += ' (Your identity not found by clicking: opened /settings.html#/shop)'; findings.push('NAV: Settings › Your identity not found by clicking from Home › Setup'); await page.goto(BASE + '/settings.html#/shop'); await page.waitForTimeout(3000); const i2 = page.getByText(/Your identity/).first(); if (await i2.count()) await i2.click().catch(() => {}); await page.waitForTimeout(1500); }
    await settle();
    const check = async (w) => {
      await page.setViewportSize({ width: w, height: w === 390 ? 844 : 800 }); await page.waitForTimeout(1200);
      await page.evaluate(() => { const p = document.getElementById('walkpanel'); if (p) p.style.display = 'none'; document.documentElement.style.width = '100%'; }); await page.waitForTimeout(500);
      const shot = path.join(SHOTS, 'walk-circle-fresh-identity-' + w + '.png'); await page.screenshot({ path: shot });
      const r = await page.evaluate(() => {
        const vis = (e) => e.offsetParent !== null || e.getClientRects().length;
        const nodes = Array.from(document.querySelectorAll('button,[role=button],a,[data-copy],[data-testid*=copy i],[aria-label*=copy i],[title*=copy i]')).filter(vis);
        const copies = nodes.filter((e) => /copy/i.test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.getAttribute('data-testid') || '')));
        const info = copies.map((e) => { const row = e.closest('tr,li,.row,[class*=row],div') || e.parentElement; return { label: ((e.getAttribute('aria-label') || e.getAttribute('title') || e.innerText || '') + '').trim().slice(0, 20), textOnly: /^copy$/i.test((e.innerText || '').trim()), rowText: ((row && row.innerText) || '').replace(/\s+/g, ' ').trim().slice(0, 80), sameRowAsValue: !!(e.parentElement && e.parentElement.querySelector('input,textarea,select,output,[contenteditable]')) }; });
        return { n: copies.length, info };
      });
      const sep = r.info.filter((i) => i.textOnly && !i.sameRowAsValue);
      out.push(w + ': ' + r.n + ' copy control(s)' + (r.n ? ' · ' + r.info.map((i) => '[' + i.label + (i.textOnly ? ' TEXT' : ' icon') + ' on row "' + i.rowText + '"]').join(' ') : '') + (sep.length ? ' · SEPARATE Copy row(s): ' + sep.length : '') + ' · shot ' + shot);
      return r.n > 0 && sep.length === 0 && r.info.every((i) => i.sameRowAsValue);
    };
    const ok1 = await check(1366), ok2 = await check(390);
    await page.setViewportSize({ width: 1366, height: 800 }).catch(() => {}); await page.evaluate(() => { const p = document.getElementById('walkpanel'); if (p) p.style.display = ''; }).catch(() => {});
    findings.push('C22 identity: ' + out.join(' || '));
    return { ok: ok1 && ok2, saw: how + ' · ' + out.join(' || ') };
  });
  /* ══ CIRCLE PROVE ROWS (laneCircleProve1211, 11 Dec: six rows a PR claimed to fix; each is now a permanent row, a verdict line PROVEN / STILL BROKEN in the findings) ══ */
  const strip = () => page.evaluate(() => { for (const id of ['walkpanel', '__walkdock']) { const e = document.getElementById(id); if (e) e.remove(); } document.documentElement.style.width = '100%'; if (document.body) { document.body.style.width = ''; document.body.style.marginRight = ''; } }).catch(() => {});
  const undock = async (w, h) => { NODOCK = true; await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1000); await strip(); await page.waitForTimeout(600); };
  const redock = async () => { NODOCK = false; await page.setViewportSize({ width: 1340, height: 800 }).catch(() => {}); await dock(); };
  const goHome = async () => { await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 45000 }); await page.waitForTimeout(3500); if (NODOCK) await strip(); await settle(); };

  /* ACC-513: books on and the bank step done, the Home Start here card must tick every step (or go) from the same facts */
  await screen('C23', 'Home: the Start here card after books on + a bank statement (ACC-513)', async () => {
    await goHome(); await page.waitForTimeout(2500);
    const r = await page.evaluate(() => { const steps = [...document.querySelectorAll('[data-testid^="ix2-step-"]')].filter((e) => e.offsetParent); return { n: steps.length, undone: steps.filter((e) => !e.getAttribute('data-done')).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()), done: steps.filter((e) => e.getAttribute('data-done')).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()), next: ((document.querySelector('[data-testid=ix2-next]') || {}).innerText || '').trim(), card: ((document.querySelector('.df-t') || {}).parentElement || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 200) }; });
    await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc513-home.png') }).catch(() => {});
    const gone = r.n === 0, ok = gone || r.undone.length === 0;
    findings.push((ok ? 'PROVEN ' : 'STILL BROKEN ') + 'ACC-513: Home Start here card ' + (gone ? 'is gone (every step done)' : 'shows ' + r.n + ' step(s), done [' + r.done.join(' | ') + '], NOT done [' + r.undone.join(' | ') + '], next [' + r.next + ']') + ' · card text: ' + r.card);
    return { ok, saw: gone ? 'card gone' : 'done [' + r.done.join(' | ') + '] not done [' + r.undone.join(' | ') + '] next [' + r.next + ']' };
  });

  /* ACC-516: every open Home group card: its last link ("All of X") must sit inside the card and be the topmost thing at its centre; at 1366, 390 and the docked walk layout */
  const measureGroups = async (label) => {
    const heads = await page.locator('.ix-item:not([hidden]) .ix-row').count(), out = [];
    for (let i = 0; i < heads; i++) {
      const row = page.locator('.ix-item:not([hidden]) .ix-row').nth(i); const name = ((await row.innerText().catch(() => '')) + '').replace(/\s+/g, ' ').trim().slice(0, 24);
      await row.scrollIntoViewIfNeeded().catch(() => {}); await row.click().catch(() => {}); await page.waitForTimeout(1500); if (NODOCK) await strip();
      const m = await page.evaluate((idx) => {
        const item = document.querySelectorAll('.ix-item:not([hidden])')[idx], dlg = document.querySelector('dialog[open]'); let panel = (item && item.querySelector('.ix-panel:not([hidden])')) || dlg; if (!panel) return { none: true, why: 'no open panel or sheet for this row' };
        const all = [...panel.querySelectorAll('a,button,span,div')].filter((e) => /^\s*All of /.test((e.innerText || '').trim()) && e.getClientRects().length).sort((a, b) => (a.innerText || '').length - (b.innerText || '').length)[0];
        if (!all) return { panel: panel.getBoundingClientRect().height | 0, noAll: true, text: (panel.innerText || '').replace(/\s+/g, ' ').slice(0, 80) };
        all.scrollIntoView({ block: 'nearest' }); const r = all.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, top = document.elementFromPoint(cx, cy), clips = [];
        for (let p = all.parentElement; p && p !== document.documentElement; p = p.parentElement) { const cs = getComputedStyle(p), pr = p.getBoundingClientRect(); if ((cs.overflowY !== 'visible' || cs.overflowX !== 'visible') && (r.bottom > pr.bottom + 1 || r.top < pr.top - 1 || r.right > pr.right + 1 || p.scrollHeight > p.clientHeight + 1)) clips.push((p.className || p.tagName) + ' ov=' + cs.overflowY + ' box=' + Math.round(pr.top) + '-' + Math.round(pr.bottom) + ' scrollH=' + p.scrollHeight + ' clientH=' + p.clientHeight); }
        const pr = panel.getBoundingClientRect();
        return { text: (all.innerText || '').trim().slice(0, 30), link: Math.round(r.top) + '-' + Math.round(r.bottom), w: Math.round(r.width), panelBox: Math.round(pr.top) + '-' + Math.round(pr.bottom), vh: innerHeight, topmostIsLink: !!(top && (top === all || all.contains(top) || top.contains(all))), outsidePanel: r.bottom > pr.bottom + 1, clips };
      }, i);
      out.push({ name, m });
    }
    const bad = out.filter((o) => o.m && !o.m.none && !o.m.noAll && (o.m.outsidePanel || !o.m.topmostIsLink || (o.m.clips && o.m.clips.length)));
    findings.push('ACC-516 ' + label + ': ' + out.map((o) => o.name + ' -> ' + JSON.stringify(o.m)).join(' || '));
    return { out, bad };
  };
  await screen('C24', 'Home: the last link of each open group card is not clipped, at 1366, 390 and docked (ACC-516)', async () => {
    const res = [];
    await undock(1366, 800); await goHome(); res.push(['1366', await measureGroups('1366x800')]); await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc516-1366.png') }).catch(() => {});
    await undock(390, 844); await goHome(); res.push(['390', await measureGroups('390x844')]); await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc516-390.png') }).catch(() => {});
    await redock(); await goHome(); res.push(['docked', await measureGroups('docked 1340x800 (app 75%)')]); await page.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-acc516-docked.png') }).catch(() => {});
    const bad = res.filter(([, r]) => r.bad.length), ok = !bad.length && res.every(([, r]) => r.out.some((o) => o.m && o.m.text));
    findings.push((ok ? 'PROVEN ' : 'STILL BROKEN ') + 'ACC-516: ' + (bad.length ? 'clipped/covered "All of" link at ' + bad.map(([w, r]) => w + ' in ' + r.bad.map((o) => o.name).join(', ')).join('; ') : 'every open group shows its All-of link inside the card, topmost, at 1366, 390 and docked'));
    return { ok, saw: bad.length ? 'clipped at ' + bad.map(([w, r]) => w + ': ' + r.bad.map((o) => o.name + ' ' + JSON.stringify(o.m)).join('; ')).join(' | ') : 'no clipped All-of link at 1366 / 390 / docked' };
  });

  /* UX-251: the Day book search at 390 must not move the list. The search tool shows from 10 rows (books-grant-list.js SEARCH_FROM), so a fresh shop may have none: then the demo seat's seeded month is measured (read only) */
  await screen('C25', 'Day book at 390: opening the search does not move the list (UX-251)', async () => {
    const br = w.ctx.browser(); let how = 'this shop';
    const probe = async (pg, tag) => {
      await pg.goto(BASE + '/accounts.html', { waitUntil: 'domcontentloaded' }); await pg.waitForSelector('#content', { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(2500);
      const nav = pg.locator('[data-testid="acc-nav-daybook"]').first();
      if (!(await nav.isVisible().catch(() => false))) { const mb = pg.locator('button:visible').filter({ hasText: /^\s*(Menu|☰|≡)\s*$/ }).first(); if (await mb.count()) { await mb.click().catch(() => {}); await pg.waitForTimeout(800); } }
      if (!(await nav.isVisible().catch(() => false))) { for (const h of await pg.locator('button:visible, [role=button]:visible').filter({ hasText: /^\s*(BOOKS|OUTSTANDINGS|PERIOD END|SETUP)\s*$/i }).all()) { await h.click().catch(() => {}); await pg.waitForTimeout(400); if (await nav.isVisible().catch(() => false)) break; } }
      await nav.click({ timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(3000);
      const find = () => pg.evaluate(() => { const c = [...document.querySelectorAll('#content button, #content [role=button], #content [data-testid]')].filter((e) => e.offsetParent && (/search/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('data-testid') || '') + ' ' + (e.getAttribute('title') || '')) || /^\s*(🔍|⌕)\s*$/.test(e.innerText || ''))); return c.slice(0, 6).map((e) => ({ tag: e.tagName, tid: e.getAttribute('data-testid') || '', aria: e.getAttribute('aria-label') || '', cls: String(e.className || '').slice(0, 40) })); });
      const cands = await find(); findings.push('UX-251 ' + tag + ' search candidates: ' + JSON.stringify(cands));
      const first = () => pg.evaluate(() => { const rows = [...document.querySelectorAll('#content tbody tr, #content [role=row], #content .cbl-row, #content [data-testid*=row]')].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 10); return rows.length ? { top: Math.round(rows[0].getBoundingClientRect().top), n: rows.length, txt: (rows[0].innerText || '').replace(/\s+/g, ' ').slice(0, 40) } : null; });
      const before = await first(); await pg.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-ux251-' + tag + '-closed.png') }).catch(() => {});
      if (!cands.length) return { reach: false, before };
      const sel = cands[0].tid ? '[data-testid="' + cands[0].tid + '"]' : cands[0].aria ? '[aria-label="' + cands[0].aria + '"]' : '#content button';
      await pg.locator('#content ' + sel).first().click().catch(() => {}); await pg.waitForTimeout(1200);
      const after = await first(), inp = await pg.evaluate(() => { const i = [...document.querySelectorAll('#content input[type=search], #content input[type=text], #content input:not([type])')].find((e) => e.offsetParent); if (!i) return null; const cs = getComputedStyle(i), r = i.getBoundingClientRect(); return { bg: cs.backgroundColor, border: cs.border, radius: cs.borderRadius, h: Math.round(r.height), w: Math.round(r.width), ph: i.placeholder, focused: document.activeElement === i }; });
      await pg.screenshot({ path: path.join(SHOTS, 'walk-circle-fresh-ux251-' + tag + '-open.png') }).catch(() => {});
      return { reach: true, before, after, inp, jump: before && after ? after.top - before.top : null };
    };
    await undock(390, 844);
    let r = await probe(page, 'shop');
    if (!r.reach) {   /* too few rows here: the demo seat of the box (seeded month), signed in by the box's own tester code, in its own context at 390 */
      how = 'demo seat cbt-au-retail (this shop has ' + (r.before ? r.before.n : 0) + ' rows, search shows from 10)';
      try {
        const dev = 'cbprove-' + hhmm, post = async (p, b) => { const x = await fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': dev }, body: JSON.stringify(b) }); let j = {}; try { j = await x.json(); } catch (_) {} return j; };
        await post('/api/signin/ask', { email: 'cbt-au-retail@test.chitbridge', mode: 'login' }); const v = await post('/api/signin/verify', { email: 'cbt-au-retail@test.chitbridge', mode: 'login', otp: testerCode() });
        const sess = v.session || (v.token ? { token: v.token, role: v.role || 'entity', shop: 'open' } : null);
        if (!sess) throw new Error('demo seat sign-in gave no token');
        const c2 = await br.newContext({ viewport: { width: 390, height: 844 }, locale: T.loc, timezoneId: TZ }); await c2.addInitScript(([d, s2]) => { try { localStorage.setItem('cb_device_id', d); localStorage.setItem('cb_sess', JSON.stringify(s2)); } catch (_) {} }, [dev, sess]);
        const p2 = await c2.newPage(); r = await probe(p2, 'demo'); await c2.close();
      } catch (e) { how += ' · demo seat failed: ' + String(e.message).slice(0, 120); }
    }
    await redock();
    const jump = r.jump, ok = r.reach && jump !== null && Math.abs(jump) <= 1;
    findings.push((r.reach ? (ok ? 'PROVEN ' : 'STILL BROKEN ') : 'NOT REACHED ') + 'UX-251 (' + how + '): first entry top before ' + (r.before && r.before.top) + ' after opening search ' + (r.after && r.after.top) + ' (jump ' + jump + ' px) · open input ' + JSON.stringify(r.inp));
    return { ok, saw: how + ' · jump ' + jump + ' px · before ' + JSON.stringify(r.before) + ' after ' + JSON.stringify(r.after) + ' · input ' + JSON.stringify(r.inp) };
  });

  if (menuByScript.length) findings.push('APP (ACC-511): menu items covered by the ledger tree, pressed through the page onclick: ' + menuByScript.join(' '));
  { const sc0 = page.setContent.bind(page); page.setContent = (html, o) => sc0(String(html).replace('</table>', () => '</table>' + matrixHTML), o); }
  const secs = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(path.join(SHOTS, 'walk-circle-fresh-findings.txt'), 'seat ' + EMAIL + ' · ' + secs + ' s\n' + findings.join('\n') + '\n');
  console.log('total ' + secs + ' s · findings ' + findings.length + (findings.length ? '\n' + findings.join('\n') : ''));
}, { opts: { base: BASE, locale: T.loc, timezoneId: TZ, viewport: { width: 1340, height: 800 } } }));
