'use strict';
/* The walk of 30 Dec on the one-screen Bank and the drawn trial balance, its points 3, 4, 5, 11 and 13.
   3: every door that opens a month's lines lands on the one-screen page where CB_BANK_ONE is on, the older page where it is off.
   4: a line answered Sales or Owner's capital posts on its press, and never joins "Post these n" or "select all".
   5: a line a rule answers is not offered a rule again, unless the ledger is changed.
   11: a large figure is written as every other money figure.  13: a sign-off with nothing to show is one quiet line.
   Run: node tests/walk-r12-1230.test.cjs */
const assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { stand, line } = require('./support/bank-one-stand.cjs');

const APP = path.join(__dirname, '..', 'public', 'app');
const source = (name) => fs.readFileSync(path.join(APP, name), 'utf8').replace(/\r\n/g, '\n');
const cut = (name, fn) => source(name).match(new RegExp('^(?:async )?function ' + fn + '\\([\\s\\S]*?^\\}', 'm'))[0];
const plain = (value) => JSON.parse(JSON.stringify(value));

/* ── 3: the doors ── */
function doors(switched) {
  const page = stand({ rows: [] }), box = page.context, went = [];
  box.window.CB_BANK_ONE = switched;
  Object.assign(box, {
    bkhAccountByCode: (code) => (code === '1500' ? { code, account_id: 'a1' } : null),
    bkhKept: (data) => data.files,
    BKST: { data: { files: [{ account_id: 'a1', period_to: '2026-10-31' }, { account_id: 'a1', period_to: '2026-11-27' }] } },
    BFL_SIGHT: { blind: false }, BANK_HUB: { acct: null, tab: 'statements' }, GROUP_BOARD: { view: 'payee' },
    bankHubShow: (code, tab, month) => { went.push(['older', tab, month]); return null; },
    bankHubNoRow: () => {}, bankHubNoNeeds: () => {}, bankAddOpen: () => went.push(['add'])
  });
  const one = (source('bank-hub-card.js').match(/^const bankHubOneScreen = .*$/m) || [''])[0]; /* absent before the mend of 30 Dec */
  page.run(one + '\n' + cut('bank-hub-card.js', 'bankHubOpen') + '\n' + cut('bank-flow.js', 'bflStep'));
  return { page, box, went };
}
const on = doors(true);
on.page.run("bankHubOpen('1500', 'needs', '2026-10')");
assert.strictEqual(on.box.location.hash, '#bank-one/1500/2026-10', 'the "7 lines to answer" button opens that month');
on.page.run("bankHubOpen('1500', 'needs', '')");
assert.strictEqual(on.box.location.hash, '#bank-one/1500/2026-11', 'no month asked: the last statement\'s');
on.page.run("bflStep('1500', 'all', '2026-10')");
assert.strictEqual(on.box.location.hash, '#bank-one/1500/2026-10', 'a month press');
assert.deepStrictEqual(on.went, [], 'the older page is not drawn');

const off = doors(false);
off.page.run("bankHubOpen('1500', 'needs', '2026-10'); bflStep('1500', 'all', '2026-10')");
assert.strictEqual(off.box.location.hash, '', 'switch off: the address is left to the older page');
assert.deepStrictEqual(plain(off.went), [['older', 'needs', '2026-10'], ['older', 'all', '2026-10']]);

/* the Risk page's door to a payee: it lands on the one-screen page and stops asking for the older page's groups */
function findings(switched) {
  const at = doors(switched), box = at.box, asked = [];
  Object.assign(box, {
    ovFindAccount: () => ({ code: '1500' }),
    setTimeout: (work) => { if (asked.length < 6) work(); },
    bgbView: () => asked.push('view'), bgwOpen: () => asked.push('window')
  });
  box.document.getElementById = () => null;
  box.document.querySelector = (selector) => { asked.push(selector); return null; };
  at.page.run('var OV_FIND_WAIT_MS = 1, OV_FIND_TRIES = 3;\n' + cut('cap-books-findings.js', 'ovFindWhen') + '\n' + cut('cap-books-findings.js', 'ovFindGoBank') + "\novFindGoBank('PAYEE')");
  return { box, asked };
}
const landed = findings(true);
assert.strictEqual(landed.box.location.hash, '#bank-one/1500/2026-11');
assert.deepStrictEqual(landed.asked, [], 'nothing of the older page is waited for');
assert.ok(findings(false).asked.includes('[data-testid="bank-groups"]'), 'switch off: the older page\'s groups, as before');

