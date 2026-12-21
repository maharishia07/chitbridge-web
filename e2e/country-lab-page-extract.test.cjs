'use strict';
// @type: unit
/**
 * country-lab-page-extract.test.cjs - the code of the Country Lab (country-lab.html) moved out of its html into app/country-lab-page*.js (21 Dec 2026).
 *
 * OWNS      the proof that the page keeps no inline function, loads its six own files in the order the code needs, that every file parses as a classic script and carries
 *           its header, that no file passes 500 lines, that the last file starts the page, that the names renamed to clear ones are gone and that no inline handler
 *           of the cart, the rows or the tax-id box carries an interpolated value (the line, key and side ride in data attributes).
 * CALLED BY .github/workflows/ci.yml (the proofs list beside lab-pages-page-extract) · by hand: this file's own name under node
 * FLOW      read the page html -> its script tags in order -> its own files: parse, header, size, order, no old cryptic global, constant handlers
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ NO BROWSER: the behaviour of the page is its walks (e2e/walk-country-lab.cjs, e2e/walk-country-profiles.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (file) => fs.readFileSync(path.join(PUB, file), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

const FILES = ['country-lab-page-readers.js', 'country-lab-page-facts.js', 'country-lab-page-cells.js', 'country-lab-page-rows.js', 'country-lab-page-bill.js', 'country-lab-page.js'];
const GONE = [/\bvar LAB\b/, /\bfunction fmt\(/, /\bvar R = /, /\bLAB\./];

const html = read('country-lab.html');
const tags = [...html.matchAll(/<script\b[^>]*\bsrc="\/?(app\/[^"]+)"/g)].map((tag) => tag[1]);
const mine = tags.filter((src) => src.startsWith('app/country-lab-page'));
check(JSON.stringify(mine) === JSON.stringify(FILES.map((file) => 'app/' + file)), 'country-lab.html loads its own files in order: ' + FILES.join(' then '));
const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
const functions = inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0);
check(functions === 0, 'country-lab.html keeps ' + functions + ' inline functions (none)');
check(tags.indexOf('app/country-profiles.js') < tags.indexOf('app/' + FILES[0]) && tags.indexOf('app/country-compare.js') < tags.indexOf('app/' + FILES[0]), 'the compare and profile modules load before the page code that reads them');

let all = '';
for (const file of FILES) {
  const text = read('app/' + file);
  all += text + '\n';
  let parsed = true;
  try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
  check(parsed, file + ' parses as a classic script');
  check(/OWNER\s+cb-/.test(text) && /CLASSIC SCRIPT/.test(text) && /\bOWNS\b/.test(text), file + ' carries its header (OWNER, OWNS, classic script)');
  check(text.split('\n').length <= 500, file + ' stays at or under 500 lines (' + text.split('\n').length + ')');
}
check(!/\bLAB\./.test(html), 'country-lab.html: no inline handler reads the old name LAB (the radios, the buyer picker and the tax-inclusive box write labState)');
GONE.forEach((old) => check(!old.test(all), 'the old cryptic name ' + old + ' is no longer declared'));

const page = read('app/country-lab-page.js');
check(/\nrepaint\(\);\n/.test(page) && /\nopenOnShopCountry\(\);\s*$/.test(page), 'country-lab-page.js starts the page: repaint, then open on the shop country');
check(!/\nrepaint\(\);\n/.test(FILES.slice(0, 5).map((file) => read('app/' + file)).join('\n')), 'only the last file starts the page (the files before it only declare)');
check(/CBFrame\.lab\(/.test(page) && /app: 'country-lab'/.test(page), 'the Labs frame is still worn (CBFrame.lab, app country-lab)');

/* no interpolated value inside an inline handler: the line, key and side ride in data attributes */
const handlers = [...all.matchAll(/\bon(?:click|input|change)=\\?"([^"]*)"/g)].map((hit) => hit[1]);
check(handlers.length >= 5, 'the page has inline handlers to check (' + handlers.length + ')');
check(handlers.every((code) => !/'\s*\+|\+\s*'/.test(code)), 'no inline handler carries an interpolated value (data-line, data-field, data-key, data-side instead)');
check(/delLine\(\+this\.dataset\.line\)/.test(all) && /openRowDetail\(this\.dataset\.key\)/.test(all) && /idCheck\(this\.dataset\.side, this\.value\)/.test(all), 'remove, Details and the tax-id box read their values from data attributes');

if (failures) { console.log('\n' + failures + ' FAIL'); process.exit(1); }
console.log('\ncountry-lab-page-extract: all ok');
