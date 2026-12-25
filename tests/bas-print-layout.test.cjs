/* tests/bas-print-layout.test.cjs — SPEC-DOC-GALLERY 8.1 gap 5 (printable BAS): the Print action prints the boxes the server answered, and the basis line the screen shows.
 * HAND  A fixture answer of an AU BAS (G1, 1A, 1B, 9): the print view lists EVERY box code with its amount through the one money unit and the answer's currency, the period, due date, form name, authority, the engine's notes, the basis ("Basis: cash") and the "prepared, not lodged" words; nothing is added up here.
 *       The basis line is ONE helper (peReturnBasisHtml): the screen (peReturnPaint) and the print both call it, neither writes its own.
 * Fails without the fix: peReturnPrintHtml / peReturnBasisHtml / the Print button do not exist.   CARD 15-tax-and-country-packs/gst-returns-bas-vat */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replace(/\r\n/g, '\n');
const src = read('public/app/cap-period-year.js'), screen = read('public/app/cap-period.js');
const grab = (name) => { const m = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n').exec(src); assert.ok(m, name + ' not found'); return m[0]; };
const ctx = { Object, String, Array, PE_RET: { r: null }, tx: (s) => s, bkDate: String, esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  peMoney: (m, c) => c + ' ' + (m / 100).toFixed(2), peTaxWord: () => 'GST', peReturnStage: (r) => ({ word: r.prepared, lodge: true }) };
vm.createContext(ctx);
['peReturnBasisHtml', 'peReturnWhoHtml', 'peReturnSumRow', 'peReturnPrintRow', 'peReturnPrintTop', 'peReturnPrintHtml'].forEach((name) => vm.runInContext(grab(name), ctx));
vm.runInContext(require('../e2e/lib/lift-fn.cjs').liftFns('public/app/cap-period-close.js', ['peReturnToPay', 'peToPayParts', 'peToPayWords', 'peToPayPartsHTML']), ctx); /* basowed-1224 C01: the print's amount to pay is the headline's own reader */
ctx.txf = (text, values) => text.replace(/\{(\w+)\}/g, (match, key) => values[key]);
const r = { currency: 'AUD', form: 'BAS', name: 'Business activity statement', authority: 'ATO', prepared: 'Prepared, not lodged', tax_basis: 'cash', period: { label: '2026-27 Q1', due: '2026-10-28' },
  columns: [], net_minor: 15000, notes: ['Cash basis, read from the books'],
  boxes: [{ code: 'G1', label: 'Total sales', amount_minor: 1045000 }, { code: '1A', label: 'GST on sales', amount_minor: 95000 }, { code: '1B', label: 'GST on purchases', amount_minor: 80000 }, { code: '9', label: 'Payable', amount_minor: 15000 }] };
/* the sheet's rules: amounts and labels never wrap, and the line above the figure to pay is on the sum row only */
const css = read('public/app/accounts-page.css');
assert.ok(css.includes('.pr-print-table td.mono,.pr-print-table th:first-child,.pr-print-table td:first-child{white-space:nowrap;overflow-wrap:normal}'), 'amounts and first column keep nowrap');
assert.deepStrictEqual(css.match(/[^{}]*\{border-bottom:0;border-top:1px solid\}/g).map((rule) => rule.split('{')[0]), ['.pr-print-table .pr-print-sum td'], 'the sum line only on the sum row');
const html = ctx.peReturnPrintHtml(r);
['G1', '1A', '1B', '9'].forEach((code) => assert.ok(html.includes('data-testid="pr-print-box-' + code + '"'), 'box ' + code));
assert.ok(html.includes('AUD 950.00') && html.includes('AUD 150.00'), "amounts with the answer's currency");
['Business activity statement', 'ATO', '2026-27 Q1', '2026-10-28', 'Cash basis, read from the books', 'Prepared, not lodged'].forEach((w) => assert.ok(html.includes(w), w));
assert.ok(html.includes('Basis: cash'), 'the print says the basis the answer carries (cash)');
assert.ok(ctx.peReturnPrintHtml(Object.assign({}, r, { tax_basis: 'accrual' })).includes('Basis: accrual'), 'the print says accrual when the answer does');
assert.ok(!ctx.peReturnPrintHtml(Object.assign({}, r, { tax_basis: undefined })).includes('Basis:'), 'an answer that names no basis prints no basis line (nothing guessed)');
assert.ok(!html.includes('<th>GST</th>'), 'no tax column when the answer has none');
assert.ok(ctx.peReturnPrintHtml(Object.assign({}, r, { columns: ['tax'], boxes: [{ code: '1A', label: 'x', amount_minor: 1, tax_minor: 2 }] })).includes('<th>GST</th>'), 'tax column when present');
assert.ok(/peBtn\('pr-print', 'Print', 'peReturnPrint\(\)'/.test(screen), 'the Print button beside Copy figures');
assert.ok(/peReturnBasisHtml\(returnAnswer\)/.test(screen), 'the screen shows the basis through the same helper');
assert.ok(!/Basis: |'Basis'/.test(screen), 'the screen does not write its own basis words');
assert.ok(/ret-printing/.test(read('public/app/accounts-page.css')), 'print stylesheet');
console.log('  ok   bas print layout');
