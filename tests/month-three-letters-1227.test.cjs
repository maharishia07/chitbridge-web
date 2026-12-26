'use strict';
/**
 * month-three-letters-1227.test.cjs: an English short month is three letters, all twelve (the owner, 26 Dec: 01 Jul 26 in lists, 01 Jul 2026 in sentences).
 * en-AU and en-GB write "Sept" (and "June", "July") on their own; the product's one writer (app/shop-time.js, and the reader words helpers.js puts over it)
 * cuts them. Another language keeps its own short month. No browser, no server.
 * OWNER     cb-ux-locale
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8').replace(/\r\n/g, '\n');
const THREE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function page(lang, tag) {
  const box = {};
  vm.createContext(box);
  box.cbReadTag = () => tag;
  box.CBLocale = { lang: () => lang, tag: () => tag, _d: (ts) => new Date(ts), ltr: (words) => words, zoned: (opts) => Object.assign({ timeZone: 'UTC' }, opts) };
  vm.runInContext(read('shop-time.js'), box);
  return box;
}
const written = (box, month) => box.CBLocale.date(Date.UTC(2026, month, 21, 12), { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' });
const bare = (box, month) => box.CBShopTime.day('2026-' + String(month + 1).padStart(2, '0') + '-21');

for (const tag of ['en-AU', 'en-GB']) {
  const box = page('en', tag);
  THREE.forEach((word, month) => {
    assert.strictEqual(written(box, month), '21 ' + word + ' 26', tag + ' moment, month ' + (month + 1));
    assert.strictEqual(bare(box, month), '21 ' + word + ' 2026', tag + ' bare day, month ' + (month + 1));
  });
  /* the reader words go over CBLocale.date after this file: the same twelve words */
  const helpers = read('helpers.js'), from = helpers.indexOf('function cbInstallReader(');
  vm.runInContext(helpers.slice(from, helpers.indexOf('\n}', from) + 2), box);
  assert.strictEqual(box.cbInstallReader(), true);
  THREE.forEach((word, month) => assert.strictEqual(written(box, month), '21 ' + word + ' 26', tag + ' through the reader words, month ' + (month + 1)));
}
const french = page('fr', 'fr-FR');
assert.ok(/sept\./.test(written(french, 8)), 'French keeps its own short month: ' + written(french, 8));
console.log('month-three-letters-1227: ok');
