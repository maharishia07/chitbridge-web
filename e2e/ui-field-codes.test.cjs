'use strict';
// @type: unit
/**
 * ui-field-codes.test.cjs — ui.field and ui.select keep a screen's register code, and ui.select draws groups of options (public/app/ui-shape.js).
 *
 * Cases: with no new property the field and the select are the bytes they were without ui-shape.js; code replaces the control's data-cbsid and nothing else;
 * a group is an optgroup around its own options, the chosen one marked, names escaped; optionsHtml stays refused; the refusals; without ui-shape.js both are refused.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * Run: node e2e/ui-field-codes.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const same = (made, wanted, message) => { check(made === wanted, message); if (made !== wanted) console.log('     made   ' + made + '\n     wanted ' + wanted); };
const refused = (call) => { try { call(); return false; } catch (error) { return /ui\.(field|select)/.test(error.message); } };
/** one case never stops the others: a throw is its failure (red before the build) */
const attempt = (message, run) => { try { run(); } catch (error) { check(false, message + ': ' + error.message); } };

function load(files) {
  const sandbox = {
    console,
    tx: (text) => (text === 'Choose…' ? 'चुनें' : text),
    esc: (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])),
    document: { addEventListener: () => {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null },
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  sandbox.window = sandbox;
  files.forEach((file) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), sandbox));
  return sandbox.ui;
}
const ui = load(['ui.js', 'ui-shape.js', 'ui-field.js', 'ui-select.js']);
const before = load(['ui.js', 'ui-field.js', 'ui-select.js']);
const field = (more) => Object.assign({ mount: 'TST001-U02', kind: 'text', label: 'Reference', value: 'a<b' }, more);
const select = (more) => Object.assign({ mount: 'TST001-U03', label: 'Account', value: '1100', options: [{ value: '', label: 'Choose…', words: true }, { value: '1100', label: 'Cash' }] }, more);

console.log('a caller of before gets the same control');
[field({}), field({ kind: 'checkbox', value: true }), field({ kind: 'long' }), field({ kind: 'date', value: '2026-12-31' }), field({ density: 'compact', hint: 'h' })]
  .forEach((options) => same(ui.field(options), before.field(options), 'field ' + options.kind + (options.density ? ' compact' : '')));
[select({}), select({ bare: true, testid: 't', id: 'x' }), select({ disabled: 'Needs the owner' }), select({ error: 'Pick one', cls: 'w' })]
  .forEach((options, at) => same(ui.select(options), before.select(options), 'select ' + at));
check(typeof ui.field.read === 'function' && typeof ui.select.read === 'function' && typeof ui.select.set === 'function', 'read and set are still there');

console.log('the screen keeps its register code');
[['SCR022-I01', field({})], ['SCR022-I06', field({ kind: 'long' })], ['BKS017-I01', field({ density: 'compact' })]].forEach(([code, options]) => attempt(code, () => {
  same(ui.field(Object.assign({ code }, options)), before.field(options).replace(/data-cbsid="CMP055-[IT]\d\d"/,'data-cbsid="' + code + '"'), 'field ' + code);
}));
attempt('SCR022-S02', () => same(ui.select(select({ code: 'SCR022-S02' })), before.select(select({})).replace('data-cbsid="CMP056-S01"', 'data-cbsid="SCR022-S02"'), 'select SCR022-S02'));
check(refused(() => ui.field(field({ code: 'CMP005' }))) && refused(() => ui.select(select({ code: 'x" onclick="y' }))), 'a code that is not a screen code is refused');

console.log('groups of options');
const grouped = () => select({ value: '2100', code: 'SCR022-S01', options: [{ value: '', label: 'Choose…', words: true },
  { group: 'Assets & "cash"', options: [{ value: '1100', label: '1100 · Cash <main>' }, { value: '1200', label: '1200 · Bank' }] },
  { group: 'Liabilities', options: [{ value: '2100', label: '2100 · Creditors' }] }] });
attempt('groups', () => same(ui.select(grouped()).replace(/^.*?<select [^>]*>/, '').replace(/<\/select>.*$/, ''),
  '<option value="">चुनें</option><optgroup label="Assets &amp; &quot;cash&quot;"><option value="1100">1100 · Cash &lt;main&gt;</option><option value="1200">1200 · Bank</option></optgroup>' +
  '<optgroup label="Liabilities"><option value="2100" selected>2100 · Creditors</option></optgroup>', 'the options, in their groups'));
attempt('a group name that is a word', () => check(ui.select(select({ options: [{ group: 'Choose…', words: true, options: ['a'] }] })).includes('<optgroup label="चुनें">'), 'words: true translates the group name'));
attempt('a group first', () => check(/<select [^>]*><optgroup label="G"><option value="a">a<\/option><\/optgroup><option value="b">b<\/option><\/select>/.test(ui.select(select({ options: [{ group: 'G', options: ['a'] }, 'b'] }))), 'a plain option may follow a group'));
check(refused(() => ui.select(select({ options: [{ group: 'G', options: [] }] }))), 'an empty group');
check(refused(() => ui.select(select({ options: [{ group: 'G', options: [{ group: 'H', options: ['a'] }] }] }))), 'a group inside a group');
check(refused(() => ui.select(select({ optionsHtml: '<option>x</option>' }))), 'ready-made option markup stays refused');

console.log('without ui-shape.js');
check(refused(() => before.field(field({ code: 'SCR022-I01' }))) && refused(() => before.select(select({ code: 'SCR022-S01' }))) && refused(() => before.select(grouped())), 'refused aloud, never dropped');

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
