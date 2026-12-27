'use strict';
// @type: unit
/**
 * payee-memory-1218.test.cjs - REQ-BANK-PAYEE-MEMORY B3, B8, B9 (web half): a rule taught in the Bank dialog is kept in the BOOK, not only on the device.
 * OWNS      the real app/cap-bank-rules.js run against a stub api and a rule shaped as the engine's learn() makes it (made-up words):
 *           (1) the rule goes up as key words and answer ids only (no narration, no typed name, no label) and comes back as the same rule (same id, same words);
 *           (2) bkrLoad reads every page, overwrites the device copy, and leaves a switched-off rule out of what the engine reads;
 *           (3) a record that is not set up (kept: false) or cannot be read leaves the device's rules in charge and writes nothing over them;
 *           (4) a teach and a forget are sent one rule at a time, only when the book's record answered, never the device's older rules (B8);
 *           (5) a rule whose answer is not flat ids and kind words stays on the device.
 * CALLED BY ci.yml (the unit checks), run as e2e/payee-memory-1218.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

function world(over) {
  const calls = [], saved = {};
  const sandbox = Object.assign({
    console, EP: {}, calls, saved, bkwEngineRule: (row) => row /* the written rules' shape (cap-bank-written-rules.js); none in these pages */,bankStoreDayOf: (moment) => String(moment).slice(0, 10), bkbCountry: () => 'AU', bkQuiet() {}, bkbSave: (what, value) => { saved[what] = value; },
    CBRegulation: { resolve: () => ({ version: '1.0.15' }) }, tx: (x) => x, cbRefusalSaid: (failure, fallback) => fallback,
    api: async (key, opts) => { calls.push({ key, opts }); return sandbox.reply(key, opts); },
    reply: () => ({ kept: false, rules: [], total: 0 })
  }, over || {});
  sandbox.window = sandbox; vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(pub('app/cap-bank-rules.js'), 'utf8') + '\nthis.BANK_RULES = BANK_RULES; this.bkrLoad = bkrLoad; this.bkrTeach = bkrTeach; this.bkrForget = bkrForget; this.bkrServerRule = bkrServerRule; this.bkrEngineRule = bkrEngineRule;', sandbox);
  return sandbox;
}
/** a rule as CBBankRecon.learn makes it for "ACCOUNT FEE 0042" at 15.00 (the narration and the label ride along on the device) */
const engineRule = () => ({
  id: 'out:ACCOUNT_FEE', has: 'ACCOUNT FEE', max_minor: 1500, side: 'out', party: null, party_name: null, label: 'Bank charges',
  event: { type: 'expense', class: 'bank_charges', paid_from: 'bank', tax_kind: 'gst_free' },
  source: { date: '2026-11-03', narration: 'ACCOUNT FEE 0042', at: '2026-10-01T00:00:00Z', by: 'Ravi' }
});

