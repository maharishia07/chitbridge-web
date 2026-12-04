/* tests/evidence-one-count.test.cjs — AW-14 (walk 3 Dec 2026, sit-au, Day book): "Needs attention: 1 no receipt" and the head chip "2 No receipt" on the SAME screen.
 * Two counts: the strip's (the server's attentionIn over the range: opening entries out, accepted bank lines sourced) and the head chip's (the rows this page held).
 * HAND: the strip answers no_source 1, no_file 25; the page holds 2 rows with no source (one the opening entry the server leaves out) → the chip and the Evidence
 * filter both say 1 No receipt and 25 No file, the strip's numbers; with no strip on the page (a read-only seat) the filter counts the rows it holds.
 * GUARD: a second place that counts the evidence states over rows (n[s.key] / count[st.key]) in cap-books.js, or bkEvSummary counting rows, fails here.
 * EVIDENCE_MUTATE=rows makes bkEvCounts ignore the server counts (the fix undone) and this test goes red.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };

/** the source of one top-level function of a file, from its `function name(` to the next top-level `function ` */
function fnText(src, name) {
  const at = src.indexOf('\nfunction ' + name + '(');
  assert.ok(at >= 0, name + ' is in the file');
  const next = src.indexOf('\nfunction ', at + 10);
  return src.slice(at, next < 0 ? src.length : next);
}

let books = read('public/app/cap-books.js');
if (process.env.EVIDENCE_MUTATE === 'rows') books = books.replace('return server ? Object.assign(n, server) : n;', 'return n;');
const attention = read('public/app/cap-attention.js');

/* the strip, mounted with a server answer, as the Day book mounts it */
const host = { id: 'bk_attn_db', innerHTML: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } };
const answer = { from: '2026-07-01', to: '2027-06-30', total: 40, no_tax_invoice: 0, no_file: 25, no_source: 1, open_queries: null, needs: 0 };
const sb = { esc: String, escJs: String, tx: (s) => s, document: { getElementById: () => host, head: { appendChild() {} }, createElement: () => ({}) } };
sb.window = sb;
sb.api = () => ({ then: (done) => done(answer) });
vm.createContext(sb);
vm.runInContext(attention, sb);

/* the Day book's counting functions, run over two rows with no source (no doc, no bank line, no file) and 25 with a document and no file */
const parts = ['bkEvCounts', 'bkDvEvState', 'bkDvClaimReturn', 'bkDvEvidenceFilter', 'bkEvSummary'].map((f) => fnText(books, f)).join('\n');
const stateOf = (ev) => (ev.flag === 'no_tax_invoice' ? { key: 'flag' } : ev.count > 0 ? { key: 'held' } : ev.doc ? { key: 'none' } : { key: 'nodoc' });
Object.assign(sb, { BK: { ev: {}, dvTie: null }, CBEvidence: { stateOf, words: { flag: 'No tax invoice', none: 'No file', nodoc: 'No receipt' } } });
vm.runInContext(parts, sb);
const rows = [{ entry_id: 'open', evidence: { count: 0 } }, { entry_id: 'j1', evidence: { count: 0 } }];
for (let i = 0; i < 25; i++) rows.push({ entry_id: 'b' + i, evidence: { count: 0, doc: 'd' + i } });

ok('before the strip has read: no head chip (never a count of the rows held)', () => {
  const notices = [];
  sb.bkEvSummary(notices);
  assert.strictEqual(notices.length, 0);
});

sb.CBAttention.mount(host, { from: answer.from, to: answer.to });

ok('the strip says 1 no receipt (the server count)', () => {
  assert.ok(/<b>1<\/b> no receipt/.test(host.innerHTML), host.innerHTML);
});
ok('the head chip says the SAME 1 No receipt and 25 No file, not the 2 rows held', () => {
  const notices = [];
  sb.bkEvSummary(notices);
  assert.strictEqual(notices.length, 1);
  assert.strictEqual(notices[0].text, '25 No file · 1 No receipt');
});
ok('the Evidence filter option says No receipt · 1 too', () => {
  const labels = sb.bkDvEvidenceFilter(rows).options.map((o) => o.label);
  assert.ok(labels.indexOf('No receipt · 1') >= 0 && labels.indexOf('No file · 25') >= 0, labels.join(' | '));
});
ok('no strip on the page (a read-only seat): the filter counts the rows it holds', () => {
  const saved = sb.CBAttention;
  sb.CBAttention = undefined;
  try {
    const labels = sb.bkDvEvidenceFilter(rows).options.map((o) => o.label);
    assert.ok(labels.indexOf('No receipt · 2') >= 0, labels.join(' | '));
  } finally {
    sb.CBAttention = saved;
  }
});
ok('GUARD: the states are counted over rows in ONE place (bkEvCounts), and bkEvSummary counts no rows', () => {
  const counting = books.split('\n').filter((line) => /\[(s|st|state)\.key\]\s*=\s*\(/.test(line) || /count\[(s|st)\.key\]/.test(line));
  assert.strictEqual(counting.length, 1, 'one counting line, in bkEvCounts: ' + counting.join(' || '));
  assert.ok(fnText(books, 'bkEvCounts').indexOf(counting[0].trim()) >= 0, 'the counting line lives in bkEvCounts');
  const summary = fnText(books, 'bkEvSummary');
  assert.ok(!/forEach|bkDvEvState/.test(summary), 'bkEvSummary reads bkEvCounts, it counts nothing itself');
});
console.log(n + ' passed');
