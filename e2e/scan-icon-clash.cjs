#!/usr/bin/env node
/**
 * e2e/scan-icon-clash.cjs - THE ICON CLASH SCAN (icon-clash-1216, the owner 16 Dec 2026: "too many times repeating the same icon, possibly two different
 * actions, but still the icon states the same").
 * OWNS      the measure: every visible icon / glyph control of the auditor-circle screens, with its words, tooltip, register code and action; then the four kinds of problem.
 * CALLED BY a person, on a SIT box:  sh toolset/sit-box-run.sh sit-grund e2e <web-ref> e2e/scan-icon-clash.cjs   (tests and browsers never run on the laptop).
 *   A  the SAME icon for DIFFERENT actions on one screen            B  the same icon + same action on 4+ rows (one action on the selection would do)
 *   C  the SAME action / words with DIFFERENT icons across screens   D  an icon with no words: D1 no aria-label and no title, D2 aria-label only (no tooltip)
 *   N  a rail / nav icon drawn almost like another (shared path segments)
 * Stand-in api (e2e/lib/standin.cjs) answers inside the page; list rows the stand-in leaves empty are measured by the static guard (e2e/icon-register-guard.cjs).
 * Output: e2e/out/icon-clash-scan.json (the elements and the problems) and a markdown table on stdout.  --md prints only the table.
 */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const { standIn, route } = require('./lib/standin.cjs');

const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const OWNER = { token: b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, identity_id: 'ent-M', identity_type: 'entity' }) + '.x', role: 'entity', name: 'Mayur', entity: 'Mayur Bhavan' };

