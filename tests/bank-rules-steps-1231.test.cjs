// a rule's amounts as steps (app/cap-bank-rules-steps.js), and the engine's own answer at, one cent above and one cent below each step: what the list says is what happens
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const PUB = path.join(__dirname, '..', 'public');
const Match = require(path.join(PUB, 'engine', 'bank-recon-match.js'));
const Posting = require(path.join(PUB, 'engine', 'bank-rule-posting.js'));

const page = vm.createContext({});
vm.runInContext('var bkrlMost = (row) => row.most; var bkCur = () => "AUD"; var bkMoney = (m) => (m / 100).toFixed(2); var tx = (s) => s;' +
  ' var txf = (s, v) => s.replace(/\\{(\\w+)\\}/g, (a, k) => v[k]); var esc = (s) => s; var bkrlAmount = () => "far";', page);
vm.runInContext(fs.readFileSync(path.join(PUB, 'app', 'cap-bank-rules-steps.js'), 'utf8') + '\nthis.KIT = { bkrsgSteps, bkrsgSaid };', page);
const said = (row) => page.KIT.bkrsgSteps(row).map((step) => step.kind + ': ' + page.KIT.bkrsgSaid(step)).join(' | ');

/* hand-worked: most = the most it posts by itself (null = it does not post), up_to = the upper amount the rule holds (null = none) */
[
  [{ most: 20000, up_to: null }, 'post: up to 200.00 | sug: above 200.00'],
  [{ most: 20000, up_to: 100000 }, 'post: up to 200.00 | sug: above 200.00, up to 1000.00 | non: above 1000.00'],
  [{ most: 15000, up_to: 15000 }, 'post: up to 150.00 | non: above 150.00'],
  [{ most: null, up_to: 5000 }, 'sug: up to 50.00 | non: above 50.00'],
  [{ most: null, up_to: null }, 'sug: any amount']
].forEach(([row, want]) => assert.strictEqual(said(row), want));
console.log('ok the steps of five rules, as worked by hand');

/* the rule of the second row: posts up to 200.00, takes nothing above 1,000.00; and a wider rule of the same words with no upper amount */
const words = [{ field: 'description', op: 'has', value: 'westgate' }];
const narrow = { id: 'narrow', side: 'out', has: '', when: { match: 'all', text: words, amount_to: 100000 } };
const wide = { id: 'wide', side: 'out', has: '', when: { match: 'all', text: words } };
const line = (minor) => ({ narration: 'WESTGATE FUEL 0417', ref: '', date: '2026-12-31', debit_minor: minor, credit_minor: 0 });
const posts = (rule, minor) => !Match.overPostLimit(line(minor), Posting.postLimit(rule, line(minor), '1500', 20000));
const takes = (rules, minor) => Match.ruled(line(minor), rules, 'out', '1500');
[[19999, true], [20000, true], [20001, false]].forEach(([minor, posted]) => {
  assert.strictEqual(takes([narrow], minor).id, 'narrow', 'taken at ' + minor);
  assert.strictEqual(posts(narrow, minor), posted, 'posts at ' + minor);
});
assert.strictEqual(takes([narrow], 100000).id, 'narrow', 'at the upper amount it is still this rule\'s: it suggests');
assert.strictEqual(posts(narrow, 100000), false);
assert.strictEqual(takes([narrow], 100001), null, 'one cent above: left to the person');
console.log('ok 199.99 and 200.00 post, 200.01 and 1,000.00 are suggested, 1,000.01 is left');
const above = takes([narrow, wide], 100001);
assert.strictEqual(above && above.id, 'wide', 'above the upper amount a wider rule that fits takes the line');
assert.strictEqual(takes([wide], 100001).id, 'wide');
console.log('ok above 1,000.00 the wider rule takes the line; it posts only if that rule is switched on and the line is within its own limit (' + (posts(wide, 100001) ? 'yes' : 'no, over 200.00: suggested') + ')');
