/* tests/bank-rules-entry-body-1231.test.cjs — what Bank rules "By ledger" sends for the entry of a rule, with the sheet's state as a page opened on its own has it (nothing read yet).
 * HAND  Australia, registered: 200.00 = 181.82 + 18.18 · 185.00 = 168.18 + 16.82 · 60.00 = 54.55 + 5.45 · 75.50 = 68.64 + 6.86, sent with the invoice not asked, as the server's own posting sends it.
 *   A rule with no tax sends none (the whole amount). A registration that cannot be read: its words, and NOTHING is asked of the books.
 * The page files and the engines are the real ones; only the server's two answers and the screen's words are stood in.
 * CARD 16-finance/bank-reconciliation-and-bank-rail */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..', 'public');
const ENGINES = ['money', 'locale', 'tax', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting-depreciation', 'posting', 'bank-entry', 'bank-recon-match', 'bank-rule-posting', 'bank-recon'];
const APP = ['party-id', 'tax-registration','bank-place', 'cap-bank-post', 'cap-bank-sheet', 'cap-bank-rules', 'cap-bank-written-rules', 'bank-near-rule', 'cap-bank-rules-try', 'cap-bank-rules-steps', 'cap-bank-rules-ledger'];

/** a page as far as these files need one; `setup` is the server's countrySetup answer (a function, so it may refuse) */
function pageWith(setup) {
  const sent = [];
  const page = { console, sent, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => values[name]), tx: (words) => words };
  page.window = page;
  page.BANK_PAGE = { acct: '1500', stmtAcct: '', accts: [{ code: '1500', name: 'Bank', role: 'bank' }], parsed: null };
  Object.assign(page, {
    api: async (name, more) => { if (name === 'booksPreview') { sent.push(more.body); return { balanced: true, lines: [] }; } if (name === 'countrySetup') return setup(); return {}; },
    packWord: () => 'GST', bkCur: () => 'AUD', bkMoney: (minor) => 'A$' + (minor / 100).toFixed(2), bkToday: () => '2026-12-31', bkbCountry: () => 'AU', bkbShop: () => 'shop',
    bkQuiet: () => {}, cbRefusalSaid: (failure, words) => words, bkbModeOf: () => null, bkbRules: () => [], bkbBanks: (list) => list, bankStoreDayOf: () => '2026-12-01',
    bkpTaxed: (rule) => !!rule.answer.tax_kind && rule.answer.tax_kind !== 'nil', localStorage: { getItem: () => null, setItem: () => {} }
  });
  vm.createContext(page);
  ENGINES.map((name) => 'engine/' + name).concat(APP.map((name) => 'app/' + name)).forEach((name) => vm.runInContext(fs.readFileSync(path.join(ROOT, name + '.js'), 'utf8'), page, { filename: name }));
  vm.runInContext('CBBankPlace.warm = async () => {}; this.KIT = { bkrlAsk, BKSH };', page);
  return page;
}
const registered = () => ({ asked: {}, tax: { registered: true, input_credit: true } }); /* the server's answer: registered, and may claim */
const open = { querySelector: () => ({ setAttribute: () => {} }) };
const rowOf = (taxKind, posts) => ({ learned: false, plain: true, name: 'WESTGATE FUEL', up_to: null, rule: { id: 'r1', side: 'out', on: true, when: { match: 'all', text: [{ field: 'description', op: 'has', value: 'WESTGATE FUEL' }] }, answer: { type: 'expense', class: 'motor_vehicle', paid_from: 'bank', tax_kind: taxKind }, posts: posts ? { limit_minor: 50000 } : undefined } });

(async () => {
  const page = pageWith(registered);
  assert.strictEqual(page.KIT.BKSH.inputCredit, null, 'the sheet starts with nothing read');
  const kinds = vm.runInContext("CBBankEntry.taxKinds(CBRegulation.resolve({ country: 'AU' }), '2026-12-31')", page);
  const taxed = kinds.find((one) => one.rate > 0).id;
  const bodyFor = async (minor, row) => { const { note } = await page.KIT.bkrlAsk(open, row, minor); return { body: page.sent[page.sent.length - 1], note }; };
  for (const [minor, tax] of [[20000, 1818], [18500, 1682], [6000, 545], [7550, 686]]) {
    const { body } = await bodyFor(minor, rowOf(taxed, true));
    assert.strictEqual(body.input_tax_minor, tax, minor + ' carries its tax');
    assert.strictEqual(body.tax_invoice, 'not_asked', minor + ' says the paper was not asked');
  }
  assert.match((await bodyFor(20000, rowOf(taxed, true))).note, /credit waits until the invoice is confirmed/);
  const none = (await bodyFor(20000, rowOf('nil', true))).body;
  assert.ok(!none.input_tax_minor, 'no tax: the whole amount');

  const unread = pageWith(() => { throw new Error('down'); });
  await assert.rejects(unread.KIT.bkrlAsk(open, rowOf(taxed, true), 20000), /Could not check whether the shop is registered for GST/);
  assert.strictEqual(unread.sent.length, 0, 'no entry is asked without the registration');

  const lost = pageWith(registered); /* a part that did not load is said, never answered with "not this rule" */
  assert.strictEqual(vm.runInContext('delete window.CBBankNear; typeof window.CBBankNear', lost), 'undefined'); /* from inside: the page keeps its own copy */
  await assert.rejects(lost.KIT.bkrlAsk(open, rowOf(taxed, true), 20000), /This rule could not be checked/);
  assert.strictEqual(lost.sent.length, 0, 'no entry is asked when a part is missing');

  const unsaid = pageWith(() => ({ asked: {}, tax: {} }));
  await assert.rejects(unsaid.KIT.bkrlAsk(open, rowOf(taxed, true), 20000), /Say in Country setup/);
  console.log('  ok   Bank rules by ledger: the entry is asked with its tax');
})().catch((failure) => { console.error(failure); process.exit(1); });
