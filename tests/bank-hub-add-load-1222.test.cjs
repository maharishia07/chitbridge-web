'use strict';
// COV-LOAD-9: bank-hub-tabs.js and bank-add-page.js, loaded under their REAL absolute paths (the run recorder credits only that),
// each answer worked by hand from the source. Map cells: area 16 web_module bank-hub-tabs, bank-add-page.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function world() {
  const log = { push: [], replace: [], paint: 0, focus: [], bad: [], quiet: [] };
  const box = { console };
  box.window = box;
  box.globalThis = box;
  box.addEventListener = () => {};
  box.bhnMonthLook = () => ({ tone: '', mark: '' }); /* bank-hub-next.js's one look, not loaded in this world */
  box.history = { state: null, pushState: (s, t, u) => log.push.push(u), replaceState: (s, t, u) => log.replace.push(u), back: () => { log.back = true; } };
  box.location = { hash: '' };
  box.document = { querySelector: (sel) => ({ disabled: false, focus: () => log.focus.push(sel) }), getElementById: () => null };
  box.tx = (s) => s;
  box.txn = (one, other, n, o) => String(Number(n) === 1 ? one : other).replace(/\{(\w+)\}/g, (m, k) => (k === 'count' ? n : (o || {})[k]));
  box.txf = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => o[k]);
  box.bkstE = esc;
  box.bkQuiet = (name) => log.quiet.push(name);
  box.bankStmtPaint = () => { log.paint += 1; };
  box.bkhMonthLong = (m) => 'M' + m;
  box.bkDate = (d) => 'D' + d;
  box.bkhStatementName = (from, to) => 'D' + from + ' – D' + to; /* FW3-02: the one name of a statement is its days */
  box.bkstFileBy = () => 'me';
  box.bankHomeMayAdd = () => true;
  box.bghPrimed = () => false;
  box.bghCountOf = (account, tab) => (tab === 'guessed' ? 5 : '');
  box.bhcNextOf = () => ({ tab: 'needs' });
  box.bhcToAnswer = () => 3; box.bhcOwed = () => 3;
  box.bhnKind = (row) => row.kind;
  box.bkhThisMonth = () => '2026-12'; /* cap-bank-home.js's one month of the shop's day, not loaded in this world */
  box.BKST = { data: null, fy: 2026, cur: 2026, mode: 'server', busy: false };
  box.BANK_HOME = { signed: {} };
  box.bkhAccountByCode = (code) => (code === 'A1' || code === 'B 1' ? { code, account_id: 'a1', name: 'Main' } : null);
  box.bkhWithKept = (code, rows) => rows; /* FW3-02: the kept-previous door (cap-bank-home.js); here no kept file */
  box.bkhCellOf = () => null;
  box.bkhReopenHtml = () => '';
  box.bkstAccountName = (a) => a.name || a.code;
  box.bhtBankState = () => box.BKST;
  box.peBad = (id, why) => log.bad.push(why);
  box.bankStoreState = { statements: [] };
  box.bkhSignedAdd = (account, latest) => { log.signed = [account.code, latest.account]; };
  vm.createContext(box);
  load(box, 'bank-address.js'); /* the one reader of the Bank's address, moved to its own file */
  return { box, log };
}
function load(box, name) {
  const full = path.join(ROOT, 'public', 'app', name);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
}
const peek = (box, expr) => JSON.parse(JSON.stringify(vm.runInContext(expr, box)));

