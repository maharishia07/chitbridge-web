'use strict';
/* MOVEIN-UI-1216 (walk 16 Dec 2026, "real books on screen", rows 20 21 25 28 29 30): the owner's own words and controls on Move in, found while moving real QuickBooks and Xero books in.
   Runs public/app/cap-move-in*.js (+ step-flow.js) in a vm with stand-in globals; the page-level rows (switch-on words, the To do button) are read from source.
   Each check fails when its change is undone:
   r20 the switch-on dialog names Move in for a past year · r21 Another file keeps From and the country; Import goes after the run; one file name ("No file chosen" only when none);
       ISO days in the server's Why become words; a proof shows no 0 added/merged/skipped; the chosen class is filled and ticked · r25 Bring the figures in opens Move in ·
   r28 the list (customers / suppliers) is read from the file and asked only when the file does not say · r29 the date line names the books' first day, so the owner knows which day to use ·
   r30 the file step says contacts come before journals when the export is the journals.
   Run: node tests/move-in-ui-1216.test.cjs (CI; not on the laptop) */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const { pageText } = require('../e2e/lib/page-text.cjs');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const DAYS = { '2025-07-01': '1 July 2025', '2025-06-30': '30 June 2025' };
let steps = null;
const sb = {
  console, tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k]), esc, SESSION: { country: 'AU' }, cblog() {}, Intl, setTimeout,
  CBShopTime: { day: (iso) => DAYS[iso] || iso }, CBList: { reset() {}, mount() {} }, bkCur: () => 'AUD', bkDrCr: (v) => String(v),
  document: { getElementById: () => null, querySelector: () => null }, api: async () => ({}),
  CBSteps: { create: (cfg) => { steps = cfg; return { destroy() {}, paintBody() {}, paintFoot() {}, paint() {}, reset() {} }; } },
  FileReader: function () { this.readAsText = (file) => { this.result = file.text; this.onload(); }; }
};
sb.window = sb;
const cx = vm.createContext(sb);
for (const f of ['cap-move-in-class.js', 'cap-move-in-skipped.js', 'cap-move-in-start.js', 'cap-move-in-file.js', 'cap-move-in.js']) vm.runInContext(read('public/app/' + f), cx);
const run = (code) => vm.runInContext(code, cx);
const pick = (name, text) => run('miFile(' + JSON.stringify({ files: [{ name, text }] }) + ')');

console.log('\n== row 21: Another file keeps the system ==');
run("miFresh(); MOVE_IN_VIEW.f.source = 'qbo'; MOVE_IN_VIEW.f.country = 'AU'; MOVE_IN_VIEW.out = { added: 1 };");
run('miAgain()');
ok(run('MOVE_IN_VIEW.f.source') === 'qbo' && run('MOVE_IN_VIEW.f.country') === 'AU' && run('MOVE_IN_VIEW.out') === null, 'Another file starts a new form on the same system (QuickBooks stays QuickBooks), nothing of the last run');

console.log('\n== row 21: Import goes once the run is on screen ==');
run("MOVE_IN_VIEW.f = null; MOVE_IN_VIEW.out = null; miView({ innerHTML: '' });");
ok(typeof steps.hidePrimary === 'function' && steps.hidePrimary() === false, 'before the run the primary button stays');
run('MOVE_IN_VIEW.out = { added: 2 };');
ok(steps.hidePrimary() === true, 'after the run the flow is told to take its primary away');
const flowCx = vm.createContext({ console, esc, escJs: (s) => String(s), document: undefined });
flowCx.window = flowCx;
vm.runInContext(read('public/app/step-flow.js'), flowCx);
const foot = (hide) => {
  const flow = flowCx.CBSteps.create({ steps: [{ k: 'a', n: 'A' }, { k: 'b', n: 'B' }], render: () => '', hidePrimary: () => hide, sendLabel: 'Import' });
  flow.go(1);
  return flow.footHTML();
};
ok(/class="pri"/.test(foot(false)) && !/class="pri"/.test(foot(true)), 'step-flow draws no primary button when hidePrimary says so (and still draws it otherwise)');

console.log('\n== row 21: one file name ==');
run('miFresh();');
const none = run('miFileRowHTML(MOVE_IN_VIEW.f)');
ok((none.match(/No file chosen/g) || []).length === 1 && /opacity:0/.test(none), 'no file: the native control is hidden and "No file chosen" appears once');
run("MOVE_IN_VIEW.f.name = 'qb-gl.csv';");
const named = run('miFileRowHTML(MOVE_IN_VIEW.f)');
ok(/qb-gl\.csv/.test(named) && !/No file chosen/.test(named), 'a file: its name, and never "No file chosen" beside it');

