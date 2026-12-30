/**
 * bank-one-choices-1231.test.cjs - what a choice on an open bank line does (public/app/bank-one-choices.js): which call reaches the controller, and when none does.
 * ID        BKS014
 * HAND FIGURES  interest typed 12.50 is 1250 minor units; a tax the pack does not post from a bank line reaches no posting call; a ledger already in the list is offered once.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which invoice, bill, tax or ledger a bank line settles)
 */
'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path'), vm = require('vm');

const file = path.join(__dirname, '..', 'public', 'app', 'bank-one-choices.js');
/** a page with a made-up controller that records every call; `refuse` names a call the controller turns down */
function page({ typed = {}, refuse = '', listed = [] } = {}) {
  const calls = [];
  const answer = (name) => (...args) => { calls.push([name, ...args]); return name === refuse ? { ok: false, why: 'the books say no' } : { ok: true }; };
  const ctl = { loan: answer('loan'), interest: answer('interest'), resolveLine: answer('resolveLine'), editParty: answer('editParty'), pickBill: answer('pickBill'),
    customers: () => [{ id: 'c1', name: 'Harbour Cafe' }], view: () => ({ items: [], results: {} }) };
  const box = {
    BANK_ONE: { open: 'k' }, bkshNow: () => ({ ctl }), bkshOwnAccounts: () => [], bkshStatementOwn: () => null, bkshRefusedOpt: () => ({}), bkbCountry: () => 'AU', bkCur: () => 'aud',
    bkbBookParties: () => [{ id: 'p1', name: 'Coast Supply', kind: 'supplier' }], bkbOpenItems: () => [{ ref: 'R1', party: 'p1' }],
    bkwByNumber: (a, b) => String(a.code || a.role).localeCompare(String(b.code || b.role)), bflNamed: (id, name) => id + ' ' + name,
    tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]),
    document: { querySelector: (selector) => { const name = selector.match(/"(\w+)"/)[1]; return name in typed ? { value: typed[name] } : null; } },
    CBBankWords: { say: (key) => 'say:' + key }, CBBankEntry: { whatIsThis: () => ({ items: listed }) },
    CBUiMoney: { refusal: (text) => (/^-?\d+(\.\d+)?$/.test(text) ? '' : 'not a number'), minor: (text) => Math.round(Number(text) * 100) }
  };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  return { box, calls, run: (code) => JSON.parse(vm.runInContext('JSON.stringify(' + code + ') || "null"', box)) };
}

let pass = 0;
const t = (name, work) => { try { work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

t('interest typed 12.50 on a picked loan goes to the controller as 1250, after the loan', () => {
  const one = page({ typed: { loan: 'L2', interest: ' 12.50 ' } });
  one.run('bnoInterest("k")');
  assert.deepStrictEqual(one.calls, [['loan', 'k', 'L2'], ['interest', 'k', 1250]]);
});
t('interest left empty is said to be empty; words or a minus reach no posting call and say why', () => {
  const none = page({ typed: { interest: '' } });
  none.run('bnoInterest("k")');
  assert.deepStrictEqual(none.calls, [['interest', 'k', '']]);
  const words = page({ typed: { interest: 'abc' } }), minus = page({ typed: { interest: '-3' } });
  assert.deepStrictEqual(words.run('bnoInterest("k")'), { ok: false, why: 'not a number' });
  assert.deepStrictEqual(minus.run('bnoInterest("k")'), { ok: false, why: 'say:interestAsNumber' });
  assert.deepStrictEqual([words.calls, minus.calls], [[], []]);
});
t('only the pack\'s own tax head is posted from a bank line; another tax is refused by name and nothing is posted', () => {
  const one = page({ listed: [{ id: 'tax_payment', head: 'gst', side: 'out' }] });
  const item = '{ line: { debit_minor: 100 }, what: { options: [{ id: "payg", words: "PAYG withholding" }] } }';
  assert.deepStrictEqual(one.run('bnoLiability("k", ' + item + ', "payg")'), { ok: false, why: 'PAYG withholding is not added from a bank line yet: add it as an entry in Books.' });
  assert.deepStrictEqual(one.calls, []);
  one.run('bnoLiability("k", ' + item + ', "gst")');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(one.calls)), [['resolveLine', 'k', { kind: 'tax_payment' }]]); /* the object is made in the page's own realm */
});
t('a value that is no choice does nothing; a bill is picked; an invoice names its person first; a refused person picks no invoice', () => {
  const one = page();
  assert.deepStrictEqual([one.run('bnoChosen("nothing")'), one.run('bnoChosen("zzz:1")'), one.calls], [false, false, []]);
  assert.strictEqual(one.run('bnoChosen("bill:B7")'), true);
  assert.deepStrictEqual(one.calls, [['pickBill', 'k', 'B7']]);
  const inv = page();
  inv.run('bnoChosen("inv:R1")');
  assert.deepStrictEqual(inv.calls.map((call) => call[0]), ['editParty', 'resolveLine', 'pickBill']);
  const no = page({ refuse: 'editParty' });
  no.run('bnoChosen("inv:R1")');
  assert.deepStrictEqual([no.calls.map((call) => call[0]), no.box.BANK_ONE.refused], [['editParty'], 'the books say no']);
});
t('a ledger in the list is not offered again as an own account, cash is offered once, "not known yet" is last, money back only on money out', () => {
  const listed = [{ id: 'park', words: 'Not known yet', side: 'both', accounts: [] }, { id: 'cash', words: 'Cash', side: 'both', fixed: true, accounts: [{ code: '1130', name: 'Cash drawer' }] },
    { id: 'transfer', words: 'Own account', side: 'both', ask: 'account', accounts: [{ code: '1110', name: 'Savings' }, { code: '1130', name: 'Cash drawer' }, { code: '1140', name: 'Term deposit' }] }];
  const one = page({ listed });
  const groups = one.run('bnoKindGroups({ line: { debit_minor: 100 } }, [{ code: "6100", name: "Telephone" }, { code: "1110", name: "Savings" }], [])');
  const values = groups.filter((entry) => Array.isArray(entry)).map((entry) => entry[0]);
  assert.deepStrictEqual(values, ['1110', '6100', 'kind:transfer:1140', 'kind:cash', 'addown:', 'refund:c1', 'entry:', 'kind:park']);
  const moneyIn = one.run('bnoKindGroups({ line: { credit_minor: 100 } }, [], [])').filter(Array.isArray).map((entry) => entry[0]);
  assert.ok(!moneyIn.some((value) => value.startsWith('refund:')));
});
console.log(pass + ' passed');
