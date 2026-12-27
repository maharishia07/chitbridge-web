'use strict';
/**
 * tests/todo-list-page.test.cjs — the To do list by day (public/app/place-todolist.js html): what is painted from a todo answer. The page works nothing out: group, day and figures are the server's.
 * CARD      16-finance/books-todo
 * Run: node tests/todo-list-page.test.cjs
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = {
  tx: (words) => words,
  txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, key) => values[key]),
  esc: (text) => String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
  CBLocale: { date: (day) => 'D(' + day + ')' },
  bkMoney: (minor, currency) => 'M(' + minor + ' ' + (currency || '-') + ')',
  todoOff: (item) => item.status === 503
};
box.window = box;
const added = [];
box.CBPlaces = { add: (word, paint) => added.push([word, typeof paint]) };
vm.createContext(box);
['return-words.js', 'place-todolist.js'].forEach((file) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), box));
assert.deepStrictEqual(added, [['todolist', 'function']], 'the page hands its painter to the word todolist');

const go = (label) => ({ label, screen: 'gst' });
const rows = [
  { kind: 'customers_late', group: 'late', words: 'Two are late.', amount_minor: 251879048, currency: 'AUD', action: go('Receivables') },
  { kind: 'return_overdue', count: 5, group: 'late', by: '2026-11-21', days: -35, words: 'server sentence', action: go('Open BAS'),
    items: [21, 22, 23, 24, 25].map((day, at) => ({ form: 'BAS', label: 'P' + at, due: '2026-11-' + day, days_late: 35 - at })) },
  { kind: 'return_due', group: 'soon', by: '2027-01-21', days: 26, words: 'BAS is due.', action: go('Open BAS') },
  { kind: 'gst_due', group: 'soon', by: '2027-01-28', days: 33, words: 'Unknown.', items: [{ owed_minor: null }] },
  { kind: 'bills_waiting_to_post', group: 'tidy', words: '1 bill waits.', action: go('Open the bills') },
  { kind: 'receipts_unlinked', group: 'tidy', words: '178 entries have no receipt.', action: go('See them') }
];
const html = box.CBTodoList.html(rows);
const count = (text) => html.split(text).length - 1;

assert.ok(html.indexOf('todo-group-late') < html.indexOf('todo-group-soon') && html.indexOf('todo-group-soon') < html.indexOf('todo-group-tidy'), 'the three groups in order');
/* 27 Dec (decided on the panel): five late returns are ONE line that opens into them */
assert.strictEqual(count('data-kind="return_overdue"'), 1, 'one line for the late returns');
assert.strictEqual(count('5 BAS returns not closed, oldest 35 days late'), 1, 'the server count and its oldest');
assert.strictEqual(count('data-testid="todo-return-'), 5, 'each return inside, with its own way to it');
assert.strictEqual(count('data-testid="todo-go-return_overdue-'), 5);
assert.strictEqual(count('31 days late'), 1, 'the server count of days, per return');
const one = box.CBTodoList.html([Object.assign({}, rows[1], { count: 1, items: rows[1].items.slice(0, 1) })]);
assert.ok(one.includes('BAS P0 not closed, 35 days late') && !one.includes('<details') && one.includes('data-testid="todo-go-return_overdue"'), 'one return is one plain line with its button');
assert.strictEqual(count('class="act tl-go"'), 1, 'only the first late button is filled');
assert.ok(html.indexOf('class="act tl-go"') < html.indexOf('data-kind="return_overdue"'), 'and it is the first late line');
assert.ok(html.includes('M(251879048 AUD)'), 'the late total as the row carries it');
assert.strictEqual(count('M('), 1, 'no figure where the read gives none, never 0 for unknown');
assert.ok(html.includes('in 26 days') && html.includes('D(2027-01-21)'));
assert.ok(html.includes('class="tl-foot"') && html.indexOf('tl-foot') > html.indexOf('todo-group-tidy'), 'the receipts line is the quiet foot');
assert.strictEqual(count('data-testid="todo-row-receipts_unlinked"'), 1);
console.log('14 checks; 0 failed');
