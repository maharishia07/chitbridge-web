/* tests/bank-signoff-items-bnk4.test.cjs: BNK-new-4 (P1, web half). The sign-off must not ask the server to trust a figure from the browser alone:
 * it carries the BOOK entries the page lists as outstanding (timing_items: [{ entry_id }], no amounts), the full 64-hex file hash beside the short one, and it waits for the mark queue.
 * Runs the real cap-bank-signoff.js + cap-bank-store.js (+ the real engine: explain and brs) in a vm with a stub page. HAND-COMPUTED figures below.
 *   Statement 10-30 Nov: S1 in 100.00 (10 Nov), S2 out 25.00 (12 Nov), S3 out 40.00 (16 Nov, an entry was POSTED from this line).
 *   Closing: bank 35.00 (100.00 - 25.00 - 40.00); books at 30 Nov 28.00 (100.00 - 25.00 - 7.00 - 40.00); 28.00 + the 7.00 cheque = 35.00: tied, difference 0.
 *   Books: E1 Dr 100.00 · E2 Cr 25.00 · E3 Cr 7.00 cheque not yet presented, 20 Nov (a second, zero-net line of E3 on 21 Nov) · E4 Dr 9.00 dated 2 Dec · E5 Cr 40.00 posted from S3 · E6 Cr 3.00 dated 1 Dec.
 *   E1, E2, E5 are matched; E3 is the one outstanding item in range (listed once); E4 and E6 are after the statement end, so they are no reconciling items at 30 Nov. timing_items = [{ entry_id: 'E3' }].
 * Run: node tests/bank-signoff-items-bnk4.test.cjs   (CI / a booked box only) */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const P = path.join(__dirname, '..', 'public') + '/';
let pass = 0, fail = 0;
const queue = [];
const t = (name, fn) => queue.push([name, fn]);
const TEXT = 'Date,Memo,Amount\n10/11/2026,SALE,100.00\n', FULL = require('crypto').createHash('sha256').update(TEXT).digest('hex'), SHORT = FULL.slice(0, 16);
const L = (id, date, dr, cr, no) => ({ entry_id: id, ref: no, date, dr_minor: dr, cr_minor: cr, what: 'n ' + no }); /* the api's ledger reply line */
const mapped = (raw) => raw.map((item, index) => ({ id: String(item.ref) + '#' + index, date: item.date, dr_minor: item.dr_minor, cr_minor: item.cr_minor, narration: item.what, entry_no: item.ref })); /* what bankLedger() makes of it */
const RAW = [L('E1', '2026-11-10', 10000, 0, 'J1'), L('E2', '2026-11-12', 0, 2500, 'J2'), L('E3', '2026-11-20', 0, 700, 'J3'), L('E4', '2026-12-02', 900, 0, 'J4'), L('E5', '2026-11-16', 0, 4000, 'J5'), L('E6', '2026-12-01', 0, 300, 'J6'), L('E3', '2026-11-21', 0, 0, 'J3')];
const LINES = [{ date: '2026-11-16', narration: 'POSTED FROM HERE', debit_minor: 4000, credit_minor: 0 }, { date: '2026-11-10', narration: 'SALE', debit_minor: 0, credit_minor: 10000 }, { date: '2026-11-12', narration: 'RENT', debit_minor: 2500, credit_minor: 0 }];

