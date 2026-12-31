/**
 * books-bs-drawn-1231.test.cjs - the drawn balance sheet's columns, signs and words from the server's figures (public/app/books-bs-drawn.js).
 * ID        BKS048
 * HAND FIGURES  30 Nov: assets 1,00,000 = liabilities 20,000 + equity 80,000. 31 Dec: 1,50,000 = 30,000 + 1,20,000 (minor units). Changes +50,000 assets (good),
 *               +10,000 liabilities (a debt that grew: bad), +40,000 equity. A month before the books (31 Oct) is not a column.
 * CARD      14-accounting/books
 * OWNER     cb-reports
 * RISK      money (a column against the wrong month; a debt that grew painted as good)
 */
'use strict';
const assert = require('assert');
const path = require('path');

const seen = { asked: null, painted: null };
let paintPage = null, reply = null;
Object.assign(globalThis, {
  esc: (words) => String(words), tx: (words) => words, bkDate: (day) => day, bkMoney: (minor) => 'M' + minor, bkToday: () => '2026-12-31', bkFyFrom: () => '2026-07-01',
  bkTbDayWords: (day) => day, bkTbDays: () => [], bkDrillLink: (code, name) => name, bkStmtCss: () => '', bkTbLineLoaded: async () => {}, bkRefused: (failure) => { throw failure; },
  BK: { tab: 'bs' }, CBCompare: { on: () => false, leading: (months) => months.filter((month) => month.before_books).length },
  CBViewDoor: { register: (key, paint) => { paintPage = paint; } },
  CBDrawn: { paint: (body, page) => { seen.painted = page; }, figures: (list) => list, figure: (minor) => 'F' + minor, downloadMenu: () => ({ key: 'get' }) },
  api: async (name, options) => { seen.asked = [name, options.query]; return reply; }
});
require(path.join(__dirname, '..', 'public', 'app', 'books-bs-drawn.js'));

const line = (minor, change, rest) => Object.assign({ minor, columns_change_minor: change }, rest);
const books = (balanced) => ({
  currency: 'AUD', balanced,
  by_month: {
    months: [{ as_at: '2026-10-31', before_books: true }, { as_at: '2026-11-30' }, { as_at: '2026-12-31' }],
    rows: [
      line([0, 100000, 150000], [null, null, 50000], { side: 'assets', code: '1100', name: 'Bank' }),
      line([0, 20000, 30000], [null, null, 10000], { side: 'liabilities', code: '2200', name: 'GST collected' }),
      line([0, 9000, 4000], [null, null, -5000], { side: 'assets', code: '1200', name: 'Debtors' })
    ],
    totals: { total_assets: line([0, 100000, 150000], [null, null, 50000]), total_liabilities: line([0, 20000, 30000], [null, null, 10000]), total_equity: line([0, 80000, 120000], [null, null, 40000]) }
  }
});
const rowOf = (table, name) => table.split('</tr>').find((row) => row.includes('>' + name + '<'));

let pass = 0;
const t = async (name, work) => { try { await work(); pass++; console.log('  ok  ' + name); } catch (error) { process.exitCode = 1; console.log('  FAIL ' + name); } };

(async () => {
  await t('one day beside the month end before it: newest first, the month before the books is no column', async () => {
    reply = books(true);
    await paintPage({}, { key: 'view-door' });
    assert.deepStrictEqual(seen.asked, ['booksBS', { by: 'month', count: 2 }]);
    const table = seen.painted.table;
    assert.ok(table.includes('<th class="num">2026-12-31</th><th class="num">2026-11-30</th><th class="num">Change</th>') && !table.includes('2026-10-31'));
    assert.ok(rowOf(table, 'Bank').includes('<td class="num">F150000</td><td class="num">F100000</td><td class="num bkd-up">+F50000</td>'));
  });
  await t('a debt that grew reads bad, an asset that fell reads bad with its minus, each amount without its sign twice', async () => {
    const table = seen.painted.table;
    assert.ok(rowOf(table, 'GST collected').includes('<td class="num bkd-down">+F10000</td>'));
    assert.ok(rowOf(table, 'Debtors').includes('<td class="num bkd-down">-F5000</td>'));
    assert.ok(rowOf(table, 'Nothing'), 'a side with no ledger is one line that says so');
  });
  await t('the large figures are the newest column; equity says how much more than the month before; a sheet that does not balance says so', async () => {
    assert.deepStrictEqual(seen.painted.figures.map((one) => [one.key, one.shown]), [['assets', 'M150000'], ['liabilities', 'M30000'], ['equity', 'M120000'], ['balanced', '✓ balances']]);
    assert.strictEqual(seen.painted.figures[2].words, 'equity, M40000 more than 2026-11-30');
    reply = books(false);
    await paintPage({}, { key: 'view-door' });
    assert.strictEqual(seen.painted.figures[3].shown, '⚠ does not balance');
  });
  console.log(pass + ' passed');
})().catch((error) => { console.error(error); process.exit(1); });
