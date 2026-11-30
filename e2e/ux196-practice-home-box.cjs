'use strict';
/* ux196-practice-home-box.cjs - UX-196 walk, run from the laptop against a SIT box's public site (never prod): a firm seat's Home and Setup at 1366x768 and 390x844.
 * Plants a counter pairing in the browser first (the worst case the leaders walk met), then proves: no till-pairing row, no "Try the new Home", no "0 on", no sideways scroll, a shot of each.
 * Env: BASE (https://<box>.sslip.io) · EMAIL (a firm seat @test.chitbridge) · CODE_FILE (the tester code, read from a file, never printed) · OUT (shots dir) · CHROME (optional browser path). Exit 1 on any FAIL. */
const fs = require('fs');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE, EMAIL = process.env.EMAIL, OUT = process.env.OUT || '.';
const CODE = fs.readFileSync(process.env.CODE_FILE, 'utf8').trim();
let fails = 0;
const ok = (name, cond, saw) => { if (!cond) fails++; console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + saw); };
const DEVICE = 'ux196-' + require('crypto').randomUUID().slice(0, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function signIn() {
  const r = await fetch(BASE + '/api/entities/verify', { method: 'POST', headers: { 'content-type': 'application/json', 'x-device-id': DEVICE }, body: JSON.stringify({ email: EMAIL, otp: CODE, device_id: DEVICE }) });
  const j = await r.json();
  if (!j.token) throw new Error('sign-in refused: ' + r.status);
  return { token: j.token, role: 'entity', name: j.display_name || EMAIL };
}
const look = (page) => page.evaluate(() => {
  const vis = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  const t = document.body.innerText;
  return { paired: Array.from(document.querySelectorAll('[data-testid="till-paired"]')).filter(vis).length, tryNew: /Try the new Home/i.test(t), pairText: /paired to|Pair here/.test(t), zeroOn: /\b0 on\b/.test(t),
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, over: document.documentElement.scrollHeight - innerHeight, firm: document.documentElement.classList.contains('bp-firm'), setupOpen: !!document.querySelector('.cbsh-main[data-tab=setup]') };
});
(async () => {
  const sess = await signIn();
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: vp, locale: 'en-AU', serviceWorkers: 'block', isMobile: vp.width < 500, hasTouch: vp.width < 500 });
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_device_id', s.device); localStorage.setItem('cb_sess', JSON.stringify({ token: s.token, role: s.role, name: s.name }));
      localStorage.setItem('cb_till_key', 'planted-key'); localStorage.setItem('cb_till_name', 'Counter 1'); localStorage.setItem('cb_till_entity', 'another-shop-entity'); } } catch (_) {} }, Object.assign({ device: DEVICE }, sess));
    const page = await ctx.newPage(); const bad = []; page.on('pageerror', (e) => bad.push(e.message.slice(0, 120)));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="practice-band"], [data-testid="shell-areas"]', { timeout: 25000 }).catch(() => {}); await sleep(1500);
    let r = await look(page), tag = 'Home@' + vp.width;
    ok(tag + ' is a practice (bp-firm)', r.firm, JSON.stringify(r));
    ok(tag + ' no till-pairing row, no "Try the new Home", no "0 on"', r.paired === 0 && !r.tryNew && !r.pairText && !r.zeroOn, JSON.stringify(r));
    ok(tag + ' no sideways scroll', r.sideways <= 0, 'sideways ' + r.sideways + ' overflow-down ' + r.over);
    await page.screenshot({ path: OUT + '/ux196-home-' + vp.width + '.png' });
    const setup = page.locator('button:visible, a:visible').filter({ hasText: /^Setup/ }).last(); /* a firm's Home keeps Setup in its foot line (the rail is hidden) */
    if (await setup.count()) { await setup.click(); await sleep(1200); }
    r = await look(page); tag = 'Setup@' + vp.width;
    ok(tag + ' no till-pairing row, no "Try the new Home", no "0 on"', r.paired === 0 && !r.tryNew && !r.pairText && !r.zeroOn, JSON.stringify(r));
    ok(tag + ' no sideways scroll', r.sideways <= 0, 'sideways ' + r.sideways + ' overflow-down ' + r.over);
    await page.screenshot({ path: OUT + '/ux196-setup-' + vp.width + '.png' });
    ok('page errors @' + vp.width, bad.length === 0, bad.join(' | ') || 'none');
    await ctx.close();
  }
  await browser.close(); console.log('FAILS=' + fails); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FATAL ' + String(e.stack || e).slice(0, 400)); process.exit(1); });