function page(opts) {
  opts = opts || {};
  const calls = [], toasts = [];
  const ctx = { console, setTimeout, tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m)), bksE: (s) => String(s), bkbE: (s) => String(s), bkDate: (d) => d, bkCur: () => 'AUD', bkMoney: (n) => String(n), bkbFig: (n) => String(n),
    bkbBound: () => true, bkQuiet() {}, toast: (s) => toasts.push(s), EP: {}, calls, toasts,
    api: (name, o) => { calls.push({ name, body: o && o.body }); return opts.api ? opts.api(name, o) : Promise.resolve({ ok: true, statement: o && o.body }); },
    CBAction: { run: async (btn, fn) => ({ ok: true, value: await fn() }) },
    crypto: require('crypto').webcrypto, TextEncoder, Uint8Array,
    BANK_PAGE: { to: '2026-11-30', counts: { needs_you: 0 }, text: TEXT, ledgerRaw: { lines: [] }, file: { name: 'x.csv', hash: SHORT } } };
  ctx.window = ctx; ctx.self = ctx; ctx.document = { addEventListener() {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  vm.createContext(ctx);
  for (const engine of ['tax', 'money', 'bank-files', 'bank-json', 'bank-entry', 'bank-recon-match', 'bank-brs', 'bank-recon']) vm.runInContext(fs.readFileSync(P + 'engine/' + engine + '.js', 'utf8'), ctx, { filename: engine + '.js' }); /* the engine as the page loads it (CBRegulation lives in tax.js) */
  vm.runInContext(fs.readFileSync(P + 'app/cap-bank-home.js', 'utf8').match(/const bkhSignOffOrder = .*;/)[0], ctx);
  vm.runInContext(fs.readFileSync(P + 'app/cap-bank-signoff.js', 'utf8'), ctx, { filename: 'cap-bank-signoff.js' });
  vm.runInContext(fs.readFileSync(P + 'app/cap-bank-store.js', 'utf8'), ctx, { filename: 'cap-bank-store.js' });
  vm.runInContext(fs.readFileSync(P + 'app/cap-bank-brs.js', 'utf8'), ctx, { filename: 'cap-bank-brs.js' }); /* bankStoreMissingWords (MSC-030) */
  vm.runInContext("bankStoreState.mode = 'server'; bankStoreState.view = { acct: '1500', stmtAcct: '1500', from: '2026-11-01', to: '2026-11-30', parsed: { to: '2026-11-30', lines: [], closing_minor: 7500 }, file: BANK_PAGE.file, brs: { ok: true, bank_balance_minor: 7500, book_balance_minor: 8200, computed_bank_minor: 7500, difference_minor: 0, issued_not_presented: [], deposited_not_credited: [] }, ledgerRaw: { opening_minor: 0, currency: 'AUD', asat: { opening_minor: 0 } } };", ctx);
  return ctx;
}
function run(ctx, code) { return vm.runInContext(code, ctx); }
/** the page's state after the engine explained the fixture: the real explain, then the real brs over its unmatched lines (what bankExplain and bankBrs do) */
function explained(ctx, raw, lines) {
  ctx.__raw = raw; ctx.__lines = lines; ctx.__ledger = mapped(raw);
  run(ctx, "globalThis.__ex = CBBankRecon.explain(__lines, __ledger, [], { window_days: 3, line_refs: ['r1', 'r2', 'r3'], posted: { r1: 'J5' }, country: 'AU' }); BANK_PAGE.ledgerRaw = { lines: __raw }; BANK_PAGE.ledger = __ledger;");
  run(ctx, "bankStoreState.view.brs = CBBankRecon.brs({ asOf: BANK_PAGE.to, bookBalance_minor: 2800, bankBalance_minor: 3500, unmatched_ledger: __ex.unmatched_ledger || [], unmatched_stmt: [], country: 'AU' }); BANK_PAGE.brs = bankStoreState.view.brs");
  return ctx;
}

t('a listed id and an auto-matched, accepted or posted-from-line id never overlap; only the in-range outstanding entry is listed, once (real engine)', () => {
  const ctx = explained(page(), RAW, LINES);
  const listed = Array.from(run(ctx, 'bankSoTimingItems()')).map((item) => item.entry_id);
  assert.deepStrictEqual(listed, ['E3'], 'only the cheque not yet presented (E3), once; E4 and E6 are dated after the statement end; E5 is paired to its own statement line; the zero-net second line of E3 is no item');
  const matched = Array.from([].concat.apply([], run(ctx, '__ex.rows').map((row) => row.ledger || []))).map((id) => String(id).split('#')[0]).map((no) => RAW.filter((l) => l.ref === no)[0].entry_id);
  ['E1', 'E2', 'E5'].forEach((id) => assert.ok(matched.indexOf(id) >= 0, id + ' is matched by the engine (' + matched + ')'));
  assert.ok(!listed.some((id) => matched.indexOf(id) >= 0), 'no entry is both matched and listed');
  assert.strictEqual(run(ctx, 'bankSoMissingIds()'), 0);
});
t('the list IS the BRS\'s own lists (the figure and the sign-off name the same lines): same count, no second filter', () => {
  const ctx = explained(page(), RAW, LINES);
  const worked = run(ctx, 'bankStoreState.view.brs');
  assert.strictEqual(worked.issued_not_presented.length + worked.deposited_not_credited.length, 1, 'the BRS lists exactly the one cheque');
  assert.strictEqual(run(ctx, 'bankSoTimingItems().length'), 1);
  const src = fs.readFileSync(P + 'app/cap-bank-signoff.js', 'utf8');
  assert.ok(/issued_not_presented/.test(src) && !/unmatched_ledger/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'bankSoListed reads the BRS result, never the unmatched list again');
});
t('[] is sent when nothing is listed, and the items carry an entry_id only (no amounts)', () => {
  assert.deepStrictEqual(Array.from(run(page(), 'bankStoreBody().timing_items')), []);
  const some = explained(page(), RAW, LINES);
  const sent = run(some, 'bankStoreBody().timing_items');
  assert.strictEqual(JSON.stringify(sent), JSON.stringify([{ entry_id: 'E3' }]));
});
t('a listed line whose entry id the ledger read did not carry (an older api) is not sent as a guess: Sign off says so and does not go', async () => {
  const ctx = explained(page(), RAW.map((l) => Object.assign({}, l, { entry_id: undefined })), LINES);
  assert.strictEqual(run(ctx, 'bankSoMissingIds()'), 1);
  await run(ctx, 'bankStoreSignOff(null)');
  assert.ok(!ctx.calls.some((c) => c.name === 'booksBankStatements'), 'not sent');
  assert.ok(ctx.toasts.length === 1 && /entry/i.test(ctx.toasts[0]), 'said in words: ' + ctx.toasts);
});
t('the full 64-hex hash goes as file_sha256, made from the file text the page holds; file_hash stays the short one (the marks\' key)', async () => {
  const ctx = page();
  await run(ctx, 'bankStoreSignOff(null)');
  const sent = ctx.calls.filter((c) => c.name === 'booksBankStatements')[0].body;
  assert.strictEqual(sent.file_sha256, FULL);
  assert.ok(/^[0-9a-f]{64}$/.test(sent.file_sha256));
  assert.strictEqual(sent.file_hash, SHORT, 'marks stay keyed on the short hash');
  assert.deepStrictEqual(Array.from(sent.timing_items), [], '[] when nothing is listed');
});
t('no sha256 can be made (no crypto, or no text held): file_sha256 is never made up, Sign off stays shut with a sentence and sends nothing', async () => {
  const ctx = page();
  ctx.crypto = undefined;
  await run(ctx, 'bankStoreSignOff(null)');
  assert.ok(!ctx.calls.some((c) => c.name === 'booksBankStatements'), 'not sent');
  assert.ok(/statement file/i.test(ctx.toasts.join(' ')), 'said in words: ' + ctx.toasts);
  assert.strictEqual(run(ctx, 'bankStoreBody().file_sha256'), undefined);
  const noText = page();
  run(noText, 'BANK_PAGE.text = null');
  await run(noText, 'bankStoreSignOff(null)');
  assert.ok(!noText.calls.some((c) => c.name === 'booksBankStatements'), 'no text held: not sent either');
});
t('sign-off with a mark still being sent waits for it, then goes once', async () => {
  let release; const gate = new Promise((resolve) => { release = resolve; });
  const ctx = page({ api: (name) => (name === 'booksBankMarks' ? gate.then(() => ({ ok: true })) : Promise.resolve({ ok: true, statement: {} })) });
  run(ctx, "bankStoreAppend({ act: 'note', key: 'k1', text: 'x' })");
  const done = run(ctx, 'bankStoreSignOff(null)');
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(!ctx.calls.some((c) => c.name === 'booksBankStatements'), 'not sent while the mark is in flight');
  release();
  await done;
  assert.strictEqual(ctx.calls.filter((c) => c.name === 'booksBankStatements').length, 1, 'sent once after the queue emptied');
});
t('sign-off with a mark that failed to send is NOT sent; a sentence and a Retry stand; Retry re-sends and opens it', async () => {
  let down = true;
  const ctx = page({ api: (name) => (name === 'booksBankMarks' ? (down ? Promise.reject(Object.assign(new Error('Could not reach'), { status: 500 })) : Promise.resolve({ ok: true })) : Promise.resolve({ ok: true, statement: {} })) });
  run(ctx, "bankStoreAppend({ act: 'note', key: 'k1', text: 'x' })");
  await run(ctx, 'bankStoreState.chain');
  await run(ctx, 'bankStoreSignOff(null)');
  assert.ok(!ctx.calls.some((c) => c.name === 'booksBankStatements'), 'a failed mark: nothing sent');
  assert.ok(ctx.toasts.length >= 1 && /did not save/i.test(ctx.toasts.join(' ')), 'said in words: ' + ctx.toasts);
  const button = run(ctx, 'bankStoreSignButton()');
  assert.ok(!/data-testid="bank-signoff"/.test(button) && /data-testid="bank-marks-retry"[^>]*onclick="bankSoRetry\(\)"/.test(button), 'Sign off is not offered: the one button now reads Retry (same control, same code)');
  assert.ok(/data-testid="bank-marks-why"/.test(button) && /did not save/i.test(button), 'and the sentence stands beside it');
  assert.strictEqual((button.match(/data-cbsid=/g) || []).length, 1, 'no second control, no new code');
  down = false;
  await run(ctx, 'bankSoRetry()');
  await run(ctx, 'bankStoreState.chain');
  assert.strictEqual(run(ctx, 'bankSoStuckWords()'), '', 'after Retry the queue is clean');
  await run(ctx, 'bankStoreSignOff(null)');
  assert.strictEqual(ctx.calls.filter((c) => c.name === 'booksBankStatements').length, 1);
});
t('a record not set up (503) keeps the marks on the device and blocks nothing (as today)', async () => {
  const ctx = page({ api: (name) => (name === 'booksBankMarks' ? Promise.reject(Object.assign(new Error('arrives after the next update'), { status: 503 })) : Promise.resolve({ ok: true, statement: {} })) });
  run(ctx, "bankStoreAppend({ act: 'note', key: 'k1', text: 'x' })");
  await run(ctx, 'bankStoreState.chain');
  assert.strictEqual(run(ctx, 'bankSoStuckWords()'), '', 'device mode is no block');
});
t('the refusal words of the server reach the person (the sign-off adds no handler of its own that would swallow them)', () => {
  const shell = fs.readFileSync(P + 'app/accounts-shell.js', 'utf8'), a = shell.indexOf('function actWords'), b = shell.indexOf('function actSay');
  const ctx = { tx: (s) => s, isKeptKeyWords: undefined };
  vm.createContext(ctx);
  vm.runInContext(shell.slice(a, b) + '\nthis.words = actWords;', ctx);
  for (const words of ['The bank and your books differ by 7.00. Explain the lines.', 'These listed items are not in the books: BANK_SIGNOFF_NET_UNPROVEN', 'The statement file differs from the one the marks were made on: BANK_SIGNOFF_CLOSING_DIFFERS']) {
    assert.strictEqual(ctx.words({ status: 409, message: words }, 'Could not sign off'), words, 'a 409 with words is shown as the server wrote it');
  }
  const store = fs.readFileSync(P + 'app/cap-bank-store.js', 'utf8');
  assert.ok(/CBAction\.run\(btn, \(\) =>/.test(store) && !/onFail/.test(store.slice(store.indexOf('function bankStoreSignOff'), store.indexOf('/* ── what is drawn'))), 'bankStoreSignOff leaves the failure to CBAction (the words shown)');
});
t('lines told (seen at the bank, no entry yet) and asked (waiting) keep Sign off shut and are counted in unmatched_lines: one told, one asked, both, none', async () => {
  const cases = [[{ needs_you: 0, told: 1, asked: 0 }, 1], [{ needs_you: 0, told: 0, asked: 1 }, 1], [{ needs_you: 0, told: 1, asked: 1 }, 2], [{ needs_you: 0, told: 0, asked: 0 }, 0], [{ needs_you: 1, told: 1, asked: 1 }, 3]];
  for (const [counts, total] of cases) {
    const ctx = page();
    ctx.BANK_PAGE.counts = counts;
    assert.strictEqual(run(ctx, 'bankStoreBody().unmatched_lines'), total, JSON.stringify(counts) + ' counted');
    const button = run(ctx, 'bankStoreSignButton()');
    if (!total) { assert.ok(!/disabled/.test(button.split('>')[0]), 'none: open'); continue; }
    assert.ok(/data-testid="bank-signoff"[^>]*disabled/.test(button) || /disabled[^>]*data-testid="bank-signoff"/.test(button), total + ': shut');
    assert.ok(new RegExp(total + ' lines? (is|are) not in your books yet').test(button) && /Not in your books/.test(button), 'the sentence counts them and names the filter');
    assert.strictEqual((button.match(/data-cbsid=/g) || []).length, 1, 'no new control code');
    await run(ctx, 'bankStoreSignOff(null)');
    assert.ok(!ctx.calls.some((c) => c.name === 'booksBankStatements'), 'a press that survives a repaint is not sent');
    assert.strictEqual(counts.needs_you, run(ctx, 'BANK_PAGE.counts.needs_you'), 'needs_you itself is left as it was');
  }
});
t('each reason shuts Sign off with its OWN words, all from bankSoWhyShut: lines not read (key left out, never 0), told, asked, a listed line with no amount', () => {
  const said = {};
  const unread = page(); unread.BANK_PAGE.counts = undefined;
  assert.ok(!('unmatched_lines' in JSON.parse(run(unread, 'JSON.stringify(bankStoreBody())'))), 'lines not read: the key is left out of the body, not 0');
  said.unread = run(unread, 'bankSoWhyShut()');
  const told = page(); told.BANK_PAGE.counts = { needs_you: 0, told: 1, asked: 0 }; said.told = run(told, 'bankSoWhyShut()');
  const asked = page(); asked.BANK_PAGE.counts = { needs_you: 0, told: 0, asked: 1 }; said.asked = run(asked, 'bankSoWhyShut()');
  const waiting = page(); waiting.BANK_PAGE.counts = { needs_you: 1, told: 0, asked: 0 }; waiting.BANK_PAGE.rows = [{ status: 'bank-only', waiting: true, i: 0 }]; said.waiting = run(waiting, 'bankSoWhyShut()'); /* ACC-447b: an adviser's Add the owner has not accepted: not in the books */
  assert.strictEqual(run(waiting, 'bankSoNotInBooks()'), 1, 'the waiting line is counted once, inside needs you');
  assert.ok(/1 line waits for the owner to accept/.test(said.waiting), 'waiting has its own words: ' + said.waiting);
  const mix = page(); mix.BANK_PAGE.counts = { needs_you: 2, told: 1, asked: 0 }; mix.BANK_PAGE.rows = [{ status: 'bank-only', waiting: true, i: 0 }, { status: 'bank-only', i: 1 }];
  assert.strictEqual(run(mix, 'bankSoNotInBooks()'), 3);
  assert.ok(/1 needs you, 1 told[^,]*, 1 waits for the owner to accept/.test(run(mix, 'bankSoWhyShut()')), 'a mix names each kind with its count: ' + run(mix, 'bankSoWhyShut()'));
  const blank = page(); run(blank, "bankStoreState.view.brs.exceptions_missing = [{ side: 'ledger', id: 'E9', date: '2026-11-20', name: 'Rent' }]"); said.noAmount = run(blank, 'bankSoWhyShut()');
  Object.keys(said).forEach((key) => assert.ok(said[key], key + ' shuts Sign off with words'));
  assert.ok(/Rent/.test(said.noAmount) && /no amount/.test(said.noAmount), 'the line with no amount is named: ' + said.noAmount);
  assert.ok(/not read/.test(said.unread), 'unread says so: ' + said.unread);
  assert.strictEqual(new Set(Object.values(said)).size >= 4, true, 'the unread, not-in-books and no-amount words differ');
  [unread, told, asked, waiting, blank].forEach((ctx, i) => assert.ok(/disabled/.test(run(ctx, 'bankStoreSignDisabled(false, false)')), 'the button is shut: case ' + i));
});
t('the api sentence is shown as it comes if it still refuses (409 BANK_SIGNOFF_NET_UNPROVEN)', async () => {
  const ctx = page({ api: (name) => (name === 'booksBankStatements' ? Promise.reject(Object.assign(new Error('The listed items do not explain the gap (BANK_SIGNOFF_NET_UNPROVEN).'), { status: 409 })) : Promise.resolve({ ok: true })) });
  ctx.CBAction = { run: async (btn, fn) => { try { await fn(); } catch (failure) { ctx.toast(failure.message); } } };
  await run(ctx, 'bankStoreSignOff(null)');
  assert.ok(ctx.toasts.some((said) => /BANK_SIGNOFF_NET_UNPROVEN/.test(said)), 'the refusal words reach the person untouched: ' + ctx.toasts);
});
t('a signed month shows its listed items from the answer: "3 items explained 500.00"; nothing when not recorded', () => {
  const ctx = { tx: (x) => x, txf: (x, o) => String(x).replace(/\{(\w+)\}/g, (m, k) => o[k]), console };
  vm.createContext(ctx); ctx.window = ctx;
  vm.runInContext(fs.readFileSync(P + 'app/bank-tb-line.js', 'utf8'), ctx, { filename: 'bank-tb-line.js' });
  const options = { tx: ctx.tx, txf: ctx.txf, money: (n) => (n / 100).toFixed(2) };
  const said = (extra) => ctx.CBBankTbLine.rowWords(Object.assign({ status: 'reconciled', currency: 'AUD', difference_minor: 0 }, extra), options).words;
  assert.strictEqual(said({ timing_items: [{}, {}, {}], timing_minor: 50000 }), 'Tied · 3 items explained 500.00');
  assert.strictEqual(said({ timing_items: [{}], timing_minor: -700 }), 'Tied · 1 item explained 7.00');
  assert.strictEqual(said({ timing_items: null, timing_minor: null }), 'Tied', 'not recorded: nothing');
  assert.strictEqual(said({ timing_items: [], timing_minor: 0 }), 'Tied', 'recorded with none listed: nothing to say');
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n      ' + String(e.stack || e.message).split('\n').slice(0, 5).join(' | ')); }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
