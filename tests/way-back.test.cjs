/**
 * way-back.test.cjs — one way back (public/app/way-back.js): where "Back to <page>" goes, and that no page draws its own. Pure: the file in a vm with a stand-in history.
 * Run: node tests/way-back.test.cjs
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', 'public', 'app');
let pass = 0, fail = 0;
const ok = (what, cond) => { if (cond) pass++; else { fail++; console.log('  ✗ ' + what); } };

function world(start) {
  const entries = [{ state: null, hash: start }];
  let at = 0;
  const on = {}, input = {};
  const location = { hash: start, assigned: '', assign(to) { this.assigned = to; } };
  const fire = (name) => (on[name] || []).forEach((fn) => fn({}));
  const history = {
    get state() { return entries[at].state; },
    pushState(state, _title, url) { entries.splice(at + 1); entries.push({ state, hash: url == null ? location.hash : url }); at++; location.hash = entries[at].hash; },
    replaceState(state, _title, url) { entries[at] = { state, hash: url == null ? location.hash : url }; location.hash = entries[at].hash; },
    go(steps) { at += steps; location.hash = entries[at].hash; fire('popstate'); },
    back() { this.go(-1); },
  };
  const document = { addEventListener(name, fn) { (input[name] = input[name] || []).push(fn); } };
  const window = {
    Event: function (type) { this.type = type; }, dispatchEvent: (event) => fire(event.type),
    history, location, document, addEventListener(name, fn) { (on[name] = on[name] || []).push(fn); },
    MENU_VIEWS: [['todo', 'To do'], ['overview', 'How we are doing'], ['risk', 'Risk & Compliance'], ['gstclose', 'Tax close & pay'], ['dues', 'Dues'],['bank', 'Bank'], ['ledgers', 'Ledgers'], ['tb', 'Trial balance']], TITLES: {},
    tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), esc: (s) => String(s),
  };
  window.window = window;
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'way-back.js'), 'utf8'), window);
  /* a press: where = 'page' (a row, a figure, a link, a To do button, mouse or finger) or 'menu' (the left menu, the top bar); key = the same by the keyboard */
  const hit = (where, type, key) => { const target = { closest: (sel) => (where === 'menu' && sel.indexOf('#side') >= 0 ? {} : null) }; (input[type] || []).forEach((fn) => fn({ target, key })); };
  const press = (where = 'page') => { hit(where, 'pointerdown'); hit(where, 'click'); };
  const key = (name, where = 'page') => hit(where, 'keydown', name);
  const go = (hash) => window.history.pushState(null, '', hash);
  const open = (hash) => { press(); go(hash); };
  const menu = (hash) => { press('menu'); go(hash); };
  /* typed in the address bar: the window loses the focus, then the address moves with no press in the page */
  const typed = (hash) => { fire('blur'); entries.splice(at + 1); entries.push({ state: null, hash }); at++; location.hash = hash; fire('hashchange'); };
  /* a reload: the entries and their stamps stay, the script starts again on the browser's own functions */
  const own = { pushState: history.pushState, replaceState: history.replaceState };
  const reload = () => { Object.assign(history, own); [on, input].forEach((m) => Object.keys(m).forEach((k) => delete m[k])); vm.runInNewContext(fs.readFileSync(path.join(APP, 'way-back.js'), 'utf8'), window); };
  return { window, location, open, menu, go, typed, press, key, reload, browserBack: () => history.go(-1), back: () => window.CBBack.go(), words: () => window.CBBack.words(), html: () => window.CBBack.html() };
}

/* THE RULE (26 Dec, Athi's sitting): the menu, an address and the first page show NO Back; only a press inside a page gives "Back to <that page>".
   It replaces "opened by its address goes to the page it sits under, else Home": Home stays in the top bar. */
