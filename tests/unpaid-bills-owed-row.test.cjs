// @guard
/**
 * unpaid-bills-owed-row.test.cjs - FABLE-1130-6 (REQ-UNPAID-BILLS, docs #181), web twin of api tests/unpaid-bills-one-reader.test.cjs.
 * Unpaid bills drew the chit's FACE value under the day the chit was FILED (748.00 and 330.00 dated 29 Nov for a shop that owed 218.00). Now the amount is the books' owed (bill.owed_minor),
 * "of <face>" beside it when part-paid, the date is the bill's own (bill.bill_date), and a party the books owe is no longer hidden by a chit that only shares its name.
 * Runs the page's own accBillOwed (extracted from public/accounts.html) on the finding's data. Run: node tests/unpaid-bills-owed-row.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path');
const { pageText } = require('../e2e/lib/page-text.cjs');
const src = pageText('accounts.html') + fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'accounts-bills.js'), 'utf8');
let fail = 0;
const ok = (name, cond, why) => { console.log((cond ? '   ok   ' : '   FAIL ') + name + (cond ? '' : ' ' + (why || ''))); if (!cond) fail++; };
const fn = (src.match(/function accBillOwed\(\w+\) \{[\s\S]*?\n\}/) || [''])[0];
ok('accBillOwed exists (accounts-bills.js, split out of accounts.html)', fn.length > 0);
global.CBMoney = require('../public/engine/money.js'); /* accBillOwed reads the one helper CBUiMoney.minorToMajor (engines toMajor) */
const CBUiMoney = require('../public/app/ui-money.js');
const accBillOwed = new Function('bkDec', 'bkCur', 'CBUiMoney', fn + '; return accBillOwed;')(() => 2, () => 'AUD', CBUiMoney);
const p1 = accBillOwed({ chit_id: 'P1', value: 748, currency: 'AUD', bill: { owed_minor: 21800, of_minor: 74800, part_paid: true, bill_date: '2026-07-08' } });
ok('P1: amount 218.00 of 748.00 (the books, not the chit face value 748.00)', p1 && p1.owed === 218 && p1.of === 748, JSON.stringify(p1));
const full = accBillOwed({ currency: 'AUD', bill: { owed_minor: 22000, of_minor: 22000, part_paid: false } });
const noFlag = accBillOwed({ currency: 'AUD', bill: { owed_minor: 21800, of_minor: 74800 } });
ok('part-paid is the api flag: of > owed WITHOUT part_paid shows no "of" (the page compares nothing)', noFlag && noFlag.of === null && !/of_minor\s*[<>]|[<>]\s*b\.owed_minor/.test(fn), JSON.stringify(noFlag));
ok('an unpaid bill shows its amount with no "of"', full && full.owed === 220 && full.of === null, JSON.stringify(full));
ok('a row with no books fact keeps its own value (no books, "In your books")', accBillOwed({ value: 330, bill: { step: 'accepted' } }) === null && accBillOwed({ value: 5 }) === null);
ok('the date cell reads bill.bill_date before the chit filing day', /\(c\.bill \|\| \{\}\)\.bill_date \|\| c\.created_at/.test(src));
ok('the amount sort reads the owed amount', /accBillOwed\(c\) \? accBillOwed\(c\)\.owed : Number\(c\.value\)/.test(src));
ok('a party the books owe is matched by party id and the page SHOWS the api uncovered figure (no browser sum or compare)', src.includes('bill.party_uncovered_minor') && src.includes('uncovered.get(String(p.party_id)) > 0') && !src.includes('chitOwed'));
ok('a pointer to To do for bills waiting to be accepted, from the api counts', /bills-waiting-pointer/.test(src) && /counts\.waiting/.test(src));
ok('no browser sum of a server money figure in accounts.html (the shared guard-browser-sum scans public/app only)', !src.split('\n').some((l) => /reduce\(/.test(l) && /_minor/.test(l)) && !/\+=\s*Number\([^)]*_minor/.test(src));
console.log(fail ? fail + ' FAILED' : 'all ok');
process.exitCode = fail ? 1 : 0;
