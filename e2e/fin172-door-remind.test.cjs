/* e2e/fin172-door-remind.test.cjs — FIN-172 + FIN-171 (walk 7 Dec 2026), no browser, reads the source.
 * OWNS      the proof that (1) the ONE "New sales invoice" door (CBBooksStart.docDoor, SCR022-B90) is drawn on Finance Collections and on the CRM customer page
 *           and the form (CBBooksDoc.open) takes the customer and chooses it, even one with nothing owed; (2) the Receivables Remind box returns the focus to the Remind button
 *           on Esc and on Close, through the one helper CBSheetKeys.exitWhen.
 * CALLED BY CI (the e2e offline tests)
 * FLOW      read cap-finance.js, cap-crm.js, books-doc.js, cap-books.js, finance.html → assert each wiring
 * CARD      16-finance/collections
 * MIN walk (the booked-box proof: walk-finance* on SIT)
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pageText } = require('./lib/page-text.cjs');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8').split('\r\n').join('\n');
const fin = read('public/app/cap-finance.js'), crm = read('public/app/cap-crm-record.js'), doc = read('public/app/books-doc.js'), books = read('public/app/cap-books.js'), page = pageText('finance.html');
assert.ok(/slot: finDoor/.test(fin) && /CBBooksStart\.docDoor\('sale_invoice', 'collections'\)/.test(fin), 'Collections draws the door in its head slot');
assert.ok(/CBBooksStart\.docDoor\('sale_invoice', 'customer', \{ id: p.party_id/.test(crm), 'the customer page draws the same door with the customer');
assert.ok(!/CBBooksDoc|ui\.dialog\(\{[^]{0,200}New sales invoice/.test(fin + crm), 'no second form on either page');
assert.ok(/held\.chosenId/.test(doc) && /people\.push\(/.test(doc), 'the form chooses the customer and lists one with nothing owed');
assert.ok(/tab === 'collections'[^]*?finLoad\(true\)/.test(doc) && /tab === 'customer'[^]*?crmRecordOpen\(CRM\.route\)/.test(doc), 'a save reads the page it was opened from');
assert.ok(/CBSheetKeys\.exitWhen\('remind_thread', bkRemindClose/.test(books), 'Esc on Remind goes through the one exit helper');
assert.ok(/onclick="bkRemindClose\(\)">' \+ tx\('Close'\)/.test(books), 'the Close button runs the same close');
assert.ok(/press\.focus\(/.test(books.slice(books.indexOf('function bkRemindClose'), books.indexOf('function bkRemindClose') + 400)), 'the close puts the focus on the Remind button');
assert.ok(/sheet-keys\.js/.test(page), 'Finance loads the exit helper');
console.log('ok  FIN-172 door on Collections + customer page, FIN-171 Remind focus (9 checks)');
