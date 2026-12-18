/* phone-menu.cjs — FW-08 / V-07 guard, LIVE at 390x844 and 1366x768 (run on a SIT box, never the laptop: API=<box api> TESTER_CODE=... node e2e/phone-menu.cjs; shots to OUT=<folder>).
 * 390: the rail shows NO icons without words (the list is closed behind one "Menu" button; open, every entry has its word); the BAS: the first element of the return card is not a button,
 * the figure (pr-total) comes before Copy figures / Print, and nothing in the page is pinned (sticky/fixed) over the list. 1366: the rail and its words are as before. */
'use strict';
const { chromium } = require('@playwright/test');
const L = require('./lib/live-harbour.cjs');
const OUT = process.env.OUT || '.';
let bad = 0;
const say = (l, ok, d) => { console.log('  ' + String(l).padEnd(66) + '· ' + d + '  ' + (ok ? 'OK' : (bad++, 'FAILED'))); };
const PAGES = [['/accounts.html', '[data-testid="acc-nav-daybook"]'], ['/finance.html', '#nav .nav-btn'], ['/crm.html', '#nav .nav-btn']];
const railOf = () => [...document.querySelectorAll('#nav .nav-btn')].map((e) => { const r = e.getBoundingClientRect(), w = e.querySelector('.label'); return { shown: r.width > 0 && r.height > 0, word: !!(w && w.getBoundingClientRect().width > 0 && w.textContent.trim()) }; });
const basOf = () => {
  const card = document.querySelector('[data-testid="pr-card"]'), kids = [...card.children].filter((e) => e.getBoundingClientRect().height > 0);
  const top = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top : null; };
  const pinned = [...document.querySelectorAll('#bk_body *')].filter((e) => { const c = getComputedStyle(e).position; return (c === 'sticky' || c === 'fixed') && e.getBoundingClientRect().height > 0 && !e.closest('thead,tfoot'); }).map((e) => String(e.className || e.tagName)).slice(0, 5);
  return { firstIsButton: !!kids[0] && !!kids[0].matches('button,.supacts'), total: top('[data-testid="pr-total"]'), copy: top('[data-testid="pr-copy"]'), pinned };
};
(async () => {
  const { srv, base } = await L.serve(), token = await L.signIn(process.env.HANDLE || 'harbour-plumbing-au');
  const b = await chromium.launch();
  try {
    for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
      for (const [page, nav] of PAGES) {
        const { ctx, page: p } = await L.open(b, base, token, vp, null, page, nav, 'attached'); /* attached, not visible: at 390 the rail is closed behind Menu, so its entries are hidden by design (waiting for them to be visible timed out on the unfixed page and on the fixed one alike) */
        await p.waitForTimeout(800); /* the page's own script binds the Menu click at its end */
        const tag = vp.width + ' ' + page.slice(1, -5), shot = (s) => p.screenshot({ path: OUT + '/fw08-' + tag.replace(/\W+/g, '-') + '-' + s + '.png' });
        const rail = await p.evaluate(railOf), bare = rail.filter((r) => r.shown && !r.word).length;
        say(tag + ': no icon without a word on show', bare === 0, rail.filter((r) => r.shown).length + ' entries on show, ' + bare + ' bare');
        if (vp.width !== 390) await shot('rail');
        if (vp.width === 390) {
          const menu = await p.$('#toggleNav'), text = menu ? (await menu.innerText()).trim() : '';
          say(tag + ': one Menu button', /menu/i.test(text), '"' + text + '"');
          await shot('closed');
          if (menu && await menu.isVisible()) { await menu.click({ timeout: 5000 }); await p.waitForTimeout(300); }  /* develop has no Menu button on show: report the finding, never crash on it */
          const open = (await p.evaluate(railOf)).filter((r) => r.shown);
          say(tag + ': the opened menu lists every area with words', open.length >= 4 && open.every((r) => r.word), open.length + ' entries');
          await shot('open'); await p.keyboard.press('Escape'); await p.waitForTimeout(200); /* a tap on an entry closes the menu; the BAS is reached by hash, so close it as the phone does */
          if (await p.evaluate(() => !document.getElementById('side').classList.contains('mn-open'))) { await menu.click(); await p.waitForTimeout(400); }
          const last = await p.evaluate(() => { const all = [...document.querySelectorAll('#nav .nav-btn')].filter((e) => e.getBoundingClientRect().height > 0), e = all[all.length - 1], bar = document.querySelector('.cbsh-bar'); e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(), n = document.getElementById('nav').getBoundingClientRect(); return { count: all.length, top: Math.round(r.top), bottom: Math.round(r.bottom), navTop: Math.round(n.top), barBottom: bar ? Math.round(bar.getBoundingClientRect().bottom) : 0, h: innerHeight }; });
          say(tag + ': the menu sits under the shell bar', last.navTop >= last.barBottom, 'list top ' + last.navTop + ' bar bottom ' + last.barBottom);
          say(tag + ': the LAST of ' + last.count + ' items scrolls into view', last.top >= last.navTop && last.bottom <= last.h + 1, last.top + '..' + last.bottom + ' of ' + last.h);
          await shot('last');
          await p.evaluate(() => { const all = [...document.querySelectorAll('#nav .nav-btn')].filter((e) => e.getBoundingClientRect().height > 0); all[all.length - 1].click(); });
          await p.waitForTimeout(400);
          say(tag + ': picking the last item closes the menu', await p.evaluate(() => !document.getElementById('side').classList.contains('mn-open')), 'closed');
        }
        if (page === '/accounts.html') {
          try { await p.evaluate(() => { location.hash = '#gstclose'; }); /* the BAS door by its own hash (cap-finance-returns.js): the rail entry is hidden behind Menu at 390 and in a closed group at 1366 */ await p.waitForSelector('[data-testid="pr-total"]', { timeout: 20000 }); await p.waitForTimeout(600); } catch (e) { say(tag + ' BAS reached', false, String(e.message).slice(0, 80)); await ctx.close(); continue; }
          const bas = await p.evaluate(basOf);
          if (vp.width === 390) {
            say(tag + ' BAS: the first element is not a button', !bas.firstIsButton, bas.firstIsButton ? 'a button row leads' : 'the pickers lead');
            say(tag + ' BAS: the figure comes before Copy figures', bas.total !== null && bas.copy !== null && bas.total < bas.copy, 'total@' + Math.round(bas.total) + ' copy@' + Math.round(bas.copy));
            say(tag + ' BAS: nothing pinned over the list', bas.pinned.length === 0, bas.pinned.join(',') || 'none');
          }
          await shot('bas');
        }
        await ctx.close();
      }
    }
  } finally { await b.close(); srv.close(); }
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL OK');
  process.exit(bad ? 1 : 0);
})();
