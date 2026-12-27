/* tests/ye-f07-overdue-words.test.cjs — YE-F-07 (walk YE 21 Nov): an overdue BAS is named on the firm's row, the tile and the BAS list.
 * HAND-COMPUTED  Elm Park-like row: bas.overdue { n: 1, label "FY27 Q1 (Jul–Sep 2026)", due 2026-10-28 } → "overdue: FY27 Q1 (Jul–Sep 2026) · due 2026-10-28"; Alder-like n 5 → "(+4)";
 *                no overdue → the old "BAS 28 Feb 2027" cell; the tile and the filter exist; the BAS list says "· overdue" on the server's periods[].overdue.
 * OWNS the offline guard of basOverdueWords/basCell (public/app/books-practice-cells.js) and the list word (public/app/cap-period.js).   CARD 04-network/ACC-176-AUDITOR-GRANT */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').split('\r\n').join('\n');
const cells = read('books-practice-cells.js');
const pick = (text, name) => { const at = text.indexOf('  function ' + name + '('); return text.slice(at, text.indexOf('\n  }\n', at) + 5); };
const ctx = { practiceKit: { translate: (s) => s, escapeHtml: (s) => String(s), dayWords: (d) => String(d).slice(0, 10) } };
ctx.window = ctx.root = ctx;
vm.createContext(ctx);
vm.runInContext(read('return-words.js'), ctx);
vm.runInContext(pick(cells, 'basOverdueWords') + pick(cells, 'basCell') + ';this.words=basOverdueWords;this.cell=basCell;', ctx);
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const label = 'FY27 Q1 (Jul–Sep 2026)';
/* 27 Dec (decided on the panel): the narrow cell says the count and the oldest, from the one helper (app/return-words.js) */
ok('one overdue return: how late it is', () => assert.strictEqual(ctx.words({ bas: { overdue: { n: 1, label, due: '2026-10-28', days_late: 60 } } }), '1 return late, 60 days'));
ok('five overdue: counted, with the oldest', () => assert.strictEqual(ctx.words({ bas: { overdue: { n: 5, label, due: '2025-10-28', days_late: 425 } } }), '5 returns late, oldest 425 days'));
ok('GUARD: the two old firm sentences do not come back', () => {
  assert.ok(!/translate\('overdue'\) \+ ': '/.test(cells), 'the old cell sentence');
  assert.ok(!/tell\('days late'\)/.test(cells) && !/\(\+' \+ /.test(cells), 'the old card line');
  assert.ok(/CBReturnWords\.short\(/.test(cells) && /CBReturnWords\.sentence\(/.test(cells));
});
ok('the cell shows it instead of the next due date', () => assert.ok(/bas-overdue-e1/.test(ctx.cell({ entity_id: 'e1', bas: { due_date: '2027-02-28', form: 'BAS', overdue: { n: 1, label, due: '2026-10-28' } } }))));
ok('no overdue: the old cell', () => assert.strictEqual(ctx.cell({ bas: { due_date: '2027-02-28', form: 'BAS', due_in_days: 99 } }), 'BAS 2027-02-28'));
ok('ACC-588: a client that is not registered says so in the cell; any other reason is the server\'s own words; an older api with no why keeps the dash', () => {
  const none = (why) => ({ bas: { form: 'BAS', due_date: null, due_in_days: null, why } });
  assert.strictEqual(ctx.cell(none('Not registered for GST: no return is due.')), 'Not registered');
  assert.strictEqual(ctx.cell(none('The dates for this stagger are not set.')), 'The dates for this stagger are not set.');
  assert.strictEqual(ctx.cell(none(undefined)), '—');
});
ok('ACC-588: the opened client says the server\'s whole sentence, "No date" only when there is none', () => {
  vm.runInContext(pick(cells, 'dueValue') || 'function dueValue() {}', ctx);
  assert.strictEqual(ctx.dueValue({ bas: { due_date: null, why: 'Not registered for GST: no return is due.' } }), 'Not registered for GST: no return is due.');
  assert.strictEqual(ctx.dueValue({ bas: { due_date: null } }), 'No date');
  assert.ok(/sheetLine\(client, 'due', 'Return due', dueValue\(client\), 'periods'\)/.test(cells), 'the sheet reads it');
});
ok('the tile, the filter and the BAS list word exist', () => {
  assert.ok(/return_overdue: \['Return late', \{ bas: 'overdue' \}\]/.test(read('books-practice-band.js')));
  assert.ok(/\['overdue', 'Overdue'\]/.test(read('books-practice.js')) && /v === 'overdue' \? !!r\.bas\.overdue/.test(read('books-practice.js')));
  assert.ok(/item\.overdue \? ' · ' \+ tx\('overdue'\)/.test(read('cap-period.js')));
});
console.log('\n' + n + ' checks');
