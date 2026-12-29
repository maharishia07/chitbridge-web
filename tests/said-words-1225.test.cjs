'use strict';
// @type: unit
/* tests/said-words-1225.test.cjs — the same thing is said one way (the owner, 25 Dec) on the pages of the Sunday path.
 * HAND-COMPUTED  2 July 2026 reads "02 Jul 2026" (the owner, 26 Dec); an all-figures date stays 02/07; the five age words are Not due · 0–30 ·31–60 · 61–90 days · Over 90 days.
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
  assert.strictEqual(JSON.stringify(Object.values(words.CB_SAID.age)), JSON.stringify(['Not due', '0–30 days', '31–60 days', '61–90 days', 'Over 90 days'])); /* 26 Dec: a bill due today stands in the first late box and is not late, so it starts at 0 */
  assert.strictEqual(words.CB_SAID.dispute, 'In dispute');
  assert.strictEqual(words.CB_SAID.ytd, 'This year to date');
  assert.strictEqual(words.CB_SAID.balanceAsAt, 'Balance as at {date}');
});

ok('LW25-30: never signed off is a thing to do only for a seat that may sign off', () => {
  const ctx = vm.createContext({ esc: (s) => String(s) });
  ctx.window = ctx;
  vm.runInContext(src('bank-tb-line.js'), ctx);
  const draw = (canSign) => ctx.CBBankTbLine.html([{ account_id: 'a1', code: '1500', name: 'Business bank account', state: 'never' }], { tx: (w) => w, txf: (w) => w, codes: {}, ids: 'x', canSign });
  const signer = draw(true).replace(/<[^>]+>/g, ''), reader = draw(false).replace(/<[^>]+>/g, '');
  assert.ok(signer.includes('To do') && signer.includes('Business bank account: not yet signed off against the bank statement.') && signer.includes('Sign off in Bank'), signer);
  assert.ok(!reader.includes('To do') && reader.includes('Business bank account: not yet signed off against the bank statement.') && reader.includes('Open Bank') && !reader.includes('Sign off in Bank'), reader);
});

ok('LW25-28: a row of profit figures has one word and one sign rule', () => {
  const ctx = vm.createContext({ tx: (w) => w });
  const books = src('cap-books.js'), line = (name) => books.slice(books.indexOf('function ' + name), books.indexOf('\n', books.indexOf('function ' + name)));
  vm.runInContext(line('bkProfitWord(') + '\n' + line('bkProfitShown('), ctx);
  const say = (row) => [ctx.bkProfitWord(row), ...row.map((n) => ctx.bkProfitShown(n, row))].join(' | ');
  assert.strictEqual(say([-500, -20]), 'Loss | 500 | 20');
  assert.strictEqual(say([-810136, 0]), 'Loss | 810136 | 0');
  assert.strictEqual(say([300, -20]), 'Profit (loss) | 300 | -20');
  assert.strictEqual(say([-810136, 450000]), 'Profit (loss) | -810136 | 450000');
  assert.strictEqual(say([0, 0]), 'Profit | 0 | 0');
  assert.strictEqual(ctx.bkProfitWord(-1), 'Loss');
});

