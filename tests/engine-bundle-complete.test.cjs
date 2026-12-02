/**
 * tests/engine-bundle-complete.test.cjs — an adopted engine bundle carries every module it requires.
 *
 * The failure it stops (web #965, 2 Dec 2026): engines v1.112.1's tax.js lists './reg-nz' among its built-in country packs, but this repo's
 * engines.lock.json bundle for public/engine/tax.js had no reg-nz, so the browser file asked for a module that was never in it and the Node
 * load (e2e/tax-slab.test.cjs) died with MODULE_NOT_FOUND. The lock is the platform's own list of what it adopts: a module the adopted file
 * names but the lock does not carry is a bundle that cannot load.
 *
 * Reads only this repo: for each [global, './module'] pair in the adopted tax.js BUILT_IN_ list, the same file must define that global and the
 * lock's bundle must list the module. Removing a module from the lock (or adopting a tax.js that names a new one) fails here.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'engines.lock.json'), 'utf8'));
const text = fs.readFileSync(path.join(ROOT, 'public/engine/tax.js'), 'utf8');
const bundle = lock.bundles['public/engine/tax.js'];

const start = text.indexOf('var BUILT_IN_ = [');
assert.ok(start >= 0, 'tax.js has a BUILT_IN_ list');
const list = text.slice(start, text.indexOf('];', start));
const pairs = [...list.matchAll(/\['(CBReg\w+)',\s*'\.\/([\w-]+)'\]/g)].map((found) => ({ global: found[1], module: found[2] }));
assert.ok(pairs.length >= 7, 'BUILT_IN_ names the country packs (' + pairs.length + ')');

const missing = [];
pairs.forEach((pair) => {
  if (bundle.indexOf(pair.module) < 0) missing.push(pair.module + ' is not in the lock bundle for public/engine/tax.js');
  if (!new RegExp('\\.' + pair.global + '\\s*=').test(text)) missing.push(pair.global + ' is never defined in the adopted tax.js');
  if (!lock.pins[pair.module]) missing.push(pair.module + ' has no pin in engines.lock.json');
});
assert.deepStrictEqual(missing, [], 'every module the adopted tax.js requires is adopted: ' + missing.join('; '));
console.log('engine-bundle-complete: ok (' + pairs.length + ' packs)');
