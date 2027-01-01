/* e2e/entry-keyed-money.test.cjs — a Pay run's keyed gross, withheld and super leave the sheet as minor-unit NUMBERS, like `amount` (PPL-52 follow-up, api #1761)
 * OWNS      the proof that enBody (public/app/cap-entry-preview.js) sends every server-declared money box as <key>_minor through the ONE reader bkMoneyMinor, never as typed text (the api's majorOnly refuses text)
 * CALLED BY node e2e/entry-keyed-money.test.cjs (offline, no browser)
 * FLOW      load cap-entry-preview.js in a sandbox → a pay_run event with the 5-staff week keyed as '3,700.00' / '410' / '444' → read the body
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures++; };
const sb = { ENTRY_SHEET: { ev: null, v: {}, lines: [], items: [], ref: 'r1' }, bkMoneyMinor: (text) => Math.round(Number(String(text).replace(/,/g, '')) * 100), enItemsBody: () => [] };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-entry-preview.js'), 'utf8') + '\nthis.enBody = enBody;', sb);
sb.ENTRY_SHEET.ev = { kind: 'pay_run', fields: [{ key: 'class', kind: 'pick' }, { key: 'gross', kind: 'amount' }, { key: 'withheld', kind: 'amount' }, { key: 'super', kind: 'amount' }, { key: 'paste', kind: 'paste' }] };
sb.ENTRY_SHEET.v = { class: 'wages', gross: '3,700.00', withheld: '410', super: '444', paste: 'Name,Gross' };
const body = sb.enBody();
check(body.gross_minor === 370000 && body.withheld_minor === 41000 && body.super_minor === 44400, 'keyed 3,700.00 / 410 / 444 leave as 370000 / 41000 / 44400 minor numbers');
check(!('gross' in body) && !('withheld' in body) && !('super' in body), 'no typed text copy of a money box is sent');
check(body.paste === 'Name,Gross' && body.class === 'wages', 'the paste and the class are untouched');
sb.ENTRY_SHEET.ev = { kind: 'expense', fields: [{ key: 'amount', kind: 'amount' }] };
sb.ENTRY_SHEET.v = { amount: '12.50' };
const plain = sb.enBody();
check(plain.amount_minor === 1250 && !('amount' in plain), 'the plain amount is unchanged');
process.exit(failures ? 1 : 0);