console.log('\n== row 21: days in words ==');
ok(run("miSaid('That date is before this ledger began (2025-07-01). Use it.')") === 'That date is before this ledger began (1 July 2025). Use it.', 'an ISO day in a server sentence is said as a day in words');
ok(run("miRowColumns()[3].cell({ line: 1, why: 'Held until 2025-06-30.' })") === 'Held until 30 June 2025.', 'the Why column of the preview says the day in words');
ok(run("miRefusal({ data: { code: 'MOVE_IN_COUNTRY', message: 'Books begin 2025-07-01' } }).why") === 'Books begin 1 July 2025', 'a refusal under the country line says the day in words too');

console.log('\n== row 21: a proof shows no zero counts ==');
run("MOVE_IN_VIEW.f.kind = 'proof_trial_balance';");
ok(run('miDoneCountsHTML({ added: 0, merged: 0, skipped: 0, held: 0 })') === '', 'the proof writes nothing: no 0 added, 0 merged, 0 skipped');
run("MOVE_IN_VIEW.f.kind = 'accounts';");
ok(/mi-done-add/.test(run('miDoneCountsHTML({ added: 3, merged: 0, skipped: 0, held: 0 })')), 'an import still shows its counts');

console.log('\n== row 21: the chosen class is plain ==');
const css = read('public/app/accounts-page.css');
ok(/\.cbui-choice\.mi-class-sw button\[aria-checked="true"\]\{[^}]*background:var\(--accent\)/.test(css) && /mi-class-sw button\[aria-checked="true"\]::before\{content:"\\2713/.test(css), 'the chosen segment has an accent fill and a tick');
ok(/cls: 'mi-class-sw'/.test(read('public/app/cap-move-in-class.js')), 'the class switch wears that class');

console.log('\n== row 28: the list is read from the file ==');
ok(run("miGuessSide('xero-suppliers.csv')") === 'supplier' && run("miGuessSide('Vendors Export.csv')") === 'supplier' && run("miGuessSide('customers.csv')") === 'customer' && run("miGuessSide('contacts.csv')") === '' && run("miGuessSide('customers and suppliers.csv')") === '', 'the name says customers or suppliers, or nothing; both named is not a guess');
run("miFresh(); MOVE_IN_VIEW.f.kind = 'contacts';");
pick('contacts-2025.csv', 'Vendor,Phone\nA,1');
ok(run('MOVE_IN_VIEW.f.side') === 'supplier' && run('MOVE_IN_VIEW.f.sideRead') === true && /mi-side-read/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'a header that says Vendor reads as suppliers, said on the screen with "change it if wrong"');
run("miSet('side', 'customer');");
ok(run('MOVE_IN_VIEW.f.sideRead') === false && !/mi-side-read/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'a hand pick is no longer a guess');
run("miFresh(); MOVE_IN_VIEW.f.kind = 'contacts';");
pick('contacts.csv', 'ContactName,Email\nA,a@example.com');
const unsure = run('miFileStepHTML(MOVE_IN_VIEW.f)');
ok(run('MOVE_IN_VIEW.f.side') === '' && /mi-side-ask/.test(unsure) && run('miFileGuard(MOVE_IN_VIEW.f)') === 'Pick which list this file is for', 'a file that does not say asks, in the list row, and Read the file waits');
pick('qb-customers.csv', 'x\n1');
ok(run('MOVE_IN_VIEW.f.side') === 'customer', 'another file is read afresh (the last guess is not carried)');

console.log('\n== row 29: which day to use ==');
run("MOVE_IN_VIEW.booksFrom = '2025-07-01'; MOVE_IN_VIEW.f.kind = 'trial_balance';");
ok(/mi-asat-hint/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')) && /1 July 2025/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'a trial balance names the books first day, in words, under the move date');
run("MOVE_IN_VIEW.f.kind = 'general_ledger';");
ok(!/mi-asat-hint/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'the journals date is a last day, so no first-day line there');

console.log('\n== row 30: contacts before journals ==');
ok(/mi-order-journals/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'the journals file step says contacts come first');
run("MOVE_IN_VIEW.f.kind = 'accounts';");
ok(!/mi-order-journals/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'and only there');

console.log('\n== rows 20 / 25: the page ==');
ok(/Xero or QuickBooks: use Move in/.test(read('public/app/books-start.js')), 'the switch-on dialog (its start-day note) names Move in for a past year');
const html = pageText('accounts.html');
const go = html.slice(html.indexOf('function todoGo('), html.indexOf('function todoButton('));
ok(/TODO_KIND_SCREEN = \{ books_start_outside: 'movein' \}/.test(html) && /TODO_KIND_SCREEN\[todoItem\.kind\]/.test(go), 'Bring the figures in (the books_start_outside row) opens Move in, not the typed opening balances');
ok(/cap-move-in-file\.js/.test(html), 'accounts.html loads the File step');
console.log('\n' + n + ' checks passed');
