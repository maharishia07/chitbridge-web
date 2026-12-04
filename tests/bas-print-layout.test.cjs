/* tests/bas-print-layout.test.cjs — SPEC-DOC-GALLERY 8.1 gap 5 (printable BAS): the Print action prints the boxes the server answered.
 * HAND  A fixture answer of an AU BAS (G1, 1A, 1B, 9): the print view lists EVERY box code with its amount through the one money unit and the answer's currency, the period, due date, form name, authority, the engine's notes and the "prepared, not lodged" words; nothing is added up here.
 * Fails without the fix: peReturnPrintHtml / the Print button do not exist.   CARD 14-accounting/tax-return */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public/app/cap-period.js'), 'utf8').replace(/\r\n/g, '\n');
const grab = (name) => { const m = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n').exec(src); assert.ok(m, name + ' not found'); return m[0]; };
const ctx = { Object, String, Array, PE_RET: { r: null }, tx: (s) => s, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  peMoney: (m, c) => c + ' ' + (m / 100).toFixed(2), peTaxWord: () => 'GST', peReturnStage: (r) => ({ word: r.prepared, lodge: true }) };
vm.createContext(ctx);
vm.runInContext(grab('peReturnPrintHtml'), ctx);
const r = { currency: 'AUD', form: 'BAS', name: 'Business activity statement', authority: 'ATO', prepared: 'Prepared, not lodged', period: { label: '2026-27 Q1', due: '2026-10-28' },
  columns: [], net_minor: 15000, notes: ['Cash basis, read from the books'],
  boxes: [{ code: 'G1', label: 'Total sales', amount_minor: 1045000 }, { code: '1A', label: 'GST on sales', amount_minor: 95000 }, { code: '1B', label: 'GST on purchases', amount_minor: 80000 }, { code: '9', label: 'Payable', amount_minor: 15000 }] };
const html = ctx.peReturnPrintHtml(r);
['G1', '1A', '1B', '9'].forEach((code) => assert.ok(html.includes('data-testid="pr-print-box-' + code + '"'), 'box ' + code));
assert.ok(html.includes('AUD 950.00') && html.includes('AUD 150.00'), "amounts with the answer's currency");
['Business activity statement', 'ATO', '2026-27 Q1', '2026-10-28', 'Cash basis, read from the books', 'Prepared, not lodged'].forEach((w) => assert.ok(html.includes(w), w));
assert.ok(!html.includes('<th>GST</th>'), 'no tax column when the answer has none');
assert.ok(ctx.peReturnPrintHtml(Object.assign({}, r, { columns: ['tax'], boxes: [{ code: '1A', label: 'x', amount_minor: 1, tax_minor: 2 }] })).includes('<th>GST</th>'), 'tax column when present');
assert.ok(/peBtn\('pr-print', 'Print', 'peReturnPrint\(\)'/.test(src), 'the Print button beside Copy figures');
assert.ok(/ret-printing/.test(fs.readFileSync(path.join(__dirname, '..', 'public/app/accounts-page.css'), 'utf8')), 'print stylesheet');
console.log('  ok   bas print layout');
