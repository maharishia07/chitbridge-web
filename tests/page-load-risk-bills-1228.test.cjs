/* tests/page-load-risk-bills-1228.test.cjs — the party window of the Risk page: bills not read = why, and a Try again that reads again.
 * OWNS      the proof of billsUnread in app/risk-open.js
 * CALLED BY ci.yml
 * FLOW      the real risk-open.js in a stand-in page; the read fails twice
 * CARD      21-compliance/risk
 * ID        BKS031
 * OWNER     cb-compliance
 * RISK      money
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let reads = 0;
const again = {};
const body = { innerHTML: '', querySelector: (sel) => (sel === '[data-rk-again]' && body.innerHTML.includes('data-rk-again') ? again : null) };
const dialog = { setAttribute() {}, addEventListener() {}, showModal() {}, querySelector: () => body };
const ctx = { console: { warn() {} }, document: { createElement: () => dialog, body: { appendChild() {} }, addEventListener() {} },
  rkNoticeIn() {}, errWhy: (error) => error.message, cbRefusalSaid: (error, words) => words,
  api: async () => { reads += 1; throw new Error('No connection'); } };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'risk-open.js'), 'utf8'), ctx);
const say = { esc: String, tx: (words) => words, txf: (words) => words, money: String, date: String };
ctx.CBRiskOpen.keep([{ items: [{ party_id: 'p1', name: 'Gum Traders', kind: 'bill_out', amount_minor: 100, due_date: '2026-12-01' }] }], say);
const tick = () => new Promise((done) => setTimeout(done, 0));
(async () => {
  ctx.CBRiskOpen.open(0);
  await tick();
  assert.ok(body.innerHTML.includes('The bills could not be read. No connection'), body.innerHTML);
  assert.ok(body.innerHTML.includes('Try again'));
  again.onclick();
  await tick();
  assert.strictEqual(reads, 2);
  console.log('page-load-risk-bills-1228: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
