/* tests/ui-copy-inline.test.cjs — the ONE shared Copy icon (CBCopy in app/ui-select.js, CMP074; the owner 10 Dec, Settings › Your identity: "Copy" under every field took a whole row).
 * HAND: the icon is a button with aria-label and tooltip "Copy <field>" (a whole sentence through the string layer, a11y name), it sits on the SAME row as the value (one flex wrapper, value first, icon flex:none,
 *       min-width 0 so a long value shortens or wraps before the icon), at 390 px it is a 44 px tap target, colours are theme tokens only (cream and dark, AA via the tokens); a press copies what the box holds NOW,
 *       shows a tick and "Copied" on the tooltip and the status, resets; a clipboard the browser could not use says "Select it and copy" in words, never silence.
 * GUARD: Your identity draws no hand-written Copy button any more (cap-shop.js mounts CBCopy.field) and settings.html loads ui-select.js. Undo any of these and this is red.
 * Walk evidence for the pixels: e2e shots at 1366 and 390 from the box run.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0;
const ok = async (name, fn) => { await fn(); n++; console.log('  ok   ' + name); };
function load(clipboard) {
  const sb = { tx: (s) => s, txf: (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]), esc: (s) => String(s == null ? '' : s).replace(/"/g, '&quot;'), setTimeout: () => 0, clearTimeout() {}, WeakMap, Promise, navigator: { clipboard } };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(read('public/app/ui-select.js') + '\nthis.CBCopy = CBCopy;', sb);
  return sb;
}
const node = (value, own) => {
  const attrs = {}, status = { textContent: '' };
  if (own != null) attrs['data-copy'] = own;
  return { title: 'Copy Tax number', previousElementSibling: { value }, getAttribute: (k) => (k in attrs ? attrs[k] : k === 'aria-label' ? 'Copy Tax number' : null), setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; }, querySelector: () => status, attrs, status };
};
(async () => {
  const sb = load({ writeText: () => Promise.resolve() });
  await ok('the icon says "Copy <field>" as aria-label and tooltip, and draws no visible Copy word', () => {
    const html = sb.CBCopy.button({ label: 'Tax number', cbsid: 'ACC002-B25', testid: 'vault-copy' });
    assert.ok(/aria-label="Copy Tax number"/.test(html) && /title="Copy Tax number"/.test(html) && /data-testid="vault-copy"/.test(html) && /<svg/.test(html));
    assert.ok(!/>\s*Copy\s*</.test(html), 'no text label under the value');
  });
  await ok('value and icon share ONE row: value first, icon after it, in one flex wrapper', () => {
    const html = sb.CBCopy.field('<input class="inp" value="x">', { label: 'Tax number' });
    assert.ok(/^<span class="cbcopy-field"[^>]*><input[^>]*><button[^>]*class="cbcopy"/.test(html));
    const css = read('public/app/ui-select.js');
    assert.ok(/\.cbcopy-field\{display:flex;align-items:center/.test(css) && /\.cbcopy-field>:first-child\{flex:1 1 auto;min-width:0;overflow-wrap:anywhere\}/.test(css) && /\.cbcopy\{flex:none/.test(css), 'the icon never shrinks; a long value yields first');
  });
  await ok('390 px: a 44 px tap target; colours are theme tokens (cream and dark), focus ring for a11y', () => {
    const css = read('public/app/ui-select.js');
    assert.ok(/@media \(max-width:600px\)\{\.cbcopy\{width:44px;height:44px/.test(css) && /var\(--line/.test(css) && /var\(--card/.test(css) && /:focus-visible\{outline:2px solid var\(--accent/.test(css));
  });
  await ok('a press copies what the box holds now, shows Copied, and says so in the status', async () => {
    let copied = null;
    const page = load({ writeText: (t) => { copied = t; return Promise.resolve(); } }), el = node('27 123 456 789');
    assert.strictEqual(await page.CBCopy.press(el), true);
    assert.strictEqual(copied, '27 123 456 789');
    assert.ok(el.attrs['data-state'] === 'copied' && el.title === 'Copied' && el.status.textContent === 'Copied');
  });
  await ok('a clipboard the browser refuses (or lacks) says "Select it and copy" in words, never silence', async () => {
    for (const clip of [{ writeText: () => Promise.reject(new Error('no')) }, undefined]) {
      const el = node('abc');
      assert.strictEqual(await load(clip).CBCopy.press(el), false);
      assert.ok(el.title === 'Select it and copy' && el.status.textContent === 'Select it and copy' && el.attrs['data-state'] === 'refused');
    }
  });
  await ok('an empty value copies nothing and shows nothing', async () => {
    const el = node('');
    assert.strictEqual(await sb.CBCopy.press(el), false);
    assert.ok(!el.attrs['data-state']);
  });
  await ok('GUARD: Your identity mounts the shared icon, draws no Copy button of its own, and settings.html loads it', () => {
    const shop = read('public/app/cap-shop.js');
    assert.ok(shop.includes('CBCopy.field(valueHtml,') && !/vaultCopyButton|vaultCopyRow|vault-copy" title/.test(shop));
    assert.ok(pageText('settings.html').includes('<script src="/app/ui-select.js"></script>'));
  });
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
