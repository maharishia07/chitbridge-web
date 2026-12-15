'use strict';
/**
 * e2e/walk-bank-band-wrap.cjs - W-35: the Bank band's currency line ("All amounts in Australian dollars (AUD)") never prints over the progress words ("0 of 2 in your books").
 *
 * OWNS      the layout proof for the shared band (public/app/bank-band.js + bank-band.css) at 75% of a laptop (1020 px) and at the phone (390 px): the currency line, the lines-to-go line and the
 *           progress words each have a box, no two of those boxes intersect, and nothing makes the page scroll sideways. It paints the band with the real CBBankBand.html and the real lab-kit figures.
 * CALLED BY the cloud walks (every e2e/walk-*.cjs); by hand: NODE_PATH=e2e/node_modules node e2e/walk-bank-band-wrap.cjs
 * FLOW      serve public/ -> a bare page with the two stylesheets and scripts -> html({...}) -> measure at each width
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', 'public');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
let failed = 0;
const check = (ok, words) => { console.log((ok ? 'ok   ' : 'FAIL ') + words); if (!ok) failed++; };
const PAGE = '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/app/lab-kit.css"><link rel="stylesheet" href="/app/bank-band.css"><body><div id="host" style="padding:8px"></div>' +
  '<script>window.monthNames=function(){return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]};window.esc=function(x){return String(x).replace(/&/g,"&amp;").replace(/</g,"&lt;")};</script><script src="/app/lab-kit.js"></script><script src="/app/bank-band.js"></script>';
const FACT = { account: 'Everyday account', from: '2026-10-02', to: '2026-10-31', count: 2, currency: 'AUD', statement: 'A$1,000.00', books: 'A$0.00', difference: 'A$1,000.00', toGo: 2, inBooks: 0, total: 2, tid: 'bank-band' };
(async () => {
  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    if (url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    const file = path.join(ROOT, url);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end('no');
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'text/plain' }).end(fs.readFileSync(file));
  });
  await new Promise((done) => server.listen(0, done));
  const browser = await chromium.launch();
  require('./lib/press-rec.cjs').hook(browser, 'walk-bank-band-wrap');   /* MAP-new-1: the press recorder, one line */
  for (const width of [1020, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate((fact) => { fact.labelKit = window.CBLabKit; document.getElementById('host').innerHTML = window.CBBankBand.html(fact); }, FACT);
    const out = await page.evaluate(() => {
      const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, scroll: el.scrollWidth > el.clientWidth + 1 }; };
      return { cur: box('[data-testid="bank-band-currency"]'), note: box('[data-testid="bank-band-progress"]'), go: box('[data-testid="bank-band-togo"]'), sideways: document.documentElement.scrollWidth > innerWidth };
    });
    const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
    check(!!(out.cur && out.note && out.go), width + ' px: the currency line, the lines-to-go line and the progress words are all on screen');
    if (out.cur && out.note && out.go) {
      check(!hit(out.cur, out.note), width + ' px: the currency line does not overprint the progress words');
      check(!hit(out.cur, out.go) && !hit(out.go, out.note), width + ' px: the lines-to-go line overprints neither');
      check(!out.cur.scroll && !out.note.scroll, width + ' px: neither line is cut inside its own box');
    }
    check(!out.sideways, width + ' px: no sideways scroll');
    await page.close();
  }
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
