'use strict';
// COV-LOAD-10: accounts-page-globals.js, accounts-page-chrome.js, accounts-page-views.js (with states and start stood in by stubs) loaded
// in the page's own order under their REAL absolute paths; answers worked by hand.
// Map cells: area 14 web_module accounts-page-globals, accounts-page-chrome, accounts-page-views.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const log = { frame: [], here: [], toast: [], quiet: [], push: [], replace: [], screen: [], kural: [], tab: [], href: [], paintTodo: 0, api: [], called: [] };
const els = {};
function element(id) {
  const el = { id, attrs: {}, classes: new Set(), innerHTML: '', textContent: '', hidden: false, open: false, handlers: {}, dataset: {}, style: {}, calls: [], title: '',
    addEventListener(type, fn) { this.handlers[type] = fn; }, setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; }, removeAttribute(k) { delete this.attrs[k]; }, hasAttribute(k) { return k in this.attrs; },
    querySelectorAll() { return this.found || []; }, remove() { this.calls.push('remove'); }, after() {},
    showModal() { this.open = true; }, close() { this.calls.push('close'); this.open = false; },
    classList: { toggle(name, force) { const on = force === undefined ? !el.classes.has(name) : !!force; if (on) el.classes.add(name); else el.classes.delete(name); return on; }, contains: (name) => el.classes.has(name) } };
  return el;
}
const $ = (id) => (els[id] = els[id] || element(id));
const bodyClasses = new Set();
const mq = { matches: false, addEventListener() {} };
const store = {};
const box = { console, innerHeight: 900, innerWidth: 1200, CB_API: 'https://api.test' };
box.window = box;
box.globalThis = box;
box.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
box.matchMedia = () => mq;
box.document = { getElementById: $, querySelector: (sel) => box.qs && box.qs[sel] || null, createElement: () => element('new'),
  body: { classList: { toggle(n, f) { const on = f === undefined ? !bodyClasses.has(n) : !!f; if (on) bodyClasses.add(n); else bodyClasses.delete(n); return on; }, contains: (n) => bodyClasses.has(n), remove: (...ns) => ns.forEach((n) => bodyClasses.delete(n)) } } };
box.location = { hash: '', search: '', set href(v) { log.href.push(v); } };
box.history = { pushState: (a, b, c) => log.push.push(c), replaceState: (a, b, c) => log.replace.push(c) };
box.MutationObserver = class { constructor(cb) { box.observed = cb; } observe() {} };
box.tx = (s) => s;
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
box.toast = (m) => log.toast.push(m);
box.cbQuiet = (w) => log.quiet.push(w);
box.CB_HOMES = { suppliers: '/suppliers.html' };
box.chitPageHref = (id) => '/chit#' + id;
box.CBConfirm = function marker() {};
box.CBSheetPop = { set: () => {} };
box.CBScreenId = { current: () => null, here: (a, b) => log.here.push([a, b]) };
box.CBKural = { set: (k) => log.kural.push(k) };
box.CBFrame = { mount: (o) => { log.frame.push(o); return { session: { token: 'tk' }, token: 'tk' }; } };
box.CBUnsaved = { leave: (fn) => fn() };
box.CBTaxReg = { read: () => Promise.resolve(), known: () => box.taxKnown };
box.taxKnown = true;
box.acting = null;
box.firm = false;
box.CBBooksActing = { current: () => box.acting, isFirm: () => box.firm, setScreen: (l) => log.screen.push(l), firstTab: () => 'todo' };
box.viewOnlyLogin = () => !!box.viewOnly;
box.viewOnlyMoneyWhy = () => 'View only money';
box.BK = { tab: 'todo' };
box.CBOnePerson = { who: (s) => (s ? { ent: 'e1' } : null) };
['ovView', 'accBills', 'peStockView', 'bankView'].forEach((n) => { box[n] = (body) => { log.called.push(n); return body; }; });
box.bkDues = (b, side) => log.called.push('dues:' + side);
box.bkTab = (v, flag) => log.tab.push([v, flag]);
box.bankTodoRows = (list, cb) => { log.addBank = cb; };
box.wordBankUnexplained = () => {};
box.todoNoneHtml = (on) => '<none on=' + on + '>';
box.scrErr = (e, what, retry) => 'ERR ' + what + ' ' + retry;
box.api = async (name) => { log.api.push(name); if (box.todoFails) throw box.todoFails; return box.todoReply; };
box.offCardChecked = (a, pressed) => log.called.push('offCard:' + pressed);
box.navTo = undefined;
vm.createContext(box);
for (const name of ['accounts-page-globals.js', 'accounts-page-chrome.js', 'accounts-page-views.js']) {
  const full = path.join(ROOT, 'public', 'app', name);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
}
const run = (expr) => vm.runInContext(expr, box);

