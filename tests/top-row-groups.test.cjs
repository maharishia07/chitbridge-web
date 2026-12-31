'use strict';
/* The one dropdown (public/app/top-row.js): group headings among the options. A heading is words, never a button, so it is not pressed and the arrows pass it; a search that leaves
   nothing under a heading hides it; a list with no heading is drawn flat. Run: node tests/top-row-groups.test.cjs */
const assert = require('node:assert');
global.esc = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const listeners = {};
global.document = { getElementById: () => ({}) };
const row = require('../public/app/top-row.js');
const count = (text, part) => text.split(part).length - 1;

const grouped = row.dropHtml({ key: 'led', label: 'Ledger', value: '6010', testid: 'led',
  options: [{ group: 'Expenses' }, ['6010', 'Rent'], ['6040', 'Telephone'], { group: 'Income' }, ['4200', 'Interest received']] });
assert.strictEqual(count(grouped, '<button'), 4, 'the opener and three choices: a heading is not a button');
assert.strictEqual(count(grouped, 'class="cbtr-grp" role="group"'), 2, 'each heading holds its own options, so the stripes start again under it');
assert.ok(grouped.indexOf('aria-label="Expenses"') < grouped.indexOf('Rent<') && grouped.indexOf('Telephone<') < grouped.indexOf('aria-label="Income"'), 'the order is the one given');
assert.ok(grouped.includes('Ledger: Rent ▾'), 'the button says the chosen option, never a heading');
assert.ok(!grouped.includes('data-cbtr-q'), 'three choices and two headings: no search');
assert.ok(row.dropHtml({ key: 'k', label: 'L', value: '', testid: 't', options: [{ group: 'A' }, ['1', 'one']] }).includes('L: one ▾'), 'with no value the first real choice is said');

const flat = row.dropHtml({ key: 'on', label: 'On', value: 'a', testid: 'on', options: [['a', 'today'], ['b', 'last month']] });
assert.ok(!flat.includes('cbtr-grp') && !flat.includes('cbtr-g"'), 'a flat list stays flat');

/* a search: the words or the number; the heading with nothing left under it is hidden */
const button = (words, value) => ({ hidden: false, textContent: words, getAttribute: () => value });
const group = (buttons) => ({ hidden: false, querySelectorAll: () => buttons });
const rent = button('Rent', '6010'), interest = button('Interest received', '4200');
const expenses = group([rent]), income = group([interest]);
const popup = { querySelectorAll: (selector) => (selector === '.cbtr-grp' ? [expenses, income] : [rent, interest]) };
row.bind({ addEventListener: (kind, run) => { listeners[kind] = run; } }, {});
const type = (value) => listeners.input({ target: { value, parentNode: popup, getAttribute: () => '' } });
type('601');
assert.deepStrictEqual([rent.hidden, interest.hidden, expenses.hidden, income.hidden], [false, true, false, true], 'found by number: the other heading goes');
type('inter');
assert.deepStrictEqual([rent.hidden, interest.hidden, expenses.hidden, income.hidden], [true, false, true, false], 'found by name');
type('');
assert.deepStrictEqual([rent.hidden, interest.hidden, expenses.hidden, income.hidden], [false, false, false, false], 'all back');
console.log('  ok  the one dropdown: group headings between the options');
