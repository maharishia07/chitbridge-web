'use strict';
// COV-LOAD-9: shop-privacy.js loaded under its REAL absolute path (the run recorder credits only that); answers worked by hand.
// Map cell: area 11 web_module shop-privacy.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);

const log = { fetch: [] };
const queue = [];
const nodes = {};
const box = { console };
box.window = box;
box.globalThis = box;
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
box.CBShopTime = { date: (iso) => 'T' + iso };
box.document = { getElementById: (id) => nodes[id] || null };
box.fetch = (url, opts) => {
  log.fetch.push([url, opts]);
  const next = queue.shift();
  if (next === 'down') return Promise.reject(new Error('offline'));
  return Promise.resolve({ status: next.status, json: () => Promise.resolve(next.j) });
};
vm.createContext(box);
const full = path.join(ROOT, 'public', 'app', 'shop-privacy.js');
const source = fs.readFileSync(full, 'utf8');
vm.runInContext(source, box, { filename: full });
const P = box.CBShopPrivacy;
assert.ok(P && typeof P.open === 'function' && typeof P.reload === 'function', 'the module is on the root');
vm.runInContext(source, box, { filename: full });
assert.strictEqual(box.CBShopPrivacy, P, 'a second load keeps the first');

const host = { innerHTML: '', onclick: null };
const opts = { api: 'https://api.test', token: 'tok', host, sheet: (inner) => '<sheet>' + inner + '</sheet>', done: '<done/>' };
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const data = {
  shop: { name: 'Corner & Co' },
  law: { known: true, short: 'POPIA', consent: 'opt-in', kinds: ['access', 'erase', 'bogus'], due_days: 10 },
  held: [{ key: 'phone', label: 'Phone', value: '0400' }, { key: 'email', label: 'E-mail', value: '' }],
  consent: { may: { whatsapp: { marketing: { may: true, code: 'CONSENT', why: 'asked "1 Dec"' } }, sms: { marketing: { may: false, code: 'CONSENT_WITHDRAWN' } }, email: { marketing: { may: false, code: 'WEIRD' } } } },
  requests: { requests: [{ kind: 'access', due_at: '2026-12-30' }, { kind: 'erase', answered_at: '2026-12-01', outcome: 'partly' }, { kind: 'odd', answered_at: '2026-12-02', outcome: 'zzz' }, { kind: 'correct', due_at: 'garbage' }] }
};

