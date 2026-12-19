#!/usr/bin/env node
'use strict';
/**
 * e2e/unsaved-inventory-guard.test.cjs - the RATCHET of the unsaved-leave measure (the owner 2026-08-20 "ask before you lose what you typed"; 17 Dec 2026 "how many such areas, how many closed").
 *
 * OWNS      two things: (1) the scanner e2e/lib/unsaved-inventory.cjs is proven on made-up files first, FALSE POSITIVES before anything else (a search box, a hidden field, a read-only
 *           screen, a form that already asks must not be flagged; a form with a Save and no helper must be);
 *           (2) the product is scanned and compared with e2e/fixtures/unsaved-baseline.json: a NEW form unit that no helper guards fails ("a new form screen without the helper"),
 *           a unit that was guarded on an exit and no longer is fails, and the guarded count per exit may not fall.
 * CALLED BY .github/workflows/ci.yml (offline guards); by hand: node e2e/unsaved-inventory-guard.test.cjs
 * FIX       a new form: register it (CBUnsaved.form({dirty, save}) or open it as a dialog.sheet on a page that loads sheet-dialog.js). After you CLOSED screens:
 *           node e2e/lib/unsaved-inventory.cjs --baseline   (the baseline moves up, never down).
 */
const fs = require('fs'), path = require('path');
const inv = require('./lib/unsaved-inventory.cjs');
let pass = 0, fail = 0; const failedNames = [];
const ok = (name, cond, more) => { if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; failedNames.push(name); console.log('  FAIL ' + name + (more ? '\n       ' + more : '')); } };

