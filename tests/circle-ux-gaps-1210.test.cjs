/* tests/circle-ux-gaps-1210.test.cjs — ACC-511 and the Day book at 390 (walk 10 Dec circle).
 * ACC-511: opening Ledgers folded the app's menu to an icon rail at ANY width (body.lg-on), so To do, Bank, Day book had no visible names and the walk's menu clicks
 *   timed out on 9 screens. The fold now applies only up to 1100 px (where the tree is an overlay and room is short); above it the menu keeps its words.
 * Day book at 390: "amounts in" lives in the stepper slot (one band with ‹ › + Entry, not a row of its own); a clamped narration carries the cbl-clamp2 class and the list's
 *   own click step (list-ctl-click.js onClickMore) opens it on a tap and closes it on the next; the Words row shares its first line between the date, chips and amount.
 * GUARD: put the unscoped lg-on fold back, drop the slot copy, or take the click step out of the chain and each case below goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const css = read('public/app/accounts-page.css'), view = read('public/app/cap-daybook-view.js'), books = read('public/app/cap-books.js'), dbcss = read('public/app/cap-daybook.css'), click = read('public/app/list-ctl-click.js');

ok('ACC-511: the Ledgers icon-rail fold of the menu words is scoped to 761-1100 px, never above', () => {
  assert.ok(css.includes('@media (min-width:761px) and (max-width:1100px){body.lg-on .nav-grp{display:none}'));
  assert.ok(!/@media \(min-width:761px\)\{body\.lg-on \.nav-grp/.test(css), 'an unscoped lg-on fold is back');
  assert.ok(/@media \(min-width:761px\) and \(max-width:1100px\)\{body\.lg-on[^}]*body\.lg-on \.side \.label/.test(css), 'the label hiding rides the same scoped media');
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

/* the click step, run on a fake list: a cut line opens, an open line closes, a line that fits and anything else is left to the row */
const sb = { window: {}, console };
sb.window = sb; vm.createContext(sb);
sb.CBListParts = {};
vm.runInContext(read('public/app/list-ctl-click.js'), sb);
const parts = sb.CBListParts.click;
const fits = (extra) => { const cls = new Set(extra.cls || []); const line = { classList: { contains: (c) => cls.has(c), toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) }, scrollHeight: extra.sh, clientHeight: extra.ch, parentNode: { removeAttribute: (a) => { line.removed = a; } } }; return line; };
const tap = (line) => { let stopped = null; const ev = { target: { closest: (s) => (s === '.cbl-clamp2' ? line : null) } }; const list = { el: { contains: () => true }, r: {}, s: {}, o: {} }; try { parts.onClick(list, ev); } catch (e) { stopped = e; } return stopped; };
ok('onClickMore: a cut line (scrollHeight over clientHeight) gets .open; a second tap closes it', () => {
  const line = fits({ sh: 60, ch: 36 });
  tap(line); assert.ok(line.classList.contains('open')); assert.strictEqual(line.removed, 'data-cut');
  tap(line); assert.ok(!line.classList.contains('open'));
});
ok('onClickMore: a line that fits is not a target (the row opens as before)', () => {
  const line = fits({ sh: 36, ch: 36 });
  tap(line); assert.ok(!line.classList.contains('open'));
});
ok('onClickMore is the FIRST step of the click chain', () => {
  assert.ok(/steps = \[onClickMore, onClickRow,/.test(click));
});
const shop = read('public/app/cap-shop.js');
ok('SET-96 identity: a label is plain text (vault-label), not the boxed name input, on the identity-only card; no hand-written Copy word', () => {
  assert.ok(/vaultPlain() && row.name)s*return '<div data-testid="vault-field"[^]*?data-testid="vault-label"/.test(shop));
  assert.ok(!/tx('Copy')|>Copy<|'Copied'/.test(shop), 'a Copy word button is back in cap-shop.js');
  assert.ok(/CBCopy.field(valueHtml/.test(shop));
});
ok('CBCopy: the icon is hidden while the value is empty (data-empty), for every user of the icon; an icon with its own text always shows', () => {
  const sel = read('public/app/ui-select.js');
  assert.ok(sel.includes('.cbcopy[data-empty]{display:none}'));
  assert.ok(/function sync(scope)[^]*data-copy') === null && !textOf(node).trim()/.test(sel));
  assert.ok(/['input', 'change', 'focusin']/.test(sel) && /MutationObserver/.test(sel));
  assert.ok(/CBCopy.sync(document.getElementById('vaulthost'))/.test(read('public/app/cap-shop.js')));
});
console.log(n + ' passed');
