'use strict';
/* fit pass 24 Dec (web #1497): the layout fixes that have no other stored pin. Run by CI (job check).
 * OWNS      static pins: the chit sheet's Dispute door stays in its tab (FW24-D02) · the Collections Age date never breaks and the action column has its ceiling (FIN-74) ·
 *           the Focus button is measured before it is placed · the Changed column of Your practice is never folded away (Sunday step 15)
 * CARD      qa/readability-guard */
const fs = require('fs'), assert = require('assert');
const read = (file) => fs.readFileSync(__dirname + '/../public/app/' + file, 'utf8');
const sheet = read('chit-sheet.js'), dues = read('cap-finance.js'), list = read('list-ctl.js'), focus = read('focus-pop.js'), practice = read('books-practice.js');
assert(!/window\.open\(disputePageHref/.test(sheet) && /leaveFor\(disputePageHref\(id\)\)/.test(sheet), 'FW24-D02: Dispute opens Tasks in the same tab');
assert(/function leaveFor\(href\) \{[^}]*CS\.pushed = false; close\(\);/.test(sheet), 'FW24-D02: an own history step is replaced, never stepped back under the navigation');
assert(/data-b="due" style="white-space:nowrap"/.test(dues) && /minw: 216/.test(dues), 'FIN-74: the Age date is one line');
assert(/pin: 'end', w: 130, maxw: 180/.test(dues) && /c\.maxw \|\|/.test(list), 'FIN-74: the action column declares its ceiling');
assert(/offsetHeight\) \}; entry\.button\.style\.display = 'none'/.test(focus) && /rect\.top - size\.tall/.test(focus), 'the Focus button is measured, then taken out of its own probes');
assert(/num\('changed',[^\n]*keep: true/.test(practice), 'the Changed column of Your practice stays on screen');
assert(/num\('queries',[^\n]*keep: true/.test(practice), 'and so does Queries, the first tile of On us today');
console.log('fit-pass-1224: ok');
