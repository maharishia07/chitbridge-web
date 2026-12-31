/* walk-firm-journals.cjs - THE MANUAL JOURNALS OF EVERY CLIENT PAINTED: the firm's Home in a real browser, the button "Journals n", the waiting journal whole, a stand-in api answering inside the page.
 * NOT a signed-in run against a server: the answers are made here in the shape lib/books-journal-list.js gives (proved apart on a real database); names and figures are invented.
 * Nothing leaves the browser: config.js is replaced with the stand-in's own address and every other outside address is stopped.
 * Proof: the journal to approve stands whole with its accounts and both totals before Approve; the writer's own has no Approve; Send back asks a reason; no table without a row; in sight at laptop and
 * phone width; AA contrast; a list that could not be read is said in words and never "0 journals"; every word goes through the string layer T( = tx ).
 * Covers public/app/books-journals-all.js.
 * Pictures: e2e/shots/firm-journals-{1366,390}.png
 * Run: node e2e/walk-firm-journals.cjs
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public'), SHOTS = path.join(__dirname, 'shots');
const UNIT = path.join(ROOT, 'public', 'app', 'books-journals-all.js'); /* the unit walked: the page has to ask for it */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) { pass++; console.log('  ok  ' + what); } else { fail++; console.log('  XX  ' + what); } };

const client = { entity_id: '00000000-0000-4000-8000-000000000001', name: 'Saltbush Test Trading (demo)' };
const lines = [
  { code: '6010', name: 'Rent', side: 'dr', amount_minor: 10000, currency: 'AUD' },
  { code: '2200', name: 'GST paid on purchases', side: 'dr', amount_minor: 1000, currency: 'AUD' },
  { code: '1100', name: 'Bank', side: 'cr', amount_minor: 11000, currency: 'AUD' }
];
const row = (over) => Object.assign({ client, state: 'waiting', mine: false, draft_id: null, body_hash: 'h', action_id: 'a1', entry_id: null, journal_no: null, date: '2026-12-10', narration: 'Rent for December', total_minor: 11000, currency: 'AUD', author_name: 'Priya (demo)', approver_name: null, return_reason: null, lines }, over);
const ROWS = [
  row({}),
  row({ action_id: 'a2', mine: true, narration: 'Written by me' }),
  row({ state: 'draft', action_id: null, draft_id: 'd1', body_hash: null, narration: 'A draft with no amount', total_minor: null, currency: null, lines: undefined }),
  row({ state: 'draft', action_id: null, draft_id: 'd2', body_hash: null, narration: 'Accrued electricity', total_minor: 88000, credit_minor: 88000, lines: [{ code: '6020', name: 'Electricity', side: 'dr', amount_minor: 88000, currency: 'AUD' }, { code: '2300', name: 'Accrued expenses', side: 'cr', amount_minor: 88000, currency: 'AUD' }] }),
  row({ state: 'returned', action_id: 'a4', narration: 'Sent back one', returned_by: 'Arun (demo)', return_reason: 'Wrong account', lines: undefined }),
  row({ state: 'posted', action_id: 'a3', entry_id: 'e1', journal_no: 'MJ/2026-27/000001', narration: 'Posted one', approver_name: 'Arun (demo)', lines: undefined }),
  row({ state: 'posted', action_id: null, entry_id: 'e2', journal_no: 'MJ/2026-27/000002', narration: 'Typed by the business', author_name: null, by_client: true, lines: undefined })
];
const list = (rows) => ({ rows, total: rows.length, page: 1, limit: 50, has_more: false, clients: 1, unreadable: 0, cut: 0, waiting_for_me: rows.filter((r) => r.state === 'waiting' && !r.mine).length,
  counts: ['waiting', 'draft', 'returned', 'posted', 'withdrawn'].reduce((c, state) => Object.assign(c, { [state]: rows.filter((r) => r.state === state).length }), { moved_in: rows.length ? 2203 : 0 }) });
/* one client whose bank agrees: the button stands in that view's title row, and a firm with no client is another screen */
const held = { entity_id: client.entity_id, name: client.name, country: 'AU', role: 'auditor', grant: { can_see_costs: true, read_only: true }, health: { status: 'good', words: 'Doing well', reasons: [] },
  bank_books: { state: 'agree', statement_missing: false, months: [], difference: [], accounts: [{ account_id: '00000000-0000-4000-8000-000000009001', code: '1100', name: 'Bank', label: null, state: 'agree', statement_to: '2026-11-30', days_old: 27, currency: 'AUD', bank_minor: 1000000, books_minor: 1000000, bank_minus_books_minor: 0, missing_months: [], open_lines: 0 }], open_lines: 0 } };
