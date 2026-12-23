/**
 * person-at-firm-1223.test.cjs — W-RH1-P1-9: ONE spelling of a person at their firm ("Priya Shah · Coolabah Advisers"), read by Who looked.
 * Fails when: personAtFirm is removed · Who looked goes back to "firm · person" or "Firm · Firm" · the offCard stops offering People to a practice.
 * Run: node tests/person-at-firm-1223.test.cjs
 */
// @guard
'use strict';
const fs = require('fs'), path = require('path');
const src = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
global.window = global; global.tx = (s) => s;
new Function('root', src('public/app/books-acting.js'))(global); /* same IIFE argument as the page */
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('   ok   ' + n); } else { fail++; console.log('   FAIL ' + n); } };
const A = global.CBBooksActing;
ok('person then firm', A.personAtFirm('Priya Shah', 'Coolabah Advisers') === 'Priya Shah · Coolabah Advisers');
ok('the firm owner sign-in (same name) reads once', A.personAtFirm('Coolabah Advisers', 'Coolabah Advisers') === 'Coolabah Advisers');
ok('no firm: the person alone; no person: the firm alone', A.personAtFirm('Sam', null) === 'Sam' && A.personAtFirm('', 'Coolabah Advisers') === 'Coolabah Advisers');
new Function('root', src('public/app/lock-words.js'))(global);
ok('Locked by names the person and the firm', global.CBLockWords.eventWords({ action: 'locked', to: 'soft_locked', at: '2026-10-20T01:00:00Z', by_name: 'Priya Shah', by_firm: 'Coolabah Advisers' }).indexOf('Locked by Priya Shah · Coolabah Advisers') === 0);
ok('a trail row with no firm still reads as before', global.CBLockWords.eventWords({ action: 'locked', to: 'soft_locked', at: '2026-10-20T01:00:00Z', by_name: 'Pat' }).indexOf('Locked by Pat · ') === 0);
const visits = src('public/app/books-grant-visits.js');
ok('Who looked reads the one helper', /CBBooksActing\.personAtFirm\(visit\.actor_name, firm\)/.test(visits));
const states = src('public/app/accounts-page-states.js');
ok('a practice card offers People and Clients', /acc-practice-people/.test(states) && /acc-practice-clients/.test(states));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exitCode = fail ? 1 : 0;
