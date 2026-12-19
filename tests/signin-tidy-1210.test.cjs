/* signin-tidy-1210.test.cjs — the owner's walk notes 10 Dec 22:00 (sit-au).
 * OWNS    guards: ONE "More ways to sign in" per sign-in window · the header and band Sign in doors hide while the window is on screen (one rule, in the shell)
 *         · the register mobile step sends NO code (phone optional, no SMS: PM/ATHI-DECISIONS bf8e9752f) and keeps testid reg-second-later · the sign-in box does not offer a mobile
 * Run: node tests/signin-tidy-1210.test.cjs (CI runs it)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
const body = (src, start, end) => { const i = src.indexOf(start), j = src.indexOf(end, i + 1); assert.ok(i >= 0 && j > i, 'anchor missing: ' + start); return src.slice(i, j); };
let n = 0;
const it = (what, fn) => { fn(); n++; console.log('  ok  ' + what); };

const ui = read('app/signin-ui.js');
it('one "More ways" per sign-in window: the method slots no longer draw the row, paint() draws door.more once', () => {
  assert.ok(!/soonRow\(/.test(body(ui, 'function methodSlotsHtml', 'function openProvider')), 'methodSlotsHtml must not draw soonRow (the row came twice)');
  assert.strictEqual(ui.split('door.more').length - 1, 1, 'paint() draws door.more exactly once');
  assert.strictEqual(ui.split("soonParts('signin'").length - 1, 1, 'the sign-in window asks soonParts once');
});
it('the sign-in box does not offer a mobile (no SMS is wired)', () => {
  const m = ui.match(/\bid: '([^']*)'/);
  assert.ok(m && !/mobile/i.test(m[1]), 'label: ' + (m && m[1]));
});
const shell = read('app/shell.js');
it('one rule in the shell hides the avatar Sign in and the Home band Sign in while the window is shown', () => {
  assert.ok(/\.cbsh:has\(\.cbsh-signin:not\(:empty\)\) \.cbav-signin/.test(shell));
  assert.ok(/\.cbsh:has\(\.cbsh-signin:not\(:empty\)\) \[data-testid="ix2-door-signin"\]/.test(shell));
});
const reg = read('app/register-country.js');
it('the register mobile step sends no code, keeps reg-second-later as the quiet button', () => {
  const step = body(reg, 'function regSecondHtml', "/* ── the form's own checks");
  assert.ok(!/\/code|\/verify|Send the code/.test(step), 'no code is sent');
  assert.ok(/data-testid="reg-second-later"/.test(step) && /class="btn quiet"/.test(step));
  assert.ok(/data-testid="reg-second-go"/.test(step) && /testid: 'reg-second-mobile'/.test(step)); /* the box is drawn by the shared ui.field (SCR053-U07), which writes the data-testid */
  assert.ok(/\.btn\.quiet\{/.test(read('app.html')), 'the quiet button style exists');
});
console.log(n + ' passed');
