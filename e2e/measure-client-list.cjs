#!/usr/bin/env node
/**
 * e2e/measure-client-list.cjs — how long an accountant's firm waits for its client list, on a real api: the time to the first row (3 first opens, 3 reloads), where the first words stand beside the real heading, and every request of one first open with its time and size.
 *
 * OWNS      a measurement, not a verdict: it writes shots/measure.json and passes when the rows arrive
 * CALLED BY toolset/sit-box-run.sh e2e --live (env API and SESS from walk.env); skips itself without them
 * OWNER     cb-reports
 * CARD      23-speed/first-open
 *
 * The line to the page's files is slowed to 40 ms a request and 20 Mbit (a fair line, not this machine's own disk); the api is beside the walk, so its time is the server's work alone.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const W =require('./lib/walk.cjs');
const API = process.env.API, SESS = process.env.SESS;
if (!API || !SESS) {
  console.log('measure-client-list: skipped, no live api named');
  process.exit(78);
}
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
const SHOTS = path.join(__dirname, 'shots');
const ROW = '[data-testid^="firmbank-row-"], [data-testid^="practice-row-"]';

W.run('measure-client-list', async (w) => {
  const out = { first: [], reload: [], frame: null, requests: [] };

  /** a fresh browser signed in as the firm, its line slowed; api calls go to the live api */
  async function open(holdMs) {
    const ctx = await w.browser.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(/\/config\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.CB_API = location.origin;' }));
    await ctx.route(/\/(api\/|health)/, async (r) => {
      const u = new URL(r.request().url());
      if (/events\/stream/.test(u.pathname)) return r.abort();
      const headers = Object.assign({}, r.request().headers());
      delete headers.origin;
      delete headers.referer;
      headers['x-device-id'] = 'walk-compare-device';
      if (holdMs && /books-grants\/practice/.test(u.pathname)) await new Promise((go) => setTimeout(go, holdMs));
      return r.fulfill({ response: await r.fetch({ url: API + u.pathname + u.search, headers }) });
    });
    await ctx.addInitScript((s) => { try { if (!localStorage.getItem('cb_sess')) localStorage.setItem('cb_sess', s); } catch (_) {} }, SESS);
    const page = await ctx.newPage();
    const line = await ctx.newCDPSession(page);
    await line.send('Network.enable');
    await line.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 2500000, uploadThroughput: 1000000 });
    return { ctx, page };
  }

  async function toFirstRow(page, go) {
    const began = Date.now();
    await go();
    await page.waitForSelector(ROW, { timeout: 90000 });
    return Date.now() - began;
  }

  /** the walk's own page server behind one that sends text compressed, as deploy/nginx.conf does (its default level, 1; the same types; from 1024 bytes) */
  const squeezed = http.createServer((q, r) => {
    http.get(w.base + q.url, (from) => {
      const parts = [];
      from.on('data', (part) => parts.push(part));
      from.on('end', () => {
        let body = Buffer.concat(parts);
        const type = from.headers['content-type'] || '';
        const head = { 'content-type': type, 'cache-control': 'no-store' };
        if (body.length >= 1024 && /text\/|javascript|json|svg/.test(type)) { body = zlib.gzipSync(body, { level: 1 }); head['content-encoding'] = 'gzip'; }
        r.writeHead(from.statusCode, head);
        r.end(body);
      });
    });
  });
  await new Promise((go) => squeezed.listen(0, '127.0.0.1', go));
  const packed = 'http://127.0.0.1:' + squeezed.address().port;

  await w.step('gzip', 'The first row with the files compressed, three first opens and three reloads, in turns with the plain ones', async () => {
    const plain = [], small = [];
    for (let n = 0; n < 3; n += 1) {
      for (const [base, into] of [[w.base, plain], [packed, small]]) {
        const { ctx, page } = await open(0);
        let bytes = 0;
        page.on('requestfinished', async (request) => { if (!/\/api\//.test(request.url())) bytes += await request.sizes().then((s) => s.responseBodySize).catch(() => 0); });
        const first = await toFirstRow(page, () => page.goto(base + '/', { waitUntil: 'commit' }));
        const sent = bytes;
        into.push({ first, reload: await toFirstRow(page, () => page.reload({ waitUntil: 'commit' })), sent });
        await ctx.close();
      }
    }
    out.gzip = { plain, compressed: small };
    return { ok: plain.length === 3 && small.length === 3, saw: JSON.stringify(out.gzip) };
  });
  squeezed.close();

  await w.step('times', 'The first row of the client list, three first opens and three reloads', async () => {
    for (let n = 0; n < 3; n += 1) {
      const { ctx, page } = await open(0);
      const log = [], began = Date.now();
      page.on('requestfinished', async (request) => {
        const timing = request.timing();
        const size = await request.sizes().then((s) => s.responseBodySize).catch(() => null);
        log.push({ url: new URL(request.url()).pathname + new URL(request.url()).search, at: Math.round(timing.startTime - began), ms: Math.round(timing.responseEnd), bytes: size });
      });
      out.first.push(await toFirstRow(page, () => page.goto(w.base + '/', { waitUntil: 'commit' })));
      if (!n) out.requests = log.slice().sort((a, b) => a.at - b.at);
      out.rows = await page.locator(ROW).count();
      if (!n) await page.screenshot({ path: path.join(SHOTS, 'measure-list.png') });
      out.reload.push(await toFirstRow(page, () => page.reload({ waitUntil: 'commit' })));
      await ctx.close();
    }
    return { ok: out.first.length === 3 && out.reload.length === 3, saw: JSON.stringify({ first: out.first, reload: out.reload, rows: out.rows, requests: out.requests.length }) };
  });

  const places = [{ name: '1366', width: 1366, height: 768, known: false }, { name: '390', width: 390, height: 844, known: false }, { name: '1366-known-firm', width: 1366, height: 768, known: true }];
  for (const place of places) await w.step('frame-' + place.name, 'The first words stand where the page draws its own waiting heading, ' + place.name, async () => {
    const { ctx, page } = await open(45000); /* the list is held back, so the page's own waiting heading stands to be measured */
    await page.setViewportSize({ width: place.width, height: place.height });
    if (place.known) await ctx.addInitScript((s) => { try { localStorage.setItem('cb_practice_hint', '1:' + JSON.parse(s).token.slice(-12)); } catch (_) {} }, SESS);
    let release;
    const held = new Promise((go) => { release = go; });
    await page.route(/\/app\/shell\.js/, async (r) => { await held; await r.continue(); });
    const box = (selector) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), text: el.textContent.trim() }; }, selector);
    await page.evaluate(() => 0);
    await page.goto(w.base + '/', { waitUntil: 'commit' });
    await page.waitForSelector('#boot p', { timeout: 3000 }).catch(() => {});
    const early = { words: await box('#boot p'), heading: await box('#boot h2') };
    await page.screenshot({ path: path.join(SHOTS, 'measure-frame-early-' + place.name + '.png') });
    release();
    await page.waitForSelector('#bp_wait', { timeout: 30000 }).catch(() => {});
    const real = { words: await box('#bp_wait p'), heading: await box('#bp_wait h2') };
    await page.screenshot({ path: path.join(SHOTS, 'measure-frame-real-' + place.name + '.png') });
    out.frame = Object.assign(out.frame || {}, { [place.name]: { early, real } });
    await ctx.close();
    const near = (a, b) => (!a && !b) || (!!a && !!b && Math.abs(a.x - b.x) <= 3 && Math.abs(a.y - b.y) <= 3 && a.text === b.text);
    return { ok: !!(early.words && real.words) && near(early.words, real.words) && near(early.heading, real.heading), saw: JSON.stringify({ early, real }) };
  });

  fs.writeFileSync(path.join(SHOTS, 'measure.json'), JSON.stringify(out, null, 1));
});
