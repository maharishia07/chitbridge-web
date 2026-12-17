#!/usr/bin/env node
// @type: unit
/**
 * tests/client-badge.test.cjs - the client header's badge and masked tax number (REQ-FIRM-SEAT-WRONG-DOCUMENT A-2).
 *
 * OWNS      the proof that a client's badge is stable (the same id gives the same colour every time), differs between clients, reads white-on-colour at 4.5:1 or better for every hue,
 *           that the tax number is shown by its last three only (the server sends nothing more), that a client with no number shows none, and that the markup escapes a hostile name.
 * CALLED BY CI (unit). No browser: public/app/client-badge.js runs in a vm sandbox. CARD 04-network/ACC-176B-ADVISER-REQUIREMENT
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'client-badge.js'), 'utf8'), { window: root, globalThis: root });
const badge = root.CBClientBadge;
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { console.log('  FAIL ' + name + '\n         ' + String(e.message).split('\n')[0]); process.exitCode = 1; } };
const A = { id: 'a0000000-0000-4000-8000-000000000001', name: 'Alpha Pty Ltd' };
const B = { id: 'a0000000-0000-4000-8000-000000000002', name: 'Beta Pty Ltd' };
const contrast = (hue) => { /* white on hsl(hue,60%,28%) */
  const s = 0.6, l = 0.28, k = (n) => (n + hue / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const lin = [f(0), f(8), f(4)].map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 1.05 / (0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] + 0.05);
};

t('the same client always gets the same badge', () => assert.deepStrictEqual(badge.badgeOf(A), badge.badgeOf({ id: A.id, name: A.name })));
t('two clients get different colours and their own initial', () => { assert.notStrictEqual(badge.badgeOf(A).color, badge.badgeOf(B).color); assert.strictEqual(badge.badgeOf(B).initial, 'B'); });
t('every hue reads white at 4.5:1 or better', () => { for (let hue = 0; hue < 360; hue++) assert.ok(contrast(hue) >= 4.5, 'hue ' + hue + ' is ' + contrast(hue)); });
t('the tax number is its last three only, with the country word', () => {
  badge.remember(A.id, { grantor_tax_tail: '123', grantor_country: 'au' });
  assert.strictEqual(badge.maskedTax(A.id), 'ABN ••• 123');
  const part = badge.part(A);
  assert.ok(part.after.includes('ABN ••• 123') && part.said === ', ABN ••• 123' && !/\d{4}/.test(part.after));
});
t('a client with no number on file shows none; one never remembered shows none', () => {
  badge.remember(B.id, { grantor_tax_tail: '', grantor_country: 'AU' });
  assert.strictEqual(badge.maskedTax(B.id), '');
  assert.strictEqual(badge.part(B).after, '');
  assert.strictEqual(badge.maskedTax('never-seen'), '');
});
t('switching remembers each client apart: B never shows A\'s tail', () => {
  badge.remember(B.id, { grantor_tax_tail: '456', grantor_country: 'AU' });
  assert.ok(badge.part(B).after.includes('456') && !badge.part(B).after.includes('123'));
  assert.ok(badge.part(B).before.includes('data-client="' + B.id + '"') && !badge.part(B).before.includes(A.id));
});
t('a hostile name cannot break out of the badge markup', () => assert.ok(!badge.part({ id: 'x', name: '<script>alert(1)</script>' }).before.includes('<script>')));
console.log(pass + ' passed');
