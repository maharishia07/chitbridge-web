'use strict';
// COV-LOAD-10: accounts-page-states.js and accounts-page-start.js loaded after globals, chrome and views, in the page's own order, under their REAL
// absolute paths; answers worked by hand.
// Map cells: area 14 web_module accounts-page-states, accounts-page-start (and accounts-page-chrome-views reached again through them).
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
    querySelectorAll() { return this.found || []; }, querySelector() { return this.skel || null; }, remove() { this.calls.push('remove'); }, after() {},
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
box.CBLive = { attach: () => {} }; /* page-live.js: the page attaches its repaint (tests/page-live-1223) */
box.CBOnePerson = { who: (s) => (s ? { ent: 'e1' } : null) };
['ovView', 'accBills', 'peStockView', 'bankView'].forEach((n) => { box[n] = (body) => { log.called.push(n); return body; }; });
box.bkDues = (b, side) => log.called.push('dues:' + side);
box.bkTab = (v, flag) => log.tab.push([v, flag]);
box.bankTodoRows = (list, cb) => { log.addBank = cb; };
box.wordBankUnexplained = () => {};
box.todoNoneHtml = (on) => '<none on=' + on + '>';
box.scrErr = (e, what, retry) => 'ERR ' + what + ' ' + retry;
box.api = async (name) => { log.api.push(name); if (box.todoFails) throw box.todoFails; return box.todoReply; };
box.CBOnePerson = { who: (s) => (s ? { ent: 'e1', name: 'Asha' } : null), sentence: (i) => 'Close ' + i.name, buttonLabel: (i) => 'Sign out ' + i.name,
  stored: () => box.nextStored, goneWords: (n) => 'gone:' + (n ? n.ent : 'none'), clearOut: (item, name) => { log.cleared = [item.name, name]; return Promise.resolve(); }, attach: (cfg) => { log.attach = cfg; } };
box.tracesAnswer = () => Promise.resolve({ others: [] });
box.otherShopTraces = () => box.tracesAnswer();
box.CBSignin = { mount: (host, o) => log.signin.push(o) };
box.CBShell = { readFailed: (host, o) => log.failed.push(o) };
box.CBLedger = { run: (on, o) => { log.ledger = o; }, call: (x, on) => ['call', on, x.api === box.api] };
Object.assign(box.CBBooksActing, { fromAddress: (s) => log.called.push('from:' + s), openPage: async () => { log.called.push('open'); }, hides: () => false,
  clientAddress: (s) => '/client/' + s, startPage: (...a) => { log.startPage = a; }, ownStore: () => 's' });
box.knownLedgerOn = () => box.known;
box.startTodoEarly = () => {};
box.startHealthEarly = () => {}; /* accounts-start.js: the early health read, and the read the page awaits */
box.booksHealthRead = () => box.api('booksHealth');
box.moneyClosed = () => !!box.moneyShut;
box.friendlyErr = (e) => 'friendly:' + (e && e.message);
box.enOpen = () => {};
box.api = async (name) => { log.api.push(name); const r = box.replies[name]; if (r instanceof Error) throw r; return r; };
box.replies = {};
log.failed = []; log.signin = [];
box.winHandlers = {};
box.addEventListener = (type, fn) => { box.winHandlers[type] = fn; };
vm.createContext(box);
for (const name of ['accounts-page-globals.js', 'accounts-page-chrome.js', 'accounts-page-views.js', 'accounts-page-states.js', 'accounts-page-start.js']) {
  const full = path.join(ROOT, 'public', 'app', name);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
}
const run = (expr) => vm.runInContext(expr, box);
const owner = () => run("SESSION.role = 'entity'");

