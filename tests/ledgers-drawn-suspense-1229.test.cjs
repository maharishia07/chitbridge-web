'use strict';
/* The drawn Ledgers page shows the Suspense ledger's open amounts above its T account, on both ways in: coming from the Bank, and choosing 2900 in the list; another ledger takes them away; a read that fails
   offers Try again. Run: node tests/ledgers-drawn-suspense-1229.test.cjs */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

function page(first, options) {
  const out = { shown: null, painter: null, handlers: {} };
  const made = {};
  const stub = (name) => made[name] || (made[name] = {
    name, innerHTML: '', textContent: '', title: '', scrollTop: 0, classList: { toggle() {}, remove() {}, add() {} }, setAttribute() {},
    addEventListener: (type, handler) => { out.handlers[name + ':' + type] = handler; },
    querySelector: (selector) => stub(selector), querySelectorAll: () => [], parentNode: { insertBefore: (panel) => { out.shown = panel; } }
  });
  const nothing = () => {};
  const context = {
    console, setTimeout, innerWidth: 1138, BK_PAGE: 50, localStorage: { getItem: () => null, setItem: nothing },
    BK: { tab: 'ledgers', lt: { sel: { code: first } }, lgp: { preset: 'fy' }, dues: {} },
    document: {
      body: { classList: { remove: nothing } },
      createElement: () => ({ id: '', innerHTML: '', onclick: null, querySelector: () => null, appendChild: nothing }),
      querySelector: (selector) => (/lgd-body/.test(selector) && made['.lgd-body'] ? made['.lgd-body'] : null),
      getElementById: (id) => (id === 'lt_suspense' && out.shown ? { remove: () => { out.shown = null; } } : null)
    },
    tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => String(values[name])), esc: (words) => String(words),
    bkMoney: (minor) => String(minor), scrErr: (failure, subject, retry) => '<card retry=' + retry + '>', cbQuiet: nothing, toast: nothing,
    bkLtPrefKey: () => 'k', cbStoreRead: () => ({}), bkRange: () => ({ from: '2026-07-01', to: '2026-11-30' }), bkBalances: async () => ({}), booksDuesLoad: async () => null, bkLtPrefsRead: nothing, bkLtPrefsSave: nothing,
    bkLtModel: () => [{ ctrl: [{ code: '2900', role: 'suspense' }, { code: '1500', role: 'bank' }], groups: [] }], bkLtRestoreTarget: () => null, bkLtAddressed: () => null, bkLtAskedCode: () => '' /* no code in the address */, bkLtAcct: () => null, bkTSplit: nothing, bkStmtCss: () => '',
    bkDbStep: () => null, bkDbPeriod: () => ({ preset: 'fy' }), bkDbPeriodLabel: () => 'this year', bkFyWord: (words) => words, bkTitleMore: () => null, bkReadOnlySeat: () => true, bkErr: () => 'error',
    CBTopRow: { html: () => '', bind: nothing, pickButton: () => '' }, CBPageTop: { head: nothing },CBLedgersList: { html: () => '', menu: () => ({}), list: () => '' }, CBLedgersAdd: { head: nothing },
    CBLedgersViews: { html: () => '<T>', keyOf: () => '' }, CBOpenBox: { keep: (list, how, draw) => draw(), bind: nothing, isOpen: () => false, open: nothing },
    CBEntryBox: { closePencil: nothing, onGoto: nothing, forget: nothing }, CBViewDoor: { register: (name, painter) => { out.painter = painter; } },
    api: async (name) => {
      if (name === 'booksAccounts') return { accounts: [{ code: '2900', name: 'Suspense' }, { code: '1500', name: 'Bank' }] };
      if (name === 'booksLedger') return { lines: [], to: '2026-11-30', currency: 'AUD', closing_minor: 100 };
      if (options && options.fails) throw new Error('down');
      return { currency: 'AUD', parked: [{ entry_no: 'MJ/7', date: '2026-11-04', narration: 'not known yet', side: 'dr', amount_minor: 100, open_minor: 100, state: 'open', days_open: 3 }], items_total: 1, total_minor: 100, balance_minor: 100, balanced: true, may_clear: true };
    }
  };
  context.window = context;
  vm.createContext(context);
  ['books-suspense-list.js', 'books-ledgers-drawn.js'].forEach((name) => vm.runInContext(app(name), context, { filename: name }));
  out.stub = stub;
  out.settle = () => new Promise((done) => setTimeout(done, 20));
  out.open = async () => { await out.painter(stub('body'), {}); await out.settle(); };
  out.pick = async (code) => {
    const button = { getAttribute: (name) => ({ 'data-lgd': 'pick', 'data-code': code, 'data-party': null }[name]) };
    const press = Object.keys(out.handlers).filter((key) => /lgd-nav:click$/.test(key))[0];
    out.handlers[press]({ target: { closest: () => button } });
    await out.settle();
  };
  out.words = () => (out.shown ? out.shown.innerHTML : '');
  return out;
}

(async () => {
  const fromBank = page('2900');
  await fromBank.open();
  assert.ok(fromBank.words().indexOf('not known yet') >= 0 && fromBank.words().indexOf('Enter what it was') >= 0, 'from the Bank: the open amounts, each with "Enter what it was"');

  const fromList = page('1500');
  await fromList.open();
  assert.strictEqual(fromList.words(), '', 'another ledger shows no such list');
  await fromList.pick('2900');
  assert.ok(fromList.words().indexOf('not known yet') >= 0, 'chosen in the list: the same list');
  await fromList.pick('1500');
  assert.strictEqual(fromList.words(), '', 'and it goes when another ledger is chosen');

  const down = page('2900', { fails: true });
  await down.open();
  assert.ok(down.words().indexOf('retry=bkSuspenseRetry()') >= 0, 'a failed read offers Try again');
  console.log('ledgers-drawn-suspense-1229: ok');
})().catch((failure) => { console.error(failure.message); process.exit(1); });
