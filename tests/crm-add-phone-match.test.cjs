'use strict';
/* A-F-33 (Walk A, 21 Nov 2026): typing a party's phone in Add party finds that party however it is spaced, so a duplicate is not made.
   public/app/cap-crm-add.js CBPartyAdd.matches run in node. Run: node tests/crm-add-phone-match.test.cjs */
const assert = require('assert');
const add = require(__dirname + '/../public/app/cap-crm-add.js'); /* the one add sheet's own matcher (CBPartyAdd.matches) */
const p = { display_name: 'Harbour Cafe', phone: '+61412345678', email: 'h@x.com.au' };
assert(add.matches(p, '+61 412 345 678'), 'spaced phone finds it');
assert(add.matches(p, '412-345-678'), 'dashed national part finds it');
assert(add.matches(p, 'harbour'), 'a name still matches');
assert(!add.matches(p, '+61 499 999 999'), 'another phone does not');
assert(!add.matches(p, '99999'), 'a short digit run is not a phone');
console.log('  ok  A-F-33: 5 checks');
