/* tests/firm-walk-1225.test.cjs - the Sunday rehearsal and Athi's look at the firm's pages (25 Dec): a loss is called a loss; the caret sits on the name's line; a short entry's lines take their own height; a firm's Home is full width.
 * HAND: a balance sheet line of -8,101.36 reads "Loss for the year to date", the figure keeps its sign; a P&L of -8,101.36 reads "Loss".
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8').replace(/\r\n/g, '\n');
const books = read('app/cap-books.js');
const grab = (name) => books.slice(books.indexOf('function ' + name + '('), books.indexOf('\n', books.indexOf('function ' + name + '(')));
const block = (name) => books.slice(books.indexOf('function ' + name + '('), books.indexOf('\n}\n', books.indexOf('function ' + name + '(')) + 3);
const box = { tx: (s) => s, bkBsShownDay: () => '2026-12-25', bkBooksStart: () => '', bkSpan: (a, b) => a + ' to ' + b };
vm.createContext(box);
vm.runInContext(grab('bkProfitWord') + '\n' + block('bkBsLineName'), box);
const line = (amount) => box.bkBsLineName({ role: 'profit_to_date', name: 'Profit for the year to date', amount_minor: amount }, { fy_from: '2026-07-01' });
assert.strictEqual(line(-810136), 'Loss for the year to date · 2026-07-01 to 2026-12-25');
assert.strictEqual(line(810136), 'Profit for the year to date · 2026-07-01 to 2026-12-25');
assert.strictEqual(box.bkProfitWord(-810136), 'Loss');
assert.ok(!/tx\(profit >= 0 \? 'Profit' : 'Loss'\)/.test(books), 'both P&L bottom lines read the one word');
const css = read('app/list-ctl-css.js');
assert.ok(css.includes('.cbl .cbl-row[aria-expanded]>.cbl-cell:has(>.cbl-tw){display:flex;align-items:center'), 'one rule keeps the caret on the line of what it opens');
assert.ok(!books.includes('.cbl-cell:first-child .cbl-tw{flex:0 0 auto}'), 'the ledger carries no copy of that rule');
assert.ok(read('app/books-grant-drill.js').includes("(longEntry(entry) ? '' : ' bd-fit')") && read('network.html').includes('.bd-list.bd-fit{height:auto;min-height:0;flex:none}'), 'a short entry takes its lines\' height');
assert.ok(read('app/books-practice.js').includes('html.bp-firm .cbsh-main[data-tab=home] .cbsh-inner{max-width:none}'), 'a firm\'s Home uses the whole width');
const practice = read('app/books-practice.js');
assert.ok(practice.indexOf('practiceKit.bandHTML(practiceKit.practiceState.data) + (practiceKit.addClient') > 0 && read('app/books-practice-mine.js').includes('<p class="bp-addline">'), 'Add a client ends the title line');
console.log('firm-walk-1225: ok');