/* ---- 1. the scanner on made-up files ---- */
const shell = { rel: 'public/app/accounts-shell-unsaved.js', text: "window.addEventListener('beforeunload', function(){});" };
const sheet = { rel: 'public/app/sheet-dialog.js', text: "document.addEventListener('cancel', f); function onClosePress(){} root.addEventListener('popstate', b); root.addEventListener('beforeunload', l);" };
const page = { rel: 'public/finance.html', text: '<script src="/app/accounts-shell-unsaved.js"></script><script src="/app/sheet-dialog.js"></script><script src="/app/cap-fx1.js"></script><script src="/app/cap-fx2.js"></script><script src="/app/cap-fx3.js"></script><script src="/app/cap-fx4.js"></script><script src="/app/cap-fx5.js"></script><script src="/app/cap-fx6.js"></script><script src="/app/cap-fx7.js"></script><script src="/app/cap-fx8.js"></script>' };
const cap = (n, body) => ({ rel: 'public/app/cap-fx' + n + '.js', text: body });
const app = { rel: 'public/app.html', text: page.text };
const files = [shell, sheet, page, app,
  cap(1, "function bareForm(){ return '<input id=\"a\"><button onclick=\"saveBare()\">Save</button>'; }\nfunction saveBare(){ return api('x', { body: { a: 1 } }); }"),
  cap(2, "function searchOnly(){ return '<input id=\"find_q\" placeholder=\"Search\">'; }\nfunction doSearch(){ return api('x', { body: { q: 1 } }); }"),
  cap(3, "function hiddenOnly(){ return '<input type=\"hidden\" id=\"h\">'; }\nfunction saveH(){ return api('x', { body: { a: 1 } }); }"),
  cap(4, "function readOnly(){ return '<input id=\"ro\" readonly>'; }"),
  cap(6, "function watched(){ CBUnsaved.watch('host6', { save: function(){ return api('x', { body: { a: 1 } }); } }); return '<input id=\"w\">'; }"),
  cap(7, "function mount7(){ CBUnsaved.watch('host7', {}); return partField7(); }\nfunction partField7(){ return '<input id=\"p\">' + saveSeven(); }\nfunction saveSeven(){ return api('x', { body: { a: 1 } }); }\nfunction otherForm7(){ return '<input id=\"o\">' + saveSeven(); }"),
  cap(8, "function reasonBox8(){ return ui.dialog({ body: '<input id=\"why\">' }); }\nfunction askWhy8(){ reasonBox8(); return api('x', { body: { a: 1 } }); }"),
  cap(9, "function coveredNamed9(){ /* unsaved-covered-by: public/app/cap-fx5.js::guarded */ return '<input id=\"c9\">' + saveNine(); }\nfunction saveNine(){ return api('x', { body: { a: 1 } }); }"),
  cap(10, "function coveredWrong10(){ /* unsaved-covered-by: public/app/cap-fx1.js::bareForm */ return '<input id=\"c10\">' + saveTen(); }\nfunction saveTen(){ return api('x', { body: { a: 1 } }); }"),
  cap(11, "function exempt11(){ /* unsaved-exempt: a read-only month pick */ return '<select id=\"m\"></select>' + saveEleven(); }\nfunction saveEleven(){ return api('x', { body: { a: 1 } }); }"),
  cap(12, "function openAdd12(){ return ui.dialog({ body: '<input id=\"a12\">' }); }\nfunction press12(){ /* unsaved-popup-in: public/app/cap-fx12.js::openAdd12 */ return '<input id=\"p12\">' + saveTwelve(); }\nfunction saveTwelve(){ return api('x', { body: { a: 1 } }); }"),
  cap(13, "function wire13(){ coveredNamed9(); guarded(); }"),
  cap(14, "function registersElsewhere14(){ CBUnsaved.form({ dirty: function(){ return false; } }); return '<input id=\"r14\">'; }"),
  cap(15, "function coveredUnrelated15(){ /* unsaved-covered-by: public/app/cap-fx14.js::registersElsewhere14 */ return '<input id=\"c15\">' + saveFifteen(); }\nfunction saveFifteen(){ return api('x', { body: { a: 1 } }); }"),
  cap(16, "function commentedOnly16(){ /* CBUnsaved.form({ dirty: f }) is planned */ return 1; }\nfunction coveredByComment16(){ /* unsaved-covered-by: public/app/cap-fx16.js::commentedOnly16 */ return '<input id=\"c16\">' + saveSixteen(); }\nfunction saveSixteen(){ return api('x', { body: { a: 1 } }); }"),
  cap(5, "function guarded(){ CBUnsaved.form({ dirty: function(){ return false; }, save: function(){ return api('x', { body: { a: 1 } }); } }); return '<input id=\"g\">'; }"),
];
const r = inv.scan(files); const byFn = {}; r.units.forEach((u) => { byFn[u.fn] = u; });
ok('a form with a Save and no helper is a unit', !!byFn.bareForm);
ok('...and is NOT guarded on any exit (no false negative)', byFn.bareForm && !byFn.bareForm.guarded && !byFn.bareForm.guardedAny);
ok('a search box is not a unit (false positive)', !byFn.searchOnly);
ok('a hidden field is not a unit (false positive)', !byFn.hiddenOnly);
ok('a screen that never writes is not a unit (false positive)', !byFn.readOnly);
ok('a form that registers CBUnsaved.form is guarded on reload by its own word', byFn.guarded && byFn.guarded.mechanism === 'M-UNSAVED' && byFn.guarded.exits.reload === 'yes', JSON.stringify(byFn.guarded));
ok('...but not on Back or switch (no overclaim)', byFn.guarded && byFn.guarded.exits.back === 'no' && byFn.guarded.exits.switch !== 'yes');
ok('a form that registers CBUnsaved.watch is guarded like CBUnsaved.form', byFn.watched && byFn.watched.mechanism === 'M-UNSAVED' && byFn.watched.exits.reload === 'yes', JSON.stringify(byFn.watched));
ok('a mount that registers CBUnsaved.watch is guarded, and the part it paints is not counted as a screen of its own', byFn.mount7 && byFn.mount7.registers === true && byFn.mount7.exits.reload === 'yes' && !byFn.partField7, JSON.stringify(byFn.mount7));
ok('...but a second form in that file that no registering function names is NOT guarded (no overclaim from a shared helper)', byFn.otherForm7 && byFn.otherForm7.registers === false && !byFn.otherForm7.guarded && byFn.otherForm7.exits.reload === 'no', JSON.stringify(byFn.otherForm7));
ok('a field painted by a helper that opens a dialog is a popup (close asked on the page that loads sheet-dialog.js, part on app.html), not a screen', byFn.askWhy8 && byFn.askWhy8.kind === 'popup' && byFn.askWhy8.exits.close === 'part' && byFn.askWhy8.exits.menu === undefined, JSON.stringify(byFn.askWhy8));
ok('a unit that names a registering function (unsaved-covered-by) is guarded like it; one that names a function holding no registration is NOT (no overclaim)', byFn.coveredNamed9 && byFn.coveredNamed9.registers === true && byFn.coveredNamed9.exits.reload === 'yes' && byFn.coveredWrong10 && byFn.coveredWrong10.registers === false && !byFn.coveredWrong10.guarded, JSON.stringify([byFn.coveredNamed9, byFn.coveredWrong10]));
ok('a covered-by marker whose target registers but is on no path of the unit (no file names both) does NOT count (no gaming by naming any registering function)', byFn.coveredUnrelated15 && byFn.coveredUnrelated15.registers === false && !byFn.coveredUnrelated15.guarded, JSON.stringify(byFn.coveredUnrelated15));
ok('a registration that sits only in a comment is no registration: a unit covered by it does NOT count', byFn.coveredByComment16 && byFn.coveredByComment16.registers === false && !byFn.coveredByComment16.guarded, JSON.stringify(byFn.coveredByComment16));
const linkEmpty = inv.realCells({ units: [] }), linkReal = inv.realCells({ units: [{ id: 'public/app/cap-finance-terms.js::ftShopPaint', circle: true }] });
ok('the real-screen link: a cell that names a unit the scan does not have is a PROBLEM (never a silent zero); a named unit that exists counts once', linkEmpty.problems.length > 0 && linkEmpty.proven === 0 && linkReal.proven === 1 && linkReal.cells >= 5, JSON.stringify([linkEmpty.problems.length, linkReal.proven, linkReal.cells]));
ok('a unit that says unsaved-exempt leaves the count and is listed with its reason, never guarded', !byFn.exempt11 && r.exempt.some((x) => x.id.endsWith('cap-fx11.js::exempt11') && /read-only/.test(x.reason)), JSON.stringify(r.exempt));
ok('a unit that names its dialog (unsaved-popup-in) is a popup', byFn.press12 && byFn.press12.kind === 'popup', JSON.stringify(byFn.press12));
ok('the function scanner survives a template with ${} and a regex literal', inv.scanFunctions("function a(){ var t = `x ${ (function(){ return 1; })() } y`; var r = /[}{]/g; return t; }\nfunction b(){ return 2; }").filter((f) => f.name).map((f) => f.name).sort().join() === 'a,b');

