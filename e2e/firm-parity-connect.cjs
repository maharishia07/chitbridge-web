/* firm-parity-connect.cjs — FIRM CONNECT by clicks, then the firm's view of the owner's books against the owner's own screens, tab by tab (coordinator 11 Dec, option b).
 * Per grant (adviser to FIRM_A, auditor to FIRM_B): FCx-a owner invites the firm (Network > Who can see my books > Invite a firm), FCx-b firm accepts,
 * FCx-c owner gives access (role, who, until, yes), then PARITY: every owner tab against the firm chip, figure by figure, at 1366 and 390 (a shot per cell).
 * Adds shops/grants only; revokes nothing. Runs in the SIT box container (env TC = tester code, never printed). Output: shots/fpc-*.png and shots/firm-parity-connect-findings.txt. */
'use strict';
const fs = require('fs'), path = require('path');
const { chromium } = require('@playwright/test');
const BASE = (process.argv.find((a) => a.startsWith('--base=')) || '').slice(7) || 'https://34-100-222-202.sslip.io';
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const OWNER = ((process.argv.find((a) => a.startsWith('--owner=')) || '').slice(8)) || process.env.OWNER_HANDLE || 'circlewalk-2136', FIRM_A = process.env.FIRM_A_HANDLE || 'circlefirm-2157';
const hhmm = new Date().toISOString().slice(11, 16).replace(':', '');
const FIRM_B = 'circlefirm-c1211', FIRM_B_NAME = 'Harbour Walk Reviewer Partners - demo';
const DEV = 'fpc-0123456789abcdef0123456789abcdef';
const ymd = (off) => { const d = new Date(Date.now() + off * 864e5 + 5.5 * 36e5); return d.toISOString().slice(2, 10).replace(/-/g, ''); };
const testerCode = (off) => (process.env.TC || '').replace('{yymmdd}', ymd(off || 0)).replace('{yyyymmdd}', '20' + ymd(off || 0));
async function call(m, p, t, b) { const r = await fetch(BASE + p, { method: m, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEV }, t ? { authorization: 'Bearer ' + t } : {}), body: b ? JSON.stringify(b) : undefined }); const x = await r.text(); let j; try { j = JSON.parse(x); } catch (_) { j = x; } return { status: r.status, body: j }; }
async function login(h) { const email = h + '@test.chitbridge'; await call('POST', '/api/signin/ask', null, { mode: 'login', email, device_id: DEV }); for (const off of [0, -1]) { const v = await call('POST', '/api/signin/verify', null, { mode: 'login', otp: testerCode(off), email, device_id: DEV }); if (v.body && v.body.token) return v.body.token; } throw new Error('sign-in refused for ' + h); }
const RES = require('./lib/walk-result.cjs').create({ dir: SHOTS, name: 'firm-parity', base: BASE, box: 'sit-au', country: 'AU', seat: OWNER });   /* the walk feed (11 Dec): records only */
const out = [], rows = [];
const say = (l) => {
  out.push(l); console.log(l);
  const m = /^(EQUAL|DIFF) (\S+) (\d+) (.+?) · owner (\d+) figs, firm (\d+) · only owner \[(.*?)\] · only firm \[(.*?)\] · shots (.+?) \/ (.+)$/.exec(l);
  if (m) RES.parity({ state: m[1], grant: m[2], width: Number(m[3]), tab: m[4], owner_figs: Number(m[5]), firm_figs: Number(m[6]), only_owner: m[7], only_firm: m[8], owner_shots: m[9].split('+'), firm_shot: m[10].trim() });
};
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const money = (t) => [...new Set((String(t).match(/-?\(?\s?(?:A?\$)?\s?\d[\d,]*\.\d\d\)?/g) || []).map((m) => m.replace(/[()\s$A\-]/g, '').replace(/,/g, '')))].sort();
let browser;
async function seeded(token, name, vp) {
  const ctx = await browser.newContext({ viewport: vp || { width: 1366, height: 800 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
  await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_sess', JSON.stringify(s.sess)); localStorage.setItem('cb_device_id', s.dev); } } catch (_) {} }, { sess: { token, role: 'entity', name, entity: name, shop: 'open' }, dev: DEV });
  const page = await ctx.newPage(); page.__bad = []; page.on('response', (r) => { if (r.status() >= 400) page.__bad.push(r.status() + ' ' + r.url().replace(BASE, '').slice(0, 80)); }); return { ctx, page };
}
let shotN = 0;
async function shot(page, tag) { const n = 'fpc-' + String(++shotN).padStart(2, '0') + '-' + tag + '.png'; await page.screenshot({ path: path.join(SHOTS, n) }).catch(() => {}); return n; }
async function row(id, text, fn) { let r; try { r = await fn(); } catch (e) { r = { ok: false, saw: 'script stopped: ' + flat(e.message).slice(0, 220) }; } rows.push({ id, ok: !!r.ok }); RES.row(id, text, r.ok ? 'PASS' : 'FAIL', flat(r.saw), { route: /^FC.-a/.test(id) || /^FC.-c/.test(id) ? 'network.html#books-grant' : 'network.html#requests', shots: String(r.shot || '').match(/fpc-[\w-]+\.png/g) || [] }); say(id + ' · ' + text + ' · ' + (r.ok ? 'PASS' : 'FAIL') + ' (' + flat(r.saw).slice(0, 420) + ')' + (r.shot ? ' · shot ' + r.shot : '')); return r.ok; }
async function whoCanSee(page) {
  await page.goto(BASE + '/network.html', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(3500);
  const nav = page.getByTestId('skel-nav-books'); if (await nav.count()) { await nav.click().catch(() => {}); await page.waitForTimeout(1800); }
  await page.waitForSelector('[data-testid=bg-invite], [data-testid=bg-give]', { timeout: 15000 }).catch(() => {});
}
const buttonsOf = (page) => page.evaluate(() => Array.from(document.querySelectorAll('button,a,[role=tab],select')).filter((e) => e.offsetParent).map((e) => ((e.getAttribute('data-testid') || '') + '|' + (e.tagName === 'SELECT' ? 'SELECT:' + Array.from(e.options).map((o) => o.text).join('/') : (e.innerText || '').replace(/\s+/g, ' ').trim())).slice(0, 90)).filter((s) => s.length > 3));
const TABS = [['Bank', 'bank', 'Bank'], ['Day book', 'daybook', 'Day book'], ['Ledgers', 'ledgers', 'Ledgers'], ['Trial balance', 'tb', 'Trial balance'], ['Profit and loss', 'pl', 'Profit and loss'], ['Balance sheet', 'bs', 'Balance sheet'], ['How we are doing', 'overview', null], ['Receivables', 'receivables', 'Who owes whom'], ['Payables', 'payables', 'Who owes whom'], ['BAS', 'gstclose', 'BAS']];
async function readOwner(page, id, w) {
  await page.evaluate((i) => { const b = document.querySelector('[data-testid="acc-nav-' + i + '"]'); if (b) b.click(); }, id).catch(() => {}); await page.waitForTimeout(3500);
  const text = await page.evaluate(() => (document.getElementById('content') || document.body).innerText.replace(/[ \t]+/g, ' ').trim()).catch(() => '');
  return { figs: money(text), shot: await shot(page, 'owner-' + w + '-' + id) };
}
async function readFirm(page, label, id, w) {
  if (!label) return { none: true };
  const chip = page.locator('button:visible').filter({ hasText: new RegExp('^\\s*' + label + '\\s*$') }).first();
  if (await chip.count()) await chip.click().catch(() => {});
  else { const sel = page.locator('select:visible').filter({ has: page.locator('option', { hasText: label }) }).first(); if (await sel.count()) await sel.selectOption({ label }).catch(() => {}); else return { none: true, missing: label }; }
  await page.waitForTimeout(3500);
  const text = await page.evaluate(() => document.body.innerText.replace(/[ \t]+/g, ' ').trim()).catch(() => '');
  return { figs: money(text), shot: await shot(page, 'firm-' + w + '-' + id) };
}
async function parity(tag, firmTok, firmName, ownerTok, ownerName, ownerId) {
  for (const [w, vp] of [[1366, { width: 1366, height: 800 }], [390, { width: 390, height: 844 }]]) {
    const o = await seeded(ownerTok, ownerName, vp); await o.page.goto(BASE + '/accounts.html', { waitUntil: 'domcontentloaded' }); await o.page.waitForSelector('#content', { timeout: 30000 }).catch(() => {}); await o.page.waitForTimeout(3500);
    const own = {}; for (const [, id] of TABS) own[id] = await readOwner(o.page, id, w); await o.ctx.close();
    const f = await seeded(firmTok, firmName, vp); await f.page.goto(BASE + '/network.html?open=' + encodeURIComponent(ownerId), { waitUntil: 'domcontentloaded' }); await f.page.waitForTimeout(6000);
    const landing = await shot(f.page, 'firm-' + w + '-landing'); const bt = await buttonsOf(f.page);
    say('CHIPS ' + tag + ' ' + w + ' · url ' + f.page.url().replace(BASE, '') + ' · controls: ' + bt.join(' ; ').slice(0, 900) + ' · shot ' + landing);
    for (const [label, id, firmLabel] of TABS) {
      if (id === 'payables') { say('MERGED ' + tag + ' ' + w + ' Payables: the firm has one Who owes whom chip, compared with Receivables plus Payables on the Receivables line'); continue; }
      await f.page.goto(BASE + '/network.html?open=' + encodeURIComponent(ownerId), { waitUntil: 'domcontentloaded' }); await f.page.waitForTimeout(4500);
      const fr = await readFirm(f.page, firmLabel, id, w), ow = id === 'receivables' ? { figs: [...new Set(own.receivables.figs.concat(own.payables.figs))].sort(), shot: own.receivables.shot + '+' + own.payables.shot } : own[id];
      if (fr.none) { say('NO-FIRM-TAB ' + tag + ' ' + w + ' ' + label + (fr.missing ? ' (no chip or option "' + fr.missing + '")' : ' (no firm tab for it)') + ' · owner shot ' + ow.shot); continue; }
      const onlyO = ow.figs.filter((x) => !fr.figs.includes(x)), onlyF = fr.figs.filter((x) => !ow.figs.includes(x));
      say((onlyO.length === 0 && onlyF.length === 0 && ow.figs.length ? 'EQUAL ' : 'DIFF ') + tag + ' ' + w + ' ' + label + ' · owner ' + ow.figs.length + ' figs, firm ' + fr.figs.length + ' · only owner [' + onlyO.slice(0, 12).join(', ') + '] · only firm [' + onlyF.slice(0, 12).join(', ') + '] · shots ' + ow.shot + ' / ' + fr.shot);
    }
    await f.ctx.close();
  }
}
async function registerFirm(handle, name) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, locale: 'en-AU', timezoneId: 'Australia/Sydney' }); const page = await ctx.newPage(); const has = (s) => page.locator(s).first().isVisible().catch(() => false);
  await page.goto(BASE + '/'); await page.waitForTimeout(2500);
  const door = page.locator('a:visible, button:visible').filter({ hasText: /register|get started|start|new shop|new here/i }).first(); if (await door.count()) await door.click(); await page.waitForTimeout(1500);
  if (await has('[data-testid=onb-getstarted]')) await page.getByTestId('onb-getstarted').click();
  if (await has('[data-testid=onb-role-business]')) { await page.getByTestId('onb-role-business').click(); await page.locator('[data-testid^="onb-bp-"]').first().click(); await page.getByTestId('onb-continue').click(); }
  const sel = page.getByTestId('reg-country'); await sel.waitFor({ state: 'visible', timeout: 20000 }); await sel.selectOption('AU');
  await page.getByTestId('reg-shop-name').fill(name); await page.getByTestId('reg-name').fill(handle); await page.getByTestId('reg-email').fill(handle + '@test.chitbridge'); await page.getByTestId('reg-submit').click();
  const otp = page.getByTestId('reg-otp'); await otp.waitFor({ state: 'visible', timeout: 20000 }); const agree = page.getByTestId('reg-agree'); if (await agree.count() && !(await agree.isChecked().catch(() => true))) await agree.check();
  await otp.fill(testerCode(0)); await page.getByTestId('reg-submit').click();
  const later = page.getByTestId('reg-second-later'); if (await later.waitFor({ state: 'visible', timeout: 12000 }).then(() => true).catch(() => false)) await later.click();
  await page.waitForTimeout(4000); const n = await shot(page, 'firm-registered'); const url = page.url().replace(BASE, ''); await ctx.close(); return { url, shot: n };
}
(async () => {
  browser = await chromium.launch();
  const ownerTok = await login(OWNER); const ownerMe = (await call('GET', '/api/entities/me', ownerTok)).body.entity || {}; const ownerName = ownerMe.display_name || 'Owner', ownerId = ownerMe.identity_id;
  say('FC owner ' + OWNER + ' (' + ownerName + ', ' + ownerId + '), firm A ' + FIRM_A + ', firm B ' + FIRM_B + ' · base ' + BASE);
  if (!(await login(FIRM_B).then(() => true).catch(() => false))) await row('FC01', 'register a fresh firm seat ' + FIRM_B + ' by the UI (Index > Register)', async () => { const r = await registerFirm(FIRM_B, FIRM_B_NAME); return { ok: !/error|fail/i.test(r.url), saw: 'landed ' + r.url, shot: r.shot }; });
  const plan = [['A', FIRM_A, 'adviser'], ['B', FIRM_B, 'auditor']];
  for (const [k, firmHandle, preset] of plan) {
    const firmTok = await login(firmHandle);
    if (process.argv.includes('--parity-only')) { const fm = (await call('GET', '/api/entities/me', firmTok)).body.entity || {}; await parity('grant-' + preset, firmTok, fm.display_name || firmHandle, ownerTok, ownerName, ownerId); continue; } const firmMe = (await call('GET', '/api/entities/me', firmTok)).body.entity || {}; const firmName = firmMe.display_name || firmHandle;
    const o = await seeded(ownerTok, ownerName);
    await row('FC' + k + '-a', 'owner: Network > Who can see my books > Invite a firm (' + firmHandle + ')', async () => {
      await whoCanSee(o.page); await o.page.getByTestId('bg-invite').click(); await o.page.waitForTimeout(1500);
      await o.page.getByTestId('bg-firm-id').fill(firmHandle); const s1 = await shot(o.page, 'owner-invite-form'); await o.page.getByTestId('bg-invite-go').click(); await o.page.waitForTimeout(4000);
      const t = flat(await o.page.evaluate(() => document.body.innerText)); const s2 = await shot(o.page, 'owner-invited');
      const said = (t.match(/invit[a-z]*[^.]{0,120}/i) || [''])[0]; const bad = o.page.__bad.slice(-3);
      return { ok: !bad.some((b) => /^(4(?!09)|5)/.test(b)) && /invit|pending|asked/i.test(t), saw: (bad.length ? "409 = already invited by the first run; " : "") + said + ' · bad ' + JSON.stringify(bad), shot: s1 + ' / ' + s2 };
    });
    const f = await seeded(firmTok, firmName);
    await row('FC' + k + '-b', 'firm: Who can see my books > accept the invitation', async () => {
      await whoCanSee(f.page); let acc = f.page.locator('[data-testid^="bg-firm-accept-"]').first();
      if (!(await acc.count())) { const asks = f.page.getByTestId('bg-seg-asks'); if (await asks.count()) { await asks.click().catch(() => {}); await f.page.waitForTimeout(2000); } const ex = f.page.getByTestId("cbl-expand-books-asks"); if (await ex.count()) { await ex.click().catch(() => {}); await f.page.waitForTimeout(1500); } say('FC firm row controls: ' + (await buttonsOf(f.page)).join(' ; ').slice(0, 1400)); acc = f.page.locator('[data-testid*="ba-accept"], [data-testid^="bg-firm-accept-"]').first(); }
      const before = await shot(f.page, 'firm-invite-seen'); const ctrl = (await buttonsOf(f.page)).join(' ; ').slice(0, 500);
      if (!(await acc.count())) return { ok: false, saw: 'no accept button seen · controls: ' + ctrl, shot: before };
      await acc.click(); await f.page.waitForTimeout(3500); const ok2 = f.page.locator('[data-testid=confirm-ok]:visible').first(); if (await ok2.count()) { await ok2.click().catch(() => {}); await f.page.waitForTimeout(3000); }
      return { ok: !f.page.__bad.slice(-3).some((b) => /^[45]/.test(b)), saw: 'accepted · bad ' + JSON.stringify(f.page.__bad.slice(-3)), shot: before + ' / ' + (await shot(f.page, 'firm-accepted')) };
    });
    await f.ctx.close();
    await row('FC' + k + '-c', 'owner: Give access (role ' + preset + ', to ' + firmHandle + ', until, yes)', async () => {
      await whoCanSee(o.page); await o.page.getByTestId('bg-give').click(); await o.page.waitForTimeout(2000);
      const form = await shot(o.page, 'owner-give-form'); const ctrl = (await buttonsOf(o.page)).join(' ; ').slice(0, 600);
      if (!(await o.page.getByTestId('bg-preset').count())) return { ok: false, saw: 'no role box (maybe the firm is not connected yet) · controls: ' + ctrl + ' · text ' + flat(await o.page.evaluate(() => document.body.innerText)).slice(-240), shot: form };
      const presetOpts = await o.page.getByTestId('bg-preset').locator('option').allInnerTexts(); say('FC role options: ' + presetOpts.join(' / '));
      await o.page.getByTestId('bg-preset').selectOption(preset).catch(async () => { const m = presetOpts.find((t) => new RegExp(preset, 'i').test(t)); if (m) await o.page.getByTestId('bg-preset').selectOption({ label: m }); });
      const whoSel = o.page.getByTestId('bg-who'); const opts = await whoSel.locator('option').allInnerTexts(); say('FC who options: ' + opts.join(' / '));
      const mine = opts.find((t) => t.trim().toLowerCase() === firmName.trim().toLowerCase()) || opts.find((t) => t.toLowerCase().includes(firmName.toLowerCase()));
      if (mine) await whoSel.selectOption({ label: mine }).catch(() => {});
      await o.page.getByTestId('bg-purpose').fill('walk: firm parity').catch(() => {});
      const pst = await o.page.evaluate(() => Array.from(document.querySelectorAll('#bg_posting input,#bg_posting button,#bg_posting select')).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + (e.value || e.innerText || '')).join(' ; ')); say('FC posting controls (' + preset + '): ' + pst);
      if (preset === 'adviser') { await o.page.getByTestId('bg-post-owner_approves').check().catch(() => o.page.getByTestId('bg-post-owner_approves').click()); } await o.page.getByTestId('bg-yes').check().catch(() => {}); o.page.__bad.length = 0; await o.page.waitForTimeout(500); const filled = await shot(o.page, 'owner-give-filled');
      await o.page.getByTestId('bg-go').click(); await o.page.waitForTimeout(2500); const ok2 = o.page.locator('[data-testid=confirm-ok]:visible').first(); if (await ok2.count()) { await ok2.click().catch(() => {}); } await o.page.waitForTimeout(4000);
      const after = await shot(o.page, 'owner-gave'); const t = flat(await o.page.evaluate(() => document.body.innerText)); const bad = o.page.__bad.slice(-3);
      return { ok: !bad.some((b) => /^[45]/.test(b)) && /live|adviser|auditor|Accountant|Open/i.test(t), saw: 'chose ' + (mine || '?') + ' as ' + preset + ' · bad ' + JSON.stringify(bad) + ' · text ' + t.slice(-260), shot: form + ' / ' + filled + ' / ' + after };
    });
    await o.ctx.close();
    await parity('grant-' + preset, firmTok, firmName, ownerTok, ownerName, ownerId);
  }
  say('FC rows ' + rows.filter((r) => r.ok).length + ' of ' + rows.length + ' PASS');
  fs.writeFileSync(path.join(SHOTS, 'firm-parity-connect-findings.txt'), out.join('\n') + '\n'); RES.findings(out.filter((l) => /^(DIFF|FAIL|APP|NO-FIRM-TAB)/.test(l))); RES.write(); await browser.close();
})().catch((e) => { console.log('FC STOPPED ' + e.message); fs.writeFileSync(path.join(SHOTS, 'firm-parity-connect-findings.txt'), out.concat(['STOPPED ' + e.message]).join('\n') + '\n'); process.exit(1); });
