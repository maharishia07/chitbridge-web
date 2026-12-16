'use strict';
/* tests/dues-paging-1204.test.cjs — PG-1: every dues read follows the api's pages and reads the totals from the server.
 * Guards (source, no browser; each fails when the fix is undone):
 *   1. every api('booksDues' call is inside bkDuesPages(…) or asks limit '1' (the picture that reads aged_totals only);
 *   2. no reduce / += over a *_minor figure in the dues callers (the group heads read reply.groups);
 *   3. bkDuesPages goes through CBPageMore.readAllPages (the one page-following helper), carries the first page's asOf, and checks the join against the server's total;
 *   4. the page loads page-more.js before cap-books.js on every page that loads cap-books.js.
 * HAND-COMPUTED: 5 parties, page size 2 → three answers 2 · 2 · 1; a join that repeats a party or comes up short of `total` is read again, a second miss throws LIST_MOVED.
 * OWNER cb-finance · CARD finance/dues
 */
const fs = require('fs'), assert = require('assert'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ok   ' + name); };
const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const CALLERS = ['public/app/cap-books.js', 'public/app/cap-finance.js', 'public/app/cap-finance-pay.js', 'public/app/accounts-bills.js', 'public/app/cap-mis-pictures.js'];

ok('every api(\'booksDues\' call follows the pages (bkDuesPages) or asks one row (limit 1)', () => {
  CALLERS.forEach((file) => {
    const text = strip(read(file));
    for (const match of text.matchAll(/api\('booksDues'/g)) {
      const before = text.slice(Math.max(0, match.index - 160), match.index);
      assert(/bkDuesPages\(/.test(before) || /limit: '1'/.test(read(file)) && file.endsWith('cap-mis-pictures.js') || /pcRead\(/.test(before), file + ' reads /dues without following the pages near: ' + before.slice(-80));
    }
  });
  assert(/pcRead\(generation, 'owed', 'booksDues', \{ limit: '1' \}/.test(read('public/app/cap-mis-pictures.js')));
});
ok('no dues caller adds a *_minor figure (reduce / +=): the group heads read the server\'s groups', () => {
  ['public/app/cap-finance.js', 'public/app/cap-finance-pay.js', 'public/app/accounts-bills.js'].forEach((file) => {
    assert(!/\.reduce\([^\n]*_minor|\+=\s*Number\([^)]*_minor|total \+ Number\([^)]*_minor/.test(strip(read(file))), file + ' sums a money figure in the browser');
  });
  assert(/FIN\.groups/.test(read('public/app/cap-finance.js')) && /PAYABLES_TAB\.groups/.test(read('public/app/cap-finance-pay.js')));
});
ok('bkDuesPages: the one helper, the first page\'s asOf on later pages, the join checked against total', () => {
  const books = read('public/app/cap-books.js');
  const fn = books.slice(books.indexOf('function bkDuesPages'), books.indexOf('async function booksDuesLoad')), more = read('public/app/page-more.js');
  [[fn, 'CBPageMore.readAllChecked('], [fn, "carry: 'asOf'"], [more, 'readAllPages('], [more, 'reply.total'], [more, 'LIST_MOVED']].forEach((pair) => assert(pair[0].includes(pair[1]), 'missing ' + pair[1]));
  assert(!/_minor/.test(strip(fn)), 'bkDuesPages must not touch a money figure');
});
ok('every page that loads cap-books.js loads page-more.js first', () => {
  fs.readdirSync(path.join(root, 'public')).filter((name) => name.endsWith('.html')).forEach((name) => {
    const page = read('public/' + name), at = page.indexOf('/app/cap-books.js"');
    if (at < 0 || /^public\/app\.html$/.test('public/' + name)) return;
    const more = page.indexOf('/app/page-more.js"');
    assert(more >= 0 && more < at, name + ' loads cap-books.js without page-more.js before it');
  });
});
ok('behaviour: 5 parties over pages of 2 · 2 · 1 join to all five; a repeat is read again; a second miss throws LIST_MOVED', () => {
  const books = read('public/app/cap-books.js');
  const src = books.slice(books.indexOf('function bkDuesPages'), books.indexOf('/** ⭐ ONE READ for every row')) + '\nthis.bkDuesPages = bkDuesPages;';
  const more = read('public/app/page-more.js');
  const ctx = { window: {}, globalThis: null, Promise, Object, Number, Error };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(more, ctx); vm.runInContext(src, ctx);
  const asked = [];
  const answers = (script) => (extra) => { asked.push(extra); const step = script.shift(); return Promise.resolve(step); };
  const page = (ids, next, asOf) => ({ asOf: asOf || '2026-12-04', total: 5, parties: ids.map((id) => ({ party_id: id })), next, more: !!next });
  return (async () => {
    const good = [page(['a', 'b'], '2'), page(['c', 'd'], '4'), page(['e'], null)];
    const out = await ctx.bkDuesPages(answers(good));
    assert.strictEqual(out.parties.map((p) => p.party_id).join(''), 'abcde');
    assert.strictEqual(asked[1].after, '2'); assert.strictEqual(asked[1].asOf, '2026-12-04');
    const moved = [page(['a', 'b'], '2'), page(['b', 'c'], '4'), page(['d'], null), page(['a', 'b'], '2'), page(['c', 'd'], '4'), page(['e'], null)];
    assert.strictEqual((await ctx.bkDuesPages(answers(moved))).parties.length, 5);
    const bad = [page(['a', 'b'], '2'), page(['b', 'c'], '4'), page(['d'], null), page(['a', 'b'], '2'), page(['b', 'c'], '4'), page(['d'], null)];
    let failed = null; try { await ctx.bkDuesPages(answers(bad)); } catch (error) { failed = error; }
    assert(failed && failed.code === 'LIST_MOVED');
  })().then(() => { console.log('  ok   (async part)'); }, (error) => { console.error(error); process.exit(1); });
});
console.log('\n' + pass + ' passed');
