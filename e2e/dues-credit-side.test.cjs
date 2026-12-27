'use strict';
// @type: unit
/**
 * dues-credit-side.test.cjs - DUES-CREDIT-SIDE-1: a customer who paid MORE than the bill (the shop owes THEM) is not listed as owing. Walk Customer 001 paid A$20.00 on a bill of A$11.00:
 * the shop owes them A$9.00, yet Dues and Receivables said "To collect", "Total due A$9.00", with Remind. The page's own functions are RUN on hand figures (A$, minor units):
 *   X: customer, balance -900 (paid ahead)   Y: customer, balance +1100 (owes)   the api's heads: rcv = 1 party 1100, cadv = 1 party -900
 * Right: X sits under its own head "Customers paid ahead" ("you owe A$9.00"), the row says "paid in advance - you owe them", no Remind (Adjust stays); Y is under To collect with Remind.
 * The pay pattern says -47 as "usually 47 days early", never "usually -47 days after the due date".
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      16-finance/receivables-and-payables
 * Run: node e2e/dues-credit-side.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const t = (name, ok, got) => { if (ok) pass++; else { fail++; console.log('  FAIL ' + name + (got !== undefined ? ' ' + JSON.stringify(got) : '')); } };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').replace(/\r/g, '');
const books = read('cap-books.js') + read('cap-books-needs.js') /* 26 Dec: the net line and its reader live with the Needs-you words */, pattern = read('cap-books-paypattern.js');
const grab = (src, name) => { const m = src.match(new RegExp('(?:async )?function ' + name + '\\([\\s\\S]*?\\n\\}\\n')); return m ? m[0] : ''; };
const NAMES = ['bkDuesCustomerCredit', 'bkDuesAdvance', 'bkDuesSide', 'bkDuesCols', 'bkDuesPartyCell', 'bkDuesDueCell', 'bkDuesOldestCell', 'bkDuesForeign', 'bkLgDash', 'bkDuesActs', 'bkDuesVerb', 'bkPartyKind', 'bkOwes', 'bkDuesServerHead', 'bkDuesGroup', 'bkDuesNetParts', 'bkDuesNetLine', 'bkRemindTarget', 'bkRemindNone', 'bkRemindReach'];
const X = { party_id: 'P3', name: 'Walk Customer 001', side: 'customer', balance_minor: -900 };
const Y = { party_id: 'P4', name: 'Walk Customer 002', side: 'customer', balance_minor: 1100 };
const money = (minor) => 'A$' + (Math.abs(minor) / 100).toFixed(2);
/* the real money engine and the page's money helper (cap-books reads its group sums through CBUiMoney.sumMinor) */
function realMoneyUi() {
  globalThis.window = globalThis; globalThis.ui = { words: (english) => english, escape: (text) => text, style() {} }; globalThis.CBLocale = { number: () => '1' };
  globalThis.CBMoney = require('../public/engine/money.js');
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'ui-field.js'), 'utf8'));
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'ui-money.js'), 'utf8'));
  return vm.runInThisContext('CBUiMoney');
}
const box = vm.createContext({
  CBUiMoney: realMoneyUi(), esc: String, tx: (x) => x, txf: (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k]), txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n),
  bkMoney: money, bkCur: () => 'AUD', bkFailedRead: () => {}, cbIsChitId: () => false, api:async (key) => (key === 'booksPayPreview' ? { currency: 'AUD', party: { name: 'X' }, proposal: box.proposal } : { phone: '1' }), bkMountAttribute: () => '', bkTapAttribute: () => '', bkOwedFlags: () => '', bkDuesForeign: () => '', bkNeedChips: () => '', bkPartyLabel: (id, name) => name, escJs: String,
  BK: { dues: { P3: X, P4: Y }, duesRaw: { side_groups: { rcv: { count: 1, total_minor: 1100 }, cadv: { count: 1, total_minor: -900 }, adv: { count: 0, total_minor: 0 }, pay: { count: 0, total_minor: 0 } } } }
});
t('the page has its credit helper', !!grab(books, 'bkDuesCustomerCredit'));
vm.runInContext(NAMES.map((n) => grab(books, n)).join('\n') + '\n;this.cols = typeof bkDuesCols === "function" ? bkDuesCols("AUD") : null; this.acts = typeof bkDuesActs === "function" ? bkDuesActs : null; this.netLine = typeof bkDuesNetLine === "function" ? bkDuesNetLine : null; this.target = typeof bkRemindTarget === "function" ? bkRemindTarget : null; this.group = typeof bkDuesGroup === "function" ? bkDuesGroup("AUD") : null;', box);
const safe = (name, fn) => { try { fn(); } catch (failure) { t(name + ' (crashed: ' + failure.message + ')', false); } };
safe('rows', () => {
  const due = box.cols.find((col) => col.key === 'due');
  const cellX = due.cell(X), cellY = due.cell(Y);
  t('X, who paid ahead: the row says "paid in advance - you owe them"', /data-b="credit"/.test(cellX) && /you owe them/.test(cellX), cellX);
  t('Y, who owes: no such words', !/credit/.test(cellY) && /A\$11\.00/.test(cellY), cellY);
  const actsX = box.acts(X), actsY = box.acts(Y);
  t('X: no Remind button (nothing is owed to the shop); Adjust stays', !/dues-remind-P3/.test(actsX) && />Adjust</.test(actsX), actsX);
  t('Y: Remind and Receive are there', /dues-remind-P4/.test(actsY) && />Receive</.test(actsY), actsY);
});
safe('groups', () => {
  const by = box.group.by;
  t('X is under customers paid ahead, Y under To collect', by(X)[1] === 'cadv' && by(Y)[1] === 'rcv', [by(X), by(Y)]);
  t('the head order carries cadv after rcv', box.group.order.join() === 'rcv,cadv,adv,pay', box.group.order);
  const line = box.group.fig([X], 'side', 'cadv'), lineY = box.group.fig([Y], 'side', 'rcv');
  t('the head says "1 party - you owe A$9.00" for X and "they owe you A$11.00" for Y, from the server\'s whole-set figures', /1 party/.test(line) && /you owe A\$9\.00/.test(line) && /they owe you A\$11\.00/.test(lineY), [line, lineY]);
});
safe('pattern', () => {
  const pctx = vm.createContext({ esc: String, tx: (x) => x, txn: (one, many, n) => (Number(n) === 1 ? one : many).replace('{count}', n), txf: (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k]), PAYPAT_TONES: { no_history: { colour: '#000', word: 'No history' } } });
  vm.runInContext('var PAYPAT_MIN_PAID = 3;' + grab(pattern, 'payPatternToneOf') + grab(pattern, 'payPatternWords') + ';this.words = payPatternWords;', pctx);
  const early = pctx.words({ usual_days: -47 }), late = pctx.words({ usual_days: 3 });
  t('-47 reads "usually 47 days early", with no minus', /usually 47 days early/.test(early) && !/-47/.test(early), early);
  t('-1 reads "usually 1 day early" (the plural helper)', /usually 1 day early/.test(pctx.words({ usual_days: -1 })), pctx.words({ usual_days: -1 }));
  t('3 still reads "usually 3 days after the due date"', /usually 3 days after the due date/.test(late), late);
});
safe('older api', () => {
  box.BK.duesRaw = { side_groups: { rcv: { count: 2, total_minor: 100 }, adv: { count: 0, total_minor: 0 }, pay: { count: 0, total_minor: 0 } } }; /* no cadv: its To collect still holds the customer paid ahead */
  const line = box.group.fig([Y], 'side', 'rcv');
  t('an older api (no cadv key): the page does not print its To collect head (2 parties 1.00), it says what its own rows say', /1 party/.test(line) && /A\$11\.00/.test(line) && !/of 2/.test(line), line);
  box.BK.duesRaw = { side_groups: { rcv: { count: 1, total_minor: 1100 }, cadv: { count: 1, total_minor: -900 }, adv: { count: 0, total_minor: 0 }, pay: { count: 0, total_minor: 0 } } };
});
safe('net line', () => {
  /* FIN-250: a supplier bill of 5,000.00 is in total_minor (both sides) and must not touch the customers' line: owed 979.00, paid ahead 9.00, net 970.00, the server's side_net */
  const customers = { owed_minor: 97900, paid_ahead_minor: 900, net_minor: 97000 };
  const line = box.netLine({ side_net: { customer: customers, supplier: null }, total_minor: -403000 }, 'AUD');
  t('the page explains the net: To collect A$979.00, paid ahead A$9.00, net A$970.00, with suppliers owed more than customers owe', /A\$979\.00/.test(line) && /A\$9\.00/.test(line) && /A\$970\.00/.test(line), line);
  t('nobody paid ahead, or an older api: no line', box.netLine({ side_net: { customer: { owed_minor: 100, paid_ahead_minor: 0, net_minor: 100 } } }, 'AUD') === '' && box.netLine({ total_minor: 97000 }, 'AUD') === '' && box.netLine({}, 'AUD') === '');
});
(async () => {
  try {
    box.proposal = [{ against_ref: 'ev:1', due_minor: 0, open_minor: 1100 }]; /* one bill of 11.00 open, a larger advance of 20.00 already against it: the api's due_minor is net of receipts on account */
    const said = []; box.toast = (words) => said.push(words);
    const none = await box.target('P3');
    t('one bill open and a larger advance (due 0): Remind offers nothing, and says why', none === null && said.join() === 'Paid ahead covers this bill.', [none, said]);
    box.proposal = [];
    let refused = null; try { await box.target('P3'); } catch (failure) { refused = failure; }
    t('no open bill at all: the press is refused as before', !!refused && /nothing open/.test(refused.message), refused && refused.message);
    box.proposal = [{ against_ref: 'ev:1', due_minor: 700, open_minor: 1100 }];
    const target = await box.target('P4');
    t('the same bill with only 4.00 advance (due 7.00): Remind is offered for 7.00', target.bill.due_minor === 700, target);
  } catch (failure) { t('remind path (crashed: ' + failure.message + ')', false); }
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
