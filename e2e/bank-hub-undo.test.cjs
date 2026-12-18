'use strict';
// @type: unit
/**
 * bank-hub-undo.test.cjs - bank flow slice 3 (17 Dec 2026): "Undo this statement" on the Statements tab.
 *
 * OWNS      the proof that public/app/bank-hub-undo.js (1) lists the entries the api's dry run named, each amount through the one amount reader, says "all or nothing", and lists the entries it leaves ("undo these yourself") with why,
 *           (2) sends the dry run's entry_ids UNCHANGED with the reason, once per press (a second press while writing sends nothing), (3) a short reason sends nothing, (4) UNDO_NOTHING_LEFT reads "already undone" and the books are read again,
 *           (5) UNDO_LIST_CHANGED reads the dry run again and opens the sheet with the new list (the POST is never resent), (6) a refused dry run (may false) greys the confirm and says the api's sentence plus the next step, (7) a 409 refusal's words show in the sheet, a 503 says "not switched on yet".
 * HAND FIGURES  made-up statement f1: two entries, MJ/1 12.50 (1250 minor) and MJ/2 99.00 (9900 minor); one receipt MJ/3 stays (payment).
 * CALLED BY ci.yml (the unit checks): node e2e/bank-hub-undo.test.cjs
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let ran = 0;
const ok = (name) => console.log('ok  ' + name) || ran++;
const live = [{ entry_id: 'e1', entry_no: 'MJ/1', date: '2026-10-02', total_minor: 1250, narration: 'Office rent' }, { entry_id: 'e2', entry_no: 'MJ/2', date: '2026-10-03', total_minor: 9900, narration: null }];
const planOk = { live, not_linked: [{ entry_no: 'MJ/3', why: 'payment' }], may: true, why: null };
const calls = [], toasts = [], dialogs = [], reads = [];
let plans = [planOk], post = async () => ({ ok: true, words: 'Undone: 2 entries of f.csv reversed.' }), typed = 'Wrong file', out = { textContent: '' };
const ctx = vm.createContext({
  console, String, Object, Array, Number, JSON, Promise,
  EP: {}, tx: (text) => text, txf: (text, bits) => text.replace(/\{(\w+)\}/g, (_, key) => bits[key]), bkbE: String, bkCur: () => 'AUD',
  bkDate: (day) => ({ '2026-10-02': '2 Oct 2026', '2026-10-03': '3 Oct 2026' }[day] || day), /* the page's one date writer (cap-books.js bkDate): the entries' days are said, never the ISO cut (FINDINGS row 35) */
  bkMinorText: (minor) => (minor / 100).toFixed(2), peField: (id, label, input) => input, peInput: () => '<input>', peVal: () => typed,
  bkbEl: () => out, peBad: (slot, failure) => dialogs.push('BAD:' + (failure && failure.code)), cbRefusalSaid: (failure, words) => words,
  closeModal: () => dialogs.push('close'), toast: (text) => toasts.push(text), bankRun: async () => reads.push('run'), bankStmtLoad: async () => reads.push('load'), BKSH: { ctl: null },
  ui: { dialog: (options) => dialogs.push(options) },
  api: async (key, options) => {
    calls.push([key, options]);
    if (key === 'booksStmtUndoPlan') return plans.length > 1 ? plans.shift() : plans[0];
    return post(options);
  }
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'bank-hub-undo.js'), 'utf8'), ctx, { filename: 'bank-hub-undo.js' });
const run = (code) => vm.runInContext(code, ctx);
const sheet = () => dialogs.filter((d) => typeof d === 'object').pop();
const reset = () => { calls.length = toasts.length = dialogs.length = reads.length = 0; out.textContent = ''; run('UNDO_STATE.writing = false; UNDO_STATE.reading = false;'); };

