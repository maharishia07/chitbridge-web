'use strict';
/* tests/support/suspense-list-stand.cjs — the Suspense ledger's aged list (app/books-suspense-list.js) in a stand-in browser.
   OWNS      stand(options) → { run(code), context, panel(), asked, opened, spec() }
   CALLED BY tests/suspense-list-*-1229.test.cjs */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'app', 'books-suspense-list.js'), 'utf8');

const item = (number, more) => Object.assign({ entry_no: number, date: '2026-11-04', narration: 'words ' + number, side: 'dr', amount_minor: 100, open_minor: 100, state: 'open', days_open: 3 }, more);
const answerOf = (items, total) => ({ currency: 'AUD', parked: items, items_total: total || items.length, limit: 2, total_minor: 100, balance_minor: 100, balanced: true });

/** options: read(query, call) → the list's answer (or throws) */
function stand(options) {
  const out = { asked: [], opened: [] };
  let shown = null, spec = null;
  const list = { parentNode: { insertBefore: (panel) => { shown = panel; } } };
  const part = () => ({ parentNode: { insertBefore: () => {} }, addEventListener: () => {}, querySelector: () => null, style: {}, appendChild: () => {} });
  const element = () => {
    const parts = {};
    return { id: '', innerHTML: '', onclick: null, appendChild(child) { (this.slots = this.slots || []).push(child); }, setAttribute() {}, querySelector(selector) { return /more-failed/.test(selector) ? (this.slots || [])[0] || null : (parts[selector] = parts[selector] || part()); } };
  };
  const context = {
    console,
    document: {
      createElement: element,
      querySelector: () => null,
      getElementById: (id) => (id === 'lg_out' ? list : id === 'lt_suspense' && shown ? { remove: () => { shown = null; } } : null)
    },
    tx: (words) => words,
    txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => String(values[name])),
    esc: (words) => String(words),
    bkMoney: (minor) => String(minor),
    scrErr: (failure, subject, retry) => '<card ' + subject + (retry ? ' retry=' + retry : '') + ' ' + failure.message + '>',
    cbQuiet: () => {},
    toast: () => {},
    BK: { lt: { model: [{ ctrl: [{ code: '2900', role: 'suspense' }], groups: [] }] } },
    api: async (name, ask) => {
      if (name === 'booksAccounts') return { accounts: [{ code: '2900', role: 'suspense' }] };
      out.asked.push((ask && ask.query) || {});
      return options.read((ask && ask.query) || {}, out.asked.length);
    },
    bkOpenLedger: (code) => out.opened.push({ code, bank: context.BANK_HUB && context.BANK_HUB.acct }),
    CBPageMore: { create: (made) => { spec = made; const rows = made.first.rows.slice(); return { rows: () => rows, total: () => made.first.total, watch: () => {}, nav: () => ({ mode: () => 'scroll', setFirst: () => {}, first: () => 0, current: () => 1, pageRows: () => rows }) }; } },
    CBPageUI: { html: () => '', bind: () => {} },
    BANK_HUB: { acct: '1010' }
  };
  vm.createContext(context);
  vm.runInContext(SOURCE, context, { filename: 'books-suspense-list.js' });
  out.context = context;
  out.run = (code) => vm.runInContext(code, context);
  out.open = () => out.run("bkSuspenseAged({ to: '2026-11-30' }, { code: '2900' })");
  out.panel = () => (shown ? shown.innerHTML + (shown.slots || []).map((slot) => slot.innerHTML).join('') : '');
  out.spec = () => spec;
  return out;
}

module.exports = { stand, item, answerOf };
