/* tests/fw2-13-needs-unknown.test.cjs — FW2-13 (walk 2 Dec, still on develop 3 Dec night): the Day book head said "✓ All clear" while the Needs attention strip was
 * still reading (the ⚑ count was 0 before the server answered), and "Nothing waiting on you" stood beside "Needs you · 6" (the line read only the to-do counts).
 * HAND: before the strip reads, CBAttention.needs is null (unknown) and the shared list draws "⚑ Needs you" with no number and never "All clear"; after it reads
 * needs 6 → "Nothing waiting on you" is not said; needs 0 with nothing else waiting → it is.
 * W-13b (BAS header "Needs attention ✓ all evidence in place"): at 0 the strip has no title.
 * GUARD: make needs() 0 again before the read, or drop the needs check from bkNothingWaiting, and this goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
function fnText(src, name) {
  const at = src.indexOf('\nfunction ' + name + '(');
  assert.ok(at >= 0, name);
  return src.slice(at, src.indexOf('\nfunction ', at + 10));
}

const host = { id: 'bk_attn_db', innerHTML: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } };
let answer = null;
const sb = { esc: String, escJs: String, tx: (s) => s, document: { getElementById: () => host, head: { appendChild() {} }, createElement: () => ({}) } };
sb.window = sb;
sb.api = () => ({ then: (done) => { if (answer) done(answer); } }); /* no answer yet = the read is out */
vm.createContext(sb);
vm.runInContext(read('app/cap-attention.js'), sb);
const books = read('app/cap-books.js');
vm.runInContext(fnText(books, 'bkTodoNone') + fnText(books, 'bkNothingWaiting'), sb);
const quiet = { accept: 0, supplier: 0, overdue: 0, cheques: 0, waiting: 0 };

ok('before the strip has read: needs is unknown (null), so nothing is called quiet', () => {
  sb.CBAttention.mount(host, { from: '2026-07-01', to: '2027-06-30' });
  assert.strictEqual(sb.CBAttention.needs('bk_attn_db'), null);
  assert.strictEqual(sb.bkNothingWaiting(quiet, 0), false);
});
ok('6 need you: "Nothing waiting on you" is not said', () => {
  answer = { no_tax_invoice: 6, no_file: 0, no_source: 0, open_queries: 0, needs: 6 };
  sb.CBAttention.mount(host, { from: '2026-07-01', to: '2027-06-30' });
  assert.strictEqual(sb.CBAttention.needs('bk_attn_db'), 6);
  assert.strictEqual(sb.bkNothingWaiting(quiet, 0), false);
  assert.ok(/Needs attention/.test(host.innerHTML), 'W-13b: something to show: the title is there');
});
ok('read and 0, nothing else waiting: it is said', () => {
  answer = { no_tax_invoice: 0, no_file: 0, no_source: 0, open_queries: 0, needs: 0 };
  sb.CBAttention.mount(host, { from: '2026-07-01', to: '2027-06-30' });
  assert.strictEqual(sb.bkNothingWaiting(quiet, 0), true);
  assert.strictEqual(sb.bkNothingWaiting(Object.assign({}, quiet, { accept: 1 }), 0), false);
  assert.ok(/all evidence in place/.test(host.innerHTML) && !/Needs attention/.test(host.innerHTML), 'W-13b: all clear is never under a "Needs attention" title: ' + host.innerHTML);
});
ok('the shared list: an unknown count draws "Needs you" with no number and never "All clear"', () => {
  const ctl = read('app/list-ctl.js');
  assert.ok(/if \(n === null\) return null;/.test(fnText(ctl.replace(/\n  function /g, '\nfunction '), 'needsCount')), 'needsCount keeps unknown');
  const html = fnText(ctl.replace(/\n  function /g, '\nfunction '), 'needsHTML');
  assert.ok(/clear = n === 0 && !on/.test(html) && /esc\(T\(I, 'Needs you'\)\) \+ needsTally\(n\)/.test(html), html.slice(0, 400));
  assert.ok(/function needsTally\(n\) \{ return n === null \? '' : ' · ' \+ n; \}/.test(ctl), 'no number while unknown');
});
console.log(n + ' passed');