// ---- bank-hub-tabs
{
  const { box, log } = world();
  load(box, 'bank-hub-tabs.js');
  box.bhtAutoRead = () => { log.auto = (log.auto || 0) + 1; };
  box.bankHubShow('A1', 'guessed', '2026-05');
  same(peek(box, 'BANK_HUB'), { acct: 'A1', tab: 'guessed', month: '2026-05' }, 'show sets the place');
  same(log.push, ['#bank/acct/A1/guessed/2026-05'], 'show pushes the address');
  assert.strictEqual(log.paint, 1);
  box.bankHubShow('A1', 'nonsense');
  assert.strictEqual(peek(box, 'BANK_HUB.tab'), 'statements', 'an unknown tab falls back to statements');
  assert.strictEqual(peek(box, 'BANK_HUB.month'), '', 'no month given: empty');
  box.bankHubTab('months');
  same(peek(box, 'BANK_HUB'), { acct: 'A1', tab: 'months', month: '' }, 'a tab click keeps the account, clears the month');
  box.history.pushState = () => { throw new Error('no history'); };
  box.bankHubShow('A1', 'all', '');
  same(log.quiet, ['bank-hub-history'], 'a failing pushState is only noted');

  box.location.hash = '#bank/acct/A1/months';
  box.bankHubBack();
  assert.strictEqual(peek(box, 'BANK_HUB.acct'), null, 'back clears the account');
  same(log.replace, ['#bank'], 'back rewrites the address when it was an account address');
  box.location.hash = '#bank/acct/B%201/months';
  const before = log.paint;
  box.bankHubRoute();
  same(peek(box, 'BANK_HUB'), { acct: 'B 1', tab: 'months', month: '' }, 'route decodes the account');
  assert.strictEqual(log.paint, before + 1, 'route paints');
  box.location.hash = '#bank';
  box.bankHubRoute();
  assert.strictEqual(peek(box, 'BANK_HUB.acct'), null, 'leaving the account address closes the hub');
  box.location.hash = '#bank/acct/ZZ/months';
  box.bankHubShow('A1', 'all', '');
  box.location.hash = '#bank/acct/ZZ/months';
  box.bankHubRoute();
  assert.strictEqual(peek(box, 'BANK_HUB.acct'), 'A1', 'an unknown account in the address changes nothing');
}
{
  /* 25 Dec step 14: after Keep it, a statement with no guess lands on Needs you, not on an empty Guessed tab */
  const { box, log } = world();
  load(box, 'bank-hub-tabs.js');
  box.bhtAutoRead = () => undefined;
  box.BKST.data = { files: [], older: 0 };
  let guessed = 0;
  box.bghCountOf = () => guessed;
  box.bhtAccount = () => ({ code: 'A1' });
  box.bankHubShow('A1', 'guessed', '');
  const painted = log.paint;
  box.bankHubNoGuess('A1');
  assert.strictEqual(peek(box, 'BANK_HUB.tab'), 'needs', 'no guess: Needs you');
  assert.strictEqual(log.replace[log.replace.length - 1], '#bank/acct/A1/needs');
  assert.strictEqual(log.paint, painted + 1);
  for (const [count, tab, why] of [[3, 'guessed', 'guesses stay on Guessed'], ['', 'guessed', 'lines not read: nothing is claimed'], [0, 'months', 'a person who moved on is left there']]) {
    box.bankHubShow('A1', tab, '');
    guessed = count;
    box.bankHubNoGuess('A1');
    assert.strictEqual(peek(box, 'BANK_HUB.tab'), tab, why);
  }
}
{
  const { box, log } = world();
  load(box, 'bank-hub-tabs.js');
  const account = { code: 'A1', account_id: 'a1', name: 'Main' };
  box.BKST.data = { files: [
    { id: 'f1', account_id: 'a1', period_from: '2026-04-01', period_to: '2026-04-30', name: 'apr.csv' },
    { id: 'f2', account_id: 'a2', period_from: '2026-03-01', period_to: '2026-03-31', name: 'other.csv' }
  ], older: 0 };
  box.bhcRows = () => [{ month: '2026-05', kind: 'none' }, { month: '2026-04', kind: 'signed' }];
  box.bankHubShow = () => {};
  vm.runInContext("BANK_HUB.acct='A1'; BANK_HUB.tab='needs'", box);
  const tabs = box.bhtTabsHtml(account);
  assert.ok(tabs.includes('Guessed (5)'), 'a known count shows');
  assert.ok(tabs.includes('Needs you (3)'), 'needs shows the owed count');
  assert.strictEqual(tabs.split('bht-next"').length - 1, 1, 'one next mark');
  assert.strictEqual(tabs.split('aria-selected="true"').length - 1, 1, 'one tab is on');
  assert.ok(tabs.includes('data-testid="bank-hub-tab-needs"'));
  const nextWas = box.bhcNextOf;
  box.bhcNextOf = () => ({ tab: 'needs', once: true });
  vm.runInContext("BANK_HUB.tab='statements'", box);
  assert.ok(!box.bhtTabsHtml(account).includes('Needs you ('), 'the title button says the count: the tab does not say it again');
  box.bhcNextOf = nextWas;
  vm.runInContext("BANK_HUB.tab='needs'", box);

  const rows = box.bhtStatementsHtml(account);
  assert.ok(rows.indexOf('bank-hub-gap-2026-05') > -1 && rows.indexOf('bank-hub-gap-2026-05') < rows.indexOf('bank-hub-file-f1'), 'the newer gap sorts above the older file');
  assert.ok(!rows.includes('bank-hub-file-f2'), 'another account file is left out');
  assert.ok(rows.includes('D2026-04-01 – D2026-04-30') && !rows.includes('apr.csv'), 'FW3-02: a statement is named by its days, never by the name it was uploaded under');
  assert.ok(rows.includes('No statement for M2026-05') && rows.includes('bank-hub-gap-add-2026-05') && rows.includes('bank-hub-undo-f1'));
  box.bankHomeMayAdd = () => false;
  const ro = box.bhtStatementsHtml(account);
  assert.ok(!ro.includes('gap-add') && !ro.includes('bank-hub-undo-'), 'a person who may not add sees no add or undo');
  box.BKST.data.files = [];
  box.bhcRows = () => [];
  assert.ok(box.bhtStatementsHtml(account).includes('No statement yet.'));

  box.BKST.data.older = 1;
  assert.ok(box.bhtOlderHtml(box.BKST.data).includes('1 statement is kept outside the months shown'));
  assert.ok(box.bhtOlderHtml(box.BKST.data).includes('Show older'), 'fy >= cur: older is back');
  box.BKST.data.older = 2;
  box.BKST.fy = 2025;
  const newer = box.bhtOlderHtml(box.BKST.data);
  assert.ok(newer.includes('2 statements are kept') && newer.includes('Show newer'));
  box.BKST.data.older = 0;
  assert.strictEqual(box.bhtOlderHtml(box.BKST.data), '');
  const asked = [];
  box.bankHomePickFy = (y) => asked.push(y);
  box.bankHubOlder();
  box.BKST.fy = 2026;
  box.bankHubOlder();
  same(asked, [2026, 2025], 'older steps forward from a past year, back from the newest');

  // months tab
  const kinds = { signed: 'Signed', statement: 'Not signed', none: 'No statement', check: 'Books changed after signing' };
  Object.keys(kinds).forEach((k) => {
    const html = box.bhtMonthRow(account, { month: '2026-04', kind: k });
    assert.ok(html.includes(kinds[k]), k + ' word');
    assert.strictEqual(html.includes('class="bht-row gap"'), k === 'none' || k === 'check', k + ' gap class');
  });
  assert.strictEqual(box.bhtMonthRow(account, { month: '2026-04', kind: 'x' }), '', 'an unknown kind draws nothing');
  vm.runInContext("BANK_HUB.month='2026-04'", box);
  assert.ok(box.bhtMonthRow(account, { month: '2026-04', kind: 'signed' }).includes('aria-current="true"'));
  box.bhcRows = () => [];
  assert.ok(vm.runInContext('bhtMonthsHtml', box)(account).includes('No months to show yet.'));
  box.BANK_HOME.signed.a1 = [1];
  assert.ok(vm.runInContext('bhtMonthsHtml', box)(account).includes('bank-hub-recon-download'), 'a signed month offers the download');

  // page
  box.bkhAccountByCode = () => null;
  assert.strictEqual(box.bankHubPageHtml(), '', 'no account: no page');
  const host = { style: { display: 'none' }, innerHTML: '' };
  assert.strictEqual(box.bankHubDrawn(host), false);
  box.bankAddDrawn = () => true;
  assert.strictEqual(box.bankHubDrawn(host), true, 'the add page takes over when it draws');
  assert.strictEqual(host.innerHTML, '');
  void log;
}
{
  const { box, log } = world();
  load(box, 'bank-hub-tabs.js');
  const account = { code: 'A1', account_id: 'a1' };
  box.BKST.data = { files: [{ id: 'f1', account_id: 'a1' }] };
  vm.runInContext("BANK_HUB.acct='A1'; BANK_HUB.tab='needs'", box);
  box.bghReadFile = (file, acc) => { log.read = [file.id, acc.code]; return Promise.reject(new Error('x')); };
  box.bhtAutoRead();
  same(log.read, ['f1', 'A1'], 'auto-read reads the newest file once');
  log.read = null;
  box.bhtAutoRead();
  assert.strictEqual(log.read, null, 'tried once only');
  const slot = { innerHTML: 'old' };
  box.document.getElementById = () => slot;
  assert.ok(box.bhtPrimaryHtml(account).includes('bank-hub-lines-open'), 'an unread lines tab offers Read the lines');
  box.bhcNextOf = () => ({ done: true, tab: 'x', go: true, words: 'w' });
  box.bghPrimed = () => true;
  assert.strictEqual(box.bhtPrimaryHtml(account), '', 'done: no primary button');
  box.bhtPrimaryPaint();
  assert.strictEqual(slot.innerHTML, '', 'paint writes the slot');
  box.BKST.data = { files: [] };
  assert.ok(box.bhtLinesHtml(account).includes('No statement yet, so no lines.'));
  box.bankStoreState.statements = [{ account: 'A1' }];
  box.bhtSignedNow();
  same(log.signed, ['A1', 'A1'], 'a fresh signed statement is added to the hub log');
  const paints = log.paint;
  box.bhtSignedNow();
  assert.strictEqual(log.paint, paints, 'seen once, not again');
}

