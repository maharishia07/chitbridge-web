/* tests/books-places.test.cjs — a place for each new books page: every word off = the views and the menu as today, nothing fetched; a word on with no file or a failing page = the old page.
 * OWNS      the proof of app/books-places.js
 * CALLED BY ci.yml
 * FLOW      the real books-places.js (and books-acting.js) in a stand-in page
 * CARD      16-finance/cb-accounts
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
/** the module over a stand-in page with `words` on; file(ctx, word, name) plays a fetched script (nothing = the file is not there) */
function page(words, file) {
  const fetched = [], painted = [];
  const head = { appendChild: (node) => {
    fetched.push(node.href || node.src);
    if (node.src) Promise.resolve().then(() => { const name = /app\/(.+)\.js$/.exec(node.src)[1]; if (file) file(ctx, name.replace(/^place-/, ''), name); node.onload(); });
  } };
  const old = (name) => () => painted.push('old ' + name);
  const ctx = { document: { createElement: () => ({}), head }, BK: { tab: '', views: { receivables: old('receivables'), payables: old('payables'), overview: old('overview') } },
    bookForm: (word) => words.indexOf(word) >= 0, bkDues: old('dues'), bkPL: old('pl'), bkLockView: old('lock'),
    MENU_VIEWS: [], NAV_GROUPS: [['Period end', ['lock']]], KURAL_OF: {}, VIEW_ONLY_SHUT: {} };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('books-places.js'), ctx);
  const open = async (view) => { ctx.BK.tab = view; await ctx.BK.views[view]({ isConnected: true }); };
  return { ctx, fetched, painted, open };
}
/** the firm seat's own rule with `words` on */
function seat(words) {
  const ctx = { bookForm: (word) => words.indexOf(word) >= 0 };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('books-acting.js'), ctx);
  return ctx.CBBooksActing;
}
(async () => {
  /* every word off: the same painters, no view added, nothing fetched, no menu entry added or taken */
  const off = page([]);
  assert.deepStrictEqual(Object.keys(off.ctx.BK.views), ['receivables', 'payables', 'overview']);
  await off.open('receivables');
  assert.deepStrictEqual([off.fetched, off.painted, off.ctx.MENU_VIEWS.length], [[], ['old receivables'], 0]);
  assert.strictEqual(off.ctx.placeHides('receivables'), false);
  /* on, the files are not there: the old page on both views, the one that was never named too */
  const gone = page(['dueslist']);
  await gone.open('receivables');
  await gone.open('dues');
  assert.deepStrictEqual(gone.painted, ['old receivables', 'old dues']);
  assert.deepStrictEqual(gone.fetched, ['/app/cb-tile-list.css', '/app/cb-tile-list.js', '/app/dues-side.js', '/app/dues-list.js'], 'the row\'s own files, once, and no other');
  /* on, the files are there: the row's painter stands on both views */
  const there = page(['dueslist'], (ctx, word, name) => { if (name === 'dues-list') ctx.duesListPage = () => there.painted.push('new ' + ctx.BK.tab); });
  await there.open('dues');
  await there.open('receivables');
  await there.open('payables');
  assert.deepStrictEqual(there.painted, ['new dues', 'new receivables', 'old payables']);
  /* a row with no files named: place-<word>, which adds its painter; one that fails gives the old page */
  const added = page(['plmonths'], (ctx, word) => ctx.CBPlaces.add(word, (body, view) => added.painted.push('new ' + view)));
  await added.open('pl');
  assert.deepStrictEqual([added.painted, added.fetched], [['new pl'], ['/app/place-plmonths.css', '/app/place-plmonths.js']]);
  const broken = page(['doing'], (ctx, word) => ctx.CBPlaces.add(word, async () => { throw new Error('boom'); }));
  await broken.open('overview');
  assert.deepStrictEqual(broken.painted, ['old overview']);
  /* Period end on: its own row and view only. Its steps open the old pages, so #lock and #gstclose stay the old pages, for the owner and the auditor */
  const period = page(['periodend'], (ctx, word) => ctx.CBPlaces.add(word, (body, view) => period.painted.push('new ' + view)));
  assert.strictEqual(period.ctx.MENU_VIEWS[0][0], 'periodend');
  assert.deepStrictEqual(Array.from(period.ctx.NAV_GROUPS[0][1]), ['periodend', 'lock']);
  await period.open('periodend');
  assert.deepStrictEqual(period.painted, ['new periodend']);
  assert.deepStrictEqual(Object.keys(period.ctx.BK.views), ['receivables', 'payables', 'overview', 'periodend'], 'lock, gstclose and the other steps are not taken over');
  assert.ok(['lock', 'gstclose'].every((view) => seat(['periodend']).roleOpens('auditor', view)));
  /* the menu: a word alone takes nothing; with shortmenu its replaced entries go; Receivables stays while Dues is not drawn */
  assert.strictEqual(page(['periodend']).ctx.placeHides('assets'), false);
  const short = page(['periodend', 'dueslist', 'shortmenu']).ctx;
  assert.deepStrictEqual(['periodend', 'lock', 'gstclose', 'dues', 'receivables'].map((id) => short.placeHides(id)), [false, true, true, false, true]);
  short.cbDuesNavHid = true;
  assert.strictEqual(short.placeHides('receivables'), false);
  /* the firm's seat: the adviser keeps the supplier side once the new Dues page is on; both seats keep Period end */
  assert.deepStrictEqual([seat([]).roleOpens('adviser', 'payables'), seat(['dueslist']).roleOpens('adviser', 'payables'), seat(['dueslist']).roleOpens('auditor', 'payables')], [false, true, false]);
  assert.ok(seat([]).roleOpens('auditor', 'periodend') && seat([]).roleOpens('adviser', 'periodend'));
  /* each page's own file is there, says which word it is, and hands its painter over under that word only */
  ['/app/place-paylist.js', '/app/place-plmonths.js', '/app/place-todolist.js', '/app/place-doing.js', '/app/place-newentry.js', '/app/place-periodend.js',
    '/app/place-risk-credit.js', '/app/place-risk-cash.js', '/app/place-risk-operations.js', '/app/place-risk-market.js', '/app/place-risk-compliance.js'].forEach((path_) => {
    const name = path_.slice(5), word = name.slice(6, -3), source = read(name);
    assert.ok(source.includes('"' + word + '"'), name + ' says its word');
    assert.deepStrictEqual((source.match(/CBPlaces\.add\('[^']+'/g) || []).filter((call) => call !== "CBPlaces.add('" + word + "'"), [], name + ' adds only its own word');
  });
  console.log('books-places: ok');
})().catch((failure) => { console.error(failure); process.exit(1); });
