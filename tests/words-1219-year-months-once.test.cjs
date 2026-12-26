/* tests/words-1219-year-months-once.test.cjs — books-tax group 2 (FABLE-1130C-23 · PF-9): Year close names the open months ONCE; the P&L says what its profit is, once.
 * HAND-COMPUTED  3 months open + a server refusal named months_open -> one "12 of 12 months are not locked yet" line (3 open + 9 missing) and NO second "Every month must be locked" line; a different refusal (suspense_not_nil) still shows; the P&L note is one line, never twice on a repaint.
 * OWNS the offline guard of peYearChecksHtml (months_open filtered) and bkPlBasisNote.   CARD 14-accounting */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8').split('\r\n').join('\n');
const pick = (text, name) => { const at = text.indexOf('function ' + name + '('); return text.slice(at, text.indexOf('\n}\n', at) + 2); };
const year = read('cap-period-year.js');
const ctx = { tx: (s) => s, txf: (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), esc: (s) => String(s), bkDate: (d) => d, monthNames: () => [], peYearFix: () => null };
vm.createContext(ctx);
vm.runInContext(pick(year, 'peYearWhy') + pick(year, 'peYearWarnLines') + pick(year, 'peYearChecksHtml') + ';this.checks=peYearChecksHtml;', ctx);
const open = [{ status: 'open' }, { status: 'open' }, { status: 'open' }];
const refs = [{ name: 'months_open', why: 'Every month must be locked before the year closes — still open: 2026-07.' }, { name: 'suspense_not_nil', why: 'Suspense is not nil' }];
const html = ctx.checks({}, open, refs);
assert.ok(html.includes('12 of 12 months are not locked yet'), html);
assert.ok(!html.includes('Every month must be locked'), 'the month blocker is said twice');
assert.ok(html.includes('Suspense is not nil'), 'another blocker was dropped');
const plc = read('cap-books-plcols.js');
assert.ok(/function bkPlColsPaint\(body, reply, currency\) \{\n  bkPlBasisNote\(body\);/.test(plc), 'the P&L paint no longer says its basis');
const kids = [];
const pctx = { tx: (s) => s, document: { createElement: () => ({ setAttribute() {}, style: {} }) } };
vm.createContext(pctx);
const basis = plc.split('\n').find((line) => line.startsWith('function plcBasisWords(')); /* the one-line words the note reads */
vm.runInContext(basis + '\n' + pick(plc, 'bkPlBasisNote') +';this.f=bkPlBasisNote;', pctx);
const body = { querySelector: () => (kids.length ? kids[0] : null), appendChild: (n) => kids.push(n) };
pctx.f(body);
pctx.f(body);
assert.strictEqual(kids.length, 1, 'the note repeats on a repaint');
assert.ok(/before income tax/.test(kids[0].textContent));
console.log('  ok   2 checks');
