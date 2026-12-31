'use strict';
// @type: unit
/**
 * bank-step1-names-1228.test.cjs - step 1 of a month with two statements: each name is the press that reads it (28 Dec 2026).
 * OWNS      two statements: two presses carrying their own file; one statement: plain words; the press from step 1 reads that file, signed or not, and goes on to its lines.
 * CALLED BY node tests/bank-step1-names-1228.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').replace(/\r\n/g, '\n');
const cut = (source, head) => { const start = source.indexOf(head); return source.slice(start, source.indexOf('\n}\n', start) + 2); };
const read = [], stepped = [], now = { tab: 'statements', month: '2026-11' };
const account = { account_id: 'a1', code: '1500' };
const files = [{ id: 'one', account_id: 'a1', period_from: '2026-11-01', period_to: '2026-11-15' }, { id: 'two', account_id: 'a1', period_from: '2026-11-16', period_to: '2026-11-30' }];
const ctx = { bkstE: (text) => String(text), bkDate: (iso) => iso, txf: (text, p) => text.replace(/\{(\w+)\}/g, (all, name) => p[name]), tx: (text) => text, bhtStatementsHtml: () => '', bkQuiet: () => {}, bhtAccount: () => account, bankHubNow: () => now,
  BKST: { data: { files } }, bhtBankState: () => ctx.BKST,BFL_PICK: { key: 'k' }, bghReadFile: (file) => { read.push(file.id); return Promise.resolve(); }, bflStep: (code, tab, month) => stepped.push([code, tab, month]) };
vm.createContext(ctx);
const views = app('bank-flow-views.js');
ctx.txn = (one, many, count, p) => ctx.txf(count === 1 ? one : many, Object.assign({ count }, p));
vm.runInContext(cut(views, 'function bflFileName') + cut(views, 'function bflFileCount') + cut(views, 'function bflFilesHtml') + cut(views, 'function bflReadOther') + ';this.html = bflFilesHtml; this.press = bflReadOther;', ctx);

const two = ctx.html(files, account);
assert.ok(two.includes('data-file="one"') && two.includes('data-file="two"') && two.includes('Statement 2026-11-16 to 2026-11-30</button>'));
assert.ok(!ctx.html(files.slice(0, 1), account).includes('<button'), 'one statement: nothing to choose');
console.log('ok  two statements in a month: each name is a press');

const counted = ctx.html([Object.assign({ open_lines: 3 }, files[0]), Object.assign({ open_lines: null }, files[1])], account);
assert.ok(counted.includes('· 3 lines to answer') && counted.includes('· not counted yet') && !counted.includes('0 lines'));
assert.ok(ctx.html([Object.assign({ open_lines: 0 }, files[0])], account).includes('· nothing to answer'));
assert.ok(!two.includes('bank-flow-file-count'), 'a server that sends no count: nothing is said');
console.log('ok  each statement says its count; never counted is not zero');

Promise.resolve(ctx.press({ getAttribute: () => 'two' })).then(() => {
  assert.deepStrictEqual(read, ['two']);
  assert.strictEqual(now.pick, 'two');
  assert.strictEqual(JSON.stringify(stepped), JSON.stringify([['1500', 'needs', '2026-11']]));
  console.log('ok  the press reads that statement and goes on to its lines');
}).catch((failure) => { console.error(failure); process.exit(1); });
