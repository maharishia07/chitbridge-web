'use strict';
// @type: unit
/**
 * list-lab-page-extract.test.cjs - the code of the List Lab (list-lab.html) moved out of its html into three files, app/list-lab-page-sample.js, -lists.js and list-lab-page.js (21 Dec 2026).
 *
 * OWNS      the proof that the page keeps no inline function, loads its three files in the order they need each other, that each parses as a classic script and carries its header,
 *           that the sample data is the same every time (a seeded generator: 46 day book entries, 6 dues, 600 stock rows, the first entry fixed), and that the three declarations hold their columns.
 * CALLED BY .github/workflows/ci.yml (the proofs list beside design-pages-page-extract) · by hand: this file's own name under node
 * FLOW      read the html -> script tags in order -> each file: parse, header, size -> run sample and lists in a vm -> check the shapes
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-lab
 * ⚠️ NO BROWSER: the behaviour of the page is its walks (e2e/list-unit.cjs, e2e/list-columns.cjs, e2e/list-standard.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (file) => fs.readFileSync(path.join(PUB, file), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

const FILES = ['app/list-lab-page-sample.js', 'app/list-lab-page-lists.js', 'app/list-lab-page.js'];
const html = read('list-lab.html');
const tags = [...html.matchAll(/<script\b[^>]*\bsrc="\/?(app\/list-lab-page[^"]*)"/g)].map((tag) => tag[1]);
check(JSON.stringify(tags) === JSON.stringify(FILES), 'list-lab.html loads its three files in order: ' + FILES.join(' then '));
const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
check(inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0) === 0, 'list-lab.html keeps no inline function');
for (const file of FILES) {
  const text = read(file);
  let parsed = true;
  try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
  check(parsed, file + ' parses as a classic script');
  check(/OWNER\s+cb-/.test(text) && /CLASSIC SCRIPT/.test(text) && /\bOWNS\b/.test(text), file + ' carries its header');
  check(text.split('\n').length <= 500, file + ' stays at or under 500 lines');
}
const box = { window: {}, esc: (text) => String(text) };
box.window = box;
vm.createContext(box);
vm.runInContext(read(FILES[0]), box);
const sample = box.ListLabSample;
check(sample.entries.length === 46 && sample.dues.length === 6 && sample.stock.length === 600, 'the sample holds 46 entries, 6 dues and 600 stock rows');
check(sample.entries.every((entry) => entry.lines.reduce((sum, item) => sum + item[2], 0) === entry.lines.reduce((sum, item) => sum + item[3], 0)), 'every sample entry balances (debits = credits)');
const again = {}; again.window = again; again.esc = box.esc; vm.createContext(again); vm.runInContext(read(FILES[0]), again);
check(JSON.stringify(again.ListLabSample.entries) === JSON.stringify(sample.entries), 'the seeded sample is the same on every load');
vm.runInContext(read(FILES[1]), box);
const calls = [];
const lists = box.ListLabLists({ toast: (words) => calls.push(words), refresh: () => calls.push('refresh') });
const daybook = lists.daybook(), dues = lists.dues(), big = lists.big();
check(daybook.columns.length === 9 && dues.columns.length === 7 && big.columns.length === 4, 'the day book has 9 columns, the dues 7, the stock list 4');
check(daybook.filters.length === 4 && dues.filters.length === 1 && big.filters.length === 1, 'the filters are 4, 1 and 1');
daybook.head().period.onPick('month');
daybook.actions[0].run(sample.entries[0]);
big.bulk[0].run([1, 2, 3]);
check(calls.join('|') === 'Showing month|refresh|Opens ' + sample.entries[0].entry + ' in the one detail page|Reprice 3 items', 'a period pick, an action and a bulk action speak through the toast and refresh the list');
check(lists.daybook().head().period.value === 'month', 'the day book keeps its period between mounts');

if (failures) { console.log('\n' + failures + ' FAIL'); process.exit(1); }
console.log('\nlist-lab-page-extract: all ok');
