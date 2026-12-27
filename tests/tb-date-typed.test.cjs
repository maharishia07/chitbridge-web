'use strict';
/* YE-F-02 (21 Nov 2026) + ACC-471 (7 Dec 2026): the owner's Trial balance showed only today. A control of the line (the day dropdown, ‹ ›) puts the chosen day in BK.tbDay first, because bkTab replaces the box and bkTB would otherwise
   find no box and fall back to today. The request's asOf must equal the chosen day. The dropdown holds today and each month end back to the month the books start (no month of its own: bkToday, BK.lk.booksStart).
   Run: node tests/tb-date-typed.test.cjs */
const fs = require('fs'), assert = require('assert'), vm = require('vm');
const src = fs.readFileSync(__dirname + '/../public/app/cap-books.js', 'utf8');
const line = fs.readFileSync(__dirname + '/../public/app/cap-books-tbline.js', 'utf8'); /* the line's own file (public/app/cap-books-tbline.js) */
const slice = (from, to, text) => { const own = text || src, a = own.indexOf(from), b = own.indexOf(to, a); assert(a > 0 && b > a, 'found ' + from); return own.slice(a, b); };
const asked = [];
let box = { value: '2026-11-21' }; /* the day box on screen; the repaint replaces it, as bkTab does */
const body = { set innerHTML(v) { box = /id="tb_asof"/.test(v) ? { value: (/<option value="([^"]*)" selected/.exec(v) || [])[1] } : null; }, get innerHTML() { return ''; } };
const ctx = {
  BK: { lk: { booksStart: '2026-07-01' } }, window: {} /* no one-row form here: today's page */, URLSearchParams, Date, isNaN, location: { search: '' }, bkToday: () => '2026-11-21', esc: (v) => String(v), tx: (v) => v, txf: (v, o) => v.replace('{d}', o.d), bkMountAttribute: () => '', bkQuiet() {}, bkBooksStartMonth: () => '2026-07',
  document: { getElementById: (id) => (id === 'tb_asof' ? box : id === 'bk_body' ? body : null) },
  bkTab(t) { box = null; ctx.bkTB(body); }, /* the repaint: the old box is gone before bkTB runs */
  api: async (name, o) => { asked.push(o.query.asOf); throw new Error('stop'); },
  bkErr: () => '', bkRefused: () => '', bkDate: (d) => d, bkTbLineLoaded: async () => {}
};
vm.createContext(ctx);
vm.runInContext(line + slice('async function bkTB', 'var currency = reply') + '} catch (e) {} }', ctx);
vm.runInContext(slice('function bkTbSeedDay', '/** the Trial balance tab'), ctx);
(async () => {
  const days = ctx.bkTbDays('2026-11-21');
  assert.deepStrictEqual(Array.from(days), ['2026-11-21', '2026-10-31', '2026-09-30', '2026-08-31', '2026-07-31'], 'today, then each month end back to the month the books start (July)');
  assert.deepStrictEqual(Array.from(ctx.bkTbDays('2026-09-12')), ['2026-11-21', '2026-10-31', '2026-09-30', '2026-09-12', '2026-08-31', '2026-07-31'], 'a day carried in the address joins in its place');
  ctx.bkTbSet('day', '2026-09-30'); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(asked.pop(), '2026-09-30', 'picked 30 Sep: the request carries it, not today');
  box = { value: '2026-09-30' }; ctx.bkTbStep(-1); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(asked.pop(), '2026-08-31', '‹ steps one place earlier');
  box = { value: '2026-08-31' }; ctx.bkTbStep(1); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(asked.pop(), '2026-09-30', '› steps one place later');
  box = { value: '2026-11-21' }; ctx.bkTbStep(1); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(asked.length, 0, '› at today goes nowhere (no request)');
  box = { value: '' }; ctx.bkTab('tb'); await new Promise((r) => setTimeout(r, 5));
  assert.strictEqual(asked.pop(), '2026-11-21', 'an empty box still reads today');
  console.log('  ok  Trial balance: the day dropdown and ‹ › reach the request; the list is the shop\'s own months');
})().catch((e) => { console.error(e); process.exit(1); });
