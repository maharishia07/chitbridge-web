'use strict';
// @type: unit
/**
 * fw5-bank-1223.test.cjs - FW5-03 / FW5-04 / FW5-05 (Fable walk 23 Dec 2026, round 5): the Bank words and the stacked answer card.
 *
 * OWNS      both directions of: a one-day range reads as one day (bkhStatementName); the signed-off head names its account only with 2+ banks (bkstSignedWho); and the source guards that
 *           the proposal names the STATEMENT's account (legName reads cfg.statementName, the page's chart name), "Read: n lines" goes through txn, and the one-line answer is a stacked card (no table).
 * CALLED BY ci.yml (the unit checks)
 * FLOW      lift the helpers into a vm -> feed them the walk's figures -> read the answer; then read the callers' source
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const lift = (source, name) => { const at = source.indexOf('function ' + name + '('); return source.slice(at, source.indexOf('\n}\n', at) + 3); };
const home = app('cap-bank-home.js'), stm = app('cap-bank-statements.js');
const nameLine = home.split('\n').filter((line) => line.startsWith('const bkhStatementName'))[0];
const box = { BKST: { data: null }, bkDate: (day) => day };
vm.createContext(box);
vm.runInContext(nameLine + '\n' + lift(stm, 'bkstSignedWho'), box);

check(box.bkhStatementName('2026-12-18', '2026-12-18') === '2026-12-18', 'FW5-05: a one-day file reads as that day, once');
check(box.bkhStatementName('2026-11-20', '2026-12-18') === '2026-11-20 – 2026-12-18', 'FW5-05: a longer file keeps its from – to range');
const carried = { to: '2026-12-14', accounts: [{ account_id: 'a', to: '2026-12-18' }, { account_id: 'b', to: '2026-12-14' }] };
box.BKST.data = { accounts: [{ account_id: 'a', name: 'Business bank account' }, { account_id: 'b', name: 'Business saver account' }] };
check(box.bkstSignedWho(carried) === ' (Business saver account)', 'FW5-05: two banks: the head names the account the earliest sign-off is on');
box.BKST.data = { accounts: [{ account_id: 'a', name: 'Business bank account' }] };
check(box.bkstSignedWho(carried) === '', 'FW5-05: one bank: nothing is added to the head');
check(/period_from, file\.period_to\)/.test(stm) && !/bkDate\(file\.period_from\)\) \+ ' – '/.test(stm), 'FW5-05: the Statements Period column reads the one range formatter');
const add = app('bank-add-page.js');
check(/txn\('Read: \{count\} line, \{a\} to \{b\}\.'/.test(add) && !/txf\('Read: \{n\} lines/.test(add), 'FW5-05: "Read: 1 lines" is gone: a plural through txn');
check(/period\.from === period\.to\) return txn\(/.test(add), 'FW5-05: a one-day file says its day once');

const parts = app('bank-preview-ui-parts.js'), sheet = app('cap-bank-sheet.js');
check(/leg\.account === 'bank' \? statementAccountName\(cfg\) : ''/.test(parts) && /function statementAccountName\(cfg\) \{ return cfg\.statementName \? cfg\.statementName\(\) : ''; \}/.test(parts), 'FW5-03: the bank leg of a proposal is named by the statement\'s own account');
check((sheet.match(/statementName: \(\) => bkshStatementAccount\(\)\.name/g) || []).length === 2, 'FW5-03: the sheet and the page painters both hand the statement\'s account name');

const ui = app('bank-preview-ui.js'), row = app('bank-guess-row.js'), css = app('bank-hub.css');
check(/only && cfg\.stacked \? \(items\[0\] \? ctx\.answerCard/.test(ui) && /function answerCard/.test(parts), 'FW5-04: the one-line answer is a stacked card, the table only when not stacked');
check(/bkshPageUi\(host, bgrChanged, BANK_ROW\.key, true\)/.test(row) && /function bkshPageUi\(host, changed, only, stacked\)/.test(sheet), 'FW5-04: the row answer asks for the stacked card');
check(/#bgr_host \.bd-ans \.bd-btn\{[^}]*min-height:44px/.test(css) && /max-width:760px\)\{\s*#bgr_host \.bd-ans \.bd-ask\{flex:1 1 100%\}\s*#bgr_host \.bd-ans \.bd-btn\{flex:1 1 100%;width:100%\}/.test(css), 'FW5-04: buttons 44 px high, full width at 390');
check(/#bgr_host \.bd-ans \.bd-why[^{]*\{order:2;flex:1 1 100%/.test(css), 'FW5-04: the notes come last, on their own line');
console.log(failures ? failures + ' FAILED' : 'all ok');
process.exitCode = failures ? 1 : 0;
