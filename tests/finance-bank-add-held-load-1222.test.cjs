/* finance-bank-add-held-load-1222.test.cjs — T1: the Bank hub "Add a statement" finder (bank-hub-add.js) and the held-bills block of Payables (cap-finance-pay-held.js), LOADED and CALLED (22 Dec 2026, cov-07-1222)
 * OWNS      public/app/bank-hub-add.js: bhdHeld, bhdDayBefore, bhdBanks, bhdBooksAt, bhdCheckAccount, bhdFind, bhdHowWords, bhdRemembered, bhdParse;
 *           public/app/cap-finance-pay-held.js: the bill buttons, the Held section (reading, error, rows, empty), the read of held bills, hold, release, note a difference.
 *           Both load under their REAL absolute file names (the run recorder credits a vm-loaded script only under an absolute path); every answer is worked by hand.
 * CALLED BY the web CI run (node tests/finance-bank-add-held-load-1222.test.cjs); toolset/coverage runrec credits the tested column for a module a passing run executed.
 * RULE      no browser, no network: the page's helpers are small stubs, the api is recorded, CBAction.run is captured and its function and outcome are called by hand.
 *           Not done here (inline in a .html): nothing. The module-level consts of bank-hub-add.js are reached by a second runInContext (a const is not a property of the box).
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
const settle = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };
const txf = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k]);

function page(extra) {
  const log = { api: [], run: [], quiet: [], toast: [], load: [], refresh: 0, checks: [], where: [], parse: [], enOpen: [], reads: [], balances: [] };
  const nodes = {};
  const box = Object.assign({
    console, esc, tx: (s) => s, txf,
    api: async (key, o) => { log.api.push([key, o]); return { proposal: [] }; },
    bkMoney: (m, c) => c + ' ' + (m / 100).toFixed(2), bkDate: (d) => 'D:' + d, bkCur: () => 'AUD', bkRef: () => 'REF1',
    bkWhy: (e, d) => (e && e.message) || d, bkPartyLabel: (id, name) => id + ':' + name, bkQuiet: (k, e) => log.quiet.push([k, e.message]),
    toast: (m) => log.toast.push(m), fpLoad: (f) => log.load.push(f),
    document: { getElementById: (id) => nodes[id] || null },
    CBList: { nextRow: (cells) => 'ROW(' + cells.join('|') + ')' },
    CBAction: { run: (btn, fn, opts) => { log.run.push({ btn, fn, opts }); return 'RUN'; } },
    PAYABLES_TAB: { held: {}, cur: 'INR', note: '', api: { refresh: () => { log.refresh++; } } },
    FP_HELD_WORD: 'On hold',
  }, extra || {});
  box.window = box; box.globalThis = box;
  vm.createContext(box);
  vm.runInContext(require('./said-kit.cjs').SAID, box);
  for (const f of ['bank-preview-check.js', 'bank-hub-add.js', 'cap-finance-pay-held.js']) { /* the page reads a file through the statement check, so it stands first here as on the page */
    const full = path.join(APP, f);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  return { box, log, nodes, run: (code) => vm.runInContext(code, box) };
}

