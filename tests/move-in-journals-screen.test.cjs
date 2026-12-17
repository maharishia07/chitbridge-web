'use strict';
/* MOVEIN-JOURNALS-SCREEN-1 (2026-12-16): the Move in screen offers the year's journals (general_ledger) and their closing trial balance (proof_trial_balance) through the SAME
   steps, preview table and decisions as the other kinds. Runs public/app/cap-move-in.js + cap-move-in-skipped.js in a vm with stand-in globals.
   Fails without the change: the two kinds are not in MI_KINDS, no date is asked or sent for them, the done screen shows no proof.
   Run: node tests/move-in-journals-screen.test.cjs (CI; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8');
const sb = {
  console, txn: (one, other, c, o) => String(c === 1 ? one : other).replace(/\{(\w+)\}/g, (_, k) => (k === 'count' ? c : (o || {})[k])), tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''),
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
  bkCur: () => 'AUD', bkMoney: (v) => 'A$' + (v / 100).toFixed(2), bkDrCr: (v) => 'A$' + (Math.abs(v) / 100).toFixed(2) + (v > 0 ? ' Dr' : v < 0 ? ' Cr' : ''),
  SESSION: { country: 'AU' }, document: { getElementById: () => null }, cblog() {}, setTimeout, Intl,
  CBList: { mounts: [], reset() {}, mount(el, spec) { sb.CBList.mounts.push(spec); } }
};
sb.window = sb;
const cx = vm.createContext(sb);
vm.runInContext(read('cap-move-in-skipped.js'), cx);
vm.runInContext(read('cap-move-in-start.js'), cx);
vm.runInContext(read('cap-move-in-file.js'), cx);
vm.runInContext(read('cap-move-in.js'), cx);
const run = (code) => vm.runInContext(code, cx);

console.log('\n== the two kinds are on the one screen ==');
const kinds = run('MI_KINDS.map(function (k) { return k[0]; })');
ok(['general_ledger', 'proof_trial_balance'].every((k) => kinds.includes(k)), 'MI_KINDS offers general_ledger and proof_trial_balance');
ok(kinds.length === 8 && kinds[7] === 'payment_links', 'and one more, the payment links (8 kinds: the five, the two, the payment links)');
run('miFresh(); MOVE_IN_VIEW.f.kind = "payment_links"; MOVE_IN_VIEW.f.csv = "a,b"; MOVE_IN_VIEW.f.side = "supplier";');
ok(run('miBody()').side === 'payable' && /Payment links/.test(run('MI_KINDS[7][1]')), 'MOVEIN-PAYLINKS-1217: the payment links file asks which list and sends it as receivable / payable');

console.log('\n== the date: journals run UP TO a day, the proof is read AS AT a day; the api gets it as as_at ==');
for (const kind of ['general_ledger', 'proof_trial_balance']) {
  run('miFresh(); MOVE_IN_VIEW.f.kind = ' + JSON.stringify(kind) + '; MOVE_IN_VIEW.f.csv = "a,b"; MOVE_IN_VIEW.f.as_at = "2026-06-30";');
  const body = run('miBody()');
  ok(body.kind === kind && body.as_at === '2026-06-30', kind + ': the body carries kind and as_at');
  ok(!('side' in body), kind + ': no customer/supplier side is asked');
  ok(/data-testid="mi-asat"/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), kind + ': the file step asks the date');
  run('MOVE_IN_VIEW.f.as_at = ""');
  ok(/Pick the/.test(run('miGuard("file")') || ''), kind + ': no date, the file step is greyed with a sentence');
}
run('miFresh(); MOVE_IN_VIEW.f.kind = "general_ledger"');
ok(/Journals up to and including/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'the journals date says "up to and including"');
run('MOVE_IN_VIEW.f.kind = "trial_balance"');
ok(/>As at</.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'the opening trial balance keeps "As at" (unchanged)');

console.log('\n== the proof is shown, in Dr/Cr words, with the reason codes in our words ==');
const compare = { state: 'unexplained', compared: 3, difference_total_minor: 0, differences: [
  { code: '4000', theirs_minor: -120000, ours_minor: -100000, difference_minor: 20000, explained_by: 'unexplained' },
  { code: null, name: 'Petty Cash Old', theirs_minor: 5000, ours_minor: 0, difference_minor: -5000, explained_by: 'unmapped_account' }] };
run('miFresh(); MOVE_IN_VIEW.out = ' + JSON.stringify({ added: 0, merged: 0, skipped: 0, held: 0, rows: [], notes: [], compare }));
const done = run('miDoneHTML()');
ok(/data-testid="mi-proof-state" data-state="unexplained"/.test(done) && /some differences are not explained/.test(done), 'the done screen says the proof state in words');
run('document.getElementById = function () { return {}; }; miPaintProof()');
const spec = sb.CBList.mounts[sb.CBList.mounts.length - 1];
ok(spec && spec.key === 'movein-proof' && spec.rows().length === 2, 'the differences go through CBList (one list control, 2 rows)');
const cells = spec.columns.map((c) => c.cell(spec.rows()[0]));
ok(cells[1] === 'A$1200.00 Cr' && cells[2] === 'A$1000.00 Cr' && cells[3] === 'A$200.00 Dr', "figures are the server's minor units shown through bkDrCr, nothing computed in the page");
ok(spec.columns.map((c) => c.cell(spec.rows()[1])).pop().includes('chart of accounts'), 'an unmapped ledger says what to do');
run('MOVE_IN_VIEW.out = ' + JSON.stringify({ added: 3, merged: 0, skipped: 0, held: 0, rows: [], notes: [] }));
ok(!/mi-proof/.test(run('miDoneHTML()')), 'a run with no proof (the other kinds) shows no proof block');
console.log('\n' + n + ' checks passed');
