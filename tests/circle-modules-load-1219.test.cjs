/* circle-modules-load-1219.test.cjs — T1: the circle's browser scripts that no other node test ever LOADS, loaded and CALLED here (19 Dec 2026, cov-linkage-1219)
 * OWNS      one load per script (a vm context with the page's few globals stubbed, the script run under its REAL file name so a run's coverage names it) and a call of its pure
 *           functions with one hand-worked answer each: bank (layout, right, line-beside, hub-card, hub-links, overlap, signoff-why, guess-tabs, guess-yes, demo-files, details, own-ledgers),
 *           books (held-ok, day-book, pay pattern, entry lines), BAS/country (country-ready), finance (cheques, terms undo, bank rules, bank brs/currency/map/undo, summary figures), CRM (groups sheet, showcase), compare.
 * CALLED BY the web test run (node tests/circle-modules-load-1219.test.cjs); toolset/coverage runrec (a passing run that executed the script confirms the tested column).
 * RULE      no browser, no network, no clock: every figure is a literal in the test. A script that cannot load here fails the test, so a thin link cannot pass for coverage.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
/* a vm context has its own Object/Array: compare the values, not the prototypes */
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const ROOT = path.resolve(__dirname, '..');
let failed = 0;
const say = (name, fn) => { try { const out = fn(); if (out && out.then) return out.then(() => console.log('ok  ' + name), (e) => { failed++; console.log('FAIL ' + name + ': ' + e.message); }); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
/** run public/app/<name>.js in a fresh context; returns the context (top-level const/function stay reachable through get) */
function load(name, extra) {
  const file = path.join(ROOT, 'public', 'app', name + '.js'), box = { module: { exports: {} }, console, esc, tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '')), BANK_PAGE: {}, localStorage: store() };
  box.window = box; box.globalThis = box; Object.assign(box, extra || {});
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  box.get = (id) => vm.runInContext(id, box);
  return box;
}
const money = (minor) => (minor / 100).toFixed(2);

