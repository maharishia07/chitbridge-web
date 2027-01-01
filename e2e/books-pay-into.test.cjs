/* e2e/books-pay-into.test.cjs — public/app/books-pay-into.js (W2-58): which account the money of Pay / Receive goes through.
 * OWNS      the unit proof: one account = no choice and nothing sent; several = the usual one chosen and still nothing sent; another picked = `account` on the payment; cash and bank lists apart; card has none; a failed read keeps the usual
 * CALLED BY node e2e/books-pay-into.test.cjs (offline, no browser: a fake page and a fake api)
 * FLOW      load the module beside the Bank page's own account rule (cap-bank.js bkbBanks) -> fill -> read what is drawn and what is sent
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * MIN walk (the pay sheet's own walks open it; this file drives the same functions on a fake page)
 * MIN cream-and-dark-1366-390 (only the shared select draws; no colour or width of its own)
 * MIN aa-contrast (the shared select carries the contrast)
 * MIN could-not-read-words (a failed read draws no choice and the payment is sent as before)
 * MIN string-layer (the two labels pass through the shared select, which translates its label)
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-pay-into.js'), 'utf8');
const bankRule =read('cap-bank.js').split('\n').filter((row) => /^const bkbIsBank/.test(row)).join('\n') + '\n' + /^function bkbBanks[\s\S]*?\n}/m.exec(read('cap-bank.js'))[0];

const ledger = (code, name, role, parent) => ({ code, name, role, parent_code: parent, is_group: false, active: true });
const SHOP = [ledger('1000', 'Cash', 'cash', 'C'), ledger('1500', 'Everyday account', 'bank', 'B'), ledger('1501', 'Savings account', null, 'B'), ledger('1502', 'Tax account', null, 'B'), ledger('1520', 'Card settlements', 'card', 'B')];

function page(accounts) {
  const box = { innerHTML: '' }, drawn = [];
  const world = {
    picked: '', drawn, box,
    api: async () => { if (!accounts) throw new Error('No connection.'); return { accounts }; },
    ui: { select: (o) => { drawn.push(o); world.picked = o.value; return '<select id="' + o.id + '">'; } },
    document: { getElementById: (id) => (id === 'pay_into' ? box : id === 'pay_account' && box.innerHTML ? { value: world.picked } : null) }
  };
  world.tx = (words) => words;
  vm.createContext(world);
  vm.runInContext(bankRule + '\n' + source + '\nthis.CBPayInto = CBPayInto;', world);
  return world;
}

(async () => {
  let world = page(SHOP);
  await world.CBPayInto.fill('bank');
  assert.deepStrictEqual(world.drawn[0].options.map((item) => item.value), ['1500', '1501', '1502'], 'the bank accounts, never cash or the card ledger');
  assert.strictEqual(world.drawn[0].value, '1500', 'the usual one is chosen');
  assert.deepStrictEqual(world.CBPayInto.body({ mode: 'bank' }), { mode: 'bank' }, 'left alone, the payment is sent as before');
  world.picked = '1501';
  assert.deepStrictEqual(world.CBPayInto.body({ mode: 'bank' }), { mode: 'bank', account: '1501' });
  console.log('ok  three bank accounts: the usual one chosen, another is sent');

  world.CBPayInto.show('cash');
  assert.strictEqual(world.box.innerHTML, '', 'one cash account: no choice');
  assert.deepStrictEqual(world.CBPayInto.body({ mode: 'cash' }), { mode: 'cash' }, 'and nothing is carried over from the bank choice');
  world.CBPayInto.show('card');
  assert.strictEqual(world.box.innerHTML, '');
  world.CBPayInto.show('cheque');
  assert.ok(world.box.innerHTML, 'a cheque asks which bank account too');
  console.log('ok  one cash account and a card ask nothing; a cheque asks the bank account');

  /* the sheet opens on Cash, How moves to Bank before the accounts arrive: the bank choice is drawn, and a cash account never rides on a bank payment */
  const TWO = [ledger('1000', 'Cash', 'cash', 'C'), ledger('1001', 'Petty cash', null, 'C'), ledger('1500', 'Everyday account', 'bank', 'B'), ledger('1501', 'Savings account', null, 'B')];
  world = page(TWO);
  world.payMode = () => 'bank';
  await world.CBPayInto.fill('cash');
  assert.deepStrictEqual(world.drawn[0].options.map((item) => item.value), ['1500', '1501'], 'the choice is the one for How as it is now');
  world.CBPayInto.show('cash');
  world.picked = '1001';
  assert.deepStrictEqual(world.CBPayInto.body({ mode: 'bank' }), { mode: 'bank' }, 'a box drawn for cash sends nothing on a bank payment');
  assert.deepStrictEqual(world.CBPayInto.body({ mode: 'cash' }), { mode: 'cash', account: '1001' });
  console.log('ok  the account follows How as it is, and never crosses from cash to bank');

  world = page(null);
  await world.CBPayInto.fill('bank');
  assert.ok(/could not be read/.test(world.box.innerHTML), 'the failed read is said');
  assert.deepStrictEqual(world.CBPayInto.body({ mode: 'bank' }), { mode: 'bank' });
  console.log('ok  a failed read is said in one line and keeps the usual account');
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
