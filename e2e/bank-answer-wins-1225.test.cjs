'use strict';
// @type: unit
/**
 * bank-answer-wins-1225.test.cjs - FIN-194: the person's answer decides the account and tax kind of a line, even when an older dated rule was kept for the payee (25 Dec, found on a box: Repairs chosen, Motor vehicle posted).
 * OWNS      the proof, with the web's adopted engines, that event, taught rule, body and confirm name the answer's account and tax kind; that a composed line naming another is held, never ready; that other answers pass.
 * CALLED BY ci.yml (the unit checks)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const WEB = path.join(__dirname, '..', 'public');
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.tx = (words) => words;
globalThis.esc = (value) => String(value == null ? '' : value);
const engine = (name) => vm.runInThisContext(fs.readFileSync(path.join(WEB, 'engine', name + '.js'), 'utf8'), { filename: name });
require(path.join(WEB, 'app/shop-time.js'));
['money', 'locale', 'govcontext', 'tax', 'profilemap', 'jurisdiction', 'chart', 'accounts-packs', 'posting-voucher', 'posting-bad-debt', 'posting-rcm-base', 'posting', 'bank-files', 'bank-json', 'bank-recon-match', 'bank-recon', 'bank-entry-takings', 'bank-entry-rated', 'bank-entry', 'bank-statement-check', 'bank-project', 'pack-kit', 'reg-au-movein', 'reg-au-adjust', 'reg-au-v104', 'reg-au-v105', 'reg-au-v106', 'reg-au-v107', 'reg-au-v108', 'reg-au-v109', 'reg-au-v1010', 'reg-au-movein2', 'reg-au-v1011', 'reg-au-v1012', 'reg-au-v1013', 'reg-au-v1014', 'reg-au-v1015', 'reg-au-v1016', 'reg-au-v1017', 'reg-au-v1018', 'reg-au-v1019', 'reg-au-v1020', 'reg-au-v1022', 'reg-au', 'regulation']
  .filter((name) => fs.existsSync(path.join(WEB, 'engine', name + '.js'))).forEach(engine);
globalThis.CBProfileMap = globalThis.CBProfileMap || require(path.join(WEB, 'engine/profilemap.js'));
globalThis.CBStatePick = require(path.join(WEB, 'app/state-pick.js'));
globalThis.CBBankWords = require(path.join(WEB, 'app/bank-words.js'));
globalThis.CBBankPreviewCheck = require(path.join(WEB, 'app/bank-preview-check.js'));
const Place = require(path.join(WEB, 'app/bank-place.js'));
const Line = require(path.join(WEB, 'app/bank-preview-line.js'));
const Preview = require(path.join(WEB, 'app/bank-preview.js'));
const Post = require(path.join(WEB, 'app/cap-bank-post.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const items = () => globalThis.CBBankEntry.whatIsThis({ country: 'AU' }).items;
const account = (words) => {
  const found = items().filter((item) => item.id === 'expense')[0].accounts.filter((one) => new RegExp(words, 'i').test(one.name))[0];
  assert.ok(found, 'the AU chart has ' + words);
  return found.role || found.code;
};
const text = ['Date,Description,Debit,Credit,Balance', '02/11/2026,PUMPHOUSE CARD PURCHASE,61.60,,', '03/11/2026,PUMPHOUSE CARD PURCHASE,44.00,,', '04/11/2026,KETTLE CO CARD PURCHASE,22.00,,'].join('\n');
const make = async (learned) => {
  const ctl = Preview.create({
    engine: { recon: globalThis.CBBankRecon, project: globalThis.CBBankProject, entry: globalThis.CBBankEntry, statementCheck: globalThis.CBBankStatementCheck },
    currency: 'AUD', statementCurrency: () => 'AUD', account: '1500', ledger: () => ({ lines: [], opening_minor: 0, posted_refs: [] }), post: async () => ({ ok: true }), paidSales: async () => [], lockedMonth: () => null,
    amountText: (value) => String(Preview.minorOf(value)), postable: Post.POSTABLE, typeOf: Post.typeOf, taxRegistered: true, place: Place.placeOf,
    suggestOpts: Object.assign({ country: 'AU', learned, parties: [], open_items: [], own_accounts: [], card_sales: [] }, Place.shopOpt()), parseOpts: { country: 'AU', currency: 'AUD' }
  });
  ctl.answer('gst_basis', 'cash');
  await ctl.load(text, 'a.csv');
  return ctl;
};
(async () => {
  const motor = account('motor'), repairs = account('repair');
  const plain = await make([]);
  const first = plain.view().items[0];
  /* the rule Accept keeps: dated */
  const kept = globalThis.CBBankRecon.learn(first.line, { event: { type: 'expense', class: motor, paid_from: 'bank', tax_kind: 'taxable' } }, { at: '2026-11-01T00:00:00.000Z', country: 'AU' });
  assert.ok(kept.ok, kept.why);
  const fresh = () => make([kept.rule]);
  let ctl = await fresh();
  const [one, two, other] = ctl.view().items.map((item) => item.key);
  const at = (key) => ctl.view().items.filter((item) => item.key === key)[0];
  assert.strictEqual(at(one).event.class, motor, 'the kept rule proposes before any answer');
  const otherBefore = JSON.stringify(at(other).event || null);
  ctl.resolveLine(one, { account: repairs, tax_kind: 'gst_free' });
  assert.strictEqual(at(one).event.class, repairs, 'the answer names the account');
  assert.strictEqual(at(one).tax.kind, 'gst_free', 'and the tax kind');
  assert.ok(!(at(one).tax && at(one).tax.tax_minor), 'no credit is claimed on a GST-free answer');
  assert.strictEqual(ctl.view().taught[one].event.class, repairs, 'what is kept is the answer');
  const bodyOf = async (item) => {
    let sent = null;
    await Post.adapter({ api: async (name, call) => { sent = sent || call; return { results: [] }; }, modeOf: (body) => body }).many([item]);
    return sent.body.events[0];
  };
  const posted = await bodyOf(at(one));
  assert.deepStrictEqual([posted.class, posted.input_tax_minor || 0], [repairs, 0], 'the body that is posted: ' + JSON.stringify(posted));
  assert.strictEqual(JSON.stringify(at(other).event || null), otherBefore, 'another payee is left as it was');
  assert.strictEqual(at(two).event.class, repairs, 'the other line of the payee is guessed from the newer word');
  assert.ok(!ctl.answered(two), 'and is still only a guess');
  ok('a single line: a dated kept rule does not beat the answer, account and tax kind');

  ctl = await fresh();
  ctl.resolveMany([one, two], { account: repairs, tax_kind: 'gst_free' }, true);
  assert.deepStrictEqual([at(one), at(two)].map((item) => [item.event.class, item.tax.kind, item.tax.tax_minor]), [[repairs, 'gst_free', 0], [repairs, 'gst_free', 0]]);
  assert.strictEqual(Object.keys(ctl.view().taught).filter((key) => ctl.view().taught[key]).length, 0, 'a part of a group teaches nothing');
  ok('the group door (resolveMany): every line composes the answer; a part teaches nothing');

  for (const [account_, kind] of [[repairs, 'taxable'], [motor, 'gst_free'], [repairs, 'gst_free']]) {
    ctl = await fresh();
    ctl.resolveMany([one, two], { account: account_, tax_kind: kind });
    assert.deepStrictEqual([at(one), at(two)].map((item) => [item.event.class, item.tax.kind, item.tax.tax_minor > 0]), [[account_, kind, kind === 'taxable'], [account_, kind, kind === 'taxable']], account_ + ' ' + kind);
  }
  ok('changed on a guess: the account only, the tax kind only, both');

  ctl = await fresh();
  const guessed = await bodyOf(at(one));
  assert.deepStrictEqual([guessed.class, guessed.input_tax_minor > 0], [motor, true], 'a guess left as it is posts unchanged: ' + JSON.stringify(guessed));
  ok('a guess left as it is posts as it was proposed');

  /* after "Forget" and a reload the guess comes back from the payee's booked lines: made here by the page's own bank-answers.js, its class the account CODE (an answer's is the role) */
  const answersOfBooks = require(path.join(WEB, 'app/bank-answers.js'));
  const motorCode = items().filter((item) => item.id === 'expense')[0].accounts.filter((entry) => (entry.role || entry.code) === motor)[0].code;
  const booked = [{ narration: 'PUMPHOUSE CARD PURCHASE', side: 'out', account_code: motorCode, account_name: 'Motor', n: 5, hist: 0, tax_rate: null, last: '2026-10-01' }];
  const fromBooks = answersOfBooks.bkaRulesOf(booked, globalThis.CBBankRecon.phrase, () => '');
  assert.strictEqual(fromBooks.length, 1, 'the books give one guess for the payee');
  ctl = await make(fromBooks);
  assert.strictEqual(at(one).event.class, motorCode, 'the books guess again after a reload, by account code');
  ctl.resolveMany([one, two], { account: repairs, tax_kind: 'gst_free' });
  for (const key of [one, two]) {
    const sent = await bodyOf(at(key)), saved = ctl.view().taught[key];
    assert.deepStrictEqual([sent.class, sent.input_tax_minor || 0], [repairs, 0], 'posted: ' + JSON.stringify(sent));
    assert.deepStrictEqual([saved.event.class, saved.event.tax_kind], [sent.class, 'gst_free'], 'the rule saved after the answer is the one that was posted');
  }
  ok('a guess taught again from the books does not beat the answer; the saved rule is the posted one');

  ctl = await fresh();
  const undo = ctl.checkpoint(), before = JSON.stringify(ctl.view().items.map((item) => item.event || null));
  ctl.resolveMany([one, two], { account: repairs, tax_kind: 'gst_free' });
  undo();
  assert.strictEqual(JSON.stringify(ctl.view().items.map((item) => item.event || null)), before, 'No puts everything back');
  ok('No puts the answers and what they taught back');

  ctl = await make([Object.assign({}, kept.rule, { tax_invoice: 'held' })]);
  ctl.invoice(one, 'none');
  ctl.resolveLine(one, { account: repairs, tax_kind: 'taxable' });
  assert.strictEqual(at(one).tax && at(one).tax.invoice_answer !== 'held', true, 'the word given on this line stands over the kept one');
  assert.strictEqual(ctl.view().taught[one].tax_invoice, 'none', 'and is what the new rule keeps');
  ok('the tax invoice word given on the line is not lost');

  const list = items(), books = { type: 'expense', class: motor, tax_kind: 'taxable' };
  const made = { event: books, taught: {} };
  const held = Line.asAnswered(globalThis.CBBankEntry, { account: repairs, tax_kind: 'taxable' }, made, { country: 'AU' });
  assert.deepStrictEqual([held.needs, held.taught, !!held.answer_refused], ['which_account', null, true], 'another account: held, never ready, nothing taught');
  const otherKind = Line.asAnswered(globalThis.CBBankEntry, { account: motor, tax_kind: 'gst_free' }, made, { country: 'AU' });
  assert.strictEqual(otherKind.needs, 'which_account', 'another tax kind: held');
  assert.strictEqual(Line.asAnswered(globalThis.CBBankEntry, { account: motor, tax_kind: 'gst_free' }, { event: { type: 'expense', class: motor }, tax: { kind: 'taxable' } }, { country: 'AU' }).needs, 'which_account', 'the kind the tax answer carries');
  assert.strictEqual(Line.asAnswered(globalThis.CBBankEntry, { account: motor, tax_kind: 'taxable' }, made, { country: 'AU' }), made);
  const byCode = list.filter((item) => item.id === 'expense')[0].accounts.filter((one) => (one.role || one.code) === motor)[0];
  if (byCode.code) assert.strictEqual(Line.asAnswered(globalThis.CBBankEntry, { account: byCode.code, tax_kind: 'taxable' }, made, { country: 'AU' }), made, 'the account by its code');
  [{ kind: 'transfer', account: '1010' }, { kind: 'loan_taken', account: 'loan' }, { kind: 'drawings', account: 'drawings' }, { kind: 'tax_payment' }, { party: 'p1' }, { kind: 'card_settlement' }].forEach((answers) => {
    const composed = { event: { type: 'contra' } };
    assert.strictEqual(Line.asAnswered(globalThis.CBBankEntry, answers, composed, { country: 'AU' }), composed, JSON.stringify(answers) + ' passes unchanged');
  });
  ok('the guard: expense and income only, by role or code; other answers pass');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
