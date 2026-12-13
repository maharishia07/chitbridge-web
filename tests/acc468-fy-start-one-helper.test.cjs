/* tests/acc468-fy-start-one-helper.test.cjs — ACC-468 (web half): ONE year helper for the screens.
 * HAND  A shop whose year starts in April (NZ): the month 2026-03 belongs to the year that started in 2025, 2026-04 to the one that started in 2026; that year ends in 2027-03.
 *       A calendar-year shop (start month 1): 2026-03 is year 2026, which ends 2026-12. The same helper (cap-books.js bkYearStart, read by cap-bank-home bkhFyOf / bkhFyEnd) answers for the bank
 *       home, its chart and the statements.
 * GUARD No file in public/app writes `fyStartMonth || n`, `start_month || n` or `typeof bkYearStart` (a silent year of our own); the bank readers call the helper.  CARD 14-accounting/README
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = path.join(__dirname, '..', 'public/app');
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8').replace(/\r\n/g, '\n');


const bank = read('cap-bank-home.js');
const line = (name) => { const m = new RegExp('const ' + name + ' = [^\n]*\n').exec(bank); assert.ok(m, name + ' not found'); return m[0]; };
for (const [start, cases] of [[4, [['2026-03', 2025, '2026-03'], ['2026-04', 2026, '2027-03'], ['2026-12', 2026, '2027-03']]], [1, [['2026-03', 2026, '2026-12'], ['2026-12', 2026, '2026-12']]]]) {
  const ctx = { Number, String, bkYearStart: () => start };
  vm.createContext(ctx);
  vm.runInContext(line('bkhPad') + line('bkhStartMonth') + line('bkhFyOf') + line('bkhFyEnd') + 'this.fyOf = bkhFyOf; this.fyEnd = bkhFyEnd;', ctx);
  for (const [month, year, end] of cases) {
    assert.strictEqual(ctx.fyOf(month), year, 'start ' + start + ': ' + month + ' belongs to the year that began in ' + year);
    assert.strictEqual(ctx.fyEnd(ctx.fyOf(month)), end, 'start ' + start + ': that year ends ' + end);
  }
}

/* the guard: code only (comments stripped) */
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
const BAD = [/fyStartMonth\s*\|\|\s*\d/, /startMonth\s*\|\|\s*\d/, /start_month\s*\|\|\s*\d/, /typeof bkYearStart/, /(?:fy|fyStart|yearStart|startMonth|start_month)\s*\|\|\s*1/, /['"]-01-01['"]/]; /* W6-25: no `|| 1` year, no literal January 1 for a year start */
const ALLOWED = { 'cap-country.js': 1 }; /* the registration form: `answer.fy_start_month || 0` is its "not answered yet" mark, not a year */
const hits = fs.readdirSync(app).filter((f) => f.endsWith('.js')).map((f) => [f, BAD.reduce((n, re) => n + (strip(read(f)).match(new RegExp(re.source, 'g')) || []).length, 0)]).filter(([, n]) => n);
for (const [f, n] of hits) assert.ok(n <= (ALLOWED[f] || 0), f + ' holds a silent year start (' + n + ') — read bkYearStart through the helper');
for (const f of ['cap-bank-statements.js', 'cap-bank-chart.js']) assert.ok(!/Number\([^)]*slice\(5, 7\)\)\s*>=\s*bk/.test(strip(read(f))), f + ' computes a year from a month itself');
assert.ok(/const bkhStartMonth = \(\) => bkYearStart\(\);/.test(bank), 'the bank home reads the one year helper, with no fallback');
console.log('acc468-fy-start-one-helper (web): ok');
