'use strict';
/* R8-11 (path check CIR-R8-11, 29 Nov): the auditor reads at least what the owner reads. The practice door's entry sheet (books-grant-drill openEntry) drew its "Made by" line from entry.source.by only,
   but the api sends who made the entry as made_by + recorded_at on the entry itself and source is null for a bank-line or manual journal entry (GET /api/books/daybook, MJ/2026-27/000006 on sit-au):
   the door showed no "Made by" while the owner's Day book (cap-books bkPostedByHTML) did. The door now reads the entry's own made_by/recorded_at, the source's by as before.
   Run: node tests/r8-11-door-made-by.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/books-grant-drill.js', 'utf8');
const part = /  function madeByWords\(entry\) \{[\s\S]*?\n  \}\r?\n/.exec(src);
assert(part, 'madeByWords(entry) exists');
assert(src.slice(src.indexOf('function openEntry')).includes('entryMadeBy(entry)') && src.includes('madeByWords({ source: timed })'), 'openEntry hands the whole entry to entryMadeBy (R8-06: chit person + recorded_at here, the made_by sentence from CBBooksActing)');
const ctx = { words: (s) => s, whenWords: (iso) => 'at ' + iso.slice(0, 10) };
vm.createContext(ctx);
vm.runInContext(part[0], ctx);
const made = ctx.madeByWords;
// the sit-au entry: source null, made_by and recorded_at on the entry
assert.strictEqual(made({ source: null, made_by: 'Banksia Corner Cafe Pty Ltd (SIT AU R5)', recorded_at: '2026-11-29T03:14:40.314Z' }), 'Made by Banksia Corner Cafe Pty Ltd (SIT AU R5) · recorded at 2026-11-29');
// a bill the counter rang: the source names who (as before)
assert.strictEqual(made({ source: { by: 'Asha', recorded_at: '2026-11-01T01:00:00Z', doc_at: '2026-10-31T00:00:00Z' }, made_by: 'Asha' }), 'Made by Asha · recorded at 2026-11-01 · bill at 2026-10-31');
assert.strictEqual(made({ source: null }), '', 'nothing known says nothing');
console.log('PASS r8-11-door-made-by');
