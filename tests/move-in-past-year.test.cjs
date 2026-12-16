'use strict';
/* MOVEIN-PAST-YEAR-1 web twin (2026-12-16): the Move in screen can ask the books to START EARLIER for a general-ledger file. Runs public/app/cap-move-in.js + cap-move-in-start.js (+ -skipped) in a vm with stand-in globals.
   Fails without the change: the body never carries books_start, no row "Start my books on <day>", no confirm sentence, no grey refusal with the server's reason, Import never sends books_start_confirmed,
   the done screen never says "Your books now start on <day>".
   Run: node tests/move-in-past-year.test.cjs (CI; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8');
const calls = [], runs = [];
let answer = () => ({});
const sb = {
  console, tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''),
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
  bkCur: () => 'AUD', bkMoney: (v) => String(v), bkDrCr: (v) => String(v), SESSION: { country: 'AU' }, cblog() {}, setTimeout, Intl,
  document: { getElementById: () => null, querySelector: () => ({}) }, CBList: { reset() {}, mount() {} },
  CBShopTime: { day: (iso) => ({ '2025-07-01': '1 July 2025', '2026-07-01': '1 July 2026' })[iso] || iso },
  CBSteps: { create: () => ({ destroy() {}, paintBody() {}, paintFoot() {}, paint() {} }) },
  api: (endpoint, o) => { calls.push({ endpoint, body: o.body }); const a = answer(endpoint, o.body); return a instanceof Error ? Promise.reject(a) : Promise.resolve(a); },
  CBAction: { run(btn, fn) { runs.push(fn()); } }, toast() {}
};
sb.window = sb;
const cx = vm.createContext(sb);
for (const f of ['cap-move-in-class.js', 'cap-move-in-skipped.js', 'cap-move-in-start.js', 'cap-move-in.js']) vm.runInContext(read(f), cx);
const run = (code) => vm.runInContext(code, cx);
const tick = () => new Promise((r) => setTimeout(r, 5));
const offer = (o) => Object.assign({ current: '2026-07-01', to: '2025-07-01', moves: true, may: true, why: null, code: null, sentence: "This moves your books' first day from 2026-07-01 to 2025-07-01 and cannot be raised later.", chits: 0, earliest: '2025-07-01', asked: false }, o);
const planWith = (o) => 'MOVE_IN_VIEW.plan = { counts: { add: 1, merge: 0, skip: 0, hold: 0 }, notes: [], rows: [], books_start: ' + JSON.stringify(o) + ' }';
const prep = (kind) => run('miFresh(); MOVE_IN_VIEW.f.kind = ' + JSON.stringify(kind) + '; MOVE_IN_VIEW.f.csv = "a,b"; MOVE_IN_VIEW.f.as_at = "2026-06-30";');

(async () => {
  console.log('\n== the body carries books_start only for the journals, only when the owner asked ==');
  prep('general_ledger');
  ok(!('books_start' in run('miBody()')), 'not asked: no books_start in the body');
  run('MOVE_IN_VIEW.startAsk = true');
  ok(run('miBody()').books_start === 'earliest', 'asked: books_start is "earliest"');
  prep('trial_balance'); run('MOVE_IN_VIEW.startAsk = true');
  ok(!('books_start' in run('miBody()')), 'another kind never sends it');
  run('miFresh()');
  ok(!run('MOVE_IN_VIEW.startAsk'), 'a fresh form forgets the ask');

  console.log('\n== the row, the sentence, the grey state ==');
  prep('general_ledger');
  run(planWith(offer()));
  let html = run('miPreviewStepHTML()');
  ok(/data-testid="mi-start" data-may="yes"/.test(html) && html.includes('Start my books on 1 July 2025'), 'may: the row names the day in full');
  ok(html.includes("This moves your books&#39; first day from 2026-07-01 to 2025-07-01 and cannot be raised later."), "may: the server's sentence is shown verbatim");
  ok(/data-cbsid="BKS024-I03"/.test(html) && !/ disabled/.test(html), 'may: one coded checkbox, not disabled');
  for (const code of ['BOOKS_START_CHITS', 'BOOKS_START_ENTRIES', 'BOOKS_START_OPENING', 'BOOKS_START_CLOSED', 'BOOKS_START_SIGNED', 'BOOKS_START_TOO_EARLY', 'BOOKS_START_NOT_MIGRATED']) {
    const why = 'Server words for ' + code + '.';
    run(planWith(offer({ moves: false, may: false, why, code, sentence: null })));
    html = run('miPreviewStepHTML()');
    ok(/data-may="no"/.test(html) && / disabled/.test(html) && html.includes(why) && html.includes('data-code="' + code + '"') && !html.includes('mi-start-sentence'), code + ': greyed with its own why, no confirm');
  }
  run(planWith(offer({ moves: false, earliest: '2026-07-01' })));
  ok(!run('miPreviewStepHTML()').includes('mi-start"'), 'nothing earlier in the file: no row');
  run(planWith(null));
  ok(!run('miPreviewStepHTML()').includes('mi-start"'), 'other kinds (books_start null): no row');

  console.log('\n== the tick re-previews with books_start, the import confirms only after it ==');
  prep('general_ledger'); calls.length = 0;
  answer = (_e, body) => ({ counts: { add: 5, merge: 0, skip: 0, hold: 1 }, notes: [], rows: [], books_start: offer({ asked: !!body.books_start }) });
  run(planWith(offer()));
  run('miStartTick(true)'); await tick();
  ok(calls.length === 1 && calls[0].endpoint === 'booksMoveInPreview' && calls[0].body.books_start === 'earliest', 'ticked: the preview is asked again with books_start "earliest"');
  ok(run('MOVE_IN_VIEW.plan.counts.add') === 5 && /checked/.test(run('miPreviewStepHTML()')), 'the held-journals plan replaces the old one and the tick stays');
  run('miImport()'); await tick();
  const imp = calls[calls.length - 1];
  ok(imp.endpoint === 'booksMoveInImport' && imp.body.books_start === 'earliest' && imp.body.books_start_confirmed === true, 'import after the tick sends books_start and books_start_confirmed:true');
  prep('general_ledger'); calls.length = 0; run('miImport()'); await tick();
  ok(!('books_start_confirmed' in calls[0].body) && !('books_start' in calls[0].body), 'import without the tick sends neither');
  run('miStartTick(false)'); await tick();
  ok(!('books_start' in calls[calls.length - 1].body), 'unticked: the preview is asked without books_start');

  console.log('\n== a refused asked day (422): the plan stays, the tick clears, the code is painted ==');
  prep('general_ledger');
  run(planWith(offer()));
  answer = () => Object.assign(new Error('x'), { status: 422, data: { code: 'BOOKS_START_SIGNED', message: 'A bank statement is already signed off.' } });
  run('miStartTick(true)'); await tick();
  html = run('miPreviewStepHTML()');
  ok(run('MOVE_IN_VIEW.startAsk') === false && run('!!MOVE_IN_VIEW.plan') && !run('MOVE_IN_VIEW.refused'), 'tick cleared, plan kept, no whole-screen refusal');
  ok(/data-cb-error-code="BOOKS_START_SIGNED"/.test(html) && html.includes('A bank statement is already signed off.'), 'the refusal carries data-cb-error-code and the server sentence');

  console.log('\n== after the import: the new first day in words ==');
  run('MOVE_IN_VIEW.out = { added: 5, merged: 0, skipped: 0, held: 1, rows: [], notes: [], books_start_moved: { from: "2026-07-01", to: "2025-07-01" } }');
  ok(run('miDoneHTML()').includes('Your books now start on 1 July 2025'), 'the done screen says it');
  run('MOVE_IN_VIEW.out = { added: 5, merged: 0, skipped: 0, held: 0, rows: [], notes: [] }');
  ok(!run('miDoneHTML()').includes('mi-start-moved'), 'not moved: nothing said');
  console.log('\n' + n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
