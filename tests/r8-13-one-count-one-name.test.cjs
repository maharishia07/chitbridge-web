/* tests/r8-13-one-count-one-name.test.cjs: R8-13 (Fable walk R8, 29 Nov 2026): the Day book showed "11 no source" on the attention strip and "11 No receipt" on the summary chip and every row: one count, two names.
 * The strip now reads the chip's own words (CBEvidence.words). Runs the real files in a stub window, mounts the strip with the walk's counts, and changes the chip word:
 * the strip must follow it (fails when the strip keeps its own spelling again).
 * OWNS: the guard for R8-13. CALLED BY: ci (node tests/*.test.cjs). */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const node = () => ({ appendChild() {}, setAttribute() {}, style: {} });
function windowWith(chipWord) {
  const doc = { createElement: node, addEventListener() {}, head: node(), getElementById: () => null, querySelector: () => null };
  const root = { document: doc, tx: (s) => s };
  root.window = root;
  vm.runInNewContext(read('cap-evidence.js'), root, { filename: 'cap-evidence.js' });
  if (chipWord) root.CBEvidence.words.nodoc = chipWord;
  root.esc = (s) => String(s); root.escJs = (s) => String(s);
  root.api = () => Promise.resolve({ no_tax_invoice: 0, no_file: 2, no_source: 11, open_queries: 0 });
  vm.runInNewContext(read('cap-attention.js'), root, { filename: 'cap-attention.js' });
  return root;
}
async function strip(root) {
  const attrs = { 'data-from': '2026-10-01', 'data-to': '2026-10-31' };
  const host = { id: 'h', innerHTML: '', getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; } };
  root.CBAttention.mount(host, { from: '2026-10-01', to: '2026-10-31' });
  await new Promise((r) => setImmediate(r));
  return host.innerHTML;
}
(async () => {
  const real = await strip(windowWith());
  assert.match(real, /<b>11<\/b> no receipt/, 'the strip names the 11 as the chip does: no receipt (got ' + real + ')');
  assert.doesNotMatch(real, /no source/, 'no second name for the same count');
  const moved = await strip(windowWith('No papers'));
  assert.match(moved, /<b>11<\/b> no papers/, 'the strip follows the chip word, it keeps none of its own');
  console.log('  ok  R8-13 one count, one name');
})().catch((e) => { console.error(e); process.exit(1); });
