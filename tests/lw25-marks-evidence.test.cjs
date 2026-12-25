'use strict';
// @type: unit
/**
 * lw25-marks-evidence.test.cjs - walk 25 Dec: LW25-11 (an entry says "Changed by ... just now" though nobody marked it), LW25-08 (the evidence window says "no source document" beside a chip that says bank line), LW25-10 (mark words to a seat that may not mark).
 * OWNS     the api's real marks shape ({ id: null } for an unmarked entry) over the page's own cap-mark.js, and the guard that the chip and the window read ONE kind.
 * CALLED BY ci.yml
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8').replace(/\r/g, '');
let ran = 0;
const ok = (what) => { ran += 1; console.log('  ok  ' + what); };
const cut = (src, head) => { const at = src.indexOf(head); assert.ok(at >= 0, head); const end = src.indexOf('\n  }\n', at); return src.slice(at, end + 4); };

(async () => {
  const mark = read('cap-mark.js'), said = [];
  let answer = {};
  const box = vm.createContext({ said, CHUNK: 200, root: {}, askMark: () => Promise.resolve(answer), paint: () => {}, fire: () => {}, tellChanged: (state, id) => said.push(id + ' ' + (state.rows[id] && state.rows[id].by_name)) });
  vm.runInContext(['function listOf(', 'function idOf(', 'function loadMarks(', 'function rereadMarks('].map((head) => cut(mark, head)).join('') + ';this.api = { loadMarks, rereadMarks };', box);
  const state = { rows: { a: null, b: null }, cfg: { adopter: 'acc.audit' } };
  const reread = async (marks) => { answer = { marks }; said.length = 0; await box.api.rereadMarks(state, ['a', 'b']); return [said.slice(), JSON.parse(JSON.stringify(state.rows))]; };
  assert.deepStrictEqual(await reread({ a: null, b: null }), [[], { a: null, b: null }]);
  ok('nothing marked and the tab comes back: nothing is said');
  const checked = { class: 'checked', by_name: 'Meera' };
  const first = await reread({ a: checked, b: null });
  assert.deepStrictEqual([first[0], first[1].a.by_name, first[1].b], [['a Meera'], 'Meera', null]);
  assert.deepStrictEqual((await reread({ a: checked, b: null }))[0], []);
  ok('marked elsewhere: said once, with the name');
  assert.deepStrictEqual((await reread({ a: null, b: null }))[1], { a: null, b: null });
  ok('a mark taken off elsewhere is gone');

  const evidence = read('cap-evidence.js');
  const page = vm.createContext({ tx: (words) => words, esc: (words) => String(words) });
  page.CBBooksActing = { bankLineWords: (line) => (line.line_no == null && line.place == null ? 'From a bank line' : 'From bank line ' + line.line_no) };
  const open = evidence.replace(/\n\}\)\(typeof window[^\n]*\n?$/, '\n  root.t = { stateOf: stateOf, sourceLine: sourceLine };\n})(globalThis);\n');
  assert.notStrictEqual(open, evidence, 'the module could not be opened');
  vm.runInContext(open, page);
  const windowSays = (ev) => page.t.sourceLine(ev).replace(/<[^>]+>/g, '');
  const rows = [[{ count: 0, bank_line: { line_no: 4 } }, 'Bank line', 'From a bank line'], [{ count: 0, reversal: true }, 'Reversal', 'A reversal needs no receipt of its own. It stands on the entry it reverses.'],
    [{ count: 2, files: [] }, 'Evidence 2', 'The files held are on this entry.'], [{ count: 0, doc: { ref: 'INV-7' }, doc_held: true }, 'Invoice held', 'Source document: INV-7']];
  rows.forEach(([ev, chip, line]) => assert.deepStrictEqual([page.t.stateOf(ev).word, windowSays(ev)], [chip, line]));
  assert.ok(/no source document/.test(windowSays({ count: 0 })));
  ok('the window says where the evidence is, as the chip does: bank line (no row number), reversal, own files, held bill, else no source');
  assert.ok(/var kind = sourceKind\(ev\);[\s\S]*var kind = sourceKind\(ev\), acting/.test(evidence) && /var srcLine = sourceLine\(evidence\);/.test(evidence), 'the chip and the window read the one kind');
  ok('guard: stateOf and the window both read sourceKind');

  const history = vm.createContext({ tx: (words) => words, esc: (words) => String(words) });
  vm.runInContext(read('cap-entry-history.js'), history);
  const line = (may, row) => history.CBEntryHistory.markLine({ state: () => ({ may: {} }), mayCheck: () => may, row: () => row, chip: () => '<chip>' }, { entry_id: 'a', _ix: 1 }).replace(/<(?!chip)[^>]+>/g, '').trim();
  assert.deepStrictEqual([line(true, null), line(false, { class: 'open' }), line(false, null)], ['Mark checked, or ask a question <chip>', '<chip>', '']);
  ok('the words are said only to a seat that may mark; the chip stays where there is a mark');
  console.log('\n' + ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
