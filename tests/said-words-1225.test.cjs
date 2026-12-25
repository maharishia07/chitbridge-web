'use strict';
// @type: unit
/* tests/said-words-1225.test.cjs — the same thing is said one way (Athi 25 Dec) on the pages of the Sunday path.
 * HAND-COMPUTED  2 July 2026 reads "2 ..." (never "02 ..."); an all-figures date stays 02/07; the five age words are Not due · 1–30 · 31–60 · 61–90 days · Over 90 days.
 * GUARD: each screen that says one of these reads CB_SAID (day-book-kind.js); the old wording typed again in that file fails here.
 * OWNS CB_SAID and CBShopTime.plainDay's proof. */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const PUB = path.join(__dirname, '..', 'public');
const src = (f) => fs.readFileSync(path.join(PUB, 'app', f), 'utf8');
let pass = 0;
const ok = (n, f) => { f(); pass++; console.log('  ok   ' + n); };

const words = vm.createContext({});
vm.runInContext(src('day-book-kind.js'), words);
ok('the words', () => {
  assert.strictEqual(JSON.stringify(Object.values(words.CB_SAID.age)), JSON.stringify(['Not due', '1–30 days', '31–60 days', '61–90 days', 'Over 90 days']));
  assert.strictEqual(words.CB_SAID.dispute, 'In dispute');
  assert.strictEqual(words.CB_SAID.ytd, 'This year to date');
  assert.strictEqual(words.CB_SAID.balanceAsAt, 'Balance as at {date}');
});

/* [file, how many times it must read CB_SAID at least, what it must never type again] */
const READS = [
  ['cap-finance-pay.js', 1, /tx\('Held'\)/],
  ['cap-finance-pay-held.js', 3, /sectionHTML\('Held'\)/],
  ['cap-finance.js', 1, /'In dispute'/],
  ['cap-books.js', 4, /tx\('Disputed'\)|'In dispute'|'Current'\]|'90\+ days'|this year so far/],
  ['cap-crm-dues.js', 3, /'late since'|'Disputed'/],
  ['cap-crm.js', 1, /with late dues/],
  ['cap-books-needs.js', 2, /tx\('disputed'\)|\['disputed', 'Answer'/],
  ['mis-charts.js', 1, /'Not due'|Over 90 days'|1-30 days/],
  ['books-grant-reports.js', 5, /'Current'|'90\+'/],
  ['cap-books-tree.js', 1, /'Balance at \{date\}'/],
  ['cap-books-overview.js', 2, /This year so far|Hatched = late/]
];
READS.forEach(([file, atLeast, old]) => ok(file + ' reads the one word', () => {
  const text = src(file);
  assert.ok((text.match(/CB_SAID\./g) || []).length >= atLeast, file + ' must read CB_SAID at least ' + atLeast + ' times');
  assert.ok(!old.test(text), file + ' types the old wording again: ' + String(old.exec(text)));
}));

function shop() {
  const root = { console, Intl, Date, Math, Object, String, Number, Array, RegExp, JSON, isNaN, Error, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, navigator: { language: 'en-AU', languages: ['en-AU'] } };
  root.window = root; root.globalThis = root; root.self = root; root.addEventListener = () => {}; root.setTimeout = setTimeout;
  root.document = { documentElement: { setAttribute() {}, style: {} }, addEventListener() {}, querySelectorAll: () => [], getElementById: () => null };
  root.CB_SHOP_TZ = 'Australia/Sydney';
  const ctx = vm.createContext(root);
  ['engine/locale.js', 'app/shop-time.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(PUB, f), 'utf8'), ctx, { filename: f }));
  return root;
}
ok('a day beside a month word has no leading zero, however the caller asked; all figures keep it', () => {
  const w = shop(), at = '2026-07-02T02:00:00Z';
  const day = (o) => w.CBShopTime.date(at, o);
  assert.ok(/^2 /.test(day()), 'default: ' + day());
  assert.ok(/^2 /.test(day({ day: '2-digit', month: 'short' })), 'a caller asking 2-digit: ' + day({ day: '2-digit', month: 'short' }));
  assert.ok(/^2 /.test(w.CBShopTime.day('2026-07-02', { day: '2-digit', month: 'short', year: 'numeric' })));
  assert.ok(/02.07/.test(day({ day: '2-digit', month: '2-digit', year: 'numeric' })), 'all figures: ' + day({ day: '2-digit', month: '2-digit', year: 'numeric' }));
});
ok('BAS Copy figures and Print are not solid: solid is the main action', () => {
  const t = src('cap-period.js');
  ['pr-copy', 'pr-print'].forEach((id) => assert.ok(new RegExp("peBtn\\('" + id + "', '[^']+', '[^']+', 'supact-sec', '-'\\)").test(t), id));
});
console.log('said-words-1225: ' + pass + ' checks passed');