// ---- bank-add-page
{
  const { box, log } = world();
  load(box, 'bank-add-page.js');
  const BA = () => peek(box, 'BANK_ADD');
  box.BANK_HUB = { acct: 'A1' };
  box.bankAddOpen();
  assert.strictEqual(BA().on, true);
  same(log.push, ['#bank/add'], 'open pushes the add address');
  same(log.focus, ['#bka_file'], 'focus goes to the file box');
  box.bankHomeMayAdd = () => false;
  box.bankAddOpen();
  assert.strictEqual(log.push.length, 1, 'a person who may not add cannot open it');

  box.bankHomeMayAdd = () => true;
  box.location.hash = '#bank/add';
  vm.runInContext('BANK_ADD.on=false', box);
  box.bankAddRoute();
  assert.strictEqual(BA().on, true, 'the address opens the page');
  const n = log.paint;
  box.bankAddRoute();
  assert.strictEqual(log.paint, n, 'already there: nothing');
  box.location.hash = '#bank';
  box.bankAddRoute();
  assert.strictEqual(BA().on, false, 'leaving the address closes it');

  box.history.state = { bkadd: 1 };
  box.bankAddLeave();
  assert.strictEqual(log.back, true, 'leave steps back when we pushed the page');
  box.history.state = null;
  box.location.hash = '#bank/add';
  vm.runInContext('BANK_ADD.on=true', box);
  box.bankAddLeave();
  assert.strictEqual(BA().on, false);
  assert.ok(log.replace.includes('#bank'));

  // steps and pages
  vm.runInContext("BANK_ADD.step=2", box);
  const steps = box.bkaStepsHtml();
  assert.ok(steps.includes('<li class="done" data-testid="bank-add-step-1">'), 'step 1 done');
  assert.strictEqual(steps.split('aria-current="step"').length - 1, 1);
}
{
  const { box, log } = world();
  box.CBBankWords = { say: (k) => k };
  load(box, 'bank-add-page.js');
  load(box, 'cap-bank-rules-said.js');
  const run = (expr) => vm.runInContext(expr, box);
  run("BANK_ADD.step=2; BANK_ADD.options=[]; BANK_ADD.file={name:'a.csv'}; BANK_ADD.parsed={lines:[1,2,3]}");
  assert.ok(run('bkaAccountHtml()').includes('There is no bank account to keep this for yet.'));
  run("BANK_ADD.options=[{code:'A1',name:'Main'}]");
  box.peSel = (id, opts) => '<sel>' + JSON.stringify(opts) + '</sel>';
  const pick = run('bkaAccountHtml()');
  assert.ok(pick.includes('a.csv · 3 lines') && pick.includes('Which account is this?') && pick.includes('"A1","Main"'));
  assert.ok(run('bkaFileHtml()').includes('Drop your bank statement here'));

  // keep words
  assert.strictEqual(run('bkaKeptWords(null, "")'), 'Kept.');
  assert.strictEqual(run("bkaKeptWords({file:{period_to:'2026-04-30'}}, '')"), 'Kept: M2026-04 statement.');
  assert.strictEqual(run("bkaKeptWords({file:{period_to:'2026-04-30'}}, '2026-05-01')"), 'Kept: M2026-04 statement (before your books start).');
  assert.strictEqual(run("bkaKeptWords({file:{period_to:'2026-06-30'}}, '2026-05-01')"), 'Kept: M2026-06 statement.', 'on or after the start: plain');
  assert.strictEqual(run("bkaKeptWords({file:{period_to:'bad'}}, '')"), 'Kept.');

  // item rows
  const rows = (items, known) => box.bkaItemRows(items, known);
  same(rows([], true).map((r) => r.words), ['Opens where your books are.', 'No gap, no overlap with the files kept.']);
  same(rows([], false).map((r) => r.words), ['No gap, no overlap with the files kept.'], 'opening unknown: no opening line');
  same(rows([{ code: 'opening_not_books', level: 'warn', why: 'W' }, { code: 'period_gap', level: 'warn', why: 'G' }], true), [{ good: false, words: 'W' }, { good: false, words: 'G' }], 'named codes replace the good lines');
  same(rows([{ code: 'note', level: 'info', why: 'I' }], false).map((r) => r.good), [true], 'an info item is not shown');

  // check input
  box.bhdHeld = () => '1234';
  box.bkstCurrency = () => 'AUD';
  box.bkToday = () => '2026-12-22';
  box.BANK_HOME.signed.a1 = ['s1'];
  const input = box.bkaCheckInput({ account: 'acc', opening_minor: 100, closing_minor: 250, lines: [1] }, 'A1', { from: '2026-04-01', to: '2026-04-30' }, 100);
  same(input.statement, { account: 'acc', from: '2026-04-01', to: '2026-04-30', opening_minor: 100, closing_minor: 250, currency: 'AUD' });
  same(input.accounts, [{ id: 'A1', name: 'Main', number: '****1234' }], 'held digits masked');
  same([input.chosen_account_id, input.books.opening_minor, input.log.statements, input.today], ['A1', 100, ['s1'], '2026-12-22']);
  box.bkhAccountByCode = () => null;
  box.bhdHeld = () => '';
  const bare = box.bkaCheckInput({ lines: [] }, 'Z', { from: 'a', to: 'b' }, null);
  same([bare.accounts[0].name, bare.accounts[0].number], [null, null], 'unknown account: no name, no number');

  // check outcome
  box.bkstPeriod = () => ({ from: '2026-04-01', to: '2026-04-30' });
  box.bhdBooksAt = async () => 100;
  box.CBBankStatementCheck = { check: () => ({ ok: true, items: [], verdict: 'keep' }) };
  box.bankAddCheck({ lines: [1, 2], opening_minor: 100 }, 'A1').then((out) => {
    assert.strictEqual(out.refused, false);
    assert.strictEqual(out.rows[0].words, 'Read: 2 lines, D2026-04-01 to D2026-04-30.');
    assert.strictEqual(out.rows.length, 3, 'read + opens + no overlap');
    box.CBBankStatementCheck = { check: () => ({ ok: false, why: 'Nope' }) };
    return box.bankAddCheck({ lines: [] }, 'A1');
  }).then((out) => {
    assert.strictEqual(out.refused, true);
    assert.strictEqual(out.rows[1].words, 'Nope');
    box.CBBankStatementCheck = { check: () => { throw new Error('x'); } };
    return box.bankAddCheck({ lines: [] }, 'A1');
  }).then((out) => {
    assert.strictEqual(out.rows[1].words, 'This file could not be checked.');
    same(log.quiet, ['bank-add-check']);
    box.CBBankStatementCheck = { check: () => ({ ok: true, verdict: 'refuse', items: [] }) };
    return box.bankAddCheck({ lines: [] }, 'A1');
  }).then((out) => {
    assert.strictEqual(out.refused, true, 'a refuse verdict refuses');
    // checks page: the keep button is hidden when refused
    run("BANK_ADD.step=3; BANK_ADD.code='A1'; BANK_ADD.check={rows:[{good:true,words:'ok'},{good:false,words:'bad'}],refused:true}");
    box.bkstBanks = () => [{ code: 'A1', name: 'Main' }];
    let html = run('bkaChecksHtml()');
    assert.ok(html.includes('This file cannot be kept.') && !html.includes('bank-add-keep') && html.includes('bank-add-check-warn') && html.includes('bank-add-check-ok'));
    run("BANK_ADD.check.refused=false; BANK_ADD.how=function(n){return 'Found '+n}");
    html = run('bkaChecksHtml()');
    assert.ok(html.includes('The file looks right for Main. Keep it?') && html.includes('bank-add-keep') && html.includes('Found Main'));
    // done and the reset / leave buttons
    run("BANK_ADD.kept={file:{period_to:'2026-04-30'}}; BANK_ADD.step=4");
    box.BKST.data = { books_start: '' };
    assert.ok(run('bkaDoneHtml()').includes('Kept: M2026-04 statement.'));
    let shown = null;
    box.bankHubShow = (c, t, m) => { shown = [c, t, m]; };
    box.bankAddDone();
    same(shown, ['A1', 'guessed', ''], 'done opens the guesses tab');
    run("BANK_ADD.step=3; BANK_ADD.code='A1'");
    box.bankAddNotThis();
    same(run('[BANK_ADD.step, BANK_ADD.code]'), [1, ''], 'not this file starts over');
    let just = 0;
    box.bankStmtJustRead = () => { just += 1; };
    box.bankAddJustRead();
    assert.strictEqual(just, 1);
    assert.ok(log.replace.includes('#bank'));
    // page shell
    run("BANK_ADD.busy=true; BANK_ADD.step=1");
    assert.ok(box.bankAddPageHtml().includes('bank-add-wait'), 'busy before the checks: the wait card');
    run("BANK_ADD.busy=false");
    const page = box.bankAddPageHtml();
    assert.ok(page.includes('data-testid="bank-add-page"') && page.includes('bank-add-file-step') && page.includes('bank-stmts-out'));
    // drawn
    const host = { style: { display: 'none' }, innerHTML: '' };
    run('BANK_ADD.on=false');
    assert.strictEqual(box.bankAddDrawn(host), false, 'off: not drawn');
    run('BANK_ADD.on=true');
    assert.strictEqual(box.bankAddDrawn(host), true);
    assert.ok(host.innerHTML.includes('bank-add-page'));
    box.BKST.mode = 'local';
    assert.strictEqual(box.bankAddDrawn(host), false, 'only on a server book');
    assert.strictEqual(run('BANK_ADD.on'), false);
    // drop and pick
    let chosen = null;
    box.bankAddChoose = (f) => { chosen = f; };
    box.bankAddDrop({ preventDefault() {}, dataTransfer: { files: ['F'] } });
    assert.strictEqual(chosen, 'F');
    box.bankAddDrop({ preventDefault() {} });
    assert.strictEqual(chosen, undefined, 'no files: nothing chosen');
    box.bkstEl = () => ({ value: '' });
    return box.bankAddPick();
  }).then(() => {
    same(log.bad, ['Choose the account.'], 'pick without an account asks for one');
    // FW3-GAP-ENGINE-1: the engine names a gap, the books' lines in it are read, and the engine is asked again with them
    box.bkstPeriod = () => ({ from: '2026-12-02', to: '2026-12-31' });
    const gapWarn = { code: 'period_gap', level: 'warn', why: '13 days between ... are not reconciled.', from: '2026-11-18', to: '2026-12-02' };
    const gapInfo = { code: 'period_gap', level: 'info', why: 'No bank lines between 18 Nov 2026 and 2 Dec 2026.' };
    const asked = [];
    box.CBBankStatementCheck = { check: (input) => { asked.push(input.gap_lines); return { ok: true, verdict: 'go', items: [input.gap_lines && !input.gap_lines.length ? gapInfo : gapWarn] }; } };
    box.bhdGapLines = async (code, gap) => { asked.push([code, gap.from, gap.to]); return []; };
    return box.bankAddCheck({ lines: [] }, 'A1').then((out) => {
      same(asked, [undefined, ['A1', '2026-11-18', '2026-12-02'], []], 'the first check names the gap, the lines are read between its two days, the second check is handed them');
      same(out.rows.map((r) => [r.good, r.words]), [[true, 'Read: 0 lines, D2026-12-02 to D2026-12-31.'], [true, 'No bank lines between 18 Nov 2026 and 2 Dec 2026.']], 'no lines in the gap: a good line in the engine\'s words, never a stop');
      asked.length = 0;
      box.bhdGapLines = async () => null;
      return box.bankAddCheck({ lines: [] }, 'A1');
    }).then((out) => {
      same(asked, [undefined], 'a gap that could not be read: no second check, the warning stays');
      assert.strictEqual(out.rows[1].good, false);
      assert.ok(out.rows[1].words.includes('13 days between'));
      assert.strictEqual(out.refused, false, 'a warning never refuses');
      same(box.bkaItemRows([gapInfo], false).map((r) => r.words), [gapInfo.why], 'an info gap is one good line');
      same(box.bkaItemRows([gapWarn], false).map((r) => r.good), [false], 'a warned gap is one bad line and no tick');
      console.log('bank-hub-add-load-1222: ok');
    });
  }).catch((failure) => { console.error(failure); process.exitCode = 1; });
}
