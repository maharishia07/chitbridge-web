'use strict';
/* MOVEIN-PLAN-ONCE-WEB-1 (2026-12-23): the waiting move-in state is a money risk, so it shows on Home's To do and on the BAS return, not only on the done screen.
   A  the return (BAS): links_waiting puts the api's first note ABOVE the fold with the way to the last file; the fold keeps the other notes; nothing waiting = the fold as before
   B  Home To do: the api row kind move_in_links_waiting is drawn by the one row painter with its words and the button "Add the last file", and its screen (movein) is a tab here
   Fails without the change: the BAS note stays folded and no row opens Move in.
   Run in CI only (never on the laptop). */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const { liftFns } = require('../e2e/lib/lift-fn.cjs');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ok  ' + m); };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const WORDS = 'Waiting for the last move-in file: sales not yet linked to payments. Until it comes these sales read as unpaid, so the figures are not ready to lodge.';

console.log('\n== A: the BAS return ==');
const sb = { esc, tx: (s) => s };
const cx = vm.createContext(sb);
vm.runInContext(liftFns('public/app/cap-period-close.js', ['peLinksWaitingHTML', 'peFoldedNotes', 'peAskedHTML']) + '\n' + liftFns('public/app/cap-period.js', ['peReturnNotesHTML']), cx);
const waiting = { links_waiting: true, notes: [WORDS, 'Another note'] };
const html = vm.runInContext('peReturnNotesHTML(' + JSON.stringify(waiting) + ')', cx);
const above = html.slice(0, html.indexOf('<details'));
ok(/data-testid="pr-links-waiting"/.test(above) && above.includes('Waiting for the last move-in file: sales not yet linked to payments.'), 'the waiting note is above the fold, in words');
ok(/href="#movein"[^>]*>Add the last file</.test(above), 'with the way to the last file');
ok(html.includes('Another note') && !html.slice(html.indexOf('<details')).includes('Waiting for the last'), 'the fold keeps the other notes and does not repeat the waiting one');
const plain = vm.runInContext('peReturnNotesHTML({ notes: ["A note"] })', cx);
ok(!/pr-links-waiting/.test(plain) && plain.startsWith('<details') && plain.includes('A note'), 'nothing waiting: the fold as before');
ok(/<ul class="pe-notes"><li class="pe-note" data-testid="pr-note-0">A note<\/li><\/ul>/.test(plain), 'each note is one bullet of a real list');

console.log('\n== B: Home To do ==');
const views = fs.readFileSync(path.join(__dirname, '..', 'public/app/accounts-page-views.js'), 'utf8');
const chrome = fs.readFileSync(path.join(__dirname, '..', 'public/app/accounts-page-chrome.js'), 'utf8');
const sb2 = { esc, tx: (s) => s, todoHasNoPage: () => false /* the move-in page is there */ };
const cx2 = vm.createContext(sb2);
vm.runInContext(liftFns('public/app/accounts-page-views.js', ['todoButton', 'todoRow']) + '\nvar todoOff = (item) => item && (item.status === 503 || item.not_migrated === true || item.migrated === false || item.available === false);', cx2);
const row = vm.runInContext('todoRow(' + JSON.stringify({ kind: 'move_in_links_waiting', count: 1, words: WORDS, action: { label: 'Add the last file', screen: 'movein', call: 'POST /api/books/move-in/import' } }) + ', 0)', cx2);
ok(/data-testid="todo-row-move_in_links_waiting"/.test(row) && row.includes('Waiting for the last move-in file'), 'the To do row says it in words');
ok(/data-testid="todo-go-move_in_links_waiting"[^>]*>Add the last file</.test(row), 'with the button Add the last file');
ok(/\['movein', 'Move in'/.test(chrome) && /\(todoItem\.action \|\| \{\}\)\.screen/.test(views), 'the button opens the Move in tab (the api row names screen movein)');
console.log('\n' + n + ' checks passed');
