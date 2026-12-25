/* walk-crm-dues-facts.cjs — the Parties list paints the dues facts api #2007 sends (DISP-G1 / P1-1b): the disputed part, the supplier's own late day, no terms,
 * and NOTHING when the key is null (a cost-blind reader or an older api). One stand-in api answering inside the page (pattern: boot-ledger-on.cjs), at 1366 and 390.
 * Runs on a SIT box (sh toolset/sit-box-run.sh <box> e2e <ref> e2e/walk-crm-dues-facts.cjs), never on the laptop. OUT=<dir> says where the shots go. */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = process.env.OUT || path.join(__dirname, 'shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  XX  ' + m); } };
const books = require('./lib/books-api.cjs');
const C = require('./lib/contract.cjs');
const crmApi = require('./lib/crm-api.cjs');
const json = (r, status, o) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
const tok = (c) => { const e = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); return e({ alg: 'none' }) + '.' + e(c) + '.x'; };
const OWNER = { token: tok({ identity_id: 'ent-M', identity_type: 'entity' }), role: 'entity', name: 'Coastal', entity: 'Coastal Supplies' };
const row = (id, no, name, roles, o) => Object.assign({ party_id: id, party_no: no, display_name: name, roles, kind: 'business', user_id: null, bridge_id: null, on_chitbridge: false, why_not: 'local', tax_ids: [], groups: [], txn_count: 3, last_at: '2026-12-01T00:00:00Z', balance_minor: 0 }, o);
const ROWS = [
  row('p-dis', 'C-0001', 'Disputing Dairy', ['customer'], { balance_minor: 100000, oldest_due: '2026-09-01', dues_overdue: true, disputed_minor: 25000 }),
  row('p-sup', 'S-0001', 'Late Supplier', ['supplier'], { balance_minor: -48165, supplier_oldest_due: '2026-10-05', supplier_overdue: true }),
  row('p-not', 'S-0002', 'No Terms Supplier', ['supplier'], { balance_minor: -9000, supplier_no_terms: true }),
  row('p-nul', 'C-0002', 'Plain Customer', ['customer'], { balance_minor: 5000 })
];
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '');
    const f = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!f.startsWith(PUB)) && f !== path.join(ROOT, 'index.html')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const b = await chromium.launch();
  for (const vp of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
    const ctx = await b.newContext({ viewport: vp, locale: 'en-AU', timezoneId: 'Australia/Sydney', serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route('**/api/**', (r0) => { const r = C.wrap(r0);
      const p = new URL(r.request().url()).pathname;
      if (p === '/api/entities/me') return json(r, 200, { entity: { display_name: 'Coastal Supplies', currency_code: 'AUD', country: 'AU', capabilities: [], ledger_on: true } });
      if (p === '/api/books/daybook') return json(r, 200, books.daybook([]));
      if (p === '/api/books/health') return json(r, 200, books.health());
      if (p === '/api/books/todo') return json(r, 200, []);
      if (p === '/api/crm/parties') return json(r, 200, crmApi.list(ROWS));
      if (p === '/api/crm/followups') return json(r, 200, crmApi.followups([]));
      return json(r, 200, {});
    });
    await ctx.addInitScript((s) => { try { localStorage.setItem('cb_sess', JSON.stringify(s)); } catch (_) {} }, OWNER);
    const p = await ctx.newPage();
    await p.goto(base + '/crm.html');
    await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
    await p.waitForSelector('[data-testid^="party-due-"]', { state: 'attached', timeout: 15000 }).catch(() => {});
    const text = (id) => p.locator('[data-testid="party-due-' + id + '"]').first().innerText().catch(() => '');
    const label = vp.width + ': ';
    const dis = await text('p-dis'), sup = await text('p-sup'), not = await text('p-not'), nul = await text('p-nul');
    ok(/In dispute/.test(dis) && /250/.test(dis), label + 'a disputed part is said with its amount (' + dis.replace(/\s+/g, ' ') + ')');
    ok(/overdue since/.test(sup) && /5 Oct|2026-10-05|05\/10|Oct/.test(sup), label + 'a supplier we owe says late since its own oldest due day (' + sup.replace(/\s+/g, ' ') + ')');
    ok(/no terms/i.test(not) && !/late|overdue/.test(not), label + 'a supplier with no terms says so, never late (' + not.replace(/\s+/g, ' ') + ')');
    ok(!/dispute|overdue|late|no terms/i.test(nul) && /\d/.test(nul), label + 'a null key paints nothing, never 0 (' + nul.replace(/\s+/g, ' ') + ')');
    await p.screenshot({ path: path.join(SHOTS, 'crm-dues-facts-' + vp.width + '.png') });
    await ctx.close();
  }
  ok(...C.finish());
  await b.close(); srv.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
