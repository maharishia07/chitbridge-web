'use strict';
// @type: unit
/**
 * locale-pack-tag.test.cjs - W-36: a country's dates are written in ITS pack's order, from pack data, never the browser's (en-US).
 *
 * OWNS      the proof that CBShopTime (1) writes a pack's sample day in the pack's own tag (NZ: 2 Dec 2026, not Dec 02, 2026), (2) takes the tag from the
 *           server's pack list (usePacks), never a per-country table in code, (3) answers the shop's date tag from the pack when the adopted engine has no
 *           region row for the shop's country, and (4) FAILS for a pack that sends no locale (a new pack cannot ship without one).
 * SCREEN    Country setup's Money row date (cap-country.js csuMoneyExamples); walked by e2e/walk-country.cjs.
 * CALLED BY ci.yml (the unit checks): node e2e/locale-pack-tag.test.cjs
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/locale
 */
const path = require('path'),
  fs = require('fs'),
  assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const read = (rel) => fs.readFileSync(pub(rel), 'utf8').split('\r\n').join('\n');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* the packs as the server lists them (countries[]: code + locale); every one must write 2 Dec 2026 day-first, in its own tag */
const PACKS = [
  { code: 'AU', locale: 'en-AU' },
  { code: 'IN', locale: 'en-IN' },
  { code: 'AE', locale: 'ar-AE' },
  { code: 'NZ', locale: 'en-NZ' }
];
const DAY = new Date(Date.UTC(2026, 11, 2, 6, 0, 0));
const EXPECT = '02 Dec 2026'; /* the owner, 26 Dec: the day in two digits everywhere */

global.window = global;
let region = null; /* the engine's row for the shop's country: null = the adopted engine has no row (NZ) */
global.CBLocale = { tag: () => 'en-US', lang: () => 'en', regionInfo: () => region, ltr: (x) => x };
let shop = 'NZ';
global.CBAvatar = { shopCountry: () => shop, booksCountry: () => shop };
require(pub('app/shop-time.js'));
const T = global.CBShopTime;

/* 1 · every pack's sample day is the pack's own order; the en-US order is never the answer for a pack that is not US */
T.usePacks(PACKS);
for (const p of PACKS) {
  const got = T.sampleDay(p.locale, DAY);
  assert.strictEqual(got, EXPECT, p.code + ' sample day: ' + got);
  assert.ok(!/^[A-Z][a-z]{2} \d\d, \d{4}$/.test(got), p.code + ' must not read month-first like en-US: ' + got);
}
ok('every pack writes its sample day in its own order (AU IN AE NZ)');

/* 2 · the tag comes from pack data fed by usePacks; an unfed country has none, and shop-time.js holds no country tag of its own */
assert.strictEqual(T.packTag('NZ'), 'en-NZ');
assert.strictEqual(T.packTag('nz'), 'en-NZ');
assert.strictEqual(T.packTag('ZZ'), '');
assert.ok(!/en-NZ/.test(read('app/shop-time.js')), 'shop-time.js holds no country tag of its own');
ok('the tag is read from the pack list, never a per-country table in shop-time.js');

/* 3 · the engine has no region for NZ: the shop's dates follow the pack's tag; a region the engine knows stays the engine's */
assert.strictEqual(T.tag(), 'en-NZ');
assert.strictEqual(T.date(DAY, { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }), EXPECT);
region = { format: 'en-AU' };
assert.strictEqual(T.tag(), 'en-US', "a region the engine knows is the engine's answer");
region = null;
shop = 'ZZ';
assert.strictEqual(T.tag(), 'en-US', "no pack tag for the shop: the engine's tag, never invented");
ok('the shop tag follows the pack when the engine has no region row');

/* 4 · a pack with no locale is caught: usePacks keeps nothing for it, so packTag names the gap */
const sent = [{ code: 'QQ' }, { code: 'NZ', locale: 'en-NZ' }];
T.usePacks(sent);
assert.deepStrictEqual(
  sent.filter((p) => !T.packTag(p.code)).map((p) => p.code),
  ['QQ']
);
ok('a pack that sends no locale is caught');

/* 5 · Country setup writes the chosen country's date from the pack row, not the browser's order */
const country = read('app/cap-country.js');
assert.ok(/formatSample\(currency, packRow && packRow\.locale\)/.test(country), 'csuMoneyExamples reads the pack locale (through the one sample formatter, helpers.js formatSample)');
assert.ok(/CBShopTime\.usePacks\(CSU\.p\.countries\)/.test(country), 'the pack list feeds CBShopTime');
ok('Country setup reads the date from the pack row');

/* 6 · engines v1.114.0 empties the typed REGIONS table: every reader of CBLocale.REGIONS / CBGov is TAUGHT from the pack list it fetched (or /me) BEFORE it reads */
const at = (text, needle) => text.indexOf(needle);
const reg = read('app/register-country.js');
assert.ok(at(reg, 'CBShopTime.usePacks(answer.countries)') > 0 && at(reg, 'CBShopTime.usePacks(answer.countries)') < at(reg, 'form.spin = {'), 'register: taught before the form (and CBGov.read) can ask');
assert.ok(at(country, 'CBShopTime.usePacks(CSU.p.countries)') > 0, 'cap-country: taught where the list lands (its REGIONS readers run after the list is read)');
const admin = read('app/cap-admin.js'),
  head = admin.indexOf('function localeSettingsHTML() {');
const teach = read('app/shop-time.js'), teachAt = teach.indexOf('teachRegions: function');
assert.ok(head > 0 && admin.indexOf('CBShopTime.teachRegions()', head) > head && admin.indexOf('CBShopTime.teachRegions()', head) < admin.indexOf('_localeSettingsBody()', head), 'cap-admin: the region picker asks to be taught the packs first');
assert.ok(teachAt > 0 && teach.indexOf('Object.keys(regions).length', teachAt) > teachAt && teach.indexOf('node.loadPacks()', teachAt) > teachAt, 'cap-admin: the region picker reads the pack list first when REGIONS is empty (CBShopTime.teachRegions)');
const lab = require('./lib/page-text.cjs').pageText('country-lab.html');   /* the page's html, then its own app/country-lab-page*.js */
assert.ok(lab.indexOf('engine/tax.js') >= 0 && lab.indexOf('engine/tax.js') < lab.indexOf('var regions = CBLocale.REGIONS'), 'country-lab: loads the packs (CBRegulation) before it reads REGIONS, so the engine learns them itself');
assert.ok(/loadPacks: function/.test(read('app/shop-time.js')) && read('app/shop-time.js').indexOf("api('countrySetup')") >= 0, 'the one pack-list read is the existing countries call');
ok('every REGIONS reader is taught from the pack list first (register · cap-country · cap-admin · country-lab)');

console.log(ran + ' checks passed');
