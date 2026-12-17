'use strict';
// @type: unit
/**
 * home-do-first-todo-count.test.cjs - circle count 17 Dec 2026 (walk row 20): Home's "Do first" and Accounts > To do showed different counts.
 *
 * OWNS      the proof that the Accounts card carries the To do list's own count (api figures.todo_rows = the rows GET /api/books/todo lists) onto its element (data-needs-n),
 *           and that Home's Do first counts that card by it (one card = N things), never as a flat 1.
 * CALLED BY ci.yml (the unit checks): node e2e/home-do-first-todo-count.test.cjs
 * FLOW      load shell-facts.js (CBShellFacts.markNeedsCount) with a fake card -> lift needsOf from home2.js -> check doorsOf uses it
 * CARD      26-reporting-mis-and-bi (Home facts), 14-accounting (To do)
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');

const sandbox = {}; sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(app('shell-facts.js'), sandbox);
const facts = sandbox.CBShellFacts;
assert(facts && typeof facts.markNeedsCount === 'function', 'CBShellFacts.markNeedsCount exists');
const cardWith = () => { const attrs = {}; return { attrs, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; }, getAttribute: (k) => (k in attrs ? attrs[k] : null) }; };
const spotOf = (card) => ({ parentNode: card });

let card = cardWith();
facts.markNeedsCount(spotOf(card), { figures: { todo_rows: 4 } });
assert.strictEqual(card.attrs['data-needs-n'], '4', 'a To do of 4 rows (hand figure) is carried as 4');
facts.markNeedsCount(spotOf(card), { figures: { todo_rows: null } });
assert.strictEqual(card.attrs['data-needs-n'], undefined, 'a failed To do read (null) leaves no mark');
facts.markNeedsCount(spotOf(card), { figures: {} });
assert.strictEqual(card.attrs['data-needs-n'], undefined, 'a card with no todo_rows (every other card) carries no mark');

const home2 = app('home2.js');
const from = home2.indexOf('function needsOf(card)'), to = home2.indexOf('/** the doors of the Do-first row', from);
assert(from > 0 && to > from, 'needsOf is in home2.js');
const lifted = {}; vm.createContext(lifted); vm.runInContext(home2.slice(from, to) + ';this.needsOf = needsOf;', lifted);
const marked = cardWith(); marked.setAttribute('data-needs-n', '4');
assert.strictEqual(lifted.needsOf(marked), 4, 'Home counts the Accounts door as the To do count (4), not 1');
assert.strictEqual(lifted.needsOf(cardWith()), 1, 'a card with no carried count is one thing');
assert(/doors\.push\(\{ n: needsOf\(card\)/.test(home2), 'doorsOf counts each needs-you card by needsOf');
console.log('ok  Home Do first counts the Accounts card by the To do list count (walk row 20)');
