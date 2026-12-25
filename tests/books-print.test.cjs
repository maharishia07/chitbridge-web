/* tests/books-print.test.cjs - the paper form of the trial balance and balance sheet (books-print.js): part off = nothing registered; on = every row of the table on screen, its total once at the end,
 * the business, day, tax number and currency in the repeated head, no button or drill arrow; a print with its own sheet is left alone.
 * HAND: trial balance of two ledgers, 1,234.50 Dr and 1,234.50 Cr; paper carries both rows and the one total row after them.
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-print.js'), 'utf8');

const list = (items) => Object.assign(items.slice(), { forEach: Array.prototype.forEach });
function cell(text, tag, cls = /\$/.test(text) ? 'num' : '') {
  return { tagName: tag || 'TD', colSpan: 1, textContent: text, classList: { contains: (c) => c === cls }, cloneNode() { return { textContent: text, querySelectorAll: () => list([]) }; } };
}
const row = (parent, cells, className) => ({ parentNode: parent, cells, className: className || '', style: {}, hidden: false });

function world(part, classes) {
  const thead = { tagName: 'THEAD' }, tbody = { tagName: 'TBODY' }, tfoot = { tagName: 'TFOOT' };
  thead.rows = [row(thead, ['Code', 'Ledger', 'Debit', 'Credit'].map((t) => cell(t, 'TH')))];
  const table = { tHead: thead, rows: [thead.rows[0],
    row(tfoot, [cell(''), cell('Total'), cell('A$1,234.50'), cell('A$1,234.50')]),
    row(tbody, [cell('1500'), cell('Business bank account ▸'), cell('A$1,234.50'), cell('')]),
    row(tbody, [cell('3000'), cell("Owner's capital ▸"), cell(''), cell('A$1,234.50')])] };
  const totalCell = { closest: () => table };
  const bkBody = { querySelector: (s) => (s === '[data-testid="bs-table"]' ? null : totalCell) };
  const byId = { bk_body: bkBody }, listeners = {}, marks = new Set(classes || []);
  const body = { classList: { contains: (c) => marks.has(c), add: (c) => marks.add(c), remove: (c) => marks.delete(c) }, appendChild(node) { byId[node.id] = node; } };
  const ctx = {
    document: { body, head: { appendChild() {} }, documentElement: body, getElementById: (id) => byId[id] || null,
      createElement: () => ({ setAttribute() {}, remove() { delete byId[this.id]; } }) },
    bookForm: (name) => part && name === 'head', addEventListener: (type, fn) => { listeners[type] = fn; },
    tx: (s) => s, esc: (s) => String(s), bkDate: (d) => d, bkShownAsAt: (r) => r.asOf, bkAmountsIn: (c) => 'All amounts in ' + c,
    BK: { tbLast: { asOf: '2026-12-25', currency: 'AUD' } }, CBBooksActing: { booksName: () => 'Harbour Auto Parts', onClear() {} },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, byId, listeners, marks };
}

const off = world(false);
assert.deepStrictEqual(Object.keys(off.listeners), [], 'part off: nothing is registered');
assert.ok(!off.ctx.CBBooksPrint, 'part off: nothing is offered');

const on = world(true);
on.listeners.beforeprint();
const html = on.byId.bk_print_sheet.innerHTML;
assert.ok(on.marks.has('bk-printing'), 'the body is marked for paper');
['Harbour Auto Parts', 'Trial balance as at 2026-12-25', 'All amounts in AUD', 'size:A4 portrait'].forEach((words) => assert.ok(html.indexOf(words) >= 0, words));
const thead = html.slice(html.indexOf('<thead>'), html.indexOf('</thead>'));
assert.ok(thead.indexOf('Harbour Auto Parts') >= 0 && thead.indexOf('Debit') >= 0, 'name and column heads are in the head, which every page repeats');
assert.ok(html.indexOf('▸') < 0 && html.indexOf('tfoot') < 0, 'no drill arrow; the total is not a repeating foot');
assert.ok(html.indexOf("Owner's capital") < html.indexOf('>Total<') && html.indexOf('>Total<') > html.indexOf('Business bank account'), 'the total comes once, after the rows');
assert.strictEqual(html.split('class="n">A$1,234.50<').length - 1, 4, 'the four figures, right and unbroken');
on.listeners.afterprint();
assert.ok(!on.byId.bk_print_sheet && !on.marks.has('bk-printing'), 'the sheet is taken away');

const other = world(true, ['ret-printing']);
other.listeners.beforeprint();
assert.ok(!other.byId.bk_print_sheet, 'a print with its own sheet is left alone');
const sheet = world(true);
const bsTable = { tHead: { rows: [] }, rows: [] };
sheet.byId.bk_body.querySelector = (s) => (s === '[data-testid="bs-table"]' ? bsTable : null);
Object.assign(sheet.ctx, { bkBsShownDay: (r) => r.asOf, cbBsForm: { lastReply: () => ({ asOf: '2026-12-24', currency: 'AUD' }) } });
sheet.listeners.beforeprint();
assert.ok(sheet.byId.bk_print_sheet.innerHTML.indexOf('Balance sheet as at 2026-12-24') >= 0, 'the balance sheet takes its day from the reply books-bs-form kept');
console.log('books-print: ok');
