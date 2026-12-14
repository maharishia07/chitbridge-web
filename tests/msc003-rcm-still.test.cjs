/* MSC-003: the reverse charge still to pay is the server's own figure (still_to_pay_rcm_minor) — an object, or null = not known with the server's sentence; an older server (no key) draws what it drew before. */
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'cap-period.js'), 'utf8');
const part = (name) => { const at = src.indexOf('function ' + name + '('); assert(at >= 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
const box = { esc: (s) => String(s), txf: (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => o[k]), peMoney: (m) => 'INR ' + m / 100, tx: (s) => s };
vm.createContext(box);
['peGstStillMinor', 'peGstStillTotal', 'peGstHeadsOf', 'peGstRcmStill', 'peGstRcmUnknownHTML'].forEach((n) => { try { vm.runInContext(part(n), box); } catch (e) { box[n] = null; } });
vm.runInContext('function peGstHeadsOf(a) { return ["cgst", "sgst", "igst"]; }', box);
const run = (expr, answer) => { box.answer = answer; return vm.runInContext(expr, box); };
// hand case (INR): rcm igst 10000 owed, 4000 paid against it -> the server says { igst: 6000 }, total 6000
const sent = { rcm_minor: { igst: 10000 }, still_to_pay_total_minor: 6000, still_to_pay_rcm_minor: { igst: 6000 } };
assert.strictEqual(run('peGstRcmStill(answer).igst', sent), 6000, 'the server figure, no subtraction');
assert.strictEqual(run('peGstRcmUnknownHTML(answer)', sent), '', 'known: nothing extra said');
// null = not known: no prefilled head, the total is said "without the reverse charge, which is not known" with the server sentence
const unknown = { rcm_minor: { igst: 10000 }, still_to_pay_total_minor: 6000, still_to_pay_rcm_minor: null, still_to_pay_rcm_note: 'A payment has no amount.' };
assert.strictEqual(run('peGstRcmStill(answer)', unknown), null);
const said = run('peGstRcmUnknownHTML(answer)', unknown);
assert(said.includes('INR 60, without the reverse charge, which is not known') && said.includes('A payment has no amount.'), said);
// an older server (no key) draws what it drew: the old hand-out of the total
const older = { rcm_minor: { igst: 10000 }, still_to_pay_total_minor: 6000 };
assert.strictEqual(run('peGstRcmStill(answer).igst', older), 6000);
assert.strictEqual(run('peGstRcmUnknownHTML(answer)', older), '');
console.log('msc003-rcm-still ok');
