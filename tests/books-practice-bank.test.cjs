/* tests/books-practice-bank.test.cjs - public/app/books-practice-bank.js (ACC-675, "All clients: bank against books") over a fake page: the switch, the words of the one read, the drawing.
 * RULES: off unless this device chose it; nothing drawn when the list could not be read (no data: the list's own frame says it in words, never "0 clients"); every word goes through the string layer T( = tx );
 * the colours are the page's own tokens only, so a dark theme carries them (AA contrast is measured in e2e/firm-bank-look.cjs, at 1366 and 390).
 * HAND: two clients, one differs by -45.00 (statements from July, June not due: 5 of 5) and one has no statement. CARD 04-network/ACC-176-AUDITOR-GRANT */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'books-practice-bank.js'), 'utf8');

const MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const account = (state, difference) => ({ account_id: 'a1', code: '1100', name: 'Bank', state, currency: 'AUD', statement_to: state === 'no_statement' ? null : '2026-11-30', bank_minor: state === 'no_statement' ? null : 995500, books_minor: 1000000, bank_minus_books_minor: difference, missing_months: state === 'no_statement' ? MONTHS : [] });
const DATA = {
  clients: [
    { entity_id: 'c1', name: 'Gullwing Ferries (demo)', bank_books: { state: 'differ', open_lines: 0, months: MONTHS.map((month, n) => ({ month, have: n ? true : null })), difference: [{ currency: 'AUD', difference_minor: 4500, accounts_differing: 1 }], accounts: [account('differ', -4500)] } },
    { entity_id: 'c2', name: 'Saltpan Joinery (demo)', bank_books: { state: 'statement_missing', statement_missing: true, open_lines: 0, months: MONTHS.map((month) => ({ month, have: false })), difference: [], accounts: [account('no_statement', null)] } }
  ],
  bank_books: { as_at: '2026-12-27', months: MONTHS, tiles: { clients: 2, agree: 0, differ: 1, statement_missing: 1, not_checked: 1, not_shown: 0, difference: [{ currency: 'AUD', difference_minor: 4500, accounts_differing: 1 }] } }
};

/** the module over a fake page; `chosen` = this device switched the view on */
function load(chosen, data) {
  const styles = [];
  const window = {
    bookForm: (part) => chosen && part === 'firmbank',
    tx: (words) => '~' + words,
    esc: (words) => String(words).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    fmtMoney: (value) => value.currency + ' ' + value.amount_minor,
    shopDay: (day) => day,
    document: { getElementById: () => null, createElement: () => ({}), head: { appendChild: (node) => styles.push(node.textContent) } },
    CBPracticeKit: { practiceState: { data } }
  };
  /* the list unit, stood in for: what it is told is what it would draw (app/list-ctl.js is proved by its own tests) */
  const mounts = [];
  window.CBList = { mount: (host, spec) => { mounts.push(spec); return { refresh: () => {} }; } };
  window.location = {};
  window.CBBooksActing = { auditAddressOf: (to, page) => '/accounts.html?acting=' + to.id + '#' + page };
  vm.runInNewContext(source, { window });
  const section = { innerHTML: '', querySelector: () => box };
  const box = { querySelector: (sel) => (sel === '[data-bpb-names]' && section.innerHTML.indexOf('data-bpb-names') < 0 ? null : {}) };
  return { window, view: window.CBPracticeBank, section, styles, mounts, painted: () => section.innerHTML + mounts.map(listed).join('') };
}
/** a list's heads and cells, in its own first order */
function listed(spec) {
  const columns = typeof spec.columns === 'function' ? spec.columns() : spec.columns;
  const rows = (typeof spec.rows === 'function' ? spec.rows() : spec.rows).slice();
  const first = spec.sortDefault && spec.sorts.filter((sort) => sort.key === spec.sortDefault.key)[0];
  if (first) rows.sort((a, b) => first.cmp(a, b) * spec.sortDefault.dir);
  return columns.map((column) => column.label).join('|') + rows.map((row) => columns.map((column) => column.cell(row)).join('|') + (spec.next ? spec.next(row) : '')).join('\n');
}

