/* firm-connect-probe3.cjs — explore the BRAND side: how a fresh seat starts a network and invites a shop by handle. Read-only. Env HANDLE = the seat (default circlefirm-2157). */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('@playwright/test');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '').slice(7) || 'https://34-100-222-202.sslip.io';
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const HANDLE = process.env.HANDLE || 'circlefirm-2157'; const DEV = 'probe3-0123456789abcdef0123456789abcdef';
const ymd = (off) => { const d = new Date(Date.now() + off * 864e5 + 5.5 * 36e5); return d.toISOString().slice(2, 10).replace(/-/g, ''); };
async function call(m, p, t, b) { const r = await fetch(BASE + p, { method: m, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEV }, t ? { authorization: 'Bearer ' + t } : {}), body: b ? JSON.stringify(b) : undefined }); const x = await r.text(); let j; try { j = JSON.parse(x); } catch (_) { j = x; } return { status: r.status, body: j }; }
async function login(h) { const email = h + '@test.chitbridge'; await call('POST', '/api/signin/ask', null, { mode: 'login', email, device_id: DEV }); for (const off of [0, -1]) { const otp = (process.env.TC || '').replace('{yymmdd}', ymd(off)).replace('{yyyymmdd}', '20' + ymd(off)); const v = await call('POST', '/api/signin/verify', null, { mode: 'login', otp, email, device_id: DEV }); if (v.body && v.body.token) return v.body.token; } throw new Error('no login ' + h); }
const out = []; const say = (l) => { out.push(l); console.log(l); };
(async () => {
  const tok = await login(HANDLE); const me = (await call('GET', '/api/entities/me', tok)).body.entity || {};
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-AU', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { localStorage.setItem('cb_device_id', s.dev); localStorage.setItem('cb_sess', JSON.stringify(s.sess)); } catch (_) {} }, { dev: DEV, sess: { token: tok, role: 'entity', name: me.display_name, entity: me.display_name, bridgeId: me.bridge_id || null, shop: 'open' } });
  const page = await ctx.newPage();
  const list = async (tag) => { say('PROBE3 ' + tag + ' → ' + page.url().replace(BASE, '')); say('PROBE3 ' + tag + ' controls: ' + (await page.evaluate(() => Array.from(document.querySelectorAll('a,button,[role=menuitem],[role=tab],input,select')).filter((e) => e.offsetParent).map((e) => ((e.getAttribute('data-testid') || e.id || '') + '|' + ((e.innerText || e.placeholder || '')).replace(/\s+/g, ' ').trim()).slice(0, 55)).filter((s) => s.length > 2).join(' ; ').slice(0, 2200)))); say('PROBE3 ' + tag + ' text: ' + (await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 900)))); await page.screenshot({ path: path.join(SHOTS, 'fc3-' + tag.replace(/[^a-z0-9]/gi, '') + '.png') }).catch(() => {}); };
  await page.goto(BASE + '/network.html'); await page.waitForTimeout(3500);
  await page.getByTestId('skel-nav-books').click().catch(() => {}); await page.waitForTimeout(2000);
  if (await page.getByTestId('nw-books-door').count()) { await page.getByTestId('nw-books-door').click().catch(() => {}); await page.waitForTimeout(2000); }
  for (const id of ['bg-invite', 'bg-give']) { const t = page.getByTestId(id); if (await t.count()) { await t.click().catch(() => {}); await page.waitForTimeout(2500); await list('after-' + id); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(800); } }
  for (const id of ['bg-seg-asks', 'bg-seg-accept']) { const t = page.getByTestId(id); if (await t.count()) { await t.click().catch(() => {}); await page.waitForTimeout(2000); await list('seg-' + id); } }
  await b.close(); fs.writeFileSync(path.join(SHOTS, 'firm-connect-probe3.txt'), out.join('\n') + '\n');
})().catch((e) => { console.log('PROBE3 STOPPED ' + e.message); process.exit(1); });