(async () => {
  await say('bhdHeld: the last four the device keeps, or nothing; bhdDayBefore: the ISO day before, across a month and a year', async () => {
    const p = page({ bkbLoad: (key, dflt) => (key === 'acctdetails:B1' ? { last4: 4321 } : key === 'acctdetails:B2' ? {} : null) });
    assert.strictEqual(p.run('bhdHeld("B1")'), '4321');
    assert.strictEqual(p.run('bhdHeld("B2")'), '');
    assert.strictEqual(p.run('bhdHeld("B3")'), '');
    assert.strictEqual(p.run('bhdDayBefore("2026-03-01T10:00:00Z")'), '2026-02-28');
    assert.strictEqual(p.run('bhdDayBefore("2026-01-01")'), '2025-12-31');
    assert.strictEqual(p.run('bhdDayBefore("2028-03-01")'), '2028-02-29');
  });

  await say('bhdBanks: bank ledgers only, without one nobody asked a statement for', async () => {
    const rows = { B1: { na: false }, B2: { na: true } };
    const p = page({ bkstBanks: () => [{ code: 'B1' }, { code: 'B2' }, { code: 'B3' }], bkhAccountByCode: (c) => rows[c] || null, bkhNotAsked: (r) => r.na });
    same(p.run('bhdBanks()'), [{ code: 'B1' }, { code: 'B3' }]);
  });

  await say('bhdBooksAt: reads the ledger from the file day and takes the balance the day before; a failed read is said quietly and gives nothing', async () => {
    const p = page({
      bkcRead: async (a, from, to) => { p.log.reads.push([a, from, to]); return 'READ'; },
      bkcBalanceAt: (read, from, before) => { p.log.balances.push([read, from, before]); return 12345; },
    });
    assert.strictEqual(await p.box.bhdBooksAt('B1', '2026-03-01'), 12345);
    same(p.log.reads, [[{ code: 'B1' }, '2026-03-01', '2026-03-01']]);
    same(p.log.balances, [['READ', '2026-03-01', '2026-02-28']]);
    const bad = page({ bkcRead: async () => { throw new Error('no ledger'); }, bkcBalanceAt: () => 1 });
    assert.strictEqual(await bad.box.bhdBooksAt('B1', '2026-03-01'), null);
    same(bad.log.quiet, [['bank-hub-books', 'no ledger']]);
  });

  await say('FW3-GAP-ENGINE-1 bhdGapLines: the dates of the books lines from the day the last statement ended to the day this one starts (the engine counts the edges out); a failed read is said quietly and gives null (the engine keeps its warning)', async () => {
    const p = page({ bkcRead: async (a, from, to) => { p.log.reads.push([a, from, to]); return { lines: [{ date: '2026-11-20T00:00:00Z' }, { date: '2026-11-25' }] }; } });
    same(await p.box.bhdGapLines('B1', { from: '2026-11-18', to: '2026-12-02' }), ['2026-11-20', '2026-11-25']);
    same(p.log.reads, [[{ code: 'B1' }, '2026-11-18', '2026-12-02']]);
    const none = page({ bkcRead: async () => ({ lines: [] }) });
    same(await none.box.bhdGapLines('B1', { from: '2026-11-18', to: '2026-12-02' }), [], 'no lines is an empty list, not null');
    const bad = page({ bkcRead: async () => { throw new Error('no ledger'); } });
    assert.strictEqual(await bad.box.bhdGapLines('B1', { from: 'a', to: 'b' }), null);
    same(bad.log.quiet, [['bank-gap-lines', 'no ledger']]);
  });

  await say('bhdCheckAccount: asks the engine with masked numbers and returns the account only when the engine says ok', async () => {
    let answer = { ok: true, account: 'ACC' };
    const p = page({ CBBankStatementCheck: { check: (o) => { p.log.checks.push(o); return answer; } } });
    const accounts = [{ code: 'B1', name: 'Current', held: '4321' }, { code: 'B2', name: 'Savings', held: '' }];
    assert.strictEqual(p.box.bhdCheckAccount('98764321', accounts), 'ACC');
    same(p.log.checks[0], { currency: '', statement: { account: '98764321' }, lines: [], accounts: [{ id: 'B1', name: 'Current', number: '****4321' }, { id: 'B2', name: 'Savings', number: '****' }] });
    answer = { ok: false, account: 'X' };
    assert.strictEqual(p.box.bhdCheckAccount('1', accounts), null);
    answer = undefined;
    assert.strictEqual(p.box.bhdCheckAccount('1', accounts), null);
  });

  await say('bhdFind: hands the number, the opening (whole minor units only), the banks and the books read to the one finder', async () => {
    let period = { from: '2026-03-01' };
    const p = page({
      bkbLoad: (k) => (k === 'acctdetails:B1' ? { last4: 4321 } : {}), bkstBanks: () => [{ code: 'B1', name: 'Current' }], bkhAccountByCode: () => null, bkhNotAsked: () => false,
      bkstPeriod: () => period, bhnWhere: (o) => { p.log.where.push(o); return 'FOUND'; },
      bkcRead: async () => 'R', bkcBalanceAt: (r, f, b) => 777,
    });
    assert.strictEqual(p.box.bhdFind({ account: '98764321', opening_minor: 5000 }), 'FOUND');
    const got = p.log.where[0];
    assert.strictEqual(got.number, '98764321');
    assert.strictEqual(got.opening, 5000);
    same(got.accounts, [{ code: 'B1', name: 'Current', held: '4321' }]);
    assert.strictEqual(got.checkAccount, p.box.bhdCheckAccount);
    assert.strictEqual(await got.booksAt('B1'), 777);
    p.box.bhdFind({ opening_minor: 1.5 });
    assert.strictEqual(p.log.where[1].number, '');
    assert.strictEqual(p.log.where[1].opening, null);
    period = null;
    p.box.bhdFind({ account: '1', opening_minor: 0 });
    assert.strictEqual(p.log.where[2].booksAt, null);
    assert.strictEqual(p.log.where[2].opening, 0);
  });

  await say('bhdHowWords: says how the account was found, each way in its own sentence', async () => {
    const p = page();
    assert.strictEqual(p.run('bhdHowWords({ how: "number" }, "Current")'), 'For Current: the account number matches.');
    assert.strictEqual(p.run('bhdHowWords({ how: "books" }, "Current")'), 'For Current: the opening balance matches.');
    assert.strictEqual(p.run('bhdHowWords({ how: "only" }, "Savings")'), 'For Savings: your only bank account.');
  });

  await say('bhdRemembered: each distinct layout an account remembers once, in the order of the accounts; none stored gives an empty list', async () => {
    const layout = { preset: 'p1', columns: { date: 0, amount: 2 } };
    const store = { A: layout, B: { preset: 'p1', columns: { date: 0, amount: 2 } }, C: null, D: { preset: 'p2', columns: { date: 1 } } };
    const p = page({ bhtBankState: () => ({ data: { accounts: [{ code: 'A' }, { code: 'B' }, { code: 'C' }, { code: 'D' }] } }), blStoredFor: (d, code) => store[code] });
    same(p.run('bhdRemembered()'), [{ preset: 'p1', mapping: { date: 0, amount: 2 } }, { preset: 'p2', mapping: { date: 1 } }]);
    const none = page({ bhtBankState: () => ({ data: null }), blStoredFor: () => null });
    same(none.run('bhdRemembered()'), []);
  });

  await say('bhdParse: the page\'s layout first, then each remembered one; the first that reads wins; none reading gives the last answer', async () => {
    const calls = [];
    const make = (readOn, preset) => page({
      BANK_PAGE: { preset }, bankPageNow: () => ({ preset }),bkbCountry: () => 'AU', bhtBankState: () => ({ data: { accounts: [{ code: 'A' }] } }), blStoredFor: () => ({ preset: 'mem', columns: { d: 0 } }),
      CBBankRecon: { parse: (text, o) => { calls.push([text, o.preset, o.mapping, o.country, o.format]); return { ok: o.preset === readOn, tried: o.preset }; } },
    });
    const first = make('pg', 'pg');
    same(first.run('bhdParse("csv")'), { ok: true, tried: 'pg' });
    same(calls.splice(0), [['csv', 'pg', undefined, 'AU', 'auto']]);
    const second = make('mem', 'pg');
    same(second.run('bhdParse("csv")'), { ok: true, tried: 'mem' });
    same(calls.splice(0).map((c) => [c[1], c[2]]), [['pg', undefined], ['mem', { d: 0 }]]);
    const none = make('zz', '');
    same(none.run('bhdParse("csv")'), { ok: false, tried: 'mem' });
    same(calls.splice(0).map((c) => c[1]), [undefined, 'mem']);
  });

  await say('fpBillActs: the two buttons of a bill carry the escaped party and reference and their words', async () => {
    const p = page();
    const html = p.box.fpBillActs({ party_id: 'p<1' }, { ref: 'R&1' });
    has(html, 'data-testid="fp-hold-R&amp;1" data-pid="p&lt;1" data-ref="R&amp;1" onclick="event.stopPropagation();fpHold(this.dataset.pid,this.dataset.ref,this)">');
    has(html, 'data-testid="fp-note-R&amp;1" data-pid="p&lt;1" data-ref="R&amp;1"');
    has(html, 'Hold this bill</button>');
    has(html, 'Note a difference</button></div>');
  });

  await say('fpHeldHTML: nothing disputed is nothing; unread starts the read; an error is shown; rows or "Nothing is held" once read', async () => {
    const p = page();
    const sec = (n) => '[' + n + ']', line = (k, t) => '<L ' + k + ':' + t + '>';
    assert.strictEqual(p.box.fpHeldHTML({ party_id: 'p1', disputed_minor: 0 }, sec, line), '');
    const reading = p.box.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, sec, line);
    assert.strictEqual(reading, '[In dispute]<div data-testid="fp-held-p1" style="color:var(--grey);font-size:var(--fs-1)">Reading the held bills…</div>');
    assert.strictEqual(p.log.api.length, 1, 'the read started once');
    p.box.PAYABLES_TAB.held.p1 = { bills: [], error: 'Down <b>' };
    has(p.box.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, sec, line), '>Down &lt;b&gt;</div>');
    p.box.PAYABLES_TAB.held.p1 = { bills: [] };
    has(p.box.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, sec, line), '<div data-testid="fp-held-p1"><div style="color:var(--grey);font-size:var(--fs-1)">Nothing is held</div></div>');
    p.box.PAYABLES_TAB.held.p1 = { bills: [{ against_ref: 'R1', bill_no: 'B-9', open_minor: 12500 }] };
    const full = p.box.fpHeldHTML({ party_id: 'p1', disputed_minor: 500 }, sec, line);
    has(full, '[In dispute]<div data-testid="fp-held-p1">ROW(<span data-b="held-bill">B-9</span>|<span class="due give">INR 125.00</span>)<L held:On hold>');
    has(full, 'data-testid="fp-release-R1" data-pid="p1" data-ref="R1"');
    has(full, 'Release</button></div></div>');
  });

  await say('fpHeldRow: the bill number, else the due day, with what is still open', async () => {
    const p = page();
    const html = p.box.fpHeldRow('p1', { against_ref: 'R2', due_date: '2026-02-03', open_minor: 99 }, () => '');
    has(html, '<span data-b="held-bill">D:2026-02-03</span>|<span class="due give">INR 0.99</span>');
  });

  await say('fpHeldRead: asks the pay preview for one minor unit, keeps only open disputed bills, refreshes; a failed read keeps its words', async () => {
    const p = page({ api: async (key, o) => { p.log.api.push([key, o]); return { proposal: [{ disputed: true, open_minor: 5000, against_ref: 'a' }, { disputed: false, open_minor: 100 }, { disputed: true, open_minor: 0 }] }; } });
    const pending = p.box.fpHeldRead('p1');
    same(p.box.PAYABLES_TAB.held.p1, { bills: [], reading: true });
    await pending;
    same(p.log.api[0], ['booksPayPreview', { body: { party_id: 'p1', direction: 'out', amount_minor: 1, currency: 'INR', allocate: 'none' } }]);
    same(p.box.PAYABLES_TAB.held.p1, { bills: [{ disputed: true, open_minor: 5000, against_ref: 'a' }] });
    assert.strictEqual(p.log.refresh, 1);
    const bad = page({ api: async () => { throw new Error('offline'); } });
    bad.box.PAYABLES_TAB.cur = '';
    bad.box.PAYABLES_TAB.api = null;
    await bad.box.fpHeldRead('p2');
    same(bad.box.PAYABLES_TAB.held.p2, { bills: [], error: 'offline' });
    const dumb = page({ api: async () => { throw {}; } });
    await dumb.box.fpHeldRead('p3');
    assert.strictEqual(dumb.box.PAYABLES_TAB.held.p3.error, 'Could not read the held bills');
    const nobody = page({ api: async () => null });
    await nobody.box.fpHeldRead('p4');
    same(nobody.box.PAYABLES_TAB.held.p4, { bills: [] });
  });

  await say('fpWho and fpBill: the party label, and the one bill whose reference matches as text', async () => {
    const p = page({ fpRow: (id) => (id === 'p1' ? { name: 'Acme', payable: { bills: [{ ref: 1, open_minor: 10 }, { ref: '2', open_minor: 20 }] } } : null) });
    assert.strictEqual(p.box.fpWho('p1'), 'p1:Acme');
    assert.strictEqual(p.box.fpWho('p9'), 'p9:null');
    same(p.box.fpBill('p1', '1'), { ref: 1, open_minor: 10 });
    same(p.box.fpBill('p1', 2), { ref: '2', open_minor: 20 });
    assert.strictEqual(p.box.fpBill('p1', '3'), null);
    assert.strictEqual(p.box.fpBill('p9', '1'), null);
  });

  await say('fpHoldDone: says the server\'s words (or Done), forgets the held reads and reloads', async () => {
    const out = { textContent: '' };
    const p = page({ fpRow: () => null });
    p.nodes.fp_out = out;
    p.box.PAYABLES_TAB.held = { p1: { bills: [] } };
    p.box.fpHoldDone('p1', { words: 'Held it' });
    assert.strictEqual(out.textContent, 'Held it');
    same(p.box.PAYABLES_TAB.held, {});
    p.box.fpHoldDone('p1', null);
    assert.strictEqual(out.textContent, 'Done');
    delete p.nodes.fp_out;
    p.box.fpHoldDone('p1', {});
    same(p.log.load, [true, true, true]);
  });

  await say('fpHold: no such bill does nothing; otherwise one confirmed action that puts the bill on hold with the typed reason cut at 300', async () => {
    const p = page({ fpRow: () => ({ name: 'Acme', payable: { bills: [{ ref: 'R1', open_minor: 12500 }] } }) });
    assert.strictEqual(p.box.fpHold('p1', 'nope', 'BTN'), undefined);
    assert.strictEqual(p.log.run.length, 0);
    p.box.PAYABLES_TAB.note = 'left over';
    assert.strictEqual(p.box.fpHold('p1', 'R1', 'BTN'), 'RUN');
    assert.strictEqual(p.box.PAYABLES_TAB.note, '', 'a new hold starts without the old reason');
    const call = p.log.run[0];
    assert.strictEqual(call.btn, 'BTN');
    assert.strictEqual(call.opts.key, 'fp-hold-R1');
    assert.strictEqual(call.opts.confirm.title, 'Hold INR 125.00 from p1:Acme?');
    assert.strictEqual(call.opts.confirm.yes, 'Hold this bill');
    assert.strictEqual(call.opts.confirm.danger, false);
    has(call.opts.confirm.body, 'It leaves what you owe and the cash view until you release it.');
    has(call.opts.confirm.body, 'id="fp_hold_note" data-testid="fp-hold-note" maxlength="300"');
    assert.strictEqual(call.opts.busy, 'Holding…');
    assert.strictEqual(call.opts.failed, 'Could not hold the bill');
    await call.fn();
    same(p.log.api[0], ['booksDispute', { params: { id: 'p1' }, body: { against_ref: 'R1', side: 'supplier', disputed: true } }]);
    p.box.PAYABLES_TAB.note = 'x'.repeat(400);
    await call.fn();
    assert.strictEqual(p.log.api[1][1].body.note.length, 300);
    call.opts.outcome({ words: 'W' });
    same(p.log.load, [true]);
  });

  await say('fpRelease: needs the bill among the held ones; one confirmed action that makes it payable again', async () => {
    const p = page({ fpRow: () => ({ name: 'Acme' }) });
    assert.strictEqual(p.box.fpRelease('p1', 'R1', 'B'), undefined);
    p.box.PAYABLES_TAB.held.p1 = { bills: [{ against_ref: 'R1', open_minor: 4200 }] };
    assert.strictEqual(p.box.fpRelease('p1', 'R1', 'B'), 'RUN');
    const call = p.log.run[0];
    assert.strictEqual(call.opts.key, 'fp-release-R1');
    assert.strictEqual(call.opts.confirm.title, 'Release INR 42.00 from p1:Acme?');
    assert.strictEqual(call.opts.confirm.body, 'It is payable again.');
    assert.strictEqual(call.opts.confirm.yes, 'Release');
    assert.strictEqual(call.opts.busy, 'Releasing…');
    assert.strictEqual(call.opts.failed, 'Could not release the bill');
    await call.fn();
    same(p.log.api[0], ['booksDispute', { params: { id: 'p1' }, body: { against_ref: 'R1', side: 'supplier', disputed: false } }]);
    call.opts.outcome(null);
    same(p.log.load, [true]);
  });

  await say('fpNoteDiff and fpAfterNote: without the entry screen the person is told where to go; with it a debit note opens for the bill and reloads after', async () => {
    const p = page();
    p.box.fpNoteDiff('p1', 'R1');
    same(p.log.toast, ['Open Accounts › Day book › ＋ Entry › Note a difference']);
    p.box.enOpen = (o) => p.log.enOpen.push(o);
    p.box.fpNoteDiff('p1', 'R1');
    const o = p.log.enOpen[0];
    same({ kind: o.kind, v: o.v, ref: o.ref }, { kind: 'debit_note', v: { supplier: 'p1', against_ref: 'R1', reason: 'rate' }, ref: 'REF1' });
    assert.strictEqual(o.after, p.box.fpAfterNote);
    o.after();
    same(p.log.load, [true]);
  });

  process.exitCode = failed ? 1 : 0;
  console.log(failed ? failed + ' FAILED' : 'all ok');
})();
