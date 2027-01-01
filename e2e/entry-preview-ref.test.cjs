/* e2e/entry-preview-ref.test.cjs — the + Entry sheet's ONE client_ref rides the preview as well as the save (f09, 21 Nov live walk)
 * OWNS      the proof that enBody (public/app/cap-entry-preview.js) carries ENTRY_SHEET.ref for EVERY kind, debit_note and credit_note included, and that the save adds no second one
 * CALLED BY node e2e/entry-preview-ref.test.cjs (offline, no browser)
 * FLOW      load cap-entry-preview.js in a sandbox → build the body for each kind → read client_ref; read cap-entry.js enSaveWrite → it takes the body as enBody gave it
 * CARD      16-finance/cb-finance
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8');
let failures = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures++; };
const sb = { ENTRY_SHEET: { ev: null, v: {}, lines: [], items: [], ref: 'web-test-ref-1' }, bkMoneyMinor: (x) => Math.round(Number(x) * 100), enItemsBody: () => [{ name: 'x', qty: 2, unit_price: 55, gst_rate: 10 }], console };
vm.createContext(sb);
vm.runInContext(read('cap-entry-preview.js') + '\nthis.enBody = enBody;', sb);
['expense', 'debit_note', 'credit_note', 'contra', 'journal'].forEach((kind) => {
  sb.ENTRY_SHEET.ev = { kind }; sb.ENTRY_SHEET.v = { supplier: 'p1', amount: '10' }; sb.ENTRY_SHEET.items = kind.endsWith('_note') ? [1] : [];
  const b = sb.enBody();
  check(b.client_ref === 'web-test-ref-1', kind + ': the preview body carries the sheet\'s client_ref (' + b.client_ref + ')');
});
const save = read('cap-entry.js').split('\r\n').join('\n').match(/async function enSaveWrite[\s\S]*?\n}\n/);
check(save && /enBody\(\)/.test(save[0]) && !/client_ref\s*=\s*ENTRY_SHEET\.ref/.test(save[0]), 'the save takes the body as enBody built it (one client_ref, one place)');
/* "No" to a question before the save: nothing is posted, the sheet is not shut, everything typed stays */
const press = read('cap-entry.js').split('\r\n').join('\n').match(/async function enSave\([\s\S]*?\n}\n/);
let wrote = 0, shut = 0, asked = 0;
const said = { pv: { warnings: [{ message: 'Seems duplicated: SG-1022 is entered already' }] }, ev: { kind: 'purchase' }, v: { supplier: 'p1', amount: '380.54' }, lines: [], items: [], ref: 'web-test-ref-2' };
const no = Object.assign({}, sb, { ENTRY_SHEET: said, tx: (s) => s, esc: (s) => String(s), enCanSave: () => true, bkOnce: async (key, button, act) => act(), enSaveWrite: async () => { wrote++; }, enClose: () => { shut++; }, CBAction: { ask: async () => { asked++; return false; } } });
vm.createContext(no);
vm.runInContext(read('cap-entry-preview.js') + '\n' + (press ? press[0] : '') + '\nthis.press = enSave;', no);
const held = JSON.stringify(said);
no.press(null).then(() => {
  check(asked === 1 && wrote === 0 && shut === 0 && JSON.stringify(said) === held, '"No" to the seems-duplicated question: one question, nothing posted, the sheet stays with everything typed');
  process.exit(failures ? 1 : 0);
});
