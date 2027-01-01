'use strict';
/* tests/support/bank-one-stand.cjs — the Bank's one-screen page (app/bank-one.js + bank-one-line.js) in a stand-in browser, for the checks of adding lines from it.
   OWNS      stand(options) → { run(code), sent, ticks, reads, rows }
   CALLED BY tests/bank-one-*-1229.test.cjs */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const APP = path.join(__dirname, '..', '..', 'public', 'app');
const file = (name) => fs.readFileSync(path.join(APP, name), 'utf8');

/** one line still to post, ready for a press; `more` widens the item */
function line(key, words, debit, more) {
  const item = Object.assign({ key, line: { narration: words, debit_minor: debit, credit_minor: 0, date: '2026-11-04' }, event: { class: 'fees' }, entry: { lines: [{ role: 'fees', dr_minor: debit }, { code: '1010', cr_minor: debit }] } }, more);
  return { status: 'need', narration: words, item };
}

/** options: rows · owed (codes still to answer) · post(keys, only) → what the one post answers (or throws) */
function stand(options) {
  const out = { rows: options.rows, sent: [], reads: 0, only: '' };
  const results = {};
  const ctl = {
    view: () => ({ items: out.rows.map((row) => row.item), results }),
    tick: () => {},
    only: (keys) => { if (keys !== undefined) out.only = keys; return out.only; },
    resolveLine: () => ({ ok: true })
  };
  const nothing = () => {};
  const context = {
    console,
    window: { addEventListener: nothing },
    document: { addEventListener: nothing, getElementById: () => null, querySelector: () => null },
    location: { hash: '' },
    tx: (words) => words,
    txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => String(values[name])),
    bkbE: (words) => String(words),
    packWord: () => 'GST',
    CBBankWords: require(path.join(APP, 'bank-words.js')),
    bgpWordsOf: (item) => item.line.narration,
    bkQuiet: nothing,
    cbRefusalSaid: (failure, fallback) => fallback,
    bkbNoCountryWords: () => true,
    bkbReadOnly: () => false,
    bkbLineRows: () => out.rows,
    bkbBanks: (accounts) => accounts,
    bkshStatementAccount: () => ({ code: '1010', role: 'bank' }),
    bulkSums: () => ({ total: 0, in: 0, tax: 0 }),
    bulkTaxWords: (words) => words,
    bkshAddedWords: (done) => (done.failed ? done.added + ' added, ' + done.failed + ' not added: each says why on its line.' : done.added + ' added to your books.'),
    bkshAfterPost: async () => { out.reads += 1; },
    BANK_PAGE: { accts: [{ code: '1010', role: 'bank' }, { code: '1020', role: 'savings' }], acct: '1010' },
    BKSH: { ctl, posting: false, taxRegistered: false },
    /* the page reads the three states through their readers (cap-bank.js, cap-bank-sheet.js, cap-bank-statements.js) */
    bankPageNow: () => context.BANK_PAGE,
    bkshNow: () => context.BKSH,
    bkstNow: () => context.BKST
  };
  context.bkshPostReady = async () => {
    const keys = [].concat(out.only);
    out.sent.push(keys);
    const done = await (options.post || ((sent) => ({ tried: sent.length, added: sent.length, failed: 0 })))(keys, results);
    return done;
  };
  context.bankOthers = () => ({ complete: false, done: false, files: [] }); /* one statement: no other is read, so bank-one-all.js adds no line */
  context.bankOthersFiles = () => [];
  vm.createContext(context);
  /* the screen draws its buttons with the shared button: the real one is loaded, never a stand-in (window set aside, so it puts itself on the page's own scope) */
  const page = context.window;
  delete context.window;
  ['ui.js', 'ui-shape.js'].forEach((name) => vm.runInContext(file(name), context, { filename: name }));
  context.window = page;
  context.ui = context.CBUi;
  vm.runInContext(file('bank-one-all.js'), context, { filename: 'bank-one-all.js' });
  vm.runInContext(file('bank-one.js'), context, { filename: 'bank-one.js' });
  vm.runInContext(file('bank-one-line.js'), context, { filename: 'bank-one-line.js' });
  vm.runInContext(file('bank-one-press.js'), context, { filename: 'bank-one-press.js' });
  vm.runInContext(file('bank-one-tax.js'), context, { filename: 'bank-one-tax.js' });
  context.bnoAgain = nothing;
  context.bnoChart = () => ({ expense: [], income: [], taxKinds: [] });
  context.bnoOwed = () => options.owed || [];
  context.bnoNames = () => '';
  out.run = (code) => vm.runInContext(code, context);
  out.context = context;
  return out;
}

module.exports = { stand, line };