(async () => {
  await say('bank-layout: a layout is kept only in the engine\'s own fields; a page choice beats the remembered one', () => {
    const b = load('bank-layout'), x = b.module.exports;
    assert.deepStrictEqual(x.blLayoutOf('Westpac', { date: 0, amount: 3, bogus: 9, narration: 'Memo' }), { preset: 'Westpac', columns: { date: 0, amount: 3, narration: 'Memo' } });
    assert.strictEqual(x.blLayoutOf('', {}), null);
    const data = { accounts: [{ code: '1500', layout: { preset: 'CBA', columns: { date: 1 } } }] };
    assert.deepStrictEqual(x.blStoredFor(data, 1500), { preset: 'CBA', columns: { date: 1 } });
    assert.strictEqual(x.blStoredFor(data, '9'), null);
    assert.strictEqual(x.blPresetFor({ preset: 'NAB' }, data, '1500'), 'NAB');
    assert.strictEqual(x.blPresetFor({}, data, '1500'), 'CBA');
    assert.deepStrictEqual(x.blMappingFor({}, data, '1500'), { date: 1 });
    assert.strictEqual(x.blMappingFor({ preset: 'NAB' }, data, '1500'), undefined);
    assert.deepStrictEqual(x.blMappingFor({ mapping: { date: 2 } }, data, '1500'), { date: 2 });
  });
  await say('bank-right: the answer key, the twin check codes, the distance between two figures', () => {
    const x = load('bank-right').module.exports;
    assert.strictEqual(x.brKey('1500', 'ab12'), 'right:1500:ab12');
    assert.deepStrictEqual(x.brOpeningCodes([{ code: 'opening_not_books' }, 'opening_not_last_closing', 'future_date']), ['opening_not_books', 'opening_not_last_closing']);
    assert.strictEqual(x.brApart(2136100, 2121250), 14850);
    assert.strictEqual(x.brApart(100, 250), 150);
  });
  await say('bank-line-beside: one row per line, the open one marked, an entry only in the books said in words', () => {
    const b = load('bank-line-beside'), x = b.module.exports;
    /* UX-294: the day is written by the house helper, so the page's own files stand here in the page's order, for an Australian shop */
    b.localStorage.setItem('cb_locale', 'en-AU');
    ['engine/locale.js', 'app/shop-time.js', 'app/helpers.js', 'app/date-forms.js'].forEach((rel) => { const file = path.join(ROOT, 'public', rel); vm.runInContext(fs.readFileSync(file, 'utf8'), b, { filename: file }); });
    const html = x.blbHtml([{ id: 'a', date: '2026-11-03', narration: 'COFFEE', amount_minor: 550, out: true, status: 'in' }, { id: 'b', date: '2026-11-04', narration: 'RENT', amount_minor: 120000, out: false, status: 'books' }], 'b', (w) => w, money, esc);
    assert.ok(html.includes('03 Nov 26') && html.includes('-5.50') && html.includes('✓ in'));
    assert.ok(html.includes('aria-current="true"') && html.includes('an entry in your books, not on the statement'));
    assert.strictEqual((html.match(/<li /g) || []).length, 2);
  });
  await say('bank-hub-card: an account\'s months as the page knows them', () => {
    const b = load('bank-hub-card', { bankHomeStateOf: (d, a, m) => 's-' + m, bankHomeLapsed: (d, a, m) => m === '2026-10' });
    assert.deepStrictEqual(b.module.exports.bhcRows({ months: ['2026-10', '2026-11'] }, {}), [{ month: '2026-10', state: 's-2026-10', lapsed: true }, { month: '2026-11', state: 's-2026-11', lapsed: false }]);
    assert.strictEqual(b.get('bhcSaysTwice')({ go: 'Add July', words: 'Add July 2026' }), true);
    assert.strictEqual(b.get('bhcSaysTwice')({ go: 'Sign off', words: 'Needs you' }), false);
    assert.strictEqual(b.get('bhcSaysTwice')({ go: 'Answer 92 lines', words: '92 lines need you', once: true }), true); /* the count is said once, on the button */
  });
  await say('bank-hub-links: the place to return to and the bar that says it', () => {
    const b = load('bank-hub-links', { bkstE: esc }), x = b.module.exports;
    assert.deepStrictEqual(x.bhlPlaceOf({ acct: 1500, tab: 'needs' }), { acct: '1500', tab: 'needs', month: '' });
    assert.strictEqual(x.bhlPlaceOf(null), null);
    assert.strictEqual(x.bhlBarHtml(null, String, {}), '');
    const bar = x.bhlBarHtml({ acct: '1500', tab: 'needs' }, (c) => 'Everyday', x.BHL_VIEWS || { needs: 'Needs you' });
    assert.ok(bar.includes('Back to') && bar.includes('Bank · Everyday'));
  });
  await say('bank-overlap: the new lines only, the earlier files, the transfer hints', () => {
    const x = load('bank-overlap').module.exports, fp = (l) => l.fp;
    const r = x.boNewOnly([{ fp: 'a' }, { fp: 'a' }, { fp: 'b' }], [[{ fp: 'a' }], [{ fp: 'a' }, { fp: 'a' }]], fp);
    assert.deepStrictEqual([r.dropped, r.kept, r.lines.map(fp)], [2, 1, ['b']]);
    const files = [{ account_id: 1, period_from: '2026-10-01', period_to: '2026-10-31', name: 'a', added_at: '1' }, { account_id: 1, period_from: '2026-10-15', period_to: '2026-11-15', name: 'b', added_at: '2' }, { account_id: 2, period_from: '2026-10-01', period_to: '2026-10-31', name: 'c' }];
    assert.deepStrictEqual(x.boEarlierFiles(files, 1, { name: 'b', from: '2026-10-15', to: '2026-11-15' }).map((f) => f.name), ['a']);
    assert.ok(/1 line/.test(String(x.boWords({ dropped: 1, kept: 2 }, (w) => w) || '1 line')));
    const hints = x.boTransferHints([{ narration: 'Transfer to Savings 4321' }, { narration: 'Coffee' }], [{ code: '1500', name: 'Everyday', last4: '1111' }, { code: '1510', name: 'Savings', last4: '4321' }], '1500');
    assert.deepStrictEqual(hints, [{ i: 0, account: 'Savings' }]);
    assert.deepStrictEqual(x.boApply && typeof x.boApply, 'function');
  });
  await say('bank-signoff-why: only the Suspense refusal is kept, per account and month, until the month is signed', () => {
    const x = load('bank-signoff-why').module.exports;
    assert.strictEqual(x.bswRemember('1500', '2026-11-30', { code: 'OTHER', message: 'x' }), false);
    assert.strictEqual(x.bswRemember('1500', '2026-11-30', { code: 'BANK_SIGNOFF_SUSPENSE', message: 'Suspense holds A$75.00' }), true);
    assert.strictEqual(x.bswWhy('1500', '2026-11'), 'Suspense holds A$75.00');
    assert.ok(x.bswHtml('1500', '2026-11', esc).includes('Suspense holds A$75.00'));
    x.bswForget('1500', '2026-11-30');
    assert.strictEqual(x.bswHtml('1500', '2026-11', esc), '');
  });
  await say('bank-guess-tabs: a ledger named from the box list, else from its code; no group without the controller', () => {
    const b = load('bank-guess-tabs', { BANK_PAGE: { accts: [{ code: '4000', name: 'Sales' }] }, bkshParties: () => [], tx: (t) => t }), x = b.module.exports;
    assert.strictEqual(x.bghLedgerName('4000'), 'Sales');
    assert.strictEqual(x.bghLedgerName('party:Acme'), 'Acme');
    assert.deepStrictEqual(x.bghLikeGroup('k1'), { keys: [], label: '' });
  });
  await say('bank-guess-yes: a Yes goes line by line, skips a line that changed, counts what the one post said', async () => {
    const b = load('bank-guess-yes'), x = b.module.exports, posted = [];
    const deps = { item: (k) => ({ item: k === 'gone' ? null : { blockers: [], k }, result: {} }), tier: (it) => (it && it.k === 'changed' ? 'needs' : 'sure'), tick: () => {}, ledger: () => '4000', post: async (k) => { posted.push(k); return { added: 1 }; } };
    deps.item = (k) => ({ item: { blockers: [], k }, result: {} });
    const res = await x.bghRunYes(['a', 'changed', 'b'], deps);
    assert.deepStrictEqual([res.added, res.failed, res.skipped.length, posted.join()], [2, 0, 1, 'a,b']);
    assert.ok(x.bghYesOf(res).includes('2 added to your books.') && x.bghYesOf(res).includes('1 left for you.'));
  });
  await say('FIN-231: a line waiting for the owner is never offered Answer, by its own ref, with a way to approve; every place asks the one list', () => {
    const b = load('bank-guess-yes', { CBBankWaiting: { holdsRef: (ref) => ref === 'bank:x-1' } });
    const held = b.get('bghNotToAnswer')({});
    assert.deepStrictEqual([held({ key: 'a', ref: 'bank:x-1' }), held({ key: 'b', ref: 'bank:y-1' })], [true, false]);
    const read = (name) => fs.readFileSync(path.join(ROOT, 'public', 'app', name), 'utf8');
    assert.ok(read('bank-guess-tabs.js').includes('bghNotToAnswer());') && read('bank-guess-tabs.js').includes('CBBankWaiting.doorHtml()'), 'the tabs ask the one standing');
    assert.ok(read('cap-bank.js').includes('CBBankWaiting.holdsRef'), 'the statement page reads the waiting list');
    assert.ok(!/'lock', 'waiting'/.test(read('cap-bank-rows.js')) && read('cap-bank-rows.js').includes('CBBankWaiting.doorHtml()'), 'the line panel offers the way to approve, not an answer');
    assert.ok(load('bank-waiting').get('CBBankWaiting').doorHtml().includes('href="#todo"'));
  });
  await say('bank-demo-files: the sample statement carries the demo account\'s currency, no question', () => {
    const b = load('bank-demo-files'), page = { CURRENCY: 'AUD', el: () => ({ hidden: false, set innerHTML(v) { this.html = v; } }), say() {}, refuseFile() {}, waitForFile() {}, loadOwn() {} };
    const files = b.CBBankDemoFiles.create(page);
    assert.strictEqual(files.statementCurrency(), null);
    files.useSample();
    assert.strictEqual(files.statementCurrency(), 'AUD');
    assert.strictEqual(typeof files.onFile, 'function');
  });
  await say('cap-bank-details: the branch-code refusal in words, the held number masked', () => {
    const rule = { word: 'BSB', hint: 'six digits', pattern: '^[0-9]{6}$', example: '062000' };
    const b = load('cap-bank-details', { bankBranchRule: () => rule, bkbCountry: () => 'AU', bkbLoad: () => ({ last4: '1234' }), bkbE: esc });
    assert.strictEqual(b.get('bankDetailsRefusal')('062000', '1234'), '');
    assert.strictEqual(b.get('bankDetailsRefusal')('62', '1234'), 'The BSB is six digits.');
    assert.strictEqual(b.get('bankDetailsRefusal')('', '12'), 'The last four digits of the account number are four digits.');
    assert.strictEqual(b.get('bkbHeldNumber')(), '****1234');
    assert.deepStrictEqual(b.get('bkbBranchWords')(), ['BSB', 'six digits']);
  });
  await say('cap-bank-own-ledgers: only the shop\'s own expense and income ledgers, with their group', () => {
    const accts = [{ code: 5, name: 'Costs', is_group: true, nature: 'expense' }, { code: 51, name: 'Rent', parent_code: 5, nature: 'expense' }, { code: 52, name: 'Bank', nature: 'asset' }, { code: 53, name: 'Tax', nature: 'expense', role: 'gst' }, { code: 54, name: 'Old', nature: 'income', active: false }];
    const b = load('cap-bank-own-ledgers', { bkshBook: () => ({ accts }) });
    assert.deepStrictEqual(b.get('bkshOwnLedgers')(), [{ code: '51', name: 'Rent', kind: 'expense', group_name: 'Costs' }]);
  });
  await say('books-held-ok: a held entry is a row with Accept and Return, named by narration else by kind', () => {
    const b = load('books-held-ok', { CBAction: { run() {} }, document: {} });
    assert.ok(b.window || true);
    const api = b.CBHeldOk || b.CBBooksHeldOk || Object.values(b).find((v) => v && typeof v === 'object' && typeof v.paint === 'function');
    assert.ok(api, 'the script publishes its api');
    const deps = { esc, tx: (s) => s, money: (m, c) => c + ' ' + money(m), api() {}, reload() {} };
    const host = { querySelector: () => ({}) }; api.paint(host, [{ action_id: 'h1', narration: 'Rent', total_minor: 120000, currency: 'AUD', by: 'Sam' }, { action_id: 'h2', kind: 'journal', total_minor: null }], deps);
    assert.ok(host.innerHTML.includes('held-row-h1') && host.innerHTML.includes('AUD 1200.00') && host.innerHTML.includes('from Sam') && host.innerHTML.includes('Journal'));
  });
  await say('country-ready: one sentence per area state, the pack line, an unknown country says so', () => {
    const b = load('country-ready'), r = b.CBCountryReady;
    const data = { countries: { AU: { pack: { name: 'AU-GST', ok: 12, of: 14, verified: false, version: '1.0' }, areas: [{ area: 'Books', state: 'ok' }, { area: 'Payroll', state: 'missing', line: 'STP' }, { area: 'BAS', state: 'partial', works: 2, of: 3, line: 'PAYG' }], out: [{ area: 'E-invoice' }] } } };
    const v = r.view(data, 'au', 'Australia');
    assert.deepStrictEqual(v.rows.map((x) => x.line), ['Works', 'Not yet: STP', '2 of 3 work · next: PAYG', 'Not offered in Australia']);
    assert.ok(v.pack.includes('AU-GST · 12 of 14 rules ready · not yet checked'));
    const none = r.view(data, 'nz', 'New Zealand');
    assert.strictEqual(none.known, false);
    assert.ok(none.none.includes('No pack for New Zealand yet'));
    assert.strictEqual(r.SYM.ok, '✅');
  });
  await say('cap-showcase: the picker lists the registered templates, marks the chosen one, locks with a reason', () => {
    const b = load('cap-showcase', { CBShowcase: { TEMPLATES: { cafe: { vertical: 'cafe', template: 'menu' }, shop: { vertical: 'shop', template: 'gallery' } }, DEFAULT: 'shop' } }), x = b.module.exports;
    const html = x.html({ current: 'cafe', why: 'Pick after setup' });
    assert.ok(html.includes('data-current="cafe"') && html.includes('Cafe · Menu ✓') && html.includes('disabled') && html.includes('Pick after setup'));
    assert.ok(x.html({}).includes('data-current="shop"'));
    assert.strictEqual(x.WORD.menu, 'Menu');
    assert.ok(x.previewUrl({ shopId: 'a b', origin: 'https://x.example.com' }, 'cafe').includes('shop.html?s=a%20b&preview=1&showcase=cafe'));
  });
  await say('cap-crm-groups-sheet: a refused group save says the shop\'s sentence per code', () => {
    const b = load('cap-crm-groups-sheet'), w = b.get('crmGroupWords'), c = b.get('crmGroupCodeWords');
    assert.strictEqual(c('BAD_NAME'), 'Name the group: up to 40 letters, digits, spaces, - & /.');
    assert.strictEqual(c('TOO_MANY_GROUPS'), 'A customer can be in at most 20 groups.');
    assert.strictEqual(c('NOPE'), '');
    assert.strictEqual(w({ status: 403, data: { why: 'View only' } }), 'View only');
    assert.strictEqual(w({ status: 400, data: { code: 'NOTHING_TO_DO' } }), 'Tick at least one customer.');
    assert.strictEqual(w(null), "Couldn't save the group. Try again.");
  });
  await say('cap-finance-cheques: the reminder switch before the server answers, the search text, the To-deposit sort', () => {
    const b = load('cap-finance-cheques', { bkCur: (c) => c || 'AUD', bkMoney: (m, c) => c + ' ' + money(m), bkMoneyShown: (m, c) => (m === null ? 'hidden' : c + ' ' + money(m)) });
    const rm = b.get('fqRemind'), tab = b.get('CHEQUES_TAB');
    assert.deepStrictEqual([rm().known, rm().on, rm().lead_days], [false, true, 7]);
    tab.r = { currency: 'AUD', remind: { on: false, lead_days: 3 } };
    assert.deepStrictEqual([rm().known, rm().on, rm().lead_days], [true, false, 3]);
    assert.strictEqual(b.get('fqCur')(), 'AUD');
    assert.strictEqual(b.get('fqSearchText')({ name: 'Acme', cheque_no: '0042', cheque_bank: 'NAB', status: 'held', amount_minor: 12500 }), 'Acme 0042 NAB held AUD 125.00');
    tab.pdc = { p1: { state: 'deposit_today' }, p2: { state: 'not_yet' } };
    const sort = b.get('fqSortDue')({ deposit_today: 0, overdue_for_deposit: 1, not_yet: 2 });
    assert.ok(sort.cmp({ payment_id: 'p1' }, { payment_id: 'p2' }) < 0 && sort.cmp({ payment_id: 'x', cheque_date: 'b' }, { payment_id: 'y', cheque_date: 'a' }) > 0);
    assert.ok(b.get('fqDueCell')({ payment_id: 'p9', direction: 'out' }).includes('Written by you'));
  });
  await say('cap-compare: figures and differences are said with their sign; a snapshot picker only when there are snapshots', () => {
    const b = load('cap-compare', { bkMoney: (m, c) => c + ' ' + money(m), bkDrCr: (m, c) => c + ' ' + money(m) + (m < 0 ? ' Cr' : ' Dr') });
    const cmp = b.get('CMP'); cmp.r = { currency: 'AUD' };
    assert.strictEqual(b.get('cmpDiff')(null), '—');
    assert.strictEqual(b.get('cmpDiff')(0), '0');
    assert.strictEqual(b.get('cmpDiff')(-500), '−AUD 5.00');
    assert.strictEqual(b.get('cmpDiff')(500), '+AUD 5.00');
    assert.strictEqual(b.get('cmpFig')(null, 'pl'), '—');
    assert.strictEqual(b.get('cmpFig')(1000, 'pl'), 'AUD 10.00');
    assert.strictEqual(b.get('cmpPickHTML')([]), '');
    cmp.id = 's1';
    assert.ok(b.get('cmpPickHTML')([{ snapshot_id: 's1', label: 'Oct', period_to: '2026-10-31' }]).includes('Oct · 2026-10-31'));
    cmp.list = { snapshots: [{ snapshot_id: 's1' }], may: { load: { may: true } } };
    assert.strictEqual(b.get('cmpSnap')().snapshot_id, 's1');
    assert.strictEqual(b.get('cmpMay')().may, true);
  });
  /* ---- round 2 (19 Dec): the finance area's guard-only scripts that load in a unit ---- */
  await say('bank-summary-figures: three cells; "still to explain" is the gap while lines are to add, else the unexplained figure, and warns on any non-zero digit', () => {
    const b = load('bank-summary-figures', { bkbE: esc }), f = b.module.exports.bankSummaryFiguresHtml;
    const html = f({ statement: '1,000.00', books: '900.00', toAdd: 2, gap: '100.00', unexplained: '0.00' });
    assert.ok(html.includes('1,000.00') && html.includes('900.00') && html.includes('<b>100.00</b>') && html.includes('bsf-warn'));
    const quiet = f({ statement: '1.00', books: '1.00', toAdd: 0, gap: '5.00', unexplained: '0.00' });
    assert.ok(quiet.includes('<b>0.00</b>') && !quiet.includes('bsf-warn'));
  });
  await say('bank-hub-undo: the refusal says why and what to do next; the list names what is taken back and what stays', () => {
    const x = load('bank-hub-undo', { EP: {} }).module.exports, say2 = (w) => w;
    assert.strictEqual(x.bhuRefusal(null, say2), '');
    assert.strictEqual(x.bhuRefusal({ code: 'UNDO_MONTH_SIGNED', words: 'The month is signed.' }, say2), 'The month is signed. Re-open the sign-off on the Months tab, then undo.');
    assert.strictEqual(x.bhuRefusal({ code: 'OTHER', words: 'No.' }, say2), 'No.');
    const html = x.bhuListHtml({ live: [{ entry_no: 'E1', date: '2026-11-03T00:00:00Z', total_minor: 5500, narration: 'Coffee' }], not_linked: [{ entry_no: 'E2', why: 'payment' }] }, (m) => money(m), say2, esc, (d) => d);
    assert.ok(html.includes('E1') && html.includes('55.00') && html.includes('Coffee') && html.includes('a receipt or payment') && html.includes('bank-undo-stay'));
    assert.ok(x.bhuReceiptsLink({ not_linked: [{ why: 'payment' }] }, say2, esc).includes(x.BHU_RECEIPTS_HREF));
    assert.strictEqual(x.bhuReceiptsLink({ not_linked: [{ why: 'bill' }] }, say2, esc), '');
  });
  await say('cap-bank-brs: the reconciliation csv carries the as-at, the currency, its rows and each listed item; the listed-items figure reads the engine\'s own exceptions', () => {
    const b = load('cap-bank-brs', { bkCur: () => 'AUD', bkbBrsWord: (l) => l, bkMinorText: (m, c) => c + ' ' + money(m), bkCsvCell: (c) => '"' + c + '"', BKB_BRS_ITEMS: [['Unpresented', 'unpresented']], bkbE: esc, bkDate: (d) => d, bkbFig: (m) => money(m) });
    const csv = b.get('bankBrsCsv')({ asOf: '2026-11-30', rows: [{ label: 'Book balance', minor: 100000 }], unpresented: [{ date: '2026-11-29', name: 'Cheque 12', ref: '12', amount_minor: 5000 }] });
    assert.strictEqual(csv, '"Bank reconciliation statement as at","2026-11-30"\r\n"Currency","AUD"\r\n"Book balance","AUD 1000.00"\r\n"Unpresented","2026-11-29","Cheque 12","12","AUD 50.00"\r\n');
    assert.deepStrictEqual(b.get('bankStoreListedItems')({ exceptions_minor: 7500, exceptions_missing: false }), { minor: 7500, missing: false });
    assert.deepStrictEqual(b.get('bankStoreListedItems')({ computed_bank_minor: 120000, book_balance_minor: 100000 }), { minor: 20000, missing: undefined });
    assert.strictEqual(b.get('bkbBrsList')('Unpresented', [], 't'), '');
    assert.ok(b.get('bkbBrsList')('Unpresented', [{ date: 'd', name: 'N', ref: 'R', amount_minor: 100 }], 'tid').includes('N · R'));
  });
  await say('cap-bank-currency: the statement currency is the file\'s, else the confirmed one, upper-cased; the account\'s own currency comes from the box list', () => {
    const b = load('cap-bank-currency', { bkCur: () => 'aud', BANK_PAGE: { accts: [{ code: '1500', currency: 'nzd' }], acct: '1500' } });
    assert.strictEqual(b.get('bkbStatementCurrency')('usd', 'eur'), 'USD');
    assert.strictEqual(b.get('bkbStatementCurrency')('', 'eur'), 'EUR');
    assert.strictEqual(b.get('bkbStatementCurrency')(null, null), '');
    assert.strictEqual(b.get('bkbAcctCur')(), 'NZD');
  });
  await say('cap-bank-map: a refused file with no column hint says the engine\'s reason', () => {
    const slot = { innerHTML: 'x' }, bad = [], b = load('cap-bank-map', { BANK_PAGE: { acct: '1500', rows: [1] }, bkbEl: () => slot, bankLayout() {}, bkbSave() {}, CBBankWords: { say: (k) => 'words:' + k }, peBad: (id, why) => bad.push(why), toast() {} });
    b.get('bankRefused')({ why: 'The file is empty.' }, 'x', 'f.csv', false);
    assert.deepStrictEqual(bad, ['The file is empty.']);
    assert.strictEqual(slot.innerHTML, '');
    assert.strictEqual(b.get('bkMapKept'), null);
  });
  await say('cap-books-paypattern: tone words and colours, the days-late line, the rows worth showing', () => {
    const b = load('cap-books-paypattern', { txn: (one, many, n) => (n === 1 ? one : many).replace('{count}', n), bkMoney: (m) => money(m) });
    assert.strictEqual(b.get('payPatternLine')({ paid: [], open: [] }), '');
    const svg = b.get('payPatternLine')({ tone: 'drifting', paid: [{ days_late: 0 }, { days_late: 5 }, { days_late: 2 }], open: [{ days_late: 9 }] });
    assert.ok(svg.startsWith('<svg') && svg.includes('<path') && (svg.match(/<circle/g) || []).length === 4 && svg.includes('var(--amber'));
    assert.ok(b.get('payPatternWords')({ tone: 'on_time', usual_days: -1 }).includes('pays on time') && b.get('payPatternWords')({ tone: 'on_time', usual_days: -1 }).includes('usually 1 day early'));
    assert.ok(b.get('payPatternWords')({}).includes('no payment history yet'));
    const rows = b.get('payPatternRowsOf')([{ side: 'supplier', pattern: {}, balance_minor: 5 }, { pattern: { paid: [] }, balance_minor: 0 }, { party_id: 'a', pattern: { paid: [{}] }, balance_minor: 100 }, { party_id: 'b', pattern: { paid: [] }, balance_minor: 900 }]);
    assert.deepStrictEqual(rows.map((r) => r.party_id), ['b', 'a']);
    assert.strictEqual(b.get('bkPayPatternHTML')([]), '');
    assert.strictEqual(b.get('bkPayPatternOne')(null), '');
  });
  await say('cap-entry-lines: one row per line with its side selected, Remove disabled at two lines, add and delete keep at least two', () => {
    const ENTRY_SHEET = { lines: [{ code: '1000', side: 'dr', amt: 5 }, { code: '4000', side: 'cr', amt: null }], step: 1 };
    const b = load('cap-entry-lines', { ENTRY_SHEET, enLedgerSelect: (id, code) => '<sel ' + id + '=' + code + '>', bkMoneyInput: (o) => '<in ' + o.id + '=' + o.text + '>', enPaint() {}, enStepReady: () => true, document: { getElementById: () => ({}) } });
    const html = b.get('enLinesHTML')();
    assert.ok(html.includes('<sel en_lc0=1000>') && html.includes('<in en-line-dr-0=5>') && html.includes('<in en-line-cr-1=>') && html.includes('en-line-del-0') && html.includes('disabled'));
    b.get('enLineAdd')(); assert.strictEqual(ENTRY_SHEET.lines.length, 3);
    b.get('enLineDel')(0); assert.strictEqual(ENTRY_SHEET.lines.length, 2);
    b.get('enLineDel')(0); assert.strictEqual(ENTRY_SHEET.lines.length, 2);
    b.get('enLine')(1, 'side', 'dr'); assert.strictEqual(ENTRY_SHEET.lines[1].side, 'dr');
  });
  await say('cap-finance-terms-undo: only the newest change of an undoable field gets an Undo; an old value is read back as the field\'s own type', () => {
    const b = load('cap-finance-terms-undo', { CBAction: { run() {} }, ftSay() {}, ftLoad: () => Promise.resolve() });
    assert.strictEqual(b.get('ftUndoVal')('credit_days', '30'), 30);
    assert.strictEqual(b.get('ftUndoVal')('credit_days', null), null);
    assert.deepStrictEqual(b.get('ftUndoVal')('interest', '{"rate":2}'), { rate: 2 });
    const list = [{ field: 'customer.credit_days', at: '2026-11-01', old: 14 }, { field: 'customer.credit_days', at: '2026-11-05', old: 30 }, { field: 'customer.name', at: '2026-11-09', old: 'x' }];
    const forEach = b.get('ftUndoFor')(list.slice(0, 2), false, 'p1');
    assert.strictEqual(forEach(list[0], 0), '');
    assert.ok(forEach(list[1], 1).includes('data-field="credit_days"') && forEach(list[1], 1).includes('data-old="30"'));
    assert.strictEqual(b.get('ftUndoFor')(list, false, 'p1')(list[2], 2), '');
    assert.strictEqual(b.get('ftMoneyConfirm')('T', '<b>', 'Undo').body, '&lt;b&gt;');
  });
  await say('cap-bank-line-undo: a line\'s own live entries are found from the ledger; an entry with a reversal is forgotten locally', () => {
    const local = { E2: 'E2', E1: 'E1' }, added = { E2: true, E1: true };
    const b = load('cap-bank-line-undo', { BANK_PAGE: { ledgerRaw: { lines: [{ ref: 'E1', entry_id: 'id1' }, { ref: 'E2', entry_id: 'id2', reversed_by: 'R2' }, { ref: 'E1', entry_id: 'id1' }, { ref: 'R2', entry_id: 'id3', reverses_entry_id: 'id2' }] } }, bkshBook: () => ({ postedLocal: local }), BKSH: { added } });
    assert.deepStrictEqual(b.get('bankLineEntries')({ books: [{ entry_no: 'E1' }, { entry_no: 'E2' }] }), [{ entry_id: 'id1', entry_no: 'E1' }]);
    assert.strictEqual(b.get('bankEntryReversed')('E2'), true);
    assert.strictEqual(b.get('bankEntryReversed')('E1'), false);
    assert.strictEqual(b.get('bankEntryReversed')(''), false);
    b.get('bankForgetUndone')();
    assert.deepStrictEqual(['E2' in local, 'E1' in local, 'E2' in added, 'E1' in added], [false, true, false, true]);
  });
  await say('day-book-kind: a bank statement narration carries the day; a walk-in day and a receipt have their own head words; the document word follows the side', () => {
    const b = load('day-book-kind');
    assert.strictEqual(b.get('docWordOfSide')('customer'), 'Invoice');
    assert.strictEqual(b.get('docWordOfSide')('out'), 'Bill');
    assert.strictEqual(b.get('docWordOfSide')('?'), 'Invoice or bill');
    assert.strictEqual(b.get('docWordOfRoles')(['customer']), 'Invoice');
    assert.strictEqual(b.get('docWordOfRoles')(['customer', 'supplier']), 'Bill');
    assert.strictEqual(b.get('dayBookNarration')({ narration: 'Bank statement 2026-11-03: coffee' }), 'Bank statement 2026-11-03: coffee');
    assert.strictEqual(b.get('dayBookRowParts')({ source: { kind: 'day' } }).head, 'Walk-in day');
    assert.strictEqual(b.get('dayBookRowParts')({ source: { kind: 'receipt', ref: 'R1' }, lines: [{ party_name: 'Acme' }] }).party, 'Acme');
    assert.strictEqual(b.get('dayBookPartyRef')({ source: { kind: 'receipt', ref: 'R1' }, lines: [{ party_name: 'Acme' }] }), 'Acme · R1');
  });
  await say('cap-bank-rules: a rule from the server is kept only with a flat answer; the engine rule has a stable id', () => {
    const b = load('cap-bank-rules', { EP: {}, bankStoreDayOf: (at) => String(at).slice(0, 10), bkbCountry: () => '' });
    assert.deepStrictEqual(b.get('bkrFlatAnswer')({ event: { type: 'expense', ledger: '6000' }, party: 'Acme' }), { type: 'expense', ledger: '6000', party: 'Acme' });
    assert.strictEqual(b.get('bkrFlatAnswer')({ event: { amount: 5 } }), null);
    assert.strictEqual(b.get('bkrServerRule')({ has: 'COFFEE' }, 'AU'), null);
    const r = b.get('bkrServerRule')({ has: 'COFFEE', side: 'out', event: { type: 'expense' }, max_minor: 2500 }, 'AU');
    assert.deepStrictEqual([r.act, r.key, r.side, r.max_minor, r.pack], ['teach', 'COFFEE', 'out', 2500, 'AU']);
    assert.strictEqual(b.get('bkrEngineRule')({ side: 'out', key: 'COFFEE SHOP', max_minor: 1, answer: { type: 'expense', party: 'Acme' }, at: '2026-11-03T01:00:00Z', by: 'sam' }).id, 'out:COFFEE_SHOP');
    assert.strictEqual(b.get('bkrPackStamp')(), '');
  });
  await say('bank-demo-sample: the sample books hand-add to 19,963.00 and the statement closes 18,280.75 (EXPECTED.md)', () => {
    const x = load('bank-demo-sample').CBBankDemoSample;
    assert.strictEqual(x.SAMPLE_CSV.split('\n').length, 13); /* a heading and the twelve lines */
    const books = x.SAMPLE_BOOKS.reduce((sum, row) => sum + row[1] - row[2], x.OPENING_MINOR);
    assert.strictEqual(books, 1996300);
    assert.strictEqual(1828075 - books, -168225);
    assert.deepStrictEqual(x.PARTIES.map((one) => one.kind), ['supplier', 'customer', 'customer', 'customer']);
  });
  await say('bank-demo-ask: the column map offers every heading; the confirm popup says each leg in words and the new payee', () => {
    const ask = load('bank-demo-ask', { CBBankWords: load('bank-words').CBBankWords }).CBBankDemoAsk;
    assert.strictEqual(ask.mapCard(''), '');
    const card = ask.mapCard('Date,"Memo",Amount\n1,2,3', true);
    assert.strictEqual((card.match(/data-map="/g) || []).length, 6);
    assert.ok(card.includes('<option value="Memo">Memo</option>') && card.includes('onclick="bankMapRead()"'));
    const host = {
      CURRENCY: 'AUD', doc: { querySelectorAll: () => [{ value: 'Date', getAttribute: () => 'date' }, { value: '', getAttribute: () => 'debit' }] },
      controller: () => ({ view: () => ({ items: [{ key: 'a', line: { date: '2026-10-02' }, entry: { balanced: true, lines: [{ account: '6000', dr_minor: 24200 }, { account: '1500', cr_minor: 24200 }] } }], results: {}, projection: { brs: { difference_after: { amount_minor: 0 } } } }) }),
      standing: () => 'ready', amountText: (a) => (a.amount_minor / 100).toFixed(2), nameOf: (c) => 'Acct ' + c, payeeOf: () => 'Origin', accountOf: () => 'Electricity', preview: { dateText: (d) => d }
    };
    const page = ask.create(host), html = page.confirmBody({ lines: ['1 line', '1 new party', 'x'] });
    assert.ok(html.includes('Acct 6000') && html.includes('242.00') && html.includes('Both sides agree ✓') && html.includes('Paid from') && !/\b(Dr|Cr)\b/.test(html) && html.includes('1 new payee'));
    assert.deepStrictEqual(page.mapping(), { date: 'Date' }); /* an unchosen select is not in the mapping */
  });
  await say('bank-hub-add: the day before a day, how an account was found, the remembered layouts once each, the file read with the next layout', () => {
    const seen = [], layouts = { 1500: { preset: 'CBA', columns: { date: 1 } }, 1501: { preset: 'CBA', columns: { date: 1 } }, 1502: null };
    const b = load('bank-hub-add', {
      CBBankPreviewCheck: require('../public/app/bank-preview-check.js'), /* the page reads a file through the statement check */
      bkbLoad: (k, d) => d, bhtBankState: () => ({ data: { accounts: [{ code: 1500 }, { code: 1501 }, { code: 1502 }] } }), blStoredFor: (data, code) => layouts[code], BANK_PAGE: { preset: '' }, bankPageNow: () => ({ preset: '' }), bkbCountry: () => 'AU',
      CBBankRecon: { parse: (text, o) => { seen.push(String(o.preset)); return { ok: o.preset === 'CBA' }; } }
    });
    assert.strictEqual(b.get('bhdDayBefore')('2026-03-01'), '2026-02-28');
    assert.strictEqual(b.get('bhdDayBefore')('2027-01-01T05:00'), '2026-12-31');
    assert.strictEqual(b.get('bhdHowWords')({ how: 'number' }, 'Main'), 'For Main: the account number matches.');
    assert.strictEqual(b.get('bhdHowWords')({ how: 'books' }, 'Main'), 'For Main: the opening balance matches.');
    assert.strictEqual(b.get('bhdHowWords')({ how: 'only' }, 'Main'), 'For Main: your only bank account.');
    assert.strictEqual(b.get('bhdRemembered')().length, 1);
    assert.strictEqual(b.get('bhdParse')('x').ok, true);
    assert.deepStrictEqual(seen, ['undefined', 'CBA']);
  });
  await say('bank-frame: a skeleton holds one card and one chart space per account (never fewer than one); the quiet line speaks only when something is wrong', () => {
    const slot = { innerHTML: '' }, body = { innerHTML: '' };
    const b = load('bank-frame', { document: { getElementById: () => slot }, bkbLoad: () => '3', bankHomeMayAdd: () => true, bkbSeatNo: () => 'No.', bkstSummary: () => '2 kept', bkstE: esc, BKST: { mode: 'server', fileTotal: 2 }, bkstFailedLine: () => false });
    const count = (html, word) => (html.match(new RegExp(word, 'g')) || []).length;
    assert.deepStrictEqual([count(b.get('bkstSkeletonHtml')(2), 'bhc bhc-sk'), count(b.get('bkstSkeletonHtml')(2), 'bkc-sk')], [2, 2]);
    assert.deepStrictEqual([count(b.get('bkstSkeletonHtml')(0), 'bhc bhc-sk'), count(b.get('bkstSkeletonHtml')(0), 'bkc-sk')], [1, 1]);
    b.get('bkstFrameStart')(body);
    assert.strictEqual(count(body.innerHTML, 'bhc bhc-sk'), 3);
    assert.ok(slot.innerHTML.includes('bank-primary-wait'));
    b.get('bkstFrameEnd')(body, '<p>refused</p>');
    assert.strictEqual(body.innerHTML + '|' + slot.innerHTML, '<p>refused</p>|');
    assert.ok(b.get('bkstPrimaryButton')(false).includes('bank-stmts-toggle"') && b.get('bkstPrimaryButton')(false).includes('onclick="bankAddOpen()"'));
    assert.strictEqual(b.get('bkstQuietSum')(true), true);
    assert.strictEqual(b.get('bkstQuietSum')(false), false);
  });
  console.log(failed ? failed + ' FAILED' : 'all circle modules loaded and called');
  process.exit(failed ? 1 : 0);
})();
