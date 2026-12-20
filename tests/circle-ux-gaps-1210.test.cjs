/* tests/circle-ux-gaps-1210.test.cjs — ACC-511 and the Day book at 390 (walk 10 Dec circle).
 * ACC-511: opening Ledgers folded the app's menu to an icon rail with its toggle HIDDEN, so To do, Bank, Day book had no visible names and no way back (the walk's menu clicks timed out on 9 screens).
 *   The toggle is visible now and opens the menu with its words (body.lg-names); the rail stays the default so the open ledger's toolbar keeps its room (walk payments.cjs at 1366).
 * Day book at 390: "amounts in" lives in the stepper slot (one band with ‹ › + Entry, not a row of its own); a clamped narration carries the cbl-clamp2 class and the view's
 *   tap handler (cap-daybook-view.js onTap) opens it on a tap and closes it on the next; the Words row shares its first line between the date, chips and amount.
 * GUARD: put the unscoped lg-on fold back, drop the slot copy, or take the click step out of the chain and each case below goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const css = read('public/app/accounts-page.css'), view = read('public/app/cap-daybook-view.js'), books = read('public/app/cap-books.js'), dbcss = read('public/app/cap-daybook.css');

ok('ACC-511: the Ledgers icon-rail fold yields to body.lg-names, and the sidebar toggle is no longer hidden on Ledgers', () => {
  const rule = css.split('\n').find((line) => line.startsWith('@media (min-width:761px){body.lg-on:not(.lg-names) .nav-grp'));
  assert.ok(rule, 'the fold rule must be scoped to body.lg-on:not(.lg-names)');
  assert.ok(!css.includes('body.lg-on #toggleNav{display:none}') && !rule.includes('#toggleNav'), 'the toggle is hidden again');
  assert.ok(!css.includes('body.lg-on .side{width:68px}'), 'an unconditional lg-on rail is back');
});
ok('ACC-511: accounts.html wires the toggle to lgNamesToggle on Ledgers and clears lg-names elsewhere', () => {
  const page = pageText('accounts.html');
  assert.ok(page.includes("return lgNamesToggle();") && page.includes("document.body.classList.remove('lg-names')"));
});
ok('Day book: "amounts in" is drawn by the stepper slot, once, and no longer by the View-as strip', () => {
  assert.ok(/data-testid="db-amounts-in"/.test(books) && !/db-amounts-in/.test(view));
  assert.ok(/#bk_dvlist\.cbl:not\(#_\) \.cbl-title \.cbl-slot \[data-testid="db-amounts-in"\] \{ display: none; \}/.test(dbcss)); /* 10-11 Dec (three bands before the first entry): the slot copy stays the one place it is drawn and is hidden: the shop has one currency */
});
ok('Day book: the narration is a cbl-clamp2 line, clamped to 2 lines on a phone, open on .open', () => {
  assert.ok((view.match(/class="cbl-clamp2"/g) || []).length === 2);
  assert.ok(/\.cbl-clamp2 \{[^}]*-webkit-line-clamp: 2/.test(dbcss) && /\.cbl-clamp2\.open \{[^}]*-webkit-line-clamp: unset/.test(dbcss));
});
ok('Day book: the Words row puts the date, chips and amount on one first line', () => {
  const listCss = read('public/app/list-ctl-css.js'); /* #1132 (11 Dec) generalised the Day book's own rule into the shared list: 461-700px the words share the first line with the amount; at 460 and under the amount rides the first line and the words take the line below */
  assert.ok(/@container list \(min-width: 461px\) and \(max-width: 700px\)\{[^@]*\.cbl \.cbl-lines \.cbl-lflow\{flex:1 1 0;order:0\}\.cbl \.cbl-lines \.cbl-lamt\{order:1;margin-inline-start:0\}/.test(listCss) && /\.cbl \.cbl-lline\{flex-wrap:wrap\}\.cbl \.cbl-lamt\{margin-inline-start:auto\}\.cbl \.cbl-lflow\{flex:1 1 100%;order:2\}/.test(listCss));
});

/* the Day book's tap handler, run on a fake line: a cut line opens (and ends the click), an open line closes, a line that fits is left to the row */
const sb = { window: {}, console, tx: (s) => s, txf: (s) => s, document: { addEventListener() {}, querySelectorAll: () => [] } };
sb.window = sb; vm.createContext(sb);
vm.runInContext(view, sb);
const line = (sh, ch, open) => { const cls = new Set(open ? ['open'] : []); return { classList: { contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, scrollHeight: sh, clientHeight: ch, parentNode: null }; };
const tap = (el) => { const ev = { stopped: false, stopPropagation() { this.stopped = true; }, target: { closest: () => el } }; sb.CBDayView.onTap(ev); return ev; };
ok('onTap: a cut line (scrollHeight over clientHeight) opens and ends the click; the next tap closes it', () => {
  const el = line(60, 36);
  assert.ok(tap(el).stopped); assert.ok(el.classList.contains('open'));
  assert.ok(tap(el).stopped); assert.ok(!el.classList.contains('open'));
});
ok('onTap: a line that fits is not a target (the row opens as before)', () => {
  const el = line(36, 36), ev = tap(el);
  assert.ok(!ev.stopped && !el.classList.contains('open'));
});
ok('onTap is wired as a capture click listener when the view starts watching', () => {
  assert.ok(view.includes("root.document.addEventListener('click', onTap, true)"));
});
const shop = read('public/app/cap-shop.js');
ok('SET-96 identity: a label is plain text (vault-label), not the boxed name input; no hand-written Copy word', () => {
  const at = shop.indexOf('if (vaultPlain() && row.name)');
  assert.ok(at > 0 && shop.slice(at, at + 400).includes('data-testid="vault-label"'));
  assert.ok(!shop.includes("tx('Copy')") && !shop.includes('>Copy<') && !shop.includes("'Copied'"), 'a Copy word button is back in cap-shop.js');
  assert.ok(shop.includes('CBCopy.field(valueHtml'));
});
ok('CBCopy: the icon is hidden while the value is empty (data-empty), for every user of the icon; an icon with its own text always shows', () => {
  const sel = read('public/app/ui-select.js');
  assert.ok(sel.includes('.cbcopy[data-empty]{display:none}'));
  assert.ok(sel.includes("node.getAttribute('data-copy') === null && !textOf(node).trim()"));
  assert.ok(sel.includes("['input', 'change', 'focusin']") && sel.includes('MutationObserver'));
  assert.ok(shop.includes("CBCopy.sync(document.getElementById('vaulthost'))"));
});
console.log(n + ' passed');
