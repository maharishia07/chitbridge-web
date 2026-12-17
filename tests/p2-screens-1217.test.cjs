'use strict';
/* P2 SCREENS 17 Dec 2026 (walk WALK-2026-12-14-fable-sitx3 rows 11 22 24 25 35 49 57; WALK-2026-12-16-realbooks-local row 17). Each check fails when its fix is undone.
   Run: node tests/p2-screens-1217.test.cjs */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const app = path.join(__dirname, '..', 'public', 'app');
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8').replace(/\r\n/g, '\n');
const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'accounts.html'), 'utf8').replace(/\r\n/g, '\n');
let ran = 0; const ok = (what) => { ran++; console.log('ok  ' + what); };

/* rows 11 + 25 · the browser Back closes an open popup that holds nothing typed, and stays on the page (behaviour, run in a vm with a small fake page).
   ONE helper holds the history step: cbConfirmHoldBack in cb-words.js (CBConfirm uses it too); sheet-dialog.js calls it and has no popstate of its own. */
{
  const words = read('cb-words.js'), at = words.indexOf('function cbConfirmHoldBack(');
  assert.ok(at > 0, 'cb-words.js owns cbConfirmHoldBack'); assert.strictEqual(words.split('function cbConfirmHoldBack(').length, 2, 'one copy of the helper');
  let depth = 0, end = words.indexOf('{', at); for (; end < words.length; end++) { if (words[end] === '{') depth++; else if (words[end] === '}' && --depth === 0) break; }
  const sheet = read('sheet-dialog.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/popstate|pushState/.test(sheet), 'sheet-dialog.js holds no history step of its own: it calls cbConfirmHoldBack');
  const listeners = {}, observers = [], pushes = [];
  const dialog = { id: 'acc_sheet', open: true, _cbTouched: false, closed: 0, matches: () => true, hasAttribute: () => true, querySelector: () => null, querySelectorAll: () => [], contains: () => false, close() { this.open = false; this.closed++; } };
  const document = { activeElement: null, body: {}, documentElement: {}, addEventListener: (n, f) => { listeners[n] = f; }, querySelectorAll: (sel) => (sel === 'dialog[open]' && dialog.open ? [dialog] : []), getElementById: () => null };
  const win = { document, history: { state: null, pushState(s) { pushes.push(s); this.state = s; }, back() {} }, location: { href: 'http://x/accounts.html#todo' }, addEventListener: (n, f) => { listeners['w:' + n] = f; }, removeEventListener: () => {}, setTimeout, tx: (t) => t };
  win.MutationObserver = function (cb) { observers.push(cb); this.observe = () => {}; this.disconnect = () => {}; };
  win.window = win;
  const ctx = vm.createContext(win);
  vm.runInContext(words.slice(at, end + 1), ctx);
  vm.runInContext(read('sheet-dialog.js'), ctx);
  observers[0]([{ target: dialog, oldValue: null }]); /* the popup opened */
  assert.strictEqual(pushes.length, 1, 'opening a popup takes one history step');
  listeners['w:popstate']();
  assert.strictEqual(dialog.closed, 1, 'Back closes the popup that holds nothing typed');
  assert.strictEqual(pushes.length, 1, 'and takes no new step (the page stays)');
}
ok('11/25: Back closes an open, untouched popup through the one helper cbConfirmHoldBack');

/* row 25 · a refused Return keeps the focus in the box */
assert.ok(/reason\.length < 3[\s\S]{0,300}box\.focus\(\)/.test(read('books-held-ok.js')), 'a short reason is refused in the page and the focus goes back to the text box');
ok('25: Return with a short reason says why and focuses the box');

/* row 22 · a phone has a Menu button with a word (the one toggle), and the rail opens with its names */
assert.ok(/tx\(phoneMq\.matches \? 'Menu' : 'Collapse'\)/.test(page), 'the toggle says Menu on a phone');
assert.ok(/if \(phoneMq\.matches\) \{ const on = document\.body\.classList\.toggle\('nav-words'\)/.test(page), 'on a phone the toggle opens the rail with its words');
{
  const css = read('accounts-page.css');
  assert.ok(/body\.nav-words \.side\{[^}]*position:fixed/.test(css) && /body\.nav-words \.side \.label\{display:inline\}/.test(css), 'nav-words shows the names');
  assert.ok(/\.side \.label\{display:none\}#toggleNav\{display:flex/.test(css), 'the toggle stays visible on the phone rail');
}
ok('22: phone Menu button opens the rail with its words');

/* row 24 · "Open the entries" lands on the waiting entries */
assert.ok(/todoItem\.kind === 'entries_to_ok' && todoShowWaiting\(\)/.test(page), 'todoGo goes to the waiting entries first');
assert.ok(/function todoShowWaiting\(\)[\s\S]{0,400}held-accept-[\s\S]{0,200}scrollIntoView[\s\S]{0,60}focus\(\)/.test(page), 'it scrolls to the first waiting entry and focuses its Accept');
ok('24: Open the entries goes to the waiting entries');

/* row 35 · the Day book row names its entry number */
assert.ok(/entry\.entry_no[\s\S]{0,300}first \+ ' · ' \+ number/.test(read('cap-daybook-view.js')), 'classLine carries the entry number');
ok('35: a Day book row carries its entry number beside the account');

/* row 49 · a list at the end of its scroll hands the wheel to the page */
{
  const css = read('list-ctl-css.js');
  assert.ok(/\.cbl \.cbl-list\{[^']*overscroll-behavior-y:auto/.test(css) && !/\.cbl \.cbl-list\{[^']*overscroll-behavior:contain/.test(css), 'the list chains its wheel to the page');
}
ok('49: the shared list no longer traps the wheel (overscroll chains)');

/* row 57 · a shop with no customers can add one inside the invoice form */
{
  const code = read('books-doc.js');
  assert.ok(/NEW_PARTY, label: .\+ /.test(code) && /CBPartyAdd\.open\(/.test(code) && /onAdded: again/.test(code), 'the form has + New customer, through the one add-party sheet, and reopens with the new party');
}
ok('57: + New customer inside the invoice / bill form');

/* row 53 · Work to approve: the name keeps its words, the amount stays in Total; "event" is not a word on screen */
{
  const code = read('books-actions-view.js');
  assert.ok(/function withoutAmount\(text, totalMinor\)/.test(code) && /return withoutAmount\(String\(body\.narration/.test(code), 'nameOf drops the amount the Total column already says');
  assert.ok(/KIND = \{ event: 'Entry'/.test(code), 'an entry kind has a word');
}
ok('53: Work to approve names the entry without repeating its amount');

/* row 54 · Delegate work: the radio sits left of the role name, the chosen role is in view, Save is sticky */
{
  const css = read('cap-employees.css');
  assert.ok(/\.emp-opt\{display:grid;grid-template-columns:auto minmax\(0,1fr\)/.test(css) && /\.emp-panel>#emp_access_go\{position:sticky/.test(css), 'role rows are radio-left and Save is sticky');
  assert.ok(/chosen\.scrollIntoView/.test(read('cap-employees.js')), 'the current role is scrolled into view');
}
ok('54: Delegate work role list is radio-left, current role in view, Save in view');

/* realbooks 17 · Home Customers = CRM, never Marketing (did not reproduce: pinned) */
{
  const manifest = JSON.parse(read('manifest.json'));
  const cards = []; (function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.id === 'crm' || o.id === 'marketing') cards.push(o); Object.values(o).forEach(walk); } })(manifest);
  assert.strictEqual(cards.find((c) => c.id === 'crm').route, '/crm.html', 'the CRM card opens CRM, no ?app=marketing');
  const customers = (manifest.home2.pillars || []).find((p) => p.id === 'customers');
  assert.ok(customers.ids.includes('crm') && !customers.ids.includes('marketing'), 'the Customers pillar holds CRM, not Marketing');
}
ok('realbooks 17: the Home Customers pillar opens CRM (pinned; does not reproduce)');
console.log(ran + ' checks passed');
