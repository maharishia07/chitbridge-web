/* tests/set96-identity-menu.test.cjs — SET-96 (walk 10 Dec circle): "Your identity" (legal name, ABN, address) had no menu entry on Settings; the walk could only
 * find it by typing /settings.html#/shop. It is a named entry of the Settings side menu (the SECTIONS registry in settings.html),
 * right after Your business, and opening it lands on the identity block of the one business page (CBShop focus). Both directions: Your business
 * itself still opens at the top (no focus). GUARD: delete the SECTIONS row, the screen id or the focus hand-over and this fails.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const html = pageText('settings.html'), shop = read('public/app/cap-shop.js');
let n = 0;
const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };
const keys = [...html.matchAll(/\{ k: '([a-z]+)', label: '([^']+)'/g)].map((m) => m[1] + ':' + m[2]);

ok('the Settings menu names Your identity, straight after Your business', () => {
  const at = keys.indexOf('identity:Your identity');
  assert.ok(at > 0, 'no Your identity row in SECTIONS: ' + keys.join(' | '));
  assert.strictEqual(keys[at - 1], 'shop:Your business');
});
ok('the section opens the business page with the identity focus; Your business does not', () => {
  assert.ok(html.includes("CBShop.mount(host, { focus: section === 'identity' ? 'identity' : '' })"));
});
ok('the page honours the focus: the identity heading is scrolled into view', () => {
  assert.ok(shop.includes("shopCardState.focus = (o && o.focus) || ''"));
  assert.ok(/shopCardState\.focus === 'identity'[\s\S]{0,200}shop-forms-title[\s\S]{0,120}scrollIntoView/.test(shop));
});
ok('the screen-id registry carries the row (every frame section has a code)', () => {
  assert.ok(/\['SET\d+', 'identity', 'Your identity'/.test(read('public/app/screen-id.js')));
});
console.log(n + ' passed');
