/* firm-connect-probe.cjs — explore: register a fresh FIRM seat by the UI, then list what Settings and the network pages offer (for the firm-connect walk rows). Read-only exploration; box container only. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('@playwright/test');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '').slice(7) || 'https://34-100-222-202.sslip.io';
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const hhmm = new Date().toISOString().slice(11, 16).replace(':', '');
const HANDLE = 'circlefirm-' + hhmm, EMAIL = HANDLE + '@test.chitbridge', BIZ = 'Harbour Walk Ledger Partners - demo';
const ymd = (off) => { const d = new Date(Date.now() + off * 864e5 + 5.5 * 36e5); return d.toISOString().slice(2, 10).replace(/-/g, ''); };
const testerCode = () => (process.env.TC || '').replace('{yymmdd}', ymd(0)).replace('{yyyymmdd}', '20' + ymd(0));
const out = []; const say = (l) => { out.push(l); console.log(l); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-AU', timezoneId: 'Australia/Sydney' }); const page = await ctx.newPage();
  const has = (sel) => page.locator(sel).first().isVisible().catch(() => false);
  const shot = async (n) => page.screenshot({ path: path.join(SHOTS, 'fc-' + n + '.png') }).catch(() => {});
  await page.goto(BASE + '/'); await page.waitForTimeout(2500);
  const door = page.locator('a:visible, button:visible').filter({ hasText: /register|get started|start|new shop|new here/i }).first(); if (await door.count()) await door.click(); await page.waitForTimeout(1500);
  if (await has('[data-testid=onb-getstarted]')) await page.getByTestId('onb-getstarted').click();
  const bps = await page.locator('[data-testid^="onb-bp-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') + ':' + e.innerText.replace(/\s+/g, ' ').slice(0, 40))).catch(() => []);
  say('PROBE business purposes: ' + JSON.stringify(bps));
  if (await has('[data-testid=onb-role-business]')) { await page.getByTestId('onb-role-business').click(); const pick = page.locator('[data-testid^="onb-bp-"]').filter({ hasText: /account|book|advis|prof|service/i }).first(); if (await pick.count()) { say('PROBE picked purpose: ' + (await pick.innerText()).replace(/\s+/g, ' ').slice(0, 60)); await pick.click(); } else await page.locator('[data-testid^="onb-bp-"]').first().click(); await page.getByTestId('onb-continue').click(); }
  const sel = page.getByTestId('reg-country'); await sel.waitFor({ state: 'visible', timeout: 20000 }); await sel.selectOption('AU');
  await page.getByTestId('reg-shop-name').fill(BIZ); await page.getByTestId('reg-name').fill(HANDLE); await page.getByTestId('reg-email').fill(EMAIL); await page.getByTestId('reg-submit').click();
  const otp = page.getByTestId('reg-otp'); await otp.waitFor({ state: 'visible', timeout: 20000 });
  const agree = page.getByTestId('reg-agree'); if (await agree.count() && !(await agree.isChecked().catch(() => true))) await agree.check();
  await otp.fill(testerCode()); await page.getByTestId('reg-submit').click();
  const later = page.getByTestId('reg-second-later'); if (await later.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false)) await later.click();
  await page.waitForTimeout(4000); say('PROBE registered ' + EMAIL + ' landed ' + page.url().replace(BASE, '')); await shot('01-landed');
  const buttons = async (tag) => say('PROBE ' + tag + ' buttons/links: ' + (await page.evaluate(() => Array.from(document.querySelectorAll('a,button,[role=menuitem],[role=tab]')).filter((e) => e.offsetParent).map((e) => ((e.getAttribute('data-testid') || '') + '|' + (e.innerText || '').replace(/\s+/g, ' ').trim()).slice(0, 50)).filter((s) => s.length > 1).join(' ; ').slice(0, 1800))));
  await buttons('home');
  for (const p of ['/settings.html', '/network.html', '/settings.html#/network']) {
    await page.goto(BASE + p); await page.waitForTimeout(4000); say('PROBE open ' + p + ' → ' + page.url().replace(BASE, '')); await buttons(p); await shot('page-' + p.replace(/[^a-z]/g, ''));
    say('PROBE ' + p + ' text: ' + (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700))));
  }
  fs.writeFileSync(path.join(SHOTS, 'firm-connect-probe.txt'), out.join('\n') + '\n'); await b.close();
})().catch((e) => { console.log('PROBE STOPPED ' + e.message); process.exit(1); });
