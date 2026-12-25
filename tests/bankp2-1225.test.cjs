'use strict';
// @type: unit
/**
 * bankp2-1225.test.cjs - FIN-143/154 (one count of bank lines), FIN-74 (Age on one line), ACC-467b (the latest message of a query).
 *
 * OWNS      the proof that Home, the kept count, the sheet and Sign off read public/app/cap-bank.js bankLineCounts, and that no other reader of the count comes back.
 * HAND CASE 8 statement lines: 3 in the books · 2 need an answer · 1 answered and waiting for Add · 1 waiting for the owner · 1 before the books start.
 *           to answer 2 (Home, the sheet, the band) · ready 1 · open 5 = 2 + 1 + 1 + 1 (Sign off refuses on it).
 *           The engine's own needs_you is set to 1 (it leaves out the `asked` and `told` lines): before, Sign off counted 1 where the page said otherwise.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').replace(/\r\n/g, '\n');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const bank = read('cap-bank.js'), sheet = read('cap-bank-sheet.js'), store = read('cap-bank-store.js'), daybook = read('cap-daybook-view.js');
/** a top-level function or one-line const, cut from the source */
const cut = (source, name) => {
  const at = source.indexOf('function ' + name + '(');
  if (at >= 0) return source.slice(at, source.indexOf('\n}', at) + 2);
  const line = source.split('\n').find((text) => text.startsWith('const ' + name + ' = '));
  assert.ok(line, name + ' is in the source');
  return line.endsWith('{') ? source.slice(source.indexOf(line), source.indexOf('\n};', source.indexOf(line)) + 3) : line;
};

const rows = ['matched', 'matched', 'matched', 'bank-only', 'asked', 'suggested', 'told', 'bank-only'].map((status, i) => ({ i, status, waiting: i === 6 }));
const kept = {};
const sandbox = {
  BANK_PAGE: { rows, counts: { needs_you: 1 } },
  BKSH: { key: 'k', ctl: { readyCount: (whole) => (whole ? 1 : 0) } }, bkshKey: () => 'k', bkshItemOf: () => null,
  bankBeforeStart: () => ({ at: { 7: true } }),
  bkbSave: (name, value) => { kept[name] = value; }, bkstKeepCount: (code, to, open) => { kept.server = open; },
  bkshBook: () => ({ acct: '1000', to: '2026-12-31' }), bkshStatementAccount: () => ({ code: '1000' })
};
vm.createContext(sandbox);
const code = bank.slice(bank.indexOf('const BKB_GROUPS'), bank.indexOf('/* ── ON THIS DEVICE')) + '\n' +
  ['bkbBeforeBooks', 'bkbRowGroup', 'bkbCount', 'bankLineCounts', 'bkbToAnswer', 'bkbReadyCount'].map((name) => cut(bank, name)).join('\n') + '\n' +
  cut(sheet, 'bkshTodo') + '\n' + cut(store, 'bankStoreOpenLines');
vm.runInContext(code + '\n;out = { counts: bankLineCounts(), band: bkbToAnswer(), add: bkbReadyCount(), gate: bankStoreOpenLines() }; bkshTodo();', sandbox);
const out = JSON.parse(JSON.stringify(sandbox.out));
assert.deepStrictEqual(out.counts, { toAdd: 3, ready: 1, held: true, toAnswer: 2, open: 5 });
ok('8 lines by hand: to answer 2, ready 1, not in the books 5');
assert.deepStrictEqual([out.band, kept.todo.n, kept.server, out.add, out.gate], [2, 2, 2, 1, 5]);
ok('the band, Home and the kept count say 2; Add says 1; Sign off counts 5 (2 to answer + 1 ready + 1 with the owner + 1 before the books)');
sandbox.BANK_PAGE.counts = null;
assert.strictEqual(vm.runInContext('bankStoreOpenLines()', sandbox), 0);
ok('lines not read: no count is claimed (the sign-off stays shut on its own word)');

const app = path.join(__dirname, '..', 'public', 'app');
const others = fs.readdirSync(app).filter((file) => /^cap-bank.*\.js$/.test(file)).filter((file) => /bkshCounts|counts\.needs_you/.test(read(file).replace(/\/\*[\s\S]*?\*\//g, '')));
assert.deepStrictEqual(others, ['cap-bank-store.js'], 'only the sign-off\'s no-page fallback may name the engine\'s count');
assert.strictEqual(store.replace(/\/\*[\s\S]*?\*\//g, '').split('counts.needs_you').length, 2);
ok('guard: no second reader of the count of lines to answer');

assert.ok(/!\(typeof CBBankWaiting !== 'undefined' && CBBankWaiting\.holdsRef\(item\.key\)\)/.test(cut(sheet, 'bkshToAddItems')), 'a line waiting for the owner is not in this seat\'s list');
ok('the Answer walk leaves out a line that waits for the owner');

assert.ok(/minw: 216 \/\* FIN-74/.test(read('cap-finance.js')), 'the Age column keeps date and band on one line');
ok('FIN-74: the Age column floor holds "28 Sept 2026 · 61-90 days"');

const ask = { root: {} };
vm.runInNewContext(cut(daybook.replace(/\n  /g, '\n'), 'lastAsked') + ';out = [lastAsked({ note: "Which bill?", latest_message: "And the receipt?" }), lastAsked({ note: "Which bill?" }), lastAsked({ note: "Which bill?", latest_message: null })];', ask);
assert.deepStrictEqual(JSON.parse(JSON.stringify(ask.out)), ['And the receipt?', 'Which bill?', 'Which bill?']);
assert.ok(/root\.esc\(lastAsked\(row\)\)/.test(daybook), 'the line prints it, escaped');
ok('ACC-467b: the Day book line says the latest message, else the question');
console.log('\n' + ran + ' checks passed');
