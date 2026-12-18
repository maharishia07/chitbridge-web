'use strict';
/* FW2 words (Fable walk 19 Dec, rows FW2-05 · FW2-06 · FW2-07 · the 9zw Home line) — one stored test per fix, each fails when its fix is undone.
   FW2-06 Lock : the month bar never offers a month before the books start (the server's before_books) — HAND: books start Oct, Jul..Sep before_books, Oct open → "Lock Oct", not "Lock Jul"; no flag → still the first open month
   FW2-06 Tabs : the Bills tabs count the OPEN ones and say "unpaid" (3 issued, 2 unpaid read "Issued 2")
   FW2-06 Reports: Finance › Reports names the first measure Documents, not Chits
   FW2-05 Day book: "Bank statement 2026-12-02: CRUSTY LOAF BREAD" reads "Bank statement 2 Dec 2026: …" through the ONE reader dayBookNarration; both Day book paints use it
   9zw  Home line: a fact line is worded through the catalogue BEFORE its {money} is filled; the four packs carry the three finance lines + the new one
   Run: node tests/fw2-words-1219.test.cjs   (FW2_MUTATE=lock|narr|lines|pack|tab|docs turns the matching fix off to show it fails; CI / a SIT box runs it, never the laptop) */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const app = path.join(__dirname, '..', 'public', 'app');
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8').replace(/\r\n/g, '\n');
const MUT = process.env.FW2_MUTATE || '';
let ran = 0; const ok = (what, fn) => { fn(); ran++; console.log('ok  ' + what); };
const lift = (src, name) => { const at = src.indexOf('function ' + name + '('); assert.ok(at >= 0, name + ' found'); let depth = 0, i = src.indexOf('{', at); for (; i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && --depth === 0) break; } return src.slice(at, i + 1) + '\n'; };

ok('FW2-06 Lock: the bar skips months before the books', () => {
  let lock = read('cap-books-lock.js');
  if (MUT === 'lock') lock = lock.replace(/if \(bkLockBeforeBooks\(lock, month\)\) return;/, '');
  const names = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  const ctx = { esc: (x) => String(x), tx: (x) => x, bkMonths: () => names, bkLockOpenButton: (m, rule, name) => '[Lock ' + name + ']', BK: { lk: { fy: '2026-27', rows: {}, info: {} } } };
  vm.createContext(ctx);
  vm.runInContext(lift(lock, 'bkLockBarHTML') + lift(lock, 'bkLockBeforeBooks') + 'function bkLockRule(info){return {may: !info || !info.lock || info.lock.may, why: ""}}', ctx);
  for (let m = 1; m <= 12; m++) ctx.BK.lk.info['2026-27|' + m] = { lock: { may: true }, before_books: m <= 3 ? true : undefined };
  assert.ok(/Lock Oct/.test(ctx.bkLockBarHTML(true)) && !/Lock Jul/.test(ctx.bkLockBarHTML(true)), 'Oct offered, Jul not: ' + ctx.bkLockBarHTML(true));
  for (let m = 1; m <= 12; m++) delete ctx.BK.lk.info['2026-27|' + m].before_books;
  assert.ok(/Lock Jul/.test(ctx.bkLockBarHTML(true)), 'no before_books flag: the first open month, as before');
});

ok('FW2-06 Tabs: Received/Issued tabs say unpaid', () => {
  let src = read('accounts-bills.js');
  if (MUT === 'tab') src = src.replace("'Received, unpaid' : 'Issued, unpaid'", "'Received' : 'Issued'");
  assert.ok(/tx\(folder\.code === 'B-2100' \? 'Received, unpaid' : 'Issued, unpaid'\)/.test(src), 'the tab word is the catalogue sentence "…, unpaid"');
});

ok('FW2-06 Reports: the first measure is Documents', () => {
  let src = read('cap-mis.js');
  if (MUT === 'docs') src = src.replace("label: 'Documents'", "label: 'Chits'");
  assert.ok(/key: 'count',\s*label: 'Documents'/.test(src) && !/label: 'Chits'/.test(src));
});

ok('FW2-05 Day book: one narration reader puts the day as everywhere else', () => {
  const kind = read('day-book-kind.js');
  const ctx = { tx: (x) => x, CBLocale: { date: (d) => ({ '2026-12-02': '2 Dec 2026' })[d] || d } };
  vm.createContext(ctx); vm.runInContext(kind, ctx);
  if (MUT === 'narr') ctx.dayBookNarration = (e) => e.narration;
  const entry = { narration: 'Bank statement 2026-12-02: CRUSTY LOAF BREAD', lines: [] };
  assert.strictEqual(ctx.dayBookNarration(entry), 'Bank statement 2 Dec 2026: CRUSTY LOAF BREAD');
  assert.strictEqual(ctx.dayBookNarration({ narration: 'Rent for December' }), 'Rent for December', 'any other narration is untouched');
  assert.ok(/dayBookNarration\(entry\)/.test(kind), 'the row head reads the one helper');
  assert.ok(/dayBookNarration\(e\) \|\| e\.what/.test(read('cap-books.js')), 'the owner Day book cell reads the one helper');
});

ok('9zw Home line: the catalogue words the sentence, then the money fills in', () => {
  const ctx = { CBLocale: { money: (a) => 'A$' + a.toFixed(2) } };
  ctx.window = ctx; vm.createContext(ctx);
  let src = read('shell-facts.js');
  if (MUT === 'lines') src = src.replace("typeof translate === 'function' ? translate(template) : template", 'template');
  vm.runInContext(src, ctx);
  ctx.CBShellFacts.painters({ state: {} }, (s) => ({ 'Customers are late with {money}': 'Vos clients sont en retard de {money}' })[s] || s);
  const said = ctx.CBShellFacts.lineWords({ text: 'Customers are late with {money}', money: { amount: 3300, currency: 'AUD' } });
  assert.strictEqual(said, 'Vos clients sont en retard de A$3300.00');
});

ok('9zw packs: ar fr ta word the three finance lines, the tabs, Documents and the bank day-book lead', () => {
  const keys = ['Customers are late with {money}', 'Customers owe you {money} net', 'You owe suppliers {money} net', 'Received, unpaid', 'Issued, unpaid', 'Documents', 'Bank statement'];
  for (const l of ['ar', 'fr', 'ta']) /* hi is a till master (api vendors it): its seven lines wait for the vendored-pair batch */ {
    const pack = MUT === 'pack' ? '' : read('strings-' + l + '.js');
    for (const k of keys) assert.ok(pack.indexOf("'" + k + "':") >= 0, l + ' lacks "' + k + '"');
    assert.ok(/'Customers are late with \{money\}': '[^']*\{money\}/.test(pack), l + ': the late line keeps its {money}');
  }
});
console.log(ran + ' checks passed');
