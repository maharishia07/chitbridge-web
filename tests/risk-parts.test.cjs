'use strict';
/**
 * risk-parts.test.cjs - the frame of Risk & Compliance: what is drawn, what a switch and a preview change, a broken part, and that the frame loads before every part.
 * CARD 21-compliance-attestation-and-trade/README
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const parts = require('../public/app/risk-parts.js');

parts.add({ key: 'cash', order: 2, body: () => 'cash table' });
parts.add({ key: 'credit', order: 1, body: () => { throw new Error('broken'); } });
parts.add({ key: 'market', order: 4, body: () => 'market table' });
const keys = (list) => list.map((part) => part.key);
assert.deepStrictEqual(keys(parts.shown({})), [], 'with no switch nothing new is drawn');
let on = ['risk-credit', 'risk-cash'];
global.bookForm = (part) => on.includes(part);
assert.deepStrictEqual(keys(parts.shown({})), ['credit', 'cash']);
on = ['risk-credit', 'risk-cash', 'risk-market'];
assert.deepStrictEqual(keys(parts.shown({ risk_parts_off: ['cash'] })), ['credit', 'market']);
assert.throws(() => parts.add({ key: 'cash', body: () => '' }), /twice/);

const say = { tx: (words) => words, esc: (words) => words };
const warn = console.warn;
console.warn = () => {};
assert.ok(parts.body(parts.shown({})[0], { say: say }).includes('Could not be read'));
console.warn = warn;

/* every page that loads a part or the Risk page loads the frame first */
const pages = fs.readdirSync(path.join(__dirname, '../public')).filter((name) => name.endsWith('.html'));
for (const name of pages) {
  const page = fs.readFileSync(path.join(__dirname, '../public', name), 'utf8');
  const at = (file) => page.indexOf('src="/app/' + file);
  const users = ['risk-part-', 'cap-books-risk.js'].map(at).filter((found) => found >= 0);
  if (users.length) assert.ok(at('risk-parts.js') >= 0 && users.every((found) => at('risk-parts.js') < found), name + ': risk-parts.js must load before the parts and cap-books-risk.js');
}
/* a part file may run before the frame or after it: either way its part is there */
const file = require.resolve('../public/app/risk-parts.js');
delete require.cache[file];
global.CBRiskQueue = [{ key: 'operations', order: 3, body: () => '' }];
const fresh = require(file);
global.CBRiskQueue.push({ key: 'compliance', order: 5, body: () => '' });
on = ['risk-operations', 'risk-compliance'];
assert.deepStrictEqual(keys(fresh.shown({})), ['operations', 'compliance']);
console.log('risk-parts: 7 cases, 0 failed');