const practice = { rule: 'x', words: {}, today: '2026-12-27', band: { pipeline: [], health: [] }, clients: [held], total: 1, page: 1, limit: 200, has_more: false, truncated: false, ended: [], own_trade: false, bank_books: { tiles: { clients: 1, agree: 1, differ: 0, statement_missing: 0, not_checked: 0, difference: [] } } };
const token = () => { const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); return b64({ alg: 'none' }) + '.' + b64({ identity_id: 'ent-firm', identity_type: 'entity', exp: 4102444800 }) + '.x'; };
const reply = (route, body, status) => route.fulfill({ status: status || 200, contentType: 'application/json', body: JSON.stringify(body) });

async function open(browser, base, width, height, journals) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [], sent = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 200)));
  const loaded = [], native = [];
  page.on('dialog', (dialog) => { native.push(dialog.type()); dialog.dismiss(); });
  page.on('request', (request) => loaded.push(new URL(request.url()).pathname));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort()); /* registered first: the later routes win */
  await page.route('**/config.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.CB_API = location.origin;' }));
  await page.route('**/api/**', (route) => {
    const at = new URL(route.request().url());
    if (at.pathname === '/api/books-grants/journals') return journals(route);
    if (at.pathname === '/api/network-offers') return reply(route, require('./lib/contract.cjs').example('GET /api/network-offers')); /* the Network page reads it before it paints */
    if (at.pathname.indexOf('/api/books-actions/') === 0) { sent.push({ path: at.pathname, body: route.request().postDataJSON() }); return reply(route, { ok: true }); }
    if (at.pathname === '/api/books-grants/practice') return reply(route, practice);
    if (at.pathname === '/api/entities/me') return reply(route, { is_practice: true, entity: { display_name: 'Wattle Ridge Practice (demo)', currency_code: 'AUD', country: 'AU' } });
    return reply(route, route.request().method() === 'GET' ? {} : { ok: true });
  });
  await page.addInitScript((tok) => {
    localStorage.setItem('cb_practice_hint', '1:' + tok.slice(-12));
    localStorage.setItem('cb_sess', JSON.stringify({ token: tok, identity_id: 'ent-firm', identity_type: 'entity', display_name: 'Wattle Ridge Practice (demo)' }));
    localStorage.setItem('cb_books_form', 'firmbank');
    localStorage.setItem('cb_locale', 'en-AU');
  }, token());
  await page.goto(base + '/network.html#work');
  return { context, page, errors, sent, loaded, native };
}

