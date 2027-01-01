/* guard-only-circle-load-1221.test.cjs — T1: ten circle browser scripts whose only linked checks read their TEXT, now LOADED and CALLED (21 Dec 2026, cov-guardonly-1221)
 * OWNS      one vm load per script (real file name, so a run's coverage names it) and a call of its functions with a hand-worked answer each:
 *           bank (bank-hub-add), books (cap-entry-preview, cap-books-waiting-cells, cap-opening-saved, cap-move-in-class, cap-move-in-skipped),
 *           tax/country (bill-print-rows, compose-tax-choice), finance (cap-finance-pay-held), CRM (cap-crm-groups-send).
 * CALLED BY the web CI run (node tests/guard-only-circle-load-1221.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network, no clock: every expected value is a literal worked by hand, never a copy of what the script printed.
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
/* a vm context has its own Object/Array: compare the values, not the prototypes */
assert.deepStrictEqual = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));
const ROOT = path.resolve(__dirname, '..');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = (minor, cur) => (cur ? cur + ' ' : '') + (minor / 100).toFixed(2);
/** run public/app/<name>.js in a fresh context under its real file name; get(id) reads a top-level const/let */
function load(name, extra) {
  const file = path.join(ROOT, 'public', 'app', name + '.js');
  const box = { console, esc, tx: (s) => s, txf: (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && v[k] != null ? v[k] : '')) };
  box.window = box; box.globalThis = box; Object.assign(box, extra || {});
  vm.createContext(box);
  vm.runInContext(require('./said-kit.cjs').SAID, box);
  vm.runInContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  box.get = (id) => vm.runInContext(id, box);
  return box;
}

