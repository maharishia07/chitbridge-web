/**
 * books-compare-columns-1231.test.cjs - which columns of a comparison stand, and what a change cell says (public/app/books-compare-columns.js).
 * ID        BKS005
 * HAND FIGURES  four periods Jul, Aug, Sep, Oct; Jul is before the books, Sep has nothing in them. So Jul is dropped (1), Sep is left out and named, Aug and Oct
 *               stand; Oct's own period before (Sep) is not shown, so Oct carries no change. More is worse for a cost and better for income.
 * CARD      14-accounting/statements-tb-pandl-bs-party-statement
 * OWNER     cb-reports
 * RISK      money (a change shown against a period that is not on screen; a cost's rise painted as good)
 */
'use strict';
const assert = require('assert');
const path = require('path');

let empties = false, kind = 'amt';
globalThis.CBCompare = {
  showsEmpty: () => empties, changeKind: () => kind,
  seenPl: () => [{ none: true, words: 'Jul' }, { none: false, words: 'Aug' }, { none: true, words: 'Sep' }, { none: false, words: 'Oct' }]
};
Object.assign(globalThis, { esc: (words) => String(words), tx: (words) => words, bkFig: (minor) => 'F' + minor, bkSharePct: (bp) => bp / 100 + '%' });
require(path.join(__dirname, '..', 'public', 'app', 'books-compare-columns.js'));
const Compare = globalThis.CBCompare;

let pass = 0;
const t = (name, work) => { try { work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

const reply = () => ({
  columns: [{ label: 'Jul', before_books: true }, { label: 'Aug', income_change_minor: 5 }, { label: 'Sep', income_change_minor: 6 }, { label: 'Oct', income_change_minor: 7, change_why: 'x' }],
  by_line: { income: [{ name: 'Sales', columns_minor: [10, 20, 30, 40], columns_change_minor: [null, 5, 6, 7], accounts: [{ columns_minor: [1, 2, 3, 4] }] }], expense: [] }
});

t('only the periods wholly before the books are leading; the last period always stands', () => {
  assert.deepStrictEqual([Compare.leading([{ before_books: true }, { before_books: true }, {}]), Compare.leading([{ before_books: true }, { before_books: true }]), Compare.leading([])], [2, 1, 0]);
});
t('an empty period is left out and named, figures move with their columns, and no change is shown against a hidden period', () => {
  const out = Compare.trim(reply());
  assert.deepStrictEqual([out.dropped, out.nothing, out.columns.map((column) => column.label)], [1, ['Sep'], ['Aug', 'Oct']]);
  assert.deepStrictEqual(out.by_line.income[0].columns_minor, [20, 40]);
  assert.deepStrictEqual(out.by_line.income[0].columns_change_minor, [null, null]);
  assert.deepStrictEqual(out.by_line.income[0].accounts[0].columns_minor, [2, 4]);
  assert.deepStrictEqual([out.columns[1].income_change_minor, out.columns[1].change_why], [null, '']);
});
t('with "Show" pressed the empty period stands, and the changes between neighbours come back', () => {
  empties = true;
  const out = Compare.trim(reply());
  assert.deepStrictEqual(out.columns.map((column) => column.label), ['Aug', 'Sep', 'Oct']);
  assert.deepStrictEqual(out.by_line.income[0].columns_change_minor, [null, 6, 7]);
  empties = false;
});
t('a cost that rose is red, income that rose is green, a cost that fell is green, neither side and zero have no colour', () => {
  const cell = (minor, costs) => Compare.changeCell(minor, null, 'AUD', costs, '', '', 1000);
  assert.ok(cell(500, true).includes('var(--red') && cell(500, true).includes('+F500'));
  assert.ok(cell(500, false).includes('var(--green'));
  assert.ok(cell(-500, true).includes('var(--green') && cell(-500, false).includes('var(--red'));
  assert.ok(!cell(500, null).includes('style=') && !cell(0, true).includes('style='));
});
t('no figure from the server is a dash with its reason, never a zero; "in %" says new when there was nothing before', () => {
  assert.strictEqual(Compare.changeCell(null, null, 'AUD', true, 'still running', '', 0), '<td class="num cmp-chg" title="still running">–</td>');
  kind = 'pct';
  assert.ok(Compare.changeCell(700, null, 'AUD', false, '', '', 700).includes('>new<'));
  assert.ok(Compare.changeCell(500, 1250, 'AUD', false, '', '', 4500).includes('>+12.5%<'));
  kind = 'none';
  assert.strictEqual(Compare.changeCell(500, 1250, 'AUD', false, '', '', 4500), '');
});
console.log(pass + ' passed');
