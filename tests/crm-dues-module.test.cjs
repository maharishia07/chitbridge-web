'use strict';
// @type: unit
/**
 * tests/crm-dues-module.test.cjs - the party money lifted out of cap-crm.js (cap-crm-dues.js) is loaded wherever it is called, and every harness that cuts a function out of it by name cuts what that function calls.
 * OWNS      three proofs, read from source (no browser): (1) every page that loads cap-crm.js also loads cap-crm-dues.js after it; (2) every crm* function the dues module calls is defined in cap-crm*.js;
 *           (3) a test that names a dues function in a quoted list also names each dues function it calls, transitively (web #942: crmDueCell calls crmDueLate and a harness listed only crmDueCell).
 * CALLED BY package.json `check`
 * CARD      11-crm-and-marketing/parties-one-record-timeline-interactions
 * Red when: a page drops the dues script, a dues function calls a name nobody defines, or a harness list is missing a callee.
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const dues = read('public/app/cap-crm-dues.js');
const NAME = /^function (crm\w+)\(/gm;
const own = [...dues.matchAll(NAME)].map((m) => m[1]);
assert(own.length >= 8, 'the dues module defines its functions');

/* the body of a function: from its first line to the first lone closing brace line */
const bodyOf = (name) => { const i = dues.indexOf('function ' + name + '('); const end = dues.indexOf('\n}\n', i); return dues.slice(i, end < 0 ? dues.length : end); };
const callsOf = (name) => [...new Set([...bodyOf(name).matchAll(/\b(crm\w+)\(/g)].map((m) => m[1]))].filter((n) => n !== name);

/* (1) pages */
const pages = fs.readdirSync(path.join(ROOT, 'public')).filter((f) => f.endsWith('.html'));
let loaders = 0;
for (const page of pages) {
  const html = read('public/' + page);
  const at = html.indexOf('/app/cap-crm.js');
  if (at < 0) continue;
  loaders++;
  const dueAt = html.indexOf('/app/cap-crm-dues.js');
  assert(dueAt > at, page + ' loads cap-crm.js, so it must load cap-crm-dues.js after it');
}
assert(loaders >= 1, 'at least crm.html loads cap-crm.js');

/* (2) every crm* callee of the dues module is defined somewhere in cap-crm*.js */
const everyCrm = fs.readdirSync(path.join(ROOT, 'public', 'app')).filter((f) => /^cap-crm.*\.js$/.test(f)).map((f) => read('public/app/' + f)).join('\n');
for (const name of own) for (const callee of callsOf(name)) assert(new RegExp('function ' + callee + '\\(').test(everyCrm) || /^crm(Plural)$/.test(callee), name + ' calls ' + callee + ', which no cap-crm*.js defines');

/* (3) harnesses: a file that quotes a dues function must quote each dues function it calls, transitively */
const closure = (name, seen) => { seen = seen || new Set(); callsOf(name).filter((c) => own.includes(c)).forEach((c) => { if (!seen.has(c)) { seen.add(c); closure(c, seen); } }); return seen; };
const files = ['tests', 'e2e'].flatMap((d) => fs.readdirSync(path.join(ROOT, d)).filter((f) => /\.c?js$/.test(f)).map((f) => d + '/' + f)).filter((f) => f !== 'tests/crm-dues-module.test.cjs');
let harnesses = 0;
for (const file of files) {
  const text = read(file);
  const named = own.filter((n) => new RegExp("['\"]" + n + "['\"]").test(text));
  if (!named.length) continue;
  harnesses++;
  for (const name of named) for (const callee of closure(name)) assert(new RegExp("['\"]" + callee + "['\"]").test(text), file + ' cuts ' + name + ' but not ' + callee + ' (ReferenceError at run time)');
}
assert(harnesses >= 4, 'the known harnesses were found: ' + harnesses);
console.log('crm-dues-module: ' + loaders + ' page(s) · ' + own.length + ' functions · ' + harnesses + ' harnesses ok');