const none = (x) => x.words() === '' && /display:none/.test(x.html());
let w = world('#dues');
ok('the first page: no Back', none(w));
w.back();
ok('and the press has nowhere to go', w.location.hash === '#dues' && w.location.assigned === '');
ok('a sub page opened by its address: no Back', none(world('#bank/acct/B1/lines')));
w.menu('#tb');
ok('opened from the menu: no Back', none(w));
w.browserBack();
ok('the browser’s own Back still returns', w.location.hash === '#dues' && none(w));
w = world('#dues');
w.open('#tb');
ok('a press inside: back to the page it came from', w.words() === 'Back to Dues' && !/display:none/.test(w.html()));
w.back();
ok('press goes there', w.location.hash === '#dues' && none(w));
w = world('#dues');
w.open('#tb');
w.menu('#bank');
ok('a press inside, then the menu: Back gone', none(w));
w = world('#dues');
w.open('#tb');
w.reload();
ok('reloaded after a press inside: the same Back', w.words() === 'Back to Dues');
w = world('#dues');
w.menu('#tb');
w.reload();
ok('reloaded after the menu: still none', none(w));
w = world('#dues');
w.typed('#tb');
ok('a typed address: no Back', none(w));
w = world('#dues');
w.key('Enter');
w.go('#tb');
ok('the keyboard inside a page is a press', w.words() === 'Back to Dues');
w = world('#dues');
w.key('Enter', 'menu');
w.go('#tb');
ok('the keyboard on the menu is the menu', none(w));
w = world('#dues');
w.open('#bank/acct/B1/lines');
w.open('#bank/acct/B1/months');
ok('a tab is the same page: it still says where the page was entered from', w.words() === 'Back to Dues');
w.back();
ok('and one press leaves the page, over the tab entries', w.location.hash === '#dues');
w = world('#tb');
w.open('#ledgers');
w.go('#ledgers/1100');
ok('a drill to one ledger names the page it was drilled from', w.words() === 'Back to Trial balance');
w.back();
ok('and returns there', w.location.hash === '#tb');
w = world('#dues');
w.menu('#ledgers');
w.go('#ledgers/1100');
ok('the menu, then the page opening its first ledger itself: no Back', none(w));
w = world('#dues');
w.menu('#tb');
w.open('#ledgers/1100');
w.back();
ok('back lands on a page that came from the menu, which has none', w.location.hash === '#tb' && none(w));
w = world('#dues');
w.open('#tb');
w.press();
w.window.history.pushState({ cbConfirm: true }, '', '#tb');
w.back();
ok('a question’s own entry is stepped over', w.location.hash === '#dues');
/* Athi 26 Dec 04:56: from Risk "Open Dues" there was no way back. A summary page's press gives Back like any other. */
for (const [from, to, said] of [['#todo', '#bas', 'Back to To do'], ['#risk', '#dues', 'Back to Risk & Compliance'], ['#overview', '#dues', 'Back to How we are doing']]) {
  w = world(from);
  ok(from + ' as the first screen, reloaded too: no Back', none(w) && (w.reload(), none(w)));
  w.open(to);
  ok('a press on ' + from + ' that opens ' + to + ': ' + said, w.words() === said);
  w.back();
  ok('and returns to ' + from, w.location.hash === from && none(w));
}
/* a party's detail has a back of its own for the phone app only (app.html, .appwrap.m): the Accounts page never shows it beside the title's Back */
ok('the party detail back is hidden unless the page is the phone app', /'#bk_back\{display:none\}'/.test(fs.readFileSync(path.join(APP, 'cap-books.js'), 'utf8')) && !/appwrap/.test(require('../e2e/lib/page-text.cjs').pageText('accounts.html')));
w = world('#dues');
w.open('#tb');
w.window.CBBooksActing = { isFirm: () => true };
ok('a firm’s seat draws none here: "Back to the client" is its way out', w.html() === '');

/* cut 1 (27 Dec): the Bank page never says "Back to Bank" about itself; its sub pages still do */
w = world('#bank');
w.open('#bank/acct/B1/lines');
ok('an account opened from the Bank page: back to Bank', w.words() === 'Back to Bank');
w.open('#bank');
ok('the Bank page reached again from inside: no Back to itself', none(w));
/* ── no page draws its own ── what is left today, per file: pagers, steps inside one page, and the areas not yet moved. A number may only go down. */
const LEFT = { 'accounts-start.js': 1, 'bank-group-window.js': 1, 'bank-hub-links.js': 1, 'books-acting.js': 2, 'books-grant-api.js': 1, 'books-grant-asks.js': 1, 'books-grant-member.js': 1, 'books-head.js': 2, 'cap-attention.js': 1, 'cap-bank-opening.js': 3,'cap-books-risk.js': 1, 'cap-books.js': 3, 'cap-entry.js': 1, 'chit-sheet.js': 2, 'list-ctl.js': 1, 'page-more-ui.js': 1, 'shell.js': 1, 'step-flow.js': 1, 'ui.js': 1 };
const OWN_BACK = /(←|‹)\s*(['"]\s*\+|[A-Z])|(tx|words|T)\('Back( to[^']*)?'/;
/* a step to the month before is no way back: only a button that carries the mark AND names a month is skipped */
const MONTH_STEP = /data-step="month".*bkstMonth\(/;
const html = require('../e2e/lib/page-text.cjs').pageText('accounts.html');
const loaded = [...new Set([...html.matchAll(/src="\/?app\/([\w.-]+\.js)/g)].map((m) => m[1]))].filter((n) => n !== 'way-back.js');
ok('the page loads the helper', /app\/way-back\.js/.test(html));
for (const name of loaded) {
  const count = fs.readFileSync(path.join(APP, name), 'utf8').split('\n').filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && OWN_BACK.test(line) && !MONTH_STEP.test(line)).length;
  ok(name + ' draws no new way back of its own (has ' + count + ', may have ' + (LEFT[name] || 0) + ')', count <= (LEFT[name] || 0));
}

console.log('\n  ' + (fail ? '✗ ' : '✓ ') + pass + ' passed · ' + (pass + fail) + ' checks');
process.exit(fail ? 1 : 0);