async function look(browser, base, width, height) {
  const tag = String(width);
  const { context, page, errors, sent, loaded, native } = await open(browser, base, width, height, (route) => reply(route, list(ROWS)));
  const door = await page.waitForSelector('[data-testid="jn-door"]', { timeout: 25000 }).then((node) => node.textContent(), () => '');
  ok(door === 'Journals 1', tag + ': the button counts what waits on this reader: "' + door + '" (errors: ' + errors.slice(0, 3).join(' | ') + ')');
  if (!door) { await context.close(); return; }
  ok(loaded.indexOf('/' + path.relative(PUB, UNIT).split(path.sep).join('/')) >= 0, tag + ': the page asked for the unit under walk');
  await page.click('[data-testid="jn-door"]');
  await page.waitForSelector('[data-testid="jn-waiting-a1"]', { timeout: 15000 });
  await page.waitForSelector('[data-testid="jn-row-e1"]', { timeout: 15000 });
  ok((await page.locator('[data-testid="jn-clients"]').textContent()) === '‹ Back to Client work', tag + ': the way back says where it goes');
  await page.click('[data-testid="jn-clients"]'); await page.waitForSelector('[data-testid="practice-list"]', { timeout: 15000 });
  ok(await page.evaluate("location.pathname + location.hash") === '/network.html#work' && await page.locator('[data-testid="jn-row-e1"]').count() === 0, tag + ': Back lands on Client work, the view it was opened from');
  await page.click('[data-testid="jn-door"]'); await page.waitForSelector('[data-testid="jn-row-e1"]', { timeout: 15000 });
  await page.click('[data-testid="jn-new"]'); /* the stand-in's one client is read only: nobody is offered */
  ok(await page.locator('[data-testid="jn-pick-none"]').count() === 1 && await page.locator('[data-jn-client]').count() === 0, tag + ': a client this seat may only look at is not offered, said in a sentence');
  await page.click('[data-testid="jn-pick-no"]');
  const tabs = (await page.locator('[data-jn-state]').allTextContents()).join(' | ');
  ok(tabs === 'All | Waiting 2 | Drafts 2 | Sent back 1 | Posted 2 | Withdrawn 0 | Moved in 2203', tag + ': what waits comes first and every tab carries its count: ' + tabs);
  const card = await page.locator('[data-testid="jn-waiting-a1"]').textContent();
  ok(/Rent/.test(card) && /GST paid on purchases/.test(card) && (card.match(/110\.00/g) || []).length >= 3, tag + ': the journal stands whole, both totals, before Approve');
  ok(await page.locator('[data-testid="jn-waiting-a2"] [data-testid="jn-approve"]').count() === 0 && await page.locator('[data-testid="jn-waiting-a2"] [data-testid="jn-mine"]').count() === 1, tag + ': the writer has no Approve on their own');
  const fit = await page.evaluate(() => ({ wide: document.documentElement.scrollWidth, right: Math.round(document.querySelector('[data-jn-approve]').getBoundingClientRect().right) }));
  ok(fit.wide <= width + 1 && fit.right <= width, tag + ': in sight without sideways scroll (page ' + fit.wide + ', Approve right ' + fit.right + ')');
  await page.screenshot({ path: path.join(SHOTS, 'firm-journals-' + tag + '.png') });
  const contrast = await page.evaluate(() => {
    const parts = (colour) => colour.match(/[\d.]+/g).map(Number);
    const light = (colour) => parts(colour).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))).reduce((sum, v, k) => sum + v * [0.2126, 0.7152, 0.0722][k], 0);
    const behind = (node) => { for (let at = node; at; at = at.parentElement) { const c = getComputedStyle(at).backgroundColor, p = parts(c); if (p.length < 4 || p[3] > 0) return c; } return 'rgb(255,255,255)'; };
    return ['[data-testid="journals-all"] h2', '[data-testid^="jn-waiting-"] td', '[data-testid="jn-mine"]', '[data-jn-approve]', '[data-testid="jn-back"]'].map((sel) => {
      const node = document.querySelector(sel);
      if (!node || !node.offsetParent) return [sel, null];
      const a = light(getComputedStyle(node).color), b = light(behind(node));
      return [sel, Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100];
    });
  });
  ok(contrast.every(([, ratio]) => ratio !== null && ratio >= 4.5), tag + ': AA contrast of the words ' + JSON.stringify(contrast));
  const through = await page.evaluate(() => {
    const own = window.tx;
    window.tx = (words) => '~' + words; /* the product's own string layer, wrapped for one redraw */
    document.querySelector('[data-testid="jn-back"]').click();
    const said = document.querySelector('[data-testid="jn-back-send"]').textContent;
    window.tx = own;
    return said;
  });
  ok(through.charAt(0) === '~', tag + ': the words go through the string layer: ' + through);
  await page.fill('[data-testid="jn-reason"]', 'Wrong month');
  await page.click('[data-testid="jn-back-send"]');
  await page.waitForTimeout(800);
  ok(sent.length === 1 && /\/a1\/return$/.test(sent[0].path) && sent[0].body.reason === 'Wrong month' && sent[0].body.store_id === client.entity_id, tag + ': Send back goes to that journal of that client with the reason');
  const back = await page.locator('[data-testid="jn-row-a4"]').textContent();
  ok(/By Priya \(demo\) · Sent back by Arun \(demo\): Wrong account/.test(back), tag + ': who wrote it stays, and the reason stands under the name of who sent it back: ' + back);
  const theirs = await page.locator('[data-testid="jn-row-e2"]').textContent();
  ok(/By the client/.test(theirs), tag + ': an entry the business wrote says so: ' + theirs);
  const draft = await page.locator('[data-testid="jn-draft-d2"]').textContent();
  ok(/Electricity/.test(draft) && /Accrued expenses/.test(draft) && (draft.match(/880\.00/g) || []).length === 4, tag + ': a draft stands with its amount, its lines and both totals');
  ok(await page.locator('[data-testid="jn-draft-d1"] [data-testid="jn-send"]').count() === 0 && /No lines typed yet/.test(await page.locator('[data-testid="jn-draft-d1"]').textContent()), tag + ': a draft with no line says so and cannot be sent');
  await page.click('[data-testid="jn-draft-d2"] [data-testid="jn-send"]');
  const box = await page.waitForSelector('[data-testid="confirm"]', { timeout: 5000 }).then((node) => node.textContent(), () => '');
  ok(/Send this journal for approval\?/.test(box) && box.indexOf(client.name) >= 0 && /880\.00/.test(box) && (await page.locator('[data-testid="confirm-ok"]').textContent()) === 'Send for approval', tag + ': the product asks with title, client and amount, and the button names the act');
  await page.screenshot({ path: path.join(SHOTS, 'firm-journals-ask-' + tag + '.png') });
  await page.click('[data-testid="confirm-cancel"]');
  await page.waitForTimeout(500);
  ok(sent.length === 1, tag + ': Cancel sends nothing');
  await page.click('[data-testid="jn-draft-d2"] [data-testid="jn-send"]');
  await page.click('[data-testid="confirm-ok"]');
  await page.waitForTimeout(800);
  ok(sent.length === 2 && /\/drafts\/d2\/send$/.test(sent[1].path) && sent[1].body.store_id === client.entity_id, tag + ': the Yes sends that draft of that client');
  ok(native.length === 0, tag + ': no grey browser box');
  await page.click('[data-testid="jn-state-waiting"]');
  await page.waitForTimeout(800);
  await context.close();
}

