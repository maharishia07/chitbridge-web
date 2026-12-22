/* bank-answers-tiers-load-1222.test.cjs — T1: the Bank page's guess tiers and past-answer rules (bank-guess-tiers.js, bank-answers.js), LOADED and CALLED (22 Dec 2026, cov-08-1222)
 * OWNS      public/app/bank-guess-tiers.js: which tier a line is in (done, sure, likely, needs), its side and ledger and reason, the groups and counts, the "later" set kept in storage;
 *           public/app/bank-answers.js: the event of a rule, the groups of past answers, the leader (80 percent share), the tax rate and kind, the rules from the books, the read.
 *           Each loads in a vm under its REAL absolute file name (the run recorder credits a vm-loaded script only under an absolute path) and is used through its exports; every answer is worked by hand.
 * CALLED BY the web CI run (node tests/bank-answers-tiers-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: a fake storage, a recorded api, small stubs for the page's helpers. Not done here (inline in a .html): nothing.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);

function load(file, extra) {
  const log = { quiet: [], api: [] };
  const box = Object.assign({ console, tx: (s) => s, bkQuiet: (k, e) => log.quiet.push([k, e && e.message]), EP: {}, module: { exports: {} } }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log, ex: box.module.exports };
}
const low = (s) => String(s || '').toLowerCase();

(async () => {
  await say('bgtTierOf: nothing is needs; booked, posted or skipped is done; a sure line is sure; an untouched proposal that only awaits a tick is likely; everything else needs you', async () => {
    const { ex } = load('bank-guess-tiers.js');
    const open = (over) => Object.assign({ state: 'proposed', entry: {}, blockers: ['needs_tick'] }, over || {});
    assert.strictEqual(ex.bgtTierOf(null), 'needs');
    assert.strictEqual(ex.bgtTierOf({ state: 'in_books' }), 'done');
    assert.strictEqual(ex.bgtTierOf(open(), { ok: true }), 'done');
    assert.strictEqual(ex.bgtTierOf(open(), undefined, undefined, () => true), 'done');
    assert.strictEqual(ex.bgtTierOf(open(), undefined, () => true), 'sure');
    assert.strictEqual(ex.bgtTierOf(open()), 'likely');
    assert.strictEqual(ex.bgtTierOf(open({ blockers: [] })), 'likely');
    assert.strictEqual(ex.bgtTierOf(open({ blockers: undefined })), 'likely');
    assert.strictEqual(ex.bgtTierOf(open({ blockers: ['needs_tick', 'no_party'] })), 'needs');
    assert.strictEqual(ex.bgtTierOf(open({ closed: true })), 'needs');
    assert.strictEqual(ex.bgtTierOf(open({ moveTo: 'x' })), 'needs');
    assert.strictEqual(ex.bgtTierOf(open({ needs: 'a party' })), 'needs');
    assert.strictEqual(ex.bgtTierOf(open({ entry: null })), 'needs');
    assert.strictEqual(ex.bgtTierOf(open({ state: 'held' })), 'needs');
    assert.strictEqual(ex.bgtTierOf(open(), { ok: false }), 'needs');
  });

  await say('side, ledger and reason of a line: money out when a debit stands, the class or the party, the narration before the why', async () => {
    const { ex } = load('bank-guess-tiers.js');
    assert.strictEqual(ex.bgtSideOf({ line: { debit_minor: 5 } }), 'out');
    assert.strictEqual(ex.bgtSideOf({ line: { debit_minor: 0, credit_minor: 5 } }), 'in');
    assert.strictEqual(ex.bgtSideOf({}), 'in');
    assert.strictEqual(ex.bgtLedgerOf({ event: { class: 'Rent', party: 'p1' } }), 'Rent');
    assert.strictEqual(ex.bgtLedgerOf({ event: { party: 'p1' } }), 'party:p1');
    assert.strictEqual(ex.bgtLedgerOf({ event: {} }), '');
    assert.strictEqual(ex.bgtLedgerOf({}), '');
    assert.strictEqual(ex.bgtReasonOf({ source: { narration: 'From your books' }, why: 'x' }), 'From your books');
    assert.strictEqual(ex.bgtReasonOf({ source: {}, why: 'Because' }), 'Because');
    assert.strictEqual(ex.bgtReasonOf({}), '');
  });

  await say('bgtGroupsOf and bgtCountsOf: lines with the same tier, words, side and ledger share one group; needs and done groups carry no ledger; the counts add the lines', async () => {
    const { ex } = load('bank-guess-tiers.js');
    const likely = (key, text) => ({ key, state: 'proposed', entry: {}, blockers: [], line: { narration: text, credit_minor: 100 }, event: { class: 'Rent' } });
    const items = [
      { key: 'k1', state: 'in_books', line: { narration: 'PAID Rent', debit_minor: 5 }, event: { class: 'Rent' } },
      likely('k2', 'Rent'), likely('k3', 'RENT'), likely('k5', 'Fees'),
      { key: 'k4', state: 'proposed', line: { narration: 'Zed' }, event: { party: 'p1' } },
      { key: 'k6', state: 'proposed' },
    ];
    const groups = ex.bgtGroupsOf(items, { k5: { ok: true } }, low, (item) => item.key === 'k5' && false);
    same(groups.done.map((g) => [g.id, g.side, g.ledger, g.keys]), [['done|paid rent|out|', 'out', '', ['k1']], ['done|fees|in|', 'in', '', ['k5']]]);
    same(groups.likely.map((g) => [g.id, g.ledger, g.keys]), [['likely|rent|in|Rent', 'Rent', ['k2', 'k3']]]);
    same(groups.needs.map((g) => [g.id, g.phrase, g.keys]), [['needs|zed|in|', 'zed', ['k4']], ['needs||in|', '', ['k6']]]);
    same(groups.sure, []);
    assert.strictEqual(groups.likely[0].items.length, 2);
    same(ex.bgtCountsOf(groups), { sure: 0, likely: 2, guessed: 2, needs: 2, done: 2, all: 6 });
    same(ex.bgtGroupsOf(null, null, low), { sure: [], likely: [], needs: [], done: [] });
    const sure = ex.bgtGroupsOf([likely('s1', 'Rent')], {}, low, (item) => item.key === 's1');
    same(sure.sure.map((g) => g.id), ['sure|rent|in|Rent']);
  });

  await say('the "later" set: read from storage by place, flipped by line reference and written back; unreadable or unwritable storage is said quietly and the line stays where it was', async () => {
    const { ex, log } = load('bank-guess-tiers.js');
    const store = { data: {}, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = v; } };
    same(Array.from(ex.bgtLaterSet(store, 'main')), []);
    same(Array.from(ex.bgtLaterToggle(store, 'main', 'r1')), ['r1']);
    assert.strictEqual(store.data['cb.bank.later.main'], '["r1"]');
    same(Array.from(ex.bgtLaterToggle(store, 'main', 'r2')), ['r1', 'r2']);
    same(Array.from(ex.bgtLaterToggle(store, 'main', 'r1')), ['r2']);
    assert.strictEqual(store.data['cb.bank.later.main'], '["r2"]');
    same(Array.from(ex.bgtLaterSet(store, 'other')), []);
    store.data['cb.bank.later.bad'] = '{not json';
    same(Array.from(ex.bgtLaterSet(store, 'bad')), []);
    same(log.quiet, [['bank-later-read', log.quiet[0][1]]]);
    const full = { getItem: () => null, setItem() { throw new Error('quota'); } };
    same(Array.from(ex.bgtLaterToggle(full, 'main', 'r9')), ['r9']);
    assert.strictEqual(log.quiet[1][0], 'bank-later-write');
    const bare = load('bank-guess-tiers.js', { bkQuiet: undefined });
    same(Array.from(bare.ex.bgtLaterSet({ getItem: () => 'x' }, 'p')), []);
  });

  const ROWS = [
    { narration: 'Rent Jan', side: 'out', account_code: '5100', account_name: 'Rent', n: 3, tax_rate: 10, source: 'history', last_date: '2026-01-05' },
    { narration: 'Rent Feb', side: 'out', account_code: '5100', account_name: 'Rent', n: 1, tax_rate: null, last_date: '2026-02-01' },
    { narration: 'Rent Mar', side: 'out', account_code: '5200', account_name: 'Other', n: 1, tax_rate: 0, last_date: '2026-03-01' },
    { narration: '', side: 'out', account_code: '9', n: 9 },
    { narration: 'Gift', side: 'in', account_code: '4100', account_name: 'Sales', n: 1, last_date: '2026-01-01' },
  ];
  const phrase = (text) => (/^Rent/.test(text) ? 'rent' : /^Gift/.test(text) ? 'gift' : '');

  await say('bkaEventOf, bkaGroupsOf, bkaLeaderOf and bkaRateOf: the event for each side, past answers grouped by words and side with counts, the 80 percent leader and the rate that earns a tax kind', async () => {
    const { ex, box } = load('bank-answers.js');
    assert.strictEqual(box.EP.booksBankAnswers.p, '/api/books/bank/answers');
    same([ex.BKA_MIN_N, ex.BKA_MIN_SHARE], [2, 0.8]);
    same(ex.bkaEventOf('out', '5100'), { type: 'expense', class: '5100', paid_from: 'bank' });
    same(ex.bkaEventOf('out', '5100', 'gst10'), { type: 'expense', class: '5100', paid_from: 'bank', tax_kind: 'gst10' });
    same(ex.bkaEventOf('in', '4100'), { type: 'other_income', class: '4100', into: 'bank' });
    const groups = ex.bkaGroupsOf(ROWS, phrase);
    same(groups.map((g) => [g.phrase, g.side, g.total]), [['rent', 'out', 5], ['gift', 'in', 1]]);
    same(groups[0].ledgers, { 5100: { n: 4, hist: 3, name: 'Rent', last: '2026-02-01', rates: { 10: 3, none: 1 } }, 5200: { n: 1, hist: 0, name: 'Other', last: '2026-03-01', rates: { 0: 1 } } });
    same(ex.bkaGroupsOf(null, phrase), []);
    const lead = ex.bkaLeaderOf(groups[0]);
    same([lead.code, lead.n, lead.name], ['5100', 4, 'Rent']);
    assert.strictEqual(ex.bkaLeaderOf({ total: 6, ledgers: { a: { n: 4 }, b: { n: 2 } } }), null);
    assert.strictEqual(ex.bkaLeaderOf({ total: 0, ledgers: {} }), null);
    assert.strictEqual(ex.bkaRateOf({ n: 4, rates: { 10: 3, none: 1 } }), null, '75 percent is not enough');
    assert.strictEqual(ex.bkaRateOf({ n: 4, rates: { 10: 4 } }), 10);
    assert.strictEqual(ex.bkaRateOf({ n: 5, rates: { 10: 4, none: 1 } }), 10, 'exactly 80 percent is enough');
    assert.strictEqual(ex.bkaRateOf({ n: 4, rates: { 0: 4 } }), null, 'a zero rate has no kind');
    assert.strictEqual(ex.bkaRateOf({ n: 4, rates: { none: 4 } }), null);
    assert.strictEqual(ex.bkaRateOf({ n: 4 }), null);
  });

  await say('bkaRuleOf and bkaRulesOf: a rule says how many of the entries were in that ledger (and from moved-in history, and the tax kind); only groups of two or more with a leader make a rule', async () => {
    const { ex, box } = load('bank-answers.js');
    const group = { phrase: 'rent water', side: 'out', total: 5 };
    const leader = { code: '5100', name: 'Rent', n: 4, hist: 1, last: '2026-02-01', rates: { 10: 4 } };
    const rule = box.bkaRuleOf(group, leader, () => 'gst10');
    same([rule.id, rule.has, rule.phrase, rule.side, rule.party, rule.party_name, rule.label], ['out:books:rent_water', 'rent water', 'rent water', 'out', null, null, 'Rent']);
    same(rule.event, { type: 'expense', class: '5100', paid_from: 'bank', tax_kind: 'gst10' });
    same(rule.source, { date: '2026-02-01', narration: 'your books: 4 of 5 entries with these words are in Rent (1 from your moved-in history), with the same tax kind', at: null, by: null });
    assert.strictEqual(rule.from_books, true);
    assert.strictEqual(rule.tax_invoice, 'held');
    const plain = box.bkaRuleOf({ phrase: 'gift', side: 'in', total: 2 }, { code: '4100', name: 'Sales', n: 2, hist: 0, last: '', rates: {} }, null);
    assert.strictEqual(plain.source.narration, 'your books: 2 of 2 entries with these words are in Sales');
    assert.strictEqual(plain.source.date, null);
    assert.strictEqual(plain.tax_invoice, undefined);
    same(plain.event, { type: 'other_income', class: '4100', into: 'bank' });
    const rules = ex.bkaRulesOf(ROWS, phrase, () => 'gst10');
    same(rules.map((r) => r.id), ['out:books:rent']);
    assert.strictEqual(rules[0].event.tax_kind, undefined, 'rate share 75 percent: no kind');
    same(ex.bkaRulesOf([{ narration: 'Rent', side: 'out', account_code: '5100', account_name: 'Rent', n: 1, last_date: 'x' }], phrase), []);
  });

  await say('bkaLoad: reads the past answers of the statement\'s account once; a failed read says so with the api\'s code and the page goes on without them', async () => {
    const page = (reply, fail, code) => {
      const p = load('bank-answers.js', { bkshStatementAccount: () => ({ code }), cbRefusalSaid: (f, d) => 'REF:' + d, api: async (k, o) => { p.log.api.push([k, o]); if (fail) throw fail; return reply; } });
      return p;
    };
    const ok = page({ answers: ROWS }, null, 'B1');
    assert.strictEqual(await ok.box.bkaLoad(), '');
    same(ok.log.api, [['booksBankAnswers', { query: { account: 'B1' } }]]);
    assert.strictEqual(ok.ex.BANK_ANSWERS.rows.B1.length, 5);
    await ok.box.bkaLoad();
    assert.strictEqual(ok.log.api.length, 1, 'read once per account');
    const none = page({ answers: ROWS }, null, '');
    assert.strictEqual(await none.box.bkaLoad(), '');
    assert.strictEqual(none.log.api.length, 0);
    const empty = page(null, null, 'B2');
    await empty.box.bkaLoad();
    same(empty.ex.BANK_ANSWERS.rows.B2, []);
    const bad = page(null, new Error('down'), 'B3');
    assert.strictEqual(await bad.box.bkaLoad(), 'REF:Past answers could not be read; guesses from them are off.');
    same(bad.ex.BANK_ANSWERS.rows.B3, []);
    same(bad.log.quiet, [['bank-answers', 'down']]);
    assert.strictEqual(await bad.box.bkaLoad(), 'REF:Past answers could not be read; guesses from them are off.', 'the sentence stays for the sheet');
  });

  await say('bkaKindOf and bkaRules: the tax kind whose rate matches exactly one kind in the country\'s pack; the rules of the statement\'s account from the books, none without rows or the reader', async () => {
    const kinds = [{ id: 'gst10', rate: 10 }, { id: 'gst5', rate: 5 }, { id: 'a', rate: 7 }, { id: 'b', rate: 7 }];
    const args = [];
    const p = load('bank-answers.js', {
      bkbCountry: () => 'AU', bkToday: () => '2026-03-01', bkshStatementAccount: () => ({ code: 'B1' }),
      CBRegulation: { resolve: (o) => ({ pack: o.country }) }, CBBankEntry: { taxKinds: (pack, day) => { args.push([pack.pack, day]); return kinds; } },
      CBBankRecon: { phrase },
    });
    assert.strictEqual(p.ex.bkaKindOf(10), 'gst10');
    assert.strictEqual(p.ex.bkaKindOf('5'), 'gst5');
    assert.strictEqual(p.ex.bkaKindOf(7), '', 'two kinds share the rate');
    assert.strictEqual(p.ex.bkaKindOf(3), '');
    same(args[0], ['AU', '2026-03-01']);
    assert.strictEqual(load('bank-answers.js', { bkbCountry: () => 'AU' }).ex.bkaKindOf(10), '');
    assert.strictEqual(load('bank-answers.js', { bkbCountry: () => 'AU', CBRegulation: { resolve: () => ({}) }, CBBankEntry: {} }).ex.bkaKindOf(10), '');
    p.ex.BANK_ANSWERS.rows.B1 = ROWS;
    same(p.box.bkaRules().map((r) => [r.id, r.event.tax_kind]), [['out:books:rent', undefined]]);
    p.ex.BANK_ANSWERS.rows.B1 = [];
    same(p.box.bkaRules(), []);
    const noReader = load('bank-answers.js', { bkshStatementAccount: () => ({ code: 'B1' }) });
    noReader.ex.BANK_ANSWERS.rows.B1 = ROWS;
    same(noReader.box.bkaRules(), []);
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
