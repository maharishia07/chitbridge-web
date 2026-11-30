/* circle-first-screen.cjs — FIT390 (AU R8-09, R8-17; 2026-11-29): at 390x844 AND 1366x768 the HEADLINE figure of every circle screen is inside the first viewport, no scroll.
 * Run on a SIT box (never the laptop): API=<box api> TESTER_CODE=... node e2e/circle-first-screen.cjs   (same start as e2e/bank-r3-live.cjs: e2e/lib/live-harbour.cjs, owner harbour-plumbing-au)
 * Each row: screen · how to reach it · the headline element(s). The check is the element's box: top >= 0 and bottom <= innerHeight (a row in an inner scroller counts only if it is visible in the window).
 * BAS: the boxes G1, 1A, 1B (a row carrying that code in [data-testid=pr-list]).  TB: the Total row (tb-dr).  Others: the first data row / the band.
 * Not yet here (no stable testid read): Finance (finance.html) and the CRM party (crm.html) - add a row each when their headline testid is named. */
'use strict';
const { chromium } = require('@playwright/test');
const L = require('./lib/live-harbour.cjs');
let bad = 0;
const say = (l, ok, d) => { console.log('  ' + String(l).padEnd(58) + '· ' + d + '  ' + (ok ? 'OK' : (bad++, 'FAILED'))); };
const SCREENS = [
  { name: 'Bank', nav: 'acc-nav-bank', wait: '[data-testid="bank-home-cards"], [data-testid="bank-stmts-grid"], [data-testid="bank-finish"]', heads: ['[data-testid="bank-home-cards"], [data-testid="bank-stmts-grid"], [data-testid="bank-finish"]'] },
  { name: 'Day book', nav: 'acc-nav-daybook', wait: '#bk_body table tbody tr, #bk_body .cbl [data-status]', heads: ['#bk_body table tbody tr, #bk_body .cbl [data-status]'] },
  { name: 'Trial balance', nav: 'acc-nav-tb', wait: '[data-testid="tb-dr"]', heads: ['[data-testid="tb-dr"]', '[data-testid="tb-cr"]'] },
  { name: 'Ledgers', nav: 'acc-nav-ledgers', wait: '#bk_body table tbody tr, #bk_body .cbl [data-status]', heads: ['#bk_body table tbody tr, #bk_body .cbl [data-status]'] },
  { name: 'BAS', nav: 'acc-nav-gstclose', wait: '[data-testid="pr-total"]', heads: ['[data-testid="pr-total"]'], boxes: ['G1', '1A', '1B'] }
];
const inView = (p, sel) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getBoundingClientRect().width); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: innerHeight }; }, sel);
(async () => {
  const { srv, base } = await L.serve(), token = await L.signIn(process.env.HANDLE || 'harbour-plumbing-au');
  const b = await chromium.launch();
  try {
    for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
      const { ctx, page: p } = await L.open(b, base, token, vp, null, '/accounts.html', '[data-testid="acc-nav-daybook"]');
      for (const s of SCREENS) {
        try { await p.click('[data-testid="' + s.nav + '"]'); await p.waitForSelector(s.wait, { timeout: 20000 }); await p.waitForTimeout(800); } catch (e) { say(vp.width + ' ' + s.name + ': reached', false, String(e.message).slice(0, 80)); continue; }
        for (const sel of s.heads) { const r = await inView(p, sel); say(vp.width + ' ' + s.name + ': headline in the first screen (' + sel.slice(0, 30) + ')', !!r && r.top >= 0 && r.bottom <= r.h + 1, r ? r.top + '..' + r.bottom + ' of ' + r.h : 'not drawn'); }
        for (const code of s.boxes || []) {
          const r = await p.evaluate((c) => { const x = document.querySelector('[data-testid="pr-amt-' + c + '"]'); if (!x) return null; const q = x.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), h: innerHeight }; }, code);
          say(vp.width + ' ' + s.name + ': box ' + code + ' in the first screen', !!r && r.top >= 0 && r.bottom <= r.h + 1, r ? r.top + '..' + r.bottom + ' of ' + r.h : 'not found');
        }
      }
      await ctx.close();
    }
  } finally { await b.close(); srv.close(); }
  console.log(bad ? '\n' + bad + ' FAILED' : '\nALL OK');
  process.exit(bad ? 1 : 0);
})();
