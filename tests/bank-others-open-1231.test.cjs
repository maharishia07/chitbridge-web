// The difference of a statement counts what the account's other statements explain: their open lines, and the entries made from their lines.
// Seen 31 Dec 2026: "429.90 unexplained" where nothing was. The owner's account that day, in minor units.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { bankOthersSides, bankOthersElsewhere } = require('../public/app/bank-others-open.js');
const fs = require('node:fs'), vm = require('node:vm');
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'engine', 'tax.js'), 'utf8'), sandbox);
global.CBRegulation = sandbox.CBRegulation; /* the engine asks for the regulation pack before it loads, as the page does */
const engine = require(path.join(__dirname, '..', 'public', 'engine', 'bank-recon.js'));

const line = (date, out, into) => ({ date, debit_minor: out, credit_minor: into });
const mine = [line('2026-12-31', 0, 80000), line('2026-12-31', 36000, 0)];
const theirs = [line('2026-12-31', 1100, 0), line('2026-12-30', 18000, 0), line('2026-12-30', 2200, 0), line('2026-12-20', 12000, 0), line('2026-12-20', 0, 210)];
const posted = [{ date: '2026-12-31', entry_no: 'E99', debit_minor: 0, credit_minor: 9900 }]; /* posted from another statement's line */
const difference = (others) => {
  const sides = bankOthersSides(posted, mine, others, '2026-12-31');
  return engine.brs(Object.assign({ asOf: '2026-12-31', bookBalance_minor: 1550, bankBalance_minor: 12460, country: 'AU' }, sides)).difference_minor;
};
const all = { elsewhere: new Set(['E99']), complete: true, lines: theirs };

test('every open line of the account is known: nothing is unexplained', () => {
  assert.strictEqual(difference(all), 0);
});
test('a real gap of 1.00 stays 1.00', () => {
  const short = theirs.slice(0, 4).concat(line('2026-12-20', 0, 310));
  assert.strictEqual(Math.abs(difference({ elsewhere: all.elsewhere, complete: true, lines: short })), 100);
});
test('only this statement open: its lines and the books make the bank balance', () => {
  const sides = bankOthersSides([], mine, { elsewhere: new Set(), complete: true, lines: [] }, '2026-12-31');
  assert.strictEqual(engine.brs(Object.assign({ asOf: '2026-12-31', bookBalance_minor: -31540, bankBalance_minor: 12460, country: 'AU' }, sides)).difference_minor, 0);
});
test('other files that could not all be read add no lines', () => {
  assert.strictEqual(bankOthersSides([], mine, { elsewhere: new Set(), complete: false, lines: theirs }, '2026-12-31').unmatched_stmt.length, 2);
});
test('an entry is elsewhere only when its line is not one of this statement', () => {
  const elsewhere = bankOthersElsewhere({ line_refs: ['a'], posted: { a: 'E1', b: 'E2' } });
  assert.deepStrictEqual([...elsewhere], ['E2']);
});
