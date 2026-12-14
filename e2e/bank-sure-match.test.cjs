'use strict';
// @type: unit
/**
 * bank-sure-match.test.cjs - "Add as guessed" (ACC-461, W6-11): the button shows ONLY on a sure match, and pressing posts exactly what the full flow posts.
 *
 * OWNS      the proof that (1) CBBankPreviewUIAsks.sureOf reads the engine's `sure` flag and refuses every half-sure line (amount off by 0.01, no flag, two documents, money left on account, a month locked,
 *           already added), both directions; (2) the sheet draws the sentence and the ONE button (BKS017-B52) only when the host can quick-add and the match is sure, and the sentence says the books effect;
 *           (3) posting ONE line with only(key) + postReady (what the quick add calls) sends the SAME POST as the whole statement's postReady does for that line, and nothing for the other line;
 *           (4) the quick add (cap-bank-sheet-lock.js) asks first, posts once on a double press, restores the previous only(), and builds no post of its own.
 * HAND FIGURES  AU, AUD: INV-7 1,100.00 open for Harbour Cafe; a 1,100.00 credit -> receives 110000 minor against INV-7. A 1,100.01 credit (110001) is not the invoice.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-sure-match.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const pub = (rel) => path.join(__dirname, '..', 'public', rel);
require(pub('app/shop-time.js'));
const P = require(pub('app/bank-preview.js')), POST = require(pub('app/cap-bank-post.js')), ASKS = require(pub('app/bank-preview-ui-asks.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const CID = '33333333-3333-4333-8333-333333333333'; /* a party the books know is a uuid: cap-bank-post.js namedPartyId reads event.party only when it is one (since 15 Nov), else the payment asks who it is with */
const CUST = { status: 'existing', id: CID, name: 'Harbour Cafe', kind: 'customer' };
const base = () => ({ key: 'k1', state: 'proposed', ready: true, needs: null, blockers: [], sure: true, event: { type: 'payment_received', party: CID }, line: { credit_minor: 110000, debit_minor: 0 }, against: [{ against_ref: 'INV-7', bill_no: 'INV-7', amount_minor: 110000 }], onAccount: 0, party: null, partyName: 'Harbour Cafe' }); /* ACC-483: a customer off the network has no party card; the engine names the party by id */
const without = (patch) => Object.assign(base(), patch);

/* 1 - the rule, both directions */
assert.ok(ASKS.sureOf(base(), undefined), 'a sure match is offered');
ok('sure match: engine flag, one document, the line\'s own amount -> offered');
const refused = {
  'amount off by 0.01': without({ line: { credit_minor: 110001, debit_minor: 0 } }),
  'no engine flag (a taught rule or an owner pick)': without({ sure: false }),
  'two documents': without({ against: [base().against[0], { against_ref: 'INV-8', amount_minor: 1 }] }),
  'no document': without({ against: null }),
  'part of it stays on account': without({ onAccount: 100 }),
  'the engine named no party at all': without({ event: { type: 'payment_received' } }),
  'month closed': without({ closed: { words: 'locked' } }),
  'still asks something': without({ needs: 'tax_kind', ready: false }),
  'not ready': without({ ready: false }),
  'already in the books': without({ state: 'in_books' })
};
Object.keys(refused).forEach((name) => { assert.strictEqual(ASKS.sureOf(refused[name], undefined), null, name); ok('not offered: ' + name); });
assert.strictEqual(ASKS.sureOf(base(), { ok: true }), null, 'a line with a result (added) is not offered');
ok('not offered: a line that already has a result');
const out = without({ event: { type: 'payment_made', party: 's1' }, partyName: 'Harbour Cafe', line: { debit_minor: 33000, credit_minor: 0 }, against: [{ against_ref: 'B-1', bill_no: 'B-1', amount_minor: 33000 }] });
assert.ok(ASKS.sureOf(out, undefined));
assert.ok(/paid to Harbour Cafe, settling bill B-1\. Your bank goes down/.test(ASKS.sureWords(ASKS.sureOf(out, undefined), (m) => String(m))));
const unnamed = ASKS.sureOf(without({ partyName: '' }), undefined);
assert.ok(unnamed, 'a sure match is offered even when the party list has no name for it (the match is the key)');
assert.ok(/received from your customer, settling invoice INV-7/.test(ASKS.sureWords(unnamed, String)));
ok('ACC-483: a customer off the network (no party card, no name) still gets the button, in words that say "your customer"');
ok('money out: a bill of exactly this amount is offered, in words that say the bank goes down');

