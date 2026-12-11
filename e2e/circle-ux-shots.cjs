#!/usr/bin/env node
/* circle-ux-shots.cjs — the four auditor-circle UX gaps of 10 Dec, seen and measured at 1366 and 390 (SET-96 · ACC-511 · ACC-513 · Day book at 390).
 * OWNS      the pictures (e2e/shots/circle-ux-*.png) and the layout facts each gap is judged by: the Ledgers tree never covers the app's left menu, the Day book
 *           toolbar (amounts in, date, ‹ ›, + Entry) shares one band, a Words row is short, a clamped narration opens on a tap, Your identity is named in the Settings menu.
 * CALLED BY by hand / on a booked box: sh toolset/sit-box-run.sh <box> e2e <web-ref> e2e/circle-ux-shots.cjs   (the stand-in API is books-web.cjs's own, nothing leaves the box)
 * FLOW      serve public/ → open each screen at 1366x800 and 390x844 → measure → screenshot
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
  const S = standIn(), web = await serve(PUBLIC), b = await chromium.launch(), errs = [];
  const open = async (vw, vh, hash) => {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route('**/api/**', (r) => route(S, r));
    await ctx.addInitScript(() => { try {
      const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
      const tok = b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-books', identity_type: 'entity', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.x';
      localStorage.setItem('cb_sess', JSON.stringify({ token: tok, role: 'entity', name: 'Books Shop' })); } catch (_) {} });
    const p = await ctx.newPage();
    p.on('console', (m) => { if (/^dbg/.test(m.text())) console.log('  ' + m.text()); }); p.on('pageerror', (e) => errs.push(String(e.message)));
    await p.goto(web.url(hash));
    return { ctx, p };
  };
  const box = (p, sel) => p.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), vis: getComputedStyle(el).display !== 'none' && r.width > 0 }; }, sel);
  const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, 'circle-ux-' + name + '.png') });

  for (const [dev, vw, vh] of [['1366', 1366, 800], ['390', 390, 844]]) {
    console.log('\n== ' + dev + ' ==');
    /* SET-96: Your identity is a named entry of the Settings menu and lands on its block */
    {
      const { ctx, p } = await open(vw, vh, '/settings.html#/identity');
      await p.waitForSelector('[data-testid="shop-forms-title"]', { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(500);
      const head = await box(p, '[data-testid="shop-forms-title"]');
      ok(!!head && head.t >= 0 && head.t < vh, dev + ' · Settings › Your identity: its heading is in view (top ' + (head && head.t) + ' of ' + vh + ')');
      const named = await p.evaluate(() => [].slice.call(document.querySelectorAll('a,button,[role=tab],li')).some((e) => (e.textContent || '').trim() === 'Your identity'));
      ok(named, dev + ' · Settings menu names "Your identity"');
      const idf = await p.evaluate(() => { const host = document.querySelector('[data-testid="shop-identity"]'); if (!host) return null; return { labels: host.querySelectorAll('[data-testid="vault-label"]').length, boxedNames: host.querySelectorAll('input[data-cbsid="ACC002-I03"]').length, copyIcons: host.querySelectorAll('.cbcopy').length, copyWords: [].slice.call(host.querySelectorAll('button')).filter((b) => /^(Copy|Copied)$/.test((b.textContent || '').trim())).length, values: host.querySelectorAll('[data-testid="vault-field"] input, [data-testid="vault-field"] select').length }; });
      console.log('  identity ' + JSON.stringify(idf));
      ok(!!idf && idf.labels > 0 && idf.boxedNames === 0, dev + ' · Your identity: each label is plain text, not a boxed field (' + JSON.stringify(idf) + ')');
      const shownIcons = await p.evaluate(() => { const host = document.querySelector('[data-testid="shop-identity"]'); return [].slice.call(host.querySelectorAll('.cbcopy')).filter((b) => b.getBoundingClientRect().width > 0).length; });
      const filled = await p.evaluate(() => [].slice.call(document.querySelectorAll('[data-testid="shop-identity"] [data-testid="vault-field"] input')).filter((i) => i.value.trim()).length);
      ok(shownIcons === filled, dev + ' · Your identity: a Copy icon only where there is a value (' + shownIcons + ' icons, ' + filled + ' filled)');
      if (idf && idf.values) {
        await p.locator('[data-testid="shop-identity"] [data-testid="vault-field"] input').first().fill('Books Pty Ltd');
        await p.waitForTimeout(200);
        const after = await p.evaluate(() => [].slice.call(document.querySelectorAll('[data-testid="shop-identity"] .cbcopy')).filter((b) => b.getBoundingClientRect().width > 0).length);
        ok(after === filled + 1, dev + ' · Your identity: typing a value brings its Copy icon (' + after + ' shown)');
      }
      ok(!!idf && idf.copyWords === 0 && idf.copyIcons === idf.labels, dev + ' · Your identity: one inline Copy icon per value, no Copy button');
      await shot(p, 'identity-' + dev);
      await ctx.close();
    }
    /* ACC-511: the Ledgers tree sits in its own pane, never over the app's left menu */
    {
      const { ctx, p } = await open(vw, vh, '/accounts.html#ledgers');
      await p.waitForSelector('#lt_tree', { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(500);
      const tree = await box(p, '.lt-tree'), menu = await box(p, '[data-testid="acc-nav-daybook"]');
      console.log('  tree ' + JSON.stringify(tree) + ' menu ' + JSON.stringify(menu));
      const onMenu = await p.evaluate(() => { const m = document.querySelector('[data-testid="acc-nav-todo"]') || document.querySelector('[data-testid="acc-nav-daybook"]'); if (!m) return 'no menu'; const r = m.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && (m === hit || m.contains(hit)); });
      ok(onMenu === true || (vw <= 700 && onMenu === 'no menu'), dev + ' · Ledgers: the menu entry is the element under its own centre (tree covers it? ' + onMenu + ')');
      if (vw > 760) {
        const toggle = await box(p, '#toggleNav');
        ok(!!toggle && toggle.vis, dev + ' · Ledgers: the sidebar toggle is visible (it was hidden on this page)');
        await p.click('#toggleNav');
        await p.waitForTimeout(300);
        const words = await p.evaluate(() => [].slice.call(document.querySelectorAll('#side .nav-btn .label')).filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent.trim()));
        ok(['To do', 'Day book', 'Bank'].every((w) => words.indexOf(w) >= 0), dev + ' · Ledgers: one tap on the toggle shows the menu words (' + words.slice(0, 5).join(', ') + ')');
        await shot(p, 'ledgers-menu-' + dev);
        await p.click('#toggleNav');
        await p.waitForTimeout(300);
      }
      await shot(p, 'ledgers-' + dev);
      /* an open ledger: every control of its toolbar is the element under its own centre (a squeezed pane once let the toolbar cover Filters) */
      await p.click('[data-testid="lg-acc-1400"]').catch(() => {});
      await p.waitForTimeout(600);
      const cover = await p.evaluate(() => [].slice.call(document.querySelectorAll('#bk_lt .cbl-tools button, #bk_lt .cbl-title button')).filter((b) => b.getBoundingClientRect().width > 0).map((b) => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return hit && (b === hit || b.contains(hit)) ? null : (b.getAttribute('data-testid') || b.textContent.trim()).slice(0, 30) + ' under ' + (hit && (hit.className || hit.tagName)); }).filter(Boolean));
      ok(cover.length === 0, dev + ' · Ledgers open: no toolbar control is covered (' + cover.join('; ') + ')');
      await shot(p, 'ledgers-open-' + dev);
      await ctx.close();
    }
    /* Day book: the toolbar shares a band; a Words row is short; a clamped narration opens on a tap */
    {
      const { ctx, p } = await open(vw, vh, '/accounts.html#daybook');
      await p.waitForSelector('[data-testid^="db-entry-"]', { timeout: 20000 }).catch(() => {});
      await p.waitForTimeout(500);
      const amounts = await box(p, '[data-testid="db-amounts-in"]'), back = await box(p, '[data-testid="db-step-back"]'), next = await box(p, '[data-testid="db-step-next"]'), add = await box(p, '[data-testid="db-add"]');
      console.log('  amounts ' + JSON.stringify(amounts) + ' back ' + JSON.stringify(back) + ' next ' + JSON.stringify(next) + ' add ' + JSON.stringify(add));
      if (vw <= 700 && amounts && back) ok(Math.abs(amounts.t + amounts.h / 2 - (back.t + back.h / 2)) <= 12 && amounts.l < back.l, dev + ' · Day book: "amounts in" is on the stepper row, at its start');
      if (vw <= 700 && back && next && add) ok(Math.abs(back.t - next.t) <= 4 && Math.abs(back.t - add.t) <= 4, dev + ' · Day book: ‹ › + Entry share one row');
      const row = await p.evaluate(() => { const r = document.querySelector('#bk_dvlist .cbl-lrec'); return r ? Math.round(r.getBoundingClientRect().height) : null; });
      console.log('  first Words row height ' + row);
      console.log('  row parts ' + JSON.stringify(await p.evaluate(() => [].slice.call((document.querySelectorAll('#bk_dvlist .cbl-lrec')[0] || document.body).querySelectorAll('.cbl-lline,.cbl-lflow,.cbl-lflow > span,.cbl-lamt,.cbl-lgist')).map((e) => e.className + ':' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right) + 'x' + Math.round(e.getBoundingClientRect().height)))));
      if (vw <= 700 && row) ok(row <= 96, dev + ' · Day book: a Words row is ' + row + ' px (limit 96)');
      if (vw <= 700) {
        /* a long narration is cut at two lines, shows "more", and opens whole on a tap (and closes on the next) */
        const cut = await p.evaluate(() => { const b = document.querySelector('#bk_dvlist .cbl-clamp2'); if (!b) return null; b.textContent = 'Quarterly stock purchase from the wholesaler including freight, packing and the two cartons returned damaged on arrival that were credited later'; window.CBDayView.markCut(); const g = b.parentNode; const cs = getComputedStyle(b), gs = getComputedStyle(g);  return { cutAttr: g.hasAttribute('data-cut'), h: Math.round(b.getBoundingClientRect().height) }; });
        ok(!!cut && cut.cutAttr, dev + ' · Day book: a long narration is clamped and carries "more" (' + JSON.stringify(cut) + ')');
        await p.locator('#bk_dvlist .cbl-clamp2').first().click();
        const opened = await p.evaluate(() => { const b = document.querySelector('#bk_dvlist .cbl-clamp2'); return { open: b.classList.contains('open'), h: Math.round(b.getBoundingClientRect().height) }; });
        ok(opened.open && cut && opened.h > cut.h, dev + ' · Day book: a tap on the narration opens it whole (' + cut.h + ' px -> ' + opened.h + ' px)');
        await shot(p, 'daybook-more-' + dev);
      }
      await shot(p, 'daybook-' + dev);
      await ctx.close();
    }
  }
  ok(errs.length === 0, 'no page error' + (errs.length ? ': ' + errs.slice(0, 4).join(' | ').slice(0, 400) : ''));
  await b.close(); web.close();
  console.log('\n  circle-ux-shots: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
