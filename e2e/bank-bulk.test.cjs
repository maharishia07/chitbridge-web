'use strict';
// @type: unit
/**
 * bank-bulk.test.cjs - the auditor's bulk confirm (demo 23 Dec 2026): filter, select, check, add, through the ONE runner and the ONE post.
 *
 * OWNS      the proof that (1) the limit is whole minor units and STRICTLY less (60.00 is not under 60.00), a bad or negative limit filters nothing, (2) only money-out ordinary lines are offered (money in, a transfer, a locked month are not),
 *           (3) the words filter uses the engine's phrase, (4) the widened runner adds the ready lines, names the ones with a question or blocker and keeps counting after a bad line, never posting a line that is not settled,
 *           (5) the tax-invoice word 'held' goes only to lines the engine asks it of and only when the owner ticked, (6) the wiring: one post (bkshPostLine), widened bghRunYes, tick box and bar on the Needs you tab, one afterPost in a finally.
 * HAND FIGURES  PETROL 55.00, 44.00 and 60.00 (money out), filter under 60.00: 5500 and 4400 minor units are shown, 6000 is not; 10% GST included: 55.00 holds 5.00, 44.00 holds 4.00, total 99.00, tax 9.00, expense 90.00.
 * CALLED BY ci.yml (the unit checks): node e2e/bank-bulk.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const app = (file) => path.join(__dirname, '..', 'public', 'app', file);
global.CBMoney = require(path.join(__dirname, '..', 'public', 'engine', 'money.js'));
global.bkCur = () => 'AUD';
global.CBBankRecon = { phrase: (text) => String(text).toUpperCase().replace(/[^A-Z ]+/g, ' ').replace(/\s+/g, ' ').trim() };
global.tx = (text) => text; global.txf = (text, params) => String(text).replace(/\{(\w+)\}/g, (all, name) => (params && params[name] != null ? params[name] : all));
const B = require(app('bank-bulk.js')), Y = require(app('bank-guess-yes.js'));
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const line = (key, narration, debit, extra) => Object.assign({ key, state: 'needs_you', line: { narration, debit_minor: debit, credit_minor: 0 } }, extra || {});
const items = [line('a', 'PETROL STATION 12', 5500), line('b', 'PETROL STATION 13', 4400), line('c', 'PETROL STATION 14', 6000), line('d', 'RENT', 132000), line('e', 'PETROL REFUND', 0, { line: { narration: 'PETROL REFUND', debit_minor: 0, credit_minor: 1000 } }), line('f', 'PETROL OLD', 3000, { state: 'closed' }), line('g', 'PETROL TO SAVINGS', 2000, { what: { kind: 'transfer' } })];

assert.strictEqual(B.bulkLimitMinor('60'), 6000);
assert.strictEqual(B.bulkLimitMinor('60.00'), 6000);
assert.strictEqual(B.bulkLimitMinor('60.5'), 6050);
['', 'abc', '-5', '0', '6,0'].forEach((bad) => assert.strictEqual(B.bulkLimitMinor(bad), null, bad));
ok('the limit is whole minor units in the statement currency; empty, text, negative and zero are no limit');

B.BULK.words = 'petrol'; B.BULK.limit = '60';
assert.deepStrictEqual(B.bulkShown(items).map((one) => one.key), ['a', 'b']);
B.BULK.limit = '';
assert.deepStrictEqual(B.bulkShown(items).map((one) => one.key), ['a', 'b', 'c']);
B.BULK.words = ''; B.BULK.limit = '60';
assert.deepStrictEqual(B.bulkShown(items).map((one) => one.key), ['a', 'b']);
ok('petrol under 60.00 shows 55.00 and 44.00 only: 60.00 is not under 60.00; money in, a locked month and a transfer are never offered');

const run = async (spec) => {
  const states = Object.assign({}, spec.states), posted = [], invoiced = [], calls = [];
  const deps = {
    item: (key) => ({ item: states[key] }), tier: () => 'likely', tick: () => {}, ledger: () => '',
    check: (d, key) => (states[key] ? { ok: true, item: states[key] } : { why: 'gone' }),
    prepare: (key) => { if (spec.held && states[key].needs === 'tax_invoice') { invoiced.push(key); states[key] = Object.assign({}, states[key], { needs: '', ready: true, blockers: [] }); } },
    settle: (d, key) => (states[key].ready && !(states[key].blockers || []).length ? { ok: true } : { why: 'open question' }),
    many: async (keys) => { calls.push(keys.slice()); posted.push(...keys); },
    done: (key) => (spec.failing === key ? { failed: 1 } : { added: 1 })
  };
  const res = await Y.bghRunYes(Object.keys(states), deps);
  return { res, posted, invoiced, calls };
};
(async () => {
  const states = { a: { ready: true, blockers: [] }, b: { ready: true, blockers: [] }, x: { ready: false, blockers: ['tax_kind'] }, y: { ready: false, blockers: [], needs: 'tax_invoice' } };
  let got = await run({ states });
  assert.deepStrictEqual(got.posted, ['a', 'b']);
  assert.strictEqual(got.calls.length, 1, 'the settled lines go in ONE post call, not one call each');
  assert.deepStrictEqual([got.res.added, got.res.failed, got.res.skipped.map((one) => one.key)], [2, 0, ['x', 'y']]);
  ok('the widened runner adds the ready lines and names the ones with a blocker or an open invoice question, posting nothing for them');
  got = await run({ states, held: true });
  assert.deepStrictEqual(got.invoiced, ['y']);
  assert.deepStrictEqual(got.posted, ['a', 'b', 'y']);
  ok("the word 'held' reaches only the line the engine asks it of, and only when the owner ticked the box; unticked, that line is left");
  got = await run({ states: { a: states.a, b: states.b, c: states.a }, failing: 'b' });
  assert.deepStrictEqual([got.posted, got.res.added, got.res.failed], [['a', 'b', 'c'], 2, 1]);
  ok('one line that fails to post does not stop the rest: it is counted as not added, the others are added');

  /* background posting: 250 ready lines go in parts of 100 (100, 100, 50), the page gets a turn after each, and the count is exact (hand: 250 = 100 + 100 + 50) */
  const many250 = {}; for (let n = 0; n < 250; n++) many250['k' + n] = { ready: true, blockers: [] };
  const part = async (extra) => {
    const calls = [], turns = [], dep = Object.assign({
      item: (key) => ({ item: many250[key] }), tier: () => 'likely', tick: () => {}, ledger: () => '', check: (d, key) => ({ ok: true, item: many250[key] }),
      settle: () => ({ ok: true }), many: async (keys) => { calls.push(keys.length); }, done: () => ({ added: 1 }), chunk: 100, progress: async (done, total) => { turns.push([done, total]); }
    }, extra);
    return { res: await Y.bghRunYes(Object.keys(many250), dep), calls, turns };
  };
  got = await part({});
  assert.deepStrictEqual([got.calls, got.turns, got.res.added], [[100, 100, 50], [[100, 250], [200, 250], [250, 250]], 250]);
  ok('a bulk run posts in parts of 100 and the strip hears after each part (100, 200, 250 of 250)');
  let nth = 0;
  got = await part({ many: async (keys) => { if (++nth === 2) throw new Error('offline'); } });
  assert.deepStrictEqual([nth, got.res.added, got.res.skipped.length, got.res.skipped[0].why], [2, 100, 150, 'The books did not answer, so nothing was added for this line.']);
  ok('a part that throws stops the run: its lines and the ones after it are left with that reason (100 added, 150 left, the third part is not sent)');
  /* 25 Dec (bankp2, sit-in): "Accept 600" entered nothing because a question about the statement was open, and nothing said so. HAND: the first call answers blocked: no second call, 0 added, 250 left with THAT reason */
  nth = 0;
  got = await part({ many: async () => { nth++; return { tried: 0, added: 0, failed: 0, blocked: 'Answer the questions about this statement first.' }; }, done: () => ({}) });
  assert.deepStrictEqual([nth, got.res.added, got.res.skipped.length, [...new Set(got.res.skipped.map((one) => one.why))]], [1, 0, 250, ['Answer the questions about this statement first.']]);
  ok('a blocked answer enters nothing: every line is left with its reason and the run stops');
  got = await part({ moved: (key) => key === 'k7' });
  assert.deepStrictEqual([got.res.added, got.res.skipped.map((one) => one.key), got.calls[0]], [249, ['k7'], 99]);
  ok('a line whose answer changed after the yes is not posted and stays for the owner');
  got = await part({ done: (key) => (key === 'k1' ? { there: 1 } : { added: 1 }) });
  assert.deepStrictEqual([got.res.added, got.res.there, got.res.skipped.length], [249, 1, 0]);
  assert.ok(/1 already there/.test(Y.bghYesOf(got.res)), 'the words say already there apart from added');
  ok('"already there" is counted apart from "added" (249 added, 1 already there)');

  const src = (file) => fs.readFileSync(app(file), 'utf8');
  assert.ok(/bkshPostLine\(keys, true\)/.test(src('bank-bulk.js')) && /bghRunYes\(keys, bulkDeps\(\)\)/.test(src('bank-bulk.js')), 'the ONE post and the ONE runner');
  assert.ok(!/postReady|api\('booksEntry/.test(src('bank-bulk.js')), 'bank-bulk.js posts nothing itself');
  assert.ok(/resolveMany/.test(src('bank-bulk.js')) && /resolveMany: function/.test(src('bank-preview.js')), 'one projection for all the answers, not two per line');
  assert.ok(/deps\.check \|\| bghStillGuess/.test(src('bank-guess-yes.js')) && /deps\.settle \|\| bghSettled/.test(src('bank-guess-yes.js')), 'bghRunYes widened, not copied');
  assert.ok(/bulkTickHtml\(item\)/.test(src('bank-guess-tabs.js')) && /bulkBarHtml\(now\)/.test(src('bank-guess-tabs.js')));
  assert.ok(/adds = keys\.filter\(\(key\) => bulkWillPost\(bkshGuessItem\(key\)\.item\)\)/.test(src('bank-bulk.js')) && /lines, each as its own entry\.', adds\.length/.test(src('bank-bulk.js')), 'the bar\'s confirm counts by the runner\'s own check (calshow2-1224)');
  /* the run shows its progress (calshow2-1224; Athi 24 Dec: "are we not showcasing the progress?"). HAND FIGURES: 2 lines of 15.00 with 1.36 tax each = 30.00 and 2.72. */
  {
    const had = { bkMoney: global.bkMoney, txn: global.txn };
    global.bkMoney = (minor) => 'A$' + (minor / 100).toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    global.txn = (one, many, count, params) => global.txf(count === 1 ? one : many, Object.assign({ count: String(count) }, params));
    assert.ok(B.BULK_CHUNK === 50 && B.BULK_CHUNK <= 100, 'a call carries 50 lines, never more than the door takes (100)');
    assert.deepStrictEqual(B.bulkSums([{ line: { debit_minor: 1500 }, tax: { tax_minor: 136 } }, { line: { debit_minor: 1500 }, tax: { tax_minor: 136 } }]), { total: 3000, tax: 272 }, 'the one sum: the lines\' own amounts and the engine\'s tax');
    assert.strictEqual(B.bulkStripWords({ done: 0, total: 152 }), 'Adding 0 of 152…');
    assert.strictEqual(B.bulkStripWords({ done: 75, total: 152, so_far: 440210 }), 'Adding 75 of 152 · A$4,402.10 so far');
    assert.strictEqual(B.bulkSummaryWords({ count: 152, account: 'Motor vehicle expenses', total: 891157, tax: 81021, first: 'J-0041', last: 'J-0192' }), '152 entries added to Motor vehicle expenses · A$8,911.57 · tax A$810.21 · entries J-0041 … J-0192');
    assert.strictEqual(B.bulkSummaryWords({ count: 1, account: '', total: 1000, tax: 0, first: 'J-0007', last: 'J-0007' }), '1 entry added · A$10.00 · J-0007', 'one line, no tax, several accounts: nothing is said that is not known');
    assert.strictEqual(B.bulkSummaryWords({ count: 2, account: 'Motor', total: 3000, tax: 272, first: 'J-1', last: 'J-2', left: 2 }), '2 entries added to Motor · A$30.00 · tax A$2.72 · entries J-1 … J-2 · 2 left, shown on this page');
    assert.strictEqual(B.bulkSummaryWords({ count: 0, account: '', total: 0, tax: 0, first: '', last: '', left: 3 }), '3 left, shown on this page', 'nothing added: only what is left is said');
    /* 25 Dec step 14: the tax is named by the shop's own pack (packWord taxName), in AU and in AE; no pack = "tax" (the cases above) */
    for (const [name, word] of [['GST', 'GST'], ['VAT', 'VAT']]) {
      global.packWord = (kind) => (kind === 'taxName' ? word : '');
      assert.strictEqual(B.bulkSummaryWords({ count: 1, account: 'Motor', total: 3000, tax: 272, first: 'J-1', last: 'J-1' }), '1 entry added to Motor · A$30.00 · ' + name + ' A$2.72 · J-1');
    }
    delete global.packWord;
    const text = src('bank-bulk.js');
    {
      const done = { a: true }, hadItem = global.bkshGuessItem, hadSheet = global.BKSH;
      Object.assign(global, { BKSH: { ctl: { view: () => ({ results: { a: { ok: true } } }) } }, bkshGuessItem: (key) => ({ item: { key } }) });
      B.BULK.progress = { done: 1, total: 3 }; B.BULK.run = ['a', 'b', 'c'];
      assert.deepStrictEqual(B.bulkRunItems([{ key: 'z' }, { key: 'b' }]).map((item) => item.key), ['z', 'b', 'c'], 'during a run: the waiting lines, plus the run\'s own lines not yet added (c), without the added one (a)');
      B.BULK.progress = null; B.BULK.run = [];
      assert.deepStrictEqual(B.bulkRunItems([{ key: 'z' }]).map((item) => item.key), ['z'], 'no run: the lines as given');
      Object.assign(global, { BKSH: hadSheet, bkshGuessItem: hadItem }); void done;
    }
    assert.ok(/bulkRunItems\(items\) : items\)/.test(src('bank-group-board.js')), 'the board draws a run\'s lines until each is added: it empties as the work is done');
    assert.ok(text.indexOf('summary = bulkRunLeft(bulkLeftOf(res, keys), leftBefore);') > 0 && text.indexOf('summary = bulkRunLeft(bulkLeftOf(res, keys), leftBefore);') < text.indexOf('await bulkReadAfter().catch'), 'the summary is read from the run\'s own results, before the books are read again');
    assert.ok(/BULK\.left = Object\.assign\(\{\}, leftBefore, leftNow\);[^]*?return bulkSummaryOf\(Object\.keys\(leftNow\)\.length\);/.test(text) && /leftBefore = Object\.fromEntries\(Object\.entries\(BULK\.left\)\.filter\(\(\[key\]\) => keys\.indexOf\(key\) < 0\)\)/.test(text), 'the summary is made after the left lines are known (seen on a box: 18 lines left, the summary said none); an earlier run\'s left lines keep their reason');
    assert.ok(/<a href="#daybook" data-testid="bank-bulk-summary-daybook">/.test(text) && (text.match(/bulkSums\(/g) || []).length >= 4, 'the summary leads to the Day book; ONE sum for the checked picture, the strip and the summary');
    Object.assign(global, had);
    ok('a run shows its progress: 50 to a call, the amount so far, the summary with its entry numbers, what is left, and the way to the Day book');
  }
  assert.ok(/finally \{\s*if \(!signedOut\) await bulkReadAfter\(\)/.test(src('bank-bulk.js')) && (src('bank-bulk.js').match(/bulkReadAfter\(\)/g) || []).length === 2, 'the books are read once, in a finally');
  assert.ok(/async function bulkReadAfter\(\) \{\s*if \(typeof bhtPlace !== 'function' \|\| !bhtPlace\(\)\.acct\) return bkshAfterPost\(\);\s*bankHubQuiet\(true\);\s*try \{\s*await bkshAfterPost\(\);\s*await bghReadSettled\(bhtAccount\(\)\);[^\n]*\s*\} finally \{\s*bankHubQuiet\(false\);\s*\}\s*bgrBackToPage\(\);/.test(src('bank-bulk.js')), 'a run made on an account page ends on that page: the reader is quiet while the books are read, the quiet is always lifted, the page is drawn again at its tab (calshow-1224: every Accept had left the board for the reader\'s summary)');
  assert.ok(/needs === 'tax_invoice' \? 'Needs a tax invoice: say you hold it, or answer this line on its own\.'/.test(src('bank-bulk.js')), 'a line held for a tax invoice says so when it is left');
  assert.ok(/confirmAsk\(/.test(src('bank-bulk.js')), 'the owner is asked with the count before anything is added');
    ok('wiring: one post, one runner (widened), tick box and bar on Needs you, one read after in a finally, confirm first');
  console.log(ran + ' checks passed');
})();

/* a MIXED run leaves nothing without a word (Athi 24 Dec: "whatever is left after a bulk run must stay visible"): p1 and p2 post, t waits for a tax invoice (the runner leaves it), r is refused by the books.
 * The real runner (bghRunYes) with the bar's own deps; only the post and the sheet are stand-ins. */
(async () => {
  const results = {}, mk = (key, extra) => Object.assign({ key, ready: true, blockers: [], event: { class: 'motor' }, line: { narration: 'FUEL STOP', debit_minor: 1500 }, tax: { tax_minor: 136 } }, extra || {});
  const lines = { p1: mk('p1'), p2: mk('p2'), t: mk('t', { ready: false, needs: 'tax_invoice', blockers: ['tax_invoice'] }), r: mk('r') };
  const had = { BKSH: global.BKSH, bkshGuessItem: global.bkshGuessItem, bkshPostLine: global.bkshPostLine };
  Object.assign(global, { BKSH: { ctl: { view: () => ({ results }), invoice: () => {} } }, bkshGuessItem: (key) => ({ item: lines[key] }), bkshPostLine: async (keys) => keys.forEach((key) => { results[key] = key === 'r' ? { ok: false, why: 'The period is locked.' } : { ok: true, entry_no: 'J-' + key }; }) });
  const keys = ['p1', 'p2', 't', 'r'];
  keys.forEach((key) => { B.BULK.frozen[key] = JSON.stringify(lines[key].event); });
  const res = await Y.bghRunYes(keys, Object.assign(B.bulkDeps(), { progress: null }));
  const left = B.bulkLeftOf(res, keys);
  assert.deepStrictEqual(left, { t: 'Needs a tax invoice: say you hold it, or answer this line on its own.', r: 'The period is locked.' }, 'the two lines not added keep their own reason; the two added are not left: ' + JSON.stringify(left));
  assert.strictEqual(res.added, 2);
  assert.deepStrictEqual(B.bulkLeftOf({ skipped: [] }, ['p1', 'x'], 'The run stopped before this line: nothing was added for it.'), { x: 'The run stopped before this line: nothing was added for it.' }, 'a run that broke: the added line has left, the line it never reached stays with words');
  /* critic, 24 Dec: (1) a line the books DID add is never called left, even when the runner skipped its whole part after the call threw; (2) a drawing fault inside the run does not stop it; (3) the summary goes when the statement or account changes */
  assert.deepStrictEqual(B.bulkLeftOf({ skipped: [{ key: 'p1', why: 'The books did not answer, so nothing was added for this line.' }, { key: 't', why: 'x' }] }, keys), { t: 'x', r: 'The period is locked.' }, 'p1 is in the books: not left');
  const source = fs.readFileSync(app('bank-bulk.js'), 'utf8');
  assert.ok(/try \{ if \(!busy && typeof bankStmtPaint === 'function'\) bankStmtPaint\(\); \} catch \(failure\) \{ bkQuiet\('bank-bulk-paint', failure\); \}/.test(source), 'the redraw inside a run is caught');
  assert.ok(/bulkForgetLeft = \(\) => \{ BULK\.left = \{\}; if \(BULK\.summary\) bulkSummarySet\(null\); \}/.test(source) && /!bankAddress\(\)\.any/.test(source), 'the summary leaves with its statement; both Bank addresses keep it');
  Object.assign(global, had);
  ok('a mixed run: posted lines leave, the tax-invoice line and the refused line stay, each with its reason');
  /* a line a run left counts as Needs you until it is in the books or answered again; the finished window never says nothing is left (25 Dec) */
  {
    const had = { bulkLeftStands: global.bulkLeftStands, bkshGuessItem: global.bkshGuessItem };
    const T = require(app('bank-guess-tiers.js'));
    const item = { key: 'a', state: 'proposed', entry: {}, blockers: ['needs_tick'], event: { class: 'bank_charges', tax_kind: 'gst_free' }, line: { debit_minor: 100 } };
    global.bkshGuessItem = () => ({ item });
    global.bulkLeftStands = B.bulkLeftStands;
    const hadSheet = global.BKSH; global.BKSH = { ctl: { view: () => ({ results: {} }) } }; B.BULK.run = [];
    B.BULK.left = {}; B.BULK.leftAnswer = {};
    assert.strictEqual(T.bgtTierOf(item, undefined), 'likely', 'never run: an answered line reads as guessed');
    B.bulkRunLeft({ a: 'Answer the questions about this statement first.' }, {});
    assert.strictEqual(T.bgtTierOf(item, undefined), 'needs', 'left by a run: a person has to see it');
    assert.strictEqual(T.bgtTierOf(item, { ok: true }), 'done', 'in the books since');
    item.event = { class: 'motor', tax_kind: 'taxable' };
    assert.strictEqual(T.bgtTierOf(item, undefined), 'likely', 'answered again');
    B.BULK.left = {}; B.BULK.leftAnswer = {};
    Object.assign(global, had);
    global.BKSH = hadSheet;
    ok('a left line stays under Needs you until it is in the books or answered again');
  }
  /* the count the server keeps: every line not in the books, a guessed one included (bankp2, 25 Dec: 600 guessed lines were stored as 0). HAND: 600 guessed + 2 to answer = 602; 3 in the books, 1 waiting for the owner and 1 before the books start are not counted */
  {
    const vm = require('vm'), box = { BANK_PAGE: { rows: [] }, BKSH: undefined };
    vm.createContext(box);
    vm.runInContext(fs.readFileSync(app('cap-bank-rows.js'), 'utf8'), box);
    box.bkbLineRow = (status) => ({ status });
    box.BANK_PAGE.rows = [].concat(Array(600).fill('ready'), Array(2).fill('need'), ['waiting'], Array(3).fill('in'), ['opening']);
    assert.deepStrictEqual([box.bankLineCounts().toAdd, box.bankLineCounts().toAnswer], [602, 2]);
    assert.ok(/count\.toAdd\); /.test(fs.readFileSync(app('cap-bank-sheet.js'), 'utf8')), 'the kept count is that one');
    ok('the server is told every line with no entry');
  }
  /* an open question about the statement is asked before "Add these lines?", with the check's own words and its Confirm */
  {
    const had = { bankCheckBlocker: global.bankCheckBlocker, bankConfirmCheck: global.bankConfirmCheck, confirmAsk: global.confirmAsk }, asked = [], done = [];
    global.bkstE = (value) => String(value);
    Object.assign(global, { bankCheckBlocker: () => null, bankConfirmCheck: (code) => done.push(code), confirmAsk: (title, body, yes, go) => asked.push({ title, body, yes, go }) });
    assert.strictEqual(B.bulkAskFirst(() => done.push('then')), false);
    global.bankCheckBlocker = () => ({ words: 'A line is dated before the books start.', confirm: 'before_books' });
    assert.strictEqual(B.bulkAskFirst(() => done.push('then')), true);
    assert.deepStrictEqual([asked.length, asked[0].yes, /dated before the books start/.test(asked[0].body), done], [1, 'Confirm', true, []], 'nothing moves before Confirm');
    asked[0].go();
    assert.deepStrictEqual(done, ['before_books', 'then']);
    global.bkstE = (value) => String(value);
    assert.ok(/data-testid="bank-question">A line is dated before the books start\./.test(B.bulkQuestionHtml()) && /bank-question-confirm/.test(B.bulkQuestionHtml()), 'the question stands where Accept is, with its Confirm');
    global.bankCheckBlocker = () => null;
    assert.strictEqual(B.bulkQuestionHtml(), '');
    Object.assign(global, had);
    ok('the open question is asked first; Confirm answers it and goes on');
  }
})().catch((failure) => { console.error(failure); process.exit(1); });