/* 2 - the sentence and the one button */
const ctx = { cfg: { guessAdd: () => {} }, escapeHtml: (s) => String(s), amountText: (m) => (m / 100).toFixed(2), dataKey: (i) => ' data-key="' + i.key + '"' };
ASKS.addSure(ctx);
const html = ctx.sureBox(base(), undefined);
assert.ok(html.indexOf('Adds 1100.00 received from Harbour Cafe, settling invoice INV-7. Your bank goes up and what Harbour Cafe owes you goes down.') >= 0 && html.indexOf('data-cbsid="BKS017-B52"') > 0 && html.indexOf('data-act="guessadd"') > 0, html);
assert.strictEqual((html.match(/<button/g) || []).length, 1, 'ONE button');
assert.strictEqual(ctx.sureBox(without({ sure: false }), undefined), '', 'no flag, no button');
const plain = { cfg: {}, escapeHtml: String, amountText: String, dataKey: () => '' };
ASKS.addSure(plain);
assert.strictEqual(plain.sureBox(base(), undefined), '', 'a host with no quick add (the page, the demo) draws nothing');
ok('the sentence (books effect) and ONE button show before the press; none without the flag or a host');

/* 3 - posting one line = the full flow's posting for that line */
const LINES = [{ date: '2026-11-05', narration: 'Harbour Cafe', credit_minor: 110000, debit_minor: 0 }, { date: '2026-11-06', narration: 'Harbour Cafe', credit_minor: 220000, debit_minor: 0 }];
const REFS = ['bank:' + 'a'.repeat(23) + '0-1', 'bank:' + 'a'.repeat(23) + '1-1'];
const money = (minor) => ({ amount_minor: minor, currency: 'AUD' });
function engines() {
  return {
    recon: {
      parse: () => ({ ok: true, lines: LINES, warnings: [], skipped: [], opening_minor: 0, closing_minor: 0 }),
      match: () => ({ matched: [], unmatched_stmt: LINES.map((l, i) => Object.assign({ i }, l)), unmatched_ledger: [] }),
      nearMatches: () => ({}),
      suggest: (line) => ({ event: { type: 'payment_received', date: line.date, amount: line.credit_minor / 100, party: CID }, against: [{ against_ref: 'INV-' + line.credit_minor, bill_no: 'INV-' + line.credit_minor, amount_minor: line.credit_minor }], sure: true, amount_minor: line.credit_minor })
    },
    entry: { resolve: () => ({ ok: true }) },
    project: {
      refsOf: () => REFS,
      project: (lines) => ({
        ok: true, currency: 'AUD',
        lines: lines.map((l, i) => ({ i, state: 'proposed', ready: true, blockers: [], ref: REFS[i], entry: { lines: [] }, party: null, tax: null })),
        ledger: [], brs: null, totals: { entries: 2, in: money(330000), out: money(0), tax: money(0), from: '2026-11-05', to: '2026-11-06' },
        counts: { lines: 2, in_books: 0, proposed: 2, ready: 2, needs_you: 0 }, parties_to_create: []
      })
    }
  };
}
function setup() {
  const calls = [];
  const api = async (key, o) => (calls.push([key, JSON.parse(JSON.stringify(o.body))]), { payment: {}, posted: { entry_no: 'RC-' + calls.length } });
  const ctl = P.create({ engine: engines(), currency: 'AUD', statementCurrency: () => 'AUD', account: 'Demo', ledger: () => ({ lines: [], opening_minor: 0 }), post: POST.adapter({ api, who: { role: 'owner' } }), lockedMonth: () => null, suggestOpts: { parties: [{ id: CID, name: 'Harbour Cafe', kind: 'customer' }] } });
  assert.ok(ctl.load('ok', 'x.csv').ok);
  return { ctl, calls };
}
(async () => {
  const one = setup(), whole = setup();
  const items = one.ctl.view().items;
  assert.ok(items.every((item) => item.sure === true && ASKS.sureOf(item, undefined)), 'the controller carries the engine flag to the item');
  assert.ok(items.every((item) => item.party === null && item.partyName === 'Harbour Cafe'), 'no party card: the name comes from the one party list, by the id the engine matched');
  ok('the controller carries `sure` from the engine proposal onto the item, and the party name from the party list');
  one.ctl.only(items[1].key);
  await one.ctl.postReady();
  await whole.ctl.postReady();
  assert.strictEqual(one.calls.length, 1, 'only the pressed line was sent');
  const same = whole.calls.filter((c) => c[1].client_ref === one.calls[0][1].client_ref);
  assert.strictEqual(same.length, 1);
  assert.deepStrictEqual(one.calls[0], same[0], 'the quick add posts exactly what the full flow posts for that line');
  assert.deepStrictEqual(one.calls[0][1].allocations, [{ against_ref: 'INV-220000', amount_minor: 220000 }]);
  ok('only(key) + postReady = the full flow\'s POST for that line (same call, same body, same allocation), the other line untouched');

  /* 4 - the quick add itself, with the sheet's globals stood in */
  const src = fs.readFileSync(pub('app/cap-bank-sheet-lock.js'), 'utf8');
  assert.ok(!/api\(|fetch\(|client_ref|allocations|JSON\.stringify/.test(src.slice(src.indexOf('ACC-461 · ADD AS GUESSED')).replace(/\/\*[\s\S]*?\*\//g, '')), 'the quick add builds no post of its own');
  assert.ok(/BKSH\.ctl\.only\(key\)/.test(src) && /BKSH\.ctl\.postReady\(/.test(src) && /bkshAfterPost\(\)/.test(src) && /confirmAsk\(/.test(src), 'it asks, then calls the sheet\'s own only + postReady + follow-ups');
  const said = [], asked = [];
  const sheetSrc = fs.readFileSync(pub('app/cap-bank-sheet.js'), 'utf8');
  assert.ok(/guessAdd: bkbSeatNoPost\(\) \? undefined : \(key\) => bkshGuessAdd\(key\)/.test(sheetSrc), 'the Bank page row (a Ready line is not drawn in the sheet) gets the quick add unless the seat may not post');
  ok('the Bank page row panel gets the quick add (ACC-483: the sheet draws only lines that need an answer)');
  let posts = 0, held = 'prev';
  const BKSH = { posting: false, ctl: { view: () => ({ items: [base()], results: {} }), only: (v) => (v === undefined ? held : (held = v)), postReady: async () => { posts++; await Promise.resolve(); return { added: 1, failed: 0, tried: 1 }; } } };
  const sandbox = { BKSH, CBBankPreviewUIAsks: ASKS, tx: (s) => s, bkbE: (s) => s, fmtMoney: (o) => String(o.amount_minor), bkCur: () => 'AUD', bkshPaint: () => {}, bkshSay: (w, g) => said.push([w, g]), bkshNothingSent: () => false, bkshAfterPost: async () => {}, bkshAddedWords: () => '1 added', bkQuiet: () => {}, confirmAsk: (title, body, yes, onYes) => asked.push({ title, body, yes, onYes }) };
  vm.createContext(sandbox);
  vm.runInContext(src.slice(src.indexOf('/** the item of a key')) + ';this.add=bkshGuessAdd;', sandbox);
  assert.strictEqual(JSON.stringify(sandbox.add('k1')), JSON.stringify({ ok: true })); /* compared as JSON: the vm context's object has its own Object.prototype, which deepStrictEqual (strict) refuses */
  assert.strictEqual(posts, 0, 'nothing is sent before the owner says yes');
  assert.ok(/Adds 110000 received from Harbour Cafe/.test(asked[0].body), 'the question carries the books effect');
  ok('the press asks first with the books effect in words; nothing is sent before the yes');
  await Promise.all([asked[0].onYes(), asked[0].onYes()]);
  assert.strictEqual(posts, 1, 'a double press posts once (BKSH.posting is the one guard)');
  assert.strictEqual(BKSH.ctl.only(), 'prev', 'the previous only() is put back');
  assert.strictEqual(BKSH.posting, false);
  assert.deepStrictEqual(said[said.length - 1], ['1 added', true]);
  ok('press twice: posted once; the previous only() is restored; the sheet says what was added');
  BKSH.ctl.view = () => ({ items: [without({ sure: false })], results: {} });
  assert.strictEqual(sandbox.add('k1').ok, false);
  ok('a line that stopped being a sure match refuses in words and asks nothing');
  console.log(ran + ' passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
