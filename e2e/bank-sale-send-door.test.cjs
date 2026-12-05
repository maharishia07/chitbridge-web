'use strict';
// @type: unit
/**
 * bank-sale-send-door.test.cjs - a customer sale raised from a bank line goes through the app's ONE send construct (sendChit, quiet), never its own createChit.
 *
 * FINDING   web #1060 put deps.api('createChit', ...) in cap-bank-post.js: a second chit-minting path (Athi, 10 Sep 2026: "never create a different path"); the api guard
 *           "nothing mints a chit except sendChit" failed and reddened every api PR. The web did not catch it: the same scan now runs here too (guard-one-mint-path.cjs).
 * OWNS      the proof that (1) postSaleBill hands sendChit the SAME body fields (counter bill: purpose order, recipients self, client_ref = the line ref, business_json.bank_line) and calls no api createChit,
 *           (2) a refusal said through onError becomes the line's why (never read as added), (3) a repeat answers duplicate, (4) with no sendChit handed in the line is refused in words,
 *           (5) sendChit in app.html carries the quiet mode and the client_ref / manual_subject passthroughs, and the sheet hands the adapter sendChit
 * CALLED BY ci.yml (the unit checks): node e2e/bank-sale-send-door.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert'), fs = require('fs'), path = require('path');
const POST = require('../public/app/cap-bank-post.js');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const item = () => ({ ref: 'bank:abc-1', line: { credit_minor: 110000, date: '2026-10-14', narration: 'HARBOUR CAFE EFT' }, event: { type: 'sale_bill', date: '2026-10-14', party: 'c1' }, tax: { rate: 10 }, party: { status: 'existing', id: 'c1', name: 'Harbour Cafe' } });
const noApi = () => { throw new Error('the sale must not call api() itself'); };

(async () => {
  /* 1 · the same body through sendChit, quiet, no createChit of its own */
  const sent = [];
  const post = POST.adapter({ api: noApi, who: { role: 'owner' }, sendChit: async (v) => (sent.push(v), { chit_id: 'k1' }) });
  const done = await post(item());
  assert.strictEqual(done.ok, true, JSON.stringify(done));
  assert.strictEqual(sent.length, 1);
  const body = POST.saleBillBody(item(), 'c1', null), v = sent[0];
  ['recipients', 'purpose', 'subject', 'manual_subject', 'client_ref', 'business_json', 'line_items'].forEach((key) => assert.deepStrictEqual(v[key], body[key], key + ' is the same as the body the door has always taken'));
  assert.strictEqual(v.purpose, 'order'); assert.strictEqual(v.client_ref, 'bank:abc-1'); assert.strictEqual(v.business_json.bank_line, 'bank:abc-1'); assert.strictEqual(v.quiet, true);
  ok('the sale goes through sendChit (quiet) with the same body fields, and calls no createChit');

  /* 2 · a refusal said through onError is the line's why, never "added" */
  const refused = await POST.adapter({ api: noApi, who: { role: 'owner' }, sendChit: async (w) => { w.onError('This bank line was already added.'); return null; } })(item());
  assert.strictEqual(refused.ok, false); assert.strictEqual(refused.why, 'This bank line was already added.');
  const silent = await POST.adapter({ api: noApi, who: { role: 'owner' }, sendChit: async () => null })(item());
  assert.strictEqual(silent.ok, false); assert.ok(silent.why);
  ok('a refusal (words or none) is a refused line, never read as added');

  /* 3 · a repeat answers duplicate; 4 · no construct handed in = said in words */
  const twice = await POST.adapter({ api: noApi, who: { role: 'owner' }, sendChit: async () => ({ duplicate: true }) })(item());
  assert.strictEqual(twice.ok, true); assert.strictEqual(twice.duplicate, true);
  const none = await POST.adapter({ api: noApi, who: { role: 'owner' } })(item());
  assert.strictEqual(none.ok, false); assert.ok(/update/.test(none.why));
  ok('a repeat press answers duplicate; with no sendChit the line says so in words');

  /* 5 · the construct itself */
  const html = src('app.html'), sheet = src('app/cap-bank-sheet.js'), at = html.indexOf('async function sendChit(v)'), fn = html.slice(at, html.indexOf('CTR-245', at));
  assert.ok(/v\.quiet/.test(fn) && /v\.client_ref/.test(fn) && /v\.manual_subject/.test(fn), 'sendChit has the quiet mode and the two passthroughs');
  assert.ok(/if \(v\.quiet\) return reply;/.test(fn) && /if \(!v\.quiet\) busyShow/.test(fn) && /if \(!v\.quiet\) busyHide\(\)/.test(fn), 'quiet skips the overlay, the modal close and the repaint');
  assert.ok(/sendChit: \(v\) => sendChit\(v\)/.test(sheet), 'the sheet hands the adapter the one construct');
  assert.ok(!/api\(\s*['"]createChit['"]|deps\.api\(\s*['"]createChit/.test(src('app/cap-bank-post.js').replace(/\/\*[\s\S]*?\*\//g, '')), 'cap-bank-post.js mints nothing');
  ok('sendChit carries quiet + passthroughs, the sheet injects it, cap-bank-post mints nothing');
  console.log(ran + ' passed');
})().catch((failure) => { console.error('FAIL', failure && failure.stack || failure); process.exit(1); });