const VIEWS = ['todo', 'overview', 'daybook', 'ledgers', 'tb', 'pl', 'bs', 'compare', 'receivables', 'payables', 'dues', 'bills', 'cheques', 'bank', 'lock', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose', 'packs', 'opening', 'accounts', 'movein', 'access', 'delegate', 'rates'];
const SCREENS = [{ id: 'home', url: '/' }]
  .concat(VIEWS.map((v) => ({ id: 'accounts:' + v, url: '/accounts.html#/' + v, bank: v === 'bank' })))
  .concat([{ id: 'crm:parties', url: '/crm.html' }, { id: 'crm:party', url: '/crm.html', open: true }, { id: 'network', url: '/network.html' }, { id: 'employees', url: '/employees.html' }, { id: 'settings', url: '/settings.html' }, { id: 'finance', url: '/finance.html' },
    { id: 'firm:practice', url: '/app.html#/practice' }]);

/** in the page: every visible icon / glyph control */
function scanInPage() {
  const SEL = 'button,a[href],[role=button],[role=menuitem],[role=tab],summary,input[type=button],input[type=submit],[data-act],[onclick]';
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const norm = (s) => String(s || '').replace(/[0-9a-f]{8,}/gi, '#').replace(/\d+/g, '#');
  const out = [], seen = new Set();
  document.querySelectorAll(SEL).forEach((el) => {
    if (seen.has(el)) return; seen.add(el);
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!(r.width > 0 && r.height > 0) || cs.visibility === 'hidden' || cs.display === 'none') return;
    if (el.closest('[data-dev-only],#__walkbanner')) return;
    const text = (el.innerText || el.value || '').replace(/\s+/g, ' ').trim();
    const svg = el.querySelector('svg');
    const ds = svg ? [...svg.querySelectorAll('path,line,circle,rect,polyline,polygon')].map((p) => p.getAttribute('d') || p.getAttribute('points') || (p.tagName + p.getAttribute('cx') + p.getAttribute('cy') + p.getAttribute('r'))).join('') : '';
    const glyph = text.replace(/[A-Za-z0-9À-ɏऀ-ॿ஀-௿\s.,:;'"()\/&%\-_#@!]+/g, '').trim();
    const word = text.replace(/[^A-Za-z0-9À-ɏऀ-ॿ஀-௿\s.,:;'"()\/&%\-_#@!]+/g, '').replace(/\s+/g, ' ').trim();
    const icon = ds ? 'svg:' + hash(ds) : glyph ? glyph.slice(0, 6) : '';
    if (!icon) return;                                                         /* a plain word button is not an icon control */
    const aria = el.getAttribute('aria-label') || '', title = el.getAttribute('title') || '';
    const cbsid = el.getAttribute('data-cbsid') || (el.closest('[data-cbsid]') || { getAttribute: () => '' }).getAttribute('data-cbsid') || '';
    const act = el.getAttribute('data-act') || el.getAttribute('data-testid') || el.getAttribute('data-view') || el.getAttribute('data-go') || '';
    const href = el.getAttribute('href') || '';
    const click = (el.getAttribute('onclick') || '').slice(0, 60);
    const row = el.closest('tr,li,[data-row],[class*="row"],[data-testid*="row"]');
    out.push({ icon, d: ds ? ds.slice(0, 200) : '', glyph: glyph.slice(0, 6), word, aria, title, cbsid, act: norm(act), href: norm(href.split('?')[0]), click: norm(click), id: norm(el.id || ''),
      action: norm(cbsid || act || href.split('?')[0] || click || el.id || '(handler)'), inRow: !!row, tag: el.tagName.toLowerCase(), nav: !!el.closest('nav,[role=navigation],[data-testid*="nav"],.nav') });
  });
  return out;
}

function analyse(items) {
  const P = [];
  const by = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
  const words = (e) => (e.word || e.aria || e.title || '').toLowerCase();
  const perScreen = by(items, (e) => e.screen);
  Object.keys(perScreen).forEach((sc) => {
    const els = perScreen[sc];
    const icons = by(els, (e) => e.icon);
    Object.keys(icons).forEach((ic) => {
      const g = icons[ic], acts = [...new Set(g.map((e) => e.action))];
      if (acts.length > 1 && !ic.startsWith('svg:')) P.push({ kind: 'A', screen: sc, icon: ic, detail: acts.length + ' actions: ' + acts.slice(0, 4).join(' | '), words: [...new Set(g.map(words))].slice(0, 4).join(' / ') });
      if (acts.length > 1 && ic.startsWith('svg:')) P.push({ kind: 'A', screen: sc, icon: ic, detail: acts.length + ' actions: ' + acts.slice(0, 4).join(' | '), words: [...new Set(g.map(words))].slice(0, 4).join(' / ') });
      const rows = by(g.filter((e) => e.inRow), (e) => e.action);
      Object.keys(rows).forEach((a) => { if (rows[a].length >= 4) P.push({ kind: 'B', screen: sc, icon: ic, detail: rows[a].length + ' rows, action ' + a, words: words(rows[a][0]) }); });
    });
    els.forEach((e) => {
      if (!e.word) {
        if (!e.aria && !e.title) P.push({ kind: 'D1', screen: sc, icon: e.icon, detail: 'no aria-label, no title: ' + e.action, words: '' });
        else if (!e.title) P.push({ kind: 'D2', screen: sc, icon: e.icon, detail: 'aria-label only, no tooltip: ' + e.action, words: e.aria });
      }
    });
    /* N: nav icons that share most of their drawing */
    const navs = [...new Map(els.filter((e) => e.d && e.nav).map((e) => [e.icon, e])).values()];
    const segs = (d) => new Set(d.match(/[MLHVZmlhvz][^MLHVZmlhvz]*/g) || []);
    for (let i = 0; i < navs.length; i++) for (let j = i + 1; j < navs.length; j++) {
      const a = segs(navs[i].d), b = segs(navs[j].d), common = [...a].filter((x) => b.has(x)).length, jac = common / (a.size + b.size - common || 1);
      if (jac >= 0.5 && a.size >= 3) P.push({ kind: 'N', screen: sc, icon: navs[i].icon + ' ~ ' + navs[j].icon, detail: 'drawn ' + Math.round(jac * 100) + '% alike', words: words(navs[i]) + ' / ' + words(navs[j]) });
    }
  });
  /* C: across screens, the same words (or the same register code) under different icons */
  const keyed = [['words', (e) => words(e)], ['code', (e) => e.cbsid]];
  keyed.forEach(([name, f]) => {
    const g = by(items.filter((e) => f(e)), f);
    Object.keys(g).forEach((k) => {
      const ics = [...new Set(g[k].map((e) => e.icon))], scs = [...new Set(g[k].map((e) => e.screen))];
      if (ics.length > 1 && scs.length > 1) P.push({ kind: 'C', screen: scs.slice(0, 3).join(', ') + (scs.length > 3 ? ' +' + (scs.length - 3) : ''), icon: ics.join(' , '), detail: 'same ' + name + ' "' + k + '"', words: k });
    });
  });
  const seen = new Set();
  return P.filter((p) => { const k = p.kind + p.screen + p.icon + p.detail; if (seen.has(k)) return false; seen.add(k); return true; });
}

(async () => {
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();
  const S = standIn();
  const items = [], errors = [];
  for (const sc of SCREENS) for (const vp of [{ w: 1366, h: 800 }, { w: 390, h: 844 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block', isMobile: vp.w < 500, hasTouch: vp.w < 500 });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r) => route(S, r));
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_acc_navfold', JSON.stringify({ Books: false, Outstandings: false, 'Period end': false, Setup: false })); } catch (_) {} }, OWNER);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(sc.id + ': ' + String(e.message).slice(0, 100)));
    try {
      await page.goto(base + sc.url, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(900);
      if (sc.open) { await page.locator('[data-testid^="crm-row"], [data-testid*="party-row"], tbody tr, [data-party-id]').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(900); }
      const got = await page.evaluate(scanInPage);
      got.forEach((e) => items.push(Object.assign(e, { screen: sc.id + (vp.w < 500 ? '@390' : ''), bank: !!sc.bank })));
    } catch (e) { errors.push(sc.id + ' ' + vp.w + ': ' + String(e.message).slice(0, 100)); }
    await ctx.close();
  }
  await browser.close(); srv.close();
  const problems = analyse(items);
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'icon-clash-scan.json'), JSON.stringify({ at: new Date().toISOString(), screens: SCREENS.length, elements: items.length, problems, items, errors }, null, 1));
  const counts = {}; problems.forEach((p) => { counts[p.kind] = (counts[p.kind] || 0) + 1; });
  console.log('SCAN screens ' + SCREENS.length + ' x2 widths · icon controls ' + items.length + ' · problems ' + problems.length + ' ' + JSON.stringify(counts) + ' · page errors ' + errors.length);
  console.log('\n| screen | element code | icon | label | action | problem |\n|---|---|---|---|---|---|');
  problems.forEach((p) => console.log('| ' + [p.screen, p.code || '', p.icon, p.words, p.detail, p.kind].map((x) => String(x || '').replace(/\|/g, '/')).join(' | ') + ' |'));
  errors.slice(0, 20).forEach((e) => console.log('ERR ' + e));
  process.exit(0);
})();