/* ---- the command line (tools/unsaved-inventory.cjs) prints the two lines the map reads ---- */
const cli = require('child_process').spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'unsaved-inventory.cjs')], { encoding: 'utf8', windowsHide: true });
ok('tools/unsaved-inventory.cjs prints the circle and whole lines', /^circle: \d+\/\d+ all exits/m.test(cli.stdout) && /^whole: \d+\/\d+ all exits/m.test(cli.stdout), cli.stdout + cli.stderr);

/* ---- 2. the product against the baseline ---- */
const now = inv.build();
const base = JSON.parse(fs.readFileSync(inv.BASE, 'utf8'));
const known = new Set([...base.guarded_ids, ...base.unguarded_ids]);
const fresh = now.units.filter((u) => !known.has(u.id));
const newUnguarded = fresh.filter((u) => !u.guarded);
ok('no NEW form screen without the helper (' + fresh.length + ' new, ' + newUnguarded.length + ' unguarded)', newUnguarded.length === 0,
  newUnguarded.slice(0, 12).map((u) => u.id + ' (' + u.kind + ')').join('\n       ') + '\n       Register it with CBUnsaved.form({dirty, save}) or open it as a dialog.sheet; see e2e/lib/unsaved-inventory.cjs header. If it is NOT a form (a false positive), say so in the PR and run: node e2e/lib/unsaved-inventory.cjs --baseline');
const exitsOf = (units) => { const o = {}; units.forEach((u) => Object.keys(u.exits).forEach((e) => { o[u.id + '|' + e] = u.exits[e]; })); return o; };
const nowE = exitsOf(now.units);
const lost = base.yes_exits.filter((k) => nowE[k] !== undefined && nowE[k] !== 'yes');
ok('no exit that asked before has stopped asking', lost.length === 0, lost.slice(0, 12).join('\n       '));
for (const set of ['circle', 'whole']) {
  const b = base.summary[set], n = now.summary[set];
  for (const e of inv.EXITS) if (b.exits[e]) ok(set + ' ' + e + ': guarded count ' + n.exits[e].yes + ' >= baseline ' + b.exits[e].yes, n.exits[e].yes >= b.exits[e].yes);
  ok(set + ': units guarded on every exit ' + n.all_exits_guarded + ' >= baseline ' + b.all_exits_guarded, n.all_exits_guarded >= b.all_exits_guarded);
}
const newExempt = now.exempt.filter((x) => !(base.exempt_ids || []).includes(x.id));
ok('no NEW exemption (' + now.exempt.length + ' exempt): a screen that says unsaved-exempt is added only with the baseline, so a reviewer reads its reason', newExempt.length === 0, newExempt.map((x) => x.id + ': ' + x.reason).join('\n       ') + '\n       then: node e2e/lib/unsaved-inventory.cjs --baseline');
const stale = base.unguarded_ids.filter((id) => { const u = now.units.find((x) => x.id === id); return u && u.guarded; });
ok('the baseline lists no unit that is guarded now (tighten it: node e2e/lib/unsaved-inventory.cjs --baseline)', stale.length === 0, stale.slice(0, 10).join('\n       '));

failedNames.forEach((name) => console.log('  FAILED: ' + name));
console.log('\nunsaved-inventory-guard: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
