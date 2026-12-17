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
  console, txn: (one, other, c, o) => String(c === 1 ? one : other).replace(/\{(\w+)\}/g, (_, k) => (k === 'count' ? c : (o || {})[k])), tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''),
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
for (const f of ['cap-move-in-class.js', 'cap-move-in-skipped.js', 'cap-move-in-start.js', 'cap-move-in-file.js', 'cap-move-in.js']) vm.runInContext(read(f), cx);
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

  console.log('\n== MOVEIN-PAST-YEAR-2: one start day, the tick inline, a compare says compare, all-held says why ==');
  prep('general_ledger');
  run(planWith(offer({ sentence: "This moves your books' first day from 1 Jul 2026 to 1 Jul 2025 and cannot be raised later." })));
  html = run('miPreviewStepHTML()');
  ok(html.includes('from 1 Jul 2026 to 1 Jul 2025') && !/\d{4}-\d{2}-\d{2}/.test(html.replace(/data-[a-z-]+="[^"]*"/g, '')), "the server's sentence is shown as is and the page prints no ISO day of its own (one start day)");
  ok(/<label style="display:inline-flex;flex-direction:row;/.test(html), 'the tick sits inline with its label (the page label rule is column)');
  prep('proof_trial_balance');
  run("MOVE_IN_VIEW.plan = { counts: { add: 57, merge: 0, skip: 0, hold: 0 }, notes: [], rows: [], books_start: null }");
  html = run('miPreviewStepHTML()');
  ok(html.includes('will compare') && !html.includes('will add'), 'the proof preview counts "57 will compare", never "will add"');
  prep('general_ledger');
  run(planWith(offer()));
  ok(run('miPreviewStepHTML()').includes('will add'), 'another kind still says will add');
  run('MOVE_IN_VIEW.out = { added: 0, merged: 0, skipped: 0, held: 0, rows: [], notes: [], compare: { state: "matched", differences: [], compared: 57 } }');
  ok(run('miDoneHTML()').includes('57 of 57 accounts match'), 'the done screen prints "57 of 57 accounts match" from compared and differences');
  run('MOVE_IN_VIEW.out = { added: 0, merged: 0, skipped: 0, held: 0, rows: [], notes: [], compare: { state: "explained", differences: [{ code: "2900", explained_by: "suspense" }], compared: 3 } }');
  ok(run('miDoneHTML()').includes('2 of 3 accounts match'), 'a difference is not counted as a match');
  prep('general_ledger');
  run('MOVE_IN_VIEW.plan = { counts: { add: 0, merge: 0, skip: 0, hold: 1675 }, notes: [], rows: [], books_start: null }');
  ok(/^Every journal is held, so nothing can be imported\. Start your books earlier or fix the reasons/.test(run("miGuard('preview')")), 'every journal held: Import is greyed WITH that sentence');
  run('MOVE_IN_VIEW.plan = { counts: { add: 0, merge: 0, skip: 2, hold: 0 }, notes: [], rows: [], books_start: null }');
  ok(run("miGuard('preview')") === 'Nothing to import — every row is skipped', 'every row skipped keeps its own sentence');
  console.log('\n== the preview paint lets go of a focused field first (the blur handler error) ==');
  let blurred = 0; sb.document.activeElement = { blur() { blurred++; }, closest: (sel) => (/mi_body/.test(sel) ? {} : null) };
  run('MOVE_IN_VIEW.st = { paintBody() {}, paintFoot() {} }'); run('miRefresh()');
  ok(blurred === 1, 'a field inside the body is blurred BEFORE the body is replaced');
  sb.document.activeElement = { blur() { blurred++; }, closest: () => null }; run('miRefresh()');
  ok(blurred === 1, 'a control outside the Move in body is left alone');
  const skippedSrc = read('cap-move-in-skipped.js');
  ok(/label: tx\('Line'\),\s*prio: 4/.test(skippedSrc) && /label: tx\('Why'\),\s*prio: 3/.test(skippedSrc), 'the skipped list drops the Line before the Why (the Why was squeezed out: a Skipped row with no reason)');
  console.log('\n' + n + ' checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
