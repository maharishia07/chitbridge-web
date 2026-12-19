/* circle-error-codes.cjs — STORED TEST for the auditor-circle error capture (the owner 7 Dec 2026: "error capture 74% to 100%"). The static measure is e2e/guard-circle-errors.cjs;
 * this is its runtime twin: for each screen family of the circle, ONE read is forced to fail (only that call, a 500 problem body with a code) and the screen must paint the
 * standard failure with data-cb-error-code, never a blank pane. Seats: the owner, and the auditor (a firm owner acting for a client: ?acting=<store>&role=auditor). 1366 px.
 * OWNS the proof that a failed circle read says why. CALLED BY a SIT box: sh C:/dev/toolset/sit-box-run.sh <box> e2e <web-ref> e2e/circle-error-codes.cjs   (OUT=<dir> for shots)
 * FLOW: a stand-in api answers every read with {} except the forced one; the page is opened at the family's screen; the first [data-cb-error-code] inside the screen is the pass. */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = process.env.OUT || path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs'); /* every answer the stand-in serves for a route in the api contract is checked (e2e/contract.cjs holds this) */
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const json = (r, status, o) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(Object.assign({ exp: Math.floor(Date.now() / 1000) + 86400 }, c)); };
const OWNER = { token: tok({ identity_id: 'ent-CL', identity_type: 'entity' }), role: 'entity', name: 'Eastlake owner', entity: 'Eastlake Fresh', country: 'AU', currency: 'AUD' };
const CLIENT = 'ent-CL';
const FORCED = { code: 'ERR-FORCED-01', error: 'Internal Server Error', message: 'Forced failure for the error-capture test.', detail: 'Forced failure for the error-capture test.', hint: 'Try again.', request_id: 'req-forced-1' };
/* one row per screen family: the page, the read to fail (path regex), and what must carry the code. `who` limits a family to the seats it is open to. */
const CASES = [
  { fam: 'bank home (statements)', aud: true, url: '/accounts.html#/bank', block: /\/api\/books\/bank\/statement-files/ },
  { fam: 'ledgers', url: '/accounts.html#/ledgers', block: /\/api\/books\/accounts$/ },
  { fam: 'day book', url: '/accounts.html#/daybook', block: /\/api\/books\/daybook$/ },
  { fam: 'trial balance', url: '/accounts.html#/tb', block: /\/api\/books\/trial-balance/ },
  { fam: 'receivables (dues)', url: '/accounts.html#/receivables', block: /\/api\/books\/dues/ },
  { fam: 'month lock (periods)', aud: true, url: '/accounts.html#/lock', block: /\/api\/books\/periods/ },
  { fam: 'tax close (return)', url: '/accounts.html#/gstclose', block: /\/api\/books\/returns/ },
  { fam: 'collections (finance)', url: '/finance.html', block: /\/api\/books\/dues/ },
  { fam: 'payables (finance)', url: '/finance.html#payables', block: /\/api\/books\/dues/ },
  { fam: 'cheques (finance)', url: '/finance.html#cheques', block: /\/api\/books\/cheques/ },
  { fam: 'parties (CRM)', url: '/crm.html', block: /\/api\/crm\/parties$/ },
  { fam: 'follow-ups (CRM)', url: '/crm.html#followups', block: /\/api\/crm\/followups/ }
];
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch();
  for (const seat of ['owner', 'auditor']) {
    for (const c of CASES) {
      const ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
      let hit = 0;
      await ctx.route('**/api/**', (route) => {
        const r = C.wrap(route);
        const p = new URL(r.request().url()).pathname, m = r.request().method();
        if (c.block.test(p) && m === 'GET') { hit++; return json(r, 500, FORCED); }
        if (p === '/api/entities/me') return json(r, 200, { entity: { display_name: 'Eastlake Fresh', currency_code: 'AUD', ledger_on: true, country: 'AU' } });
        if (p === '/api/books-grants') return json(r, 200, { given: [], received: [{ grant_id: 'g1', grantor_entity: CLIENT, grantor_name: 'Eastlake Fresh', preset: 'auditor', state: 'live', revoked_at: null, ended_at: null }] });
        if (p === '/api/books/health') return json(r, 200, Object.assign(books.health(), { year: { fiscal_year: '2026-27', from: '2026-07-01', start_month: 7 } }));
        if (p === '/api/books/dues') return json(r, 200, books.dues([]));
        if (p === '/api/books/periods') return json(r, 200, books.periods([]));
        if (p === '/api/books/accounts') return json(route, 200, { accounts: [{ account_id: 'acc-G', code: 'G-BANK', name: 'Bank accounts', is_group: true, role: null, parent_code: null, active: true }, { account_id: 'acc-1500', code: '1500', name: 'Bank', is_group: false, role: 'bank', parent_code: 'G-BANK', active: true, nature: 'asset' }] });
        if (p === '/api/books/todo') return json(r, 200, []);
        return json(route, 200, {}); /* the empty stand-in answer of a read this test does not look at (not held to the contract; the answers above are) */
      });
      await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, OWNER);
      const p = await ctx.newPage();
      const url = seat === 'auditor' && /accounts\.html/.test(c.url) ? c.url.replace('accounts.html', 'accounts.html?acting=' + CLIENT + '&role=auditor') : c.url;
      if (seat === 'auditor' && !c.aud) { await ctx.close(); continue; } /* the auditor seat's menu offers the Bank and the Month lock (audbank.cjs): the other families are the owner's */
      await p.goto(base + url);
      let coded = 0;
      try { await p.waitForSelector('[data-cb-error-code="ERR-FORCED-01"]', { timeout: 12000 }); coded = await p.locator('[data-cb-error-code="ERR-FORCED-01"]').count(); } catch (_) { /* reported below */ }
      const text = ((await p.textContent('body').catch(() => '')) || '').replace(/\s+/g, ' ').trim();
      ok(hit > 0, seat + ' · ' + c.fam + ': the forced read was asked (' + hit + ')');
      ok(coded > 0, seat + ' · ' + c.fam + ': paints data-cb-error-code (' + coded + ' nodes), never a blank');
      ok(text.length > 40, seat + ' · ' + c.fam + ': the page is not blank');
      if (!coded) await p.screenshot({ path: path.join(SHOTS, 'err-' + seat + '-' + c.fam.replace(/\W+/g, '-') + '.png') });
      await ctx.close();
    }
  }
  await b.close(); srv.close();
  ok(...C.finish());
  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
