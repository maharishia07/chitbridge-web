'use strict';
/* P-08 (5 Dec 2026): the Day book's View as switch (A Table, B Words, C List, D Accounts; D = today's line, remembered per person) and the Ledger filter whose figure is the LEDGER READ's closing balance, never summed in the page.
   CBList stays the one renderer: this file's gist and rows are plugged into it. Run: node tests/daybook-view-as.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const store = {};
const nodes = {};
const calls = [];
const ctx = {
  console, escJs: String, window: undefined, localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  BK: { dv: { range: { from: '2026-04-01', to: '2026-12-10' }, r: { entries: [] }, api: { refresh: () => { ctx.refreshed++; } } } }, refreshed: 0,
  CBList: { isPhone: () => !!(ctx.matchMedia && ctx.matchMedia('(max-width: 700px)').matches) }, /* DUP-8: the day book view asks the list unit's one phone question */
  esc: (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), bkDvParty: () => '', bkMountAttribute: () => '', tx: (v) => v, txf: (v, o) => v.replace(/\{(\w+)\}/g, (_, k) => o[k]), bkMoney: (m) => 'M' + m, bkDrCr: (m) => 'DR' + m,
  bkQuiet: () => {}, bkCur: () => 'AUD', bkDec: () => 2, dayBookTotal: (e) => (typeof e.total_minor === 'number' ? e.total_minor : null), CBLocale: { number: (n, o) => n.toFixed(o.minimumFractionDigits) }, CBBooksActing: { madeByWho: (e) => (e.posted_by ? e.posted_by.name + ' (' + e.posted_by.role + ')' : '') }, bkPostedByText: (e) => (e.posted_by && e.posted_by.role !== 'owner' ? 'Made by ' + e.posted_by.name : ''),
  bkDvGist: (e) => (e.lines || []).map((l) => ({ name: l.name, amt: l.cr_minor || l.dr_minor, cr: l.cr_minor ? 1 : -1 })),
  api: async (name, o) => { calls.push([name, o]); return { account: { name: 'Rent' }, closing_minor: 4200, currency: 'NZD' }; }
};
ctx.globalThis = ctx;
ctx.ui = { words: (english) => english, escape: (text) => text, style() {} };
ctx.CBMoney = require('../public/engine/money.js');
vm.createContext(ctx);
['ui-field.js', 'ui-money.js'].forEach((name) => vm.runInContext(fs.readFileSync(__dirname + '/../public/app/' + name, 'utf8') + (name === 'ui-money.js' ? '\nthis.CBUiMoney = CBUiMoney;' : ''), ctx)); /* the gist adds through CBUiMoney */
vm.runInContext(fs.readFileSync(__dirname + '/../public/app/day-book-kind.js', 'utf8') + '\n;this.dayBookCountedAs = dayBookCountedAs;', ctx); /* the ONE sentence (day-book-kind.js) the B mode and the firm card share */
vm.runInContext(fs.readFileSync(__dirname + '/../public/app/cap-books-taccount.js', 'utf8') + '\n;this.bkSwitchHTML = bkSwitchHTML;', ctx); /* the one switch row */
vm.runInContext(fs.readFileSync(__dirname + '/../public/app/cap-daybook-view.js', 'utf8'), ctx);
const V = ctx.CBDayView;
const entry = { lines: [{ code: '4010', name: 'Sales', currency: 'NZD', cr_minor: 100 }, { code: '1010', name: 'Bank', currency: 'NZD', dr_minor: 100 }] }; /* each api line names its own currency */
const base = () => 'TODAY';
// the Table: Description, Debit, Credit join the page's columns (the Amount column leaves); five open by default; no currency symbol on an amount; a maker chip only when not the owner
const cols = V.tableCols([{ key: 'date' }, { key: 'no' }, { key: 'how' }, { key: 'mark' }, { key: 'amount' }], 'NZD');
assert.deepStrictEqual(V.defaultCols(cols), ['date', 'desc', 'debit', 'credit', 'mark'], 'Date, Description, Debit, Credit, Mark; Ref and Source stay behind the chooser');
assert(!cols.some((c) => c.key === 'amount'), 'the Table has no third Amount copy');
const sale = { entry_no: 'J1', narration: 'Beans', total_minor: 12345, lines: [{ code: '1010', name: 'Bank', dr_minor: 12345 }, { code: '4010', name: 'Sales', cr_minor: 12345 }] };
const cell = (key, e) => { const c = cols.find((col) => col.key === key); return (c.head ? c.head(e) : '') + c.cell(e); }; /* the row block: a column's head is the row's first line, its cell is on the second */
assert(/>123\.45</.test(cell('debit', sale)) && !/\$|A\$/.test(cell('debit', sale)), 'Debit is the api total_minor, no currency symbol');
assert(/><\/span>/.test(cell('credit', { entry_no: 'J2', lines: sale.lines })), 'no total_minor from the api: nothing is drawn, never a sum of the lines');
const maker = Object.assign({ posted_by: { role: 'staff', name: 'Mia Lee' } }, sale);
assert(cell('desc', maker).includes('data-testid="db-made-by"') && cell('desc', maker).includes('>Mia Lee (staff)<'), 'Made by: the person in words (name and role) when not the owner, never initials alone (R8-11)');
assert(!cell('desc', Object.assign({ posted_by: { role: 'owner', name: 'O' } }, sale)).includes('db-made-by'), 'Made by: nothing when the owner made it');
const head = (words) => cols.find((c) => c.key === 'desc').head(Object.assign({}, sale, { narration: words }));
const rowWords = ctx.dayBookRowWords; ctx.dayBookRowWords = (e) => e.narration;
assert(head('Reversal of MJ/2026-27/000004 and C2/26-27/0016').includes('<span class="dbv-no">MJ/2026-27/000004</span> and <span class="dbv-no">C2/26-27/0016</span>'), 'an entry number is held whole');
assert(!head('UPI/412345678901/HIGHWAY SERVO/OKAXIS/PAYMENT 22 DEC NEFT/N355260/ACME/000123').split('">').pop().includes('dbv-no') && !head('UPI/412345678901/HIGHWAY/000123').includes('class="dbv-no"'), 'a bank string is not an entry number: it wraps');
ctx.dayBookRowWords = rowWords;
assert.strictEqual(V.dayFig({ dr: 500, cr: 500 }, 'NZD'), '5.00', 'the day heading says one total');
assert.strictEqual(V.dayFig(null, 'NZD'), '', 'no server total: the page\'s own line stands');
store['cb.db.viewas'] = 'B';
assert.deepStrictEqual(Array.from(V.tableCols([{ key: 'date' }, { key: 'no' }, { key: 'party' }, { key: 'mark' }, { key: 'amount', pin: 'end' }], 'NZD'), (c) => c.key), ['date', 'mark', 'amount'], 'Words, List and Accounts: the flow keeps the date, the chips and the pinned amount; the gist line says the rest');
['A', 'B', 'C', 'D'].forEach((m) => {
  store['cb.db.viewas'] = m;
  const shown = V.tableCols([{ key: 'date' }, { key: 'no' }, { key: 'mark' }, { key: 'amount', pin: 'end' }], 'NZD');
  assert(shown.some((c) => (c.key === 'debit' && c.keep) || (c.key === 'amount' && c.pin === 'end')), 'View as ' + m + ': the entry amount is a column that is never left out for width');
});
delete store['cb.db.viewas'];
assert.strictEqual(V.mode(), 'A', 'no choice yet on a wide screen = the Table (Athi 10 Dec: the Day book redesign)');
assert.strictEqual(V.view(), 'grid', 'the Table is the list\'s grid');
ctx.matchMedia = () => ({ matches: true });
assert.strictEqual(V.mode(), 'B', 'no choice yet on a phone = Words');
assert.strictEqual(V.view(), 'lines', 'Words reads as lines');
ctx.matchMedia = undefined;
store['cb.db.viewas'] = 'D';
assert.strictEqual(V.gist(entry, 'NZD', base), 'TODAY', 'D is the page\'s own line');
store['cb.db.viewas'] = 'A';
assert.strictEqual(V.gist(entry, 'NZD', base), 'TODAY', 'A draws through html(); its text stays today\'s line');
const rich = V.html(Object.assign({ narration: 'Coffee beans' }, entry), 'NZD', base);
assert(rich.includes('<b data-testid="db-reason" class="cbl-clamp2">Coffee beans</b>'), 'A: the reason BIG');
assert(rich.includes('<small data-testid="db-class"') && rich.includes('>Sales</small>'), 'A: the classification small');
assert(V.html(Object.assign({ narration: '<i>x' }, entry), 'NZD', base).includes('&lt;i&gt;x'), 'the reason is escaped');
store['cb.db.viewas'] = 'C';
assert.strictEqual(V.gist(entry, 'NZD', base), 'Sales', 'C: the counted-as account alone');
assert.strictEqual(V.html(Object.assign({ narration: 'Coffee' }, entry), 'NZD', base), '<b data-testid="db-reason" class="cbl-clamp2">Coffee</b>', 'C: the reason alone, through the row template');
store['cb.db.viewas'] = 'B';
assert(/Counted as Sales M100 Cr/.test(V.gist(entry, 'NZD', base)), 'B: one sentence');
assert(/<b data-testid="db-reason" class="cbl-clamp2">Coffee<\/b> <small data-testid="db-words"[^>]*>Counted as Sales M100 Cr<\/small>/.test(V.html(Object.assign({ narration: 'Coffee' }, entry), 'NZD', base)), 'B: the reason big, the words small, through the row template');
store['cb.db.viewas'] = 'X';
assert.strictEqual(V.mode(), 'A', 'an unknown saved word is no choice');
// the Classification filter: a CBList filter (beside Kind, Tender, Counter, Person); rows touch the account; the options are the accounts present
const other = { lines: [{ code: '5010', name: 'Rent', dr_minor: 50 }] };
assert.deepStrictEqual(Array.from(V.ledgers([entry, other]), (x) => x[0]), ['1010', '4010', '5010']);
const cf = V.filter([entry, other]);
assert.strictEqual(cf.key, 'class', 'ACC-467: the classification is one of the list\'s own filters');
assert.deepStrictEqual(Array.from(cf.options, (o) => o.v), ['1010', '4010', '5010'], 'the options are the accounts on the entries held');
assert(cf.match(entry, '4010') && !cf.match(other, '4010'), 'an entry matches when one of its lines carries the account');
assert.strictEqual(V.rows([entry, other]).length, 2, 'no second row list: V.rows hands every row back, CBList filters (the Ledger select is gone)');
// ACC-467 P-08: the classification is small under the big reason in the Table; the auditor's question is said in words with Answer (P-04); the Bill column is called Source (P-05)
assert(cell('desc', Object.assign({ narration: 'Beans' }, entry)).includes('data-testid="db-class"') && />Sales</.test(cell('desc', Object.assign({ narration: 'Beans' }, entry))), 'Table: the classification small under the reason');
assert(cols.concat(V.tableCols([{ key: 'date' }, { key: 'bill' }], 'NZD')).some((c) => c.key === 'bill' && c.label === 'Source'), 'Table: the Bill column is called Source');
const asked = Object.assign({ entry_id: 'e9', entry_no: 'J9', narration: 'Fuel' }, entry);
ctx.BK.mk = { row: (id) => (id === 'e9' ? { note: 'Where is the receipt?', by_firm: 'Quay Audit' } : null), turn: () => 'waiting', mayCheck: () => false, sheet: (id) => { ctx.opened = id; } };
const ask = V.askLine(asked);
assert(ask.includes('Quay Audit asks:') && ask.includes('Where is the receipt?') && ask.includes('data-dbv-answer="e9"'), 'the question in words under the entry with Answer');
assert(cell('desc', asked).includes('db-ask-J9') && V.html(asked, 'NZD', base).includes('db-ask-J9'), 'the question shows in the Table and in the gist modes');
ctx.BK.mk.mayCheck = () => true;
assert.strictEqual(V.askLine(asked), '', 'FW4-07: the seat that CHECKS is never asked to Answer');
ctx.BK.mk.mayCheck = () => false;
ctx.BK.mk.turn = () => 'answered';
assert.strictEqual(V.askLine(asked), '', 'a question that waits on the other side is not an ask of this seat');
ctx.BK.mk.turn = () => 'waiting'; ctx.BK.mk.row = () => null;
assert.strictEqual(V.askLine(asked), '', 'no mark, no line');
ctx.BK.mk = undefined;
// the strip reads the ledger route (server figure), over the range held
const host = { innerHTML: '', _q: {}, querySelector(sel) { return this._q[sel] || (this._q[sel] = { textContent: '' }); } };
ctx.BK.dv.r.entries = [entry, other];
V.mount(host);
assert(/data-testid="db-viewas"/.test(host.innerHTML) && !/db_ledger/.test(host.innerHTML) && /BKS014-B93/.test(host.innerHTML), 'View as with its code; the Ledger select is gone (the filter is the list\'s)');
V.rows([entry, other]); cf.match(other, '5010'); cf.match(entry, '5010'); /* a paint: the list asks every row with the picked account */
V.follow();
setTimeout(() => {
  assert.strictEqual(other.lines.filter((l) => cf.match(other, l.code)).length, 1, 'the filter keeps the entries that touch it');
  assert.strictEqual(calls[0][0], 'booksLedger', 'the figure is the ledger read');
  assert.strictEqual(calls[0][1].params.account, '5010');
  assert.strictEqual(calls[0][1].query.from, '2026-04-01');
  assert(/balance at the end of this range: DR4200/.test(host._q['[data-testid="db-ledger-strip"]'].textContent), 'the strip says the server\'s closing balance');
  // wiring pins: CBList's gist and rows go through the module; the page loads it
  const books = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
  assert(books.includes('CBDayView.gist(e, currency, bkDvGistText)') && books.includes('dayLib.filter(dayView.r.entries)') && books.includes('CBDayView.mount('), 'cap-books.js plugs the module into CBList');
  assert(fs.readFileSync(__dirname + '/../public/app/accounts-start.js', 'utf8').includes('/app/cap-daybook-view.js'), 'accounts-start.js loads it');
  assert(fs.readFileSync(__dirname + '/../public/app/cap-daybook-view.js', 'utf8').includes('w: 240, keep: true'), 'the Mark column is never left out for width: the owner must reach the question chip (walk-marks O1/O2/K1)');
  // ACC-467 coordinator note: the question shows once (a row with the ask line keeps only the chip's symbol) and a chip never runs out of its cell
  const css = fs.readFileSync(__dirname + '/../public/app/cap-daybook.css', 'utf8');
  assert(/:has\(\.dbv-ask\) \.mk-w \{ display: none/.test(css) && /\.mk-w \{ overflow: hidden; text-overflow: ellipsis/.test(css) && /\.mk \{ max-width: 100%/.test(css), 'the Mark chip drops its words where the ask line shows and is cut inside its cell');
  // §7 for a screen file. theme: it paints no colour of its own (tokens and the page's classes only), so dark at 1366 and 390 follows the theme and AA contrast is the page's.
  const mod = fs.readFileSync(__dirname + '/../public/app/cap-daybook-view.js', 'utf8');
  assert(!/#[0-9a-f]{3,6}\b|rgb\(/i.test(mod.replace(/\/\*[\s\S]*?\*\//, '')), 'theme: no colour literal, so the dark theme and the AA contrast hold');
  // string layer: every visible word goes through tx / txf (the locale catalogue), never concatenated English
  assert(/root\.tx\('View as'\)/.test(mod) && /root\.txf\('\{a\}: balance at the end of this range/.test(mod) && !/\.filter\([^\n]*\)\.length/.test(mod), 'string layer: visible words through tx / txf');
  // a read that could not be made leaves the strip empty and says it through bkQuiet (the page's one quiet sentence), never a half figure
  ctx.api = async () => { throw new Error('could not read'); };
  V.rows([entry, other]); cf.match(entry, '4010');
  V.follow();
  setTimeout(() => { assert.strictEqual(host._q['[data-testid="db-ledger-strip"]'].textContent, '', 'a read that could not be made: no figure'); console.log('  ok  (walk: the Accounts page walk reaches the Day book screen)'); }, 20);
  console.log('  ok  Day book: View as A/B/C/D remembered, Classification filter (a list filter) with the ledger read\'s balance');
}, 20);
