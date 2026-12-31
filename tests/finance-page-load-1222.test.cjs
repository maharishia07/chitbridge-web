'use strict';
// COV-LOAD-10: finance-page-globals.js and finance-page.js loaded (in the page's own order) under their REAL absolute paths; answers worked by hand.
// Map cells: area 16 web_module finance-page, finance-page-globals.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// PAGE-STUB-BEGIN
const log = { frame: [], here: [], toast: [], quiet: [], signin: [], href: [], replace: [], attach: null, kural: [], pop: [], opts: [] };
const els = {};
function element(id) {
  const el = { id, attrs: {}, classes: new Set(), innerHTML: '', textContent: '', open: false, handlers: {}, found: () => [], calls: [],
    addEventListener(type, fn) { this.handlers[type] = fn; },
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'open') this.open = true; },
    getAttribute(k) { return this.attrs[k]; },
    removeAttribute(k) { delete this.attrs[k]; if (k === 'open') this.open = false; },
    querySelectorAll(sel) { return this.found(sel); },
    showModal() { if (this.noModal) throw new Error('no'); this.open = true; this.calls.push('showModal'); },
    close() { if (this.noModal) throw new Error('no'); this.open = false; this.calls.push('close'); },
    classList: { toggle(name, force) { const on = force === undefined ? !el.classes.has(name) : !!force; if (on) el.classes.add(name); else el.classes.delete(name); return on; }, contains: (name) => el.classes.has(name) } };
  return el;
}
const $ = (id) => (els[id] = els[id] || element(id));
const mq = { matches: true, handlers: {}, addEventListener(t, f) { this.handlers[t] = f; } };
const stored = { value: JSON.stringify({ token: 'tk', role: 'owner', name: 'Asha', entity: 'E', bridgeId: 'b', duty: 'd', hat: 'h', shop: 's' }) };
const box = { console, setTimeout };
box.window = box;
box.globalThis = box;
box.CB_API = 'https://api.test';
box.winHandlers = {};
box.addEventListener = (type, fn) => { box.winHandlers[type] = fn; };
box.matchMedia = (q) => { log.mq = q; return mq; };
box.localStorage = { getItem: () => stored.value };
box.document = { getElementById: $, title: '', querySelector: () => $('brand') };
box.location = { hash: '', set href(v) { log.href.push(v); }, replace: (v) => log.replace.push(v) };
box.history = { replaceState: (a, b, c) => { log.replaced = c; } };
box.tx = (s) => s;
box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
box.toast = (m) => log.toast.push(m);
box.cbQuiet = (w) => log.quiet.push(w);
box.CB_HOMES = { books: '/books.html' };
box.chitPageHref = (id) => '/chit.html#/chit/' + id;
box.CBConfirm = function confirmMarker() {};
box.CBSheetPop = { set: (node, o) => log.pop.push(o) };
box.cbGuardNavLinks = () => {};
box.CBScreenId = { current: () => null, here: (x) => log.here.push(x) };
box.CBFrame = { mount: (o) => { log.frame.push(o); return { session: { token: 'tk' } }; } };
box.CBSignin = { mount: (host, o) => log.signin.push(o) };
box.CBKural = { mount: () => log.kural.push('mount'), set: (k) => log.kural.push('set:' + k) };
box.CBLive = { attach: () => {} }; /* page-live.js: the page attaches its repaint (tests/page-live-1223) */
box.CBOnePerson = {
  who: (s) => (s ? { ent: 'e1', name: 'Asha' } : null),
  sentence: (item) => 'Close ' + item.name, buttonLabel: (item) => 'Sign out ' + item.name,
  stored: () => box.nextStored, goneWords: (n) => 'gone:' + (n ? n.ent : 'none'),
  traces: () => box.tracesAnswer(), clearOut: (item, name) => { log.cleared = [item.name, name]; return Promise.resolve(); },
  attach: (cfg) => { log.attach = cfg; }
};
box.tracesAnswer = () => Promise.resolve({ others: [] });
function load(name) {
  const full = path.join(ROOT, 'public', 'app', name);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
}
const run = (expr) => vm.runInContext(expr, box);
// PAGE-STUB-END
box.FIN = { gen: 0, back: null };
box.finMount = (flag) => log.opts.push('mount:' + flag);
box.finLoad = (q) => log.opts.push('load:' + (q === true ? 'quiet' : 'full'));
vm.createContext(box);
load('finance-page-globals.js');
load('finance-page.js');

