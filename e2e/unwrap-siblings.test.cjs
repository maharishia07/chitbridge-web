'use strict';
// @type: unit
/**
 * unwrap-siblings.test.cjs — api() NEVER DROPS A SIBLING (susp3, 29 Nov 2026): the real unwrap() of public/app/core.js, run in a sandbox.
 *
 * WHY       core.js collapsed an answer with a top-level `items` array to the bare array and re-attached only a named allow-list (SIBS), so the Suspense
 *           aged list lost total_minor / balance_minor (the api renamed its key to `parked` to dodge it). Nine fields had gone the same way before.
 * HAND CASES {items:[1,2], total_minor:7500, anything_new:'x', nested:{a:1}} → the array of 2, and total_minor 7500, anything_new 'x', nested.a 1 are readable on it,
 *           non-enumerable (JSON.stringify and Object.keys of the array are unchanged); {items:[1]} alone → a plain array with no extra property; a sibling named
 *           like an Array member (at, map, length, a numeric index) leaves the Array method working and is written to CBDROP; the entity, settings and chit branches
 *           carry their siblings too; an answer with `searched` or `header` comes back whole. Red if an allow-list returns in ANY branch.
 * CALLED BY .github/workflows/ci.yml (web unit steps)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/api-envelope
 * Run: node e2e/unwrap-siblings.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'core.js'), 'utf8');
/** one top-level function's source: from its `function name(` line to the first closing brace at column 0 */
function functionSource(name) {
  const start = src.indexOf('\nfunction ' + name + '(') + 1;
  if (start < 1) throw new Error('core.js has no top-level function ' + name);
  return src.slice(start, src.indexOf('\n}\n', start) + 3);
}
const sandbox = { apiErrorWords: (j) => String(j && j.error), noteShopZone: () => {}, keepIncluded: (j) => { if (j.included) Object.defineProperty(j.entity, 'included', { value: j.included, enumerable: false, configurable: true }); } };
vm.createContext(sandbox);
vm.runInContext('var CBDROP = {};\n' + functionSource('cbDropNote') + functionSource('carrySiblings') + functionSource('unwrap'), sandbox);
const unwrap = (j, key) => vm.runInContext('unwrap', sandbox)(j, key);
let pass = 0, fail = 0;
const t = (name, ok, info) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

const COLLAPSE = ['chits', 'messages', 'connections', 'requests', 'suppliers', 'items', 'results', 'actors'];
t('no named allow-list of siblings in core.js', !/var SIBS = \[/.test(src));
for (const k of COLLAPSE) {
  const r = unwrap({ [k]: [1, 2], total_minor: 7500, anything_new: 'x', nested: { a: 1 }, balanced: true }, 'probe');
  t(k + ' | an array of 2 with every sibling readable', Array.isArray(r) && r.length === 2 && r.total_minor === 7500 && r.anything_new === 'x' && r.nested.a === 1 && r.balanced === true, r);
  t(k + ' | siblings are not enumerable (JSON and keys unchanged)', JSON.stringify(r) === '[1,2]' && Object.keys(r).join() === '0,1');
  const bare = unwrap({ [k]: [1] }, 'probe');
  t(k + ' | a bare list carries nothing', Array.isArray(bare) && Object.getOwnPropertyNames(bare).join() === '0,length', Object.getOwnPropertyNames(bare));
}
const clash = ['at', 'map', 'filter', 'length', 'constructor', '0', ...Object.getOwnPropertyNames(Array.prototype)].filter((v, i, a) => a.indexOf(v) === i && v !== 'length' || v === 'length');
const own = {};
clash.forEach((n) => { if (n !== 'length') own[n] = 'sibling'; });
const cr = unwrap(Object.assign({ items: [10, 20, 30] }, own, { length: 99, ok_total: 5 }), 'clash');
t('a name an array owns never replaces the array (length, at, map, every Array member)', cr.length === 3 && typeof cr.at === 'function' && cr.map((x) => x + 1).join() === '11,21,31' && cr[0] === 10, cr.length);
t('the carried name beside them still rides', cr.ok_total === 5);
t('the lost names are written to CBDROP', (vm.runInContext('CBDROP', sandbox).clash || []).includes('at'), vm.runInContext('CBDROP', sandbox));
const ent = unwrap({ entity: { display_name: 'Shop' }, capabilities: { a: 1 }, governance: { g: 1 }, included: { i: 1 } }, 'me');
t('entity branch | capabilities, governance and included ride on the entity', ent.display_name === 'Shop' && ent.capabilities.a === 1 && ent.governance.g === 1 && ent.included.i === 1, ent);
t('settings branch | siblings ride', unwrap({ settings: { s: 1 }, version: 4 }, 'x').version === 4);
t('chit branch | siblings ride', unwrap({ chit: { c: 1 }, may: { a: 1 } }, 'x').may.a === 1);
/* a row that names its shop as an id string ({entity:'ent-M', ...}, e.g. a recurring entry): nothing to carry onto a string; the answer must not throw (period-end walk, shard 6) */
let strEnt, strThrew = false;
try { strEnt = unwrap({ entity: 'ent-M', recurring_id: 'r3', name: 'Electricity' }, 'x'); } catch (e) { strThrew = true; }
t('entity branch | an id string as entity does not throw', !strThrew && strEnt === 'ent-M', strEnt);
const whole ={ header: { h: 1 }, searched: true, rows: [1] };
t('a whole-object answer (header, searched) comes back whole', unwrap(whole, 'x') === whole);
console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