(async () => {
  // globals
  assert.strictEqual(run('CFG.API_BASE'), 'https://api.test');
  same(run('[UI.vp, UI.lw]'), ['lap', 340]);
  let signedOutWith = null;
  box.signedOut = (why) => { signedOutWith = why; };
  box.cbSessionEndedWords = () => 'Your session ended. Please sign in again.'; /* core.js, which this stand does not load */
  box.go();
  assert.strictEqual(signedOutWith, 'Your session ended. Please sign in again.', 'a 401 reaches the sign-in card');

  // menu data and hash words
  assert.ok(run('MENU_VIEWS.length') > 20 && run("MENU_VIEWS.some((v) => v[0] === 'daybook')"));
  same(run("NAV_GROUPS.map((g) => g[0])"), ['', 'Bank', 'Accounts', 'Outstandings', 'Period end', '', 'Setup', 'Utilities']); /* 29 Dec: the drawn menu */
  same(run('NAV_GROUPS[5][1]'), ['overview', 'risk']); /* 27 Dec: the two pages about the business, with no heading; 29 Dec: before Setup and Utilities */
  box.location.hash = '#/bas/x';
  assert.strictEqual(run('hashPageOf')(), 'gstclose', 'bas is the tax close view');
  box.location.hash = '#daybook';
  assert.strictEqual(run('hashPageOf')(), 'daybook');
  box.location.hash = '';
  assert.strictEqual(run('hashPageOf')(), '');
  run("SESSION.role = 'entity'");
  assert.strictEqual(run('isOwner()'), true);
  assert.strictEqual(box.packTaxWord({ words: { taxName: 'GST' } }), 'GST');
  assert.strictEqual(box.packTaxWord({ tax: { scheme: 'VAT' } }), 'VAT');
  assert.strictEqual(box.packTaxWord(null), '');
  assert.strictEqual(box.returnWordNow(), '', 'no return word known');
  box.packWord = (k) => (k === 'returnName' ? 'BAS' : '');
  assert.strictEqual(box.returnWordNow(), 'BAS');
  box.taxCloseWord();
  assert.strictEqual(run("MENU_VIEWS.find((v) => v[0] === 'gstclose')[1]"), 'BAS', 'the menu names the shop own return');

  // folding and what shows
  assert.strictEqual(box.navGroupShut('', ['a'], 'x', {}), false, 'the first group has no head, never shut');
  assert.strictEqual(box.navGroupShut('Books', ['daybook'], 'daybook', { Books: true }), false, 'the active group stays open');
  assert.strictEqual(box.navGroupShut('Books', ['tb'], 'daybook', { Books: true }), true);
  assert.strictEqual(box.navGroupShut('Books', ['tb'], 'daybook', { Books: false }), false);
  box.innerHeight = 700;
  assert.strictEqual(box.navGroupShut('Setup', ['packs'], 'daybook', {}), true, 'a short window folds the groups');
  assert.strictEqual(box.navGroupShut('Bank', ['bank'], 'todo', {}), false, 'but Bank stays open from a page in no group: Bank must show (27 Dec)');
  assert.strictEqual(box.navGroupShut('Bank', ['bank'], 'daybook', {}), true, 'from a page in a group, that group is the one open (29 Dec: Bank has its own)');
  box.innerWidth = 700;
  assert.strictEqual(box.navGroupShut('Bank', ['bank'], 'daybook', {}), false, 'but not on a narrow one');
  box.innerHeight = 900; box.innerWidth = 1200;
  same(box.navIdsShown(['dues', 'bills', 'gstclose'], 'bills', true), ['bills', 'gstclose']);
  box.taxKnown = false;
  same(box.navIdsShown(['dues', 'gstclose'], 'bills', false), ['dues'], 'a shop with no tax registration loses the tax close entry');
  same(box.navIdsShown(['gstclose'], 'gstclose', false), ['gstclose'], 'unless it is the open view');
  assert.strictEqual(box.taxNavHid('bills'), true);
  box.taxKnown = true;
  same(run('navFolded')(), {}, 'nothing stored: no folds');
  store.cb_acc_navfold = '{bad';
  same(run('navFolded')(), {});
  assert.ok(log.quiet.includes('accounts: an optional step failed, the default applies'));

  // painting the menu
  delete store.cb_acc_navfold;
  box.navPaint('daybook');
  const nav = $('nav').innerHTML;
  assert.ok(nav.includes('data-testid="acc-nav-daybook"') && nav.includes('aria-current="page"') && nav.split('aria-current="page"').length === 2 && nav.includes('data-testid="acc-grp-period-end"'));
  assert.ok(!nav.includes('nav-grey') && nav.includes('aria-expanded="true"'), 'nothing greyed, groups open');
  store.cb_acc_navfold = JSON.stringify({ Setup: true });
  box.navPaint('daybook');
  assert.ok($('nav').innerHTML.includes('<div class="nav-sec shut"><button') && $('nav').innerHTML.includes('aria-expanded="false"'), 'a stored fold shuts the Setup group');
  delete store.cb_acc_navfold;
  box.viewOnly = true;
  assert.strictEqual(run('shutWhy')('overview'), 'View only money');
  assert.strictEqual(run('shutWhy')('delegate'), 'Only the owner can open this.');
  assert.strictEqual(run('shutWhy')('todo'), '');
  box.navPaint('todo');
  assert.ok($('nav').innerHTML.includes('nav-grey') && $('nav').innerHTML.includes('aria-disabled="true"'), 'a view-only login sees money views greyed');
  box.acting = { store: 's' };
  assert.strictEqual(run('shutWhy')('overview'), '', 'a firm seat is decided by its grant');
  box.acting = null; box.viewOnly = false;

  // clicks on the menu
  const click = (n, extra) => $(n).handlers.click(Object.assign({ target: { closest: () => null } }, extra));
  box.qs = { '#nav .nav-btn.active': { dataset: { view: 'daybook' } } };
  const group = { dataset: { grp: 'Books' }, getAttribute: () => 'true' };
  click('nav', { target: { closest: (s) => (s === '.nav-grp' ? group : null) } });
  assert.strictEqual(store.cb_acc_navfold, '{"Books":true}', 'an open group is shut and remembered');
  const greyed = { dataset: { view: 'tb' }, getAttribute: () => 'true' };
  click('nav', { target: { closest: (s) => (s === '.nav-btn' ? greyed : null) } });
  assert.strictEqual(log.screen.length, 0, 'a greyed entry opens nothing');
  const open = { dataset: { view: 'tb' }, getAttribute: () => 'false' };
  click('nav', { target: { closest: (s) => (s === '.nav-btn' ? open : null) } });
  assert.strictEqual($('title').textContent, 'Trial balance', 'an entry opens its view (not yet on: the frame)');
  click('nav');
  box.localStorage.setItem = () => { throw new Error('x'); };
  click('nav', { target: { closest: (s) => (s === '.nav-grp' ? group : null) } });
  assert.ok(log.quiet.includes('accounts: the folded-menu choice was not kept'));
  box.localStorage.setItem = (k, v) => { store[k] = v; };

  // the side rail
  mq.matches = false;
  $('toggleNav').handlers.click();
  same([$('side').classes.has('collapsed'), $('toggleNav').attrs['aria-label']], [true, 'Expand sidebar']);
  bodyClasses.add('lg-on');
  mq.matches = true;
  $('toggleNav').handlers.click();
  same([bodyClasses.has('lg-names'), $('toggleNav').attrs['aria-expanded'], $('toggleNav').title], [true, 'true', 'Collapse sidebar'], 'on Ledgers the toggle shows the names');
  box.lgNamesToggle(false);
  same([bodyClasses.has('lg-names'), $('toggleNav').title], [false, 'Expand sidebar']);
  bodyClasses.delete('lg-on'); mq.matches = false;
  mq.matches = true; box.railFit();
  same([$('side').classes.has('collapsed'), $('toggleNav').attrs['aria-expanded']], [true, 'false']);

  // frame, session, links, sheet
  box.whoPaint();
  same([log.frame.length, log.frame[0].app, log.frame[0].deepLink, log.here.slice(-1)[0]], [1, 'accounts', true, ['accounts', undefined]]);
  store.cb_sess = '{bad';
  assert.strictEqual(box.session(), null);
  store.cb_sess = JSON.stringify({ token: 'tk' });
  same(box.session(), { token: 'tk' });
  assert.ok(typeof run('session') === 'function');
  box.navTo = undefined;
  const sheet = $('acc_sheet');
  box.modal('<p>x</p>', true, { pop: 'P' });
  assert.ok(sheet.classes.has('wide') && sheet.innerHTML.endsWith('✕</button><p>x</p>') && sheet.open);
  box.closeModal();
  assert.deepStrictEqual([sheet.innerHTML, sheet.calls.includes('close')], ['', true]);
  sheet.innerHTML = 'k';
  sheet.handlers.close();
  assert.strictEqual(sheet.innerHTML, '', 'however the dialog closed, it is emptied');
  let prevented = 0;
  sheet.handlers.cancel({ preventDefault: () => { prevented += 1; } });
  assert.strictEqual(prevented, 1);
  sheet.innerHTML = 'k';
  sheet.handlers.click({ target: {}, currentTarget: sheet });
  assert.strictEqual(sheet.innerHTML, 'k');
  sheet.handlers.click({ target: sheet, currentTarget: sheet });
  assert.strictEqual(sheet.innerHTML, '');

  // chrome(view)
  bodyClasses.add('lg-sel');
  box.chrome('daybook');
  same([$('title').textContent, bodyClasses.has('lg-on'), bodyClasses.has('lg-sel'), log.kural.slice(-1)[0], log.here.slice(-1)[0], log.screen.slice(-1)[0], log.replace.slice(-1)[0]], ['Day book', false, false, 'daybook', ['accounts', 'daybook'], 'Day book', '#daybook']);
  box.chrome('ledgers');
  same([$('title').textContent, bodyClasses.has('lg-on'), log.kural.slice(-1)[0]], ['Ledgers', true, 'accounts'], 'Ledgers keeps its own heading and turns the ledger layout on');
  sheet.calls.length = 0;
  box.chrome('nonsense');
  assert.strictEqual($('title').textContent, 'To do', 'an unknown view falls back to the first');
  assert.ok(sheet.calls.includes('close'), 'a sheet closes when the view moves');
  box.location.hash = '#todo';
  box.firm = true;
  box.chrome('bank');
  assert.strictEqual(log.push.slice(-1)[0], '#bank', 'a firm seat moving to another view keeps Back');
  box.firm = false;
  box.CBBooksActing.setScreen = () => { throw new Error('x'); };
  box.chrome('tb');
  assert.ok(log.quiet.includes('accounts: the address was not kept'));
  box.CBBooksActing.setScreen = (l) => log.screen.push(l);
  box.seatTabsPaint('tb');
  box.BK.onTab('pl');
  assert.strictEqual($('title').textContent, 'Profit and loss');
  box.BK.onLedger(true);
  assert.strictEqual(bodyClasses.has('lg-sel'), true);
  box.BK.onLedger(false);
  assert.strictEqual(bodyClasses.has('lg-sel'), false);

  // jumping, views
  box.BK.noticeTarget.supplier();
  assert.strictEqual(log.href.slice(-1)[0], '/suppliers.html');
  box.BK.noticeTarget.accept();
  same([run('ACCOUNTS_PAGE.billTab'), run('ACCOUNTS_PAGE.billPicked')], ['B-2100', true]);
  run('ON = true');
  box.show('bills');
  assert.ok($('content').innerHTML.includes('data-testid="bk-body"'));
  same(log.tab.slice(-1)[0], ['bills', true], 'an open book draws the view');
  const body = { isConnected: true };
  box.BK.views.todo = (b) => log.called.push('todo');
  box.BK.views.overview(body);
  box.BK.views.receivables(body);
  box.BK.views.payables(body);
  box.BK.views.bills(body);
  box.BK.views.closingstock(body);
  same(log.called.slice(-5), ['ovView', 'dues:rcv', 'dues:pay', 'accBills', 'peStockView'], 'each name reaches its view');
  let ready;
  box.CBLate = { isReady: () => false, ready: () => new Promise((r) => { ready = r; }) };
  const before = log.called.length;
  box.BK.views.overview(body);
  box.BK.tab = 'overview';
  assert.strictEqual(log.called.length, before, 'waiting for the late scripts: nothing yet');
  ready();
  await tick();
  assert.strictEqual(log.called.length, before + 1, 'painted once they are in, if still on it');
  box.CBLate = undefined;
  run('ON = false');
  box.show('daybook');
  assert.strictEqual($('title').textContent, 'Day book', 'books not on yet: the frame only');
  run('ON = true');
  $('content').handlers.click({ target: { closest: () => ({ dataset: { code: 'B-2200' } }) } });
  same([run('ACCOUNTS_PAGE.billTab'), log.tab.slice(-1)[0]], ['B-2200', ['bills', true]]);
  $('content').handlers.click({ target: { closest: () => null } });

  // the To do list
  same([box.todoTab('periods'), box.todoTab('daybook'), box.todoTab('zzz')], ['lock', 'daybook', null]);
  assert.strictEqual(run('todoOff')({ status: 503 }) && run('todoOff')({ migrated: false }) && run('todoOff')({ available: false }) && !run('todoOff')({}) && !run('todoOff')(null), true);
  assert.ok(box.todoButton({ kind: 'k', action: {} }, 0, false) === '' && box.todoButton({ kind: 'k', action: { screen: 'bank' } }, 2, true).includes(' disabled'));
  assert.ok(box.todoButton({ kind: 'k', action: { label: 'Go <x>' } }, 1, false).includes('data-i="1">Go &lt;x>'));
  const rowHtml = box.todoRow({ kind: 'return_due', count: '3', words: 'File it', action: { screen: 'gst' } }, 0);
  assert.ok(rowHtml.includes('🗓') && rowHtml.includes('>3</span>') && rowHtml.includes('File it') && rowHtml.includes('todo-go'));
  const off = box.todoRow({ kind: 'bank', words: 'x', status: 503 }, 1);
  assert.ok(off.includes('⏳') && off.includes('Starts after an update') && off.includes('todo-row off'));
  box.todoReply = { items: [{ kind: 'bills', count: 2, words: 'Two bills', action: { screen: 'bills', label: 'Open bills' } }] };
  const host = { innerHTML: '', isConnected: true, querySelector: () => null, querySelectorAll: () => [btn] };
  const btn = { getAttribute: () => '0' };
  run('ACCOUNTS_PAGE.gen = 5');
  await box.accTodo(host);
  assert.ok(host.innerHTML.includes('data-testid="todo-list"') && host.innerHTML.includes('Two bills'));
  btn.onclick();
  same(log.tab.slice(-1)[0], ['bills', true], 'the row button opens its view');
  box.todoReply = [];
  await box.accTodo(host);
  assert.strictEqual(host.innerHTML, '<none on=true>', 'an empty list reads as up to date only for books that are on');
  box.todoFails = { status: 503 };
  await box.accTodo(host);
  assert.ok(host.innerHTML.includes('todo-503'));
  box.todoFails = { status: 500 };
  await box.accTodo(host);
  assert.strictEqual(host.innerHTML, 'ERR the To do list accTodoAgain()');
  box.todoFails = null;
  box.todoReply = { items: [] };
  run('ACCOUNTS_PAGE.gen = 5');
  const p = box.accTodo(host);
  run('ACCOUNTS_PAGE.gen = 6');
  host.innerHTML = 'kept';
  await p;
  assert.strictEqual(host.innerHTML, 'kept', 'a stale read draws nothing');
  box.accTodoAgain();
  // todoGo
  run("ACCOUNTS_PAGE.todo = [{ kind: 'books_start_outside', action: {} }, { kind: 'x', action: { screen: 'till' } }, { kind: 'y', action: { screen: 'nothing' } }]");
  box.navTo = (k) => log.called.push('navTo:' + k);
  run('ON = true');
  box.todoGo(0);
  assert.strictEqual(log.tab.slice(-1)[0][0], 'movein', 'a books start outside the year goes to Move in');
  box.todoGo(1);
  assert.strictEqual(log.called.slice(-1)[0], 'navTo:counter', 'a till item leaves for the till');
  box.CBBankWords = { say: (k) => 'W:' + k };
  box.todoGo(2);
  assert.strictEqual(log.toast.slice(-1)[0], 'W:afterUpdate', 'an unknown screen says it starts after an update');
  const tabs = log.tab.length;
  box.todoGo(9);
  assert.strictEqual(log.tab.length, tabs);
  // card labels
  const cell = { attrs: {}, colSpan: 2, hasAttribute(k) { return k in this.attrs; }, setAttribute(k, v) { this.attrs[k] = v; } };
  const cell2 = { attrs: {}, hasAttribute(k) { return k in this.attrs; }, setAttribute(k, v) { this.attrs[k] = v; } };
  const table = { querySelectorAll: (sel) => (sel === 'thead th' ? [{ textContent: ' Name ' }, { textContent: 'Amount' }, { textContent: 'Tax' }] : [{ children: [cell, cell2] }]) };
  box.cardLabels({ querySelectorAll: () => [table] });
  same([cell.attrs['data-l'], cell2.attrs['data-l']], ['Name', 'Tax'], 'a wide cell skips the columns it spans');
  $('content').found = [];
  box.observed();
  /* ACC-556: a menu press moves by replaceState, which no hashchange tells: the bulk run's note goes when the view leaves Bank */
  const cleared = [];
  box.bulkSummarySet = (value) => cleared.push(value);
  box.chromeAddress(['bank', 'Bank']);
  assert.strictEqual(cleared.length, 0, 'it stays on Bank');
  box.chromeAddress(['tb', 'Trial balance']);
  same(cleared, [null], 'it goes on any other view');
  console.log('accounts-page-chrome-views-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
