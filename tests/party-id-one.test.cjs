'use strict';
/* BW-04 follow-up: the id of a party from a door's answer is ONE reading (public/app/party-id.js CBPartyId.of); cap-crm-add and cap-bank-post both call it,
   no screen chains `supplier_entity_id || …` itself, and the two pages that load them load it first. */
const assert = require('assert'), fs = require('fs');
const app = (f) => fs.readFileSync(__dirname + '/../public/app/' + f, 'utf8'), page = (f) => fs.readFileSync(__dirname + '/../public/' + f, 'utf8');
const P = require(__dirname + '/../public/app/party-id.js');
assert.strictEqual(P.of({ customer: { customer_identity_id: 'B' } }), 'B', 'a customer door answer');
assert.strictEqual(P.of({ supplier: { supplier_entity_id: 'S' } }), 'S', 'a supplier door answer');
assert.strictEqual(P.of({ customer_entity_id: 'A', customer_identity_id: 'B' }), 'B', 'a party carrying two customer ids: one answer for every caller (was A in the bank sheet, B in the add sheet)');
assert.strictEqual(P.of({ id: 'X' }), 'X'); assert.strictEqual(P.of(null), null); assert.strictEqual(P.of({}), null);
for (const f of ['cap-crm-add.js', 'cap-bank-post.js']) assert(/CBPartyId \|\| require\('\.\/party-id\.js'\)\)\.of\(/.test(app(f)), f + ' reads the id through CBPartyId');
const stray = fs.readdirSync(__dirname + '/../public/app').filter((f) => f.endsWith('.js') && f !== 'party-id.js' && /supplier_entity_id\s*\|\|[^;\n]*identity_id/.test(app(f)));
assert.deepStrictEqual(stray, [], 'a second chain of party ids: ' + stray.join(', '));
for (const f of ['accounts.html', 'crm.html']) assert(page(f).indexOf('/app/party-id.js') > 0 && page(f).indexOf('/app/party-id.js') < page(f).indexOf('/app/cap-crm-add.js'), f + ' loads party-id.js before cap-crm-add.js');
console.log('  ok  one party-id reading: 8 checks');
