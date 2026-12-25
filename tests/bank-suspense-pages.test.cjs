'use strict';
// @type: unit
/**
 * bank-suspense-pages.test.cjs - 25 Dec 2026: the parked lines are read to the END, or no figure is shown. The api answers at most 200 a page (whatever is asked), so one read said 200 lines and 2,000.00 for 250 lines of 10.00.
 *
 * OWNS      the proof that the ONE reader (bsuRead) reads page after page up to items_total: 0, 200, 201, 250 and 2,000 lines; a failing page shows no count and no total; a line answered while the pages load is neither twice nor lost; one reader for list, strip and card
 * HAND      250 lines of 10.00 = 2,500.00 = 250,000 minor; 201 = 201,000; 2,000 lines = 10 reads
 * CALLED BY ci.yml (the unit checks): node tests/bank-suspense-pages.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');

const line = (number) => ({ entry_no: 'MJ/' + number, ref: 'MJ/' + number, date: '2026-10-03', side: 'dr', open_minor: 1000 });
/* the api as it answers: at most 200 a page, the open items first then the cleared, items_total the whole list, count the open ones */
function server(total) {
  const state = { items: Array.from({ length: total }, (_, at) => line(at + 1)), reads: [], fail: 0, before: null };
  state.answer = ({ limit, page }) => {
    state.reads.push(page || 1);
    if (state.before) state.before(page || 1);
    if (state.fail === (page || 1)) throw Object.assign(new Error('down'), { status: 500 });
    const size = Math.min(limit || 100, 200), at = page || 1, open = state.items.filter((item) => item.open_minor !== 0);
    const ordered = open.concat(state.items.filter((item) => item.open_minor === 0));
    return { currency: 'AUD', parked: ordered.slice((at - 1) * size, at * size).map((item) => Object.assign({}, item)), count: open.length, items_total: state.items.length, page: at, limit: size };
  };
  return state;
}
function screen(source) {
  const ctx = { console, EP: {}, tx: (words) => words, txf: (words, vars) => words.replace(/\{(\w+)\}/g, (_, key) => vars[key]),
    bkstE: String, bkMoney: (minor) => 'A$' + (minor / 100).toFixed(2), shopDay: String, bkstMonth: String, scrErr: (failure, what, retry) => '<div role="alert">Could not load ' + what + '<button onclick="' + retry + '">Try again</button></div>',
    api: (name, options) => Promise.resolve().then(() => source.answer(options.query)), location: { hash: '#bank' }, history: {} };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.addEventListener = () => {};
  ctx.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
  vm.createContext(ctx);
  vm.runInContext(app('page-more.js'), ctx);
  vm.runInContext(app('bank-suspense.js'), ctx);
  return ctx;
}
const shown = async (source) => { const ctx = screen(source); await ctx.bsuRead(true); return ctx; };
const figures = (ctx) => vm.runInContext('PARKED.answer && JSON.stringify([PARKED.answer.count, PARKED.answer.total_minor])', ctx);
const of = (lines) => JSON.stringify([lines, lines * 1000]);

(async () => {
  for (const [lines, pages] of [[0, 1], [200, 1], [201, 2], [250, 2], [2000, 10]]) {
    const source = server(lines), ctx = await shown(source);
    assert.strictEqual(figures(ctx), of(lines), lines + ' lines');
    assert.strictEqual(source.reads.length, pages, lines + ' lines read ' + source.reads.join());
  }
  console.log('ok  0, 200, 201, 250 and 2,000 parked lines: every one counted and added');

  const broken = server(250);
  broken.fail = 2;
  const failed = await shown(broken);
  assert.strictEqual(figures(failed), null, 'a failing second page: no figure at all');
  assert.ok(/Try again/.test(failed.bsuStripHtml()) && !/A\$/.test(failed.bsuStripHtml()) && /Try again/.test(failed.bsuPageHtml()) && !/bank-suspense-total/.test(failed.bsuPageHtml()), 'the bar and the list say it, with no total');
  broken.fail = 0;
  await failed.bsuRetry();
  assert.strictEqual(figures(failed), of(250), 'Try again reads it all');
  console.log('ok  a failing page: a sentence and Try again, never part of a total');

  /* a line of page 1 is answered while page 2 is on its way: it moves to the end and every later line shifts up by one */
  const moving = server(250);
  moving.before = (page) => { if (page === 2 && !moving.done) { moving.done = true; moving.items[4].open_minor = 0; } };
  const after = await shown(moving);
  const refs = vm.runInContext('PARKED.answer.items.map((item) => item.ref).join()', after).split(',');
  assert.strictEqual(new Set(refs).size, refs.length, 'no line twice');
  assert.strictEqual(figures(after), of(249), 'none lost: the answered one is out, all others counted');
  console.log('ok  a line answered while the pages load: none twice, none lost');

  const readers = fs.readdirSync(path.join(__dirname, '..', 'public', 'app')).filter((file) => /\.js$/.test(file) && app(file).includes('booksSuspenseItems'));
  /* the second name is the ledger's aged list (as at a day): it shows the api's own total over the whole list and pages the rows; it adds nothing */
  assert.deepStrictEqual(readers, ['bank-suspense.js', 'books-suspense-list.js'], 'the bank screens have ONE reader of the parked lines: list, strip and card all read it');
  assert.ok(!/sumMinor|\.reduce\([^)]*open_minor/.test(app('books-suspense-list.js')), 'the aged list adds no money of its own');
  assert.ok(/const BANK_RULES_PAGE = 200;/.test(app('cap-bank-rules.js')), 'the rules ask for a page the api gives');
  console.log('ok  one reader; no page asked above 200');
})().catch((failure) => { console.error(failure); process.exit(1); });
