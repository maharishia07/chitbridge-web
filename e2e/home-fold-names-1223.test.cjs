'use strict';
// @type: unit
/**
 * home-fold-names-1223.test.cjs - HOME-MONEY-NOT-SET-1 (Fable walk 4, FW3-02 f): Home > Money read "1 not set up yet" on a shop whose bank is set up and signed off. The one folded card was
 * Compare with your old books (Parallel run: none of their figures loaded), not the bank. The fold line now NAMES a single folded card; two or more are counted.
 * OWNS      hideOverflow (collects the folded names) and foldWords (the line's words), run over stand-in cards.
 * CALLED BY ci.yml (the unit checks)
 * FLOW      public/app/home2.js (nameOf, rank, hideOverflow, foldWords) -> stand-in cards with a state and a heading
 * CARD      01-home-and-shell/home
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const text = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'home2.js'), 'utf8').split('\r\n').join('\n');
const cut = (from, to) => { const a = text.indexOf(from), b = text.indexOf(to, a + from.length); assert.ok(a > 0 && b > a, from + ' is in home2.js'); return text.slice(a, b); };
const src = [cut('  function nameOf(card)', '  /** '), cut('  function rank(card)', '  /** a card\'s first fact'), cut('  function hideOverflow(', '  /** the fold line'), ''].join('\n').replace(/\n\s*\/\*\*[^\n]*$/, '');
const sandbox = { root: {}, sayText: (label) => label, lead: () => 0 };
vm.createContext(sandbox);
vm.runInContext(src + '\n;this.api = { hideOverflow: hideOverflow, foldWords: foldWords };', sandbox);
const { hideOverflow, foldWords } = sandbox.api;
const card = (state, name) => ({ hidden: false, querySelector: (sel) => (sel === 'h4' ? { textContent: name } : sel === '[data-state]' ? { getAttribute: () => state } : null) });
const home = { phone: { matches: false } };

const money = [card('in_use', 'Finance'), card('needs_you', 'Accounts'), card('not_started', 'Compare with your old books'), card('in_use', 'Bank')];
const one = hideOverflow(home, money, false);
assert.strictEqual(one.fold, 1, 'one card folds');
assert.strictEqual(foldWords(one), 'Compare with your old books not set up yet ›', 'a single folded card is named, never "1 not set up yet" beside a bank that is set up');

const two = hideOverflow(home, money.concat([card('not_started', 'Trend')]), false);
assert.strictEqual(foldWords(two), '2 not set up yet ›', 'two or more are counted');
assert.strictEqual(foldWords({ fold: 1, names: [''] }), '1 not set up yet ›', 'a card with no name is still counted');
console.log('home-fold-names-1223: ok');
