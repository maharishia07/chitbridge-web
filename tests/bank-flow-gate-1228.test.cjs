/* The Bank flow asks the statement's open question once under the steps, and greys the buttons it holds (28 Dec: "Answer the questions about this statement first." with no question anywhere).
 * OWNS the offline guard of bflGateHtml (bank-flow-pick.js) and of the two sentences shown without "Say why before going on". CARD 16-finance/bank-reconciliation */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const cut = (text, name) => { const at = text.indexOf('function ' + name + '('); assert.ok(at >= 0, name); return text.slice(at, text.indexOf('\n}\n', at) + 2); };

const box = {
  BFL_SIGHT: { blind: false }, bkbReadOnly: () => false, bkbMayAct: () => true, bghPrimed: () => true, bflPageHolds: () => true,
  bankOpeningHtml: () => '', bankAddBlockerButton: () => ''
};
vm.createContext(box);
vm.runInContext(cut(source('bank-flow-pick.js'), 'bflGateHtml') + ';this.gate=bflGateHtml;', box);
assert.strictEqual(box.gate({}, '2026-11', 'needs'), '', 'nothing pending, nothing drawn');
box.bankOpeningHtml = () => '<b>opening</b>';
for (const tab of ['needs', 'guessed', 'all']) assert.ok(/bank-flow-gate/.test(box.gate({}, '2026-11', tab)) && /opening/.test(box.gate({}, '2026-11', tab)), tab);
for (const tab of ['statements', 'months']) assert.strictEqual(box.gate({}, '2026-11', tab), '', tab);
box.bkbReadOnly = () => true;
assert.strictEqual(box.gate({}, '2026-11', 'needs'), '', 'a reader is given no button');
box.bkbReadOnly = () => false; box.BFL_SIGHT.blind = true;
assert.strictEqual(box.gate({}, '2026-11', 'needs'), '', 'a login without sight of costs is given no button');
box.BFL_SIGHT.blind = false; box.bankOpeningHtml = () => ''; box.bankAddBlockerButton = () => '<i>confirm</i>';
assert.ok(/confirm/.test(box.gate({}, '2026-11', 'needs')), 'another open question gets its Confirm');

/* at Keep and on the page the sentence asks for nothing that cannot be given */
const rows = { tx: (s) => s };
vm.createContext(rows);
vm.runInContext(cut(source('bank-add-page.js'), 'bkaItemRows') + ';this.rows=bkaItemRows;', rows);
assert.strictEqual(rows.rows([{ code: 'opening_not_books', level: 'confirm', why: 'It opens elsewhere. Say why before going on.' }], true)[0].words, 'It opens elsewhere.');

/* a firm acting for the shop is never offered Record: the api refuses it */
const firm = { bankOpeningSaved: () => null, bkbActing: () => true };
vm.createContext(firm);
vm.runInContext(cut(source('cap-bank-opening.js'), 'bankOpeningOffer') + ';this.offer=bankOpeningOffer;', firm);
assert.strictEqual(firm.offer(100, 0).offer, null);
/* what is left is exactly the opening's own difference and no line is open: one sentence for every seat says the opening is missing; else nothing, and the usual sentence stands */
const missing = {
  bankStatedOpening: () => ({ minor: 1000000 }), bankBooksOpening: () => 0, bankLineCounts: () => ({ toAdd: 0, waiting: 0 }), brApart: (a, b) => Math.abs(a - b),
  bankStoreOpenLines: () => 0, bankStoreLinesUnread: () => false, bankOpeningSaved: () => null, booksStartOf: () => '2026-11-01',
  BANK_PAGE: { parsed: { from: '2026-11-01' } }, bkbFig: (minor) => 'A$' + (minor / 100).toFixed(2), txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k])
};
Object.assign(missing, { bankEarlierWords: () => '' });
vm.createContext(missing);
vm.runInContext(['bankOpeningOnlyOpen', 'bankOpeningSetWords', 'bankOpeningNoneWords', 'bankOpeningOthersSettled', 'bankOpeningMissingWords'].map((name) => cut(source('cap-bank-opening-missing.js'), name)).join('') + ';this.said=bankOpeningMissingWords;', missing); /* it asks no seat: nothing of one is given */
assert.strictEqual(missing.said(1000000), 'The books have no opening balance for this account. The owner records A$10000.00 under Opening balances; then this month can be signed off.');

