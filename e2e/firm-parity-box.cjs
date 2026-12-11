/* firm-parity-box.cjs — the firm's view of a client's books against the owner's own screens, tab by tab (coordinator 10 Dec night).
 * One shop (OWNER_HANDLE, default harbour-plumbing-au), one firm (FIRM_HANDLE, default bayside-books-au, a live grant on that shop). The owner opens each Accounts tab; the firm opens
 * the SAME shop through network.html?open=<entity> ("Open books") and opens the same tabs; every money figure on a tab must be equal. Two viewports: 1366 and 390.
 * Output: shots in SHOTS (parity-<viewport>-<who>-<tab>.png), one findings file (firm-parity-findings.txt) with a line per cell: tab, owner figures, firm figures, only-owner, only-firm, shot names.
 * Runs on the SIT box in the playwright container (BOX_RUN env TC = the tester code; never printed). Read only: nothing is written to either shop. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('@playwright/test');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '').slice(7) || process.env.BASE || 'https://34-100-222-202.sslip.io';
const OWNER = process.env.OWNER_HANDLE || 'harbour-plumbing-au', FIRM = process.env.FIRM_HANDLE || 'coastal-advisers-au';
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const DEV = 'parity-' + '0123456789abcdef0123456789abcdef';
const TABS = [['Bank', 'bank', 'Bank'], ['Day book', 'daybook', 'Day book'], ['Ledgers', 'ledgers', null], ['Trial balance', 'tb', 'Trial balance'], ['Profit and loss', 'pl', 'Profit and loss'], ['Balance sheet', 'bs', 'Balance sheet'], ['How we are doing', 'overview', null], ['Receivables', 'receivables', 'Who owes whom'], ['Payables', 'payables', 'Who owes whom'], ['BAS', 'gstclose', 'BAS']];
const ymd = (off) => { const d = new Date(Date.now() + off * 864e5 + 5.5 * 36e5); return d.toISOString().slice(2, 10).replace(/-/g, ''); };
async function call(m, p, t, b) { const r = await fetch(BASE + p, { method: m, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEV }, t ? { authorization: 'Bearer ' + t } : {}), body: b ? JSON.stringify(b) : undefined }); const x = await r.text(); let j; try { j = JSON.parse(x); } catch (_) { j = x; } return { status: r.status, body: j }; }
async function login(h) {
  const email = h + '@test.chitbridge'; await call('POST', '/api/signin/ask', null, { mode: 'login', email, device_id: DEV });
  for (const off of [0, -1]) { const otp = (process.env.TC || '').replace('{yymmdd}', ymd(off)).replace('{yyyymmdd}', '20' + ymd(off)); const v = await call('POST', '/api/signin/verify', null, { mode: 'login', otp, email, device_id: DEV }); if (v.body && v.body.token) return v.body.token; }
  throw new Error('sign-in refused for ' + h);
}
const money = (t) => [...new Set((String(t).match(/-?\(?\s?(?:A?\$)?\s?\d[\d,]*\.\d\d\)?/g) || []).map((m) => m.replace(/[()\s$A\-]/g, '').replace(/,/g, '')))].sort();
const out = [];
const say = (l) => { out.push(l); console.log(l); };
async function seeded(browser, token, name, vp) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s.sess)); localStorage.setItem('cb_device_id', s.dev); } } catch (_) {} }, { sess: { token, role: 'entity', name, entity: name }, dev: DEV });
  const page = await ctx.newPage(); page.__bad = [];
  page.on('response', (r) => { if (r.status() >= 400) page.__bad.push(r.status() + ' ' + r.url().replace(BASE, '').slice(0, 80)); });
  return { ctx, page };
}
async function readTab(page, label, id, who, w, firmLabel) {
  if (who === 'owner') await page.evaluate((i) => { const b = document.querySelector('[data-testid="acc-nav-' + i + '"]'); if (b) b.click(); }, id).catch(() => {});
  else {
    if (!firmLabel) return { text: '', figs: [], shot: 'none', none: true, period: '' };
    const chip = page.locator('button:visible').filter({ hasText: new RegExp('^\\s*' + firmLabel + '\\s*$') }).first();
    if (await chip.count()) await chip.click().catch(() => {}); else return { text: '', figs: [], shot: 'none', none: true, period: '', missing: firmLabel };
  }
  await page.waitForTimeout(3500);
  await page.waitForFunction(() => !/^\s*(Skip to content\s*)?Loading/i.test((document.getElementById('content') || document.body).innerText), null, { timeout: 15000 }).catch(() => {});
  const text = await page.evaluate(() => (document.getElementById('content') || document.body).innerText.replace(/[ \t]+/g, ' ').trim()).catch(() => '');
  const shot = 'parity-' + w + '-' + who + '-' + id + '.png'; await page.screenshot({ path: path.join(SHOTS, shot) }).catch(() => {});
  const period = await page.evaluate(() => Array.from(document.querySelectorAll('select')).filter((e) => e.offsetParent).map((e) => e.options[e.selectedIndex] && e.options[e.selectedIndex].text).filter(Boolean).join(' | ')).catch(() => '');
  return { text, figs: money(text), shot, period };
}

/* DUP AUDIT 11 Dec (findings 1, 2): two named cells beside the figure sets. Day book AMOUNT per entry: the owner's total cell (db-total-<entry>) against the firm row that carries the same entry number
 * (the firm Amount must be the api's total_minor, not its debit lines). Months PROFIT per month: the owner's lock-table cell (td.lk-sales) against the firm's Months row; a month with no profit is a dash on both. */