(async () => {
  /* ───────── tax / country ───────── */
  await say('bill-print-rows: the Buyer row is asked of the pack at the bill\'s total; a 0% line takes the pack\'s word for the kind the engine set', () => {
    const pack = { tax: { supplyKinds: { gst_free: { short: 'GST-free' }, input_taxed: { name: 'Input taxed' } } }, taxInvoice: (minor) => ({ buyer_identity: minor >= 100000 }) };
    const b = load('bill-print-rows', { signature: { country: 'AU', tax: { id_word: 'ABN' } }, CBRegulation: { packFor: (c) => (c === 'AU' ? pack : null) }, CBMoney: { decimals: () => 2 } });
    /* the kind of a 0% sample line: the line's own when the pack names it, nothing at a taxed rate or an unknown kind */
    assert.strictEqual(b.kindOfFreeLine({ rate: 0 }, true), 'gst_free');
    assert.strictEqual(b.kindOfFreeLine({ rate: 0, supply_kind: 'input_taxed' }, true), 'input_taxed');
    assert.strictEqual(b.kindOfFreeLine({ rate: 0, supply_kind: 'bogus' }, true), undefined);
    assert.strictEqual(b.kindOfFreeLine({ rate: 10 }, true), undefined);
    /* the word the ENGINE's kinds table gives line 1 */
    const sample = { invoice: { _cb: { kinds: [{ line: 1, kind: 'gst_free' }, { line: 2, kind: 'input_taxed' }] } }, money: { total: 1500 } };
    assert.strictEqual(b.freeWordOf(sample, 1), 'GST-free');
    assert.strictEqual(b.freeWordOf(sample, 2), 'Input taxed');
    assert.strictEqual(b.freeWordOf(sample, 0), '');
    /* the walk-in names nobody; the tax id is trimmed and upper-cased */
    assert.deepStrictEqual(b.buyerFacts({ customer: { name: 'Walk-in', tax_id: ' 12 345 ' } }), { name: '', taxId: '12 345' });
    assert.deepStrictEqual(b.buyerFacts({ customer: { name: 'Acme', tax_id: 'ab12' } }), { name: 'Acme', taxId: 'AB12' });
    /* A$1,500.00 = 150000 minor is at the pack's 100000 line: the pack asks; A$50.00 does not */
    assert.strictEqual(b.packAsksBuyer({ money: { total: 1500 } }, true, 'AUD'), true);
    assert.strictEqual(b.packAsksBuyer({ money: { total: 50 } }, true, 'AUD'), false);
    const bill = { customer: { name: 'Acme', tax_id: '12345679016' }, currency: 'AUD' };
    assert.strictEqual(b.buyerLineOf(sample, bill), 'Acme · ABN 12345679016');
    assert.strictEqual(b.buyerLineOf({ money: { total: 50 } }, bill), '');
    assert.ok(b.buyerRowHTML('tax', sample, bill).includes('Buyer Acme · ABN 12345679016'));
    assert.strictEqual(b.buyerRowHTML('receipt', sample, bill), '');
    assert.ok(b.freeMarkHTML('tax', { rate: 0, index: 1 }, sample).includes('data-testid="slip-free">GST-free'));
    assert.strictEqual(b.freeMarkHTML('tax', { rate: 10, index: 1 }, sample), '');
    /* no pack (before the preview told the page its country) = nothing asked, nothing printed */
    const none = load('bill-print-rows', { signature: null, CBRegulation: { packFor: () => null }, CBMoney: { decimals: () => 2 } });
    assert.strictEqual(none.shopPackOf(), null);
    assert.strictEqual(none.packAsksBuyer(sample, true, 'AUD'), false);
    assert.strictEqual(none.packKinds(), null);
  });
  await say('compose-tax-choice: the choices a country pack offers for a typed line, and the fields each sends', () => {
    const au = load('compose-tax-choice');
    const auPack = { standard_rate: 10, supplyKinds: { gst_free: { id: 'gst_free', short: 'GST-free' }, input_taxed: { id: 'input_taxed', name: 'Input taxed' } } };
    assert.deepStrictEqual(au.composeTaxChoices(auPack), [{ key: 'standard', label: 'Standard (10%)' }, { key: 'zero', label: 'GST-free' }, { key: 'exempt', label: 'Input taxed' }]);
    assert.deepStrictEqual(au.composeTaxFields(auPack, 'zero'), { gst_rate: 0, tax_kind: 'gst_free' });
    assert.deepStrictEqual(au.composeTaxFields(auPack, 'exempt'), { gst_rate: 0, tax_kind: 'input_taxed' });
    assert.deepStrictEqual(au.composeTaxFields(auPack, 'standard'), {});
    /* a pack with no standard rate and the AE / IN kind ids: first id the pack has wins */
    const inPack = { supplyKinds: { nil: { id: 'nil', short: 'Nil rated' }, exempt: { id: 'exempt', name: 'Exempt' } } };
    assert.deepStrictEqual(au.composeTaxChoices(inPack), [{ key: 'zero', label: 'Nil rated' }, { key: 'exempt', label: 'Exempt' }]);
    assert.deepStrictEqual(au.composeTaxFields(inPack, 'zero'), { gst_rate: 0, tax_kind: 'nil' });
    assert.deepStrictEqual(au.composeTaxChoices(null), []);
    assert.deepStrictEqual(au.composeTaxFields(null, 'zero'), {});
    assert.strictEqual(au.composeTaxKindOf({ supplyKinds: {} }, 'zero'), null);
  });

  /* ───────── bank ───────── */
  await say('bank-hub-add: the evidence for which account a file is for, the layouts tried in order, the words that say how it was found', async () => {
    const held = { 'acctdetails:1500': { last4: '1111' }, 'acctdetails:1510': { last4: '4321' } };
    const seen = [], quiet = [], balAt = [];
    const parseCalls = [];
    const ctx = {
      BANK_PAGE: { preset: 'Westpac' }, bankPageNow: () => ctx.BANK_PAGE,
      bkbLoad: (key, dflt) => held[key] || dflt,
      bkbCountry: () => 'AU',
      bkstBanks: () => [{ code: '1500', name: 'Everyday' }, { code: '1510', name: 'Savings' }, { code: '1520', name: 'Card clearing' }],
      bkhAccountByCode: (code) => ({ code, clearing: code === '1520' }),
      bkhNotAsked: (row) => row.clearing,
      bkstPeriod: (p) => (p.noperiod ? {} : { from: '2026-11-01' }),
      bkcRead: async (a, from) => { if (a.code === '9999') throw new Error('down'); return { code: a.code, from }; },
      bkcBalanceAt: (data, from, day) => { balAt.push([data.code, from, day]); return 'bal-' + day; },
      bkQuiet: (why) => quiet.push(why),
      CBBankStatementCheck: { check: (req) => { const hit = req.accounts.find((a) => a.number === '****' + req.statement.account); return hit ? { ok: true, account: { id: hit.id, name: hit.name } } : { ok: false }; } },
      bhnWhere: (arg) => { seen.push(arg); return { how: 'number', code: '1510', options: [] }; },
      bhtBankState: () => ({ data: { accounts: [{ code: '1500' }, { code: '1510' }, { code: '1520' }] } }),
      blStoredFor: (data, code) => (code === '1520' ? null : { preset: 'CBA', columns: { date: 1 } }),
      CBBankRecon: { parse: (text, opts) => { parseCalls.push(opts); return { ok: opts.preset === 'CBA' && text === 'file' }; } },
      CBBankPreviewCheck: require('../public/app/bank-preview-check.js') /* the page reads a file through the statement check */
    };
    const b = load('bank-hub-add', ctx);
    assert.strictEqual(b.get('bhdHeld')('1500'), '1111');
    assert.strictEqual(b.get('bhdHeld')('1520'), '');
    assert.strictEqual(b.get('bhdDayBefore')('2026-11-01'), '2026-10-31');
    assert.strictEqual(b.get('bhdDayBefore')('2026-03-01T10:00:00Z'), '2026-02-28');
    assert.deepStrictEqual(b.get('bhdBanks')().map((a) => a.name), ['Everyday', 'Savings']);
    assert.strictEqual(await b.bhdBooksAt('1500', '2026-11-01'), 'bal-2026-10-31');
    assert.deepStrictEqual(balAt[0], ['1500', '2026-11-01', '2026-10-31']);
    assert.strictEqual(await b.bhdBooksAt('9999', '2026-11-01'), null);
    assert.deepStrictEqual(quiet, ['bank-hub-books']);
    assert.deepStrictEqual(b.bhdCheckAccount('4321', [{ code: '1510', name: 'Savings', held: '4321' }]), { id: '1510', name: 'Savings' });
    assert.strictEqual(b.bhdCheckAccount('9999', [{ code: '1510', name: 'Savings', held: '4321' }]), null);
    /* bhdFind hands bhnWhere the file's number, its opening (a whole minor unit only) and each bank's held last four */
    const found = b.bhdFind({ account: '4321', opening_minor: 125000 });
    assert.strictEqual(found.code, '1510');
    assert.strictEqual(seen[0].number, '4321');
    assert.strictEqual(seen[0].opening, 125000);
    assert.deepStrictEqual(seen[0].accounts, [{ code: '1500', name: 'Everyday', held: '1111' }, { code: '1510', name: 'Savings', held: '4321' }]);
    assert.strictEqual(await seen[0].booksAt('1500'), 'bal-2026-10-31');
    b.bhdFind({ opening_minor: 12.5, noperiod: true });
    assert.strictEqual(seen[1].number, '');
    assert.strictEqual(seen[1].opening, null);
    assert.strictEqual(seen[1].booksAt, null);
    /* the words */
    assert.strictEqual(b.get('bhdHowWords')({ how: 'number' }, 'Savings'), 'For Savings: the account number matches.');
    assert.strictEqual(b.get('bhdHowWords')({ how: 'books' }, 'Savings'), 'For Savings: the opening balance matches.');
    assert.strictEqual(b.get('bhdHowWords')({ how: 'only' }, 'Savings'), 'For Savings: your only bank account.');
    /* the layouts a box remembers, each once (1500 and 1510 hold the same one; 1520 none) */
    assert.deepStrictEqual(b.get('bhdRemembered')(), [{ preset: 'CBA', mapping: { date: 1 } }]);
    /* the page's preset is tried first, then the remembered layout until one reads the file */
    parseCalls.length = 0;
    const got = b.bhdParse('file');
    assert.strictEqual(got.ok, true);
    assert.deepStrictEqual(parseCalls.map((o) => o.preset), ['Westpac', 'CBA']);
    assert.strictEqual(parseCalls[0].country, 'AU');
    assert.strictEqual(b.bhdParse('other').ok, false);
  });

  /* ───────── books ───────── */
  await say('cap-entry-preview: a refusal gets the button back to its fix; the preview answer is reduced to what the sheet saves against', () => {
    const ENTRY_SHEET = { v: { amount: '12.50', narration: 'Rent', party: null } };
    const b = load('cap-entry-preview', {
      ENTRY_SHEET, EN_LABEL: { ledger: 'Ledger' },
      enSteps: () => [0, 2, 3, 4],
      enFields: (step) => (step === 3 ? [{ key: 'amount' }, { key: 'date' }] : [{ key: 'party' }]),
      CBBooksActing: undefined
    });
    assert.strictEqual(b.enValueOf('amount'), '12.50');
    assert.strictEqual(b.enValueOf('party'), '');
    assert.strictEqual(b.enValueOf('nothing'), '');
    assert.strictEqual(b.enFieldLabel({ key: 'x', label: 'Own' }), 'Own');
    assert.strictEqual(b.enFieldLabel({ key: 'ledger' }), 'Ledger');
    assert.strictEqual(b.enFieldLabel({ key: 'p', kind: 'party' }), 'Who');
    assert.strictEqual(b.enFieldLabel({ key: 'zzz', kind: 'nope' }), 'zzz');
    assert.strictEqual(b.enFieldStep('amount'), 3);
    assert.strictEqual(b.enFieldStep('party'), 1);
    assert.strictEqual(b.enFieldStep('missing'), 0);
    assert.deepStrictEqual(b.enFixOf('PERIOD_LOCKED', 0, 2, null), { label: 'Pick another date', step: 2, focus: 'date' });
    assert.deepStrictEqual(b.enFixOf('PERIOD_LOCKED', 0, null, null), { label: 'Pick another date', step: 3, focus: 'date' });
    assert.deepStrictEqual(b.enFixOf(null, 0, null, 'amount'), { label: 'Add it', step: 3, focus: 'amount' });
    assert.deepStrictEqual(b.enFixOf(null, 1, null, 'amount'), { label: 'Change it', step: 2 });
    const words = b.enWords([{ message: 'Locked', code: 'X' }, 'Second'], 'PERIOD_LOCKED', null, null);
    assert.deepStrictEqual(words.map((w) => [w.code, w.message]), [['PERIOD_LOCKED', 'Locked'], ['R1', 'Second']]);
    assert.deepStrictEqual(b.enWords(null, null), []);
    const seen = b.enSeen({ balanced: true, voucher: { series: 'JV', type: 'journal' }, lines: [{ ledger: 'Rent', dr_minor: 1250 }], flags: ['Odd date'], refusals: ['No ledger'], needs: 'amount' });
    assert.strictEqual(seen.balanced, true);
    assert.deepStrictEqual(seen.voucher, { series: 'JV', kind: 'journal' });
    assert.strictEqual(seen.narration, 'Rent');
    assert.strictEqual(seen.lines[0].name, 'Rent');
    assert.deepStrictEqual(seen.refusals.map((r) => [r.code, r.message, r.fix.label]), [['R0', 'No ledger', 'Add it']]);
    assert.deepStrictEqual(seen.warnings.map((r) => [r.code, r.message]), [['FLAG0', 'Odd date']]);
    assert.strictEqual(b.enSeen(null).balanced, false);
    const html = b.enRefusalHTML([{ code: 'PERIOD_LOCKED', message: 'Locked <b>', fix: { label: 'Pick another date' } }], 'date');
    assert.ok(html.includes('data-testid="en-refusal-PERIOD_LOCKED"') && html.includes('Locked &lt;b&gt;') && html.includes("onclick=\"enFixGo(0,'date')\"") && html.includes('>Pick another date<'));
    const warn = b.enWarnHTML([{ message: 'Odd date' }]);
    assert.ok(warn.includes('data-testid="en-warning-0"') && warn.includes("enFixGo(0,'warnings')") && warn.includes('>Change it<'));
    assert.strictEqual(b.enWarnHTML(null), '');
  });
  await say('cap-books-waiting-cells: a waiting row\'s bill number, walk-in day, supplier question, shortfall and the count when one row leaves', () => {
    const BK = { wchit: {}, waiting: [], waitN: { accept: 3, total: 5 }, tab: 'other', gone: null };
    const todo = (w) => w.todo || 'accept';
    let counted = 0;
    const b = load('cap-books-waiting-cells', { BK, bkWaitTodo: todo, bkQuiet: () => null, bkWaitingCount: () => { counted++; }, CBList: { get: () => null }, CBSheet: { model: (r) => r.model } });
    assert.strictEqual(b.bkWaitId({ chit_id: 'c1' }), 'c1');
    assert.strictEqual(b.bkWaitId({ ref: 'r9' }), 'r9');
    assert.strictEqual(b.bkWaitId({}), '');
    assert.strictEqual(b.bkWaitFailed({ todo: 'retry' }), true);
    assert.strictEqual(b.bkWaitFailed({}), false);
    /* the bill number: the sheet's own, else the books' reference; a walk-in ref, a uuid and a long ref are never one */
    assert.strictEqual(b.bkWaitNo({ ref: 'S068-22' }), 'S068-22');
    assert.strictEqual(b.bkWaitNo({ ref: 'walkin:till1:2026-11-04' }), '');
    assert.strictEqual(b.bkWaitNo({ ref: '1b2c3d4e-0000-4000-8000-000000000000' }), '');
    assert.strictEqual(b.bkWaitNo({ ref: 'x'.repeat(41) }), '');
    assert.strictEqual(b.bkWaitNo({ job: 'day', ref: 'S1' }), '');
    BK.wchit.c2 = { model: { no: 'INV-77', at: '2026-11-02', who: 'Sri' } };
    assert.strictEqual(b.bkWaitNo({ chit_id: 'c2', ref: 'S1' }), 'INV-77');
    assert.strictEqual(b.bkWaitDate({ chit_id: 'c2' }), '2026-11-02');
    /* a walk-in day names its counter and day from the source ref */
    assert.deepStrictEqual(b.bkWaitDay({ job: 'day', ref: 'walkin:till1:2026-11-04' }), { counter: 'till1', day: '2026-11-04' });
    assert.deepStrictEqual(b.bkWaitDay({ job: 'day', ref: 'walkin:till1:2026-11-04', source: { counter: 'Front' } }), { counter: 'Front', day: '2026-11-04' });
    assert.strictEqual(b.bkWaitDay({ job: 'day', ref: 'junk' }), null);
    assert.strictEqual(b.bkWaitDay({ ref: 'walkin:till1:2026-11-04' }), null);
    assert.strictEqual(b.bkWaitDate({ job: 'day', ref: 'walkin:till1:2026-11-04' }), '2026-11-04');
    assert.strictEqual(b.bkWaitDate({ since: '2026-10-01' }), '2026-10-01');
    /* the supplier to add: only a row whose todo says so, with a name; at most three near matches */
    assert.strictEqual(b.bkWaitWho({ todo: 'add_supplier', name: 'Sri Ganesh' }), 'Sri Ganesh');
    assert.strictEqual(b.bkWaitWho({ todo: 'add_supplier' }), null);
    assert.strictEqual(b.bkWaitWho({ name: 'Sri' }), null);
    assert.strictEqual(b.bkWaitCands({ todo: 'add_supplier', candidates: [1, 2, 3, 4] }).length, 3);
    assert.deepStrictEqual(b.bkWaitCands({ candidates: [1] }), []);
    /* the shortfall is the row's data, integers only; none at or below zero */
    BK.waiting = [{ chit_id: 'c3', short: { theirs_minor: '269000', ours_minor: '250000', short_minor: '19000' } }, { chit_id: 'c4', short: { short_minor: 0 } }, { chit_id: 'c5', todo: 'retry', short: { short_minor: 5 } }];
    assert.deepStrictEqual(b.bkWaitShort('c3'), { theirs_minor: 269000, ours_minor: 250000, short_minor: 19000 });
    assert.strictEqual(b.bkWaitShort('c4'), null);
    assert.strictEqual(b.bkWaitShort('c5'), null);
    assert.strictEqual(b.bkWaitShort(''), null);
    /* one accepted bill leaves: the list, and one off each of the two counts */
    b.bkWaitGone('c3');
    assert.deepStrictEqual(BK.waiting.map((w) => w.chit_id), ['c4', 'c5']);
    assert.deepStrictEqual([BK.gone.c3, BK.waitN.accept, BK.waitN.total, counted], [true, 2, 4, 1]);
  });
  await say('cap-opening-saved: the saved opening says who entered it and from where, in the SHOP\'s day, and every line the server kept', async () => {
    const OPENING = { parties: [{ party_id: 'p1', party_no: 'C-1', name: 'Acme' }], body: { innerHTML: '' }, mode: '', edited: false };
    OPENING.saved = { currency: 'AUD', date: '2026-07-01', entries: [{ source: { kind: 'import' }, entry_no: 'JV-1', by_name: 'Asha', at: '2026-12-03T16:30:00Z' }],
      lines: [{ code: '1100', name: 'Bank', dr_minor: 12345, cr_minor: 0 }, { code: '2000', name: 'Payables', party_id: 'p1', bill_ref: 'B7', due_date: '2026-08-01', cr_minor: 500 }] };
    const b = load('cap-opening-saved', {
      OPENING, OB_SOURCE: { posted: 'Posted', import: 'Imported' },
      CBShopTime: { today: (at) => new Date(Date.parse(at) + 11 * 3600e3).toISOString().slice(0, 10) }, /* Sydney, +11 in December */
      bkDate: (d) => 'D ' + d, bkMoney: money, obEnsureParties: async () => {}, obMount: () => '', obYearsHtml: () => 'YEARS'
    });
    assert.strictEqual(b.obSourceWord('import'), 'Imported');
    assert.strictEqual(b.obSourceWord('weird'), 'Posted');
    /* 16:30 UTC on 3 Dec is 03:30 on 4 Dec in Sydney: the shop's day, not the UTC day */
    assert.strictEqual(b.obSavedDay('2026-12-03T16:30:00Z'), 'D 2026-12-04');
    assert.strictEqual(b.obPartyName('p1'), 'C-1 · Acme');
    assert.strictEqual(b.obPartyName('nobody'), '');
    await b.obShowSaved();
    const html = OPENING.body.innerHTML;
    assert.strictEqual(OPENING.mode, 'saved');
    assert.ok(html.includes('Imported</b> · JV-1 · Asha · D 2026-12-04'));
    assert.strictEqual((html.match(/data-testid="ob-saved-row"/g) || []).length, 2);
    assert.ok(html.includes('AUD 123.45') && html.includes('AUD 5.00'));
    assert.ok(html.includes('C-1 · Acme · B7 · due 2026-08-01') && html.includes('YEARS') && html.includes('from D 2026-07-01'));
    /* Save from the leave question: refuses when the figures were not kept */
    let saved = 0;
    const kept = load('cap-opening-saved', { OPENING: { edited: false }, obSaveGo: async () => { saved++; } });
    await kept.obSaveThenCheck();
    assert.strictEqual(saved, 1);
    const lost = load('cap-opening-saved', { OPENING: { edited: true }, obSaveGo: async () => {} });
    await assert.rejects(lost.obSaveThenCheck(), /not saved/);
  });
  await say('cap-move-in-class: a pick binds to its row by the api\'s reference and goes back as the per-row answer', () => {
    const steps = [];
    const MOVE_IN_VIEW = { picks: {}, plan: 'P', f: null };
    const b = load('cap-move-in-class', {
      MOVE_IN_VIEW, MI_TONE: { add: 'green', hold: 'amber' }, MI_ACTION: { add: 'Will add', hold: 'Held' }, miOnStep: (s) => steps.push(s),
      ui: { choice: (o) => '<choice key="' + o.key + '" value="' + o.value + '" items="' + o.items.map((i) => i.value).join(',') + '">' }
    });
    assert.strictEqual(b.miClassRef({ data: { ref: 'A1', source_code: '200' } }), 'A1');
    assert.strictEqual(b.miClassRef({ data: { source_code: '200' } }), '200');
    assert.strictEqual(b.miClassRef({ data: { name: 'Fuel' } }), 'Fuel');
    assert.strictEqual(b.miClassRef({ what: 'Rent' }), 'Rent');
    const row = { line: 3, what: 'Fuel', data: { ref: 'A1', choices: [{ group: 'expense', label: 'Expense' }, { group: 'asset', label: 'Reduces fixed assets', chosen: true }] } };
    assert.strictEqual(b.miClassValue(row), 'asset');
    assert.strictEqual(b.miClassValue({ line: 4, data: { choices: [{ group: 'x' }, { group: 'y' }] } }), '');
    assert.strictEqual(b.miClassSwitch({ line: 5, data: { choices: [{ group: 'only' }] } }), '');
    assert.ok(b.miClassSwitch({ line: 4, data: { choices: [{ group: 'x' }, { group: 'y' }] } }).includes('mi-class-ask-4'));
    assert.ok(!b.miClassSwitch(row).includes('mi-class-ask-3'));
    assert.ok(b.miClassSwitch(row).includes('value="asset" items="expense,asset"'));
    b.miClassPick(row, 'expense');
    assert.deepStrictEqual(MOVE_IN_VIEW.picks[3], { ref: 'A1', value: 'expense' });
    assert.strictEqual(MOVE_IN_VIEW.plan, null);
    assert.deepStrictEqual(steps, ['preview']);
    assert.strictEqual(b.miClassValue(row), 'expense');
    assert.deepStrictEqual(b.miClassAnswers(), [{ line: 3, ref: 'A1', action: 'group', value: 'expense' }]);
    const cell = b.miActionColumn().cell({ line: 7, action: 'add', data: {} });
    assert.ok(cell.includes('class="step green"') && cell.includes('data-testid="mi-act-7"') && cell.includes('>Will add<'));
    MOVE_IN_VIEW.f = { kind: 'proof_trial_balance' };
    assert.ok(b.miActionColumn().cell({ line: 7, action: 'add', data: {} }).includes('>Will compare<'));
  });
  await say('cap-move-in-skipped: Held or Skipped chip, the four columns, and the proof of a journals move-in in words and Dr/Cr', () => {
    const b = load('cap-move-in-skipped', {
      txn: (one, many, n, v) => (n === 1 ? one : many).replace('{count}', n).replace('{match}', v && v.match),
      bkDrCr: (m) => (m < 0 ? 'Cr ' + (-m / 100).toFixed(2) : 'Dr ' + (m / 100).toFixed(2)), bkCur: () => 'AUD'
    });
    const state = b.miSkippedStateColumn();
    assert.ok(state.cell({ line: 4, code: 'HELD_X' }).includes('step amber') && state.cell({ line: 4, code: 'HELD_X' }).includes('>Held<'));
    assert.ok(state.cell({ line: 5 }).includes('>Skipped<') && !state.cell({ line: 5 }).includes('amber'));
    const cols = b.miSkippedColumns();
    assert.deepStrictEqual(cols.map((c) => c.key), ['line', 'what', 'state', 'why']);
    assert.strictEqual(cols[0].cell({ line: 12 }), '12');
    assert.strictEqual(cols[1].cell({}), '');
    assert.strictEqual(cols[3].cell({ why: 'Duplicate' }), 'Duplicate');
    /* 57 compared, two differ = 55 match; one compared is the singular */
    assert.ok(b.miProofCountHTML({ compared: 57, differences: [{}, {}] }).includes('55 of 57 accounts match'));
    assert.ok(b.miProofCountHTML({ compared: 1, differences: [] }).includes('1 of 1 account matches'));
    assert.strictEqual(b.miProofCountHTML({}), '');
    assert.strictEqual(b.miProofHTML(null), '');
    const proof = b.miProofHTML({ compare: { state: 'explained', compared: 3, differences: [{}] } });
    assert.ok(proof.includes('every difference is explained') && proof.includes('data-state="explained"') && proof.includes('min-height:160px'));
    assert.ok(b.miProofHTML({ compare: { state: 'matched', compared: 3, differences: [] } }).includes('min-height:0px'));
    assert.ok(b.miProofHTML({ compare: { state: 'odd' } }).includes('The proof was read.'));
    const pc = b.miProofColumns(), row = { code: '1100', name: 'Bank', theirs_minor: 10000, ours_minor: 9000, difference_minor: -1000, explained_by: 'suspense' };
    assert.deepStrictEqual(pc.map((c) => c.cell(row)), ['1100 Bank', 'Dr 100.00', 'Dr 90.00', 'Cr 10.00', 'Sits in Suspense until the rest arrives.']);
    assert.strictEqual(pc[4].cell({ explained_by: 'unknown' }), '');
  });

  /* ───────── finance ───────── */
  await say('cap-finance-pay-held: a supplier\'s held bills — read from the open bills the server lists, shown with Release, and the two doors on a bill', async () => {
    const PAYABLES_TAB = { held: {}, cur: 'AUD', api: { n: 0, refresh() { this.n++; } } };
    const calls = [];
    let loaded = null;
    const rows = { p1: { name: 'Sri Ganesh', payable: { bills: [{ ref: 'A' }, { ref: 'B', open: 5 }] } } };
    const out = { textContent: '' };
    const b = load('cap-finance-pay-held', {
      PAYABLES_TAB, FP_HELD_WORD: 'Held by you', bkDate: (d) => 'D ' + d, bkMoney: money, bkCur: () => 'AUD',
      CBList: { nextRow: (cells) => '<row>' + cells.join('|') + '</row>' },
      fpRow: (pid) => rows[pid], bkPartyLabel: (pid, name) => name || pid, bkWhy: (e, dflt) => dflt, fpLoad: (flag) => { loaded = flag; },
      document: { getElementById: (id) => (id === 'fp_out' ? out : null) },
      api: async (name, opts) => { calls.push([name, opts.body]); return { proposal: [{ against_ref: 'a', disputed: true, open_minor: 500 }, { against_ref: 'b', disputed: false, open_minor: 900 }, { against_ref: 'c', disputed: true, open_minor: 0 }] }; }
    });
    const acts = b.fpBillActs({ party_id: 'p"1' }, { ref: 'R1' });
    assert.ok(acts.includes('data-testid="fp-hold-R1"') && acts.includes('data-pid="p&quot;1"') && acts.includes('>Hold this bill<') && acts.includes('>Note a difference<'));
    const lineHTML = (k, w) => '[' + k + ':' + w + ']';
    const row = b.fpHeldRow('p1', { against_ref: 'B9', bill_no: 'INV-9', open_minor: 25050 }, lineHTML);
    assert.ok(row.includes('INV-9') && row.includes('AUD 250.50') && row.includes('[held:Held by you]') && row.includes('data-testid="fp-release-B9"'));
    assert.ok(b.fpHeldRow('p1', { against_ref: 'B9', due_date: '2026-12-01', open_minor: 100 }, lineHTML).includes('D 2026-12-01'));
    const section = (w) => '<h>' + w + '</h>';
    assert.strictEqual(b.fpHeldHTML({ party_id: 'p1', disputed_minor: 0 }, section, lineHTML), '');
    PAYABLES_TAB.held.p1 = { bills: [] };
    assert.ok(b.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, section, lineHTML).includes('Nothing is held'));
    PAYABLES_TAB.held.p1 = { bills: [], error: 'Could not read' };
    assert.ok(b.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, section, lineHTML).includes('Could not read'));
    PAYABLES_TAB.held.p1 = { bills: [{ against_ref: 'B9', bill_no: 'INV-9', open_minor: 25050 }] };
    assert.ok(b.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, section, lineHTML).includes('fp-release-B9'));
    /* the one read: only a disputed bill with something open stays; the list paints again */
    await b.fpHeldRead('p2');
    assert.deepStrictEqual(PAYABLES_TAB.held.p2.bills.map((x) => x.against_ref), ['a']);
    assert.strictEqual(calls[0][0], 'booksPayPreview');
    assert.deepStrictEqual([calls[0][1].party_id, calls[0][1].direction, calls[0][1].amount_minor, calls[0][1].allocate], ['p2', 'out', 1, 'none']);
    assert.strictEqual(PAYABLES_TAB.api.n, 1);
    const sad = load('cap-finance-pay-held', { PAYABLES_TAB: { held: {}, cur: 'AUD', api: null }, bkWhy: (e, d) => d, api: async () => { throw new Error('down'); } });
    await sad.fpHeldRead('p3');
    assert.strictEqual(sad.get('PAYABLES_TAB').held.p3.error, 'Could not read the held bills');
    assert.strictEqual(b.fpWho('p1'), 'Sri Ganesh');
    assert.strictEqual(b.fpBill('p1', 'B').open, 5);
    assert.strictEqual(b.fpBill('p1', 'Z'), null);
    assert.strictEqual(b.fpBill('nobody', 'A'), null);
    /* after a hold or release: the server's own word, the held cache forgotten, the list read again */
    b.fpHoldDone('p1', { words: 'Held. Payables leave it out.' });
    assert.strictEqual(out.textContent, 'Held. Payables leave it out.');
    assert.deepStrictEqual([PAYABLES_TAB.held, loaded], [{}, true]);
    b.fpHoldDone('p1', null);
    assert.strictEqual(out.textContent, 'Done');
  });

  /* ───────── CRM ───────── */
  await say('cap-crm-groups-send: the shop\'s words for each refusal, who was left out, and the one-line outcome of a send', () => {
    const els = { crm_send_text: { value: '  Hello  ' } };
    const b = load('cap-crm-groups-send', {
      GROUPS: { channel: 'whatsapp', purpose: 'offer' }, document: { getElementById: (id) => els[id] || null },
      crmReachWords: (o) => ({ may: o.may + ' may be sent', not: o.not ? o.not + ' left out' : '' }),
      outsideReason: () => '', txn: (one, many, n) => (n === 1 ? one : many)
    });
    assert.strictEqual(b.crmSendCodeWord('OVERDUE', false), 'has a late invoice');
    assert.strictEqual(b.crmSendCodeWord('OVERDUE', true), 'Has a late invoice');
    assert.strictEqual(b.crmSendCodeWord('OTHER', true), '');
    assert.strictEqual(b.crmSendServerWords({ data: { why: 'Because', message: 'M' } }), 'Because');
    assert.strictEqual(b.crmSendServerWords({ data: { message: 'M' } }), 'M');
    assert.strictEqual(b.crmSendServerWords(null), '');
    assert.strictEqual(b.crmSendCodeWords('NO_TEXT'), 'Write the message.');
    assert.strictEqual(b.crmSendCodeWords('TOO_LONG'), 'Keep the message under 1000 characters.');
    assert.strictEqual(b.crmSendCodeWords('CHANNEL_NOT_SENDABLE'), 'Only WhatsApp can be sent from here today.');
    assert.strictEqual(b.crmSendCodeWords('X'), '');
    assert.strictEqual(b.crmSendWords({ status: 403, data: {} }), 'Your login can only view.');
    assert.strictEqual(b.crmSendWords({ status: 400, data: { code: 'TOO_MANY' } }), 'Send to at most 100 at a time. Make a smaller group.');
    assert.strictEqual(b.crmSendWords({ status: 400, data: { code: 'TOO_MANY', why: 'Max 100' } }), 'Max 100');
    assert.strictEqual(b.crmSendWords({ status: 400, data: { code: 'NO_TEXT' } }), 'Write the message.');
    assert.strictEqual(b.crmSendWords({ status: 500 }), "Couldn't send. Try again.");
    /* the body: the message trimmed, the ticked overdue customers, dry only when asked */
    b.SEND.chosen = ['c1', 'c2'];
    assert.deepStrictEqual(b.crmSendBody(true), { channel: 'whatsapp', purpose: 'offer', text: 'Hello', dry: true, include_overdue_ids: ['c1', 'c2'] });
    assert.strictEqual(b.crmSendBody(false).dry, false);
    /* six left out: five shown and a dots line */
    const six = Array.from({ length: 6 }, (_, i) => ({ name: 'N' + i, why: 'no consent' }));
    const refused = b.crmSendRefusedHtml(six);
    assert.strictEqual((refused.match(/ — no consent/g) || []).length, 5);
    assert.ok(refused.endsWith('<br>…</div>'));
    assert.strictEqual(b.crmSendRefusedHtml([]), '');
    assert.strictEqual(b.crmChannelsHref(), '/settings.html#/connectors');
    const withHome = load('cap-crm-groups-send', { CB_HOMES: { integrations: '/settings.html#/x' } });
    assert.strictEqual(withHome.crmChannelsHref(), '/settings.html#/x');
    /* three sent, one failed, three not asked (2 + 1) */
    assert.strictEqual(b.crmSendDoneLine({ sent_n: 3, sent: [{ status: 'sent' }, { status: 'sent' }, { status: 'sent' }, { status: 'failed' }], refused_by: [{ n: 2 }, { n: 1 }] }), '3 sent · 1 not sent · 3 not asked — no consent or a late invoice');
    assert.strictEqual(b.crmSendDoneLine({ sent_n: 0 }), '0 sent');
    const nine = Array.from({ length: 9 }, (_, i) => ({ name: 'P' + i, status: 'sent' }));
    nine[1].reason = 'blocked';
    const lines = b.crmSendLinesHtml(nine);
    assert.strictEqual((lines.match(/ — sent/g) || []).length, 8);
    assert.ok(lines.includes('P1 — sent: blocked') && lines.includes('<br>…'));
    assert.strictEqual(b.crmSendLinesHtml([]), '');
    /* the dry answer: the count, who is left out, Send greyed when nobody may be sent */
    const node = { innerHTML: '' }, go = {};
    b.crmSendDryShown({ may: 3, refused_n: 1, refused: [{ name: 'Ravi', why: 'no consent' }] }, node, go);
    assert.ok(node.innerHTML.includes('3 may be sent') && node.innerHTML.includes('1 left out') && node.innerHTML.includes('Ravi — no consent'));
    assert.deepStrictEqual([go.disabled, go.textContent], [false, 'Send to 3']);
    b.crmSendDryShown({ may: 0 }, node, go);
    assert.deepStrictEqual([go.disabled, go.title, go.textContent], [true, 'Nobody may be sent this', 'Send']);
  });

  console.log(failed ? failed + ' FAILED' : 'all ok');
  process.exit(failed ? 1 : 0);
})();
