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
/* SCREEN = API (Athi 11 Dec, ATHI-DECISIONS 8adc86194): each tab's hooked figures, for the owner seat and the firm seat, are joined at the end to the api read for that seat (the firm with its grant headers) */
const SF = require('./lib/screen-figures.cjs'), SFCELLS = [], SFVISIT = [], SFSEAT = {};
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
  const page = await ctx.newPage(); page.__bad = []; page.__sf = SF.observe(page);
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
  { const seat = who === 'owner' ? 'owner' : 'firm'; SFSEAT[seat] = page.__sf; const screen = label + ' @' + w; if (!SFVISIT.some((v) => v.seat === seat && v.screen === screen)) SFVISIT.push({ seat, screen });
    try { const c = await SF.capture(page, page.__sf, { screen, seat, shop: OWNER, shot }); for (const x of c.cells) SFCELLS.push(x); } catch (e) { say('SCRIPT screen=api capture failed on ' + screen + ': ' + String(e.message).split('\n')[0].slice(0, 100)); } }
  const period = await page.evaluate(() => Array.from(document.querySelectorAll('select')).filter((e) => e.offsetParent).map((e) => e.options[e.selectedIndex] && e.options[e.selectedIndex].text).filter(Boolean).join(' | ')).catch(() => '');
  return { text, figs: money(text), shot, period };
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
    await f.ctx.close();
  }
  await browser.close();
  try {   /* SCREEN = API join: one api read per seat with the headers and queries the screens themselves sent */
    const AC = [process.env.API_COMPARE, path.join(__dirname, 'lib', 'pathcheck', 'api-compare.cjs'), 'C:/dev/toolset/pathcheck/api-compare.cjs'].filter(Boolean).find((p) => fs.existsSync(p));
    if (!AC) throw new Error('api-compare.cjs not found (the box runner ships it to e2e/lib/pathcheck)');
    const api = require(AC); let all = [];
    for (const seat of ['owner', 'firm']) { if (!SFSEAT[seat]) continue; const rd = await SF.readApi(api, SFSEAT[seat], seat), J = SF.join(SFCELLS.filter((c) => c.seat === seat), rd.figs, { refused: rd.refused }); all = all.concat(J.cells); }
    const J = { cells: all, summary: SF.summarise(all, SFVISIT) };
    for (const l of SF.matrixLines(J, SFVISIT)) say(l);
    for (const c of all) if (c.state === 'SCREEN-DIFF') say('SCREEN-DIFF ' + c.seat + ' ' + c.screen + ' · ' + c.why + ' · shot ' + c.shot); else if (c.state === 'SCREEN-UNKNOWN') say('SCREEN-UNKNOWN ' + c.seat + ' ' + c.screen + ' ' + c.key + ' · ' + c.why);
    fs.writeFileSync(path.join(SHOTS, 'screen-api-parity.json'), JSON.stringify({ cells: all, summary: J.summary, missing_hooks: SF.MISSING }, null, 1) + '\n');
  } catch (e) { say('SCRIPT screen=api join failed: ' + String(e.message).split('\n')[0].slice(0, 160)); }
  const eqN = result.filter((r) => r.eq).length;
  say('PARITY total ' + result.length + ' cells · equal ' + eqN + ' · other ' + (result.length - eqN));
  fs.writeFileSync(path.join(SHOTS, 'firm-parity-findings.txt'), out.join('\n') + '\n');
})().catch((e) => { console.log('PARITY STOPPED: ' + e.message); fs.writeFileSync(path.join(SHOTS, 'firm-parity-findings.txt'), out.concat(['STOPPED: ' + e.message]).join('\n') + '\n'); process.exit(1); });