(async () => {
  await run("bankHubUndo('f1')");
  const open = sheet();
  assert.strictEqual(calls[0][0], 'booksStmtUndoPlan');
  assert.ok(open.body.includes('MJ/1') && open.body.includes('12.50') && open.body.includes('MJ/2') && open.body.includes('99.00') && open.body.includes('Office rent') && open.body.includes('2 Oct 2026') && !open.body.includes('2026-10-02'), 'each entry with its amount through the one reader');
  assert.ok(open.body.includes('All or nothing') && open.body.includes('MJ/3') && open.body.includes('a receipt or payment'), 'all or nothing, and the entry that stays with why');
  assert.ok(open.footerHtml.includes('Undo these 2 entries') && !/ disabled/.test(open.footerHtml));
  ok('the sheet lists 2 entries with 12.50 and 99.00, says all or nothing, names MJ/3 as one to undo yourself');

  await run("bankHubUndoGo('f1')");
  assert.strictEqual(JSON.stringify(calls[1][1].body), JSON.stringify({ entry_ids: ['e1', 'e2'], reason: 'Wrong file' }));
  assert.strictEqual(calls[1][1].params.file_id, 'f1');
  assert.ok(toasts[0].startsWith('Undone: 2 entries') && reads.includes('run') && reads.includes('load'));
  ok('the POST carries the dry run\'s two ids unchanged and the reason; the books are read again');

  reset();
  let release; post = () => new Promise((resolve) => { release = () => resolve({ ok: true, words: 'done' }); });
  const first = run("bankHubUndoGo('f1')");
  await run("bankHubUndoGo('f1')");
  assert.strictEqual(calls.filter((c) => c[0] === 'booksStmtUndo').length, 1, 'a second press while writing sends nothing');
  release(); await first;
  post = async () => ({ ok: true, words: 'x' });
  ok('a double press sends one POST');

  reset(); typed = 'no';
  await run("bankHubUndoGo('f1')");
  assert.strictEqual(calls.length, 0);
  assert.ok(/at least 3/.test(out.textContent));
  typed = 'Wrong file';
  ok('a reason under 3 letters sends nothing');

  reset(); post = async () => { throw Object.assign(new Error('gone'), { code: 'UNDO_NOTHING_LEFT' }); };
  await run("bankHubUndoGo('f1')");
  assert.ok(toasts[0].startsWith('Already undone') && reads.includes('run'));
  ok('UNDO_NOTHING_LEFT reads "already undone" and the books are read again');

  reset(); plans = [planOk, { live: [live[0]], not_linked: [], may: true, why: null }];
  post = async () => { throw Object.assign(new Error('changed'), { code: 'UNDO_LIST_CHANGED' }); };
  await run("bankHubUndo('f1')"); calls.length = 0;
  await run("bankHubUndoGo('f1')");
  assert.strictEqual(calls.filter((c) => c[0] === 'booksStmtUndo').length, 1, 'the POST is not resent');
  assert.strictEqual(calls.filter((c) => c[0] === 'booksStmtUndoPlan').length, 1, 'the dry run is read again');
  assert.ok(sheet().footerHtml.includes('Undo these 1 entries') && !sheet().body.includes('MJ/2'), 'the sheet shows the new list');
  ok('UNDO_LIST_CHANGED reads the dry run again and opens the sheet with the new list; no resend');

  reset(); plans = [{ live, not_linked: [], may: false, why: { code: 'UNDO_MONTH_SIGNED', words: 'The month 2026-10-01 to 2026-10-31 is signed off.' } }];
  await run("bankHubUndo('f1')");
  assert.ok(/ disabled/.test(sheet().footerHtml) && sheet().body.includes('is signed off.') && sheet().body.includes('Re-open the sign-off on the Months tab'));
  ok('may false: the confirm is greyed, the api\'s sentence and the next step show');

  reset(); plans = [planOk]; post = async () => { throw Object.assign(new Error('Nothing was changed. MJ/2 has been paid.'), { code: 'UNDO_ENTRY_SETTLED' }); };
  await run("bankHubUndo('f1')"); await run("bankHubUndoGo('f1')");
  assert.ok(out.textContent.includes('MJ/2 has been paid.') && out.textContent.includes('Take back the later entry first.'));
  post = async () => { throw Object.assign(new Error('x'), { code: 'BOOKS_NOT_MIGRATED' }); };
  await run("bankHubUndoGo('f1')");
  assert.strictEqual(out.textContent, 'Undo is not switched on yet. Nothing was changed.');
  ok('a 409 shows the api\'s words and the next step; a 503 says not switched on yet');
  reset(); plans = [{ live: [], not_linked: [], may: false, why: { code: 'UNDO_NOTHING_LEFT', words: 'Nothing of this statement is left to undo.' } }];
  await run("bankHubUndo('f1')");
  assert.ok(!sheet().body.includes('All or nothing') && sheet().body.includes('Nothing of this statement is left to undo.') && / disabled/.test(sheet().footerHtml) && sheet().footerHtml.includes('>Undo<'));
  ok('an empty list: no all-or-nothing line, the api sentence, a greyed Undo');
  reset(); plans = [planOk];
  await run("bankHubUndo('f1')");
  assert.ok(sheet().body.includes('<input>'), 'something to undo: the Reason box is drawn');
  assert.ok(sheet().body.includes('data-testid="bank-undo-receipts"') && sheet().body.includes('href="/finance.html#/collections"'), 'a receipt that stays: a link to the page where it is undone');
  ok('F3/F5: with entries to take back the Reason box shows; a receipt that stays gets a link to Finance');
  reset(); plans = [{ live, not_linked: [{ entry_no: 'MJ/9', why: 'before_undo' }], may: false, why: { code: 'UNDO_MONTH_SIGNED', words: 'The month is signed off.' } }];
  await run("bankHubUndo('f1')");
  assert.ok(!sheet().body.includes('<input>'), 'may false: no Reason box');
  assert.ok(!sheet().body.includes('bank-undo-receipts'), 'no receipt left, no link');
  assert.ok(sheet().body.includes('made before Undo, or by a path Undo does not cover yet'), 'F4: one sentence for an entry no statement stamp reaches');
  reset(); plans = [{ live: [], not_linked: [], may: false, why: { code: 'UNDO_NOTHING_LEFT', words: 'Nothing of this statement is left to undo.' } }];
  await run("bankHubUndo('f1')");
  assert.ok(!sheet().body.includes('<input>') && !sheet().body.includes('Reason'), 'nothing to undo: no Reason box');
  ok('F3/F4: nothing to undo or not allowed: no Reason box; the unstamped-entry sentence names both causes');
  /* walk row 48: Undo on a second shop's statement id (a file of another shop, or one pasted from another tab): the api answers 404 and the screen opens no sheet, sends no POST, and says it in words */
  reset(); const before = dialogs.length; plans = [planOk];
  const wasApi = ctx.api;
  ctx.api = async (key) => { calls.push([key]); throw Object.assign(new Error('No such statement in this shop.'), { code: 'NOT_FOUND' }); };
  await run("bankHubUndo('another-shops-file')");
  assert.deepStrictEqual(calls.map((one) => one[0]), ['booksStmtUndoPlan'], 'a 404 on the dry run: nothing else is asked');
  assert.ok(!sheet() && dialogs.includes('BAD:NOT_FOUND'), 'no sheet opens; the refusal is shown (peBad), nothing is undone');
  ctx.api = wasApi;
  reset(); plans = [planOk]; post = async () => { throw Object.assign(new Error('No such statement in this shop.'), { code: 'NOT_FOUND' }); };
  await run("bankHubUndo('f1')"); await run("bankHubUndoGo('f1')");
  assert.ok(out.textContent.includes('No such statement in this shop.') && !reads.length, 'a 404 on the POST: the api words in the sheet, the books are not read again');
  ok('row 48: another shop\'s statement id answers 404; no sheet on the dry run, the api words on the POST, nothing undone');
  console.log(ran + ' checks passed');
})().catch((failure) => { console.error(failure); process.exit(1); });