(async () => {
  // card and signed out
  bodyClasses.add('lg-on');
  $('nav').skel = {}; $('nav').innerHTML = 'x';
  box.card('<p>a</p>', true);
  same([bodyClasses.has('lg-on'), $('nav').innerHTML, $('title').hidden, $('summary').textContent], [false, '', true, '']);
  assert.ok($('content').innerHTML.includes('class="card bad" data-testid="acc-card"><p>a</p>'));
  $('nav').skel = null;
  box.card('b');
  assert.ok($('content').innerHTML.includes('class="card" data-testid="acc-card">b'));
  run('SESS = {}; MINE = {}; ON = true; ACCOUNTS_PAGE.gen = 3');
  box.signedOut('Why <b>');
  same(run('[SESS, MINE, ON, ACCOUNTS_PAGE.gen]'), [null, null, false, 4]);
  assert.ok($('content').innerHTML.includes('<h2>Why &lt;b></h2>') && $('content').innerHTML.includes('signin-host') && $('nav').innerHTML === '');
  same([log.signin[0].surface, log.signin[0].need, log.signin[0].apiBase], ['accounts', 'person', 'https://api.test']);
  const realStart = box.start;
  let started = 0;
  box.start = () => { started += 1; return 'started'; };
  log.signin[0].onIn();
  assert.strictEqual(started, 1, 'signing in starts the page');
  box.signedOut('');
  assert.ok($('content').innerHTML.includes('You are signed out'));

  // another shop open here
  const btn = { attrs: { 'data-i': '0' }, disabled: false, textContent: '', getAttribute(k) { return this.attrs[k]; } };
  $('content').found = [btn];
  run("MINE = { name: 'Asha' }");
  box.closeFirst({ others: [{ name: 'Other' }] });
  assert.ok($('content').innerHTML.includes('<h2 data-testid="close-first">Close Other</h2>') && $('content').innerHTML.includes('Sign out Other') && $('content').innerHTML.includes('card bad'));
  btn.onclick();
  await tick();
  same([btn.disabled, btn.textContent, log.cleared], [true, 'Signing it out…', ['Other', 'Asha']]);
  assert.ok(started >= 2, 'then the page starts again');
  box.start = realStart;
  $('content').found = [];

  // the country read
  run("SESSION.role = 'staff'");
  assert.strictEqual(await box.countryRead(), null, 'only the owner reads it');
  owner();
  box.acting = { store: 's' };
  assert.strictEqual(await box.countryRead(), null, 'a firm seat does not');
  box.acting = null;
  box.replies.countrySetup = { done: false };
  same(await box.countryRead(), { done: false });
  box.replies.countrySetup = null;
  assert.strictEqual(await box.countryRead(), null);
  box.replies.countrySetup = new Error('x');
  assert.strictEqual(await box.countryRead(), null);
  assert.ok(log.quiet.includes('accounts: country setup not read, the switch decides'));
  box.replies.countrySetup = null;
  same(box.setupItems({ tax: { registered: true }, asks: [{ key: 'k', label: 'Q?' }, { key: 'z', label: 'Z' }], asked: { k: true } }).map((i) => [i.key, i.done]), [['tax', true], ['ask_k', true], ['ask_z', false]]);
  same(box.setupItems(null).map((i) => i.done), [false]);
  same(box.setupItems({ tax: { registered: 'yes' } })[0].done, false, 'only a yes or no answer counts');
  same(box.itemsFromMissing([{ label: 'country name' }, null, {}, { label: '' }]), [{ key: 'm0', label: 'Country name', done: false }]);
  same(box.itemsFromMissing('x'), []);

  // the cards
  assert.ok(box.switchButtonHTML(true).includes(' disabled aria-describedby="acc-switch-why"') && !box.switchButtonHTML(false).includes('disabled') && box.switchButtonHTML(false).includes('data-testid="acc-switch-on"'));
  const steps = box.stepsHTML('Server says', [{ key: 'tax', label: 'Tax <x>', done: false }, { key: 'a', label: 'A', done: true }]);
  assert.ok(steps.includes('Answer these in Country setup.') && steps.includes('data-done="1"') && steps.includes('✓') && steps.includes('Tax &lt;x>') && steps.includes('data-testid="acc-country-why">Server says'));
  const done = box.stepsHTML('', [{ key: 'a', label: 'A', done: true }]);
  assert.ok(done.includes('Save Country setup once to confirm.') && !done.includes('acc-country-why'));
  assert.ok(box.stepsHTML('', []).includes('data-testid="acc-item-setup"'), 'no rows: the one Country setup row');
  box.offCard({ setupPending: true, items: [{ key: 'tax', label: 'Tax', done: false }], why: 'Finish it' });
  assert.ok($('content').innerHTML.includes('data-testid="acc-off"') && $('content').innerHTML.includes('acc-steps') && $('content').innerHTML.includes('Finish it') && run('ON') === false);
  box.offCard({});
  assert.ok($('content').innerHTML.includes('data-testid="acc-switch-on"') && !$('content').innerHTML.includes('acc-steps'));
  const sw = $('switchOn');
  sw.onclick();
  const led = log.ledger;
  assert.strictEqual(led.ask === run('confirmAsk'), true);
  led.working();
  same([sw.disabled, sw.textContent], [true, 'Working…']);
  same(led.call(true), ['call', true, true]);
  box.start = () => 'started';
  assert.strictEqual(led.done(), 'started');
  assert.strictEqual(run('FRESH_LEDGER'), true, 'the next start asks the server');
  led.failed({ status: 500, message: 'bad' });
  same([sw.disabled, sw.textContent, log.toast.slice(-1)[0]], [false, 'Switch on', 'Could not switch it on. friendly:bad']);
  box.start = realStart;
  box.replies.countrySetup = null;
  await led.failed({ status: 422, message: 'M', data: { code: 'COUNTRY_SETUP_PENDING', missing: [{ label: 'tax id' }] } });
  assert.ok($('content').innerHTML.includes('Tax id') && $('content').innerHTML.includes('acc-steps') && $('content').innerHTML.includes('>M<'), 'the missing answers are listed');
  run("SESSION.role = 'staff'");
  box.offCard({});
  assert.ok($('content').innerHTML.includes('acc-ask-owner'));
  owner();
  box.failedCard({ status: 403, retryAfter: 5, data: { detail: 'No way' } });
  assert.ok($('content').innerHTML.includes('acc-failed') && $('content').innerHTML.includes('card bad'));
  const fo = log.failed.slice(-1)[0];
  same([fo.what, fo.status, fo.retryAfter, fo.detail], ['Accounts', 403, 5, 'No way']);
  box.failedCard(null);
  assert.strictEqual(log.failed.slice(-1)[0].detail, '');
  box.countryCard({ code: 'COUNTRY_SETUP_PENDING', message: 'Pick <it>' });
  assert.ok($('content').innerHTML.includes('Country setup first') && $('content').innerHTML.includes('Pick &lt;it>') && $('content').innerHTML.includes('>Country setup</a>'));
  box.countryCard(null);
  assert.ok($('content').innerHTML.includes('No books here yet') && $('content').innerHTML.includes('See country setup'));
  run("SESSION.role = 'staff'");
  box.countryCard({});
  assert.ok($('content').innerHTML.includes('acc-ask-owner'));
  owner();

  // stray address, profile, health
  /* unknown or not allowed: one answer for both (the start page and one line), the entry replaced so Back cannot loop, the query (the firm's client) untouched */
  box.firm = true; box.acting = { store: 's' }; box.location.hash = '#nonsense';
  const before = { replaced: log.replace.length, pushed: log.push.length };
  assert.strictEqual(box.strayAddress(), true);
  same([log.replace.slice(before.replaced), log.push.length - before.pushed, log.toast.slice(-1)[0]], [['#todo'], 0, 'There is no page at that address. This is your start page.']);
  assert.ok(!/not found|not open|seat/i.test(log.toast.slice(-1)[0]), 'the line never says that such a page exists');
  for (const open of ['#daybook', '#/bank/1100/2026-03', '#bas', '']) {
    box.location.hash = open;
    assert.strictEqual(box.strayAddress(), false, 'left alone: ' + open);
  }
  box.firm = false; box.acting = null; box.location.hash = '#nonsense';
  assert.strictEqual(box.strayAddress(), true, "the owner's page too");
  box.replies.me = { entity: { ledger_on: true } };
  same(await box.readProfile(), { ledger_on: true });
  box.replies.me = { ledger_on: false };
  same(await box.readProfile(), { ledger_on: false });
  box.replies.me = null;
  same(await box.readProfile(), {});
  box.replies.me = new Error('x');
  same(await box.readProfile(), {});
  assert.ok(log.quiet.includes('accounts: /me was not read, the ledger probe decides'));
  box.noteHealth({ waiting: [1], year: '2026', currency: 'AUD', country: { country: { code: 'AU' } } });
  same([box.BK.waiting, box.BK.year, box.BK.cur, run('ON'), run('SESSION.currency'), run('SESSION.country')], [[1], '2026', 'AUD', true, 'AUD', 'AU']);
  box.noteHealth({ enabled: false });
  same([box.BK.waiting, run('ON')], [[], false]);
  box.noteHealth(null);
  assert.strictEqual(run('ON'), false);
  same(box.sessionOf({ token: 't', role: 'r', name: 'n', entity: 'e', bridgeId: 'b', duty: 'd', shop: 's' }, { ent: 'x' }), { token: 't', entityId: 'x', role: 'r', name: 'n', entity: 'e', bridgeId: 'b', duty: 'd', shop: 's' });
  assert.strictEqual(box.sessionOf({}, null).entityId, null);
  same([box.setupPendingNow(null, null, 'r'), box.setupPendingNow(null, [1]), box.setupPendingNow({ done: false }), box.setupPendingNow({ done: true }), box.setupPendingNow(null)], [true, true, true, false, false]);
  run('FRESH_LEDGER = false');
  box.known = true;
  same(await box.ledgerProfile(null), { ledger_on: true });
  box.known = undefined; box.replies.me = { ledger_on: false };
  same(await box.ledgerProfile(null), { ledger_on: false }, 'nothing known: the profile is read');
  same(await box.ledgerProfile({ store: 's' }), {}, 'a firm seat reads nothing here');
  run('FRESH_LEDGER = true');
  same(await box.ledgerProfile(null), {});
  assert.strictEqual(run('FRESH_LEDGER'), false);

  // failed starts and the frame
  await box.startFailedCard({ status: 404 });
  assert.ok($('content').innerHTML.includes('data-testid="acc-off"'));
  box.startFailedCard({ status: 422, data: { code: 'NO_COUNTRY', message: 'No pack' } });
  assert.ok($('content').innerHTML.includes('acc-country') && $('content').innerHTML.includes('No pack'));
  box.startFailedCard({ status: 500 });
  assert.ok($('content').innerHTML.includes('acc-failed'));
  box.startFailedCard({ status: 422, data: { code: 'OTHER' } });
  assert.ok($('content').innerHTML.includes('acc-failed'), 'another 422 is a failure');
  box.location.hash = '#ledgers';
  $('content').innerHTML = 'kept';
  box.paintFrame();
  assert.strictEqual($('content').innerHTML, 'kept', 'the Ledgers view paints its own body');
  box.location.hash = '#nonsense';
  box.paintFrame();
  assert.ok($('content').innerHTML.includes('acc-skeleton') && $('title').textContent === 'To do');
  await box.offCardChecked(undefined, true);
  assert.ok(log.ledger && $('content').innerHTML.includes('acc-off'), 'the press asks the switch question now');

  // start
  box.location.hash = '#daybook';
  await box.start();
  assert.ok($('content').innerHTML.includes('signin-host'), 'no session: the sign-in card');
  store.cb_sess = JSON.stringify({ token: 'tk', role: 'entity', name: 'Asha' });
  box.known = true;
  box.replies.booksHealth = { enabled: true, currency: 'AUD', waiting: [] };
  box.tracesAnswer = () => Promise.resolve({ others: [] });
  box.location.search = '?x=1';
  await box.start();
  assert.ok(log.called.includes('from:?x=1') && log.called.includes('open'));
  same([run('ON'), run('SESSION.token'), run('SESSION.currency')], [true, 'tk', 'AUD']);
  same(log.tab.slice(-1)[0], ['daybook', true], 'the first view named by the address opens');
  assert.strictEqual(log.startPage[2], 'AUD');
  assert.strictEqual(log.startPage[3]('daybook'), 'Day book', 'the seat banner names the view');
  box.known = false;
  await box.start();
  assert.ok($('content').innerHTML.includes('data-testid="acc-off"'), 'the avatar says the books are off');
  box.known = true;
  box.replies.booksHealth = Object.assign(new Error('x'), { status: 404 });
  await box.start();
  assert.ok($('content').innerHTML.includes('data-testid="acc-off"'), 'a 404 is off');
  box.replies.booksHealth = Object.assign(new Error('x'), { status: 500 });
  await box.start();
  assert.ok($('content').innerHTML.includes('acc-failed'));
  box.replies.booksHealth = { enabled: false };
  await box.start();
  assert.ok($('content').innerHTML.includes('data-testid="acc-off"'), 'switched off');
  box.replies.booksHealth = { enabled: true };
  box.tracesAnswer = () => Promise.resolve({ others: [{ name: 'Other' }] });
  await box.start();
  assert.ok($('content').innerHTML.includes('close-first'));
  let release;
  box.tracesAnswer = () => new Promise((r) => { release = r; });
  const late = box.start();
  await tick();
  run('ACCOUNTS_PAGE.gen += 5');
  $('content').innerHTML = 'kept';
  release({ others: [{ name: 'Z' }] });
  await late;
  assert.strictEqual($('content').innerHTML, 'kept', 'a stale answer draws nothing');
  box.moneyShut = true;
  $('content').innerHTML = 'kept2';
  await box.start();
  assert.strictEqual($('content').innerHTML, 'kept2', 'a closed page stops the start');
  box.moneyShut = false;

  // events
  box.tracesAnswer = () => Promise.resolve({ others: [] });
  box.replies.booksHealth = { enabled: true, currency: 'AUD' };
  await box.start();
  run('ON = true'); box.BK.tab = 'todo';
  const tabs = log.tab.length;
  box.location.hash = '#bank';
  box.winHandlers.hashchange();
  assert.strictEqual(log.tab.length, tabs + 1);
  box.BK.tab = 'bank';
  box.winHandlers.hashchange();
  assert.strictEqual(log.tab.length, tabs + 1, 'the same view: nothing');
  box.location.hash = '#nonsense';
  const said = log.toast.length;
  box.winHandlers.hashchange();
  assert.strictEqual(log.toast.length, said + 1, 'an unknown address is said once, and the start page shows');
  assert.strictEqual(log.replace.slice(-1)[0], '#todo');
  assert.strictEqual(box.hashView(), null);
  box.winHandlers.storage({ key: 'zzz' });
  box.nextStored = { ent: 'e1' };
  box.winHandlers.storage({ key: null });
  $('content').innerHTML = 'kept';
  box.winHandlers.storage({ key: null });
  assert.strictEqual($('content').innerHTML, 'kept', 'the same shop: nothing');
  box.nextStored = { ent: 'zz' };
  box.winHandlers.storage({ key: 'cb_sess' });
  assert.ok($('content').innerHTML.includes('gone:zz'));
  box.winHandlers.storage({ key: null });
  const replaced = [];
  box.location.replace = (v) => replaced.push(v);
  assert.strictEqual(log.attach.label(), 'Accounts');
  log.attach.onLeave('by'); log.attach.onLeave(); log.attach.onWipe();
  same(replaced, ['/?left=by', '/?left=', '/?cleaned=1']);
  assert.strictEqual(typeof log.attach.who, 'function');
  console.log('accounts-page-states-start-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
