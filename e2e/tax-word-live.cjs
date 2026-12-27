/* tax-word-live.cjs - who may say "I hold the tax invoice", on a SIT box. env: SHOP, FIRM (json from seed.cjs), API, OUT.
 * HAND  four costs 45.00 + 89.00 + 45.00 + 99.00 = 278.00 out. GST 4.09 + 8.09 + 4.09 + 9.00 = 25.27. Under A$82.50 needs no word: 8.18 claimed, 17.09 waits until a seat that may say it does.
 *       SHOP A: the firm posts with the box NOT ticked, a proposing seat, an auditor and a cut connection are refused the confirm press, the firm confirms: 25.27 claimed, nothing waits, her name and the firm on the two entries.
 * CALLED BY a SIT box (not CI). Never production: lib/live-harbour.cjs refuses it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail */
'use strict';
// @type: system
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
const L = require('./lib/live-harbour.cjs');
if (!process.env.SHOP || !process.env.FIRM) { console.log('SKIP: SHOP and FIRM are not set: this runs on a SIT box'); process.exit(0); }
const OUT = process.env.OUT || 'e2e/shots';
const shop = JSON.parse(fs.readFileSync(process.env.SHOP, 'utf8')), firm = JSON.parse(fs.readFileSync(process.env.FIRM, 'utf8'));
const flat = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const id = (testid) => '[data-testid="' + testid + '"]';
let pass = 0, fail = 0;
const ok = (cond, message) => { if (cond) { pass++; console.log('  ok  ' + message); } else { fail++; console.log('  XX  ' + message); } };
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
const text = async (page, testid) => flat(await page.locator(id(testid)).first().innerText().catch(() => ''));
const DEVICE = process.env.CB_DEVICE_ID || 'sitfull-device-0001';
async function call(route, token, body, extra, method) {
  const res = await fetch(process.env.API + route, { method: method || (body ? 'POST' : 'GET'), headers: Object.assign({ authorization: 'Bearer ' + token, 'x-device-id': DEVICE }, body ? { 'content-type': 'application/json' } : {}, extra), body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const said = (answer) => answer.status + ' ' + flat(JSON.stringify(answer.body)).slice(0, 220);
const asFirm = (role) => ({ 'x-books-for': shop.entity, 'x-books-store': shop.entity, 'x-books-role': role || 'adviser' });
let grantId = '';
async function give() {
  const asked = await call('/api/network/connections', firm.token, { childBridgeId: shop.bridge, type: 'agency' });
  const edge = asked.body && (asked.body.id || (asked.body.edge && asked.body.edge.id));
  if (edge) await call('/api/network/connections/' + edge + '/approve', shop.token, {});
  const grant = await call('/api/books-grants', shop.token, { grantee: firm.entity, preset: 'adviser', posting: 'adviser_posts', purpose: 'accountant of the books', expires_at: '2027-03-31', consent: true });
  grantId = (grant.body && (grant.body.grant_id || grant.body.id || (grant.body.grant && (grant.body.grant.grant_id || grant.body.grant.id)))) || '';
  console.log('  .. connect ' + asked.status + ' · grant ' + said(grant));
}
/** the firm posts the four through the books' own batch door, saying nothing of a tax invoice */
async function postFour() {
  const rows = [['05', 40.91, 409], ['08', 80.91, 809], ['12', 40.91, 409], ['15', 90, 900]]; /* the page's own body: the NET as amount, the tax inside the figure */
  const events = rows.map(([day, net, tax], n) => ({ kind: 'expense', class: 'fuel', paid_from: 'bank', date: '2026-10-' + day, amount: net, input_tax_minor: tax, narration: 'BLUE DEPOT', client_ref: 'bank:taxword-' + n, tax_invoice: 'not_asked' }));
  let posted = { status: 200 };
  for (const one of events) if (posted.status < 300) posted = await call('/api/books/events', firm.token, one, asFirm()); /* one by one: the door every version of the server opens to a posting firm */
  console.log('  .. the firm posts four: ' + posted.status + ' ' + flat(JSON.stringify(posted.body)).slice(0, 700));
  return posted;
}
const book = async () => (await call('/api/books/daybook?from=2026-10-01&to=2026-12-31&limit=50', shop.token)).body.entries || [];
const press = (role, token) => call('/api/books/tax-invoice/confirm', token || firm.token, { all: true, from: '2026-10-01', to: '2026-12-31' }, asFirm(role));
const STAFF_NAME = 'Priya Sample';
/** a person the firm adds to its own team, signed in: the token their press carries */
async function staffSeat() {
  const key = 'priya' + Date.now().toString(36).slice(-4);
  const made = await call('/api/actors', firm.token, { display_name: STAFF_NAME, actor_key: key, access_level: 'editor', whole_entity: true });
  const otp = made.body.dev_otp || made.body.otp || (made.body.delivery && made.body.delivery.otp);
  const signed = await call('/api/actors/login', null, { username: key + '@' + firm.handle, otp });
  console.log('  .. staff added ' + made.status + ' · signed in ' + signed.status + (signed.body.token ? '' : ' ' + said(signed)) + (otp ? '' : ' · ' + said(made)));
  return signed.body.token || null;
}
async function refusedSeats() {
  const auditor = await press('auditor');
  ok(auditor.status === 403, 'the firm asking as auditor is refused (' + said(auditor) + ')');
  const off = await call('/api/books-grants/' + grantId, shop.token, { posting: 'owner_approves' }, null, 'PATCH');
  const proposing = await press();
  ok(off.status < 300 && proposing.status === 403, 'a seat that only proposes is refused (' + said(proposing) + ')');
  const on = await call('/api/books-grants/' + grantId, shop.token, { posting: 'adviser_posts', consent: true }, null, 'PATCH');
  console.log('  .. posting back: ' + said(on));
}
/** the owner's Day book and return: what waits, and the name on the entry */
async function ownerSees(browser, base, label) {
  const { page } = await L.open(browser, base, shop.token, { width: 1366, height: 768 }, 'Rig Australia shop', '/accounts.html#gstclose', 'body');
  await page.waitForTimeout(9000);
  const quarter = page.locator('#content select').filter({ hasText: 'FY27 Q2' }).first();
  if (await quarter.count()) { await quarter.selectOption(await quarter.locator('option').evaluateAll((list) => list.filter((one) => /FY27 Q2/.test(one.textContent))[0].value)); await page.waitForTimeout(8000); }
  await shot(page, label + '-bas');
  const waiting = await text(page, 'pr-credit-waiting'), whole = flat(await page.locator('#content').innerText());
  console.log('  .. ' + label + ' return says waiting: "' + waiting + '" | ' + whole.slice(0, 400));
  await page.evaluate(() => { location.hash = '#daybook'; });
  await page.waitForTimeout(9000);
  const chip = page.locator('[data-ev-chip], button.ev').first();
  const chips = await page.locator('button.ev').count();
  for (let n = 0; n < chips; n++) {
    await page.locator('button.ev').nth(n).click();
    await page.waitForTimeout(600);
    const line = await text(page, 'ev-held');
    if (line) { await shot(page, label + '-who'); console.log('  .. the entry says: ' + line); return { waiting, whole, line }; }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
  }
  await shot(page, label + '-daybook');
  return { waiting, whole, line: '', chips, chip };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await give();
  const { base } = await L.serve(), browser = await chromium.launch();
  try {
    const posted = await postFour();
    ok(posted.status < 300, 'the four are posted by the firm');
    const before = await ownerSees(browser, base, '1-before');
    ok(/17\.09/.test(before.waiting) && !before.line, 'before: 17.09 waits and no entry names anyone (saw "' + before.waiting + '")');
    await refusedSeats();
    const staff = process.env.STAFF ? firm.staff_token || await staffSeat() : null; /* the box's sign-in code is not this walk's to hold: the token comes with the firm's json where it can */
    if (process.env.STAFF) ok(!!staff, 'the firm\'s staff person is signed in');
    const done = await press(undefined, staff);
    ok(done.status === 200 && done.body.confirmed === 2, 'the firm confirms the two entries already posted (' + said(done) + ')');
    const entries = await book(), held = entries.map((one) => one.evidence && one.evidence.held).filter(Boolean);
    console.log('  .. held in the day book answer: ' + JSON.stringify(held));
    ok(held.length === 2 && held.every((one) => one.by_name && one.by_firm), 'two entries carry her name and the firm\'s');
    if (staff) ok(held.length === 2 && held.every((one) => one.by_name === STAFF_NAME && one.by_firm !== STAFF_NAME), 'a firm staff person is named by their own name, then the firm (' + held.map((one) => one.by_name + ' / ' + one.by_firm).join('; ') + ')');
    const after = await ownerSees(browser, base, '2-after');
    ok(!after.waiting && /25\.27/.test(after.whole), 'after: nothing waits and 25.27 is claimed');
    const who = !held[0] ? '' : held[0].by_name === held[0].by_firm ? held[0].by_name : held[0].by_name + ', ' + held[0].by_firm;
    ok(!!who && after.line.indexOf('Tax invoice held: ' + who) === 0 && after.line.split(held[0].by_firm).length === 2, 'the entry says who and the day, the firm named once (saw "' + after.line + '")');
    const cut = await call('/api/books-grants/' + grantId + '/revoke', shop.token, {});
    const gone = await press();
    ok(cut.status < 300 && gone.status === 403, 'a cut connection is refused (' + said(gone) + ')');
  } catch (failure) {
    fail++;
    console.log('  XX  the walk stopped: ' + String(failure && failure.message).slice(0, 400));
  }
  console.log(pass + ' ok, ' + fail + ' failed');
  await browser.close().catch(() => {});
  process.exit(fail ? 1 : 0);
})().catch((failure) => { console.log('ERR ' + failure.stack); process.exit(1); });