const off = load(false, DATA);
assert.strictEqual(off.view.words('?page=2'), '?page=2', 'switched off: the read is asked as before');
assert.strictEqual(off.view.draw(off.section, () => {}), false, 'switched off: the client list stays');
const on = load(true, DATA);
assert.strictEqual(on.view.words(''), '?bank_books=1');
assert.strictEqual(on.view.words('?page=2'), '?page=2&bank_books=1');
const unread = load(true, null);
assert.strictEqual(unread.view.draw(unread.section, () => {}), false, 'the list could not be read: nothing of this view is drawn');
assert.strictEqual(unread.section.innerHTML, '');

assert.strictEqual(on.view.draw(on.section, () => {}), true);
const painted = on.painted();
for (const words of ['~All clients: bank against books', '~not checked', '~difference', '~agree', '~Work list', '~Difference', '~not explained by open lines', '~statement missing', '~before the books began']) assert.ok(painted.indexOf(words) >= 0, 'through the string layer: ' + words);
assert.ok(painted.indexOf('5 ~of 5') >= 0, 'a month before the books began is not counted');
assert.ok(painted.indexOf('~no statement for the last 6 ~months') >= 0, 'six missing months in one phrase');
assert.ok(painted.indexOf('AUD -4500') < painted.indexOf('Saltpan'), 'the difference stands on the row that differs, on top');
assert.ok(painted.indexOf('AUD 1000000') >= 0, 'no statement still shows the books balance');
assert.strictEqual(on.styles.length, 1);
assert.strictEqual(on.mounts.length, 1, 'the clients are a CBList mount');
assert.strictEqual(on.mounts[0].columns().length, 6);
assert.strictEqual(/#[0-9a-fA-F]{3,8}\b|rgb\(/.test(on.styles[0]), false, 'page tokens only, so the dark theme carries the colours');
/* the person may see no client's figures: one sentence and the names, never tiles of 0 */
const hidden = (shared) => ({
  clients: DATA.clients.map((client) => ({ entity_id: client.entity_id, name: client.name, grant: { can_see_costs: shared }, bank_books: { state: 'not_shown' } })),
  bank_books: { as_at: '2026-12-27', months: MONTHS, tiles: { clients: 2, agree: 0, differ: 0, statement_missing: 0, not_checked: 0, not_shown: 2, difference: [] } }
});
for (const [shared, sentence] of [[true, "~Your firm's owner has not opened the figures to you."], [false, '~No client has shared costs with your practice.']]) {
  const closed = load(true, hidden(shared));
  assert.strictEqual(closed.view.draw(closed.section, () => {}), true);
  const shown = closed.painted().replace(/&#39;/g, "'");
  assert.strictEqual(closed.mounts.length, 1, 'the names are a CBList mount too');
  assert.ok(shown.indexOf(sentence) >= 0, 'one sentence says why: ' + sentence);
  assert.ok(shown.indexOf('Gullwing Ferries (demo)') >= 0 && shown.indexOf('Saltpan Joinery (demo)') >= 0, 'the names stay');
  assert.strictEqual(shown.indexOf('firmbank-tile-'), -1, 'no tiles of 0');
}
/* with the figures closed a client's name still opens that client's Bank, on the firm's Home and in the Network page's row form */
for (const given of [undefined, { data: hidden(false), lead: '' }]) {
  const closed = load(true, hidden(false));
  closed.view.draw(closed.section, () => {}, given);
  const names = closed.mounts[0];
  assert.strictEqual(typeof names.onOpen, 'function', 'a name can be pressed');
  names.onOpen(names.rows[1]);
  assert.strictEqual(closed.window.location.href, '/accounts.html?acting=c2#bank', "that client's Bank");
}
/* a statement the Bank page has never read holds no count of open lines: said as unread, not as unexplained */
const unreadData = JSON.parse(JSON.stringify(DATA));
unreadData.clients[0].bank_books.accounts[0].uncounted_statements = 1;
const unreadPage = load(true, unreadData);
unreadPage.view.draw(unreadPage.section, () => {});
assert.ok(unreadPage.painted().indexOf('~statement not read yet') >= 0);
assert.strictEqual(unreadPage.painted().indexOf('~not explained by open lines'), -1);
console.log('books-practice-bank: passed');
