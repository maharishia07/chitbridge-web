/**
 * cb-quiet-loaded.test.cjs - THE STD-CATCH LOGGER (cbQuiet) IS DEFINED ONCE AND EVERY PAGE THAT CALLS IT LOADS THAT ONE.
 * OWNS      the proof that app/cb-words.js is the only definition of cbQuiet · cbQuietLog, that no page which calls cbQuiet lacks the tag for it,
 *           and that a real circle page path (the bank post: bank-preview.js + cap-bank-post.js) now records its swallowed failure through it.
 * WHY       cbQuiet lived inline in till.html only; ~25 files call it behind `typeof cbQuiet`, so on every other page those catches were dead and the
 *           failure went unlogged (error-capture measure, 30 Nov 2026). Undo the move (delete the definition from cb-words.js) and this goes red.
 * CALLED BY .github/workflows/ci.yml (with the other e2e guards) · could fold into e2e/script-tag-globals.cjs once its patterns cover `typeof X` guards
 * Run: node e2e/cb-quiet-loaded.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pub = (...p) => path.join(__dirname, '..', 'public', ...p);
const WORDS = 'app/cb-words.js';
/* lab/design/test pages (none in the circle) that call `if (window.cbQuiet)` or tag a script that does, and do not load the string door: their catch stays dead until they load it (backlog line, not circle) */
const NOT_LOADED_YET = ['bill-print.html', 'country-lab.html', 'standards.html', 'cart-design.html', 'design-mock.html', 'lifecycle-test.html', 'list-lab.html', 'screen-gallery.html', 'shell-lab.html', 'storefront-design.html', 'supplier-design.html'];
let ran = 0; const ok = (m) => { console.log('ok  ' + m); ran++; };

/* 1. one definition */
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'vendor' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const sources = walk(pub()).filter((f) => /\.(js|html)$/.test(f));
const defs = sources.filter((f) => /\bfunction\s+cbQuiet\s*\(|\bcbQuiet\s*=\s*function|(window|globalThis|root)\.cbQuiet\s*=[^=]/.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(pub(), f).split(path.sep).join('/'));
assert.deepStrictEqual(defs, [WORDS], 'cbQuiet must be defined once, in ' + WORDS + '; found: ' + defs.join(', '));
ok('cbQuiet is defined in one file: ' + WORDS);

/* 2. every page that calls it loads it */
const calls = (src) => /\bcbQuiet\b/.test(src);
const missing = [];
fs.readdirSync(pub()).filter((n) => n.endsWith('.html')).forEach((name) => {
  const html = fs.readFileSync(pub(name), 'utf8');
  const tagged = [...html.matchAll(/<script\b[^>]*\bsrc=["']\/?([^"'?#]+)/gi)].map((m) => m[1]);
  const uses = calls(html) || tagged.some((s) => /^app\/.+\.js$/.test(s) && fs.existsSync(pub(s)) && calls(fs.readFileSync(pub(s), 'utf8')) && s !== WORDS);
  if (uses && !tagged.includes(WORDS) && !NOT_LOADED_YET.includes(name)) missing.push(name);
});
assert.deepStrictEqual(missing, [], 'pages that call cbQuiet but do not load /' + WORDS + ': ' + missing.join(', '));
ok('every page that calls cbQuiet loads /' + WORDS + ' (allowed gap: ' + NOT_LOADED_YET.join(', ') + ')');

/* 3. the real files, no stand-in for cbQuiet: a circle (bank) page's swallowed failure is recorded */
vm.runInThisContext(fs.readFileSync(pub(WORDS), 'utf8'), { filename: WORDS });
assert.strictEqual(typeof globalThis.cbQuiet, 'function', 'cb-words.js defines cbQuiet as a page global');
require(pub('app/shop-time.js'));
const P = require(pub('app/bank-preview.js')), POST = require(pub('app/cap-bank-post.js'));
const lines = [0, 1].map((i) => ({ date: '2026-10-0' + (i + 1), narration: 'Line ' + i, debit_minor: 1000 + i, credit_minor: 0 }));
const money = (minor) => ({ amount_minor: minor, currency: 'AUD' });
const engine = {
  recon: { parse: () => ({ ok: true, lines, warnings: [], skipped: [], opening_minor: 0, closing_minor: 0 }), match: () => ({ matched: [], unmatched_stmt: lines.map((l, i) => Object.assign({ i }, l)), unmatched_ledger: [] }), nearMatches: () => ({}), suggest: (l) => ({ event: { type: 'expense', date: l.date, amount: 1 } }) },
  project: {
    refsOf: (ls) => ls.map((l, i) => 'bank:' + 'b'.repeat(23) + i + '-1'),
    project: (ls) => ({ ok: true, currency: 'AUD', lines: ls.map((l, i) => ({ i, state: 'proposed', ready: true, blockers: [], ref: 'bank:' + 'b'.repeat(23) + i + '-1', entry: { lines: [] }, party: null, event: { type: 'expense', date: l.date, amount: 1 } })), ledger: [], brs: null,
      totals: { entries: 2, in: money(0), out: money(1), tax: money(0), from: '2026-10-01', to: '2026-10-28' }, counts: { lines: 2, in_books: 0, proposed: 2, ready: 2, needs_you: 0 }, parties_to_create: [] })
  }
};
(async () => {
  const api = async (key) => { if (key === 'booksEventsBatch') throw new Error('batch refused for the test'); return { entry_no: 'MJ-1', duplicate: false }; };
  const ctl = P.create({ engine, currency: 'AUD', statementCurrency: () => 'AUD', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post: POST.adapter({ api, who: { role: 'owner' } }), lockedMonth: () => null });
  assert.ok(ctl.load('ok', 'x.csv').ok);
  const before = cbQuietLog().length;
  const said = await ctl.postReady();
  assert.strictEqual(said.added, 2, 'the lines still go one at a time (behaviour unchanged)');
  const logged = cbQuietLog().slice(before).filter((r) => /^bank-post: the many-entries call/.test(r.where));
  assert.strictEqual(logged.length, 1, 'the swallowed batch failure is recorded once through cbQuiet');
  assert.match(logged[0].message, /batch refused for the test/);
  ok('a bank post whose batch call fails is recorded through cbQuiet (' + logged[0].where.slice(0, 30) + '...)');
  console.log(ran + ' checks passed');
})().catch((e) => { console.error('FAIL ' + (e && e.stack || e)); process.exit(1); });
