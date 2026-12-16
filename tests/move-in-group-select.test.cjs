'use strict';
// @type: unit
/* MOVEIN-UNKNOWN-ASK (17 Dec 2026): a Move in preview row whose account type the api did not know comes back HELD with data.choices = the chart's own plain groups (about 15, none chosen).
   More than two options cannot be a switch: the Action cell paints ONE select (the shared ui.select, type-ahead) asking "Which group does <account> belong in?", an empty first option so nothing is pre-chosen,
   and a pick goes back as { line, ref, action:'group', value } through the same miClassPick as the switch. Two options stay the shared ui.choice switch.
   THE GUARD: send a 15-choice row back to ui.choice (or pre-choose one, or lose the answer) and this fails.
   Run: move-in-group-select test (CI / SIT only; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const calls = [], choiceCalls = [], selectCalls = [];
const cx = vm.createContext({
  console, EP: {}, tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), esc: (s) => String(s == null ? '' : s),
  api: (name, opt) => { calls.push([name, opt]); return new Promise(() => {}); }, FileReader: function () {}, document: { getElementById: () => null, querySelector: () => null },
  CBSteps: { create: () => ({ destroy() {}, paintBody() {}, paintFoot() {}, paint() {} }) }, cblog() {}, bkCur: () => 'AUD',
  ui: {
    choice: (o) => { choiceCalls.push(o); return '<div data-testid="' + o.testid + '"></div>'; },
    select: (o) => { selectCalls.push(o); return '<div data-cbmount="' + o.mount + '" data-testid="' + o.testid + '" data-value="' + o.value + '">' + o.label + '</div>'; }
  }
});
cx.window = cx;
const dir = __dirname + '/../public/app/';
for (const f of ['cap-move-in.js', 'cap-move-in-class.js', 'cap-move-in-skipped.js', 'cap-move-in-start.js', 'cap-move-in-file.js']) if (fs.existsSync(dir + f)) vm.runInContext(fs.readFileSync(dir + f, 'utf8'), cx);
const run = (code) => vm.runInContext(code, cx);
const groups = Array.from({ length: 15 }, (_, i) => ({ group: 'g' + i, label: 'Group ' + i, chosen: false })); /* made up: the chart's plain groups, none chosen */
const held = { line: 7, what: 'Prepaid rent', action: 'hold', code: 'group', why: 'pick', data: { ref: '1450', choices: groups } };
const two = { line: 8, what: 'Depreciation', action: 'add', why: 'x', data: { name: 'Depreciation', source_code: '416', choices: groups.slice(0, 2) } };
const cell = (row) => run('miRowColumns()')[2].cell(row);

run("miFresh(); MOVE_IN_VIEW.f.csv = 'a'; MOVE_IN_VIEW.f.country = 'AU'; MOVE_IN_VIEW.dec = { Code: 'code' };");
const html = cell(held);
ok(selectCalls.length === 1 && choiceCalls.length === 0 && html.includes('data-testid="mi-group-sel-7"'), '15 choices paint ONE select, not the switch');
const o = selectCalls[0];
ok(o.mount === 'BKS024-U02' && o.label === 'Which group does Prepaid rent belong in?', 'the select is BKS024-U02 and asks in the owner\'s words, naming the account');
ok(o.options.length === 16 && o.options[0].value === '' && o.value === '', 'every group is offered after an empty first option, and nothing is chosen');
ok(o.options.slice(1).every((x, i) => x.value === 'g' + i && x.label === 'Group ' + i), 'the options are the api\'s own, in the api\'s order');
calls.length = 0;
o.onChange('');
ok(calls.length === 0, 'the empty option is not a pick');
o.onChange('g4');
ok(calls.length === 1 && calls[0][0] === 'booksMoveInPreview', 'a pick reads the preview again');
const sent = calls[0][1].body.decisions.filter((d) => d.action === 'group');
ok(sent.length === 1 && JSON.stringify(sent[0]) === JSON.stringify({ line: 7, ref: '1450', action: 'group', value: 'g4' }), 'the pick goes in decisions as { line, ref, action group, value }');
selectCalls.length = 0; cell(held);
ok(selectCalls[0].value === 'g4', 'the select shows the pick until the new plan arrives');

choiceCalls.length = 0; selectCalls.length = 0;
cell(two);
ok(choiceCalls.length === 1 && selectCalls.length === 0, 'two options stay the shared switch');
console.log('\n' + n + ' passed');
