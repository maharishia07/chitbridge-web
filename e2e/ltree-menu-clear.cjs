#!/usr/bin/env node
/* ltree-menu-clear.cjs — ACC-511 (walk run 16): at NO width may the Ledgers tree cover the app's menu, rail or full.
 * OWNS      the proof: at 800, 1024 (the walk panel docked beside the app) and 1366, with the tree open, with a ledger open, and with the menu words shown, no visible menu button has the Ledgers pane (#bk_lt, the tree) under its centre (a button scrolled out of the menu's own box is not the tree's doing); shots e2e/shots/ltree-menu-<width>-<state>.png
 * CALLED BY by hand / a booked box: sh toolset/sit-box-run.sh <box> e2e <web-ref> e2e/ltree-menu-clear.cjs
 * FLOW      serve public/ (books-web.cjs stand-in api) → /accounts.html#ledgers → per width and state: hit-test each #side .nav-btn
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-control
 */
'use strict';
const { chromium } = require('@playwright/test');
const path = require('path'), fs = require('fs');
const { standIn, route } = require('./books-web.cjs');
const { serve, PUBLIC } = require('./lib/serve.cjs');
const SHOTS = path.join(__dirname, 'shots');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const S = standIn(), web = await serve(PUBLIC), b = await chromium.launch();
  /* [width, docked]: docked = the walk panel's 75% column (toolset/walk-mocks/walk-panel.js dock: html and body 75vw, overflow auto, transform translateZ(0)) on a 1366 window = a 1024 app under 1366 media queries */
  for (const [vw, docked] of [[800, false], [1024, false], [1366, false], [1366, true]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: 800 }, locale: 'en-AU', serviceWorkers: 'block' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route('**/api/**', (r) => route(S, r));
    await ctx.addInitScript(() => { try {
      const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
      localStorage.setItem('cb_sess', JSON.stringify({ token: b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-books', identity_type: 'entity', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.x', role: 'entity', name: 'Books Shop' })); } catch (_) {} });
    const p = await ctx.newPage();
    await p.goto(web.url('/accounts.html#ledgers'));
    if (docked) await p.addStyleTag({ content: 'html{width:75vw!important}body{width:75vw!important;height:100vh!important;overflow:auto!important;transform:translateZ(0)!important}' });
    await p.waitForSelector('#lt_tree', { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(600);
    const covered = () => p.evaluate(() => [].slice.call(document.querySelectorAll('#side .nav-btn')).filter((n) => n.getBoundingClientRect().width > 0 && n.getBoundingClientRect().height > 0).map((n) => { const r = n.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !hit || !hit.closest('#bk_lt') ? null : (n.getAttribute('data-testid') || n.textContent.trim()) + ' under ' + (hit && (hit.className || hit.tagName)); }).filter(Boolean));
    const check = async (state) => { const c = await covered(); ok(c.length === 0, vw + (docked ? ' docked' : '') + ' · ' + state + ': no menu button is covered (' + c.join('; ') + ')'); await p.screenshot({ path: path.join(SHOTS, 'ltree-menu-' + vw + (docked ? 'd' : '') + '-' + state + '.png') });
      /* the person's own click: a real press on To do / Day book (Playwright refuses when anything intercepts it, and says what) */
      for (const id of ['acc-nav-todo', 'acc-nav-daybook']) { let said = ''; try { await p.click('[data-testid="' + id + '"]', { timeout: 4000 }); } catch (e) { said = String(e.message).split(String.fromCharCode(10)).filter((l) => /intercepts|not visible|outside|detached/.test(l)).join(' | ').slice(0, 300) || String(e.message).split(String.fromCharCode(10))[0]; } ok(!said, vw + (docked ? ' docked' : '') + ' · ' + state + ': a real click on ' + id + ' lands (' + said + ')'); await p.goto(web.url('/accounts.html#ledgers')); await p.waitForSelector('#lt_tree', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400); if (docked) await p.addStyleTag({ content: 'html{width:75vw!important}body{width:75vw!important;height:100vh!important;overflow:auto!important;transform:translateZ(0)!important}' }); }
    };
    await check('tree');
    await p.click('[data-testid="lg-acc-1400"]').catch(() => {}); await p.waitForTimeout(500);
    await check('ledger-open');
    if (await p.locator('#toggleNav').isVisible()) { await p.click('#toggleNav'); await p.waitForTimeout(300); await check('menu-words'); }
    await ctx.close();
  }
  await b.close(); web.close();
  console.log('\n  ltree-menu-clear: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
