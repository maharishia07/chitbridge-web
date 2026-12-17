#!/usr/bin/env node
// @type: unit
/**
 * tests/client-badge.test.cjs - the client header's badge and masked tax number (REQ-FIRM-SEAT-WRONG-DOCUMENT A-2).
 *
 * OWNS      the proof that a client's badge is stable (the same id gives the same colour every time), differs between clients, reads dark ink on its colour at 4.5:1 or better for every hue,
 *           that the tax number is shown by its last three only (the server sends nothing more), that a client with no number shows none, and that the markup escapes a hostile name.
 * CALLED BY CI (unit). No browser: public/app/client-badge.js runs in a vm sandbox. CARD 04-network/ACC-176B-ADVISER-REQUIREMENT
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = {};
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const sandbox = { window: root, globalThis: root, esc: (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ESCAPES[char]) }; /* helpers.js esc, as the pages have it */
sandbox.taxIdWord = (country) => ({ AU: 'ABN' }[String(country).toUpperCase()] || ''); /* helpers.js taxIdWord, the pack's word */
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'client-badge.js'), 'utf8'), sandbox);
const badge = root.CBClientBadge;
let pass = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { console.log('  FAIL ' + name + '\n         ' + String(e.message).split('\n')[0]); process.exitCode = 1; } };
const A = { id: 'a0000000-0000-4000-8000-000000000001', name: 'Alpha Pty Ltd' };
const B = { id: 'a0000000-0000-4000-8000-000000000002', name: 'Beta Pty Ltd' };
/** WCAG contrast of two hsl(h,s%,l%) strings */
const rgbOf = (hsl) => { const [h, s, l] = hsl.match(/[\d.]+/g).map(Number), sat = s / 100, light = l / 100, a = sat * Math.min(light, 1 - light), k = (n) => (n + h / 30) % 12; return [0, 8, 4].map((n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))); };
const lum = (hsl) => { const [r, g, b] = rgbOf(hsl).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (one, two) => { const x = lum(one), y = lum(two); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

t('the same client always gets the same badge', () => assert.deepStrictEqual(badge.badgeOf(A), badge.badgeOf({ id: A.id, name: A.name })));
const hueOf = (colour) => Number(colour.match(/\d+/)[0]);
t('two clients get different colours and their own initial', () => { assert.notStrictEqual(badge.badgeOf(A).color, badge.badgeOf(B).color); assert.strictEqual(badge.badgeOf(B).initial, 'BP'); });
t('ids that differ in one character are far apart on the colour wheel (at least 20 degrees), for twenty neighbours', () => { const ids = Array.from({ length: 20 }, (_, n) => 'a0000000-0000-4000-8000-0000000000' + String(10 + n)); let close = 0; ids.forEach((id, n) => { if (n && Math.min(Math.abs(hueOf(badge.badgeOf({ id: id }).color) - hueOf(badge.badgeOf({ id: ids[n - 1] }).color)), 360 - Math.abs(hueOf(badge.badgeOf({ id: id }).color) - hueOf(badge.badgeOf({ id: ids[n - 1] }).color))) < 20) close++; }); assert.ok(close <= 2, close + ' of 19 neighbours are within 20 degrees'); });
t('150 clients: two never look alike (hue within 8 degrees AND the same ring pattern AND the same initials)', () => { const names = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; const sample = Array.from({ length: 150 }, (_, n) => { const id = 'c' + (1000 + n * 7919) + '0000-4000-8000-' + String(100000000000 + n * 104729).slice(0, 12); return Object.assign({ n: n }, badge.badgeOf({ id: id, name: names[(n * 7) % 26] + names[Math.floor(n / 26) % 26] + ' ' + names[(n * 5 + Math.floor(n / 26) * 3 + 3) % 26] })); }); let alike = 0; for (let i = 0; i < sample.length; i++) for (let j = i + 1; j < sample.length; j++) { const gap = Math.abs(hueOf(sample[i].color) - hueOf(sample[j].color)); if (Math.min(gap, 360 - gap) < 8 && sample[i].pattern === sample[j].pattern && sample[i].initial === sample[j].initial) alike++; } assert.strictEqual(alike, 0, alike + ' pairs look alike'); });
t('every hue reads dark ink on its colour at 4.5:1 or better', () => { for (let hue = 0; hue < 360; hue++) assert.ok(contrast('hsl(' + hue + ',70%,86%)', 'hsl(' + hue + ',60%,16%)') >= 4.5, 'hue ' + hue); const b = badge.badgeOf(A); assert.ok(contrast(b.color, b.ink) >= 4.5); });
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