(async () => {
  /* 1 - the shapes */
  {
    const w = world(), rule = engineRule();
    const row = w.bkrServerRule(rule, 'AU@1.0.15');
    assert.deepStrictEqual(Array.from(Object.keys(row)).sort(), ['act', 'answer', 'key', 'max_minor', 'pack', 'side']);
    assert.deepStrictEqual([row.act, row.side, row.key, row.pack, row.max_minor], ['teach', 'out', 'ACCOUNT FEE', 'AU@1.0.15', 1500]);
    assert.ok(!/0042|label|Bank charges|narration|Ravi/.test(JSON.stringify(row)), 'no narration, label or name goes up: ' + JSON.stringify(row));
    const back = w.bkrEngineRule({ id: 'out:ACCOUNT FEE', side: 'out', key: 'ACCOUNT FEE', answer: row.answer, pack: 'AU@1.0.15', max_minor: 1500, on: true, by: 'u1', by_name: 'Ravi', at: '2026-12-18T01:00:00Z' });
    assert.strictEqual(back.id, rule.id, 'the id the engine makes is the id read back');
    assert.strictEqual(back.has, rule.has);
    assert.deepStrictEqual(Object.assign({}, back.event), rule.event);
    assert.strictEqual(back.source.by, 'Ravi');
    ok('a taught rule goes up as key words and answer ids only, and comes back as the same rule');
    assert.strictEqual(w.bkrServerRule(Object.assign({}, rule, { event: { type: 'expense', split: { a: 1 } } }), 'AU@1.0.15'), null, 'a nested answer stays on the device');
    assert.strictEqual(w.bkrServerRule(Object.assign({}, rule, { event: { type: 'expense', amount: 5 } }), 'AU@1.0.15'), null, 'an amount in the answer stays on the device');
    assert.strictEqual(w.bkrServerRule(Object.assign({}, rule, { event: null, party: 'p-1' }), 'AU@1.0.15').answer.party, 'p-1');
    ok('an answer that is not flat ids and kind words never goes up; a party rule carries its party id');
  }
  /* 2 - load */
  const pages = [
    { kept: true, total: 3, page: 1, limit: 500, rules: [{ side: 'out', key: 'HARBOUR FUEL', answer: { type: 'expense', class: 'bank_charges', paid_from: 'bank' }, max_minor: 6000, on: true, at: '2026-12-01T00:00:00Z' }, { side: 'out', key: 'OLD CAFE', answer: { type: 'expense', class: 'bank_charges' }, max_minor: 100, on: false, at: '2026-12-02T00:00:00Z' }] },
    { kept: true, total: 3, page: 2, limit: 500, rules: [{ side: 'in', key: 'KUMAR SONS', answer: { party: 'p-1' }, max_minor: 50000, on: true, at: '2026-12-03T00:00:00Z' }] }
  ];
  const w = world({ reply: (key, opts) => pages[opts.query.page - 1] });
  const live = await w.bkrLoad();
  assert.deepStrictEqual(Array.from(live).map((r) => r.id), ['out:HARBOUR_FUEL', 'in:KUMAR_SONS'], 'every page read; the switched-off rule is not given to the engine');
  assert.strictEqual(w.BANK_RULES.rows.length, 3, 'the list keeps the switched-off row');
  assert.deepStrictEqual(Array.from(w.saved.rules).map((r) => r.id), ['out:HARBOUR_FUEL', 'in:KUMAR_SONS'], 'the device copy is overwritten from the server');
  assert.deepStrictEqual(Array.from(w.calls).map((c) => c.opts.query.page), [1, 2]);
  ok('bkrLoad reads every page, overwrites the device copy and leaves a switched-off rule out');
  /* 3 - not set up, unreadable */
  const before = world();
  assert.strictEqual(await before.bkrLoad(), null, 'kept:false: the device stays in charge');
  assert.deepStrictEqual(before.saved, {}, 'nothing is written over the device rules');
  const down = world({ reply: () => { throw new Error('offline'); } });
  assert.strictEqual(await down.bkrLoad(), null);
  assert.strictEqual(down.BANK_RULES.server, false);
  assert.ok(down.BANK_RULES.said, 'the failure is said, not swallowed');
  ok('before the record is set up, or when it cannot be read, the device rules stay in charge');
  /* 4 - teach and forget */
  const live1 = world({ reply: () => ({ kept: true, rules: [], total: 0 }) });
  await live1.bkrLoad();
  live1.calls.length = 0;
  assert.strictEqual(await live1.bkrTeach(engineRule()), true);
  assert.strictEqual(live1.calls.length, 1);
  assert.strictEqual(live1.calls[0].key, 'booksBankRulesSave');
  assert.strictEqual(live1.calls[0].opts.body.rules.length, 1, 'one rule, never the device list (B8)');
  assert.strictEqual(live1.calls[0].opts.body.rules[0].pack, 'AU@1.0.15');
  assert.strictEqual(await live1.bkrForget(engineRule()), true);
  assert.deepStrictEqual(Object.assign({}, live1.calls[1].opts.body.rules[0]), { act: 'forget', side: 'out', key: 'ACCOUNT FEE' });
  ok('a taught rule and a forgotten one are sent to the book, one at a time');
  const devOnly = world();
  await devOnly.bkrLoad();
  assert.strictEqual(await devOnly.bkrTeach(engineRule()), false);
  assert.strictEqual(devOnly.calls.filter((c) => c.key === 'booksBankRulesSave').length, 0, 'nothing is sent while the record is not set up');
  ok('nothing is sent while the book has no record');
  /* 5 - the page calls it where a rule is kept, forgotten and loaded */
  const read = (rel) => fs.readFileSync(pub(rel), 'utf8');
  assert.ok(/BANK_PAGE\.rules = \(await bkrLoad\(\)\) \|\| null/.test(read('app/cap-bank.js')), 'bankRun reads the book\'s rules');
  assert.ok(/bkrTeach\(stamped\)/.test(read('app/cap-bank.js')), 'bkbKeepRule teaches the book');
  assert.ok(/bkrForget\(/.test(read('app/cap-bank-rows.js')), 'Forget forgets in the book');
  assert.ok(/bkrRaise\(item\)/.test(read('app/cap-bank-sheet.js')), 'an Add raises the rule\'s largest amount');
  ok('the Bank page loads, teaches, forgets and raises through cap-bank-rules.js');
  console.log(ran + ' ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
