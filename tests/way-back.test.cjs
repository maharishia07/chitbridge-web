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
    MENU_VIEWS: [['dues', 'Dues'], ['bank', 'Bank'], ['ledgers', 'Ledgers'], ['tb', 'Trial balance']], TITLES: {},
    tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]), esc: (s) => String(s),
  };
  window.window = window;
  vm.runInNewContext(fs.readFileSync(path.join(APP, 'way-back.js'), 'utf8'), window);
  const press = () => (input.pointerdown || []).forEach((fn) => fn({}));
  const open = (hash) => { press(); window.history.pushState(null, '', hash); };
  const typed = (hash) => { press(); entries.splice(at + 1); entries.push({ state: null, hash }); at++; location.hash = hash; fire('hashchange'); };
  return { window, location, open, typed, press, back: () => window.CBBack.go(), words: () => window.CBBack.words() };
}

let w = world('#dues');
ok('opened directly: Back to Home', w.words() === 'Back to Home');
w.back();
ok('and it goes Home', w.location.assigned === 'index.html');
w = world('#bank/acct/B1/lines');
ok('a sub page opened by its address names the page it sits under', w.words() === 'Back to Bank');
w.back();
ok('and goes there, in the same tab', w.location.hash === '#bank' && w.location.assigned === '' && w.words() === 'Back to Home');
w = world('#dues');
w.open('#tb');
ok('a menu press: back to the page it came from', w.words() === 'Back to Dues');
w.back();
ok('press goes there', w.location.hash === '#dues' && w.words() === 'Back to Home');
w = world('#dues');
w.open('#bank/acct/B1/lines');
w.open('#bank/acct/B1/months');
ok('a tab is the same page: it still says where the page was entered from', w.words() === 'Back to Dues');
w.back();
ok('and one press leaves the page, over the tab entries', w.location.hash === '#dues');
w = world('#tb');
w.press();
w.window.history.pushState(null, '', '#ledgers');
w.window.history.pushState(null, '', '#ledgers/1100');
ok('a drill to one ledger names the page it was drilled from', w.words() === 'Back to Trial balance');
w.back();
ok('and returns there', w.location.hash === '#tb');
w = world('#dues');
w.typed('#tb');
ok('a typed address inside the page still knows where it came from', w.words() === 'Back to Dues');
w = world('#dues');
w.open('#tb');
w.press();
w.window.history.pushState({ cbConfirm: true }, '', '#tb');
w.back();
ok('a question’s own entry is stepped over', w.location.hash === '#dues');

/* ── no page draws its own ── what is left today, per file: pagers, steps inside one page, and the areas not yet moved. A number may only go down. */
const LEFT = { 'accounts-start.js': 1, 'bank-group-window.js': 1, 'bank-hub-links.js': 1, 'books-acting.js': 2, 'books-grant-api.js': 1, 'books-grant-asks.js': 1, 'books-grant-member.js': 1, 'books-head.js': 2, 'cap-attention.js': 1, 'cap-bank-opening.js': 3, 'cap-bank.js': 2, 'cap-books-risk.js': 1, 'cap-books.js': 3, 'cap-entry.js': 1, 'chit-sheet.js': 2, 'list-ctl.js': 1, 'page-more-ui.js': 1, 'shell.js': 1, 'step-flow.js': 1, 'ui.js': 1 };
const OWN_BACK = /(←|‹)\s*(['"]\s*\+|[A-Z])|(tx|words|T)\('Back( to[^']*)?'/;
const html = require('../e2e/lib/page-text.cjs').pageText('accounts.html');
const loaded = [...new Set([...html.matchAll(/src="\/?app\/([\w.-]+\.js)/g)].map((m) => m[1]))].filter((n) => n !== 'way-back.js');
ok('the page loads the helper', /app\/way-back\.js/.test(html));
for (const name of loaded) {
  const count = fs.readFileSync(path.join(APP, name), 'utf8').split('\n').filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && OWN_BACK.test(line)).length;
  ok(name + ' draws no new way back of its own (has ' + count + ', may have ' + (LEFT[name] || 0) + ')', count <= (LEFT[name] || 0));
}

console.log('\n  ' + (fail ? '✗ ' : '✓ ') + pass + ' passed · ' + (pass + fail) + ' checks');
process.exit(fail ? 1 : 0);
