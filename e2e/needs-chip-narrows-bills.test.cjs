'use strict';
// @type: unit
/**
 * needs-chip-narrows-bills.test.cjs - DISPUTED CLICK (walk 24 Dec 2026, FW24-06: "if you click the disputed, will it bring the transaction"), lane bankfix2-1224.
 *
 * OWNS      the proof that a press on a reason chip of the Receivables / Payables header line (public/app/cap-books-needs.js bkNeedsHeadPress) shows exactly the matching bills: (1) the party list narrows to that
 *           reason AND every party's bills go to the Needs you tab narrowed to the same reason, the answer held dropped so an open row asks the server again (GET /party/:id/bills?tab=needs&why=<reason>),
 *           (2) the same press again takes the reason off both, (3) "N suppliers need you" narrows the parties and leaves each party on its whole Needs you tab, (4) a party opened while a chip is pressed
 *           starts on that reason (cap-books.js bkPbOf asks bkNeedPressed), (5) the CRM's own party panes (another list) are never touched. Nothing is filtered or counted on the page: the server answers.
 * HAND CASE the walk's screen (Payables, seat d5r4-cafe): Tallowood has 2 bills that need you, W-C11 overdue and W-C12 disputed. Its row was open on Needs you showing W-C11 when "1 disputed" was pressed:
 *           before this lane the row kept asking tab=needs with no reason (it went on showing the overdue bill); now it asks tab=needs&why=disputed.
 * CALLED BY ci.yml (the unit checks): node e2e/needs-chip-narrows-bills.test.cjs
 * CARD      16-finance/collections-and-dues
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let ran = 0;
const same = (actual, expected, why) => assert.strictEqual(JSON.stringify(actual), JSON.stringify(expected), why);
const ok = (name) => console.log('ok  ' + name) || ran++;
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const filt = {}, painted = [];
const duesList = { state: () => ({ filt }), filter: (key, value) => { filt[key] = value; painted.push(value); } };
const question = (over) => Object.assign({ tab: 'needs', paid: false, why: '', band: '', sort: 'date', dir: 'desc', page: 1 }, over);
const BK = { duesSide: 'pay', pb: {
  tallowood: { q: question({ page: 2 }), ans: { bills: [{ ref: 'W-C11' }] }, busy: false, list: 'dues' }, /* open on Needs you, showing the overdue bill */
  quillfield: { q: question({ tab: 'all', paid: true, band: 'd30' }), ans: { bills: [] }, busy: false, list: 'dues' },
  crmParty: { q: question({ tab: 'open' }), ans: { bills: [{ ref: 'X' }] }, busy: false, list: 'crm' }
} };
const reads = [];
const sandbox = { BK, console, window: {}, document: { getElementById: () => null }, CBList: { get: (key) => (key === 'dues' ? duesList : null) }, tx: (text) => text, esc: String, bkPbOf: (pid) => BK.pb[pid], bkPbRead: (pid) => reads.push(pid) };
const booksSource = app('cap-books.js'), setter = booksSource.slice(booksSource.indexOf('function bkPbSet('), booksSource.indexOf('function bkPbHost(')); /* the party pane's ONE setter, the real one */
vm.runInNewContext(require('../tests/said-kit.cjs').SAID + setter + '\n' + app('cap-books-needs.js') + '\n;this.out = { press: bkNeedsHeadPress, pressed: bkNeedPressed };', sandbox);
const out = sandbox.out;

/* 1 "1 disputed" pressed */
out.press('disputed');
same(painted, ['disputed'], 'the party list narrows to the parties with a disputed bill');
same(BK.pb.tallowood.q, question({ why: 'disputed' }), 'the open party asks for its Needs you bills narrowed to disputed, from page 1');
assert.strictEqual(BK.pb.tallowood.ans, null, 'the overdue bill it was showing is dropped: the row reads again');
same(BK.pb.quillfield.q, question({ why: 'disputed' }), 'a party left on All · Paid · a band goes to Needs you · disputed too');
assert.strictEqual(out.pressed(), 'disputed');
assert.strictEqual(reads.length, 0, 'no party is read by the press itself: an open one reads when the list draws it again (bkPartyBillsHTML reads a pane with no answer), a closed one not at all');
ok('a pressed reason chip narrows the parties AND each party\'s bills to that reason');

/* 5 another list's party panes are not this page's */
same(BK.pb.crmParty.q, question({ tab: 'open' }), 'the CRM pane keeps its own tab');
assert.ok(BK.pb.crmParty.ans, 'and its answer');
ok('a party pane of another list is never touched');

/* an answer that already is the pressed reason is not read twice */
BK.pb.tallowood.ans = { bills: [{ ref: 'W-C12' }] };
out.press('overdue');
same(BK.pb.tallowood.q.why, 'overdue', 'another chip: the bills follow it');
assert.strictEqual(BK.pb.tallowood.ans, null);
ok('another reason chip moves the bills to that reason');

/* 2 the same press again clears both */
BK.pb.tallowood.ans = { bills: [{ ref: 'W-C11' }] };
out.press('overdue');
same(painted.slice(-1), [''], 'the party list is whole again');
same(BK.pb.tallowood.q, question(), 'the party is back on its whole Needs you tab');
assert.strictEqual(BK.pb.tallowood.ans, null, 'and reads again');
assert.strictEqual(out.pressed(), '');
ok('the same press again takes the reason off the list and off the bills');

/* a party the person moved off the chip's reason stays where they put it when the chip is let go */
out.press('disputed');
Object.assign(BK.pb.quillfield.q, { tab: 'open', why: '' });
BK.pb.quillfield.ans = { bills: [{ ref: 'Q-1' }] };
out.press('disputed');
same(BK.pb.quillfield.q.tab, 'open', 'the party put on Open stays on Open');
assert.ok(BK.pb.quillfield.ans, 'and is not read again');
same(BK.pb.tallowood.q.why, '', 'the party still on the chip goes back to its whole Needs you tab');
ok('letting a chip go leaves a party the person moved where they put it');

/* 3 "N suppliers need you": the parties narrow, each party keeps its whole Needs you tab */
BK.pb.tallowood.ans = { bills: [{ ref: 'W-C11' }, { ref: 'W-C12' }] };
out.press('any');
same(painted.slice(-1), ['any']);
same(BK.pb.tallowood.q.why, '', '"needs you" as a whole is no single reason');
assert.ok(BK.pb.tallowood.ans, 'a party already on its whole Needs you tab is not read again');
assert.strictEqual(out.pressed(), '', 'and a party opened now starts with no reason');
ok('"N need you" narrows the parties only');

/* 4 a party opened while a chip is pressed starts on that reason: cap-books.js asks the one reader */
out.press('disputed');
assert.strictEqual(out.pressed(), 'disputed');
const books = app('cap-books.js'), made = books.slice(books.indexOf('function bkPbOf('), books.indexOf('function bkPbRequest('));
assert.ok(/why: \(list \|\| 'dues'\) === 'dues' && typeof bkNeedPressed === 'function' \? bkNeedPressed\(\) : ''/.test(made), 'bkPbOf starts a Dues party on the pressed reason');
assert.ok(/why: question\.why \|\| undefined/.test(books.slice(books.indexOf('function bkPbRequest('), books.indexOf('function bkPbIngestMarks('))), 'and the reason goes to the server as ?why= (the server filters, nothing is filtered here)');
ok('a party opened while a reason chip is pressed starts on that reason; the server does the filtering');
console.log(ran + ' checks passed');
