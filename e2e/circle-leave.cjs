#!/usr/bin/env node
// @type: system
/**
 * e2e/circle-leave.cjs - UNSAVED-PROOF (19 Dec 2026, the owner: "the unsaved-changes warning at 100%, proven on REAL screens").
 * OWNS      one REAL screen per circle area (bank line account box, books opening grid, Settings Profile, CRM consent ask, finance side menu with typed work held):
 *           type into a field, then try each exit (side menu, browser Back, reload, client switch where it applies). Each exit must give ONE question;
 *           Stay keeps the typed words, Discard leaves; after Save there is no question. One shot per cell in e2e/shots/unsaved-*.png and a table in e2e/shots/unsaved-proof.json.
 * RUN       on a SIT box through the box runner (toolset-side: docs/walks/unsaved-proof-1219/run-circle-leave.sh): the shop is made through the api with the box tester code (env TC), never printed.
 *           node e2e/circle-leave.cjs --box=sit-x3 --base=https://<ip>.sslip.io     (own test shop leave-<hhmm>@test.chitbridge; never production)
 * REUSE     e2e/lib/walk.cjs (start, today) and e2e/lib/circle-countries.cjs (the AU answers table); the question is CBConfirm (#cb_confirm) from public/app/accounts-shell-unsaved.js.
 * CARD      qa/real-data-flow-walks
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const PW = require('@playwright/test'), launch0 = PW.chromium.launch.bind(PW.chromium);
if (!process.env.BOX_RUN) PW.chromium.launch = (o) => launch0(Object.assign({ channel: process.env.WALK_CHANNEL || 'chrome' }, o));
const W = require('./lib/walk.cjs');
const { now } = require('./lib/today.cjs');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const BASE = arg('base', ''), BOX = arg('box', 'sit-x3'), ONLY = arg('only', '');
const T = require('./lib/circle-countries.cjs').AU;
const SHOTS = path.join(__dirname, 'shots');
const hhmm = new Date().toTimeString().slice(0, 5).replace(':', ''); // clock-ok: log stamp, not a business date
const HANDLE = 'leave-' + hhmm, EMAIL = HANDLE + '@test.chitbridge', DEV = 'lvdev-' + HANDLE;
const MARK = 'zqLeave' + hhmm;

/** the box tester code for today, never printed (TC is read from the api container by the runner) */
function code() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Etc/UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now()).split('-');
  return String(process.env.TC || '').replace('{yymmdd}', p[0].slice(2) + p[1] + p[2]).replace('{yyyymmdd}', p[0] + p[1] + p[2]);
}
async function call(method, p, token, body) {
  const r = await fetch(BASE + p, { method, headers: Object.assign({ 'content-type': 'application/json', 'x-device-id': DEV }, token ? { authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined });
  let b = null; try { b = await r.json(); } catch (_) { /* no body */ }
  return { status: r.status, body: b };
}
/** the shop: register, sign in, country, books on - the same routes the pages call */
async function makeShop() {
  const log = (k, r) => console.log('SETUP ' + k + ' -> ' + r.status);
  log('register', await call('POST', '/api/entities/register', null, { email: EMAIL, user_id: HANDLE, display_name: T.biz, context: { country: 'AU', currency_code: T.cur, timezone: T.tz } }));
  await call('POST', '/api/signin/ask', null, { email: EMAIL, mode: 'login' });
  let token = null;
  for (const otp of [code()]) { const v = await call('POST', '/api/signin/verify', null, { email: EMAIL, mode: 'login', otp }); if (v.body && v.body.token) { token = v.body.token; break; } }
  if (!token) throw new Error('sign-in refused');
  log('country-setup', await call('PUT', '/api/governance/country-setup', token, { country: 'AU', currency: T.cur, fy_start_month: T.fyMonth, timezone: T.tz, tax: { registered: true, number: T.taxNo, scheme: T.scheme }, particulars: (T.basis || T.period) ? { basis: T.basis || undefined, period: T.period || undefined } : {}, source: { country: 'walk', currency: 'walk', fy_start_month: 'walk', tax: 'walk' } }));
  log('books/enable', await call('POST', '/api/books/enable', token, { start_date: T.fyIso }));
  const me = (await call('GET', '/api/entities/me', token)).body.entity || {};
  return { token, sess: JSON.stringify({ token, role: 'entity', name: me.display_name || T.biz, entity: me.display_name || T.biz, bridgeId: me.bridge_id || null, shop: 'open' }) };
}

const ROWS = []; let shotN = 0;
W.run('circle-leave', Object.assign(async (w) => {
  const { page } = w; let dialogs = 0, dialogMsg = '';
  /* the native beforeunload prompt: counted, and answered by the cell (accept = Discard, dismiss = Stay) */
  let nativeAnswer = 'accept';
  page.on('dialog', async (d) => { dialogs++; dialogMsg = d.type(); if (nativeAnswer === 'accept') await d.accept().catch(() => {}); else await d.dismiss().catch(() => {}); });
  await page.addInitScript(() => { window.__q = 0; const arm = () => new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.id === 'cb_confirm' || (n.querySelector && n.querySelector('#cb_confirm')))) window.__q++; }).observe(document.documentElement, { childList: true, subtree: true }); if (document.documentElement) arm(); else document.addEventListener('DOMContentLoaded', arm); });
  const shop = await makeShop();
  await w.ctx.addInitScript(([dev, ss]) => { try { localStorage.setItem('cb_device_id', dev); localStorage.setItem('cb_sess', ss); } catch (_) { /* private mode */ } }, [DEV, shop.sess]);
  const snap = async (tag) => { shotN++; await page.screenshot({ path: path.join(SHOTS, 'unsaved-' + String(shotN).padStart(2, '0') + '-' + tag.replace(/[^\w-]+/g, '_').slice(0, 50) + '.png') }).catch(() => {}); };
  const quietly = () => page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  const asked = () => page.evaluate(() => !!document.querySelector('#cb_confirm') && /Unsaved changes/.test(document.querySelector('#cb_confirm').innerText));
  const qCount = () => page.evaluate(() => window.__q || 0).catch(() => 0);
  const row = (area, exit, step, ok, saw) => { ROWS.push({ area, exit, step, ok, saw }); console.log((ok ? 'PASS ' : 'FAIL ') + area + ' · ' + exit + ' · ' + step + ' · ' + saw); };

  /** one area: open + type are the area's own; exits are tried each on a freshly opened screen */
  async function area(name, A) {
    try { await areaBody(name, A); } finally { nativeAnswer = 'accept'; }
  }
  async function areaBody(name, A) {
    if (ONLY && !ONLY.split(',').includes(name)) return;
    for (const exit of A.exits) {
      try {
        if (A.typedHold && exit === 'back') { /* a Confirm with a typed box: the first Back holds it open and says so; the next closes it as No (sheet-dialog.js holdTyped) */
          nativeAnswer = 'dismiss'; await page.goto('about:blank').catch(() => {}); await A.open(); dialogs = 0; const how = await A.type(); await page.goBack().catch(() => {}); await page.waitForTimeout(1200);
          const hint = await page.locator('[data-testid=confirm-typed]').isVisible().catch(() => false), kept = ((await A.read()) || '').includes(MARK);
          row(name, exit, 'question', hint, hint ? 'first Back kept the box open with its hint, typed here: ' + how : 'no hint shown');
          row(name, exit, 'Stay keeps', kept && hint, kept ? 'typed text still there, same screen' : 'text lost');
          await page.goBack().catch(() => {}); await page.waitForTimeout(1200); const closed = (await page.locator('#cb_confirm[open]').count()) === 0;
          row(name, exit, 'Discard leaves', closed, closed ? 'the next Back closed it as No' : 'still open after the second Back'); continue;
        }
        for (const answer of ['stay', 'discard']) {
          nativeAnswer = 'accept'; await page.goto('about:blank').catch(() => {}); await A.open(); nativeAnswer = answer === 'discard' ? 'accept' : 'dismiss'; dialogs = 0;
          const typedHow = (await A.type()) + ' (CBUnsaved.isDirty=' + (await page.evaluate(() => (window.CBUnsaved ? String(CBUnsaved.isDirty()) : 'no CBUnsaved')).catch(() => '?')) + ')';
          const before = await A.read();
          await page.evaluate(() => { window.__q = 0; });
          const url0 = page.url();
          if (exit === 'reload') { await page.reload().catch(() => {}); await quietly().catch(() => {}); }
          else if (exit === 'back') await page.goBack().catch(() => {});
          else await A.exits_[exit]().catch((e) => console.log('exit error ' + e.message.slice(0, 100)));
          await page.waitForTimeout(1200);
          const q = (await qCount()) + dialogs, shown = await asked();
          if (answer === 'stay') {
            await snap(name + '-' + exit + '-question');
            const one = q === 1;
            if (exit === 'reload') { const kept = dialogs === 1 && page.url() === url0; row(name, exit, 'question', one, one ? 'one native prompt (beforeunload ' + dialogMsg + '), typed here: ' + typedHow : 'questions seen ' + q); row(name, exit, 'Stay keeps', kept, kept ? 'still on ' + page.url().replace(BASE, '') : 'left the screen'); continue; }
            row(name, exit, 'question', one && shown, one && shown ? 'one question "Unsaved changes", typed here: ' + typedHow : 'questions seen ' + q + ', dialog visible ' + shown + ', typed here: ' + typedHow + (q === 0 ? ' · NOTHING ASKED, page now ' + page.url().replace(BASE, '') : ''));
            if (shown) { const stay = page.locator('#cb_confirm [data-testid="confirm-cancel"]').first(); await stay.click().catch(() => {}); await page.waitForTimeout(500); }
            const after = await A.read(); const kept = after && before && after.includes(MARK) && (exit === 'back' || page.url() === url0);
            row(name, exit, 'Stay keeps', !!kept, kept ? 'typed text still there, same screen' : 'text/screen changed: ' + String(after).slice(0, 60) + ' @ ' + page.url().replace(BASE, ''));
            await snap(name + '-' + exit + '-stayed');
          } else {
            if (exit === 'reload') { const gone = dialogs === 1; row(name, exit, 'Discard leaves', gone, gone ? 'prompt accepted, screen reloaded' : 'prompts ' + dialogs); continue; }
            if (shown) { const d = page.locator('#cb_confirm [data-testid="confirm-discard"], #cb_confirm [data-testid="confirm-ok"]').first(); await d.click().catch(() => {}); await page.waitForTimeout(1500); }
            const after = await A.read(); const left = page.url() !== url0 || !(after || '').includes(MARK);
            row(name, exit, 'Discard leaves', shown && left, shown && left ? 'left, now ' + page.url().replace(BASE, '') : 'shown ' + shown + ' left ' + left);
            await snap(name + '-' + exit + '-discarded');
          }
        }
      } catch (e) { row(name, exit, 'script', false, 'stopped: ' + String(e.message).split('\n')[0].slice(0, 160)); await snap(name + '-' + exit + '-error'); }
    }
    /* after Save there is no question */
    if (A.save) {
      try {
        await A.open(); dialogs = 0; await A.type(); await A.save(); await page.waitForTimeout(1500);
        await page.evaluate(() => { window.__q = 0; });
        await A.exits_.menu().catch(() => {}); await page.waitForTimeout(1200);
        const q = (await qCount()) + dialogs; await snap(name + '-after-save');
        row(name, 'menu', 'after Save no question', q === 0, q === 0 ? 'left with no question' : 'asked ' + q + ' after Save');
      } catch (e) { row(name, 'menu', 'after Save no question', false, 'stopped: ' + String(e.message).split('\n')[0].slice(0, 160)); }
    }
  }
  if (process.argv.includes('--local-sheet')) for (const f of ['sheet-dialog.js', 'cap-country.js', 'cap-admin.js', 'cap-settings.js']) await page.route(new RegExp('app/' + f.replace('.', '\\.')), (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(__dirname, '..', 'public/app/' + f), 'utf8') })); /* iteration only: try the local helpers on the box's page */
  const go = async (p) => { await page.goto(BASE + p); await quietly(); await page.waitForTimeout(800); };
  const first = (sel) => page.locator(sel).first();
  const read = (sel) => async () => first(sel).inputValue({ timeout: 3000 }).catch(() => '');
  const menuClick = (text) => async () => { await page.locator('a:has-text("' + text + '"), button:has-text("' + text + '")').filter({ visible: true }).first().click({ timeout: 6000 }); };
  let typeN = 0;
  const typeIn = (sel, how) => async () => { const f = first(sel); await f.click(); await f.fill(MARK + (++typeN)); return how; };
  const hashTo = (page0, h) => async () => { await go(page0); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(900); };
  const party = ((await call('POST', '/api/crm/walk-ins/add', shop.token, { phone: '0400000001', name: 'Example Customer One' })).body || {}).party || {};
  const partyId = party.party_id || party.id || '';
  console.log('PARTY ' + partyId);
  const PROBE = process.argv.includes('--probe');
  const dump = async (tag) => { await snap('probe-' + tag); console.log('PROBE ' + tag + ' ' + JSON.stringify(await page.evaluate(() => ({ url: location.hash, inputs: [...document.querySelectorAll('input,textarea,select')].filter((e) => e.offsetParent && e.type !== 'hidden').map((e) => (e.id || e.getAttribute('data-act') || e.getAttribute('data-testid') || e.tagName) + ':' + e.type).slice(0, 16), acts: [...document.querySelectorAll('[data-pu],[data-act]')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-pu') || e.getAttribute('data-act')) + '/' + (e.getAttribute('data-ch') || e.getAttribute('data-v') || '')).slice(0, 14) })))); };

  if (process.argv.includes('--probe-books')) { /* list every accounts.html screen the side menu reaches: its text boxes and testids, to pick the real cell for each unit */
    for (const h of ['#accounts', '#lock', '#yearclose', '#payables', '#receivables', '#daybook', '#ledgers', '#opening', '#bank', '#cheques', '#bills', '#packs']) { await go('/accounts.html'); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(1500); await dump(h.replace(/\W+/g, '_')); const btns = await page.evaluate(() => [...document.querySelectorAll('button,[role=button]')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || (e.innerText || '').trim().slice(0, 24))).slice(0, 30)); console.log('PROBE buttons ' + h + ' ' + JSON.stringify(btns)); }
  }
  if (process.argv.includes('--probe-books2')) { /* the popups and panels the books views open */
    const after = async (h, clickSel, tag) => { await go('/accounts.html'); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(1500); await page.locator(clickSel).first().click({ timeout: 6000 }).catch((e) => console.log('PROBE click fail ' + tag)); await page.waitForTimeout(1500); await dump(tag); const d = await page.evaluate(() => [...document.querySelectorAll('dialog[open],.modal')].map((n) => n.id + '.' + n.className + '|' + (n.getAttribute('data-pop') || '') + '|' + [...n.querySelectorAll('input,textarea,select,button')].filter((e) => e.offsetParent).map((e) => (e.id || e.getAttribute('data-testid') || e.getAttribute('data-act') || e.tagName) + ':' + e.type).slice(0, 18).join(','))); console.log('PROBE dialogs ' + tag + ' ' + JSON.stringify(d)); };
    await after('#opening', '[data-testid=ob-bills-1300]', 'ob_bills'); await after('#opening', '[data-testid=ob-more-go]', 'ob_more');
    await after('#daybook', '[data-testid=db-add]', 'db_add'); await after('#lock', '[data-testid=lk-lock-1]', 'lock1'); await after('#yearclose', '[data-testid=py-close]', 'yclose');
    await after('#payables', '[data-testid=en-door-supplier_bill]', 'door_bill'); await after('#receivables', '[data-testid=en-door-sale_invoice]', 'door_sale');
  }
  if (process.argv.includes('--probe-books3')) { /* lock a month, find its Reopen; the opening bills row */
    await go('/accounts.html'); await page.evaluate(() => { location.hash = '#lock'; }); await page.waitForTimeout(1500);
    await page.locator('[data-testid=lk-lock-1]').first().click({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(700); await page.locator('[data-testid=confirm-ok]').first().click({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(1500);
    console.log('PROBE lock buttons ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button')].filter((e) => e.offsetParent).map((e) => e.getAttribute('data-testid') || (e.innerText || '').trim().slice(0, 20)).filter((x) => /lk-|lock|reopen|open/i.test(x)))));
    await page.locator('[data-testid^=lk-reopen]').first().click({ timeout: 6000 }).catch((e) => console.log('PROBE no reopen')); await page.waitForTimeout(900); await dump('lock_reopen');
    console.log('PROBE dialogs ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((n) => n.id + '|' + (n.getAttribute('data-pop') || '') + '|' + [...n.querySelectorAll('input,textarea,select,button')].filter((e) => e.offsetParent).map((e) => (e.id || e.getAttribute('data-testid')) + ':' + e.type).join(',')))));
    await go('/accounts.html'); await page.evaluate(() => { location.hash = '#opening'; }); await page.waitForTimeout(1500); await page.locator('[data-testid=ob-bills-2100]').first().click({ timeout: 6000 }).catch(() => {}); await page.waitForTimeout(900);
    console.log('PROBE ob buttons ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button,#ob_host button,button')].filter((e) => e.offsetParent && /ob-|bill/i.test(e.getAttribute('data-testid') || e.innerText)).map((e) => e.getAttribute('data-testid') || (e.innerText || '').trim().slice(0, 20)).slice(0, 20))));
  }
  /** a supplier bill on the made-up shop (so Payables has a row to pay), made through the page's own api() the way a person's form would */
  const seedBill = async () => {
    await go('/accounts.html#payables'); let classes = [];
    try { await page.getByTestId('en-door-supplier_bill').click({ timeout: 8000 }); await page.waitForSelector('#bd_account', { timeout: 10000 }); classes = await page.evaluate(() => Array.from(document.querySelectorAll('#bd_account option')).map((o) => o.value).filter(Boolean)); await page.keyboard.press('Escape').catch(() => {}); } catch (_) { /* no door: no class list */ }
    return page.evaluate(async ({ T, classes }) => {
      const out = {};
      try {
        let id = ''; try { const added = await api('supAdd', { body: { name: T.sup } }); const m = (added && (added.supplier || added)) || {}; id = m.supplier_list_id || m.id || m.party_id || ''; out.partyId = m.party_id || ''; out.entity = m.supplier_entity_id || ''; } catch (e) { out.addErr = String((e && (e.detail || e.message)) || e).slice(0, 80); }
        if (!id) { const found = await api('crmParties', { query: { q: T.sup, limit: 4 } }); const p = ((found && (found.parties || found.items || found.rows)) || [])[0] || {}; id = p.supplier_list_id || p.id || p.party_id || ''; out.partyId = p.party_id || out.partyId; }
        const ids = [...new Set([id, out.partyId, out.entity].filter(Boolean))]; out.tried = [];
        for (const pid of ids) for (const cls of (classes.length ? classes.slice(0, 8) : [''])) {
          const b = { event: 'supplier_bill', client_ref: 'cl-bill-' + Date.now() + '-' + out.tried.length, date: new Date().toISOString().slice(0, 10), price_includes_tax: 'true', supplier: pid, supplier_gstin: T.supGstin, lines: [{ name: 'Supplies', qty: 1, unit_price: T.bill, gst_rate: T.rate }] }; if (cls) b.class = cls; // utc-ok: a throwaway bill date on a made-up SIT shop, not a business-day check
          try { await api('booksEventPost', { body: b }); return 'ok ' + String(pid).slice(0, 8) + '/' + (cls || '-'); } catch (e) { out.tried.push(String((e && (e.detail || e.message || e.code)) || JSON.stringify(e)).slice(0, 60)); }
        }
      } catch (e) { out.err = String((e && (e.message || e.detail)) || e).slice(0, 120); }
      return 'err ' + JSON.stringify(out).slice(0, 300);
    }, { T, classes });
  };
  const rows = async (tag) => console.log('PROBE ' + tag + ' ' + JSON.stringify(await page.evaluate(() => ({ url: location.hash, inputs: [...document.querySelectorAll('input,textarea,select')].filter((e) => e.offsetParent && e.type !== 'hidden').map((e) => (e.id || e.getAttribute('data-testid') || e.tagName) + ':' + e.type).slice(0, 14), buttons: [...document.querySelectorAll('button,a[href]')].filter((e) => e.offsetParent).map((e) => e.getAttribute('data-testid') || (e.innerText || '').trim().slice(0, 18)).filter((x) => x && !/^(acc-|shell|bell|avatar|Collapse)/.test(x)).slice(0, 34) }))));
  if (process.argv.includes('--probe-pay')) { console.log('SEED ' + await seedBill()); await go('/accounts.html#payables'); await page.waitForTimeout(2500); await page.reload(); await page.waitForTimeout(5000); console.log('PROBE view ' + JSON.stringify(await page.evaluate(() => ({ h: location.hash, count: (document.querySelector('[data-testid=dues-count]') || {}).innerText, list: ((document.querySelector('[data-testid=dues-list]') || {}).innerText || '').slice(0, 200), empty: ((document.querySelector('[data-testid=cbl-empty-dues]') || {}).innerText || '').slice(0, 200), head: ((document.querySelector('[data-testid=needs-head]') || {}).innerText || '').slice(0, 120) })))); console.log('PROBE paybtns ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('#dues-list button, [data-testid=dues-list] button, [data-testid=dues-list] [data-testid]')].map((e) => e.getAttribute('data-testid') + '|' + (e.innerText || '').trim().slice(0, 12)).slice(0, 20))));
  console.log('PROBE dues ' + JSON.stringify(await page.evaluate(async () => { const o = {}; for (const side of ['supplier', 'customer']) { try { const r = await api('booksDues', { query: { side } }); o[side] = JSON.stringify(r).slice(0, 500); } catch (e) { o[side] = 'err ' + String((e && (e.detail || e.message)) || e).slice(0, 120); } } try { const ev = await api('booksEvents'); const l = (ev && (ev.events || ev.items || ev)) || []; o.events = JSON.stringify(Array.isArray(l) ? l.slice(0, 3) : ev).slice(0, 700); } catch (e) { o.events = 'err ' + String(e && e.message).slice(0, 80); } return o; })));
  console.log('PROBE payrows ' + JSON.stringify(await page.evaluate((nm) => ({ hits: [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && (e.innerText || '').includes(nm.slice(0, 10))).map((e) => e.tagName + '.' + e.className + '|' + (e.closest('[data-testid]') || {getAttribute(){return ''}}).getAttribute('data-testid') + '|' + (e.closest('button,a,[role=button],tr,li') || {tagName:'-'}).tagName).slice(0, 6), tids: [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => !/^(acc-|shell|bell)/.test(t)).slice(0, 40) }), T.sup))); }
  if (process.argv.includes('--probe-rest')) {
    const tids = (re) => page.evaluate((src) => [...document.querySelectorAll('[data-testid]')].filter((e) => e.offsetParent && new RegExp(src, 'i').test(e.getAttribute('data-testid'))).map((e) => e.getAttribute('data-testid') + '/' + (e.innerText || '').trim().slice(0, 12)).slice(0, 30), re.source);
    await go('/accounts.html'); console.log('PROBE accnav ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid^=acc-nav-]')].map((e) => e.getAttribute('data-testid')))));
    await go('/network.html'); await page.waitForTimeout(2500); console.log('PROBE network ' + JSON.stringify(await tids(/nw-|bg-|net/)));
    await go('/app.html'); await page.waitForTimeout(3000); console.log('PROBE app-reg ' + JSON.stringify(await page.evaluate(async () => { try { await openRegister(true); return 'opened'; } catch (e) { return 'err ' + String(e && e.message).slice(0, 80); } }))); await page.waitForTimeout(2000); console.log('PROBE register ' + JSON.stringify(await tids(/rg|reg/)));
    await go('/app.html'); await page.evaluate(() => { location.hash = '#/settings'; }); await page.waitForTimeout(3500); console.log('PROBE app-settings ' + JSON.stringify(await tids(/set|prof|biz|admin|gov|iam/)));
    await go('/crm.html'); await page.evaluate(() => { location.hash = '#/'; }); await page.waitForTimeout(2500); const row = page.locator('[data-testid^=cbl-row-],[data-testid^=crm-row-]').first(); console.log('PROBE crmrows ' + await row.count()); 
  }
  if (process.argv.includes('--probe-rest2')) {
    const tids = (re) => page.evaluate((src) => [...document.querySelectorAll('[data-testid]')].filter((e) => e.offsetParent && new RegExp(src, 'i').test(e.getAttribute('data-testid'))).map((e) => e.getAttribute('data-testid') + '/' + (e.innerText || '').trim().slice(0, 12)).slice(0, 30), re.source);
    console.log('SEED ' + await seedBill());
    await go('/accounts.html'); await page.evaluate(() => { location.hash = '#access'; }); await page.waitForTimeout(3000); console.log('PROBE access ' + JSON.stringify(await tids(/bg-|access|grant/)));
    await page.click('[data-testid=bg-give]').catch((e) => console.log('giveclick ' + e.message.slice(0, 50))); await page.waitForTimeout(1500); console.log('PROBE give ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('input,select,textarea')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + e.type).slice(0, 14))));
    await page.evaluate(() => { location.hash = '#daybook'; }); await page.waitForTimeout(500); await page.reload(); await page.waitForTimeout(3500); console.log('PROBE daybooktext ' + JSON.stringify(await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(300, 900))));
    await page.locator('[data-testid=cbl-view-menu-daybook]').click().catch(() => {}); await page.waitForTimeout(600); console.log('PROBE daybookmenu ' + JSON.stringify(await tids(/day|row|view|cbl-/)));
    await go('/crm.html'); await page.waitForTimeout(2500); const r = page.locator('[data-testid^=cbl-row-]').first(); await r.click().catch(() => {}); await page.waitForTimeout(2000); await page.click('[data-testid=crm-act-call]').catch((e) => console.log('callclick ' + e.message.slice(0, 50))); await page.waitForTimeout(1500); console.log('PROBE call ' + JSON.stringify(await page.evaluate(() => ({ url: location.hash, boxes: [...document.querySelectorAll('input,textarea,select')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + e.type).slice(0, 12) }))));
  }
  if (process.argv.includes('--probe-rest3')) {
    const tids = (re) => page.evaluate((src) => [...document.querySelectorAll('[data-testid]')].filter((e) => e.offsetParent && new RegExp(src, 'i').test(e.getAttribute('data-testid'))).map((e) => e.getAttribute('data-testid') + '/' + (e.innerText || '').trim().slice(0, 12)).slice(0, 30), re.source);
    console.log('SEED ' + await seedBill());
    await go('/accounts.html'); await page.evaluate(() => { location.hash = '#access'; }); await page.waitForTimeout(3000); await page.click('[data-testid=bg-give]'); await page.waitForTimeout(3500); console.log('PROBE give2 ' + JSON.stringify(await tids(/bg-/))); console.log('PROBE give2in ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main input, main select, main textarea, dialog[open] input, dialog[open] select')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + e.type).slice(0, 14))));
    await page.click('[data-testid=bg-invite]').catch((e) => console.log('inviteclick ' + e.message.slice(0, 40))); await page.waitForTimeout(2500); console.log('PROBE invite ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('input, select, textarea')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + e.type).slice(0, 14))));
    await go('/accounts.html'); await page.evaluate(() => { location.hash = '#daybook'; }); await page.waitForTimeout(3500); const dr = page.locator('main [data-testid^=cbl-row], main tr, main [data-row]').filter({ hasText: /Bill from supplier/ }).first(); console.log('PROBE dbrow ' + await dr.count()); await dr.click().catch((e) => console.log('dbclick ' + e.message.slice(0, 50))); await page.waitForTimeout(2000); console.log('PROBE dbopen ' + JSON.stringify(await tids(/en-|rev|entry|sheet/)));
  }
  if (process.argv.includes('--probe-conn')) {
    page.on('pageerror', (e) => console.log('PAGEERR ' + String(e.message).slice(0, 160) + ' | ' + String(e.stack || '').split('\n').slice(1, 3).join(' ').slice(0, 200)));
    for (const seq of [['#/connectors', '#/account'], ['#/country', '#/connectors', '#/account'], ['#/shop', '#/connectors', '#/account']]) {
      await go('/settings.html'); await page.waitForTimeout(1500);
      for (const h of seq) { await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(1800); console.log('PROBE ' + seq.join('>') + ' at ' + h + ' q=' + await page.evaluate(() => !!document.querySelector('#cb_confirm'))); }
    }
  }
  if (process.argv.includes('--probe-slice')) {
    const tids = (re) => page.evaluate((src) => [...document.querySelectorAll('[data-testid],[data-act]')].filter((e) => e.offsetParent && new RegExp(src, 'i').test((e.getAttribute('data-testid') || '') + ' ' + (e.getAttribute('data-act') || ''))).map((e) => (e.getAttribute('data-testid') || '') + '/' + (e.innerText || '').trim().slice(0, 12)).slice(0, 40), re.source);
    console.log('SEED ' + await seedBill());
    await go('/accounts.html'); console.log('PROBE nav ' + JSON.stringify(await tids(/acc-nav|nav-/)));
    await page.evaluate(() => { location.hash = '#daybook'; }); await page.waitForTimeout(3000); console.log('PROBE daybook ' + JSON.stringify(await tids(/row|rev|en-|day/)));
    const r1 = page.locator('[data-testid^=cbl-row-],[data-testid^=day-],[data-testid^=db-]').first(); if (await r1.count()) { await r1.click().catch(() => {}); await page.waitForTimeout(1500); console.log('PROBE daybook-open ' + JSON.stringify(await tids(/rev|en-|sheet|act/))); }
    await go('/settings.html'); await page.evaluate(() => { location.hash = '#/policy'; }); await page.waitForTimeout(3000); console.log('PROBE policy ' + JSON.stringify(await tids(/pol|row|edit|sx-/)));
    await page.evaluate(() => { location.hash = '#/country'; }); await page.waitForTimeout(2500); console.log('PROBE country ' + JSON.stringify(await tids(/tax|cs-|edit|row/)));
    await page.locator('[data-testid*=tax]:visible button, button[data-testid*=tax]:visible, [data-testid=cs-edit-tax]').first().click({ timeout: 4000 }).catch((e) => console.log('taxclick ' + e.message.slice(0, 50))); await page.waitForTimeout(1200); console.log('PROBE country2 ' + JSON.stringify(await tids(/tax|since|cs-/)));
  }
  if (process.argv.includes('--probe-fin')) {
    console.log('SEED ' + await seedBill()); await go('/finance.html'); await page.evaluate(() => { location.hash = '#/payables'; }); await page.waitForTimeout(4000);
    console.log('PROBE fin ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')).filter((t) => /fp-|pay|row|fin-/.test(t)).slice(0, 40))));
    const r = page.locator('[data-testid^=fp-row-]').first(); if (await r.count()) { await r.click().catch(() => {}); await page.waitForTimeout(2500); console.log('PROBE finopen ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid^=fp-]')].map((e) => e.getAttribute('data-testid') + ':' + !!e.offsetParent).slice(0, 20)))); }
  }
  if (process.argv.includes('--probe-hold')) {
    console.log('SEED ' + await seedBill()); await page.reload(); await page.waitForTimeout(4000);
    console.log('PROBE holdapi ' + JSON.stringify(await page.evaluate(async () => { const o = {}; try { const d = await api('booksDues', { query: { side: 'supplier' } }); const p = (d.parties || [])[0] || {}; o.party = p.party_id; o.payable = JSON.stringify(p.payable || null).slice(0, 500); o.keys = Object.keys(p).join(','); const r = await api('booksPayPreview', { body: { party_id: p.party_id, direction: 'out', amount_minor: 1, currency: d.currency, allocate: 'none' } }); o.preview = JSON.stringify(r).slice(0, 600); } catch (e) { o.err = String((e && (e.detail || e.message)) || e).slice(0, 160); } return o; })));
    const rowSel = '[data-testid=dues-list] [data-testid^="dues-"]:not([data-testid^="dues-pay-"]):not([data-testid^="dues-next-"]):not([data-testid="dues-count"]):not([data-testid="dues-side-pay"])'; console.log('PROBE rows ' + JSON.stringify(await page.evaluate((q) => [...document.querySelectorAll(q)].map((e) => e.getAttribute('data-testid') + ':' + e.tagName + ':' + (e.innerText || '').replace(/\\s+/g, ' ').slice(0, 40)), rowSel))); await page.locator(rowSel).first().click().catch((e) => console.log('rowclick ' + e.message.slice(0, 60))); await page.waitForTimeout(2500); console.log('PROBE after ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid^=dues-next-] *[data-testid], [data-testid^=dues-next-] button')].map((e) => e.getAttribute('data-testid') + '|' + (e.innerText || '').trim().slice(0, 14)).slice(0, 25))));
    for (const t of ['bills-tab-all', 'bills-tab-open', 'bills-tab-needs']) { await page.click('[data-testid=' + t + ']').catch(() => {}); await page.waitForTimeout(900); console.log('PROBE holdtab ' + t + ' ' + JSON.stringify(await page.evaluate(() => ({ fp: [...document.querySelectorAll('[data-testid^=fp-]')].map((e) => e.getAttribute('data-testid') + ':' + !!e.offsetParent).slice(0, 6), next: ((document.querySelector('[data-testid^=dues-next-]') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 300) })))); }
  }
  if (process.argv.includes('--probe-next')) {
    const tids = (re) => page.evaluate((src) => [...document.querySelectorAll('[data-testid],[data-act]')].filter((e) => e.offsetParent && new RegExp(src).test((e.getAttribute('data-testid') || '') + ' ' + (e.getAttribute('data-act') || ''))).map((e) => (e.getAttribute('data-testid') || '') + '/' + (e.getAttribute('data-act') || '') + '/' + (e.innerText || '').trim().slice(0, 14)).slice(0, 40), re.source);
    await go('/accounts.html#todo'); await page.evaluate(() => { location.hash = 'opening'; }); await page.waitForTimeout(2500);
    console.log('PROBE open0 ' + JSON.stringify(await tids(/^ob|ob-|^ob_/)));
    await page.fill('#ob_dr_0', '1000').catch((e) => console.log('fill ' + e.message.slice(0, 60))); await page.waitForTimeout(2500);
    console.log('PROBE open1 ' + JSON.stringify(await tids(/ob-|balance|new/i)));
    console.log('SEED ' + await seedBill()); await go('/accounts.html'); await page.evaluate(() => { location.hash = '#payables'; }); await page.waitForTimeout(3000);
    await page.locator('[data-testid=dues-list] button:text-is("Pay")').first().click({ timeout: 8000 }).catch(() => {}); await page.waitForTimeout(1500);
    console.log('PROBE pay ' + JSON.stringify(await tids(/fp-|pay|hold|note/i)));
    await go('/accounts.html#bank'); await page.waitForTimeout(2500); console.log('PROBE bankhome ' + JSON.stringify(await tids(/bank-home|reopen|bank-stmts|bank-sign/i)));
  }
  if (process.argv.includes('--probe-areas')) {
    console.log('SEED ' + await seedBill()); await go('/accounts.html#payables'); await rows('payables'); await page.locator('[data-testid^=cbl-row-]').first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(800); await rows('payables-row');
    for (const h of ['#/connectors', '#/account', '#/identity', '#/print', '#/plan']) { await go('/settings.html'); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(1500); await rows('settings' + h); }
    for (const h of []) { await go('/crm.html'); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(1500); await rows('crm' + h); }
  }
  if (PROBE) { await go('/crm.html'); await page.evaluate((id) => { location.hash = '#/party/' + id; }, partyId); await page.waitForTimeout(2500); console.log('PROBE crm ' + JSON.stringify(await page.evaluate(() => ({ pu: [...document.querySelectorAll('[data-pu]')].map((e) => e.getAttribute('data-pu') + '/' + e.getAttribute('data-v') + '/' + e.getAttribute('data-ch') + '/' + !!e.offsetParent), heads: [...document.querySelectorAll('h2,h3,summary,[data-testid*=section]')].map((e) => (e.innerText || '').trim().slice(0, 30)).slice(0, 20) })))); await page.locator('text=More').first().click().catch(() => {}); await page.waitForTimeout(800); console.log('PROBE crm-more ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button,a')].filter((e) => e.offsetParent).map((e) => (e.innerText || '').trim().slice(0, 24)).filter(Boolean).slice(0, 40)))); await snap('probe-crm'); }
  /* books: the opening-balances grid (accounts.html#opening) */
  const OPEN = 'main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([disabled]):not([type=search])';
  await area('books-opening', {
    open: hashTo('/accounts.html#todo', 'opening'), type: typeIn('#ob_dr_0', 'opening grid, first debit box'), read: read('#ob_dr_0'),
    exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Shop ledgers') },
  });
  /* batch 4: the Balance press and the removed bill of the opening grid */
  await area('books-opening-balance', {
    open: async () => { await hashTo('/accounts.html#todo', 'opening')(); await page.waitForSelector('#ob_dr_0', { timeout: 15000 }); await page.fill('#ob_dr_0', '1000'); await page.waitForSelector('[data-testid=ob-balance]', { timeout: 15000 }); await page.click('[data-testid=ob-balance]'); await page.waitForTimeout(1500); },
    type: typeIn('#ob_dr_0', 'opening grid, first debit box (after Balance with the owner capital)'), read: read('#ob_dr_0'),
    exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Shop ledgers') },
  });
  await area('books-opening-bill', {
    open: async () => { await hashTo('/accounts.html#todo', 'opening')(); await page.waitForSelector('[data-testid=ob-bills-2100]', { timeout: 15000 }); await page.click('[data-testid=ob-bills-2100]'); await page.waitForSelector('[data-testid=ob_badd_3]', { timeout: 10000 }); await page.click('[data-testid=ob_badd_3]'); await page.click('[data-testid=ob_badd_3]'); await page.waitForSelector('[data-testid=ob_bn_3_1]', { timeout: 8000 }); },
    type: async () => { await page.fill('[data-testid=ob_bn_3_1]', MARK + (++typeN)); await page.press('[data-testid=ob_bn_3_1]', 'Tab'); await page.click('[data-testid=ob_bx_3_0]'); await page.waitForSelector('[data-testid=ob_bn_3_0]', { timeout: 8000 }); return 'opening grid, a bill number typed, then the first bill removed'; },
    read: read('[data-testid=ob_bn_3_0]'), exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Shop ledgers') },
  });
  /* books batch 1 (UNS-PROVEN): Shop ledgers add-account name, the Dr/Cr switch of an opening row, the entry sheet (one cell for its dialog kind) */
  await area('books-accounts', {
    open: hashTo('/accounts.html#todo', '#accounts'), type: typeIn('#ac_name', 'Shop ledgers, new account name box'), read: read('#ac_name'),
    exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Opening balances') },
  });
  await area('books-opening-switch', {
    open: async () => { await page.setViewportSize({ width: 390, height: 800 }); await hashTo('/accounts.html#todo', '#opening')(); },
    type: async () => { const s = first('select[data-testid^=ob-sw-]'); const cur = await s.inputValue(); await s.focus(); for (let k = 0; k < 3 && (await s.inputValue()) === cur; k++) await page.keyboard.press('ArrowDown'); return 'opening grid, first Dr/Cr switch (chosen with the keyboard)'; },
    read: async () => { const v = await first('select[data-testid^=ob-sw-]').inputValue({ timeout: 3000 }).catch(() => ''); return v ? MARK + v : ''; },
    exits: ['menu', 'back', 'reload'], exits_: { menu: async () => { await page.evaluate(() => { const a = [...document.querySelectorAll('a,button')].find((n) => /Shop ledgers/.test(n.innerText || '')); if (a) a.click(); }); } }, /* the phone layout hides the side menu behind a toggle: the link is pressed in the page */
  });
  await page.setViewportSize({ width: 1200, height: 800 }).catch(() => {});
  await area('books-entry-sheet', {
    open: async () => { await go('/accounts.html#todo'); await page.evaluate(() => { location.hash = '#daybook'; }); await page.waitForTimeout(1200); await page.locator('[data-testid=db-add]').first().click({ timeout: 8000 }); await page.waitForTimeout(700); await page.evaluate(() => { const list = document.querySelector('[data-testid=enx-kind]'); if (list) list.click(); const b = document.querySelector('[data-testid=enx-kind-expense]'); if (b) b.click(); }); /* "+ Entry" opens two lines at once; the kind is chosen from the dropdown */ await page.waitForTimeout(900); },
    type: async () => { const s = first('#entrysheet select'); const cur = await s.inputValue(); await s.focus(); for (let k = 0; k < 4 && (await s.inputValue()) === cur; k++) await page.keyboard.press('ArrowDown'); return 'the entry sheet, first choice box (chosen with the keyboard)'; },
    read: async () => { const v = await first('#entrysheet select').inputValue({ timeout: 3000 }).catch(() => ''); return v ? MARK + v : ''; },
    exits: ['back', 'reload'], exits_: {},
  });
  /* books batch 2: the month lock's "Open again" reason (the one reason dialog, POP092: month Open again, Reopen month, Reopen year share it) */
  const REASON = 'dialog[open] textarea, dialog[open] input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled])';
  await area('books-lock-reopen', {
    open: async () => { await go('/accounts.html#todo'); await page.evaluate(() => { location.hash = '#lock'; }); await page.waitForTimeout(1500); if (await page.locator('[data-testid=lk-lock-1]').count()) { await page.locator('[data-testid=lk-lock-1]').first().click({ timeout: 6000 }); await page.waitForTimeout(700); await page.locator('[data-testid=confirm-ok]').first().click({ timeout: 6000 }); await page.waitForTimeout(1500); } await page.locator('[data-testid=lk-unlock-1]').first().click({ timeout: 8000 }); await page.waitForTimeout(900); },
    type: typeIn(REASON, 'the month-lock Open again reason box'), read: read(REASON),
    exits: ['back', 'reload'], exits_: {},
  });
  /* batch 3: the rest of settings, country, CRM popups and the Payables pay sheet. A popup cell: open a page, press the opener, type in the first box of the dialog (Back and reload) */
  const POPBOX = 'dialog[open] textarea, dialog[open] input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled]):not([type=search])';
  const popup = async (name, pageUrl, hash, opener) => area(name, { open: async () => { await go(pageUrl); await page.evaluate((x) => { location.hash = x; }, hash); await page.waitForTimeout(1300); await page.locator(opener).first().click({ timeout: 8000 }).catch(async (e) => { console.log('DIAG opener ' + name + ' ' + JSON.stringify(await page.evaluate(() => ({ rows: [...document.querySelectorAll('[data-testid]')].map((n) => n.getAttribute('data-testid')).filter((t) => /fp-|cbl-row|pay|row/i.test(t)).slice(0, 30), text: document.body.innerText.slice(0, 200).replace(/\s+/g, ' ') })))); throw e; }); await page.waitForTimeout(900); }, type: typeIn(POPBOX, name + ' popup, first box'), read: read(POPBOX), exits: ['back', 'reload'], exits_: {} });
  const keyChoose = (sel, how) => async () => { const s = first(sel); const cur = await s.inputValue(); await s.focus(); for (let k = 0; k < 4 && (await s.inputValue()) === cur; k++) await page.keyboard.press('ArrowDown'); return how + ' (chosen with the keyboard)'; };
  const navTid = (tid) => async () => { await page.locator('[data-testid=' + tid + ']').first().click({ timeout: 6000 }); };
  await area('settings-counters', { open: hashTo('/settings.html#/country', '#/counters'), type: typeIn('#sx_ctr_name', 'Counters, name box'), read: read('#sx_ctr_name'), exits: ['menu', 'back', 'reload'], exits_: { menu: navTid('skel-nav-print') } });
  await area('settings-keys', { open: hashTo('/settings.html#/country', '#/account'), type: typeIn('#sx_key_name', 'Account, new key name box'), read: read('#sx_key_name'), exits: ['menu', 'back', 'reload'], exits_: { menu: navTid('skel-nav-print') } });
  /* country: the selects carry a data-testid (cs-supplies, cs-ask-*), no id. A keyboard choice closes its row with the answer, so the proof reads the rows' text; the page is reached from another section so Back has an in-app step to return to */
  const COUNTRY_SEL = { 'country-supplies': '[data-testid=cs-supplies]', 'country-ask': 'select[data-testid^=cs-ask-]' };
  const countryRows = () => page.evaluate(() => { const r = document.querySelector('[data-testid=cs-rows]'); return r ? r.innerText.replace(/\s+/g, ' ').slice(0, 400) : 'none'; });
  const countryOpen = async () => { await go('/settings.html'); await page.waitForTimeout(1500); await page.evaluate(() => { location.hash = '#/print'; }); await page.waitForTimeout(1200); await page.evaluate(() => { location.hash = '#/country'; }); await page.waitForSelector('[data-testid=cs-supplies]', { state: 'visible', timeout: 20000 }); await page.waitForTimeout(800); };
  const countryCell = (name) => { const sel = COUNTRY_SEL[name]; return { open: countryOpen, type: async () => { await page.focus(sel); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(800); return name + ' chosen with the keyboard (the row then closes with the answer)'; }, read: async () => MARK + (await countryRows()), exits: ['menu', 'back', 'reload'], exits_: { menu: navTid('skel-nav-print') } }; };
  await area('country-supplies', countryCell('country-supplies'));
  await area('country-ask', countryCell('country-ask'));
  /* the tax row of Country: the pencil opens the registration number box */
  const TAXBOX = '[data-testid=cs-row-tax] input:not([type=hidden]):not([type=checkbox]):not([type=radio])';
  await area('country-tax', { open: async () => { await countryOpen(); await page.click('[data-testid=cs-change-tax]'); await page.waitForSelector(TAXBOX, { timeout: 8000 }).catch(async (e) => { console.log('DIAG tax ' + JSON.stringify(await page.evaluate(() => (document.querySelector('[data-testid=cs-row-tax]') || { outerHTML: 'none' }).outerHTML.slice(0, 500)))); throw e; }); }, type: typeIn(TAXBOX, 'Country, the tax number box'), read: read(TAXBOX), exits: ['menu', 'back', 'reload'], exits_: { menu: navTid('skel-nav-print') } });
  /* batch 7 (UNS-REAL-9 check): the tax "Registered since" date; committing it closes the row, so the value is read from the screen's own state (CSU.edit), not from a field that is no longer drawn */
  await area('country-since', { open: async () => { await countryOpen(); await page.click('[data-testid=cs-change-tax]').catch(() => {}); await page.waitForSelector('#cs-tax-registered-on', { timeout: 8000 }); }, type: async () => { await page.locator('#cs-tax-registered-on').fill('2025-07-01'); await page.waitForTimeout(600); console.log('DIAG since ' + JSON.stringify(await page.evaluate(() => ({ edit: window.CSU && CSU.edit && CSU.edit.registeredOn, touched: window.CSU && CSU.touched, field: !!document.querySelector('#cs-tax-registered-on'), dirty: window.CBUnsaved && CBUnsaved.isDirty() })))); return 'Country, the registered-since date'; }, read: async () => ((await page.evaluate(() => { const f = document.querySelector('#cs-tax-registered-on'); return (f && f.value) || (window.CSU && CSU.edit && CSU.edit.registeredOn) || ''; }).catch(() => '')) === '2025-07-01' ? MARK + '-since' : ''), save: async () => { await page.locator('[data-testid=cs-save]').click({ timeout: 6000 }); }, exits: ['menu', 'back', 'reload'], exits_: { menu: navTid('skel-nav-print') } });
  /* Settings > Policy: a row opens to its own editor */
  const POLBOX = '[data-testid=sx-pol-list] textarea:visible, [data-testid=sx-pol-list] input:visible:not([type=search]):not([type=checkbox]):not([type=radio]):not([type=hidden])';
  await area('settings-policy', { open: async () => { await go('/settings.html'); await page.waitForTimeout(1200); await page.evaluate(() => { location.hash = '#/print'; }); await page.waitForTimeout(900); await page.evaluate(() => { location.hash = '#/policy'; }); await page.waitForSelector('[data-testid=sx-pol-default_tax_rate_bp]', { timeout: 15000 }); await page.click('[data-testid=sx-pol-default_tax_rate_bp]'); await page.waitForTimeout(1200); console.log('DIAG policy ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid=sx-pol-list] input, [data-testid=sx-pol-list] select, [data-testid=sx-pol-list] textarea, [data-testid=sx-pol-list] button')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.tagName) + ':' + e.type).slice(0, 14)))); await page.waitForSelector(POLBOX, { timeout: 8000 }); }, type: async () => { await first(POLBOX).click(); await first(POLBOX).fill('17'); return 'Policy, the first (number) box of an opened row'; }, read: async () => MARK + (await first(POLBOX).inputValue({ timeout: 3000 }).catch(() => '')), exits: ['menu', 'back', 'reload'], exits_: { menu: navTid('skel-nav-print') } });
  await popup('crm-add-popup', '/crm.html', '#/', '[data-testid=crm-add]');
  await popup('crm-lead-popup', '/crm.html', '#/leads', '[data-testid=crm-lead-add]');
  await popup('crm-group-popup', '/crm.html', '#/groups', '[data-testid=crm-grp-add]');
  await popup('crm-followup-popup', '/crm.html', '#/followups', '[data-testid=crm-fu-add]');
  
  /* payOpen: a supplier bill made through the page's own api() so Payables has a row to pay; the page is loaded fresh AFTER the seed (a page loaded before it keeps its old empty list) */
  console.log('SEED ' + await seedBill());
  await popup('payables-pay-sheet', '/accounts.html', '#payables', '[data-testid=dues-list] button:text-is("Pay")');
  /* enReverse: the Day book entry's Reverse asks in a Confirm with a Reason box (the seeded supplier bill is the entry) */
  await area('books-reverse', { open: async () => { await go('/accounts.html'); await page.evaluate(() => { location.hash = '#daybook'; }); const row = page.locator('main [data-testid^=cbl-row], main tr, main [data-row]').filter({ hasText: /Bill from supplier/ }).first(); await row.waitFor({ timeout: 20000 }); await row.click(); await page.click('[data-testid=db-reverse]', { timeout: 10000 }); await page.waitForSelector('#en_reason', { timeout: 8000 }); }, type: typeIn('#en_reason', 'the Reverse reason box'), read: read('#en_reason'), exits: ['back', 'reload'], exits_: {}, typedHold: true });
  /* fpHold (Finance > Payables, finance.html): the supplier row opens to its bills, each with Hold this bill / Note a difference; Hold asks in a Confirm with a note box */
  const HOLDBOX = '#cb_confirm textarea, #cb_confirm input:not([type=hidden]):not([type=checkbox]):not([type=radio]), dialog[open] textarea';
  await area('payables-hold', { open: async () => { await go('/finance.html'); await page.evaluate(() => { location.hash = '#/payables'; }); await page.waitForSelector('[data-testid^=fp-row-]', { timeout: 15000 }); await page.locator('[data-testid^=fp-row-]').first().click(); await page.locator('[data-testid^=fp-hold-]:visible').first().click({ timeout: 10000 }); await page.waitForSelector(HOLDBOX, { timeout: 8000 }).catch(async (e) => { console.log('DIAG hold ' + JSON.stringify(await page.evaluate(() => ({ dlg: [...document.querySelectorAll('dialog[open]')].map((d) => d.id + ':' + d.innerText.replace(/\\s+/g, ' ').slice(0, 160) + ':' + [...d.querySelectorAll('input,textarea,select')].map((x) => x.tagName + x.type).join(',')) })))); throw e; }); }, type: typeIn(HOLDBOX, 'the Hold this bill note box'), read: read(HOLDBOX), exits: ['back', 'reload'], exits_: {}, typedHold: true });
  /* settings: Profile, the Your business section */
  await area('settings-profile', {
    open: hashTo('/settings.html#/country', '#/shop'), type: typeIn('#pf_shopname', 'Your business, shop name box'), read: read('#pf_shopname'),
    exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Counters') },
  });
  /* CRM: the consent ask on a customer page */
  await area('crm-consent', {
    open: async () => { await go('/crm.html'); await page.evaluate((id) => { location.hash = '#/party/' + id; }, partyId); await page.waitForTimeout(1500); await page.locator('summary:has-text("Consent"), h2:has-text("Consent"), h3:has-text("Consent"), [role=button]:has-text("Consent")').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500); const mk = page.locator('[data-pu="marketing"][data-v="1"][data-ch="email"]').first(); await mk.scrollIntoViewIfNeeded().catch(() => {}); await mk.click({ timeout: 8000 }); await page.waitForSelector('#crm_consent_note', { timeout: 8000 }); },
    type: typeIn('#crm_consent_note', 'consent reason box'), read: read('#crm_consent_note'), save: async () => { await page.locator('[data-testid=crm-consent-note-save]').click({ timeout: 6000 }); },
    exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Follow-ups') },
  });
  /* finance: the side menu with typed work held on another screen (Terms) */
  await area('finance-terms', {
    open: hashTo('/finance.html#/cash', '#/terms'), type: typeIn('#fts_days', 'Terms, days box'), read: read('#fts_days'),
    exits: ['menu', 'back', 'reload'], exits_: { menu: async () => { await page.locator('[data-testid="fin-nav-cash"]').click({ timeout: 6000 }); } },
  });
  if (!ONLY || ['bank-line-note', 'bank-note-popup', 'bank-add-sheet'].some((n) => ONLY.split(',').includes(n))) {   /* bank: a 5-line statement, then what the open line offers */
    const d0 = new Intl.DateTimeFormat('en-GB', { timeZone: T.tz, day: '2-digit', month: '2-digit', year: 'numeric' }).format(now());
    const rows = [['EXAMPLE CATERING', '', 1100], ['PAYMENT BY AUTHORITY TO EXAMPLE PROPERTY RENT', 1650, ''], ['ACCOUNT SERVICING FEE', T.fee, ''], ['CREDIT INTEREST', '', 12.5], ['EXAMPLE CUSTOMER INV3001', '', T.inv]]; let bal = 5000;
    const csv = 'Bank Account,Date,Description,Debit Amount,Credit Amount,Balance,Categories,Serial\n' + rows.map((r) => { bal += (r[2] || 0) - (r[1] || 0); return T.acct + ',' + d0 + ',' + r[0] + ',' + r[1] + ',' + r[2] + ',' + bal.toFixed(2) + ',OTHER,'; }).join('\n') + '\n';
    const f = path.join(os.tmpdir(), 'leave-statement.csv'); fs.writeFileSync(f, csv);
    const uploadStmt = async () => {
    await go('/accounts.html#bank'); { const add = page.getByTestId('bank-stmts-add'); if (await add.count()) await add.click().catch(() => {}); } await page.waitForSelector('[data-testid=bank-file]', { state: 'attached', timeout: 20000 }).catch(() => {});
    await page.setInputFiles('[data-testid=bank-file]', f).catch((e) => console.log('upload ' + e.message.slice(0, 80))); await quietly();
    if (await page.locator('[data-testid=bank-currency]').isVisible().catch(() => false)) { await page.fill('[data-testid=bank-currency]', T.cur); await page.click('[data-testid=bank-currency-go]'); await quietly(); }
    await page.waitForTimeout(2500);
    };
    const feeRow = () => page.locator('[data-testid^=bank-row-]').filter({ hasText: /SERVICING|FEE/i }).filter({ hasNotText: /CATERING/i }).first();
    const NOTEBOX = 'textarea:visible, input:visible:not([type=search]):not([type=checkbox]):not([type=file]):not([type=hidden])';
    if (PROBE) { await go('/accounts.html#todo'); await uploadStmt(); const al = page.locator('button:visible, a:visible').filter({ hasText: /^\s*(See )?[Aa]ll( \d+)? lines/ }).first(); await al.waitFor({ timeout: 12000 }).catch(() => {}); await al.click().catch(() => {}); await quietly();
      for (const re of [/PROPERTY RENT/]) { const r = page.locator('[data-testid^=bank-row-]').filter({ hasText: re }).first(); const c = r.locator('[data-caret]').first(); if (await c.count()) await c.click(); else await r.click(); await page.waitForTimeout(1200);
        console.log('PROBE bank ' + re + ' ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('button,select,input,textarea')].filter((e) => e.offsetParent && !/^(Collapse|Home)$/.test((e.innerText || '').trim())).map((e) => e.tagName[0] + ':' + (e.getAttribute('data-act') || (e.innerText || e.id || '').trim().slice(0, 22))).slice(0, 60)))); await snap('probe-bank-rent'); await page.locator('[data-act=flowmore]:visible').first().click().catch(() => {}); await page.waitForTimeout(900); console.log('PROBE bank-more ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-act],select,input,textarea')].filter((e) => e.offsetParent).map((e) => e.tagName[0] + ':' + (e.getAttribute('data-act') || e.id) + ':' + (e.innerText || '').trim().slice(0, 18)).slice(-14)))); await snap('probe-bank-more'); const fo = page.locator('[data-act=flowown]:visible').first(); if (await fo.count()) { await fo.click().catch(() => {}); await page.waitForTimeout(900); console.log('PROBE bank-own ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-act],select,input,textarea')].filter((e) => e.offsetParent).map((e) => e.tagName[0] + ':' + (e.getAttribute('data-act') || e.id) + ':' + (e.innerText || '').trim().slice(0, 18)).slice(-14)))); await snap('probe-bank-own'); } } }
    await area('bank-line-note', {
      open: async () => {
        await go('/accounts.html#todo'); await uploadStmt();
        const all2 = page.locator('button:visible, a:visible').filter({ hasText: /^\s*(See )?[Aa]ll( \d+)? lines/ }).first(); await all2.waitFor({ timeout: 12000 }).catch(() => {}); if (await all2.count()) { await all2.click().catch(() => {}); await quietly(); }
        const fr = page.locator('[data-testid^=bank-row-]').filter({ hasText: /PROPERTY RENT/ }).first(); await fr.waitFor({ timeout: 15000 }); const cr = fr.locator('[data-caret]').first(); if (await cr.count()) await cr.click(); else await fr.click(); await page.waitForTimeout(1200);
        await page.locator('[data-act=flowmore]:visible').first().click({ timeout: 8000 }); await page.waitForTimeout(700); await page.locator('[data-act=flowown]:visible').first().click({ timeout: 8000 }); await page.locator('select[data-act=acct]:visible').first().waitFor({ timeout: 8000 });
      },
      type: async () => { const s = page.locator('select[data-act=acct]:visible').first(); const v = await s.locator('option').evaluateAll((o) => o.map((x) => x.value).filter(Boolean)); const cur = await s.inputValue(); await s.focus(); for (let k = 0; k < v.length + 1 && (await s.inputValue()) === cur; k++) await page.keyboard.press('ArrowDown'); /* a person's choice: the keys give TRUSTED input/change events; selectOption dispatches untrusted ones that CBUnsaved rightly ignores (UNS-REAL-3 first looked like a gap for that reason) */ return 'the line account box (an account chosen, Use this account not pressed)'; }, read: async () => { const s = page.locator('select[data-act=acct]:visible').first(); const val = await s.inputValue({ timeout: 3000 }).catch(() => ''); return val ? MARK + val : ''; },
      exits: ['menu', 'back', 'reload'], exits_: { menu: menuClick('Trial balance') },
    });
    await area('bank-note-popup', {
      open: async () => {
        await go('/accounts.html#todo'); await uploadStmt();
        const al = page.locator('button:visible, a:visible').filter({ hasText: /^\s*(See )?[Aa]ll( \d+)? lines/ }).first(); await al.waitFor({ timeout: 12000 }).catch(() => {}); if (await al.count()) { await al.click().catch(() => {}); await quietly(); }
        const fr = feeRow(); await fr.waitFor({ timeout: 15000 }); const cr = fr.locator('[data-caret]').first(); if (await cr.count()) await cr.click(); else await fr.click(); await page.waitForTimeout(1200);
        await page.locator('[data-act=note]:visible').first().click({ timeout: 8000 }); await page.waitForSelector('textarea:visible', { timeout: 8000 });
      },
      type: typeIn('textarea:visible', 'the line Note popup box'), read: read('textarea:visible'),
      exits: ['back', 'reload'], exits_: {},
    });
    await area('bank-add-sheet', {
      open: async () => {
        await go('/accounts.html#todo'); await uploadStmt();
        const al = page.locator('button:visible, a:visible').filter({ hasText: /^\s*(See )?[Aa]ll( \d+)? lines/ }).first(); await al.waitFor({ timeout: 12000 }).catch(() => {}); if (await al.count()) { await al.click().catch(() => {}); await quietly(); }
        const fr = feeRow(); await fr.waitFor({ timeout: 15000 }); const cr = fr.locator('[data-caret]').first(); if (await cr.count()) await cr.click(); else await fr.click(); await page.waitForTimeout(1200);
        await page.locator('[data-testid=bank-add]:visible').first().click({ timeout: 8000 }); await page.waitForSelector('dialog[open] select', { timeout: 10000 });
      },
      type: async () => { const s = page.locator('dialog[open] select').first(); await s.focus(); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(800); return 'the Add missing sheet, GST kind select (chosen with the keyboard; the sheet suggests the last kind, so Up)'; },
      read: async () => MARK + (await page.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.innerText.replace(/\\s+/g, ' ').slice(0, 300) : 'none'; })),
      exits: ['back', 'reload'], exits_: {},
    });
  }

  /* batch 5: the books-access forms (a firm must be the shop's parent: made through the same public routes firm-door.cjs uses: the firm asks, the shop approves) and a party opened by its address */
  if (!ONLY || ['grants-give', 'grants-invite', 'crm-call'].some((n) => ONLY.split(',').includes(n))) {
    const firmH = 'leavefirm-' + hhmm, firmMail = firmH + '@test.chitbridge';
    await call('POST', '/api/entities/register', null, { email: firmMail, user_id: firmH, display_name: 'Leave Advisers (test)', context: { country: 'AU', currency_code: T.cur, timezone: T.tz } });
    await call('POST', '/api/signin/ask', null, { email: firmMail, mode: 'login' });
    const fv = await call('POST', '/api/signin/verify', null, { email: firmMail, mode: 'login', otp: code() }); const ftoken = fv.body && fv.body.token;
    const meShop = ((await call('GET', '/api/entities/me', shop.token)).body || {}).entity || {};
    const edge = ftoken ? await call('POST', '/api/network/connections', ftoken, { childBridgeId: meShop.bridge_id, type: 'agency' }) : { status: 0, body: null };
    const edgeId = edge.body && (edge.body.id || (edge.body.edge && edge.body.edge.id));
    const ap = edgeId ? await call('POST', '/api/network/connections/' + edgeId + '/approve', shop.token, {}) : { status: 0 };
    console.log('SETUP firm ' + fv.status + ' edge ' + edge.status + ' approve ' + ap.status);
    const FORMBOX = 'main input:visible:not([type=search]):not([type=checkbox]):not([type=radio]):not([type=hidden]), main textarea:visible, dialog[open] input:visible:not([type=checkbox]):not([type=radio]):not([type=hidden]), dialog[open] textarea:visible';
    const diagForm = async (tag) => console.log('DIAG ' + tag + ' ' + JSON.stringify(await page.evaluate(() => ({ bg: [...document.querySelectorAll('[data-testid^=bg-]')].map((e) => e.getAttribute('data-testid')).slice(0, 14), inputs: [...document.querySelectorAll('main input, main select, main textarea')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + e.type).slice(0, 10) }))));
    const grantsCell = (name, opener) => ({ open: async () => { await go('/accounts.html'); await page.evaluate(() => { location.hash = '#access'; }); await page.waitForSelector('[data-testid=' + opener + ']', { timeout: 15000 }); await page.click('[data-testid=' + opener + ']'); await page.waitForTimeout(2500); await diagForm(name); await page.waitForSelector(FORMBOX, { timeout: 8000 }); }, type: typeIn(FORMBOX, name + ' form, first box'), read: read(FORMBOX), exits: ['back', 'reload'], exits_: {} });
    await area('grants-give', grantsCell('grants-give', 'bg-give'));
    await area('grants-invite', grantsCell('grants-invite', 'bg-invite'));
    /* CRM calls: a party opened by its own address, then its Call button */
    await area('crm-call', { open: async () => { await go('/crm.html'); await page.evaluate((x) => { location.hash = '#/party/' + x; }, party.party_id || party.id); await page.waitForSelector('[data-testid=crm-act-call]', { timeout: 15000 }); await page.click('[data-testid=crm-act-call]'); await page.waitForTimeout(1500); console.log('DIAG call ' + JSON.stringify(await page.evaluate(() => ({ dlg: document.querySelectorAll('dialog[open]').length, boxes: [...document.querySelectorAll('dialog[open] input, dialog[open] textarea, main input, main textarea')].filter((e) => e.offsetParent).map((e) => (e.getAttribute('data-testid') || e.id || e.tagName) + ':' + e.type).slice(0, 10) })))); await page.waitForSelector(POPBOX, { timeout: 8000 }); }, type: typeIn(POPBOX, 'the call note box'), read: read(POPBOX), exits: ['back', 'reload'], exits_: {} });
  }

  /* batch 6: the developer shell's Settings > Your business (the owner's OK sheet needs a real second seat and is not walked) */
  if (!ONLY || ['admin-abroad'].some((n) => ONLY.split(',').includes(n))) {
    await area('admin-abroad', { open: async () => { await go('/app.html#/app/settings?from=1'); await page.waitForTimeout(3500); await page.evaluate(() => { location.hash = '#/app/settings'; }); await page.waitForTimeout(1500); await page.click('[data-testid=set-sec-business]'); await page.waitForSelector('#biz_abroad_on', { timeout: 10000 }); }, type: async () => { await page.locator('#biz_abroad_on').click(); return 'the sell-abroad tick box'; }, read: async () => ((await page.locator('#biz_abroad_on').isChecked().catch(() => false)) ? MARK + '-abroad-on' : ''), exits: ['back', 'reload'], exits_: {} });
  }

  /* batch 7 (23 Dec): the Register's own popup (cap-register.js rgQuickAdd -> rgAddPanel, drawn by modal() into #modalhost; modal-leave.js asks) */
  if (!ONLY || ['register-quick-add'].some((n) => ONLY.split(',').includes(n))) {
    await area('register-quick-add', { open: async () => { await go('/app.html#/app/settings?from=1'); await page.waitForTimeout(3500); await page.evaluate(() => { location.hash = '#/app/settings'; }); await page.waitForTimeout(1500); await page.evaluate(async () => { await ensureCap('register'); await rgQuickAdd(); }); await page.waitForSelector('#rgBody', { timeout: 10000 }); }, type: typeIn('#rgBody', 'the register finding text box'), read: read('#rgBody'), exits: ['back', 'reload'], exits_: {} });
  }

  fs.writeFileSync(path.join(SHOTS, 'unsaved-proof.json'), JSON.stringify({ box: BOX, base: BASE, shop: EMAIL, rows: ROWS }, null, 1));
  const bad = ROWS.filter((r) => !r.ok).length;
  w.results.push({ id: 'LEAVE', path: 'every cell', ok: bad === 0, saw: ROWS.length + ' cells, ' + bad + ' failed' });
}, { opts: { base: BASE, viewport: { width: 1340, height: 800 } } }));
