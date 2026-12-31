'use strict';
/* ACC-620: selling an asset asks the tax the server says it takes. HAND CASE (AU): sold 11,000.00 with GST, rate 10; the server's answer: GST 1,000.00, profit 2,000.00.
   Scrapped asks nothing; a shop that collects no tax sends nothing new; a registration not read sends nothing and is read again.   Run: node tests/acc620-asset-sale-form.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(__dirname + '/../public/app/cap-period-stock.js', 'utf8').replace(/\r\n/g, '\n');
const selling = text.slice(text.indexOf('/* ═══ SELLING AN ASSET'));

/** the page with the form's boxes, the server's word on tax and what it was sent */
function page(saleTax, typed, reread) {
  const fields = Object.assign({ pd_date: '2026-12-26', pd_into: 'bank', pd_tax: '10', pd_why: '', pd_get: '' }, typed);
  const seen = { sent: [], bad: [], ok: [], painted: 0 };
  const nodes = {};
  const sandbox = vm.createContext({
    periodState: { saleTax, ref: {}, assets: [{ asset_id: 'van', name: 'Van' }] },
    txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]), tx: (words) => words, esc: (s) => String(s), escJs: (s) => s, packWord: () => 'GST',
    peEl: (id) => nodes[id] || (nodes[id] = { set innerHTML(html) { seen.painted += 1; seen.html = html; }, get value() { return fields[id]; }, set value(v) { fields[id] = v; } }),
    peVal: (id) => fields[id] || '', peYmd: () => '2026-12-26', peField: (id, label) => '[' + label + ']', peInput: () => '', peAmt: () => '', peSel: () => '', peModeList: () => [], peBtn: () => '', bkRef: () => 'ref-1',
    bkMoneyMinor: (s) => Math.round(Number(s) * 100), peMoney: (minor) => (minor / 100).toFixed(2), bkOnce: async (key, btn, run) => run(),
    peBad: (id, words) => { seen.bad.push(String(words)); }, peOk: (id, words) => { seen.ok.push(words); },
    api: async (key, options) => { seen.sent.push(options.body); return { entry_no: 'JV/1', tax_minor: 100000, gain_minor: 200000 }; }
  });
  sandbox.peAssetsList = async () => { if (reread) sandbox.periodState.saleTax = reread; };
  vm.runInContext(selling, sandbox);
  return { sandbox, seen };
}
const sent = (seen) => seen.sent.map((body) => [body.proceeds_minor, body.tax_rate, body.no_tax_reason]);
const collects = { state: 'collects', rate: '10' };

(async () => {
  let run = page(collects, { pd_get: '11000' });
  await run.sandbox.peSellSave(null, 'van');
  assert.deepStrictEqual(sent(run.seen), [[1100000, '10', undefined]], 'registered: the rate goes with the money');
  assert.deepStrictEqual(run.seen.ok, ['Saved · JV/1 · GST 1000.00 · profit 2000.00']);

  run = page(collects, { pd_get: '11000', pd_tax: '0' });
  await run.sandbox.peSellSave(null, 'van');
  assert.deepStrictEqual([run.seen.sent.length, run.seen.bad], [0, ['Say why there is no GST on this sale.']], 'no tax with no reason: nothing sent');
  run = page(collects, { pd_get: '11000', pd_tax: '0', pd_why: ' the whole business ' });
  await run.sandbox.peSellSave(null, 'van');
  assert.deepStrictEqual(sent(run.seen), [[1100000, '0', 'the whole business']], 'the reason is sent as typed');

  for (const [name, saleTax, typed, fetched] of [['scrapped, registered', collects, {}, undefined], ['scrapped, not read', { state: 'unread' }, {}, undefined], ['not registered', { state: 'none' }, { pd_get: '11000' }, 1100000], ['never said', { state: 'unsaid' }, { pd_get: '11000' }, 1100000], ['an older server', null, { pd_get: '11000' }, 1100000]]) {
    run = page(saleTax, typed);
    await run.sandbox.peSellSave(null, 'van');
    assert.deepStrictEqual(sent(run.seen), [[fetched, undefined, undefined]], name + ': no tax question');
  }

  run = page({ state: 'unread' }, { pd_get: '11000' }, { state: 'unread' });
  await run.sandbox.peSellSave(null, 'van');
  assert.deepStrictEqual([run.seen.sent.length, run.seen.bad], [0, ['We could not read whether this shop is registered for GST. Try again.']], 'not read: nothing sent');
  run = page({ state: 'unread' }, { pd_get: '11000' }, collects);
  await run.sandbox.peSellSave(null, 'van');
  assert.ok(run.seen.sent.length === 0 && /\[GST in it\]/.test(run.seen.html) && run.sandbox.peVal('pd_get') === '11000', 'read now: the form is painted again with the tax box and what was typed');
  await run.sandbox.peSellSave(null, 'van');
  assert.deepStrictEqual(sent(run.seen), [[1100000, '10', undefined]], 'the next press sends the tax');

  const soldWords = page(collects, {}).sandbox.peSoldHtml;
  assert.ok(/fetched 11000\.00, of it GST 1000\.00/.test(soldWords({ asset_id: 'van', disposed_on: '2026-12-26', proceeds_minor: 1100000, proceeds_tax_minor: 100000 })));
  assert.strictEqual(soldWords({ asset_id: 'van', disposed_on: null }), '');
  console.log('acc620-asset-sale-form: ok');
})().catch((failure) => { console.log('failed: ' + String(failure.message).split('\n')[0] + ' · got ' + JSON.stringify(failure.actual) + ' · wanted ' + JSON.stringify(failure.expected)); process.exitCode = 1; });
