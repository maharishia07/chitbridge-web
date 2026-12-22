/* bank-place-preview-load-1222.test.cjs — T1: the Bank page's place of supply (bank-place.js) and the three preview helpers (bank-preview-check.js, bank-preview-reach.js, bank-preview-post.js), LOADED and CALLED (22 Dec 2026, cov-08-1222)
 * OWNS      public/app/bank-place.js: the shop's state, the place given or assumed, the words about it, the keys a rated output carries;
 *           public/app/bank-preview-check.js: the engine's statement check, refusal words, already-in-books and pending lines;
 *           public/app/bank-preview-reach.js: ready lines, new parties, the reach of one line or the statement, the confirm words, the answers carried over a re-read;
 *           public/app/bank-preview-post.js: the result of a post, the item sent, repeat lines proven by the printed balance, the two "same again" answers, the tally and the batches.
 *           Each loads in a vm under its REAL absolute file name (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand.
 * CALLED BY the web CI run (node tests/bank-place-preview-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: stubs for the page's helpers (the money text, the state table, the posting call). Not done here (inline in a .html): nothing.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.resolve(__dirname, '..', 'public', 'app');
let failed = 0;
const say = async (name, fn) => { try { await fn(); console.log('ok  ' + name); } catch (e) { failed++; console.log('FAIL ' + name + ': ' + e.message); } };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const same = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);
const has = (html, part) => assert.ok(String(html).includes(part), 'missing «' + part + '» in ' + String(html).slice(0, 700));

function load(file, extra) {
  const log = { quiet: [] };
  const box = Object.assign({ console, esc, tx: (s) => s, bkQuiet: (k, e) => log.quiet.push([k, e && e.message]), cbQuiet: (m, e) => log.quiet.push([m, e && e.message]) }, extra || {});
  box.window = box;
  vm.createContext(box);
  const full = path.join(APP, file);
  vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  return { box, log };
}
const STATES = { choices: () => [{ value: 'NSW', label: 'New South Wales' }, { value: 'QLD', label: 'Queensland' }], nameOf: (c) => ({ NSW: 'New South Wales', QLD: 'Queensland' }[c] || '') };

(async () => {
  await say('the place of a sale: the one picked, else the shop\'s own state taken as assumed, else nothing; the shop\'s state is read once and a failed read leaves it blank', async () => {
    const p = load('bank-place.js', { CBProfileMap: {}, CBStatePick: Object.assign({ shopCode: async () => 'NSW' }, STATES) });
    const place = p.box.CBBankPlace;
    assert.strictEqual(place.placeOf(''), undefined);
    same(place.shopOpt(), {});
    assert.strictEqual(await place.warm({}), 'NSW');
    same(place.shopOpt(), { shop_state: 'NSW' });
    same(place.placeOf(), { state: 'NSW', source: 'shop', assumed: true });
    same(place.placeOf('QLD'), { state: 'QLD', source: 'given' });
    const none = load('bank-place.js');
    assert.strictEqual(await none.box.CBBankPlace.warm({}), '', 'no state table on the page');
    const sick = load('bank-place.js', { CBProfileMap: {}, CBStatePick: { shopCode: async () => { throw new Error('offline'); } } });
    assert.strictEqual(await sick.box.CBBankPlace.warm({}), '');
    same(sick.log.quiet, [['bank-place-shop', 'offline']]);
    const blank = load('bank-place.js', { CBProfileMap: {}, CBStatePick: { shopCode: async () => null } });
    assert.strictEqual(await blank.box.CBBankPlace.warm({}), '');
    const tags = [];
    const late = load('bank-place.js', { CBStatePick: { shopCode: async () => 'QLD' }, document: { createElement: () => ({}), head: { appendChild: (t) => { tags.push(t.src); t.onload(); } } } });
    assert.strictEqual(await late.box.CBBankPlace.warm({}), 'QLD');
    same(tags, ['/engine/profilemap.js']);
  });

  await say('the words about the place: the note under a line (given, assumed with the picker, none), what was recorded, and the ask when the shop\'s own state is unknown', async () => {
    const p = load('bank-place.js', { CBStatePick: STATES });
    const place = p.box.CBBankPlace;
    const item = (state, assumed, door) => ({ key: 'k1', tax: { door: door || 'supply', place_of_supply: { state, assumed } } });
    assert.strictEqual(place.noteHtml(item('QLD')), '<span class="bd-note" data-testid="bd-place-said">Sale in Queensland.</span> ');
    assert.strictEqual(place.noteHtml(item('ZZ')), '<span class="bd-note" data-testid="bd-place-said">Sale in ZZ.</span> ');
    assert.strictEqual(place.noteHtml(item('QLD', false, 'other')), '');
    assert.strictEqual(place.noteHtml({ key: 'k1', tax: { door: 'supply' } }), '');
    assert.strictEqual(place.noteHtml(null), '');
    const asked = place.noteHtml(item('QLD', true));
    has(asked, 'data-testid="bd-place-assumed">Taken as a sale in Queensland (your own state). If the buyer is in another state, change it:</span> ');
    has(asked, 'data-testid="bd-place-pick"');
    has(asked, 'data-act="placefield" data-key="k1"><option value="">Pick the state</option><option value="NSW">New South Wales</option><option value="QLD">Queensland</option></select>');
    has(asked, 'data-act="placepick" data-testid="bd-place-use" data-key="k1">Use this state</button>');
    assert.strictEqual(place.postedHtml(null), '');
    assert.strictEqual(place.postedHtml({}), '');
    assert.strictEqual(place.postedHtml({ state: 'QLD' }), '<span class="bd-note" data-testid="bd-place-posted">Recorded as a sale in Queensland.</span>');
    has(place.postedHtml({ state: 'NSW', assumed: true }), 'Recorded as a sale in New South Wales (your own state, taken because no other was given).');
    const ask = place.askHtml({ key: 'k2' });
    has(ask, 'data-testid="bd-place-ask" data-line-ask="k2">Your own state is not on file, so the tax of this sale cannot be split.');
    has(ask, 'read the lines again.</span>');
    const bare = load('bank-place.js');
    assert.strictEqual(bare.box.CBBankPlace.postedHtml({ state: 'QLD' }), '<span class="bd-note" data-testid="bd-place-posted">Recorded as a sale in QLD.</span>');
  });

  await say('ratedOutputKeysOf: the tax in minor units, each head converted, the rate when above zero, and the place only when it was given rather than assumed', async () => {
    const p = load('bank-place.js', { CBMoney: { toMinor: (amount) => Math.round(Number(amount) * 100) } });
    const keys = (tax) => p.box.CBBankPlace.ratedOutputKeysOf({ currency: 'INR', tax });
    same(keys({ tax_minor: 1000, rate: 10, heads: { rate: 10, cgst: '5.00', sgst: '5.00' }, place_of_supply: { state: 'KA' } }), { output_tax_minor: 1000, output_tax_heads_minor: { cgst: 500, sgst: 500 }, tax_rate: '10', place_of_supply: 'KA' });
    same(keys({ tax_minor: 0, rate: 0, place_of_supply: { state: 'KA', assumed: true } }), { output_tax_minor: 0, output_tax_heads_minor: {} });
    same(keys({ tax_minor: 90, heads: { rate: 18 } }), { output_tax_minor: 90, output_tax_heads_minor: {}, tax_rate: '18' });
    same(keys({ tax_minor: 5, rate: 5, place_of_supply: {} }), { output_tax_minor: 5, output_tax_heads_minor: {}, tax_rate: '5' });
  });

  const PARSED = { account: '123', from: '2026-01-01', to: '2026-01-31', opening_minor: 1000, opening_worked_minor: 1000, closing_minor: 2000, currency: 'USD', lines: [{ i: 0 }, { i: 1 }, { i: 2 }] };

  await say('CBBankPreviewCheck.check: no engine means no check; the engine is given the statement, the lines held and the answers; a refusal says why, a confirmed one does not', async () => {
    const seen = [];
    const make = (result, extra) => load('bank-preview-check.js', {}).box.CBBankPreviewCheck.check(Object.assign({ currency: 'AUD', checkInput: (o) => ({ extra: o.parsed.account }), engine: { statementCheck: { check: (input) => { seen.push(input); return result; } } } }, extra || {}), { parsed: PARSED, chosenAccount: 'B1', confirmed: ['c1'] }, { held: { 1: true } });
    const check = load('bank-preview-check.js').box.CBBankPreviewCheck;
    same(check.check({}, {}, {}), { check: null, refusal: null });
    same(check.check({ checkInput: () => ({}), engine: {} }, {}, {}), { check: null, refusal: null });
    const ok = make({ verdict: 'ok', items: [] });
    same(ok, { check: { verdict: 'ok', items: [] }, refusal: null });
    const input = seen[0];
    same([input.currency, input.statement.account, input.statement.currency, input.statement.closing_minor, input.matched, input.chosen_account_id, input.confirmed, input.extra, input.lines.length], ['AUD', '123', 'USD', 2000, [false, true, false], 'B1', ['c1'], '123', 3]);
    make({ verdict: 'ok' }, { statementCurrency: () => 'NZD' });
    assert.strictEqual(seen[1].statement.currency, 'NZD');
    const bare = load('bank-preview-check.js').box.CBBankPreviewCheck.check({ currency: 'AUD', checkInput: () => ({}), engine: { statementCheck: { check: (i) => { seen.push(i); return { verdict: 'ok' }; } } } }, { parsed: Object.assign({}, PARSED, { currency: undefined }) }, {});
    assert.strictEqual(bare.refusal, null);
    same([seen[2].chosen_account_id, seen[2].confirmed, seen[2].statement.currency], [undefined, [], null]);
    same(make({ ok: false, why: 'Bad file' }), { check: null, refusal: 'Bad file' });
    same(make({ ok: false }), { check: null, refusal: 'This statement could not be checked, so nothing is added.' });
    same(make(undefined), { check: null, refusal: 'This statement could not be checked, so nothing is added.' });
    const items = [{ level: 'refuse', confirmed: false, why: 'Opening is wrong.' }, { level: 'refuse', confirmed: true, why: 'Skipped.' }, { level: 'warn', why: 'Only a warning.' }, { level: 'refuse', why: 'Closing is wrong.' }];
    assert.strictEqual(make({ verdict: 'refuse', items }).refusal, 'Opening is wrong. Closing is wrong.');
    assert.strictEqual(make({ verdict: 'refuse', items: [items[1]] }).refusal, null);
    assert.strictEqual(make({ verdict: 'warn', items }).refusal, null);
  });

  await say('alreadyByLine and pendingCodes: the why of each line already in the books, by its index; the codes still pending', async () => {
    const check = load('bank-preview-check.js').box.CBBankPreviewCheck;
    same(check.alreadyByLine({ already: { per_line: [{ i: 2, why: 'Same money' }, { i: 5, why: 'Seen' }] } }), { 2: 'Same money', 5: 'Seen' });
    same(check.alreadyByLine(null), {});
    same(check.alreadyByLine({ already: {} }), {});
    same(check.pendingCodes({ pending: ['a', 'b'] }), ['a', 'b']);
    same(check.pendingCodes(null), []);
  });

  const reach = (extra) => load('bank-preview-reach.js', { CBBankPreviewLine: { minorOf: (m) => +m || 0, moneyText: (v, c) => c + ' ' + v, dateText: (d) => 'D' + d } }).box.CBBankPreviewReach;
  const PRE = () => ({
    items: [{ key: 'a', ready: true, party: { status: 'new', name: 'Acme', kind: 'supplier' } }, { key: 'b', ready: true, closed: true, party: { status: 'new', name: 'ACME', kind: 'supplier' } }, { key: 'c', closed: true }, { key: 'd', ready: true, party: { status: 'new', name: 'Acme', kind: 'customer' } }, { key: 'e', ready: true, party: { status: 'known', name: 'Zed' } }],
    results: { d: { ok: true } }, projection: { currency: 'AUD', totals: { in: 1000, out: 400, tax: 90, from: '2026-01-01', to: '2026-01-31' }, counts: { needs_you: 3 } },
  });

  await say('readyItems and newPartyCount: the lines ready and not yet added (all of them, or only the one being asked); the same new party counted once', async () => {
    const r = reach();
    const preview = PRE();
    same(r.readyItems(preview).map((i) => i.key), ['a', 'b', 'e']);
    preview.only = 'e';
    same(r.readyItems(preview).map((i) => i.key), ['e']);
    same(r.readyItems(preview, true).map((i) => i.key), ['a', 'b', 'e']);
    preview.results.b = { same: true };
    same(r.readyItems(preview, true).map((i) => i.key), ['a', 'e']);
    delete preview.only;
    assert.strictEqual(r.newPartyCount(PRE()), 1, 'Acme and ACME of one kind are one party; the customer one was added already');
    const two = PRE(); delete two.results.d;
    assert.strictEqual(r.newPartyCount(two), 2);
  });

  await say('reachOf and oneLineReach: nothing without a projection; the statement\'s totals with the closed lines held back; one line alone; confirmWords says it in sentences', async () => {
    const r = reach();
    assert.strictEqual(r.reachOf({ items: [] }), null);
    same(r.reachOf(PRE()), { currency: 'AUD', count: 3, in: 1000, out: 400, tax: 90, from: '2026-01-01', to: '2026-01-31', needs_you: 1, closed: 2, newParties: 1 });
    const lone = PRE(); lone.only = 'e'; lone.items[4].line = { credit_minor: 500, date: '2026-01-09' }; lone.items[4].tax = { tax_minor: 45 };
    same(r.reachOf(lone), { currency: 'AUD', count: 1, in: 500, out: 0, tax: 45, from: '2026-01-09', to: '2026-01-09', needs_you: 0, closed: 0, newParties: 0, single: true });
    same(r.oneLineReach({ projection: { currency: 'NZD' }, items: [] }, undefined), { currency: 'NZD', count: 0, in: 0, out: 0, tax: 0, from: null, to: null, needs_you: 0, closed: 0, newParties: 0, single: true });
    const words = r.confirmWords({ currency: 'AUD', count: 2, in: 1000, out: 400, tax: 90, from: '2026-01-01', to: '2026-01-31', needs_you: 1, closed: 2, newParties: 2 });
    assert.strictEqual(words.title, 'Add 2 entries to your books?');
    same(words.lines, ['Money in: AUD 1000', 'Money out: AUD 400', 'Tax inside these entries: AUD 90', 'Dated: D2026-01-01 to D2026-01-31', 'Currency: AUD', '2 new parties made first', '1 still need you; they are left out for now. 2 in a closed month are held back.']);
    const one = r.confirmWords({ currency: 'AUD', count: 1, in: 5, out: 0, tax: 0, from: '2026-01-02', to: '2026-01-02', needs_you: 0, closed: 0, newParties: 1, single: true }, (v) => '$' + v);
    assert.strictEqual(one.title, 'Add 1 entry to your books?');
    same(one.lines, ['Money in: $5', 'Money out: $0', 'Dated: D2026-01-02', 'Currency: AUD', '1 new party made first']);
  });

  await say('answers kept across a re-read: taking one back clears what it decided, the answers are carried over and the ones given since win', async () => {
    const r = reach();
    const preview = { resolved: { k: 1, z: 2 }, resolveRefusal: { k: 1 }, supplier: { k: 1 }, heads: { k: 1 }, results: { k: { needs: 'party' }, z: { needs: 'party' } } };
    r.takeAnswerBack(preview, 'k');
    same([preview.resolved, preview.resolveRefusal, preview.supplier, preview.heads, Object.keys(preview.results)], [{ z: 2 }, {}, {}, {}, ['z']]);
    const kept = { resolved: {}, supplier: {}, heads: {}, resolveRefusal: {}, results: { k: { ok: true } } };
    r.takeAnswerBack(Object.assign({}, kept), 'k');
    assert.ok(kept.results.k, 'a line that was added keeps its result');
    const old = { partyEdits: { a: 1 }, resolved: { r: 1, s: 1 } };
    const carried = r.carryAnswers(old);
    same(carried.partyEdits, { a: 1 });
    assert.notStrictEqual(carried.partyEdits, old.partyEdits);
    same(carried.loan, {});
    const fresh = { resolved: { s: 2 } };
    r.adoptAnswers(fresh, carried);
    same(fresh.resolved, { r: 1, s: 2 });
    same(fresh.partyEdits, { a: 1 });
    r.adoptAnswers(fresh, null);
    same(fresh.resolved, { r: 1, s: 2 });
  });

  const post = (extra) => load('bank-preview-post.js', extra).box.CBBankPreviewPost;
  const mk = () => ({ billPick: { k: { against_ref: 'B1' } }, notBill: {}, dupAck: { k: [1] }, ticks: { k: true }, interest: { k: 50 }, loan: { k: 'L1' }, results: {} });

  await say('resultOf and itemForPost: the reply as a result (added, held, a duplicate, or why not with what the line is asking); the item sent with its bill, tick, interest, loan and currency', async () => {
    const p = post();
    same(p.resultOf({ ok: true, held: true, entry_no: 'JE1', posting_date: '2026-01-02', place_of_supply: 'QLD' }), { ok: true, held: true, duplicate: false, entry_no: 'JE1', posting_date: '2026-01-02', place_of_supply: 'QLD' });
    same(p.resultOf({ ok: true, duplicate: 1 }), { ok: true, held: false, duplicate: true, entry_no: null, posting_date: null, place_of_supply: null });
    same(p.resultOf({ why: 'No', code: 'X', needs: 'tax_kind', bill: { n: 1 }, via: 'event', warnings: [1], onBank: true }), { ok: false, why: 'No', code: 'X', needs: 'tax_kind', bill: { n: 1 }, via: 'event', warnings: [1], onBank: true });
    same(p.resultOf(undefined), { ok: false, why: 'Not added.' });
    same(p.resultOf({ needs: 'x' }), { ok: false, why: 'Not added.', needs: 'x', bill: null, via: null, warnings: null, onBank: false });
    const sent = p.itemForPost({ currency: 'AUD' }, mk(), { key: 'k', event: { type: 'payment_made' } });
    same([sent.against, sent.ack, sent.ticked, sent.interestMinor, sent.loanRef, sent.currency, sent.notThisBill], [[{ against_ref: 'B1' }], [1], true, 50, 'L1', 'AUD', undefined]);
    const got = p.itemForPost({ currency: 'AUD' }, mk(), { key: 'k', event: { type: 'payment_received' } });
    assert.strictEqual(got.against, undefined, 'a receipt carries the bill in its own proposal');
    const not = mk(); not.notBill.k = true; not.ticks = {};
    const n = p.itemForPost({ currency: 'AUD' }, not, { key: 'k' });
    same([n.notThisBill, n.ticked], [true, false]);
  });

  await say('postOne: the reply or the failure becomes the line\'s result', async () => {
    const p = post();
    const preview = mk();
    await p.postOne({ currency: 'AUD', post: async (item) => ({ ok: true, entry_no: 'JE' + item.key }) }, preview, { key: 'k' });
    assert.strictEqual(preview.results.k.entry_no, 'JEk');
    await p.postOne({ currency: 'AUD', post: async () => { throw new Error('Closed month'); } }, preview, { key: 'k' });
    same(preview.results.k, { ok: false, why: 'Closed month' });
    await p.postOne({ currency: 'AUD', post: async () => { throw {}; } }, preview, { key: 'k' });
    same(preview.results.k, { ok: false, why: 'Not added.' });
  });

  await say('markTwins: a second line with the same party, day and amount is a twin only when the statement\'s printed balances prove it (either direction); no party or no balances is never a twin', async () => {
    const p = post();
    const todo = (party) => [{ i: 0, party, line: { date: 'd', credit_minor: 100 } }, { i: 1, party, line: { date: 'd', credit_minor: 100 } }];
    const down = { parsed: { lines: [{ balance_minor: 1000, credit_minor: 100 }, { balance_minor: 1100, credit_minor: 100 }] } };
    same(p.markTwins(todo({ id: 'p1' }), down).map((i) => !!i.twin), [false, true]);
    const up = { parsed: { lines: [{ balance_minor: 1100, credit_minor: 100 }, { balance_minor: 1000, credit_minor: 100 }] } };
    same(p.markTwins(todo({ id: 'p1' }), up).map((i) => !!i.twin), [false, true]);
    const broken = { parsed: { lines: [{ balance_minor: 1000, credit_minor: 100 }, { balance_minor: 1300, credit_minor: 100 }] } };
    same(p.markTwins(todo({ id: 'p1' }), broken).map((i) => !!i.twin), [false, false]);
    const blank = { parsed: { lines: [{ credit_minor: 100 }, { credit_minor: 100 }] } };
    same(p.markTwins(todo({ id: 'p1' }), blank).map((i) => !!i.twin), [false, false]);
    same(p.markTwins(todo({}), down).map((i) => !!i.twin), [false, false]);
    same(p.markTwins(todo({ id: 'p1' }), {}).map((i) => !!i.twin), [false, false]);
    const fresh = todo({ status: 'new', kind: 'supplier', name: 'ACME' });
    fresh[0].party.name = 'Acme';
    same(p.markTwins(fresh, down).map((i) => !!i.twin), [false, true], 'a new party is told by kind and lower-case name');
    const free = todo({ id: 'p1' }); free[1].line.credit_minor = 0; free[0].line.credit_minor = 0;
    same(p.markTwins(free, { parsed: { lines: [{ balance_minor: 5 }, { balance_minor: 5 }] } }).map((i) => !!i.twin), [false, false], 'no money moved is no proof');
  });

  await say('dupMethods: "same money" ends a line as already recorded (only for a receipt on the bank), "second payment" keeps the warnings as an acknowledgement and projects again', async () => {
    const p = post();
    const preview = { results: { k: { needs: 'same_again', onBank: true, warnings: [{}, { entry_no: 'JE9', code: 'dup', over_minor: 5 }] }, off: { needs: 'same_again', onBank: false, warnings: [] }, z: { ok: true } }, dupAck: {} };
    const calls = [];
    const m = p.dupMethods({ o: 1 }, preview, (opts, pre) => calls.push([opts.o, pre === preview]));
    same(m.sameMoney('z'), { ok: false, why: 'This line is not asking about money already recorded.' });
    same(m.sameMoney('off'), { ok: false, why: 'That receipt was not recorded to the bank: it is not the same money.' });
    same(m.sameMoney('k'), { ok: true });
    same(preview.results.k, { ok: false, same: true, why: 'Already recorded as JE9. Nothing is added.' });
    preview.results.q = { needs: 'same_again', onBank: true, warnings: [] };
    m.sameMoney('q');
    assert.strictEqual(preview.results.q.why, 'Already recorded. Nothing is added.');
    same(m.secondPayment('z'), { ok: false, why: 'This line is not asking about money already recorded.' });
    preview.results.k = { needs: 'same_again', warnings: [{ code: 'dup', over_minor: 5, extra: 1 }] };
    same(m.secondPayment('k'), { ok: true });
    same(preview.dupAck.k, [{ code: 'dup', over_minor: 5 }]);
    assert.strictEqual(preview.results.k, undefined);
    same(calls, [[1, true]]);
  });

  await say('tally, runFrom and postRun: lines tried, added and failed (a held line is not added, a "same again" line is asking, not failed); a batch of up to 100 batchable lines; the batch reply read line by line', async () => {
    const p = post();
    const preview = { results: { a: { ok: true }, b: { ok: true }, c: { ok: true }, d: { needs: 'same_again' }, e: { ok: false } } };
    const todo = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key }));
    same(p.tally(preview, todo, [todo[3], todo[4]], 1), { tried: 5, added: 2, failed: 1, asking: 1 });
    same(p.tally({ results: { a: { ok: true } } }, [{ key: 'a' }], [], 3), { tried: 1, added: 0, failed: 0 });
    assert.strictEqual(p.BATCH_MAX, 100);
    const list = [{ b: 1 }, { b: 1 }, { b: 0 }, { b: 1 }];
    const opts = { post: { batchable: (item) => !!item.b } };
    assert.strictEqual(p.runFrom(opts, list, 0, true).length, 2);
    assert.strictEqual(p.runFrom(opts, list, 3, true).length, 1);
    assert.strictEqual(p.runFrom(opts, list, 0, false).length, 0);
    assert.strictEqual(p.runFrom(opts, Array.from({ length: 150 }, () => ({ b: 1 })), 0, true).length, 100);
    const sentBack = [];
    const many = { currency: 'AUD', post: { many: async (items) => { sentBack.push(items.length); return [{ ok: true, entry_no: 'J1' }, { ok: false, why: 'Closed' }]; } } };
    const pre = mk(); const lines = [];
    const run = [{ key: 'x' }, { key: 'y' }];
    assert.strictEqual(await p.postRun(many, pre, run, (item, result) => lines.push([item.key, result.ok])), true);
    same(sentBack, [2]);
    same(pre.results, { x: { ok: true, held: false, duplicate: false, entry_no: 'J1', posting_date: null, place_of_supply: null }, y: { ok: false, why: 'Closed' } });
    same(lines, [['x', true], ['y', false]]);
    const wrong = { currency: 'AUD', post: { many: async () => [{ ok: true }] } };
    assert.strictEqual(await p.postRun(wrong, mk(), run), false);
    const loud = load('bank-preview-post.js');
    const down = { currency: 'AUD', post: { many: async () => { throw new Error('no batch'); } } };
    assert.strictEqual(await loud.box.CBBankPreviewPost.postRun(down, mk(), run), false);
    same(loud.log.quiet, [['bank-preview: the many-lines call could not be used, the lines go one at a time', 'no batch']]);
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
