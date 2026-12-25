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

const rows = ['matched', 'matched', 'matched', 'bank-only', 'asked', 'suggested', 'told', 'bank-only'].map((status, i) => ({ i, status, waiting: i === 6, date: '2026-12-0' + (i + 1), amount_minor: 100 + i }));
const items = rows.map((row, i) => ({ key: 'k' + i, state: row.status === 'matched' ? 'in_books' : i === 5 ? 'proposed' : 'needs_you', ready: i === 5, line: { date: row.date, debit_minor: row.amount_minor } }));
const kept = {};
const linesSandbox = { tx: (words) => words, CBBankPreview: {}, CBList: {}, esc: String };
linesSandbox.globalThis = linesSandbox;
vm.runInNewContext(read('bank-lines.js').replace(/\}\)\(typeof globalThis[^\n]*$/m, '})(globalThis);'), linesSandbox);
const preview = require('../public/app/bank-preview.js');
const sandbox = {
  BANK_PAGE: { rows, counts: { needs_you: 1 }, lines: null }, CBBankLines: linesSandbox.CBBankLines, CBBankPreview: preview,
  BKSH: { key: 'k', ctl: { readyCount: (whole) => (whole ? 1 : 0), view: () => ({ items, results: {} }) } }, bkshKey: () => 'k',
  bkshItemOf: (row) => items[row.i], bankBeforeStart: () => ({ at: { 7: true } }), bankStoreSignedNow: () => null,
  bkbSave: (name, value) => { kept[name] = value; }, bkstKeepCount: (code, to, open) => { kept.server = open; },
  bkshBook: () => ({ acct: '1000', to: '2026-12-31' }), bkshStatementAccount: () => ({ code: '1000' })
};
vm.createContext(sandbox);
const rowsFile = read('cap-bank-rows.js');
const code = bank.slice(bank.indexOf('const BKB_GROUPS'), bank.indexOf('/* ── ON THIS DEVICE')) + '\n' +
  ['bkbBeforeBooks', 'bkbRowGroup', 'bkbCount', 'bkbToAnswer', 'bkbReadyCount'].map((name) => cut(bank, name)).join('\n') + '\n' +
  rowsFile.split('\n').filter((text) => text.startsWith('const BANK_OPEN_STANDINGS')).join('') + '\n' +
  ['bkbRowStanding', 'bkbLineRows', 'bkbLineRow', 'bankLineCounts', 'bkbStandingByKey'].map((name) => cut(rowsFile, name)).join('\n') + '\n' +
  cut(sheet, 'bkshToAddItems') + '\n' + cut(sheet, 'bkshTodo') + '\n' + cut(store, 'bankStoreOpenLines');
vm.runInContext(code + '\n;out = { counts: bankLineCounts(), band: bkbToAnswer(), add: bkbReadyCount(), gate: bankStoreOpenLines(), chips: bkbLineRows().map((row) => row.status), walk: bkshToAddItems(BKSH.ctl.view()).map((item) => item.key) }; bkshTodo();', sandbox);
const out = JSON.parse(JSON.stringify(sandbox.out));
assert.deepStrictEqual(out.counts, { toAdd: 3, ready: 1, held: true, toAnswer: 2, waiting: 1, opening: 1, inBooks: 3, open: 5 });
ok('8 lines by hand: to answer 2, ready 1, waiting 1, before the books 1, not in the books 5');
assert.deepStrictEqual([out.band, kept.server, out.add, out.gate], [2, 3, 1, 5]);
ok('the band says 2 need an answer; the kept count, which Home reads too, says 3, the guessed line with no entry included (FIN-217); Add says 1; Sign off counts 5');
assert.deepStrictEqual(out.chips, ['in', 'in', 'in', 'need', 'need', 'ready', 'waiting', 'opening']);
ok('the rows under "Needs you" are the 2 the count says; the waiting line and the before-the-books line say their own name');
assert.deepStrictEqual(out.walk, ['k3', 'k4', 'k5']);
ok('the Answer walk leaves out the line that waits for the owner and the one before the books');
const cfg = { key: 'k', rows: () => out.chips.map((status, i) => ({ id: 'l' + i, status })), fmt: String };
linesSandbox.CBLabKit = { statusIcon: (o) => '<i>' + o.status + '</i>' };
const chips = JSON.parse(JSON.stringify(linesSandbox.CBBankLines.options(cfg).views.items));
assert.deepStrictEqual(chips.map((chip) => chip.label), ['All', 'In your books', 'Ready to add', 'Needs you', 'Waiting for the owner', 'Before your books start']);
ok('the chips name every standing, so they add up to All');
/* a waiting line the controller still holds ready: the Add press posts it, so "ready" says it too; the chips and Sign off do not move */
items[6].ready = true; sandbox.BKSH.ctl.readyCount = () => 2;
assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext('[bankLineCounts(), bkbReadyCount()]', sandbox))), [{ toAdd: 3, ready: 2, held: true, toAnswer: 2, waiting: 1, opening: 1, inBooks: 3, open: 5 }, 2]);
ok('with a waiting line held ready: "ready" and the press say 2; to answer stays 2, open stays 5');
/* only a waiting line is left, and the controller calls it ready: nothing to add, so no live Add, and the summary says it waits */
const eight = sandbox.BANK_PAGE.rows;
sandbox.BANK_PAGE.rows = [eight[0], eight[1], eight[2], eight[6]]; sandbox.BKSH.ctl.readyCount = () => 1;
assert.deepStrictEqual(JSON.parse(JSON.stringify(vm.runInContext('[bankLineCounts().toAdd, bankLineCounts().waiting, bankLineCounts().open]', sandbox))), [0, 1, 1]);
assert.ok(/fig && !bankLineCounts\(\)\.toAdd/.test(bank), 'no live Add when nothing is this seat\'s to add');
assert.ok(/toGo = counts\.toAdd[\s\S]{0,120}waits \? 'Waiting for the owner'/.test(read('cap-bank-opening.js')), 'the summary says it waits');
assert.ok(/count\.toAnswer \+ count\.ready\), ready: count\.ready, needs: count\.toAnswer/.test(sheet), 'the strip\'s three figures add up');
sandbox.BANK_PAGE.rows = eight;
ok('only a waiting line left: to add 0, no live Add, "Waiting for the owner"; the strip\'s total = to answer + ready');
sandbox.BANK_PAGE.counts = null;
assert.strictEqual(vm.runInContext('bankStoreOpenLines()', sandbox), 0);
ok('lines not read: no count is claimed (the sign-off stays shut on its own word)');