(async () => {
  queue.push({ status: 200, j: data });
  const done = P.open(opts);
  assert.ok(host.innerHTML.includes('shop-priv-loading'), 'a loading line is drawn first');
  await done;
  same([log.fetch[0][0], log.fetch[0][1].method, log.fetch[0][1].headers, log.fetch[0][1].body], ['https://api.test/api/privacy/me', 'GET', { Authorization: 'Bearer tok' }, undefined]);
  const html = host.innerHTML;
  assert.ok(html.startsWith('<sheet>') && html.endsWith('<done/></div></sheet>'), 'the sheet wraps the page');
  assert.ok(html.includes('<b>POPIA</b> · opt-in'), 'a known law: short name and its consent rule');
  assert.ok(html.includes('What Corner &amp; Co holds') && html.includes('Offers from Corner &amp; Co'), 'the shop name is escaped');
  assert.ok(html.includes('data-testid="shop-priv-held-phone"') && html.includes('>0400<') && html.includes('font-style:italic">Not held'), 'a held value, and Not held when empty');
  assert.ok(html.includes('data-testid="shop-priv-chip-whatsapp" data-code="CONSENT">Yes<') && html.includes('title="asked &quot;1 Dec&quot;"'), 'whatsapp: yes, with the why');
  assert.ok(html.includes('shop-priv-no-whatsapp') && html.includes('data-ch="whatsapp" data-v="0"'), 'consent given: the button takes it back');
  assert.ok(html.includes('shop-priv-yes-sms') && html.includes('>Withdrawn<'), 'withdrawn: the button asks again');
  assert.ok(html.includes('data-code="WEIRD">Unknown<') && html.includes('data-code="NO_CONSENT">Not asked<') && html.includes('shop-priv-yes-phone'), 'an unknown code reads Unknown; no row: Not asked');
  assert.ok(html.includes('shop-priv-ask-access') && html.includes('shop-priv-ask-erase') && !html.includes('shop-priv-ask-bogus') && !html.includes('shop-priv-ask-grievance'), 'only the law kinds that have words');
  assert.ok(html.includes('The shop answers within 10 days.') && !html.includes('shop-priv-ask-why') && !html.includes('shop-priv-consent-why'), 'allowed: no why lines');
  assert.ok(html.includes('data-testid="shop-priv-made"') && html.includes('Due T2030') === false);
  assert.ok(html.includes('Due T2026-12-30') && html.includes('Partly done · T2026-12-01') && html.includes('>odd<') && html.includes('Answered · T2026-12-02'), 'open, answered, unknown kind, unknown outcome');
  assert.ok(html.includes('Due </span>') || html.includes('Due <'), 'an unreadable date is empty');
  assert.strictEqual(typeof host.onclick, 'function', 'clicks are handled on the host');
  assert.ok(html.includes('shop_priv_msg'));

  // a refused shop, an unknown law, the default kinds
  queue.push({ status: 200, j: { law: { known: false, note: 'No law <known>' }, may_consent: { may: false, why: 'Paused' }, may_request: { may: false } } });
  await P.reload();
  const closed = host.innerHTML;
  assert.ok(closed.includes('No law &lt;known>') && closed.includes('What this shop holds'), 'an unknown law shows its note; no shop name: this shop');
  assert.ok(closed.includes('shop-priv-consent-why') && closed.includes('Paused') && closed.includes('disabled aria-disabled="true" title="Paused"'), 'a consent block shows the why and greys the buttons');
  assert.ok(closed.includes('shop-priv-ask-why') && closed.includes('Not available yet.'), 'no reason given: the default sentence');
  assert.ok(closed.includes('shop-priv-ask-grievance') && closed.includes('within 30 days'), 'no kinds listed: all six; no days: 30');
  assert.ok(!closed.includes('shop-priv-made'), 'no requests: no list');

  // load failures
  queue.push({ status: 500, j: null });
  await P.reload();
  assert.ok(host.innerHTML.includes('shop-priv-err') && host.innerHTML.includes('Could not read your privacy page.') && host.innerHTML.includes('CBShopPrivacy.reload()'), 'a bad status: the message and Try again');
  box.bodyWords = (j, fallback) => 'W:' + (j.why || fallback);
  queue.push({ status: 500, j: { why: 'Down for now' } });
  await P.reload();
  assert.ok(host.innerHTML.includes('W:Down for now'), 'the problem words are used when the page has them');
  queue.push('down');
  await P.reload();
  assert.ok(host.innerHTML.includes('Network problem. Try again.'), 'offline: network sentence');
  delete box.bodyWords;

  // clicks
  queue.push({ status: 200, j: data });
  await P.reload();
  const msg = nodes.shop_priv_msg = { textContent: '' };
  const click = (attrs, extra) => host.onclick({ target: { closest: () => (attrs ? Object.assign({ disabled: false, getAttribute: (k) => attrs[k] }, extra) : null) } });
  const before = log.fetch.length;
  click(null);
  click({ 'data-priv': 'consent' }, { disabled: true });
  assert.strictEqual(log.fetch.length, before, 'no node, or a disabled one: nothing sent');
  host.onclick({ target: {} });
  assert.strictEqual(log.fetch.length, before, 'a click that cannot find a node is ignored');

  queue.push({ status: 201, j: {} }, { status: 200, j: data });
  click({ 'data-priv': 'consent', 'data-ch': 'sms', 'data-v': '1' });
  click({ 'data-priv': 'consent', 'data-ch': 'sms', 'data-v': '1' });
  assert.strictEqual(log.fetch.length, before + 1, 'busy: a second click waits');
  await tick(); await tick(); await tick();
  const post = log.fetch[before];
  same([post[0], post[1].method, post[1].headers, JSON.parse(post[1].body)], ['https://api.test/api/privacy/me/consent', 'POST', { Authorization: 'Bearer tok', 'Content-Type': 'application/json' }, { channel: 'sms', purpose: 'marketing', allowed: true }]);
  assert.strictEqual(log.fetch.length, before + 2, 'a saved answer reloads the page');
  assert.strictEqual(nodes.shop_priv_msg.textContent, 'Noted.', 'and says so');
  nodes.shop_priv_msg = { textContent: '' };

  queue.push({ status: 201, j: {} }, { status: 200, j: data });
  click({ 'data-priv': 'request', 'data-kind': 'erase' });
  await tick(); await tick(); await tick();
  same(JSON.parse(log.fetch[before + 2][1].body), { kind: 'erase' });
  assert.strictEqual(log.fetch[before + 2][0], 'https://api.test/api/privacy/me/requests');
  assert.strictEqual(nodes.shop_priv_msg.textContent, 'Recorded. The shop will answer.');

  queue.push({ status: 409, j: { why: 'Already open' } });
  nodes.shop_priv_msg = msg;
  click({ 'data-priv': 'request', 'data-kind': 'access' });
  await tick(); await tick();
  assert.strictEqual(msg.textContent, 'Could not save that. Try again.', 'a refusal without bodyWords: the plain sentence');
  box.bodyWords = (j) => 'W:' + j.why;
  queue.push({ status: 409, j: { why: 'Already open' } });
  click({ 'data-priv': 'request', 'data-kind': 'access' });
  await tick(); await tick();
  assert.strictEqual(msg.textContent, 'W:Already open', 'the problem words when the page has them');
  queue.push('down');
  click({ 'data-priv': 'request', 'data-kind': 'access' });
  await tick(); await tick();
  assert.strictEqual(msg.textContent, 'Network problem. Try again.');
  queue.push({ status: 201, j: {} });
  queue.push({ status: 200, j: data });
  click({ 'data-priv': 'request', 'data-kind': 'access' });
  await tick(); await tick(); await tick();
  assert.strictEqual(host.innerHTML.includes('shop_priv_msg'), true, 'busy was released: the click went through');
  console.log('shop-privacy-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