const moneyOf = (t) => (String(t).match(/-?\d[\d,]*\.\d\d/g) || []).map((m) => m.replace(/,/g, ''));
async function ownerCells(page, id) {
  await page.evaluate((i) => { const b = document.querySelector('[data-testid="acc-nav-' + i + '"]'); if (b) b.click(); }, id).catch(() => {});
  await page.waitForTimeout(3500);
  if (id === 'daybook') return page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^="db-debit-"], [data-testid^="db-total-"]')).map((e) => [e.getAttribute('data-testid').replace(/^db-(debit|credit|total)-/, ''), e.innerText.trim()]));
  return page.evaluate(() => Array.from(document.querySelectorAll('tr[data-testid^="lk-row-"]')).map((r) => [r.innerText.split('\n')[0].trim(), (r.querySelector('td.lk-sales') || {}).innerText || '']));
}
const OWNER_TAB = { daybook: 'daybook', periods: 'lock' };
async function firmRows(page, report, w) {
  if (await page.evaluate((i) => !!document.querySelector('[data-testid="acc-nav-' + i + '"]'), OWNER_TAB[report]).catch(() => false)) { /* 1366: the firm works in the owner's own Accounts screens (acting): the same cells, read the same way */
    const cells = await ownerCells(page, OWNER_TAB[report]);
    await page.screenshot({ path: path.join(SHOTS, 'parity-' + w + '-firm-cell-' + report + '.png') }).catch(() => {});
    return cells.map(([key, text]) => key + ' ' + text);
  }
  const chip = page.locator('[data-testid="bv-tab-' + report + '"]:visible').first(); /* 1366: a button per read; 390: one select (bv-tab-select) */
  if (await chip.count()) await chip.click().catch(() => {});
  else { const pick = page.locator('select:visible[data-testid="bv-tab-select"], [data-testid="bv-tab-select"]:visible select').first(); if (await pick.count()) await pick.selectOption(report).catch(() => {}); }
  await page.waitForTimeout(3500);
  await page.screenshot({ path: path.join(SHOTS, 'parity-' + w + '-firm-cell-' + report + '.png') }).catch(() => {}); /* the shot of the firm side of each named cell */
  return page.evaluate(() => Array.from(document.querySelectorAll('tr, [role="row"], li, .bv-row, .list-row')).map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).concat([((document.querySelector('[data-testid="bv-list"]') || document.getElementById('content') || document.body).innerText || '').replace(/\s+/g, ' ').trim()]));
}
function compareCells(w, what, ownerList, firmList, say, result) {
  if (!ownerList.length) { say('NO-CELL ' + w + ' ' + what + ' · the owner screen showed no ' + what + ' cells (nothing compared)'); result.push({ w, label: what, eq: false, none: true }); return; }
  const bad = [];
  ownerList.forEach(([key, text]) => {
    const hit = firmList.filter((r) => r.indexOf(key) >= 0).sort((a, b) => a.length - b.length)[0] || '', row = hit.length > 400 ? hit.slice(hit.indexOf(key), hit.indexOf(key) + 170) : hit; /* the firm's list rows are plain blocks: its whole list text, cut after the key, is the row */
    if (what === 'Months Profit') { const ownDash = !moneyOf(text).length, firmDash = !moneyOf(row).length; if (ownDash ? !firmDash : !moneyOf(row).includes(moneyOf(text)[0])) bad.push(key + ' owner "' + text.trim() + '" firm row "' + row.slice(0, 90) + '"'); }
    else if (!row || !moneyOf(row).includes(moneyOf(text)[0])) bad.push(key + ' owner ' + text.trim() + ' not in firm row "' + row.slice(0, 90) + '"');
  });
  result.push({ w, label: what, eq: bad.length === 0 });
  say((bad.length ? 'DIFF ' : 'EQUAL ') + w + ' ' + what + ' · ' + ownerList.length + ' cells compared' + (bad.length ? ' · ' + bad.length + ' differ: ' + bad.slice(0, 5).join(' ;; ') : ''));
}
(async () => {
  const ownerTok = await login(OWNER), firmTok = await login(FIRM);
  const prac = await call('GET', '/api/books-grants/practice', firmTok);
  const meOwner = await call('GET', '/api/entities/me', ownerTok), ownerEnt = meOwner.body && meOwner.body.entity;
  const client = ((prac.body && prac.body.clients) || []).find((c) => c.entity_id === (ownerEnt && ownerEnt.identity_id)) || ((prac.body && prac.body.clients) || [])[0];
  say('PARITY shop: ' + (client && client.name) + ' (' + (client && client.entity_id) + ') · grant role ' + (client && client.role) + ' · owner entity ' + (ownerEnt && ownerEnt.display_name) + ' ' + (ownerEnt && ownerEnt.identity_id) + ' · base ' + BASE);
  if (!client) throw new Error('the firm has no client');
  const browser = await chromium.launch();
  const result = [];
  for (const [w, vp] of [[1366, { width: 1366, height: 800 }], [390, { width: 390, height: 844 }]]) {
    const o = await seeded(browser, ownerTok, (ownerEnt && ownerEnt.display_name) || 'Owner', vp);
    await o.page.goto(BASE + '/accounts.html', { waitUntil: 'domcontentloaded' }); await o.page.waitForSelector('#content', { timeout: 30000 }).catch(() => {}); await o.page.waitForTimeout(3000);
    const own = {}; for (const [label, id] of TABS) own[id] = await readTab(o.page, label, id, 'owner', w);
    const ownCells = { daybook: await ownerCells(o.page, 'daybook'), lock: await ownerCells(o.page, 'lock') };
    await o.ctx.close();
    const f = await seeded(browser, firmTok, 'Bayside Bookkeeping - demo', vp);
    await f.page.goto(BASE + '/network.html?open=' + encodeURIComponent(client.entity_id), { waitUntil: 'domcontentloaded' }); await f.page.waitForTimeout(6000);
    say('PARITY ' + w + ' firm landed on ' + f.page.url().replace(BASE, '') + ' · bad ' + JSON.stringify(f.page.__bad.slice(0, 4)));
    await f.page.screenshot({ path: path.join(SHOTS, 'parity-' + w + '-firm-landing.png') }).catch(() => {});
    if (!/accounts\.html/.test(f.page.url())) { const btn = f.page.locator('button:visible, a:visible').filter({ hasText: /Open books?/ }).first(); if (await btn.count()) { await btn.click().catch(() => {}); await f.page.waitForTimeout(6000); say('PARITY ' + w + ' pressed Open books; now on ' + f.page.url().replace(BASE, '')); } }
    await f.page.waitForSelector('#content', { timeout: 30000 }).catch(() => {});
    const bannerTxt = await f.page.evaluate(() => (document.querySelector('#ba_band, .ba-band') || {}).innerText || '').catch(() => '');
    say('PARITY ' + w + ' firm banner: ' + String(bannerTxt).replace(/\s+/g, ' ').slice(0, 120));
    for (const [label, id, firmLabel] of TABS) {
      const frm = await readTab(f.page, label, id, 'firm', w, firmLabel), ow = own[id];
      if (frm.none) { result.push({ w, label, eq: false, none: true }); say('NO-FIRM-TAB ' + w + ' ' + label + ' · the firm workspace has no tab for it' + (frm.missing ? ' (chip "' + frm.missing + '" not found)' : '') + ' · owner shot ' + ow.shot); continue; }
      const onlyO = ow.figs.filter((x) => !frm.figs.includes(x)), onlyF = frm.figs.filter((x) => !ow.figs.includes(x));
      const eq = onlyO.length === 0 && onlyF.length === 0 && ow.figs.length > 0;
      result.push({ w, label, eq });
      say((eq ? 'EQUAL ' : (ow.figs.length === 0 && frm.figs.length === 0 ? 'NO-FIGURES ' : 'DIFF ')) + w + ' ' + label + ' · owner ' + ow.figs.length + ' figs, firm ' + frm.figs.length + ' figs · only owner [' + onlyO.slice(0, 10).join(', ') + '] · only firm [' + onlyF.slice(0, 10).join(', ') + '] · periods owner [' + ow.period + '] firm [' + frm.period + '] · shots ' + ow.shot + ' / ' + frm.shot);
    }
    compareCells(w, 'Day book Amount', ownCells.daybook, await firmRows(f.page, 'daybook', w), say, result);
    compareCells(w, 'Months Profit', ownCells.lock, await firmRows(f.page, 'periods', w), say, result);
    await f.ctx.close();
  }
  await browser.close();
  const eqN = result.filter((r) => r.eq).length;
  say('PARITY total ' + result.length + ' cells · equal ' + eqN + ' · other ' + (result.length - eqN));
  fs.writeFileSync(path.join(SHOTS, 'firm-parity-findings.txt'), out.join('\n') + '\n');
})().catch((e) => { console.log('PARITY STOPPED: ' + e.message); fs.writeFileSync(path.join(SHOTS, 'firm-parity-findings.txt'), out.concat(['STOPPED: ' + e.message]).join('\n') + '\n'); process.exit(1); });