/* HAND-COMPUTED: October opens 10,000.00 and closes 9,549.00, kept, one line to answer; November opens 9,549.00 and the books hold nothing: no Record offer, October is named */
const october = { account_id: 'a1', period_from: '2026-10-01', period_to: '2026-10-31', open_lines: 1 };
let kept = { files: [october] };
const earlier = { bhtBankState: () => ({ data: kept }) };
vm.createContext(earlier);
const views = source('bank-flow-views.js');
vm.runInContext(views.split('\n').filter((one) => one.startsWith('const bflFileWaits'))[0] + '\n' + cut(views, 'bflEarlierWaiting') + ';this.waiting=bflEarlierWaiting;', earlier);
const account = { account_id: 'a1' };
assert.strictEqual(earlier.waiting(account, '2026-11-01', '2026-07-01'), october);
assert.strictEqual(earlier.waiting(account, '2026-11-01', '2026-11-01'), null, 'before the books start: in the opening already');
assert.strictEqual(earlier.waiting({ account_id: 'b2' }, '2026-11-01', ''), null, 'another account');
october.open_lines = 0;
assert.strictEqual(earlier.waiting(account, '2026-11-01', ''), null, 'all in the books');
october.open_lines = null;
assert.strictEqual(earlier.waiting(account, '2026-11-01', ''), october, 'never counted');
kept = null;
assert.strictEqual(earlier.waiting(account, '2026-11-01', ''), null, 'the list is not read: nothing said');
const sentence = 'October 2026 is not in your books yet. Add its lines first; then this statement opens where your books stand.';
const said = { bflEarlierWaiting: () => october, bkhAccountByCode: () => account, BANK_PAGE: { acct: '1500', parsed: { from: '2026-11-01' } }, booksStartOf: () => '2026-07-01', bkhMonthLong: (month) => (month === '2026-10' ? 'October 2026' : month), txf: missing.txf };
vm.createContext(said);
vm.runInContext(cut(source('cap-bank-opening-missing.js'), 'bankEarlierWords') + ';this.words=bankEarlierWords;', said);
assert.strictEqual(said.words(), sentence);
const held = { bankOpeningSaved: () => null, bankEarlierWords: () => sentence };
vm.createContext(held);
vm.runInContext(cut(source('cap-bank-opening.js'), 'bankOpeningOffer') + ';this.offer=bankOpeningOffer;', held);
assert.strictEqual(held.offer(954900, 0).offer, null);
missing.bankEarlierWords = () => sentence; missing.bankStoreOpenLines = () => 0; missing.bankOpeningSaved = () => null; missing.bankBooksOpening = () => 0; missing.bankStatedOpening = () => ({ minor: 954900 });
assert.strictEqual(missing.said(954900), sentence);
missing.bankEarlierWords = () => ''; missing.bankStatedOpening = () => ({ minor: 1000000 });
assert.strictEqual(missing.said(1000000), 'The books have no opening balance for this account. The owner records A$10000.00 under Opening balances; then this month can be signed off.');
assert.strictEqual(missing.said(999999), '', 'not exactly the opening: not guessed');
/* another statement is not read yet, or still holds an open line: the opening is not blamed */
missing.bankOthers = () => ({ complete: false }); missing.bankOthersSides = () => ({ unmatched_stmt: [] });
assert.strictEqual(missing.said(1000000), '', 'another statement is not read: nothing is blamed');
missing.bankOthers = () => ({ complete: true }); missing.bankOthersSides = () => ({ unmatched_stmt: [{}] });
assert.strictEqual(missing.said(1000000), '', 'another statement holds an open line: nothing is blamed');
missing.bankOthers = undefined;
missing.bankOpeningSaved = () => ({ figure: 'A$1.00' }); missing.bankBooksOpening = () => 100;
assert.ok(/opens at A\$10000\.00; the books show A\$1\.00/.test(missing.said(999900)));
missing.bankStoreOpenLines = () => 1;
assert.strictEqual(missing.said(999900), '', 'a line is open: the usual sentence');
/* step 4: "Bank and books agree." stands only above a button that can be pressed, with the balance only when both have the same one */
const sign = { bankStoreState: { view: { brs: { ok: true, difference_minor: 0, gap_minor: 0, bank_balance_minor: 954900 } } }, bkbFig: missing.bkbFig, tx: (s) => s, bkstE: (s) => s };
vm.createContext(sign);
vm.runInContext(cut(source('bank-flow.js'), 'bflAgreeHtml') + ';this.agree=bflAgreeHtml;', sign);
const live = '<button data-testid="bank-signoff" onclick="x()">', greyed = '<button data-testid="bank-signoff" disabled title="why">';
assert.ok(/>Bank and books agree\. A\$9549\.00</.test(sign.agree(live)));
assert.strictEqual(sign.agree(greyed), '', 'greyed');
assert.strictEqual(sign.agree('<span data-testid="bank-signed-line">'), '', 'signed already');
sign.bankStoreState.view.brs.gap_minor = 4000;
assert.ok(/>Bank and books agree\.</.test(sign.agree(live)), 'items on the way: two balances, none named');
sign.bankStoreState.view.brs.difference_minor = 1;
assert.strictEqual(sign.agree(live), '', 'a difference');
/* after Sign off: the server's row names the account by id only, so the code goes with it and the step is drawn again; step 4 says the month is signed off and offers no button, also after a reload */
assert.ok(source('cap-bank-store.js').includes('[Object.assign({ account: body.account }, (reply && reply.statement) || body)]'), 'the signed row carries the code the hub looks up');
const step = {
  bankStoreSignButton: () => '<span class="bk-signed" data-testid="bank-signed-line">Signed off by A on 28 Dec 2026</span>', bankHubNow: () => ({ month: '2026-11' }),
  bkhMonthLong: () => 'November 2026', txf: missing.txf, tx: (s) => s, bkstE: (s) => s, bkbFig: missing.bkbFig
};
vm.createContext(step);
const flow = source('bank-flow.js');
const signedSaid = flow.split('\n').filter((one) => one.startsWith('const bflSignedSaid'))[0];
vm.runInContext(signedSaid + '\n' + cut(flow, 'bflAgreeHtml') + cut(flow, 'bflSignHtml') + ';this.sign4=bflSignHtml;', step);
const done = step.sign4();
assert.ok(/November 2026 is signed off\.<\/p><span class="bk-signed"/.test(done) && !/data-testid="bank-signoff"|bank-flow-agree/.test(done), done);
step.bankStoreSignButton = () => '<span data-testid="bank-signed-line">old</span><button data-testid="bank-signoff">';
assert.ok(!/is signed off/.test(step.sign4()), 'the books moved: offered again, not called signed');
const row = { bhcRows: () => [{ month: '2026-11' }], bflReadHtml: () => '', bkcSigned: () => true, bhtMonthRow: () => '<row>', bankHubNow: step.bankHubNow, bkhMonthLong: step.bkhMonthLong, txf: missing.txf, tx: step.tx, bkstE: step.bkstE };
vm.createContext(row);
vm.runInContext(signedSaid + '\n' + cut(flow, 'bflCheckBody') + ';this.body=bflCheckBody;', row);
assert.ok(/November 2026 is signed off\.<\/p><row>/.test(row.body({}, {}, '2026-11', 'months')), 'after a reload, before the statement is read');
assert.ok(!/signed off/.test(row.body({}, {}, '2026-11', 'all')));
console.log('ok bank-flow-gate-1228');
