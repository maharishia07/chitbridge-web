/* ledgers-activity-parity-box.cjs — the Ledgers tab's "With activity · n" for the owner against the firm's view of the same shop, at 1366 and 390.
 * The firm opens the Ledgers chip straight from "Open books" (no Day book first), the owner after the Day book, exactly as firm-parity-box walks them.
 * Prints per viewer: the switch counts, BK.lgp, BK.lk.booksStart, BK.year.from and the ledgers listed. FAILS when owner and firm counts differ.
 * Runs in the SIT box container (env TC = the tester code, never printed). Read only. Args: --base=<url> --owner=<handle> --firm=<handle> */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('@playwright/test');
const arg = (k, d) => ((process.argv.find((a) => a.startsWith('--' + k + '=')) || '').slice(k.length + 3)) || d;
const BASE = arg('base', 'https://34-100-222-202.sslip.io'), OWNER = arg('owner', 'circlewalk-0023'), FIRM = arg('firm', 'circlefirm-2157'), TAG = arg('tag', 'lap');
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const DEV = 'lap-0123456789abcdef0123456789abcdef';
const ymd = (off) => { const d = new Date(Date.now() + off * 864e5 + 5.5 * 36e5); return d.toISOString().slice(2, 10).replace(/-/g, ''); };
async function call(m, p, t, b) { const r = await fetch(BASE + p, { method: m, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEV }, t ? { authorization: 'Bearer ' + t } : {}), body: b ? JSON.stringify(b) : undefined }); const x = await r.text(); let j; try { j = JSON.parse(x); } catch (_) { j = x; } return { status: r.status, body: j }; }
async function login(h) {
  const email = h + '@test.chitbridge'; await call('POST', '/api/signin/ask', null, { mode: 'login', email, device_id: DEV });
  for (const off of [0, -1]) { const otp = (process.env.TC || '').replace('{yymmdd}', ymd(off)).replace('{yyyymmdd}', '20' + ymd(off)); const v = await call('POST', '/api/signin/verify', null, { mode: 'login', otp, email, device_id: DEV }); if (v.body && v.body.token) return v.body.token; }
  throw new Error('sign-in refused for ' + h);
}
async function seeded(browser, token, name, vp) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s.sess)); localStorage.setItem('cb_device_id', s.dev); } } catch (_) {} }, { sess: { token, role: 'entity', name, entity: name }, dev: DEV });
  return { ctx, page: await ctx.newPage() };
}
const state = (page) => page.evaluate(() => {
  const txt = (id) => { const e = document.querySelector('[data-testid="' + id + '"]'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  return { on: txt('lt-act-on'), all: txt('lt-act-all'), lgp: typeof BK !== 'undefined' && BK.lgp ? BK.lgp.from + '..' + BK.lgp.to : null, booksStart: typeof BK !== 'undefined' && BK.lk ? BK.lk.booksStart : 'unread', yearFrom: typeof BK !== 'undefined' && BK.year ? BK.year.from : null, listed: Array.from(document.querySelectorAll('[data-tn^="L:"]')).map((e) => e.getAttribute('data-tn').slice(2)).join(',') };
}).catch((e) => ({ error: String(e.message).slice(0, 100) }));
const count = (s) => Number(((s && s.on) || '').replace(/\D+/g, ' ').trim().split(' ').pop());
(async () => {
  const ownerTok = await login(OWNER), firmTok = await login(FIRM);
  const me = await call('GET', '/api/entities/me', ownerTok), ownerEnt = me.body && me.body.entity;
  const browser = await chromium.launch(); let bad = 0;
  for (const [w, vp] of [[1366, { width: 1366, height: 800 }], [390, { width: 390, height: 844 }]]) {
    const o = await seeded(browser, ownerTok, (ownerEnt && ownerEnt.display_name) || 'Owner', vp);
    await o.page.goto(BASE + '/accounts.html', { waitUntil: 'domcontentloaded' }); await o.page.waitForSelector('#content', { timeout: 30000 }).catch(() => {}); await o.page.waitForTimeout(3000);
    for (const id of ['daybook', 'ledgers']) { await o.page.evaluate((i) => { const b = document.querySelector('[data-testid="acc-nav-' + i + '"]'); if (b) b.click(); }, id).catch(() => {}); await o.page.waitForTimeout(3500); }
    const so = await state(o.page); await o.page.screenshot({ path: path.join(SHOTS, TAG + '-owner-' + w + '.png') }); await o.ctx.close();
    const f = await seeded(browser, firmTok, 'Firm', vp);
    await f.page.goto(BASE + '/network.html?open=' + encodeURIComponent(ownerEnt.identity_id), { waitUntil: 'domcontentloaded' }); await f.page.waitForTimeout(6000);
    const chip = f.page.locator('button:visible').filter({ hasText: /^\s*Ledgers\s*$/ }).first(); if (await chip.count()) await chip.click().catch(() => {}); else { const sel = f.page.locator('select:visible').filter({ has: f.page.locator('option', { hasText: 'Ledgers' }) }).first(); if (await sel.count()) await sel.selectOption({ label: 'Ledgers' }).catch(() => {}); } await f.page.waitForTimeout(4000);
    const sf = await state(f.page); await f.page.screenshot({ path: path.join(SHOTS, TAG + '-firm-' + w + '.png') }); await f.ctx.close();
    const same = count(so) === count(sf) && so.listed === sf.listed; if (!same) bad++;
    console.log((same ? 'EQUAL ' : 'DIFF ') + w + ' owner ' + JSON.stringify(so) + ' firm ' + JSON.stringify(sf));
  }
  await browser.close(); console.log(bad ? 'LAP FAIL: ' + bad + ' viewer(s) differ' : 'LAP PASS'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('LAP STOPPED: ' + e.message); process.exit(2); });
