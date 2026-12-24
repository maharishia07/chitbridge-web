/* tests/r6-quarter-signoff.test.cjs — Fable walk AU R6 (quarter sign-off, 28 Nov 2026) P2-7 and P2-13, the web half.
 * P2-7 (folded: one path = the server's default, api #1468 / web #844; #852's client-side peOverdueFirst dropped) HAND: Home says "overdue: FY27 Q1"; the BAS page must open on that quarter, not on the quarter that holds the latest entries (Q2). The oldest period the server marks `overdue` is asked for when no period is picked; a pick stands.
 * P2-13 HAND: one entry, one reading: the auditor's entry popup (books-grant-drill) and the owner's Day book (cap-books bkDvNext) both draw each line through CBLineWords.lineWords: "4000 Sales @10%", "1300 Customers · P-00001 · Harbour Cafe Pty Ltd".
 * GUARD: R6_MUTATE=drill (the drill spells its own line) each go red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
const MUTATE = process.env.R6_MUTATE || '';
let count = 0;
const ok = (name, fn) => { fn(); count++; console.log('  ok   ' + name); };

const period = read('public/app/cap-period.js');
(async () => {
  ok('P2-7 (ONE path, server default): the page names no day and no period of its own, and keeps no client overdue pick: GET /returns picks the period needing action (api #1468)', () => {
    assert.ok(!/peOverdueFirst|peBusyDay/.test(period));
  });
  const lw = read('public/app/cap-line-words.js');
  const drill = read('public/app/books-grant-drill.js');
  const books = read('public/app/cap-books.js');
  const sandbox = {};
  sandbox.window = sandbox; vm.createContext(sandbox); vm.runInContext(lw, sandbox);
  const lineWords = sandbox.CBLineWords && sandbox.CBLineWords.lineWords;
  ok('P2-13: lineWords says the rate on an income line and the party code with the name', () => {
    assert.strictEqual(typeof lineWords, 'function');
    const sales = lineWords({ code: '4000', name: 'Sales', rate: 10 });
    assert.strictEqual(sales.rate, ' @10%');
    const debtor = lineWords({ code: '1300', name: 'Customers (Trade debtors)', party_no: 'P-00001', party_name: 'Harbour Cafe Pty Ltd' });
    assert.strictEqual(debtor.party, 'P-00001 · Harbour Cafe Pty Ltd');
    assert.strictEqual(lineWords({ code: '2200', name: 'GST collected', rate: 10 }).rate, ' 10%');
    assert.strictEqual(lineWords({ code: '4000', name: 'Sales @12%', rate: 12 }).rate, '');
    assert.strictEqual(lineWords({ code: '1300', name: 'x', party_name: 'Name only' }).party, 'Name only');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(lineWords({ code: '5000', name: 'Rent' }))), { rate: '', party: '' });
    assert.strictEqual(lineWords({ code: '4020', name: 'GST-free sales', rate: 0 }).rate, ' @0%');
    assert.strictEqual(lineWords({ code: '1300', name: 'x' }, { no: 'P-2', name: 'Dues Name' }).party, 'P-2 · Dues Name');
  });
  ok('P2-13: both renderers call the one function (neither spells the rate or the party code)', () => {
    const drillSrc = MUTATE === 'drill' ? drill.replace(/CBLineWords.lineWords/g, 'noLineWords') : drill;
    assert.ok(/CBLineWords.lineWords\(/.test(drillSrc), 'the auditor drill draws its lines through lineWords');
    assert.ok(/CBLineWords.lineWords\(/.test(books), 'the owner Day book draws its lines through lineWords');
    assert.ok(!/' @' : ' '/.test(books), 'cap-books keeps no second copy of the rate rule');
    assert.ok(/CBLineWords\.partyWords\(/.test(books), 'bkPartyLabel is the same one label');
    ['accounts', 'app', 'crm', 'finance', 'tasks'].forEach((page) => assert.ok(/cap-line-words|'line-words'/.test(read('public/' + page + '.html')), page + ' loads it'));
    assert.ok(/cap-line-words/.test(pageText('network.html')), 'network loads it');
  });
  ok('P2-8 / FW24-R09: the Checked header names the period every row counts (the server label), else "this quarter"; rows that differ are not put under one', () => {
    const cells = read('public/app/books-practice-cells.js');
    const row = (label) => ({ checked: { n: 0, of: 7, period: label ? { label } : null } });
    const kit = { translate: (word) => word, practiceState: { data: { clients: [row('FY27 Q2 (Oct–Dec 2026)')] } } };
    const ctx = { practiceKit: kit };
    vm.createContext(ctx);
    const from = cells.indexOf('  /** the period one row');
    const head = cells.indexOf('  function checkedHeader');
    assert.ok(from > 0 && head > from, 'periodOf sits before checkedHeader');
    let body = cells.slice(from, cells.indexOf('\n  }', head) + 5);
    if (MUTATE === 'header') body = body.replace('periods[0] ||', '');
    vm.runInContext(body + '\nthis.h = checkedHeader;', ctx);
    assert.strictEqual(ctx.h(), 'Checked FY27 Q2 (Oct–Dec 2026)');
    kit.practiceState.data.clients = [row('FY27 Q1 (Jul–Sept 2026)'), row('FY27 Q2 (Oct–Dec 2026)')];
    assert.strictEqual(ctx.h(), 'Checked');
    kit.practiceState.data.clients = [row(null)];
    assert.strictEqual(ctx.h(), 'Checked this quarter');
  });
  console.log('\n' + count + ' passed');
})().catch((failure) => { console.error('FAIL', failure.message); process.exit(1); });