/* ── 4: the tick the press gives ── */
(async () => {
  const sale = line('a', 'WHARF CAFE', 22000, { event: { class: 'sales' }, blockers: ['needs_tick'] });
  const other = line('b', 'WHARF CAFE', 11000, { event: { class: 'sales' }, blockers: ['needs_tick'] });
  const ready = line('c', 'CITY PROPERTY', 100000);
  const asks = line('d', 'PAPER PLUS', 4400, { blockers: ['needs_tick', 'needs_ledger'] });
  const page = stand({ rows: [sale, other, ready, asks] });
  const can = (at) => page.run(`[bnoCanPost(bkbLineRows()[${at}].item), bnoCanJoin(bkbLineRows()[${at}].item)]`);
  assert.deepStrictEqual(plain(can(0)), [true, false], 'Sales waiting only for the tick: Post is ready, never with the others');
  assert.deepStrictEqual(plain(can(2)), [true, true], 'a line with nothing waiting joins');
  assert.deepStrictEqual(plain(can(3)), [false, false], 'another answer still wanted: no press');
  assert.strictEqual(page.run('bnoSamePayee(bkbLineRows()[0].item).length'), 1, 'no "Post these 2" for a guess, though the payee has two');
  await page.run("bnoPost('a')");
  assert.deepStrictEqual(plain(page.sent), [['a']], 'the press posts this line alone');

  /* ── 5: no second rule ── */
  const keep = stand({ rows: [] });
  Object.assign(keep.context, { bkbNoCountryWords: () => false, bnoMoney: String, bkbFig: String, bkMoneyInput: () => '<input>', bkCur: () => 'AUD' });
  const offer = (rule, picked) => keep.run(`BANK_ONE.keep = {}; BANK_ONE.pick = ${picked ? "{ key: 'r' }" : 'null'}; bnoKeepHtml({ key: 'r', rule: ${JSON.stringify(rule)} }, true, 18000)`);
  assert.strictEqual(offer('learned', false), '', 'a rule answers it: none offered');
  assert.ok(offer('learned', true).includes('bno-keep'), 'the ledger changed: offered');
  assert.ok(offer(undefined, false).includes('bno-keep'), 'no rule yet: offered');

  /* ── 11: one form for money ── */
  const drawn = { console, esc: String, tx: (words) => words };
  drawn.window = drawn;
  vm.createContext(drawn);
  vm.runInContext(source('books-drawn.js'), drawn);
  const figures = drawn.CBDrawn.figures([{ key: 'debit', words: 'Debit', shown: 'A$5,430.00' }]);
  assert.ok(figures.includes('<b>A$5,430.00</b>'), 'no gap after the sign of the money: ' + figures);

  /* ── 13: the signed bank row ── */
  const tb = { console, window: null };
  tb.window = tb;
  Object.assign(tb, { esc: String, txf: (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => String(values[name])), CBViewDoor: { register: () => {} }, CBBankTbLine: { html: () => 'LOUD' } });
  vm.createContext(tb);
  vm.runInContext(source('books-tb-drawn.js').replace('  root.CBViewDoor.register', '  root.tagOf = bankTag;\n  root.CBViewDoor.register'), tb);
  const options = { codes: { at: 'BKS004-B01', open: 'BKS004-B02' }, day: (iso) => 'D' + iso, canSign: true };
  const signed = { account_id: 'x', code: '1500', state: 'earlier', status: 'reconciled', signed_to: '2026-11-27', period_to: '2026-11-27' };
  const quiet = tb.tagOf(signed, options);
  assert.ok(/class="bkd-signed" [^>]*data-day="2026-11-27">Signed off to D2026-11-27<\/button>/.test(quiet), 'one quiet line, itself the press: ' + quiet);
  assert.strictEqual(tb.tagOf(Object.assign({}, signed, { moved_minor: 500 }), options), 'LOUD', 'books moved since: said in full');
  assert.strictEqual(tb.tagOf(Object.assign({}, signed, { state: 'unexplained' }), options), 'LOUD', 'a difference stays loud');
  assert.strictEqual(tb.tagOf({ account_id: 'x', state: 'reconciled', open_lines: 2 }, options), 'LOUD', 'signed with exclusions is still said');

  /* ── 2: only an account asked for a statement is named as having none ── */
  const moves = { accounts: [{ code: '1500', name: 'Bank', statement_asked: true }, { code: '1130', name: 'Card and EFTPOS settlements', statement_asked: false }, { code: '1501', name: 'Savings' }, { code: '1520', name: 'Till card float' }] };
  const unread = { TRANSFERS_SCREEN: {}, moves, accounts: [], bkhClearingLedger: (one) => one.code === '1520' };
  vm.createContext(unread);
  vm.runInContext(source('bank-transfers-page.js').match(/^ *TRANSFERS_SCREEN\.unread = .*$/m)[0], unread);
  assert.deepStrictEqual(plain(unread.TRANSFERS_SCREEN.unread), ['Bank', 'Savings'], 'not the one never asked; an older server, which does not say, keeps its words');

  /* ── 16: a new ledger takes a name and a group the person gave ── */
  const add = { tx: (words) => words };
  add.root = add;
  vm.createContext(add);
  vm.runInContext(source('books-ledgers-add.js').match(/^ {2}function lacks\([\s\S]*?^ {2}\}/m)[0], add);
  assert.deepStrictEqual(plain([add.lacks('', ''), add.lacks('Tools', ''), add.lacks('', '1700'), add.lacks('Tools', '1700')]), ['Give it a name and a group.', 'Choose a group.', 'Give it a name.', '']);
  assert.ok(/var chosen = '';/.test(source('books-ledgers-add.js')), 'no group is chosen beforehand');

  /* ── 23: a refusal stands in the foot and its field is opened, marked and given the cursor ── */
  const inner = (name, fn) => (source(name).match(new RegExp('^ {2}function ' + fn + '\\([\\s\\S]*?^ {2}\\}', 'm')) || [''])[0];
  const marks = {}, fold = { open: false }, foot = { firstChild: 'cancel', put: [], insertBefore: (node, before) => { node.parentNode = foot; foot.put.push(before); } };
  const dialog = { querySelector: () => foot, querySelectorAll: () => [] };
  const field = { closest: () => fold, setAttribute: (key, value) => { marks[key] = value; }, focus: () => { marks.focused = true; } };
  const sheet = {};
  vm.createContext(sheet);
  vm.runInContext(inner('sheet-dialog.js', 'standInFoot'), sheet);
  const said = { parentNode: null, closest: () => dialog };
  sheet.standInFoot(said, field);
  sheet.standInFoot(said, null);
  assert.deepStrictEqual([foot.put, fold.open, marks], [['cancel'], true, { 'aria-invalid': 'true', focused: true }], 'moved once, above the buttons');

  /* ── 25: a dropdown inside a pane that scrolls is laid over the window ── */
  const panes = { root: { document: { body: null }, getComputedStyle: (node) => ({ overflowY: node.over }) } };
  vm.createContext(panes);
  vm.runInContext(inner('top-row.js', 'cutByAPane'), panes);
  const under = (over) => ({ parentNode: { nodeType: 1, over, parentNode: null, closest: () => null } });
  assert.deepStrictEqual([panes.cutByAPane(under('auto')), panes.cutByAPane(under('visible'))], [true, false]);

  /* ── 30: the drawn profit and loss asks for the day picked, with the year that day lies in (Australian year, from July) ── */
  const asked = [], painted = [];
  const pl = {
    bkToday: () => '2026-12-30', bkYearStart: () => 7, bkFyStartYear: (date) => (date.getMonth() + 1 >= 7 ? date.getFullYear() : date.getFullYear() - 1),
    bkTbDays: () => ['2026-12-30', '2026-06-30'], bkTbDayWords: (day) => 'End of ' + day, bkTbLineLoaded: async () => {}, bkTab: () => {}, BK: { tab: 'pl' },
    tx: (words) => words, txf: (words, values) => words.replace(/\{(\w+)\}/g, (_, name) => values[name]), bkDate: (day) => day, esc: String,
    bkMoney: String, bkProfitWord: () => 'Profit', bkProfitShown: (minor) => minor, bkRefused: (failure) => { throw failure; }, bkStmtCss: () => '',
    CBDrawn: { paint: (body, page) => painted.push(page), figures: (list, when) => when, downloadMenu: () => ({}), figure: String },
    CBViewDoor: { register: (name, paint) => { pl.paint = paint; } },
    api: async (name, request) => { asked.push(request.query); return { from: request.query.from || '2026-07-01', to: request.query.to || '2026-12-30', by_line: {}, total_income_minor: 0, total_expense_minor: 0, profit_minor: 0 }; }
  };
  vm.createContext(pl);
  vm.runInContext(source('books-pl-drawn.js'), pl);
  await pl.paint({}, {});
  assert.deepStrictEqual([plain(asked[0]), painted[0].figures], [{ preset: 'ytd', step: 0, compare: 'none' }, 'This year to date, up to today']);
  assert.strictEqual(painted[0].menus[0].testid, 'pld-day', 'the day choice stands first, as on the trial balance');
  painted[0].pick('day', '2026-06-30');
  await pl.paint({}, {});
  assert.deepStrictEqual(plain(asked[1]), { preset: 'custom', from: '2025-07-01', to: '2026-06-30', compare: 'none' });
  assert.strictEqual(painted[1].figures, '2025-07-01 to 2026-06-30');

  /* ── 33: a Bank rules or Transfers file never answers a missing engine with nothing; the try block says which of the three it is ── */
  const SILENT = /(!window\.CB\w+|!CB\w+\.\w+\b|typeof CB\w+ === 'undefined')[^\n]*return\s*(null|''|\[\]|;)/;
  const pages = fs.readdirSync(APP).filter((name) => /^(cap-bank-rules|cap-bank-written-rules|bank-transfers).*\.js$/.test(name));
  assert.ok(pages.length >= 8, pages.join());
  assert.deepStrictEqual(pages.filter((name) => source(name).split('\n').some((line) => SILENT.test(line))), [], 'returns nothing when an engine is missing');
  assert.ok(SILENT.test("if (!window.CBBankRuleTry || !x) return null;") && !SILENT.test("if (engine === 'lost') return broken();"), 'the guard sees the old shape');

  const heard = [], logged = [];
  const trial = {
    window: {}, WRITTEN: {}, tx: (words) => words, cblog: (level, text) => logged.push(level + ' ' + text), bkwWhen: () => ({ when: {} }), bkwDraft: () => null
  };
  vm.createContext(trial);
  vm.runInContext(source('cap-bank-rules-try.js'), trial);
  const state = () => plain(trial.bkwTryState());
  trial.window.CBLate = { isReady: () => false, ready: () => ({ then: () => heard.push('asked again') }) };
  assert.deepStrictEqual([state(), heard.length, logged.length], [{ words: 'Loading…' }, 2, 0], 'still coming: waited for, not reported');
  trial.window.CBLate = { isReady: () => true };
  assert.deepStrictEqual([state().lost, state().words], [true, 'Try this rule could not load. Reload the page.']);
  assert.strictEqual(logged.length, 2, 'each missing engine is reported once');
  Object.assign(trial.window, { CBBankRuleTry: {}, CBBankReconMatch: {} });
  trial.WRITTEN.line = { in: false };
  assert.deepStrictEqual(state(), { words: 'Write a condition first.' });

  /* ── 37: every press the Transfers page draws is named in its handler; a missing side posted elsewhere is found, a clearing ledger is no bank account ── */
  const transfers = source('bank-transfers-page.js');
  const drawnPresses = [...transfers.matchAll(/bxtButton\('[\w-]+', [^;]*?, '(bxt\w+)'/g)].map((hit) => hit[1]);
  const named = /const ways = \{([^}]*)\}/.exec(transfers)[1].split(',').map((word) => word.trim());
  assert.ok(drawnPresses.length >= 6, drawnPresses.join());
  assert.deepStrictEqual(drawnPresses.filter((press) => !named.includes(press)), [], 'a press that does nothing');
  const pair = require(path.join(APP, 'bank-transfers-pair.js'));
  const lineOf = (ref, out) => ({ ref, date: '2026-12-08', amount_minor: 25000, out, words: 'transfer' });
  const [half] = pair.rows({ currency: 'AUD', posted: ['b'], namedIn: (line) => (line.code === '1501' ? '1500' : ''), accounts: [{ code: '1500', lines: [lineOf('b', true)] }, { code: '1501', lines: [lineOf('a', false)] }] });
  assert.deepStrictEqual([half.state, pair.lacks(half), half.elsewhere && half.elsewhere.ref], ['one', '1500', 'b']);
  assert.ok(/!bkhClearingLedger\(mine\)/.test(transfers), 'a clearing ledger is not named as having no statement');
  console.log('walk-r12-1230: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
