/* MSC-003: the reverse charge still to pay is the server's own figure (still_to_pay_rcm_minor, { head: minor }); an older server (no key) draws what it drew before. A month with no reverse charge is a known nothing ({ head: 0 }), never "not known". */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period.js'), 'utf8');
const part = (name) => { const at = src.indexOf('function ' + name + '('); assert(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
const box = { ui: { words: (english) => english, escape: (text) => text, style() {} }, CBLocale: { number: () => '1' }, CBMoney: require('../public/engine/money.js') };
vm.createContext(box);
['ui-field.js', 'ui-money.js'].forEach((name) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8') + (name === 'ui-money.js' ? '\nthis.CBUiMoney = CBUiMoney;' : ''), box)); /* the screen adds through CBUiMoney */
['peGstStillMinor', 'peGstRcmStill'].forEach((n) => vm.runInContext(part(n), box));
vm.runInContext('function peGstHeadsOf() { return ["cgst", "sgst", "igst"]; }', box);
const rcm = (answer) => { box.answer = answer; return vm.runInContext('peGstRcmStill(answer)', box); };
// hand case (INR): rcm igst 10000 owed, 4000 paid against it: the server says { igst: 6000 }, total 6000 (the old hand-out of the total gives the same)
assert.strictEqual(rcm({ rcm_minor: { igst: 10000 }, still_to_pay_total_minor: 6000, still_to_pay_rcm_minor: { igst: 6000 } }).igst, 6000, 'the server figure');
// the server's figure wins where the hand-out would differ: total 9000 would hand out 9000, the server says 6000
assert.strictEqual(rcm({ rcm_minor: { igst: 10000 }, still_to_pay_total_minor: 9000, still_to_pay_rcm_minor: { igst: 6000 } }).igst, 6000, 'no subtraction in the browser');
// no reverse charge in the month: a known nothing
assert.strictEqual(rcm({ rcm_minor: {}, still_to_pay_total_minor: 0, still_to_pay_rcm_minor: { igst: 0 } }).igst, 0);
// an older server (no key) draws what it drew: the old hand-out of the total
assert.strictEqual(rcm({ currency: 'INR', rcm_minor: { igst: 10000 }, still_to_pay_total_minor: 6000 }).igst, 6000);
console.log('msc003-rcm-still ok');