ok('LW25-28: the columns table: one month profit, one loss keeps the minus and reads Profit (loss); nil reads Profit, never Loss', () => {
  const ctx = vm.createContext({ tx: (w) => w, esc: String, bkFig: (m) => '[' + m + ']', plcHeading: () => 'month', plcDrillCell: () => '' });
  const books = src('cap-books.js'), line = (name) => books.slice(books.indexOf('function ' + name), books.indexOf('\n', books.indexOf('function ' + name)));
  const cols = src('cap-books-plcols.js').replace(/\r\n/g, '\n'), at = cols.indexOf('function plcTable(');
  const cellAt = cols.indexOf('function plcMonthCell('); /* 26 Dec: a month's figure has its own small writer (the new P&L page writes a dash for nil); without a `look` it is the plain figure */
  vm.runInContext(line('bkProfitWord(') + '\n' + line('bkProfitShown(') + '\n' + cols.slice(cols.indexOf('function plcShare(')).split('\n')[0] + '\n' + cols.slice(cellAt, cols.indexOf('\n}\n', cellAt) + 3) + cols.slice(at, cols.indexOf('\n}\n', at) + 3), ctx);
  const bottom = (a, b) => /<tr class="bk-tot"><td>([^<]*)<\/td>((?:<td class="num">\[-?\d+\]<\/td>)+)<\/tr><\/tbody>/.exec(ctx.plcTable({ profit_minor: a + b }, [{ profit_minor: a }, { profit_minor: b }], 'AUD')).slice(1).join(' ').replace(/<[^>]+>/g, '');
  assert.strictEqual(bottom(450000, -1260136), 'Profit (loss) [450000][-1260136][-810136]');
  assert.strictEqual(bottom(0, 0), 'Profit [0][0][0]');
  assert.strictEqual(ctx.bkProfitWord(0), 'Profit');
  assert.strictEqual(ctx.bkProfitWord([0]), 'Profit');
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
ok('a day beside a month word is two digits and the month three letters, however the caller asked (26 Dec); all figures keep theirs', () => {
  const w = shop(), at = '2026-07-02T02:00:00Z';
  const day = (o) => w.CBShopTime.date(at, o);
  assert.ok(/^02 Jul 2026/.test(day()), 'default: ' + day());
  assert.ok(/^02 Jul/.test(day({ day: 'numeric', month: 'short' })), 'a caller asking numeric: ' + day({ day: 'numeric', month: 'short' }));
  assert.ok(/^02 Sep 2026/.test(w.CBShopTime.day('2026-09-02')), 'September: ' + w.CBShopTime.day('2026-09-02'));
  assert.ok(/^02 Jul 26/.test(w.CBShopTime.datetime(at)), 'a moment carries the year: ' + w.CBShopTime.datetime(at));
  assert.ok(/02.07/.test(day({ day: '2-digit', month: '2-digit', year: 'numeric' })), 'all figures: ' + day({ day: '2-digit', month: '2-digit', year: 'numeric' }));
});
ok('BAS Copy figures and Print are not solid: solid is the main action', () => {
  const t = src('cap-period.js');
  ['pr-copy', 'pr-print'].forEach((id) => assert.ok(new RegExp("peBtn\\('" + id + "', '[^']+', '[^']+', 'supact-sec', '-'\\)").test(t), id));
});
/* FIN-193, hand case: owed 1,100.00 + 1,100.00 in dispute + 880.00 = 3,080.00 "You owe"; 1,100.00 held, so To pay 1,980.00. After the 880.00 is disputed too: still 3,080.00, held 1,980.00, To pay 1,100.00 */
(async () => {
  const run = async (disputed, held) => {
    const asked = [];
    const ctx = vm.createContext({ tx: (w) => w, BK: {}, bkMoney: (m) => 'A$' + (m / 100).toFixed(2), api: async (name, o) => { asked.push(o.query); return { payables: { held_minor: held } }; } });
    ctx.window = ctx;
    vm.runInContext(src('day-book-kind.js'), ctx);
    vm.runInContext(src('cap-books-needs.js'), ctx);
    const reply = { asOf: '2026-12-25', parties: [{ disputed_minor: disputed }, { disputed_minor: 0 }] };
    await ctx.bkDuesHeldRead(reply, 'pay');
    ctx.BK.duesRaw = reply;
    return { words: ctx.bkDuesHeldWords('AUD'), asked };
  };
  const before = await run(110000, 110000), after = await run(198000, 198000), none = await run(0, 0);
  ok('FIN-193: the You owe head says the held part with the server figure, before and after step 16', () => {
    assert.strictEqual(before.words, ' · includes A$1100.00 held in dispute');
    assert.strictEqual(after.words, ' · includes A$1980.00 held in dispute');
    assert.strictEqual(before.asked[0].finance, '1');
    assert.strictEqual(none.asked.length, 0, 'nothing disputed: nothing more is read');
  });
  ok('the pay side is headed You owe, never To pay', () => {
    const t = src('cap-books.js');
    assert.ok(!/'To collect' : 'To pay'\), s\]/.test(t) && !/v: 'pay', label: tx\('To pay'\)/.test(t));
    assert.strictEqual(words.CB_SAID.youOwe, 'You owe');
  });
  console.log('said-words-1225: ' + pass + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
