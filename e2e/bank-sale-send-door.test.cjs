'use strict';
// @type: unit
/**
 * bank-sale-send-door.test.cjs - a customer sale raised from a bank line goes through the app's ONE send construct (sendChit, quiet), never its own createChit.
 *
 * FINDING   web #1060 put deps.api('createChit', ...) in cap-bank-post.js: a second chit-minting path (the owner, 10 Sep 2026: "never create a different path"); the api guard
 *           "nothing mints a chit except sendChit" failed and reddened every api PR. The web did not catch it: the same scan now runs here too (guard-one-mint-path.cjs).
 * OWNS      the proof that (1) postSaleBill hands the app's one send (CBChitSend.send, app/chit-send.js) the SAME body fields (counter bill: purpose order, recipients self, client_ref = the line ref, business_json.bank_line) and calls no api createChit,
 *           (2) a refusal said through onError becomes the line's why (never read as added), (3) a repeat answers duplicate, (4) with no sendChit handed in the line is refused in words,
 *           (5) CBChitSend.send makes the ONE createChit with that body (client_ref, manual_subject, business_json kept) and says a refusal through onError; app.html sendChit mints through CBChitSend.mint; the sheet hands the adapter CBChitSend.send; both pages load it
 * CALLED BY ci.yml (the unit checks): node e2e/bank-sale-send-door.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const assert = require('assert'), fs = require('fs'), path = require('path');
const POST = require('../public/app/cap-bank-post.js');
const { pageText } = require('./lib/page-text.cjs');
const src = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

const item = () => ({ ref: 'bank:abc-1', currency: 'AUD', line: { credit_minor: 110000, date: '2026-10-14', narration: 'HARBOUR CAFE EFT' }, event: { type: 'sale_bill', date: '2026-10-14', party: 'c1' }, tax: { rate: 10 }, party: { status: 'existing', id: 'c1', name: 'Harbour Cafe' } });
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
  assert.strictEqual(v.purpose, 'order'); assert.strictEqual(v.client_ref, 'bank:abc-1'); assert.strictEqual(v.business_json.bank_line, 'bank:abc-1'); assert.strictEqual(typeof v.onError, 'function');
  ok('the sale goes through the app\'s one send with the same body fields, and calls no createChit');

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
  assert.strictEqual(none.ok, false); assert.ok(/Reload it/.test(none.why));
  ok('a repeat press answers duplicate; with no sendChit the line says so in words');

  /* 5 · the construct: CBChitSend.send makes the one createChit with that body */
  const calls = [];
  globalThis.EP = {}; globalThis.txf = (words) => words;
  globalThis.api = async (key, opts) => { calls.push([key, opts]); if (key === 'createChit' && opts.body.client_ref === 'refuse') throw new Error('This bank line was already added.'); return { chit_id: 'k9', duplicate: opts.body.client_ref === 'again' }; };
  const SEND = require('../public/app/chit-send.js');
  const reply = await SEND.send(Object.assign({}, POST.saleBillBody(item(), 'c1', null)));
  const made = calls.filter((c) => c[0] === 'createChit');
  assert.strictEqual(made.length, 1); assert.strictEqual(calls.filter((c) => c[0] === 'defFreeze').length, 0, 'a chit citing nothing freezes nothing');
  const wire = made[0][1].body, want = POST.saleBillBody(item(), 'c1', null);
  assert.deepStrictEqual([wire.purpose, wire.client_ref, wire.manual_subject, wire.recipients, wire.line_items], [want.purpose, want.client_ref, want.manual_subject, want.recipients, want.line_items]);
  assert.strictEqual(wire.business_json.bank_line, 'bank:abc-1'); assert.strictEqual(wire.is_draft, false);
  assert.ok(reply && reply.chit_id === 'k9');
  const words = []; const sendReply = await SEND.send({ client_ref: 'refuse', recipients: [], line_items: [], onError: (w) => words.push(w) });
  assert.strictEqual(sendReply, null); assert.deepStrictEqual(words, ['This bank line was already added.']);
  assert.strictEqual(typeof EP.createChit, 'object', 'a page whose table lacks the endpoints gets them');
  const html = src('app.html'), sheet = src('app/cap-bank-sheet.js'), page = pageText('accounts.html');
  assert.ok(/CBChitSend\.mint\(v\)/.test(html) && !/async function cbFreezeTerms/.test(html), 'app.html sendChit mints through the one mint; the freeze lives there too');
  assert.ok(/sendChit: \(v\) => CBChitSend\.send\(v\)/.test(sheet), 'the sheet hands the adapter the one send');
  assert.ok(/chit-send\.js/.test(html) && /chit-send\.js/.test(page), 'both pages load it');
  assert.ok(/typeof EP !== 'undefined' \? EP/.test(src('app/chit-send.js')), "it reads the page's own EP (a top-level const on Accounts is not window.EP: browser proof 6 Dec, 'no endpoint createChit')");
  assert.ok(!/api\(\s*['"]createChit['"]|deps\.api\(\s*['"]createChit/.test(src('app/cap-bank-post.js').replace(/\/\*[\s\S]*?\*\//g, '')), 'cap-bank-post.js mints nothing');
  ok('CBChitSend.send makes the one createChit with the sale body, says a refusal through onError, both pages load it, app.html mints through it, cap-bank-post mints nothing');
  console.log(ran + ' passed');
})().catch((failure) => { console.error('FAIL', failure && failure.stack || failure); process.exit(1); });
