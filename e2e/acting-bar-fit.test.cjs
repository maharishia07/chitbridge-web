'use strict';
/* e2e/acting-bar-fit.test.cjs — ACTING-BAR-CLIP-1 (22 Dec 2026): the acting bar of the adviser and auditor seats never passes the viewport.
 * OWNS      the stored layout guard of the ONE acting bar (books-acting.js banner + headerCss): at 1366x768 and 390x844, for BOTH seats, with a 60-character client name,
 *           every element of #ba_band ends inside the viewport, the page has no sideways scroll, the way-back button is cut with an ellipsis (never wider than its cap) and carries the whole name in its title
 * CALLED BY SIT (sh toolset/sit-box-run.sh <box> e2e <branch> e2e/acting-bar-fit.test.cjs) and by hand; NOT in ci.yml (the web CI job has no browser, as sec-5-signin-lab-matrix.test.cjs)
 * FLOW      serve public/ -> a harness page loads the REAL helpers.js + books-acting.js + accounts-page.css -> enter(store, role) -> paint banner(2 clients) -> measure
 * CARD      04-network/ACC-176B-ADVISER-REQUIREMENT
 * Run: this file with node (ports from the OS; nothing leaves the machine; exit 1 = a clip) */
const { chromium } = require('@playwright/test');
const path = require('path');
const { serve } = require('./lib/serve.cjs');
const NAME = 'Wattle Corner Cafe And Roastery Trading Gp Pty Ltd (SIT AU2)'; /* 60 characters */
const HARNESS = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app/accounts-page.css"></head>' +
  '<body style="margin:0"><div style="display:flex"><nav id="side" style="flex:none;width:var(--side,220px)"></nav><main style="flex:1;min-width:0;padding:0 16px"><div id="acting-band"></div></main></div>' +
  '<script src="/app/helpers.js"></script><script src="/app/books-acting.js"></script></body></html>';
const DEVICES = [['laptop 1366x768', { width: 1366, height: 768 }, '220px'], ['phone 390x844', { width: 390, height: 844 }, '0px']];
const SEATS = ['adviser', 'auditor'];
let bad = 0, checks = 0;
const say = (label, ok, detail) => { checks++; console.log('  ' + label.padEnd(86) + (ok ? 'OK' : (bad++, 'FAILED ' + (detail || '')))); };
(async () => {
  if (NAME.length !== 60) throw new Error('the long name must be 60 characters, is ' + NAME.length);
  const web = await serve(path.join(__dirname, '..', 'public'));
  const browser = await chromium.launch();
  for (const [device, viewport, side] of DEVICES) for (const seat of SEATS) {
    const page = await browser.newPage({ viewport });
    await page.route('**/__harness.html', (route) => route.fulfill({ contentType: 'text/html', body: HARNESS }));
    await page.goto(web.url('/__harness.html'));
    await page.addStyleTag({ content: ':root{--side:' + side + '}' });
    const m = await page.evaluate(({ name, seat }) => {
      const stores = [{ id: 's1', name }, { id: 's2', name: 'Second client' }];
      CBBooksActing.enter(stores[0], seat);
      document.getElementById('acting-band').innerHTML = CBBooksActing.banner(stores, 'Trial balance', true);
      const edge = window.innerWidth, out = [];
      document.querySelectorAll('#ba_band *').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && r.right > edge + 1) out.push((el.id || el.className || el.tagName) + ' right=' + Math.round(r.right)); });
      const back = document.getElementById('ba_back'), br = back.getBoundingClientRect();
      return { over: out, scroll: document.documentElement.scrollWidth, edge, backWidth: Math.round(br.width), backRight: Math.round(br.right), cut: back.scrollWidth > back.clientWidth, title: back.title, ellipsis: getComputedStyle(back).textOverflow };
    }, { name: NAME, seat });
    const tag = device + ' · ' + seat;
    say(tag + ': nothing in the bar ends past the viewport', m.over.length === 0, m.over.join(', '));
    say(tag + ': no sideways scroll (' + m.scroll + ' <= ' + m.edge + ')', m.scroll <= m.edge, 'scrollWidth ' + m.scroll);
    say(tag + ': the way back is capped (' + m.backWidth + ' px <= 260) and ends at ' + m.backRight + ' <= ' + m.edge, m.backWidth <= 261 && m.backRight <= m.edge, 'width ' + m.backWidth);
    say(tag + ': a long name is cut with an ellipsis and its title holds all of it', m.ellipsis === 'ellipsis' && m.title.indexOf(NAME) >= 0 && m.cut, 'ellipsis ' + m.ellipsis + ' cut ' + m.cut);
    await page.close();
  }
  await browser.close(); web.srv.close();
  console.log('\n' + (checks - bad) + '/' + checks + ' passed');
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
