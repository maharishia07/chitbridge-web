'use strict';
/* tests/bank-hub-server-state-1222.test.cjs — FW4-02 (months from the account's own first day) and FW4-04 (the hub's next step from the server's count, never the browser's last fetch), both directions.
 * OWNS      bhcServerOpen (the server's open_lines per unsigned kept file: counted, never counted, or an older server that sends none) · bkhBeforeAccount (no month before accounts[].starts_on is asked) · the hub's next step identical whatever this browser last read · bkcSignWords
 * CALLED BY .github/workflows/ci.yml (web check job)
 * FLOW      the real bank-hub-card.js, bank-hub-next.js, cap-bank-home.js and cap-bank-chart.js lines, run in a stand-in page; no network
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * MUTATION  read the device's count (bkbLoad 'todo') in bhcNextOf again and the "same on every browser" check fails; drop the starts_on term from bkhGapOf and the October / November checks fail.
 */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
function fn(text, name) {
  const i = text.indexOf('function ' + name + '('); assert(i >= 0, name + ' is in the source');
  let d = 0; const j = text.indexOf('{', i);
  for (let k = j; k < text.length; k++) { if (text[k] === '{') d++; else if (text[k] === '}' && --d === 0) return text.slice(i, k + 1); }
  throw new Error('unbalanced ' + name);
}
const line = (text, name) => text.split('\n').find((l) => l.startsWith('const ' + name + ' = ')) + '\n';
let ran = 0; const ok = (c, m) => { assert(c, m); ran++; console.log('  ok  ' + m); };
const home = app('cap-bank-home.js'), card = app('bank-hub-card.js'), chart = app('cap-bank-chart.js');
const device = { todo: null };
const cx = vm.createContext({ bkhFileSigned: () => false, bkbLoad: (key) => (key === 'todo' ? device.todo : null), BKST: { data: null } });
vm.runInContext(line(home, 'bkhBeforeAccount') + line(card, 'bhcOpenOf') + fn(card, 'bhcServerOpen') + fn(chart, 'bkcServerFiles') + line(chart, 'bkcSignWords').replace('tx(', 'String(').replace(/tx\(/g, 'String(') + fn(chart, 'bkcToAnswer'), cx);
const NEXT = require('../public/app/bank-hub-next.js');
const acct = { account_id: 'a1', code: '1500', starts_on: '2026-12-02' }, older = { account_id: 'a2', code: '1510' };
const file = (over) => Object.assign({ id: 'f1', account_id: 'a1', period_from: '2026-12-02', period_to: '2026-12-18' }, over);
const dataOf = (files) => ({ files, accounts: [acct] });
(async () => {
  const before = (a, m) => vm.runInContext('bkhBeforeAccount', cx)(a, m);
  ok(before(acct, '2026-10') && before(acct, '2026-11') && !before(acct, '2026-12') && !before(acct, '2027-01'), 'FW4-02: October and November are before an account whose first day is 2 Dec; December is not');
  ok(!before(older, '2026-10') && !before(null, '2026-10'), 'FW4-02: an account with no starts_on is asked from the books start as before');
  const open = vm.runInContext('bhcServerOpen', cx);
  ok(open(dataOf([file({ open_lines: 4 })]), acct).open === 4 && open(dataOf([file({ open_lines: 4 })]), acct).unknown === '', 'FW4-04: four lines counted on the server = four lines need you');
  ok(open(dataOf([file({ open_lines: null })]), acct).unknown === '2026-12', 'FW4-04: never counted = the month to check first, never Sign off');
  ok(open(dataOf([file({})]), acct) === null, 'FW4-04: an older server (no open_lines key) = the device reading stands');
  ok(open(dataOf([file({ open_lines: 0 })]), acct).open === 0, 'FW4-04: counted and nothing to answer = 0 (Sign off may be offered)');
  const rows = [{ month: '2026-12', state: 'open', lapsed: false }];
  const nextOf = (server) => NEXT.bhnNext({ rows, files: 1, toAnswer: server.open, unread: server.unknown, guessed: 0, mayAdd: true });
  device.todo = null; const a = nextOf(open(dataOf([file({ open_lines: 4 })]), acct));
  device.todo = { n: 0, acct: '1500', to: '2026-12-18' }; const b = nextOf(open(dataOf([file({ open_lines: 4 })]), acct));
  ok(a.words === b.words && /4 lines need you/.test(a.words), 'FW4-04: the same sentence whatever this browser last read (' + a.words + ')');
  ok(/Check the lines of/.test(nextOf(open(dataOf([file({ open_lines: null })]), acct)).words), 'FW4-04: never counted says Check the lines');
  ok(/Sign off/.test(nextOf(open(dataOf([file({ open_lines: 0 })]), acct)).words), 'FW4-04: counted zero offers Sign off');
  cx.BKST.data = dataOf([file({ open_lines: 3 })]);
  ok(vm.runInContext('bkcToAnswer', cx)(acct, '2026-12') === 3, 'FW4-04: the chart note reads the server count too');
  const sheet = app('cap-bank-sheet.js');
  ok(/\.account \|\| null/.test(fn(sheet, 'bkshModeOf')), 'FW4-02: a bank ledger the owner added stands in by its code in the entry body');
  console.log(ran + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
