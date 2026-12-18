'use strict';
// @type: unit
/**
 * bank-summary-explain-1218.test.cjs - bank redesign 1218, FW-03 (c): "Still to explain" is the gap the open lines leave.
 * OWNS      the proof that (1) while 8 lines are not yet in the books the third figure is the engine's gap (statement 11,147.00 less books 10,000.00 = 1,147.00), not the 0.00 left after the lines are listed, (2) once none is left to add it is the engine's unexplained remainder,
 *           (3) it is amber while it holds a non-zero digit, (4) nothing is computed here (both figures come from bankFigures).
 * HAND FIGURES  11,147.00 - 10,000.00 = 1,147.00 (walk 18 Dec); with every line in the books the gap is 0.00.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const file = path.join(__dirname, '..', 'public', 'app', 'bank-summary-figures.js');
const ctx = vm.createContext({ tx: (t) => t, bkbE: String });
vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: 'bank-summary-figures.js' });
const html = (figures) => vm.runInContext('bankSummaryFiguresHtml(' + JSON.stringify(figures) + ')', ctx);
const cell = (out) => /data-testid="bank-summary-explain"><small>Still to explain<\/small><b>([^<]*)<\/b>/.exec(out);
const open = html({ statement: 'A$11,147.00', books: 'A$10,000.00', gap: 'A$1,147.00', unexplained: 'A$0.00', toAdd: 8 });
assert.strictEqual(cell(open)[1], 'A$1,147.00');
assert.ok(/bsf-warn" data-testid="bank-summary-explain"/.test(open), 'amber while something is still to explain');
console.log('ok  8 lines open: Still to explain is the gap, A$1,147.00, in amber');
const done = html({ statement: 'A$11,147.00', books: 'A$11,147.00', gap: 'A$0.00', unexplained: 'A$0.00', toAdd: 0 });
assert.strictEqual(cell(done)[1], 'A$0.00');
assert.ok(!/bsf-warn" data-testid="bank-summary-explain"/.test(done));
console.log('ok  nothing left to add: the unexplained remainder, A$0.00, not amber');
const timing = html({ statement: 'A$1,07,000.00', books: 'A$1,00,000.00', gap: 'A$0.00', unexplained: 'A$250.00', toAdd: 0 });
assert.strictEqual(cell(timing)[1], 'A$250.00');
console.log('ok  with every line in, a real remainder still shows');
const code = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
assert.ok(!/figures\.[a-zA-Z]+\s*[-+*/]|[-+*/]\s*figures\./.test(code), 'no arithmetic on figures');
console.log('ok  nothing is computed here\n4 passed');
