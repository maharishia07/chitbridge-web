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

/** the real engine, loaded as the page loads it */
function engine() {
  const sandbox = { console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(__dirname + '/../public/engine/tax.js', 'utf8'), sandbox);
  global.CBRegulation = sandbox.CBRegulation;
  vm.runInContext(fs.readFileSync(__dirname + '/../public/engine/bank-entry.js', 'utf8'), sandbox);
  global.CBBankEntryRated = sandbox.CBBankEntryRated;
  global.CBBankEntryTakings = sandbox.CBBankEntryTakings;
  global.CBBankEntry = sandbox.CBBankEntry; /* the engine's own entry rules, as the page holds them: without them a settlement stays a transfer (F-1206-CARDSALES-DOOR) */
  return require('../public/engine/bank-recon.js');
}
/** the source of one top-level function of a page file */
const source = (file, name) => new RegExp('\\nfunction ' + name + '\\([\\s\\S]*?\\n\\}').exec(fs.readFileSync(__dirname + '/../public/app/' + file, 'utf8').replace(/\r\n/g, '\n'))[0];

/** the sheet is opened with the registration unread, then opened again and read: the entry is proposed afresh, the person's answer stays */
async function theReadFailsThenWorks() {
  const recon = engine(), line = { date: '2026-12-02', narration: 'EFTPOS SETTLEMENT 02DEC', debit_minor: 0, credit_minor: 55000 };
  const page = vm.createContext({ BKSH: { taxRegistered: 'unread', inputCredit: null, ctl: null, key: 'statement', carried: null }, bkshKey: () => 'statement', bkshBook: () => ({ text: '', file: null }) });
  page.bkshController = () => {
    const options = Object.assign({ country: 'AU', parties: [], gst_basis: 'accrual', card_sales: [] }, page.bkshInputCredit());
    const controller = { answers: {}, load: () => { controller.proposal = recon.suggest(line, options); return { ok: true }; }, carry: () => controller.answers, adopt: (kept) => { controller.answers = Object.assign({}, kept, controller.answers); } };
    return controller;
  };
  vm.runInContext(source('cap-bank-sheet.js', 'bkshInputCredit') + source('cap-bank-opening.js', 'bkshLoadStatement') + source('cap-bank-settle.js', 'bkshFollowRegistration'), page);
  const bodyNow = () => POST.bodyOf({ event: page.BKSH.ctl.proposal.event, tax: page.BKSH.ctl.proposal.tax, ref: 'bank:1', line }, null, null);

  page.bkshFollowRegistration();
  page.BKSH.ctl = page.bkshController();
  page.bkshLoadStatement();
  assert.deepStrictEqual([bodyNow().amount, bodyNow().output_tax_minor], [550, undefined], 'unread: proposed with no tax (and held by the guard)');
  page.BKSH.ctl.answers = { ticked: true };

  Object.assign(page.BKSH, { taxRegistered: true, inputCredit: true });
  page.bkshFollowRegistration();
  assert.deepStrictEqual([bodyNow().amount, bodyNow().output_tax_minor, bodyNow().tax_rate], [500, 5000, '10'], 'read: 550.00 = 500.00 + 50.00 (engine said ' + JSON.stringify([page.BKSH.ctl.proposal.event.type, page.BKSH.ctl.proposal.rule, page.BKSH.ctl.proposal.tax]) + ')');
  assert.deepStrictEqual(page.BKSH.ctl.answers, { ticked: true }, 'the answer given by hand is still on its line');

  const same = page.BKSH.ctl;
  page.bkshFollowRegistration();
  assert.strictEqual(page.BKSH.ctl, same, 'nothing changed: nothing is made again');
}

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
  await theReadFailsThenWorks();
  console.log('fin208-bank-takings-words: ok');
})().catch((failure) => { console.log('failed: ' + String(failure.message).split('\n')[0] + ' · got ' + JSON.stringify(failure.actual) + ' · wanted ' + JSON.stringify(failure.expected)); process.exitCode = 1; });
