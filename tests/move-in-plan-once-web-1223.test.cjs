'use strict';
/* MOVEIN-PLAN-ONCE-WEB-1 (2026-12-23, decision MOVEIN-PLAN-ONCE-DEFAULT): a multi-file journals move-in sends assumed_links `later` on every file but the last and `last` on the last;
   a one-file move-in sends nothing; the waiting note shows after a `later` file and the next file offered is the last. Fails without the change: no assumed_links is ever sent.
   Run in CI only (never on the laptop). */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public/app', f), 'utf8');
const sb = {
  console, txn: (one, other, c) => String(c === 1 ? one : other), tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k] || ''),
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
  bkCur: () => 'AUD', bkMoney: (v) => String(v), bkDrCr: (v) => String(v), SESSION: { country: 'AU' }, document: { getElementById: () => null }, cblog() {}, setTimeout, Intl,
  CBList: { mounts: [], reset() {}, mount() {} }
};
sb.window = sb;
const cx = vm.createContext(sb);
['cap-move-in-skipped.js', 'cap-move-in-start.js', 'cap-move-in-file.js', 'cap-move-in.js'].forEach((f) => vm.runInContext(read(f), cx));
const run = (code) => vm.runInContext(code, cx);
const journals = (links) => run('miFresh(); MOVE_IN_VIEW.f.kind = "general_ledger"; MOVE_IN_VIEW.f.csv = "a,b"; MOVE_IN_VIEW.f.as_at = "2026-06-30"; MOVE_IN_VIEW.f.links = ' + JSON.stringify(links) + '; miLinksBody(MOVE_IN_VIEW.f)');

console.log('\n== what each file sends ==');
ok(!('assumed_links' in journals('')), 'a one-file move-in sends no assumed_links');
ok(journals('later').assumed_links === 'later', 'a file with more to follow sends later');
ok(journals('last').assumed_links === 'last', 'the last file sends last');
run('miFresh(); MOVE_IN_VIEW.f.kind = "contacts"; MOVE_IN_VIEW.f.side = "customer"; MOVE_IN_VIEW.f.csv = "a"; MOVE_IN_VIEW.f.links = "later"');
ok(!('assumed_links' in run('miLinksBody(MOVE_IN_VIEW.f)')), 'another kind never sends it (the api refuses the flag there)');
run('miFresh(); MOVE_IN_VIEW.f.kind = "general_ledger"; MOVE_IN_VIEW.f.links = "later"');
ok(!('assumed_links' in run('miBody()')), 'preflight and preview (miBody) never carry it: the api refuses it there (found on the box, 23 Dec)');
ok(/miLinksBody\(MOVE_IN_VIEW\.f\)/.test(read('cap-move-in.js').split('function miImport')[1]), 'the import call carries it');

console.log('\n== the choice on the file step ==');
run('miFresh(); MOVE_IN_VIEW.f.kind = "general_ledger"');
const step = run('miFileStepHTML(MOVE_IN_VIEW.f)');
ok(/data-testid="mi-links"/.test(step) && /my last journals file/.test(step), 'journals ask whether this is the only, a middle or the last file');
run('MOVE_IN_VIEW.f.kind = "accounts"');
ok(!/mi-links/.test(run('miFileStepHTML(MOVE_IN_VIEW.f)')), 'other kinds do not ask');
run('MOVE_IN_VIEW.f.kind = "general_ledger"; miSet("links", "later")');
ok(run('MOVE_IN_VIEW.f.links') === 'later', 'the pick is kept');

console.log('\n== the waiting note, and the last file is next ==');
run('miFresh(); MOVE_IN_VIEW.f.kind = "general_ledger"; MOVE_IN_VIEW.f.links = "later"; MOVE_IN_VIEW.out = { added: 1, merged: 0, skipped: 0, held: 0, rows: [], notes: [] }');
const done = run('miDoneHTML()');
ok(/Waiting for the last move-in file: sales not yet linked to payments\./.test(done) && /data-testid="mi-links-waiting"/.test(done), 'after a later file the waiting note is shown in words');
ok(/Add the last file/.test(done), 'and the next step is the button Add the last file');
run('miAgain()');
ok(run('MOVE_IN_VIEW.f.kind') === 'general_ledger' && run('MOVE_IN_VIEW.f.links') === 'last', 'that button opens the next file as the last journals file');
run('MOVE_IN_VIEW.out = { added: 1, merged: 0, skipped: 0, held: 0, rows: [], notes: [] }');
ok(!/mi-links-waiting/.test(run('miDoneHTML()')), 'after the last file the note is gone');
run('miAgain()');
ok(run('MOVE_IN_VIEW.f.links') === '', 'and the next form starts as an ordinary one');
console.log('\n' + n + ' checks passed');
