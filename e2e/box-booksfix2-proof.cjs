'use strict';
/* e2e/box-booksfix2-proof.cjs — the booksfix2-1224 proof ON a SIT box (24 Dec 2026). Run in the Playwright image with --network host, once per tree (TAG red = develop's public/, TAG green = this branch's).
 * Reads a test shop that already holds 1,000 bank lines and one reversed journal (made through the api's own doors by the lane's seeding script); posts NOTHING.
 * It RECORDS facts (FACT lines, one JSON each) and pictures at 1366 x 768; the same script walks both trees, so red and green are read side by side:
 *   T-account: lines drawn, where each side's Total stands against the window, the Totals' words against the sums the api carried (two carried figures, never added here)
 *   Day book: the reversal words and links in every View as · Ledger: the same on the bank Statement · Tax close: what the page says when a period the shop does not have is asked.
 * ID        BKS031P
 * OWNER     cb-accounting
 * OWNS      the booksfix2-1224 box proof (facts + pictures; no posting)
 * CALLED BY  a lane by hand on a booked SIT box (scp + a literal ssh run line); never CI
 * FLOW      token file → serve WEB/public with /api proxied → walk Ledgers (T), Day book, Tax close → FACT lines + shots
 * CARD      14-accounting/books
 * RISK      read only
 * env: API (the box api, never production) · WEB (tree with public/) · TOKEN_FILE ({token, email}) · TAG · OUT. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const API = process.env.API, OUT = process.env.OUT || '/out', TAG = process.env.TAG || 'run';
const DEVICE = process.env.DEVICE || 'sitfull-device-0001';
if (!API || /railway|vercel/i.test(API)) throw new Error('STOP: API names a SIT box api; production is never a target');
const ROOT = process.env.WEB || path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const fact = (what, value) => console.log('FACT ' + TAG + ' ' + what + ' ' + JSON.stringify(value));
const pause = (ms) => new Promise((answer) => setTimeout(answer, ms));
/** the page server: this tree's public/, with /api sent on to the box api */
function serve() {
  return http.createServer((q, answer) => {
    const url = q.url.split('?')[0];
    if (url === '/config.js') { answer.writeHead(200, { 'content-type': 'text/javascript' }); return answer.end('window.CB_API = location.origin;'); }
    if (url.startsWith('/api/') || url === '/health') {
      const target = new URL(API);
      const forwarded = http.request({ host: target.hostname, port: target.port, path: q.url, method: q.method, headers: Object.assign({}, q.headers, { host: target.host }) }, (resp) => { answer.writeHead(resp.statusCode, resp.headers); resp.pipe(answer); });
      forwarded.on('error', (e) => { answer.writeHead(502); answer.end(String(e.message)); });
      return q.pipe(forwarded);
    }
    const filePath = path.join(PUB, decodeURIComponent(url).replace(/^[/]+/, ''));
    if (!filePath.startsWith(PUB) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { answer.writeHead(404); return answer.end('no'); }
    answer.writeHead(200, { 'content-type': TYPES[path.extname(filePath)] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(answer);
  });
}
/** what the T shows now: lines in the DOM, each Total's words and whether it stands inside the window, the count line, the sums the api carried */
const tFacts = () => {
  const t = document.querySelector('[data-testid="tac"]'); if (!t) return { t: false };
  const high = window.innerHeight, seen = (n) => { if (!n) return null; const r = n.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), in_window: r.top >= 0 && r.bottom <= high, words: n.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) }; };
  const totals = Array.from(t.querySelectorAll('[data-testid^="tac-total"]')), host = document.getElementById('lg_t1'), reply = host && host.__tReply;
  const rowBoxes = Array.from(t.querySelectorAll('.tac-rows')).map((n) => ({ client: n.clientHeight, scroll: n.scrollHeight }));
  return { lines: t.querySelectorAll('[data-testid^="tac-debit-"],[data-testid^="tac-credit-"]').length, totals: totals.map(seen), count_line: (t.querySelector('[data-testid="tac-count"]') || {}).textContent || null, differ: !!t.querySelector('[data-testid="tac-mismatch"],[data-testid="tac-lines-differ"]'),
    row_boxes: rowBoxes, page_high: document.documentElement.scrollHeight, window_high: high, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    carried: reply ? { opening_minor: reply.opening_minor, closing_minor: reply.closing_minor, totals: reply.totals || null, total: reply.total, held: (reply.lines || []).length } : null,
    reversal_words: (t.textContent.match(/revers(ed by|es) [A-Z]+\/[\w/-]+/gi) || []).slice(0, 4), reversal_links: t.querySelectorAll('[data-testid^="tac-rev-"] a').length };
};
/** the reversal words and links one Day book or ledger view shows */
const revFacts = (sel) => {
  const box = document.querySelector(sel); if (!box) return { box: false };
  const shown = (n) => !!(n.offsetWidth || n.offsetHeight || n.getClientRects().length);
  const chips = Array.from(box.querySelectorAll('[data-testid^="db-rev-"]:not([data-testid^="db-rev-link-"]),[data-testid$="-rev"]')).filter(shown);
  return { words: Array.from(new Set((box.innerText.match(/(Reversed by|Reverses|reversed by|reverses) [A-Z]+\/[\w/-]+/g) || []))).slice(0, 6), chips: chips.length, links: chips.reduce((n, c) => n + c.querySelectorAll('a').length, 0), evidence_chips: Array.from(box.querySelectorAll('[data-testid^="ev-chip-"]')).filter(shown).slice(0, 3).map((n) => n.getAttribute('data-testid').slice(8) + ': ' + n.textContent.trim()) };
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const held = JSON.parse(fs.readFileSync(process.env.TOKEN_FILE, 'utf8'));
  const sess = { token: held.token, role: 'entity', name: 'Booksfix Scale Test', entity: 'Booksfix Scale Test' };
  const srv = serve(); await new Promise((answer) => srv.listen(0, '127.0.0.1', answer));
  const base = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.WIDE || 1366), height: Number(process.env.HIGH || 768) }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block', colorScheme: 'light' });
  await ctx.addInitScript(([s, id]) => { if (!localStorage.getItem('cb_seeded')) { localStorage.setItem('cb_seeded', '1'); localStorage.setItem('cb_device_id', id); localStorage.setItem('cb_sess', JSON.stringify(s)); localStorage.setItem('cb_theme', 'light'); localStorage.removeItem('cb.lg.viewas'); localStorage.removeItem('cb.db.viewas'); } }, [sess, DEVICE]);
  await ctx.route('http://localhost:3000/**', async (answer) => { if (answer.request().url().includes('/events/stream')) return answer.abort(); const u = new URL(answer.request().url()); const hs = Object.assign({}, answer.request().headers()); delete hs.origin; delete hs.referer; hs['x-device-id'] = DEVICE; return answer.fulfill({ response: await answer.fetch({ url: base + u.pathname + u.search, headers: hs }) }); });
  const page = await ctx.newPage(), threw = [], ledgerReads = [];
  page.on('pageerror', (e) => threw.push(e.message));
  page.on('request', (q) => { if (/\/api\/books\/ledger\/1500/.test(q.url())) ledgerReads.push(Date.now()); });
  page.on('response', (answer) => { if (answer.status() >= 400 && !/returns/.test(answer.url())) console.log('HTTP ' + answer.status() + ' ' + answer.url().slice(0, 140)); });
  const shot = (name) => page.screenshot({ path: OUT + '/' + TAG + '-' + name + '.png', fullPage: false });

  /* C02 (rehearsal critic): ONLY=journal draws just the Day book's Journal view at the asked width and says which column heads are shown */
  if (process.env.ONLY === 'journal') {
    await page.goto(base + '/accounts.html#daybook'); await pause(4000);
    await page.evaluate(() => { if (typeof bkTab === 'function') bkTab('daybook'); }); await pause(5000);
    const journalTab = page.locator('[data-testid="db-viewas-J"]');
    if (await journalTab.count()) { await journalTab.click(); await pause(3000); }
    fact('journal at ' + (process.env.WIDE || 1366), await page.evaluate(() => ({ window_wide: innerWidth, heads: Array.from(document.querySelectorAll('th')).filter((n) => n.offsetParent).map((n) => n.textContent.trim()).filter(Boolean).slice(0, 12), sideways: document.documentElement.scrollWidth - innerWidth, columns_button: (Array.from(document.querySelectorAll('button')).find((n) => /Columns/.test(n.textContent) && n.offsetParent) || { textContent: '' }).textContent.trim() })));
    await shot('c02-journal-' + (process.env.WIDE || 1366));
    fact('page errors', threw);
    await browser.close(); srv.close(); return;
  }

  /* 3 · the T-account of the bank, 1,000 lines */
  await page.goto(base + '/accounts.html#ledgers'); await pause(4000);
  await page.evaluate(() => { if (typeof bkTab === 'function') bkTab('ledgers'); }); await pause(3000);
  await page.evaluate(() => bkLtPick('1500')); await pause(4000);
  fact('ledger statement reversal words', await page.evaluate(revFacts, '#lg_out'));
  await shot('01-statement');
  const before = ledgerReads.length, t0 = Date.now();
  await page.locator('[data-testid="lg-view-T"]:visible').click();
  await page.waitForSelector('[data-testid="tac"]', { timeout: 90000 }); await pause(2500);
  fact('T first paint', Object.assign({ ms_to_paint: Date.now() - t0 - 2500, ledger_reads: ledgerReads.length - before }, await page.evaluate(tFacts)));
  await shot('02-T-1366-first');
  const boxes = await page.locator('.tac-rows').count();
  if (boxes) {
    for (let turn = 0; turn < 40; turn++) {
      const moved = await page.evaluate(() => { let any = false; document.querySelectorAll('.tac-rows').forEach((n) => { if (n.scrollTop + n.clientHeight < n.scrollHeight - 2) any = true; n.scrollTop = n.scrollHeight; }); return any; });
      await pause(1200);
      if (turn === 1) { fact('T after two scrolls', await page.evaluate(tFacts)); await shot('03-T-1366-scrolled'); }
      const whole = await page.evaluate(() => { const h = document.getElementById('lg_t1'); return !!(h && h.__tReply && !h.__tReply.next); });
      if (whole && !moved) break;
    }
    fact('T every page read', Object.assign({ ledger_reads: ledgerReads.length - before }, await page.evaluate(tFacts)));
    await shot('04-T-1366-whole-foot');
  } else {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await pause(800);
    fact('T scrolled to the page foot', await page.evaluate(tFacts)); await shot('03-T-1366-page-foot');
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await page.locator('[data-testid="lg-view-S"]:visible').click(); await pause(2500);

  /* 1 · the Day book, every View as */
  await page.evaluate(() => bkTab('daybook')); await pause(5000);
  fact('day book default view', await page.evaluate(revFacts, 'body'));
  fact('day book strip', await page.evaluate(() => Array.from(document.querySelectorAll('[data-testid^="db-strip"],[data-testid^="ev-count"],[data-testid*="nosource"],[data-testid*="no-source"],[data-testid*="nodoc"]')).map((n) => n.getAttribute('data-testid') + ': ' + n.textContent.replace(/\s+/g, ' ').trim().slice(0, 80)).slice(0, 8)));
  await shot('05-daybook-table');
  for (const key of ['J', 'B', 'C', 'A']) {
    const tab = page.locator('[data-testid="db-viewas-' + key + '"]');
    if (!(await tab.count())) { fact('day book view ' + key, { tab: false }); continue; }
    await tab.click(); await pause(3000);
    fact('day book view ' + key, await page.evaluate(revFacts, 'body'));
    await shot('06-daybook-' + key);
  }
  const jump = page.locator('[data-testid^="db-rev-link-"]:visible').first();
  if (await jump.count()) { const to = (await jump.textContent()).trim(); await jump.click(); await pause(1500); fact('day book link pressed', { to, focused: await page.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute('data-testid') || a.getAttribute('data-no') || a.tagName) : null; }) }); }

  /* 4 · the tax close asked for a period the shop does not have */
  await page.evaluate(() => bkTab('gstclose')); await pause(6000);
  fact('tax close as opened', await page.evaluate(() => ({ period: PE_RET.r && PE_RET.r.period && PE_RET.r.period.period, asked_card: !!document.querySelector('[data-testid="pr-asked-refused"]'), strip: Array.from(document.querySelectorAll('[data-testid*="evid"],[data-testid*="receipt"],[data-testid*="nosource"]')).map((n) => n.getAttribute('data-testid') + ': ' + n.textContent.replace(/\s+/g, ' ').trim().slice(0, 80)).slice(0, 6), no_receipt_words: (document.body.innerText.match(/\d[\d,]* (with )?no receipt/gi) || []).slice(0, 4) })));
  await shot('07-tax-close-opened');
  const asked = await page.evaluate(async () => { PE_RET.q = Object.assign({}, PE_RET.q, { period: '2026-12', frequency: 'quarterly' }); let reply = null, threw = null; try { reply = await peReturnLoad(); } catch (failure) { threw = (failure.data && failure.data.code) || failure.message; } if (reply) peReturnPaint(reply); const card = document.querySelector('[data-testid="pr-asked-refused"]'); return { asked: '2026-12 quarterly', threw, answered: reply && reply.period && reply.period.period, page_says: card ? card.innerText.replace(/\s+/g, ' ').trim() : null, card_in_window: card ? card.getBoundingClientRect().bottom <= window.innerHeight && card.getBoundingClientRect().top >= 0 : null }; });
  fact('tax close asked 2026-12 quarterly', asked);
  await page.evaluate(() => { const card = document.querySelector('[data-testid="pr-asked-refused"]'); if (card) card.scrollIntoView({ block: 'center' }); }); await pause(600);
  await shot('08-tax-close-asked');
  fact('page errors', threw);
  await browser.close(); srv.close();
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(2); });