/* THE GUARD (Athi 25 Dec: one helper for every status and count): no other file may tally a statement line's state by itself */
const app = path.join(__dirname, '..', 'public', 'app');
const bare = (file) => read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n'"`]*$/gm, '');
const bankFiles = fs.readdirSync(app).filter((file) => /^(cap-)?bank.*\.js$/.test(file));
const readers = (pattern) => bankFiles.filter((file) => pattern.test(bare(file)));
assert.deepStrictEqual(readers(/counts\.needs_you/), ['bank-preview-reach.js', 'cap-bank-store.js'], 'the engine\'s count: only the popup of a host with none (the demo) and the sign-off with no page rows');
assert.deepStrictEqual(readers(/\bbkbRowGroup\(/), ['cap-bank-rows.js', 'cap-bank.js'], 'a line\'s group is read by the one standing only');
assert.deepStrictEqual(readers(/bkbCount\('(books|matched|waiting|opening)'\)/), [], 'no tally of a standing beside bankLineCounts');
assert.deepStrictEqual(readers(/\.status === '(need|ready|waiting|opening)'[^;\n]*\)\.length/), [], 'no filtered count of standings');
assert.deepStrictEqual(readers(/(function bankLineCounts|function bkbLineRow\b)/), ['cap-bank-rows.js']);
assert.ok(/needsYou: \(\) =>/.test(sheet) && /standingByKey: bkbStandingByKey/.test(sheet), 'the popup and the sheet are handed the page\'s standing');
assert.ok(/bkbStandingByKey\(\)/.test(read('bank-line-beside.js')), 'so is the list beside a line');
assert.deepStrictEqual(readers(/\bbhcToAnswer\(data|\bbhcToAnswer\(bht/), ['bank-hub-card.js'], 'the card and the tabs read one count (bhcOwed)');
ok('guard: no second reader of a line\'s state or count');

assert.ok(/minw: 216 \/\* FIN-74/.test(read('cap-finance.js')), 'the Age column keeps date and band on one line');
ok('FIN-74: the Age column floor holds "28 Sept 2026 · 61-90 days"');

const ask = { root: {} };
vm.runInNewContext(cut(daybook.replace(/\n  /g, '\n'), 'lastAsked') + ';out = [lastAsked({ note: "Which bill?", latest_message: "And the receipt?" }), lastAsked({ note: "Which bill?" }), lastAsked({ note: "Which bill?", latest_message: null })];', ask);
assert.deepStrictEqual(JSON.parse(JSON.stringify(ask.out)), ['And the receipt?', 'Which bill?', 'Which bill?']);
assert.ok(/root\.esc\(lastAsked\(row\)\)/.test(daybook), 'the line prints it, escaped');
ok('ACC-467b: the Day book line says the latest message, else the question');
/* the account page's tabs (bank-guess-tabs.js) take the same standing: a line sent to the owner is never "Needs you" there */
const tiers = require('../public/app/bank-guess-tiers.js');
const yes = read('bank-guess-yes.js'), at = yes.indexOf('const bghStanding');
const pick = vm.createContext({ bkbStandingByKey: () => ({ a: 'need', b: 'waiting', c: 'opening' }) });
vm.runInContext(yes.slice(at, yes.indexOf("if (typeof module !== 'undefined')", at)) + ';this.skip = bghNotToAnswer;', pick);
const lineOf = (key) => ({ key, ref: key, line: { narration: key, date: '2026-12-25', debit_minor: 100 } });
const tabCounts = (keys) => { const counts = tiers.bgtCountsOf(tiers.bgtGroupsOf(keys.map(lineOf), {}, (words) => words, null, pick.skip())); return [counts.needs, counts.all]; };
assert.deepStrictEqual([tabCounts(['b']), tabCounts(['a', 'b']), tabCounts(['a', 'b', 'c'])], [[0, 1], [1, 2], [1, 3]]);
assert.ok(/CBBankPreviewUIAsks\.sureOf, bghNotToAnswer\(\)\)/.test(read('bank-guess-tabs.js')) && !/item\.waiting|bankBeforeStart/.test(read('bank-guess-tabs.js') + yes), 'no second reading of waiting or before-the-start');
ok('account tabs: only-waiting says Needs you 0; one to answer beside one waiting says 1; All lines keeps them');
console.log('\n' + ran + ' checks passed');
