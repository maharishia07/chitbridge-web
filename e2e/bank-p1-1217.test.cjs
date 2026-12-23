'use strict';
// @type: unit
/**
 * bank-p1-1217.test.cjs - bank P1 (17 Dec 2026, walk bank-show-1217 on sit-au): a guess carries the tax kind of the SAME past answer; the rule-check dialog has a way forward; the tab word is no icon name.
 * OWNS      (1) HAND EXPECTATION on the REAL engines (AU pack): a made-up GST-registered shop, cash basis. Statement 1 was answered with tax kinds, so its entries carry a GST line: CITY FUEL x2 (ledger 6350, 10%),
 *               BLUE ROOF CLEANING x2 (6420, 10%), WATER RATES x2 (6500, no GST line recorded). Statement 2 has 5 lines: CITY FUEL 4420 A$88.00 (over the A$82.50 tax-invoice line), CITY FUEL 4421 A$44.00,
 *               BLUE ROOF CLEANING 91 A$66.00, WATER RATES 4 A$120.00, UNKNOWN CAFE A$12.00.  HAND: 3 lines guessed WITH their tax kind (taxable, GST 800 + 400 + 600 minor, invoice held) = Guessed tab 3; Needs you 2
 *               (WATER RATES: ledger known, kind never recorded, so asked; UNKNOWN CAFE: no rule). BEFORE the fix the same statement guessed 0 (every line waited for its tax kind).
 *           (2) the rule row is ONE reader: the kind comes from the api row's tax_rate through the engine's own kind list, never from the ledger's name; entries that disagree or carry no tax line give no kind
 *           (3) the rule-check dialog ("Your rule does not fully fit this line") draws Use it anyway / Change / Back; Use it anyway answers with the rule's own ledger AND tax kind; Change opens the account boxes; Back folds
 *           (4) the Statements tab word: the "next" mark is a labelled pill AFTER the tab words, and no bare lowercase <i>word</i> label is drawn on the Bank page files (an icon name read as text)
 * CALLED BY ci.yml (the unit checks): node e2e/bank-p1-1217.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
const src = (rel) => fs.readFileSync(pub(rel), 'utf8');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;

/* the real engines, loaded as a page loads them (the tax bundle sets CBRegulation; bank-entry is a bundle too) */
{
  const sandbox = { console }; sandbox.window = sandbox; vm.createContext(sandbox);
  vm.runInContext(src('engine/tax.js'), sandbox); globalThis.CBRegulation = sandbox.CBRegulation;
  ['units', 'money', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting-depreciation', 'posting'].forEach((name) => vm.runInContext(src('engine/' + name + '.js'), sandbox)); /* the page's own order (accounts.html): the composed entry is what makes a line stand open */
  globalThis.CBPosting = sandbox.CBPosting;
  vm.runInContext(src('engine/bank-entry.js'), sandbox); globalThis.CBBankEntryRated = sandbox.CBBankEntryRated; globalThis.CBBankEntryTakings = sandbox.CBBankEntryTakings; globalThis.CBBankEntry = sandbox.CBBankEntry || require(pub('engine/bank-entry.js'));
}
const BR = require(pub('engine/bank-recon.js')), A = require(pub('app/bank-answers.js')), L = require(pub('app/bank-preview-line.js')), T = require(pub('app/bank-guess-tiers.js'));
const phrase = (text) => BR.phrase(text); /* the engine's ONE payee key (keyOf, v1.158.0), never a second copy */
const pack = globalThis.CBRegulation.resolve({ country: 'AU' });
const kinds = globalThis.CBBankEntry.taxKinds(pack, '2026-12-10');
const kindOf = (rate) => { const hit = kinds.filter((one) => Number(one.rate) === Number(rate)); return hit.length === 1 ? hit[0].id : ''; };

/* 1 - the hand expectation: what the books hold after statement 1 (the api rows), then statement 2 on the real engine */
const row = (narration, code, name, rate, n) => ({ narration, account_code: code, account_name: name, side: 'out', source: 'bank_line', tax_rate: rate, n, last_date: '2026-11-20' });
const classes = pack.expense_classes.map((one) => one.role || one.code); /* the pack's own expense classes (the shop's own ledgers post through the same path): the first three stand in for fuel, cleaning and rates */
const rows = [row('CITY FUEL 4411', classes[0], 'Fuel and oils', 10, 2), row('BLUE ROOF CLEANING 88', classes[1], 'Cleaning', 10, 2), row('WATER RATES 3', classes[2], 'Rates', null, 2)];
const rules = A.bkaRulesOf(rows, phrase, kindOf);
const ruleOf = (words) => rules.filter((one) => one.has === words)[0];
assert.strictEqual(ruleOf('CITY FUEL').event.tax_kind, 'taxable', 'the rule carries the SAME answer\'s tax kind');
assert.strictEqual(ruleOf('CITY FUEL').tax_invoice, 'held');
assert.strictEqual(ruleOf('BLUE ROOF').event.tax_kind, 'taxable');
assert.ok(ruleOf('WATER RATES') && !('tax_kind' in ruleOf('WATER RATES').event) && !ruleOf('WATER RATES').tax_invoice, 'no GST line recorded: the ledger is guessed, the kind is asked');
ok('the rule rows: fuel and cleaning carry taxable + invoice held from their own entries; water rates carries the ledger only');

const lines = [
  { date: '2026-12-03', narration: 'CITY FUEL 4420', debit_minor: 8800, credit_minor: 0 },
  { date: '2026-12-04', narration: 'CITY FUEL 4421', debit_minor: 4400, credit_minor: 0 },
  { date: '2026-12-05', narration: 'BLUE ROOF CLEANING 91', debit_minor: 6600, credit_minor: 0 },
  { date: '2026-12-06', narration: 'WATER RATES 4', debit_minor: 12000, credit_minor: 0 },
  { date: '2026-12-07', narration: 'UNKNOWN CAFE', debit_minor: 1200, credit_minor: 0 }
];
/** the line the way the page reads it: the engine's proposal (the rule's invoice word applied by the one helper), then the blockers the controller would hold on it */
function itemOf(line, learned) {
  const opts = { country: 'AU', parties: [], gst_basis: 'cash', learned, input_credit: true };
  const proposal = L.withRuleInvoice(BR.suggest(line, opts), BR, line, opts, undefined);
  if (proposal && proposal.event && !proposal.needs && proposal.event.type === 'expense' && !proposal.tax) proposal.needs = 'tax_kind'; /* bank-preview.js heldNeedOf_ for a shop that SAID it is registered (opts.taxRegistered === true): a cost with no tax is asked its kind */
  const ready = !!(proposal && proposal.event && proposal.entry && !proposal.needs);
  const blockers = !proposal || !proposal.event ? ['no_entry'] : (proposal.needs ? [proposal.needs] : []).concat(proposal.basis === 'words' || proposal.confidence === 'low' ? ['needs_tick'] : []);
  return { proposal, item: { key: line.narration, line, state: ready || proposal.event ? 'proposed' : 'needs_you', entry: proposal && proposal.entry, needs: proposal && proposal.needs, blockers, event: proposal && proposal.event, tax: proposal && proposal.tax } };
}
const countsOf = (learned) => {
  const items = lines.map((line) => itemOf(line, learned).item);
  return { items, counts: T.bgtCountsOf(T.bgtGroupsOf(items, {}, phrase, () => false, null)) };
};
const now = countsOf(rules);
const seen = JSON.stringify(now.items.map((one) => [one.key, one.state, one.needs, one.blockers, one.event && one.event.tax_kind, one.tax && one.tax.kind, !!one.entry, (itemOf(lines.filter((l) => l.narration === one.key)[0], rules).proposal || {}).refused, typeof globalThis.CBPosting]));
assert.strictEqual(now.counts.guessed, 3, 'HAND: 3 guessed with their tax kind: ' + seen);
assert.strictEqual(now.counts.needs, 2, 'HAND: 2 need the owner');
const fuel = now.items.filter((one) => one.key === 'CITY FUEL 4420')[0];
assert.strictEqual(fuel.tax.kind, 'taxable'); assert.strictEqual(fuel.tax.tax_minor, 800); assert.strictEqual(fuel.tax.invoice_answer, 'not_asked'); /* FW5-02: the rule built the credit line (800), but nobody was asked on THIS purchase: not_asked, never held */
assert.strictEqual(now.items.filter((one) => one.key === 'CITY FUEL 4421')[0].tax.tax_minor, 400);
assert.strictEqual(now.items.filter((one) => one.key === 'BLUE ROOF CLEANING 91')[0].tax.tax_minor, 600);
assert.strictEqual(now.items.filter((one) => one.key === 'WATER RATES 4')[0].needs, 'tax_kind', 'the kind never recorded is asked, never guessed from the ledger name');
ok('HAND vs ACTUAL on the real AU engine: guessed 3 (GST 800 + 400 + 600 minor, invoice held), needs you 2');
const before = countsOf(A.bkaRulesOf(rows, phrase)); /* the old reader: no kind handed in */
assert.strictEqual(before.counts.guessed, 0, 'BEFORE the fix every guess waited for its tax kind');
ok('the old rule row (ledger only) leaves the Guessed tab at 0 on the same statement: the test fails when the fix is undone');

/* 2 - one reader of the kind: disagreeing or untaxed entries give none; a rate no kind names gives none */
const mixed = A.bkaRulesOf([row('CITY FUEL 1', '6350', 'Fuel', 10, 2), row('CITY FUEL 2', '6350', 'Fuel', null, 2)], phrase, kindOf);
assert.ok(mixed.length === 1 && !('tax_kind' in mixed[0].event), '50% taxed, 50% not: no kind, the line is asked');
const odd = A.bkaRulesOf([row('CITY FUEL 1', '6350', 'Fuel', 7, 4)], phrase, kindOf);
assert.ok(odd.length === 1 && !('tax_kind' in odd[0].event), 'a rate no kind of the pack has: no kind');
const named = A.bkaRulesOf([row('CITY FUEL 1', '6350', 'Fuel', 10, 4)], phrase, () => 'gst_free');
assert.strictEqual(named[0].event.tax_kind, 'gst_free', 'the kind is whatever the pack list says for the rate, nothing in the reader names a kind');
assert.ok(!/tax_kind\s*[:=]\s*'(taxable|gst_free|input_taxed)'/.test(src('app/bank-answers.js')), 'no kind literal in the reader');
ok('one reader: the kind comes from tax_rate through the engine list; no share, no rate or no kind means none; no kind literal');

/* 3 - the rule-check dialog */
globalThis.esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
globalThis.CBBankPreview = { looksLike: () => '', sentenceOf: () => '', dateText: (d) => d, oldestDueFirst: (list) => list, invoiceLead: () => '', stepOneWords: () => 'Pick one. Nothing is chosen for you.', taxKindField: () => '', NEEDS_WORDS: { rule_check: 'Your rule does not fully fit this line', needs_tick: 'Needs your tick' }, STATE_WORDS: {}, asWritten: () => '' };
require(pub('app/bank-preview-ui-parts.js'));
const UI = require(pub('app/bank-preview-ui.js'));
function dialog(event, what) {
  const item = { what, key: 'r1', state: 'proposed', ready: false, needs: undefined, blockers: ['needs_tick', 'rule_check'], entry: { lines: [] }, event, why: 'Narration has "CITY FUEL", like what you taught - but only part of this line is what you taught', line: { narration: 'CITY FUEL 4420 BP', debit_minor: 8800, credit_minor: 0, date: '2026-12-03' } };
  const told = [], handlers = {};
  const controller = { view: () => ({ items: [item], results: {} }), resolveLine: (key, answers) => { told.push([key, answers]); return { ok: true }; }, answered: () => false };
  const host = { innerHTML: '', addEventListener: (type, fn) => (handlers[type] = fn), querySelectorAll: () => [] };
  const mounted = UI.mount({ host, controller: () => controller, currency: 'AUD', country: 'AU', amountText: (m) => 'A$' + m, say: () => {}, changed: () => {} });
  const press = (act) => handlers.click({ target: { closest: () => ({ getAttribute: (n) => (n === 'data-act' ? act : n === 'data-key' ? 'r1' : null) }) } });
  return { told, press, html: () => mounted.panel(item, undefined) };
}
{
  const d = dialog({ type: 'expense', class: '6350', tax_kind: 'taxable', paid_from: 'bank' });
  const html = d.html();
  assert.ok(/data-testid="bd-rule-check"/.test(html) && /Your rule does not fully fit this line/.test(html), 'the sentence is there');
  ['bd-rule-use', 'bd-rule-change', 'bd-rule-back'].forEach((id) => assert.ok(html.includes('data-testid="' + id + '"'), id + ' is a button of the dialog'));
  assert.ok(/Use it anyway/.test(html) && />Change</.test(html) && />Back</.test(html));
  d.press('ruleuse');
  assert.deepStrictEqual(d.told, [['r1', { account: '6350', tax_kind: 'taxable' }]], 'Use it anyway answers with the rule\'s own ledger AND tax kind');
  d.press('rulechange');
  const changing = d.html();
  assert.ok(/data-act="useacct"/.test(changing) && /data-act="taxkind"/.test(changing), 'Change opens the account and tax kind boxes on the proposed line');
  d.press('ruleback');
  assert.ok(!/data-act="useacct"/.test(d.html()) && /bd-rule-use/.test(d.html()), 'Back leaves Change and shows the three ways again');
  ok('the rule-check dialog: Use it anyway answers with the rule\'s ledger and kind, Change opens the boxes, Back returns');
  const bare = dialog({ type: 'expense', class: '6350', paid_from: 'bank' });
  assert.ok(/data-act="taxuse"/.test(bare.html()) && !/data-testid="bd-rule-use"/.test(bare.html()), 'a rule with no kind asks the kind beside it (Use this) instead of a dead Use it anyway');
  ok('a rule with no tax kind offers the kind box with its own Use this, never a dead end');
  /* row 21 (18 Dec): card takings paid to the bank (contra, no ledger of its own, no tax): no tax box, and Use it anyway answers as what the words said */
  const card = dialog({ type: 'contra', to: 'bank' }, { kind: 'card_settlement' });
  assert.ok(!/data-act="taxuse"/.test(card.html()) && /data-testid="bd-rule-use"/.test(card.html()), 'a card-takings line is not asked a tax kind');
  card.press('ruleuse');
  assert.deepStrictEqual(card.told, [['r1', { kind: 'card_settlement' }]], 'Use it anyway answers the card line as card takings');
  ok('row 21: the rule-check dialog on a card-takings line has a working Use it anyway and asks no tax kind');
}
const plain = (() => { const html = UI.mount({ host: { innerHTML: '', addEventListener() {}, querySelectorAll: () => [] }, controller: () => ({ view: () => ({ items: [], results: {} }), answered: () => false }), currency: 'AUD', country: 'AU', amountText: String, say() {}, changed() {} }); return html.panel({ key: 'p', state: 'proposed', blockers: ['needs_tick'], entry: { lines: [] }, event: { type: 'expense', class: '6350' }, line: { narration: 'X', debit_minor: 1, credit_minor: 0, date: '2026-12-03' } }, undefined); })();
assert.ok(!/bd-rule-check/.test(plain), 'a line with no rule check draws no rule-check box');
ok('a line with only the tick draws no rule-check box');

/* 4 - the tab word */
const tabs = src('app/bank-hub-tabs.js');
assert.ok(/bht-next/.test(tabs) && !/'<i>'\s*\+\s*bkstE\(tx\('next'\)\)/.test(tabs), 'the next mark is a pill, not a bare <i>next</i>');
const mark = tabs.indexOf('bhtNextMark()', tabs.indexOf('function bhtTabsHtml'));
assert.ok(mark > tabs.indexOf('bkstE(tx(one[1]) + count)'), 'the mark comes AFTER the tab words');
const bad = [];
fs.readdirSync(pub('app')).filter((name) => /^(bank-|cap-bank)/.test(name) && /\.js$/.test(name)).forEach((name) => {
  const text = src('app/' + name);
  (text.match(/<i>\s*(?:'\s*\+\s*)?(?:bkstE\(|bkbE\()?(?:tx\()?'?[a-z_]+'?\)*\s*(?:\+\s*')?<\/i>|<i>[a-z_]+<\/i>/g) || []).forEach((hit) => bad.push(name + ': ' + hit));
});
assert.deepStrictEqual(bad, [], 'a bare lowercase <i>word</i> on the Bank page reads as an icon name: use a labelled pill');
ok('the Bank page draws no bare <i>word</i> label (the tab pill is labelled)');

/* 5 - Undo line, then add it again: the api posts a fresh entry under the SAME reference (b947); a reply that still says "reversed" (before b947 has run) is never "added" */
{
  const POST = require(pub('app/cap-bank-post.js'));
  const REF = 'bank:0123456789abcdef01234567-5';
  assert.strictEqual(typeof POST.derivedRef, 'undefined', 'no derived reference: the line keeps its own');
  assert.ok(!fs.existsSync(pub('app/bank-post-again.js')), 'no second poster');
  const sent = [];
  const apiOf = (answers) => async (name, opts) => { sent.push(opts.body.client_ref); return answers.shift(); };
  const item = { ref: REF, event: { type: 'expense', class: '6350', date: '2026-11-04', amount: 50, narration: 'CITY FUEL', paid_from: 'bank' }, line: { debit_minor: 5500, credit_minor: 0, date: '2026-11-04' }, tax: { tax_minor: 500, direction: 'input', credit: true } };
  const reply = async (answers) => POST.adapter({ api: apiOf(answers), who: { role: 'owner' }, modeOf: (b) => b })(item);
  return (async () => {
    let said = await reply([{ ok: true, entry_no: 'MJ/9', posting_date: '2026-11-04' }]);
    assert.deepStrictEqual(sent, [REF], 'ONE send, under the line\'s own reference');
    assert.ok(said.ok && !said.duplicate && said.entry_no === 'MJ/9', 'the fresh entry the api posted is the line\'s entry');
    said = await reply([{ ok: true, duplicate: true, reversed: true, entry_no: 'MJ/7', reversal_entry_no: 'MJ/8' }]);
    assert.strictEqual(said.ok, false, 'a reply that still says reversed is never said to be added');
    assert.ok(/Day book/.test(said.why), 'and says what to do in words');
    said = await reply([{ ok: true, duplicate: true, entry_no: 'MJ/7', note: 'Entry MJ/7 was posted under this reference and has since been reversed (MJ/8). The reference cannot post again.' }]);
    assert.strictEqual(said.ok, false, 'POST /events passes the note only: that reads as reversed too');
    ok('Undo line then re-add: one reference, the fresh entry is added; a reversed reply is never "added"');
    console.log(ran + ' passed');
  })();
}
