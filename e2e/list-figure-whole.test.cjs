'use strict';
// @type: unit
/**
 * list-figure-whole.test.cjs — a money figure is never broken or cut, and its column never shrinks below the widest figure (W-70 / W-71, laneFullData max-data walk, 5 Dec 2026).
 * WHY       wrapCut gave every cut cell cbl-wrap (overflow-wrap:anywhere), so A$9,999,999,999.99 or ₹9,99,99,99,999.99 in a squeezed column split mid-digit onto a second line; the
 *           column width also came from the first 200 rows only, so a bigger figure on a later page made the layout jump.
 * HAND CASES figCol: money / num / pinned-end columns are figure columns, a name is not; cellClasses puts "fig" on them; wrapCut wraps a cut 120-char name and never a cut figure
 *           (A$9,999,999,999.99, ₹9,99,99,99,999.99); minW of a money column = the ink of its widest figure (here 190 px, from rows past the 200-row sample), a text column keeps its label floor;
 *           the stylesheet carries the fig rule (nowrap, overflow-wrap:normal, tabular digits) after the cbl-wrap rule.
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-unit
 * Run: node e2e/list-figure-whole.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..', 'public', 'app');
const src = fs.readFileSync(path.join(dir, 'list-ctl.js'), 'utf8'), css = fs.readFileSync(path.join(dir, 'list-ctl-css.js'), 'utf8');
function fn(name) {
  const start = src.indexOf('\n  function ' + name + '(') + 1;
  if (start < 1) throw new Error('list-ctl.js has no function ' + name);
  const lineEnd = src.indexOf('\n', start), oneLine = /\}\s*$/.test(src.slice(start, lineEnd)) && src.slice(start, lineEnd).split('{').length === src.slice(start, lineEnd).split('}').length;   // a one-line function ends on its own line
  return oneLine ? src.slice(start, lineEnd + 1) : src.slice(start, src.indexOf('\n  }\n', start) + 5);
}
let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('FAIL', what); } };
const sandbox = { AUTO_MAX: 260 };
vm.createContext(sandbox);
vm.runInContext(fn('nextRow') + fn('figCol') + fn('minW') + fn('figureClasses') + fn('cellClasses') + fn('isFigureCell') + fn('wrapCut'), sandbox);
const run = (code) => vm.runInContext(code, sandbox);
const money = { key: 'amount', label: 'Amount', money: true }, name = { key: 'name', label: 'Name' }, end = { key: 'bal', label: 'Balance', pin: 'end' }, num = { key: 'qty', label: 'Qty', num: true };
ok(run('figCol')(money) && run('figCol')(num) && run('figCol')(end), 'money, num and pinned-end columns are figure columns');
ok(!run('figCol')(name), 'a name column is not a figure column');
ok(/\bfig\b/.test(run('cellClasses')(money, 1)) && /\bfig\b/.test(run('cellClasses')(end, 1)) && !/\bfig\b/.test(run('cellClasses')(name, 1)), 'cellClasses marks figure cells fig, not names');
// minW: the floor of a figure column is the ink of its widest figure over the whole set; a name keeps its label floor
const FIG = ['A$9,999,999,999.99', '₹9,99,99,99,999.99'], inkOf = (s) => s.length * 10 + 10;   // 18 chars -> 190 px
const I = { figInk: { amount: Math.max.apply(null, FIG.map(inkOf)) } };
ok(run('minW')(I, money) === 190, 'a money column never shrinks below its widest figure (190 px), got ' + run('minW')(I, money));
ok(run('minW')(I, name) < 190, 'a text column keeps its own floor');
ok(run('minW')({}, money) >= 64, 'no ink yet: the declared floor still holds');
// wrapCut: a cut name wraps, a cut figure is left whole
const cell = (cls, cut, text) => { const c = { textContent: text || '', scrollWidth: cut ? 300 : 50, clientWidth: 100, set: new Set(cls), classList: { add(x) { c.set.add(x); }, contains: (x) => c.set.has(x) } }; return c; };
const longName = 'Whakaaro Tūhono Pāmu Āwhina Kaitiaki Hapori व्यापार सेवा केंद्र आपूर्ति भंडार Al Noor Trading & Supplies LLC · الخدمات 1234 '.repeat(2).slice(0, 120);
const cells = [cell(['cbl-cell', 'first'], true, longName), cell(['cbl-cell', 'r', 'mono', 'fig'], true, 'A$9,999,999,999.99'), cell(['cbl-cell', 'r', 'mono', 'strong', 'amt', 'fig'], true, '₹9,99,99,99,999.99'), cell(['cbl-cell', 'r', 'mono', 'fig'], false, '1.00'), cell(['cbl-cell', 'r', 'mono', 'fig'], true, 'Works with the Xero chart of accounts through the standard bank feed connector')];
ok(longName.length === 120, 'fixture name is 120 characters');
sandbox.cells = cells; run('wrapCut')({ querySelectorAll: () => sandbox.cells });
ok(cells[0].set.has('cbl-wrap'), 'a cut 120-character name wraps');
ok(!cells[1].set.has('cbl-wrap') && !cells[2].set.has('cbl-wrap'), 'a cut figure (A$9,999,999,999.99 / ₹9,99,99,99,999.99) is never wrapped');
ok(!cells[3].set.has('cbl-wrap'), 'a figure that fits is left alone');
ok(cells[4].set.has('cbl-wrap'), 'a long text in a figure column still wraps (walk-compat: no sideways scroll)');
// the opened entry's journal (nextRow): figure spans keep one line and grow to their figure (AU ledger 1366: A$10,000,000.00 split as "...0 / 0" in a fixed 110 px span)
const journal = run('nextRow')(['1500 Business bank account', '', 'A$10,000,000.00'], [110, 110]);
ok(/width:110px;min-width:min-content;overflow-wrap:normal/.test(journal) && !/white-space:nowrap;text-align/.test(journal), 'a journal figure span keeps its width but grows to its longest word and never breaks inside it (a long text still wraps at spaces)');
// the stylesheet: the fig rule keeps a figure one unbreakable word, never on a cell that wraps
const iff = css.indexOf('.cbl-cell.fig.cbl-figure:not(.cbl-wrap){');
ok(iff > 0, 'the fig rule exists and leaves a wrapped (long text) cell alone');
const rule = css.slice(iff, css.indexOf('}', iff));
ok(/white-space:nowrap/.test(rule) && /overflow-wrap:normal/.test(rule) && /tabular-nums/.test(rule), 'the fig rule is nowrap, overflow-wrap:normal, tabular digits');
console.log(n + ' checks, ' + (n - bad) + ' passed' + (bad ? ', ' + bad + ' FAILED' : ''));
process.exit(bad ? 1 : 0);
