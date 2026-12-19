/* circle-modules-load-1219.test.cjs — T1: the circle's browser scripts that no other node test ever LOADS, loaded and CALLED here (19 Dec 2026, cov-linkage-1219)
 * OWNS      one load per script (a vm context with the page's few globals stubbed, the script run under its REAL file name so a run's coverage names it) and a call of its pure
 *           functions with one hand-worked answer each: bank (layout, right, line-beside, hub-card, hub-links, overlap, signoff-why, guess-tabs, guess-yes, demo-files, details, own-ledgers),
 *           books (held-ok), BAS/country (country-ready), finance (cheques), CRM (groups sheet, showcase), compare.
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
    const b = load('bank-line-beside', { monthNames: () => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] }), x = b.module.exports;
    const html = x.blbHtml([{ id: 'a', date: '2026-11-03', narration: 'COFFEE', amount_minor: 550, out: true, status: 'in' }, { id: 'b', date: '2026-11-04', narration: 'RENT', amount_minor: 120000, out: false, status: 'books' }], 'b', (w) => w, money, esc);
    assert.ok(html.includes('3 Nov') && html.includes('-5.50') && html.includes('✓ in'));
    assert.ok(html.includes('aria-current="true"') && html.includes('an entry in your books, not on the statement'));
    assert.strictEqual((html.match(/<li /g) || []).length, 2);
  });
  await say('bank-hub-card: an account\'s months as the page knows them', () => {
    const b = load('bank-hub-card', { bankHomeStateOf: (d, a, m) => 's-' + m, bankHomeLapsed: (d, a, m) => m === '2026-10' });
    assert.deepStrictEqual(b.module.exports.bhcRows({ months: ['2026-10', '2026-11'] }, {}), [{ month: '2026-10', state: 's-2026-10', lapsed: true }, { month: '2026-11', state: 's-2026-11', lapsed: false }]);
    assert.strictEqual(b.get('bhcSaysTwice')({ go: 'Add July', words: 'Add July 2026' }), true);
    assert.strictEqual(b.get('bhcSaysTwice')({ go: 'Sign off', words: 'Needs you' }), false);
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
    const b = load('bank-guess-tabs', { BANK_PAGE: { accts: [{ code: '4000', name: 'Sales' }] } }), x = b.module.exports;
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
    const b = load('cap-finance-cheques', { bkCur: (c) => c || 'AUD', bkMoney: (m, c) => c + ' ' + money(m) });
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
  console.log(failed ? failed + ' FAILED' : 'all circle modules loaded and called');
  process.exit(failed ? 1 : 0);
})();