/** nothing to show: a sentence, never an empty table; the tabs keep the list's style; rows held back for a lack of right are never called "no journals" */
async function none(browser, base) {
  for (const held of [0, 1]) {
    const { context, page } = await open(browser, base, 1366, 768, (route) => reply(route, Object.assign(list([]), { held_back: held })));
    await page.waitForSelector('[data-testid="jn-door"]', { timeout: 25000 });
    await page.click('[data-testid="jn-door"]');
    await page.waitForSelector('[data-testid="jn-state-all"]', { timeout: 15000 });
    await page.waitForTimeout(800);
    const note = await page.locator('[data-testid="jn-note"]').textContent();
    if (held) ok(/1 client not shown: costs not shared with you\./.test(note) && await page.locator('[data-testid="jn-none"]').count() === 0, 'held back: said once, never "no journals": ' + note);
    else ok(await page.locator('[data-testid="jn-none"]').count() === 1 && !/not shown/.test(note), 'no journals: a sentence');
    ok(await page.locator('#jn_list table').count() === 0 && await page.locator('#cblist_css').count() === 1, 'no table, and the tabs wear the list style');
    await context.close();
  }
}

/** the list read fails after the button was drawn: said in words, never an empty list */
async function unread(browser, base) {
  let asked = 0;
  const { context, page } = await open(browser, base, 1366, 768, (route) => { asked += 1; return asked === 1 ? reply(route, list(ROWS)) : reply(route, {}, 500); });
  await page.waitForSelector('[data-testid="jn-door"]', { timeout: 25000 });
  await page.click('[data-testid="jn-door"]');
  const said = await page.waitForSelector('[data-testid="jn-why"]', { timeout: 15000 }).then((node) => node.textContent(), () => '');
  ok(/could not|couldn't/i.test(said) && await page.locator('[data-testid="jn-none"]').count() === 0, 'a list that could not be read is said in words: ' + said.slice(0, 120));
  await context.close();
}

/** the switch off (404): no button at all */
async function off(browser, base) {
  const { context, page } = await open(browser, base, 1366, 768, (route) => reply(route, {}, 404));
  await page.waitForTimeout(6000);
  ok(await page.locator('[data-testid="jn-door"]').count() === 0, 'the server says off: no button');
  await context.close();
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = http.createServer((request, response) => {
    const rel = decodeURIComponent(request.url.split('?')[0]).replace(/^\/+/, '');
    const file = (!rel || rel === 'index.html') ? path.join(ROOT, 'index.html') : path.join(PUB, rel);
    if (((!file.startsWith(PUB)) && file !== path.join(ROOT, 'index.html')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); return response.end('no'); }
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch();
  for (const [width, height] of [[1366, 768], [390, 844]]) await look(browser, base, width, height);
  await none(browser, base);
  await unread(browser, base);
  await off(browser, base);
  await browser.close();
  server.close();
  console.log(pass + ' passed, ' + fail + ' failed (firm journals walk)');
  process.exit(fail ? 1 : 0);
})().catch((error) => { console.error('FAIL', error.stack || error); process.exit(1); });
