'use strict';
/* FIRST-ROW / Fable R4 P1 (28 Nov 2026): the owner's Trial balance had NO heading; the only date above the table was the bank sign-off line, whose button read "Trial balance at 30 Sept 2026" while the figures were at 29 Nov.
   Now: a real heading "Trial balance as at <shown_as_at>" (the api's day, via the ONE helper bkShownAsAt); the sign-off button reads "See the trial balance at <day>" and the line names its own day twice;
   NO other "Trial balance at" text sits above the table. Run: node tests/tb-heading-asat.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
const slice = (from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a); assert(a > 0 && b > a, 'found ' + from); return src.slice(a, b); };
const ctx = { Date, bkBooksStartMonth: () => null, bkToday: () => '2026-12-07', esc: (v) => String(v), tx: (v) => v, txf: (v, o) => v.replace('{d}', o.d), bkDate: (d) => 'D(' + d + ')', bkMountAttribute: () => '', bkTab() {} , BK: {}, bkFyFrom: () => '2026-07-01', bkDayBefore: () => '' };
vm.createContext(ctx);
const tbLine = fs.readFileSync(__dirname + '/../public/app/cap-books-tbline.js', 'utf8'); /* public/app/cap-books-tbline.js */
vm.runInContext(slice('function bkBsShownDay', 'function bkProfitWord') + tbLine + slice('function bkTbBarHTML', '/** the Total row of the trial balance'), ctx);
assert.strictEqual(ctx.bkShownAsAt({ shown_as_at: '2026-11-29', asOf: '2026-12-31' }), '2026-11-29', 'the heading day is the api shown_as_at, not the day asked');
assert.strictEqual(ctx.bkShownAsAt({ asOf: '2026-11-20' }), '2026-11-20', 'no shown_as_at: the day asked');
const bar = ctx.bkTbBarHTML('2026-12-31', true, ctx.bkShownAsAt({ shown_as_at: '2026-11-29', asOf: '2026-12-31' }));
const head = /data-testid="tb-heading"[^>]*>([^<]*)</.exec(bar);
assert(head && head[1] === 'Trial balance as at D(2026-11-29)', 'a real heading with shown_as_at: ' + (head && head[1]));
assert(/role="heading"/.test(bar), 'it is a heading for readers');
assert.strictEqual((bar.match(/Trial balance at/g) || []).length, 0, 'no "Trial balance at" text in the bar');
/* the bank line (bank-tb-line.js): button + sign-off words */
const line = { transpile: 0 };
const g = { esc: (v) => String(v) }; vm.runInNewContext(fs.readFileSync(__dirname + '/../public/app/bank-tb-line.js', 'utf8'), g);
g.window = g; const L = (g.CBBankTbLine || vm.runInNewContext('CBBankTbLine', g));
const opts = { money: (m) => 'A$' + m, day: (d) => 'D(' + d + ')', tx: (v) => v, txf: (v, o) => v.replace('{d}', o.d), codes: { note: 'n', open: 'o', at: 'a' }, ids: 'x_' };
const html = L.html([{ account_id: 1, state: 'earlier', period_to: '2026-09-30', statement_minor: 2082250, currency: 'AUD' }], opts);
assert(!/Trial balance at/.test(html), 'the sign-off button never reads like a heading');
assert(/See the trial balance at D\(2026-09-30\)/.test(html), 'the button says it is an action');
assert(/Signed off to D\(2026-09-30\) · Statement at D\(2026-09-30\)/.test(html), 'the sign-off line says its own day');
console.log('  ok  Trial balance heading = shown_as_at; no second "Trial balance at" above the table');