(async () => {
  await tick();
  // globals
  assert.strictEqual(run('CFG.API_BASE'), 'https://api.test', 'no api-base reader: the page address');
  same(run('SESSION').role, 'owner');
  same(run('[UI.vp, UI.lw]'), ['lap', 340]);
  assert.strictEqual(typeof box.go, 'function', 'go is the 401 hook');

  // boot with a session
  same([log.frame.length, log.frame[0].app, log.frame[0].signin, log.here], [1, 'finance', false, ['finance']]);
  same(log.opts, ['mount:true', 'load:full'], 'the frame at once, then the rows');
  same(log.kural, ['mount', 'set:accounts']);
  same([run('SESSION.entityId'), run('SESSION.token'), run('SESSION.hat'), run('SESSION.shop')], ['e1', 'tk', 'h', 's']);
  assert.strictEqual(run('confirmAsk') === box.CBConfirm, true);

  // the rail
  assert.strictEqual(log.mq, '(min-width:761px) and (max-width:1100px)');
  same([$('side').classes.has('collapsed'), $('toggleNav').attrs['aria-expanded'], $('toggleNav').attrs['aria-label']], [true, 'false', 'Expand sidebar']);
  mq.matches = false;
  mq.handlers.change();
  same([$('side').classes.has('collapsed'), $('toggleNav').attrs['aria-expanded'], $('toggleNav').attrs['aria-label']], [false, 'true', 'Collapse sidebar']);
  $('toggleNav').handlers.click();
  same([$('side').classes.has('collapsed'), $('toggleNav').attrs['aria-expanded'], $('toggleNav').attrs['aria-label']], [true, 'false', 'Expand sidebar'], 'the toggle closes an open side menu');

  // session and links
  stored.value = '{bad';
  assert.strictEqual(box.session(), null);
  same(log.quiet, ['finance: an optional step failed, the default applies']);
  stored.value = 'null';
  assert.strictEqual(box.session(), null, 'nothing stored');
  box.navTo('books');
  box.navTo('zzz');
  same([log.href, log.toast], [['/books.html'], ['Not built outside the workshop yet.']]);
  box.openChitPage('c9');
  same(log.href[1], '/chit.html#/chit/c9');
  let sheet = null;
  box.openChitSheet = (id) => { sheet = id; };
  box.openChit('c7');
  assert.strictEqual(sheet, 'c7');

  // the sheet
  const fin = $('fin_sheet');
  box.modal('<p>x</p>', false, { pop: 'POP1' });
  assert.ok(fin.innerHTML.endsWith('✕</button><p>x</p>') && fin.innerHTML.includes('onclick="closeModal()"'));
  same([log.pop[0], fin.calls, fin.open], [{ pop: 'POP1' }, ['showModal'], true]);
  box.modal('<p>y</p>');
  assert.strictEqual(fin.calls.length, 1, 'already open: not opened again');
  fin.open = false; fin.noModal = true;
  box.modal('<p>z</p>');
  assert.strictEqual(fin.attrs.open, '', 'no modal support: the open attribute');
  let prevented = 0;
  fin.handlers.cancel({ preventDefault: () => { prevented += 1; } });
  same([prevented, fin.innerHTML, fin.attrs.open], [1, '', undefined], 'cancel closes through removeAttribute');
  fin.noModal = false; fin.open = true; fin.innerHTML = 'x';
  fin.handlers.click({ target: {} });
  assert.strictEqual(fin.innerHTML, 'x', 'a click inside does not close');
  fin.handlers.click({ target: fin });
  assert.strictEqual(fin.innerHTML, '', 'a click on the backdrop closes');
  box.PAY_FORM = { id: 'p1' };
  const loadsBefore = log.opts.length;
  let backed = 0;
  box.FIN.back = () => { backed += 1; };
  box.closeModal();
  await tick();
  same([box.PAY_FORM, log.opts.slice(loadsBefore), box.FIN.back, backed], [null, ['load:quiet'], null, 1], 'a recorded receipt reloads quietly, then Back runs once');
  box.closeModal();
  assert.strictEqual(log.opts.length, loadsBefore + 1, 'nothing paid: no reload');

  // signed out
  box.signedOut('Reason <b>');
  assert.ok($('screen').innerHTML.includes('<h2>Reason &lt;b></h2>') && $('screen').innerHTML.includes('data-testid="signin-host"') && $('screen').className === 'screen');
  same([$('crumb').innerHTML, log.signin[0].apiBase, log.signin[0].surface, log.signin[0].need], ['', 'https://api.test', 'finance', 'person']);
  assert.strictEqual(log.frame.length, 2, 'signed out: the frame is drawn again for the signed-out avatar');
  box.signedOut();
  assert.ok($('screen').innerHTML.includes('You are signed out'));
  box.cbSessionEndedWords = () => 'Your session ended. Please sign in again.'; /* core.js, which this stand does not load */
  box.go();
  assert.ok($('screen').innerHTML.includes('Your session ended. Please sign in again.'), 'a 401 reaches the sign-in card');
  const gen = box.FIN.gen;
  stored.value = JSON.stringify({ token: 'tk2' });
  log.signin[0].onIn();
  await tick();
  assert.ok(box.FIN.gen > gen, 'signing in starts the page again');

  // another shop open here
  $('screen').found = (sel) => (sel === 'button' ? [btn] : [btn]);
  const btn = { attrs: { 'data-i': '0' }, disabled: false, textContent: '', getAttribute(k) { return this.attrs[k]; } };
  box.tracesAnswer = () => Promise.resolve({ others: [{ name: 'Other shop' }] });
  await box.start();
  assert.ok($('screen').innerHTML.includes('<h2 data-testid="close-first">Close Other shop</h2>') && $('screen').innerHTML.includes('Sign out Other shop') && $('screen').innerHTML.includes('class="card bad"'));
  btn.onclick();
  await tick();
  same([btn.disabled, btn.textContent, log.cleared], [true, 'Signing it out…', ['Other shop', 'Asha']]);
  // a failing trace read and a stale answer
  box.tracesAnswer = () => Promise.reject(new Error('x'));
  const opts = log.opts.length;
  await box.start();
  assert.strictEqual(log.opts.slice(opts).pop(), 'load:full', 'a failed read: no other shops, the rows load');
  assert.strictEqual(log.quiet.length, 2);
  let release;
  box.tracesAnswer = () => new Promise((r) => { release = r; });
  const late = box.start();
  box.FIN.gen += 5;
  const before = log.opts.length;
  release({ others: [] });
  await late;
  assert.strictEqual(log.opts.length, before, 'a stale answer draws nothing');
  stored.value = 'null';
  await box.start();
  assert.ok($('screen').innerHTML.includes('You are signed out'), 'no session: the sign-in card');

  // the other tab
  stored.value = JSON.stringify({ token: 'tk' });
  box.tracesAnswer = () => Promise.resolve({ others: [] });
  await box.start();
  await tick();
  const ev = box.winHandlers.storage;
  $('screen').innerHTML = 'kept';
  ev({ key: 'other' });
  box.nextStored = { ent: 'e1' };
  ev({ key: 'cb_sess' });
  assert.strictEqual($('screen').innerHTML, 'kept', 'another key, or the same shop: nothing');
  box.nextStored = { ent: 'zz' };
  ev({ key: null });
  assert.ok($('screen').innerHTML.includes('gone:zz'), 'another shop took the tab');

  // attach
  const att = log.attach;
  assert.strictEqual(att.quiet, true);
  assert.strictEqual(att.label(), 'Finance');
  assert.strictEqual(att.who(), null, 'signed out by the other tab: nobody is signed in');
  att.onLeave('by me');
  att.onLeave();
  att.onWipe();
  same(log.replace, ['/?left=by%20me', '/?left=', '/?cleaned=1']);
  console.log('finance-page-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
