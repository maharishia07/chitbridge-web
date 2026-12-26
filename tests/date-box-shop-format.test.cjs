'use strict';
// @type: unit
/* tests/date-box-shop-format.test.cjs — W-31 / W-51 (walk 3 Dec 2026): the date BOX writes the day in the same format as every label, and the one setting (the reader's Region, cb_locale) changes both.
 * HAND-COMPUTED  3 Dec 2026 in an en-AU shop reads "3 Dec 2026" (label and box), typed "03/12/2026" is 2026-12-03 (day first); the same day in an en-US shop reads "Dec 3, 2026",
 *   and typed "03/12/2026" is 2026-03-12 (month first). "31/02/2026" is no day (null), "3 Dec 2026" is 2026-12-03, a blank is ''.
 * GUARD  every raw type="date" in the auditor-circle files carries data-cbdate (the date box); the count of raw boxes elsewhere only falls (RAW_BASELINE, the follow-up list in the PR).
 * OWNS the date box: public/app/ui-date-face.js dateFace / dateFromTyped (dateWords stays in public/app/ui-field.js). CARD 29-qa-test-tooling-ux-locale-and-design-system/locale */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const PUB = path.join(__dirname, '..', 'public');
let pass = 0;
const ok = (n, f) => { f(); pass++; console.log('  ok   ' + n); };
function world(store) {
  const root = { console, Intl, Date, Math, Object, String, Number, Array, RegExp, JSON, isNaN, Error };
  root.window = root; root.globalThis = root; root.self = root;
  root.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  root.document = { documentElement: { setAttribute() {}, style: {}, lang: '', dir: '' }, addEventListener() {}, querySelectorAll: () => [], getElementById: () => null, head: { appendChild() {} }, createElement: () => ({ style: {}, setAttribute() {} }) };
  root.navigator = { language: 'en-IN', languages: ['en-IN'] };
  root.addEventListener = () => {}; root.setTimeout = setTimeout; root.clearTimeout = clearTimeout; root.requestAnimationFrame = () => {};
  root.tx = (t) => t; root.esc = (t) => String(t);
  const ctx = vm.createContext(root);
  for (const f of ['engine/locale.js', 'app/shop-time.js', 'app/ui.js', 'app/ui-field.js', 'app/ui-date-face.js']) vm.runInContext(fs.readFileSync(path.join(PUB, f), 'utf8'), ctx, { filename: f });
  return root;
}
ok('the label and the date box agree, and the Region setting changes both (AU 3 Dec 2026 -> US Dec 3, 2026)', () => {
  const au = world({ cb_locale: 'en-AU', cb_lang: 'en' }), us = world({ cb_locale: 'en-US', cb_lang: 'en' });
  /* the owner, 26 Dec: the day in two digits everywhere */
  assert.strictEqual(au.CBShopTime.day('2026-12-03'), '03 Dec 2026');
  assert.strictEqual(au.ui.field.dateWords('2026-12-03'), au.CBShopTime.day('2026-12-03'));
  assert.strictEqual(us.CBShopTime.day('2026-12-03'), 'Dec 03, 2026');
  assert.strictEqual(us.ui.field.dateWords('2026-12-03'), us.CBShopTime.day('2026-12-03'));
});
ok('typed text is read in the shop order; ISO, words and blank work; a non-day is refused', () => {
  const au = world({ cb_locale: 'en-AU', cb_lang: 'en' }), us = world({ cb_locale: 'en-US', cb_lang: 'en' });
  assert.strictEqual(au.ui.field.dateFromTyped('03/12/2026'), '2026-12-03');
  assert.strictEqual(us.ui.field.dateFromTyped('03/12/2026'), '2026-03-12');
  assert.strictEqual(au.ui.field.dateFromTyped('2026-12-03'), '2026-12-03');
  assert.strictEqual(au.ui.field.dateFromTyped('3 Dec 2026'), '2026-12-03');
  assert.strictEqual(au.ui.field.dateFromTyped('31/02/2026'), null);
  assert.strictEqual(au.ui.field.dateFromTyped(''), null);
});
ok('ui.field date is the date box: it carries data-cbdate and no echo line', () => {
  const html = world({ cb_locale: 'en-AU' }).ui.field({ mount: 'SHP001-U10', kind: 'date', label: 'Date', id: 'd1' });
  assert.ok(/type="date"/.test(html) && /data-cbdate="1"/.test(html) && html.indexOf('-x"') < 0);
});
const CIRCLE = ['cap-books.js', 'list-ctl.js', 'cap-entry.js', 'cap-opening.js', 'cap-opening-bills.js', 'cap-move-in.js', 'cap-move-in-file.js', 'cap-fx.js', 'cap-country-tax.js', 'books-grant-reports.js'];
const RAW_BASELINE = 32; // raw type="date" boxes outside the circle on 3 Dec 2026 (follow-up list in the PR); lower it with every swap, never raise it
function walk(dir, out) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'vendor') walk(p, out); } else if (/\.(js|html)$/.test(e.name)) out.push(p); } return out; }
ok('GUARD: the auditor-circle files hold no raw date box, and the raw count outside only falls', () => {
  for (const f of CIRCLE) {
    const raw = fs.readFileSync(path.join(PUB, 'app', f), 'utf8').split('\n').filter((l) => /type="date"/.test(l) && !/data-cbdate/.test(l));
    assert.strictEqual(raw.length, 0, f + ' has a native date box that draws in the browser\'s order');
  }
  let count = 0;
  for (const file of walk(PUB, [])) count += fs.readFileSync(file, 'utf8').split('\n').filter((l) => /type="date"/.test(l) && !/data-cbdate/.test(l)).length;
  assert.ok(count <= RAW_BASELINE, 'raw date boxes ' + count + ' > baseline ' + RAW_BASELINE);
});
console.log('\n' + pass + ' passed');
