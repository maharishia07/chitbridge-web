'use strict';
/**
 * e2e/walk-bank-phone-notice-live.cjs — the opening-balance notice on the Bank page at 390 and 1366, against a REAL api on a box (27 Dec 2026).
 * A statement whose lines are dated before the books start draws the notice; every button's words must stay inside its button, and the sentence about the earlier lines must read across, not down one word at a time.
 * Pictures: notice-<PICTURE>-390.png and -1366.png (PICTURE = before | after).
 * env: API (the box's api, never production), OWNER (@test seat), CODE (the tester code), WEB (repo root, default this repo), PICTURE.
 */
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const API = process.env.API || '', CODE = process.env.CODE, OWNER = process.env.OWNER, PICTURE = process.env.PICTURE || 'now';
if (/railway|vercel/i.test(API)) throw new Error('STOP: production is never a target');
if (!API || !CODE || !OWNER) throw new Error('API, CODE and OWNER are needed');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let pass = 0, fail = 0;
const ok = (what, cond, info) => { if (cond) pass++; else fail++; console.log((cond ? '  ok   ' : '  FAIL ') + what + (info === undefined ? '' : ' :: ' + String(info).slice(0, 700))); };

function call(method, pathname, body) {
  return new Promise((res, rej) => {
    const data = body ? JSON.stringify(body) : '';
    const sent = http.request(API + pathname, { method, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), 'x-device-id': 'walk-notice' } }, (got) => {
      let text = '';
      got.on('data', (chunk) => (text += chunk));
      got.on('end', () => { let parsed = {}; try { parsed = JSON.parse(text); } catch (_) { parsed = { raw: text.slice(0, 200) }; } res({ status: got.statusCode, body: parsed }); });
    });
    sent.on('error', rej);
    sent.end(data);
  });
}
function serve() {
  const target = new URL(API);
  const server = http.createServer((request, response) => {
    const url = request.url.split('?')[0];
    if (url === '/config.js') { response.writeHead(200, { 'content-type': 'text/javascript' }); return response.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') {
      const headers = Object.assign({}, request.headers, { host: target.host });
      delete headers.origin;
      const up = http.request({ host: target.hostname, port: target.port, path: request.url, method: request.method, headers }, (got) => { response.writeHead(got.statusCode, got.headers); got.pipe(response); });
      up.on('error', (failure) => { response.writeHead(502); response.end(String(failure.message)); });
      return request.pipe(up);
    }
    const file = url === '/' ? path.join(ROOT, 'index.html') : path.join(PUB, decodeURIComponent(url).replace(/^[/]+/, ''));
    if ((url !== '/' && !file.startsWith(PUB)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((res) => server.listen(0, '127.0.0.1', () => res({ server, base: 'http://127.0.0.1:' + server.address().port })));
}
const statement = ['Account No: 50100123456789', 'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
  '14/12/26,SMS ALERT CHARGES Q3,,14/12/26,23.60,,126629.20', '15/12/26,SMS ALERT CHARGES YEARLY,,15/12/26,99.00,,126530.20'].join('\n');
const NOTICE = '[data-testid="bank-opening-check"]', CUR = '[data-testid="bank-currency"]', ALL = '[data-testid="bank-summary-all"]';

async function load(browser, base, session, viewport) {
  const context = await browser.newContext({ viewport, locale: 'en-IN', timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
  await context.route(/railway\.app/, (route) => route.abort());
  await context.addInitScript((kept) => { try { localStorage.setItem('cb_sess', JSON.stringify(kept)); localStorage.setItem('cb_api_base', location.origin); localStorage.setItem('cb_device_id', 'walk-notice'); } catch (_) { /* a blank page has no storage */ } }, session);
  const page = await context.newPage();
  page.on('pageerror', (failure) => console.log('  page error: ' + failure.message.slice(0, 200)));
  await page.goto(base + '/accounts.html#bank');
  const add = page.getByRole('button', { name: /Add a statement|Load another statement/ });
  await add.or(page.locator('#bk_preset:visible')).first().waitFor({ timeout: 30000 });
  if (!(await page.locator('#bk_preset:visible').count())) await add.first().click();
  await page.waitForSelector('[data-testid="bank-file"]', { state: 'attached', timeout: 15000 });
  if (await page.locator('#bk_preset:visible').count()) await page.selectOption('#bk_preset', 'hdfc');
  await page.setInputFiles('[data-testid="bank-file"]', { name: 'statement-' + Date.now() + '.csv', mimeType: 'text/csv', buffer: Buffer.from(statement) }); // clock-ok: the clock only makes the file name unique
  await page.waitForSelector([CUR, ALL, NOTICE].join(', '), { timeout: 20000 });
  if (await page.locator(CUR).count()) { await page.fill(CUR, 'INR'); await page.click('[data-testid="bank-currency-go"]'); }
  await page.waitForSelector([ALL, NOTICE].join(', '), { timeout: 20000 });
  if (await page.locator(ALL).count()) await page.click(ALL);
  await page.waitForSelector(NOTICE, { timeout: 20000 });
  await page.evaluate(() => new Promise((r) => requestIdleCallback(() => requestIdleCallback(() => r(true), { timeout: 3000 }), { timeout: 3000 })));
  return page;
}
/** what a person would see wrong: words outside their button, a button or the notice past the screen, a sentence squeezed to a column */
const look = (page) => page.evaluate(() => {
  const box = document.querySelector('[data-testid="bank-opening-check"]'), wide = window.innerWidth;
  const buttons = [...box.querySelectorAll('button')].map((button) => {
    const at = button.getBoundingClientRect(), range = document.createRange();
    range.selectNodeContents(button);
    const words = range.getBoundingClientRect();
    return { say: button.textContent.slice(0, 30), spills: words.top < at.top - 1 || words.bottom > at.bottom + 1 || words.left < at.left - 1 || words.right > at.right + 1, out: at.right > wide + 1 || at.left < -1 };
  });
  const note = box.querySelector('[data-testid="bank-opening-before"]');
  return { buttons, note: note ? Math.round(note.getBoundingClientRect().width) : null, box: Math.round(box.getBoundingClientRect().width), tall: Math.round(box.getBoundingClientRect().height) };
});

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, base } = await serve(), browser = await chromium.launch();
  try {
    await call('POST', '/api/signin/ask', { mode: 'login', email: OWNER });
    const got = await call('POST', '/api/signin/verify', { mode: 'login', email: OWNER, otp: CODE });
    if (!got.body.token) throw new Error('owner sign-in ' + got.status);
    const session = Object.assign({ role: 'entity' }, got.body);
    for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
      const page = await load(browser, base, session, viewport), seen = await look(page), at = viewport.width + ': ';
      await page.locator(NOTICE).evaluate((node) => node.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: path.join(SHOTS, 'notice-' + PICTURE + '-' + viewport.width + '.png') });
      ok(at + 'every button keeps its words inside itself', seen.buttons.length > 1 && seen.buttons.every((button) => !button.spills), JSON.stringify(seen.buttons));
      ok(at + 'no button runs off the screen', seen.buttons.every((button) => !button.out), JSON.stringify(seen.buttons));
      ok(at + 'the sentence about the earlier lines reads across', seen.note !== null && seen.note >= 220, 'its width ' + seen.note + ', the notice ' + seen.box + ' wide, ' + seen.tall + ' tall');
      await page.context().close();
    }
  } catch (failure) {
    ok('the walk ran to its end', false, failure.message);
  } finally {
    await browser.close();
    server.close();
    console.log('walk bank-phone-notice-live: ' + pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
})();
