/* e2e/books-doc-every-door.test.cjs — ONE form from every door (the owner, 1 Jan 2027): the same typing sends the same preview and the same Save from Receivables, Collections, a customer's card, Payables and + Entry.
 * OWNS      the proof that every door opens CBBooksDoc, that the body always says whether prices include the tax (never missing), that no box of the three kinds is without a word, in AU, NZ, AE and IN
 * CALLED BY node e2e/books-doc-every-door.test.cjs (offline, no browser: a fake page and a fake api)
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const SHOPS = [['AU', 'AUD', 'GST', '10'], ['NZ', 'NZD', 'GST', '15'], ['AE', 'AED', 'VAT', '5'], ['IN', 'INR', 'GST', '18']];
const DOORS = { sale_invoice: ['receivables', 'collections', 'customer', '+ Entry tile', '+ Entry opened at the kind'], supplier_bill: ['payables', '+ Entry tile', '+ Entry opened at the kind'], sale_credit_note: ['+ Entry tile', '+ Entry opened at the kind'] };

function page([, currency, taxWord, rate]) {
  const calls = [], dialogs = [], values = {}, words = [];
  const tile = (kind) => ({ kind, fields: [{ key: 'lines', columns: { gst_rate: taxWord + ' %' } }] });
  const world = {
    calls, dialogs, values, words, sheet: [], setTimeout, clearTimeout,
    tx: (text) => text, txf: (text) => text, esc: String,
    BK: { tab: 'daybook', dues: { c1: { party_id: 'c1', name: 'Harbour Walk Trading', side: 'customer' }, s1: { party_id: 's1', name: 'Kumar Traders', side: 'supplier' } } },
    bkPartyLabel: (id, name) => name, bkToday: () => '2027-01-01', bkCur: () => currency, bkMoney: (minor) => String(minor),bkRef: () => 'ref-1', bkWhy: (f, fallback) => fallback,
    bkMoneyInput: (o) => '<input id="' + o.id + '">', bkMoneyRead: () => 110000, CBUiMoney: { minorText: (minor) => String(minor).replace(/(\d\d)$/, '.$1') },
    toast: () => {}, closeModal: () => {}, bkTab: () => {}, booksDuesLoad: async () => null,
    enOpen: (preset) => world.sheet.push('open ' + ((preset && preset.kind) || '')), enPick: (id) => world.sheet.push('pick ' + id), enClose: () => world.sheet.push('close'),
    api: async (key, opts) => {
      calls.push([key, opts ? JSON.stringify(opts.body || null) : null]);
      if (key === 'booksEvents') return { may: { post: { ok: true } }, picks: { expense_class: [{ role: 'sundry_expense', name: 'Sundry expense' }] }, events: [{ kind: 'expense', fields: [{ key: 'tax_rate', default: rate, options: [{ v: '0', l: 'No ' + taxWord }, { v: rate, l: rate + '%' }] }] }, tile('sale_invoice'), tile('supplier_bill')] };
      return { ok: true, entry_no: '1' };
    },
    ui: {
      select: (o) => { words.push([o.id || o.mount, o.label]); return '<select id="' + o.id + '" data-value="' + o.value + '"></select>'; },
      field: (o) => { words.push([o.id || o.mount, o.label]); return '<input id="' + o.id + '">'; },
      action: (name, o) => { assert.strictEqual(typeof name, 'string', 'ui.action(name, options)'); if (name === 'command') words.push([o.mount, o.label]); return '<button></button>'; },
      dialog: (o) => { dialogs.push(o); }
    },
    document: { readyState: 'complete', addEventListener: () => {}, getElementById: (id) => (id in values ? { value: values[id] } : null), querySelector: () => null }
  };
  world.window = world;
  vm.createContext(world);
  world.ui.field.read = (id) => ({ value: values[id] === undefined ? '' : values[id] });
  vm.runInContext(read('state-pick.js'), world);
  vm.runInContext(read('books-doc-lines.js'), world);
  vm.runInContext(read('books-doc-save.js'), world);
  vm.runInContext(read('books-doc.js') + '\nthis.CBBooksDoc = CBBooksDoc;', world);
  return world;
}

/** open the kind by one door, type the same answers, press Save, return the body sent */
async function through(shop, kind, door) {
  const world = page(shop), party = kind === 'supplier_bill' ? 's1' : 'c1';
  if (door === '+ Entry tile') await world.enPick(kind);
  else if (door === '+ Entry opened at the kind') await world.enOpen({ kind });
  else await world.CBBooksDoc.open(kind, door, door === 'customer' ? { id: party, name: 'Harbour Walk Trading' } : null);
  await new Promise((done) => setTimeout(done, 0));
  assert.strictEqual(world.dialogs.length, 1, shop[0] + ' ' + kind + ' from ' + door + ': the one form opens');
  assert.ok(!world.sheet.some((call) => /^(open|pick) (sale|supplier)/.test(call)), door + ': the entry sheet draws no second form');
  const blank = world.words.filter(([, label]) => !label || /_/.test(label));
  assert.deepStrictEqual(blank, [], shop[0] + ' ' + kind + ': every box and button has a word');
  Object.assign(world.values, { bd_party: party, bd_date: '2027-01-01', bd_due: 'terms', bd_no: 'N-1', bd_what: 'Goods', bd_amount: '1100', bd_qty: '2', bd_tax: shop[3], bd_against: 'INV-1' });
  await world.dialogs[0].actions[1].options.onPress();
  return JSON.parse(world.calls.filter((call) => call[0] === 'booksEventPost').pop()[1]);
}

(async () => {
  let ran = 0;
  for (const shop of SHOPS) {
    for (const kind of Object.keys(DOORS)) {
      const sent = [];
      for (const door of DOORS[kind]) sent.push(await through(shop, kind, door));
      sent.forEach((body) => assert.deepStrictEqual(body, sent[0], shop[0] + ' ' + kind + ': every door sends the same'));
      if (kind !== 'sale_credit_note') assert.strictEqual(sent[0].price_includes_tax, 'true', 'whether prices include the tax is always said, and starts on included');
      ran += 1;
      console.log('ok  ' + shop[0] + ' ' + kind + ': ' + DOORS[kind].length + ' doors, one body');
    }
  }
  console.log('\n' + ran + ' passed');
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
