/* tests/circle-ux-gaps-1210.test.cjs — ACC-511 and the Day book at 390 (walk 10 Dec circle).
 * ACC-511: opening Ledgers folded the app's menu to an icon rail at ANY width (body.lg-on), so To do, Bank, Day book had no visible names and the walk's menu clicks
 *   timed out on 9 screens. The fold now applies only up to 1332 px (the menu 232 + the 1100 px the tree needs beside the list); above it the menu keeps its words.
 * Day book at 390: "amounts in" lives in the stepper slot (one band with ‹ › + Entry, not a row of its own); a clamped narration carries the cbl-clamp2 class and the view's
 *   tap handler (cap-daybook-view.js onTap) opens it on a tap and closes it on the next; the Words row shares its first line between the date, chips and amount.
 * GUARD: put the unscoped lg-on fold back, drop the slot copy, or take the click step out of the chain and each case below goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const css = read('public/app/accounts-page.css'), view = read('public/app/cap-daybook-view.js'), books = read('public/app/cap-books.js'), dbcss = read('public/app/cap-daybook.css');

ok('ACC-511: the Ledgers icon-rail fold of the menu words is scoped to 761-1332 px, never above', () => {
  assert.ok(css.includes('@media (min-width:761px) and (max-width:1332px){body.lg-on .nav-grp{display:none}'));
  assert.ok(!/@media \(min-width:761px\)\{body\.lg-on \.nav-grp/.test(css), 'an unscoped lg-on fold is back');
  assert.ok(/@media \(min-width:761px\) and \(max-width:1332px\)\{body\.lg-on[^}]*body\.lg-on \.side \.label/.test(css), 'the label hiding rides the same scoped media');
});
ok('Day book: "amounts in" is drawn by the stepper slot, once, and no longer by the View-as strip', () => {
  assert.ok(/data-testid="db-amounts-in"/.test(books) && !/db-amounts-in/.test(view));
  assert.ok(/#bk_dvlist \.cbl-title \.cbl-slot \[data-testid="db-amounts-in"\]/.test(dbcss));
});
ok('Day book: the narration is a cbl-clamp2 line, clamped to 2 lines on a phone, open on .open', () => {
  assert.ok((view.match(/class="cbl-clamp2"/g) || []).length === 2);
  assert.ok(/\.cbl-clamp2 \{[^}]*-webkit-line-clamp: 2/.test(dbcss) && /\.cbl-clamp2\.open \{[^}]*-webkit-line-clamp: unset/.test(dbcss));
});
ok('Day book: the Words row puts the date, chips and amount on one first line', () => {
  assert.ok(/#bk_dvlist \.cbl-lines \.cbl-lflow \{ flex: 1 1 0; order: 0/.test(dbcss) && /#bk_dvlist \.cbl-lines \.cbl-lamt \{ order: 1/.test(dbcss));
});

/* the Day book's tap handler, run on a fake line: a cut line opens (and ends the click), an open line closes, a line that fits is left to the row */
const sb = { window: {}, console, document: { addEventListener() {}, querySelectorAll: () => [] } };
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
