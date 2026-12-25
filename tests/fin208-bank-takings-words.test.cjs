'use strict';
/* FIN-208: card takings on a bank line keep three states apart. HAND CASE (AU): 550.00 paid in.
   Registration not read (the read failed, or "registered" with no word on whether tax is collected) → nothing is sent, the line waits, the other lines go through;
   never said → sent, the api asks; not registered → sent; a sale with no tax on it says tax_rate "0".   Run: node tests/fin208-bank-takings-words.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
global.tx = (s) => s;
const POST = require('../public/app/cap-bank-post.js');
const settle = fs.readFileSync(__dirname + '/../public/app/cap-bank-settle.js', 'utf8');

/** the guard around a stub post, with the registration as the sheet read it */
function guardWith(registered, inputCredit) {
  const sent = [];
  const page = vm.createContext({
    BKSH: { taxRegistered: registered, inputCredit, }, CBBankPost: { typeOf: (event) => event.type }, CBBankWords: { say: (key) => key },
    BKB_PAYMENT_KINDS: [], BKB_NO_ROLE: 'BANK_ACCOUNT_NO_ROLE', BKB_NO_ROLE_PASSES: [], bkshBook: () => ({ accts: [], acct: '1500' }), bkbModeOf: () => 'bank', bkshStatementAccount: () => ({}),
    packWord: () => 'GST', txf: (words, values) => words.replace('{tax}', values.tax), refusalFacts: () => {}, toast: () => {}
  });
  vm.runInContext(settle, page);
  const post = Object.assign(async (item) => { sent.push(item.event.type); return { ok: true }; }, { batchable: () => true });
  return { guarded: page.bkshGuardPost(post), sent };
}
const takings = { event: { type: 'walkin_day' } }, rent = { event: { type: 'expense' } };
const WAITS = 'We could not read whether this shop is registered for GST. Try again.';

(async () => {
  for (const [name, registered, credit] of [['the read failed', 'unread', null], ['registered, tax collection not said', true, null]]) {
    const { guarded, sent } = guardWith(registered, credit);
    const reply = await guarded(takings);
    assert.deepStrictEqual([reply.ok, reply.why, sent.length], [false, WAITS, 0], name);
    assert.strictEqual(guarded.batchable(takings), false, name + ': never in the batch');
    await guarded(rent);
    assert.deepStrictEqual(sent, ['expense'], name + ': the other lines go through');
  }
  for (const [name, registered, credit] of [['registered', true, true], ['not registered', false, false], ['never said', null, null]]) {
    const { guarded, sent } = guardWith(registered, credit);
    await guarded(takings);
    assert.deepStrictEqual(sent, ['walkin_day'], name + ': sent');
  }

  const bodies = [];
  const adapter = POST.adapter({ api: async (key, options) => { bodies.push(options.body); return { ok: true }; }, who: { role: 'owner' } });
  const item = (rate, taxMinor) => ({ ref: 'bank:' + rate, currency: 'AUD', line: { credit_minor: 55000, date: '2026-12-01' }, event: { type: 'walkin_day', date: '2026-12-01', by_rate: [{ rate, taxable: 550 - taxMinor / 100 }] }, tax: { rate, tax_minor: taxMinor, direction: 'output' } });
  await adapter(item(10, 5000));
  await adapter(item(0, 0));
  assert.deepStrictEqual(bodies.map((body) => [body.kind, body.amount, body.output_tax_minor, body.tax_rate]), [['bank_sale', 500, 5000, '10'], ['bank_sale', 550, undefined, '0']]);
  console.log('fin208-bank-takings-words: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
