/* tests/v2-03-made-by-words.test.cjs: V2-03 / AW-15 (DECISIONS 3 Dec, Money & tax item 4: "every entry names the PERSON who made it, never the business name alone").
 * The api stamps posted_by { name, role, firm } on every new entry (api #1682); an older row has posted_by null. ONE formatter, CBBooksActing.madeByWords / madeByWho, says it on every screen.
 * Runs the real books-acting.js on the live shapes (both directions), then guards that no other screen builds made-by words itself, reads made_by (the COMPANY's name for an owner) or the
 * till's source.by (a sign-in handle) for them. FAILS WHEN: the formatter falls back to made_by / source.by / the shop's name, or a screen writes "Made by ..." itself. OWNS: the V2-03 web guard. CALLED BY: ci. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app');
const read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
const SHOP = 'Wattle Lane Cafe Pty Ltd (SIT AU R4)', HANDLE = 'walk5-owner-au'; // the finding's own words: RV/2026-27/000001 read "Made by <SHOP> (owner)", the line "rung by <HANDLE>"
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '');
const SESSION = { token: 'h.' + b64({ identity_type: 'entity', display_name: SHOP }) + '.s', role: 'entity', name: HANDLE, entity: HANDLE };
const jwtPayload = (t) => JSON.parse(Buffer.from(String(t).split('.')[1], 'base64').toString());
function load() {
  const root = { document: { getElementById() { return null; } }, sessionStorage: { setItem() {} }, SESSION, jwtPayload };
  root.window = root;
  vm.runInNewContext(read('books-acting.js'), root);
  return root.CBBooksActing;
}
let pass = 0;
const t = (name, fn) => { fn(); pass++; };
const A = load();
const entry = (posted_by) => ({ entry_no: 'RV/2026-27/000001', made_by: SHOP, source: { kind: 'bill', by: HANDLE }, posted_by });

t('ACC-501 (Athi 5 Dec): the owner made it = NO made-by words, named or not, never the company or the handle', () => {
  assert.strictEqual(A.madeByWords(entry({ name: null, role: 'owner', firm: null })), '');
  assert.strictEqual(A.madeByWords(entry({ name: 'Mia Chen', role: 'owner', firm: null })), '');
});
t('ACC-501: "(name not recorded)" is never said by any made-by words', () => {
  [{ name: null, role: 'owner' }, { name: null, role: 'staff' }, { name: null, role: 'adviser', firm: 'F' }].forEach((who) => {
    assert.ok(!/name not recorded/.test(A.madeByWords(entry(who)) + A.madeByWho(entry(who))), JSON.stringify(who));
  });
});
t('staff: the person and the role', () => assert.strictEqual(A.madeByWords(entry({ name: 'Ravi Kumar', role: 'staff', firm: null })), 'Made by Ravi Kumar (staff)'));
t('staff with no name: the role alone', () => assert.strictEqual(A.madeByWords(entry({ name: null, role: 'staff', firm: null })), 'Made by the staff'));
t('adviser: the person, the role and the firm (a firm signing as itself is said once)', () => {
  assert.strictEqual(A.madeByWords(entry({ name: 'Pat Lee', role: 'adviser', firm: 'Bayside Bookkeeping' })), 'Made by Pat Lee · Bayside Bookkeeping (adviser)');
  assert.strictEqual(A.madeByWords(entry({ name: 'Bayside', role: 'adviser', firm: 'Bayside' })), 'Made by Bayside (adviser)');
});
t('system (a job, no signed-in person): made automatically', () => assert.strictEqual(A.madeByWords(entry({ name: null, role: 'system', firm: null })), 'Made automatically'));
t('an OLD row (posted_by null) reads "not recorded": never the made_by company, never the handle, never "(owner)"', () => {
  assert.strictEqual(A.madeByWords(entry(null)), 'Maker not recorded');
  assert.strictEqual(A.madeByWho(entry(null)), 'Not recorded');
  assert.strictEqual(A.madeByWho(entry({ name: null, role: 'owner', firm: null })), 'Owner', 'a filter option starts with a capital');
  assert.strictEqual(A.madeByWho(entry({ name: null, role: 'system', firm: null })), 'Automatic');
});
t('an unknown role is not guessed', () => assert.strictEqual(A.madeByWords(entry({ name: 'X', role: 'mystery' })), 'Maker not recorded'));
t('a reader that sends no posted_by at all says nothing (no claim from made_by)', () => {
  assert.strictEqual(A.madeByWords({ made_by: SHOP, source: { by: HANDLE } }), '');
  assert.strictEqual(A.madeByWords({ made_by: 'Ravi Kumar' }), '', 'made_by alone is never read for words');
  assert.strictEqual(A.madeByWho(null), '');
});
t("inside a client's books (auditor/adviser): the same words, for the client", () => {
  const B = load();
  B.enter({ id: 'S', name: SHOP }, 'auditor');
  assert.strictEqual(B.madeByWords(entry({ name: null, role: 'owner', firm: null })), '');
  assert.strictEqual(B.madeByWords(entry({ name: 'Ravi Kumar', role: 'staff', firm: null })), 'Made by Ravi Kumar (staff) for ' + SHOP);
  assert.strictEqual(B.madeByWords(entry(null)), 'Maker not recorded');
  const pat = entry({ name: 'Pat Lee', role: 'adviser', firm: 'Bayside' });
  assert.strictEqual(B.postedByWords(pat), B.madeByWords(pat), 'the list column is the same formatter');
});

/* ── the guard: ONE formatter ── */
const ACTING = read('books-acting.js');
const body = (src, name) => { const m = new RegExp('function ' + name + '\\([^)]*\\) \\{[^]*?\\r?\\n\\s*\\}\\r?\\n').exec(src); assert.ok(m, name + ' exists'); return m[0]; };
/** every way a screen could build made-by words itself: a "Made by" literal joined to something, or with a {hole} */
const BUILDS = /(['"`])Made by[^'"`]*\1\)?\s*\+|\+\s*(?:words\(|tx\()?['"`]Made by|['"`]Made by \{/;
const codeLines = (src) => src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l));
function offenders(dir, files) {
  return files.filter((n) => n !== 'books-acting.js').filter((n) => codeLines(fs.readFileSync(path.join(dir, n), 'utf8')).some((l) => BUILDS.test(l)));
}
/** a screen that reads made_by: the whole set allowed, each with its owner and why */
const MADE_BY_READERS = {
  'cap-bank-store.js': 'cb-finance: the bank sign-off log (bank_rec_log by_name/made_by) is the V2-03 follow-up the plan names (same helper, next PR)'
};
t('the formatter reads posted_by only: no made_by, no source.by, no shop-name test', () => {
  const f = body(ACTING, 'makerOf') + body(ACTING, 'personWords') + body(ACTING, 'madeByWho') + body(ACTING, 'madeByWords');
  assert.ok(/posted_by/.test(f));
  assert.ok(!/made_by|source|\.by\b|isShopName|signedInShop|SESSION/.test(f), 'madeByWords must not read made_by, source.by or the shop name');
});
t('no screen builds "Made by ..." itself', () => {
  assert.deepStrictEqual(offenders(APP, fs.readdirSync(APP).filter((n) => /\.js$/.test(n))), []);
});
t('no screen reads made_by (allow-list names its owner)', () => {
  const files = fs.readdirSync(APP).filter((n) => /\.js$/.test(n) && n !== 'books-acting.js');
  const readers = files.filter((n) => codeLines(read(n)).some((l) => /\.made_by\b/.test(l)));
  assert.deepStrictEqual(readers.filter((n) => !MADE_BY_READERS[n]), [], 'a new made_by reader: use CBBooksActing.madeByWords');
  Object.values(MADE_BY_READERS).forEach((why) => assert.ok(/^cb-[a-z]+/.test(why)));
});
t('the screens that say who made an entry call the formatter', () => {
  const books = read('cap-books.js'), drill = read('books-grant-drill.js'), filters = read('books-grant-filters.js');
  assert.ok(/CBBooksActing\.madeByWords\(e\)/.test(body(books, 'bkPostedByText')), 'Day book line + detail');
  assert.ok(/root\.CBBooksActing\.madeByWords\(entry\)/.test(body(drill, 'entryMadeBy')), 'practice door entry panel');
  assert.ok(/CBBooksActing\.madeByWho\(row\)/.test(body(filters, 'madeBy')), 'auditor "Made by" filter');
  assert.ok(/!\(typeof CBBooksActing !== 'undefined' && CBBooksActing\.madeByWho\(entry\)\) \?/.test(body(books, 'bkRungPart')), 'a stamped entry never shows the till handle ("rung by")');
});
t('hostile: a screen that builds its own made-by words is caught', () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v203-'));
  fs.writeFileSync(path.join(dir, 'x.js'), "function f(e) {\n  return words('Made by') + ' ' + e.made_by;\n}\n");
  fs.writeFileSync(path.join(dir, 'y.js'), "function g(e) {\n  return tx('Made by {name}').replace('{name}', e.source.by);\n}\n");
  fs.writeFileSync(path.join(dir, 'z.js'), "var label = words('Made by'); // a filter label is fine\n");
  assert.deepStrictEqual(offenders(dir, ['x.js', 'y.js', 'z.js']), ['x.js', 'y.js']);
  fs.rmSync(dir, { recursive: true, force: true });
});
t('hostile: a formatter that falls back to made_by is caught', () => {
  const bad = ACTING.replace("if (!maker.known) return entry.by_rule ? '' : words('Maker not recorded');","if (!maker.known) return entry.made_by ? 'Made by ' + entry.made_by : '';");
  assert.notStrictEqual(bad, ACTING);
  assert.ok(/made_by/.test(body(bad, 'madeByWords')));
});
console.log('v2-03-made-by-words ok (' + pass + ' checks)');
