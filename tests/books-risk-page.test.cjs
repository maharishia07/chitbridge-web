'use strict';
/**
 * books-risk-page.test.cjs - the Risk & Compliance page paints what the server's own reads answered: it adds, rounds and dates nothing itself
 * (REQ-RISK-COMPLIANCE step 1: every figure equals the page it comes from).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const code = fs.readFileSync(path.join(__dirname, '../public/app/cap-books-risk.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const banned = [/\bMath\./, /\.reduce\(/, /parseFloat|parseInt|Number\(/, /getTime\(|86400|\bnew Date\(/, /_minor\b\s*[+\-*/]=?[^/*]/, /[+\-*/]\s*\w+(\.\w+)*_minor\b/, /\.query\(|\bfetch\(/];

for (const rule of banned) assert.ok(!rule.test(code), 'cap-books-risk.js does its own work: ' + rule + ' at ' + (code.split('\n').find((line) => rule.test(line)) || '').trim().slice(0, 160));
console.log('books-risk-page: ' + banned.length + ' rules, 0 failed');

/* the painted words, with the host's helpers stood in for */
const fill = (words, values) => words.replace(/\{(\w+)\}/g, (all, name) => (name in values ? values[name] : all));
Object.assign(global, {
  tx: (words) => words, txf: fill, txn: (one, many, count) => fill(count === 1 ? one : many, { count: count }), esc: (words) => String(words),
  bkMoney: (minor, currency) => (currency || '') + ' ' + minor, bkDate: (day) => day, cbRefusalSaid: (error, fallback) => error.message || fallback,
  api: () => Promise.reject(new Error('the books are asleep')), console: Object.assign({}, console, { warn: () => {} })
});
require('../public/app/risk-words.js');
const page = require('../public/app/cap-books-risk.js');

/* what was looked at comes from the server's checks: never "nothing" for one that did not run */
const said = (checks, found) => global.CBRiskWords.checked({ checks: checks }, { tx: (words) => words, txf: fill }, found || 0);
const check = (key, state) => ({ key: key, state: state });
const australia = said([check('returns', 'looked'), check('tax_invoices', 'looked')]);
assert.strictEqual(australia, 'Looked at: returns due, supplier bills with no tax invoice. Nothing found there.');
const india = said([check('returns', 'not_looked'), check('tax_invoices', 'looked'), check('own_papers', 'not_looked')]); /* the Emirates answer the same shape */
assert.strictEqual(india, 'Looked at: supplier bills with no tax invoice. Nothing found there. Returns are not looked at yet for this country. Not looked at yet: your own registrations and licences.');
const broken = said([check('returns', 'failed'), check('privacy', 'looked')], 1);
assert.strictEqual(broken, 'Could not be read: returns due.');
assert.strictEqual(said([check('customers_late', 'failed')]), 'Could not be read: late customers.');

/* a privacy request has a legal day: the band is never clean while one is open */
const asked = { rule: 'privacy_request', date: '2027-01-09', late: false };
const band = page.rkBand({ key: 'compliance', label: 'Compliance', state: 'looked', groups: [{ rule: 'privacy_request', words: 'Privacy requests open', count: 1 }], items: [asked] });
assert.ok(band.includes('Privacy request') && band.includes('due 2027-01-09') && !band.includes('Nothing open'), 'an open privacy request is not shown: ' + band);

/* an opened customer: the row's own late sum, money not yet due apart from it, and "there is more" past one page */
page.RISK.answer = { currency: 'AUD' };
global.CBList = { pager: () => '<nav data-testid="pager"></nav>' };
const late = { bills: [{ bill_no: 'A', overdue: true, days_overdue: 40, owed_minor: 184869 }], total: 51, page: 1, next: 2, bands: { not_due: 40000 } };
const opened = page.rkBills({ party_id: 'p1', needs: { overdue_minor: 334869 } }, late);
assert.ok(opened.includes('AUD 334869 late') && opened.includes('Not yet due: AUD 40000') && opened.includes('1 of 51 late bills') && opened.includes('data-testid="pager"'), 'the opened customer: ' + opened);

/* a cash read that failed says why, and the band does not also say there is nothing */
page.rkReadCash().then((cash) => {
  assert.strictEqual(cash.failed, 'the books are asleep');
  page.RISK.cash = cash;
  const shown = page.rkBand({ key: 'cash', label: 'Cash', state: 'looked', groups: [], items: [] });
  assert.ok(shown.includes('the books are asleep') && !shown.includes('Nothing open'), 'a failed cash read: ' + shown);
  /* the switched-on Cash part: its table and its tile say the same figure, standing where the plain lines stand */
  global.CBRiskCash = require('../public/app/risk-cash-rows.js');
  global.CBRiskParts = require('../public/app/risk-parts.js');
  require('../public/app/place-risk-cash.js');
  global.bookForm = (part) => part === 'risk-cash';
  const cashRead = { days: 30, opening_minor: 100, in_minor: 0, out_minor: 400, closing_minor: -300, lowest: { date: '2027-01-05', balance_minor: -300 }, uncounted: { words: 'Money late is not counted.' },
    series: [{ date: '2027-01-05', in_minor: 0, out_minor: 400, balance_minor: -300, items: [{ name: 'Quartzline', amount_minor: 400, kind: 'due_out' }] }] };
  const part = global.CBRiskParts.shown({})[0];
  const context = { kind: { key: 'cash' }, data: cashRead, say: { tx: (words) => words, txf: fill, esc: (words) => String(words), money: (minor) => 'AUD ' + minor, date: (day) => day } };
  const drawn = global.CBRiskParts.body(part, context);
  const table = page.rkBand({ key: 'cash', label: 'Cash', state: 'looked', groups: [], items: [] }, drawn);
  assert.ok(table.includes('class="rk-cash"') && table.includes('Short from 2027-01-05') && table.includes('Money late is not counted.') && !table.includes('Nothing open'), 'the cash table: ' + table);
  assert.strictEqual(global.CBRiskParts.tile(part, context).big, 'AUD 300 short');
  /* the Credit part: the tile says the server's amount and count, and leaves the late list to the page */
  require('../public/app/place-risk-credit.js');
  global.bookForm = (part) => part === 'risk-credit';
  const credit = global.CBRiskParts.shown({})[0];
  const late = { kind: { key: 'credit', state: 'looked', amount_minor: 900, late_count: 3 }, say: context.say };
  assert.deepStrictEqual(global.CBRiskParts.tile(credit, late), { big: 'AUD 900', under: '3 customers late', bad: true });
  assert.strictEqual(global.CBRiskParts.body(credit, late), '');
  console.log('books-risk-page: 6 painted cases, 0 failed');
}).catch((failure) => { console.error(failure.message); process.exit(1); });
