'use strict';
// @type: unit
/* MOVEIN-DEPRECIATN-1 (the owner 15 Dec 2026: "make it as a switch rather than changing the type completely, it can be corrected as well"): the Move in preview of a chart
   of accounts paints a two-option class SWITCH (the shared ui.choice) on each row whose data.choices has options; a HELD row (code group) shows the same switch with
   "Pick a class" until a class is picked; a press sends {line, ref, action:'group', value} in decisions and reads the preview again. The api (PR 1870) offers the options
   and refuses a value not offered; nothing here names a class.
   THE GUARD: take the switch out of the Action cell (or the answers out of miDecisions) and this fails.
   Run: node tests/move-in-class-switch.test.cjs (CI / SIT only; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const calls = [], choiceCalls = [];
const cx = vm.createContext({
  console, EP: {}, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), esc: (s) => String(s == null ? '' : s),
  api: (name, opt) => { calls.push([name, opt]); return new Promise(() => {}); }, FileReader: function () {}, document: { getElementById: () => null, querySelector: () => null },
  CBSteps: { create: () => ({ destroy() {}, paintBody() {}, paintFoot() {}, paint() {} }) }, cblog() {}, bkCur: () => 'AUD',
  ui: { choice: (o) => { choiceCalls.push(o); return '<div data-cbmount="' + o.mount + '" data-testid="' + o.testid + '" data-value="' + o.value + '">' + o.items.map((i) => i.label).join('|') + '</div>'; } }
});
cx.window = cx;
const dir = __dirname + '/../public/app/';
for (const f of ['cap-move-in.js', 'cap-move-in-class.js', 'cap-move-in-skipped.js', 'cap-move-in-start.js', 'cap-move-in-file.js']) if (fs.existsSync(dir + f)) vm.runInContext(fs.readFileSync(dir + f, 'utf8'), cx);
const run = (code) => vm.runInContext(code, cx);
const choices = (chosen) => [{ group: 'operating_expenses', label: 'expense', chosen: chosen === 'operating_expenses' }, { group: 'non_current_assets', label: 'reduces fixed assets', chosen: chosen === 'non_current_assets' }];
const addRow = { line: 3, what: 'Depreciation', action: 'add', why: 'Under Operating expenses.', data: { name: 'Depreciation', source_code: '416', choices: choices('operating_expenses') } };
const heldRow = { line: 4, what: 'Accumulated Depreciation', action: 'hold', code: 'group', why: 'pick', data: { ref: '715', choices: choices(null), likely: 'non_current_assets' } };
const plainRow = { line: 5, what: 'Sales', action: 'add', why: 'Under Revenue.', data: { name: 'Sales', choices: null } };
const cell = (row) => run('miRowColumns()')[2].cell(row);

run("miFresh(); MOVE_IN_VIEW.f.csv = 'a'; MOVE_IN_VIEW.f.country = 'AU'; MOVE_IN_VIEW.dec = { Code: 'code' };");
const html = cell(addRow);
ok(html.includes('data-testid="mi-act-3"') && html.includes('data-testid="mi-class-sw-3"') && html.includes('expense|reduces fixed assets'), 'an add row with choices shows its action chip and the two-option switch');
ok(choiceCalls[0].mount === 'BKS024-U01' && choiceCalls[0].value === 'operating_expenses' && choiceCalls[0].items.length === 2, 'the switch is the shared ui.choice under the register code BKS024-U01, the row\'s chosen class in force');
ok(!html.includes('Pick a class'), 'a row with a class in force does not ask for one');
ok(!cell(plainRow).includes('mi-class-'), 'a row with no choice has no switch');
const held = cell(heldRow);
ok(held.includes('Pick a class') && held.includes('data-testid="mi-class-sw-4"') && choiceCalls[choiceCalls.length - 1].value === '', 'a held row shows the switch with none chosen and says "Pick a class"');

choiceCalls.length = 0; cell(addRow);
calls.length = 0;
choiceCalls[0].onChange('non_current_assets');
ok(calls.length === 1 && calls[0][0] === 'booksMoveInPreview', 'a press reads the preview again');
const sent = calls[0][1].body.decisions;
ok(sent.length === 2 && sent[0].field === 'code' && JSON.stringify(sent[1]) === JSON.stringify({ line: 3, ref: '416', action: 'group', value: 'non_current_assets' }), 'the pick goes in decisions as { line, ref (their code), action group, value } after the column decisions');
ok(cell(addRow).includes('data-value="non_current_assets"'), 'the switch shows the pick until the new plan arrives (it can be corrected the same way)');

choiceCalls.length = 0; cell(heldRow); calls.length = 0;
choiceCalls[0].onChange('non_current_assets');
const answers = calls[0][1].body.decisions.filter((d) => d.action === 'group');
ok(answers.length === 2 && answers.find((d) => d.line === 4).ref === '715', 'a held row\'s pick carries the reference the api named (data.ref)');
ok(!cell(heldRow).includes('Pick a class'), 'once picked the held row no longer asks');

run("MOVE_IN_VIEW.picks = { 9: { ref: 'x', value: 'y' } }; miPick('Code', 'name');");
ok(run('miDecisions()').every((d) => d.action !== 'group'), 'another column reading empties the picks (they belonged to other rows)');
run('miFresh();');
ok(run('Object.keys(MOVE_IN_VIEW.picks).length') === 0, 'a new file starts with no picks');
console.log('\n' + n + ' passed');
