/* e2e/bank-filters-1223.test.cjs — the notes from the live bank run (23 Dec 2026): a cost filter shows its money sign, a date filter is a date, the search matches any part of the words, the tick box is on the left.
 * OWNS      bulkShown partial search + date range (bank-bulk.js) · the filter boxes' kinds (bank-bulk-filters.js) · the tick box leading the line (bank-guess-tabs.js bghLineHtml)
 * CALLED BY .github/workflows/ci.yml (web job)
 * PROVES    undo the change and a test here fails: "coles" must find "SHELL COLES EXPRESS" over the WHOLE list, "to" and "from" cut by date, the amount box is the shared money field, the dates are the shared date control, the tick is drawn first. */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const app = (file) => path.join(__dirname, '..', 'public', 'app', file), src = (file) => fs.readFileSync(app(file), 'utf8');
const B = require(app('bank-bulk.js')), { pageText } = require('./lib/page-text.cjs');
const line = (key, narration, debit, date) => ({ key, state: 'needs_you', line: { narration, debit_minor: debit, credit_minor: 0, date } });
const items = [line('a', 'SHELL COLES EXPRESS 1234', 5500, '2026-03-02'), line('b', 'COLES SUPERMARKET 22', 4400, '2026-06-10'), line('c', 'Shell Reddy 9', 3000, '2026-09-30'), line('d', 'RENT', 132000, '2026-01-05')];
const keys = (list) => list.map((one) => one.key);
const set = (patch) => Object.assign(B.BULK, { words: '', limit: '', over: '', from: '', to: '' }, patch);

set({ words: 'coles' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['a', 'b'], 'any part of the words finds the line');
set({ words: 'SHELL' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['a', 'c'], 'any case');
set({ words: 'hell col' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['a'], 'each typed word is a part of the narration: "hell col" finds SHELL COLES');
set({ words: 'shell zzz' });
assert.deepStrictEqual(keys(B.bulkShown(items)), [], 'every typed word must be inside the line');
set({ words: 'shell coles' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['a'], 'every typed word is looked for, in any order, anywhere in the narration');
console.log('ok  partial search: any part, any case, every word');

set({ from: '2026-03-01', to: '2026-06-30' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['a', 'b'], 'from and to are both included');
set({ from: '2026-09-01' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['c'], 'from only');
set({ words: 'shell', limit: '40', from: '2026-09-01' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['c'], 'words + under + dates together');
set({ over: '40', limit: '60' });
assert.deepStrictEqual(keys(B.bulkShown(items)), ['b', 'a'].sort(), 'at least 40.00 and under 60.00 (a 55.00, b 44.00)');
console.log('ok  date range and amount together');

const rows = Array.from({ length: 10000 }, (v, i) => line('k' + i, i % 97 === 0 ? 'SHELL COLES EXPRESS ' + i : 'WOOLWORTHS ' + i, 1000 + i, '2026-05-05'));
set({ words: 'coles' });
const t0 = Date.now(), found = B.bulkShown(rows).length;
assert.strictEqual(found, Math.ceil(10000 / 97), 'the whole list is searched, not only the drawn page');
assert.ok(Date.now() - t0 < 500, 'a 10,000-line search is quick (took ' + (Date.now() - t0) + ' ms)');
console.log('ok  the search reads all 10,000 lines (' + (Date.now() - t0) + ' ms)');

const filters = src('bank-bulk-filters.js'), tabs = src('bank-guess-tabs.js'), bar = src('bank-bulk.js');
assert.ok(/CBUiMoney\.input\(/.test(filters) && /cur: bulkCurrency\(\)/.test(filters), 'the amount box is the shared money field with the statement currency sign');
assert.ok(!/bank-bulk-limit"? placeholder/.test(bar), 'no second hand-made amount box in bank-bulk.js');
assert.ok(/type="date" data-cbdate/.test(filters) && /bank-bulk-' \+ field/.test(filters) && /'From'/.test(filters) && /'To'/.test(filters), 'dates are the shared date control, named From and To');
assert.ok(/at least \{amount\}/.test(filters) && /under \{amount\}/.test(filters) && /bkMoney\(limit, bulkCurrency\(\)\)/.test(filters), 'the chip says "under A$60.00" with the sign');
assert.ok(/bulkFiltersHtml\(\)/.test(bar) && /bulkChipsHtml\(\)/.test(bar), 'the bar draws the boxes and the chip');
assert.ok(/'<div class="bht-row"[^;]*\+ \(lead \|\| ''\) \+ '<span class="grow">/.test(tabs), 'the tick box (lead) is drawn BEFORE the words: on the left');
assert.ok(!/bht-btns">' \+ \(typeof bulkTickHtml/.test(tabs), 'the tick box is no longer among the buttons on the right');
assert.ok(/bank-bulk-filters\.js/.test(pageText('accounts.html')), 'the page loads the filters file');
console.log('ok  filter kinds and the tick on the left');

/* 24 Dec (covweb-1224): the file above was only read as text, so nothing ever RAN the two functions. Load it under its own name and call them. */
const vm = require('vm'), sandbox = {
  BULK: { words: '', limit: '', over: '', from: '', to: '' },
  bkstE: (text) => String(text).replace(/"/g, '&quot;'), tx: (text) => text,
  txf: (text, values) => text.replace(/\{(\w+)\}/g, (whole, name) => values[name]),
  CBUiMoney: { input: (field) => '<money ' + field.tid + ' ' + field.cur + '>' },
  bulkCurrency: () => 'AUD', bulkLimitMinor: (typed) => (typed ? Number(typed) * 100 : null),
  bkMoney: (minor, currency) => currency + ' ' + (minor / 100).toFixed(2), bkDate: (day) => day,
};
vm.runInNewContext(filters, sandbox, { filename: app('bank-bulk-filters.js') });
const boxes = sandbox.bulkFiltersHtml();
assert.ok(/<money bank-bulk-over AUD>/.test(boxes) && /<money bank-bulk-limit AUD>/.test(boxes), 'both amount boxes are the money field in the statement currency');
assert.strictEqual((boxes.match(/type="date"/g) || []).length, 2, 'a From and a To date box');
assert.strictEqual(sandbox.bulkChipsHtml(), '', 'no filter, no chip line');
Object.assign(sandbox.BULK, { words: ' petrol ', over: '10', limit: '60', from: '2026-10-01', to: '2026-10-31' });
assert.strictEqual(sandbox.bulkChipsHtml(), '<div class="bulk-chips" data-testid="bank-bulk-chip">&quot;petrol&quot; · at least AUD 10.00 · under AUD 60.00 · from 2026-10-01 · to 2026-10-31</div>');
console.log('ok  the filter boxes and the chip line, run');
