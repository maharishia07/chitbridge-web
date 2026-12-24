'use strict';
// @type: unit
/**
 * cause-j-readers.test.cjs - one reader per fact (rule 2b; walk 14 Dec cause J, rows 9, 33, 35d): each pair is RUN, not read as text.
 * OWNS      row 33  the trial balance CSV export draws the compare columns only when the screen does (Compare: nothing = no Last year / Change / % columns)
 *           row 35d the Day book "no file" strip says what the api's `quiet` counts (entries with no file or receipt), and shows the api's number
 *           row 9   the registration PIN sentence promises Google sign-in only when the api lists Google as live (REG_LIVE, the sign-in window's own list)
 * CALLED BY CI unit step; by hand with node on this file
 * FLOW      load the page functions into a small context with stand-ins for the page globals ──▶ call them ──▶ read what they return
 * CARD      14-accounting/books
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public', 'app');
let failures = 0;
const check = (ok, message) => { console.log((ok ? '  ok ' : '  FAIL ') + message); if (!ok) failures++; };
const source = (file) => fs.readFileSync(path.join(PUB, file), 'utf8');
const fnText = (text, name) => { const at = text.indexOf('function ' + name + '('); if (at < 0) throw new Error('no function ' + name); const end = text.indexOf('\n}\n', at); return text.slice(at, end + 3); };

/* row 33: the CSV of the trial balance */
const money = vm.createContext({ console, CBMoney: { decimals: () => 2 }, CBUiField: { marks: () => ({ mark: ',' }) }, BK: { cur: 'AUD' } });
vm.runInContext(source('ui-money.js') + '\nthis.CBUiMoney = CBUiMoney;', money);
const tbContext = vm.createContext({ console, CBUiMoney: money.CBUiMoney, BK: {}, tx: (text) => text, esc: (text) => String(text), bkCsvCell: (cell) => String(cell), bkTab() {}, window: {} });
vm.runInContext(source('cap-books-tbline.js'), tbContext);
const reply = { currency: 'AUD', total_dr_minor: 1000, total_cr_minor: 1000, rows: [{ code: '1000', name: 'Cash', dr_minor: 1000, cr_minor: 0, prior_net_minor: 500, change_minor: 500, change_bp: 10000 }], compare: { how: 'year', from: '2025-07-01', to: '2025-12-15' } };
const head = (compareChoice) => { tbContext.BK.tbCmp = compareChoice; return vm.runInContext('bkTbCsv', tbContext)(reply).split('\r\n')[0]; };
check(head('none') === 'code,ledger,debit,credit', 'row 33: Compare "nothing" exports four columns, no compare columns (got "' + head('none') + '")');
check(/Last year/.test(head('year')) && /Change/.test(head('year')), 'row 33: Compare "last year" still exports Last year and Change');

/* row 35d: the Day book strip */
const books = source('cap-books.js');
const dayContext = vm.createContext({ console, BK: { dv: { r: { quiet: 3, needs: 2 } } }, tx: (text) => text, txn: (one, many, count) => (count === 1 ? one : many).replace('{count}', count), bkSeatChores: () => ({ day: false }), bkDvEvState: () => null });
vm.runInContext('this.needs = ' + fnText(books, 'bkDvNeeds').replace('function bkDvNeeds', 'function'), dayContext);
const strip = dayContext.needs().quiet();
check(strip === '3 entries have no bill or receipt attached', 'row 35d: the strip shows the api\'s `quiet` figure in words that name both (got "' + strip + '")');
dayContext.BK.dv.r.quiet = 1;
check(dayContext.needs().quiet() === '1 entry has no bill or receipt attached', 'row 35d: the singular says the same');

/* row 9: the PIN sentence */
const registration = source('register-country.js');
const said = (live) => {
  const context = vm.createContext({ console, REG_LIVE: live, tx: (text) => text, esc: (text) => text, ui: { field: () => '' } });
  vm.runInContext('this.html = ' + fnText(registration, 'regLockHtml').replace('function regLockHtml', 'function'), context);
  return context.html({});
};
check(!/Google/.test(said([])), 'row 9: no live Google = the sentence does not promise Google');
check(/Google/.test(said(['google'])), 'row 9: Google live = the sentence names Google');
console.log(failures ? 'FAILED' : 'PASSED');
process.exit(failures ? 1 : 0);
