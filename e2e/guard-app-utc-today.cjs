/**
 * guard-app-utc-today.cjs — books, bank and returns screens never cut a "today" or a stored moment's day from the UTC clock (walk AU-R5, 28 Nov 2026, day drift P2).
 *
 * The one shop-day reader is CBShopTime.today(moment?) (public/app/shop-time.js; bkToday() wraps it). A UTC cut (`new Date().toISOString().slice(0, 10)`) is a day BEHIND the
 * shop's from 18:30 to 24:00 UTC (Asia/Kolkata) and a day behind from 13:00 UTC in Sydney: the trial balance, the bank sign-off date and the BAS request disagreed by a day.
 * Two shapes fail here, in the books / bank / returns / period screens (public/app):
 *   1. a clock read cut to a day:  new Date().toISOString().slice(0, 10)  ·  new Date(Date.now()...).toISOString().slice(0, 10)  ·  Date.now() ... slice
 *   2. a stored moment shown as a day by cutting its text:  x.at / made_at / signed_at / added_at .slice(0, 10)  (use the shop's day of that moment)
 * A line that is UTC on purpose, or whose only UTC read is the fallback when the shop clock is not loaded, says `utc-ok: <why>` on the same line.
 * Run: node e2e/guard-app-utc-today.cjs   (exit 1 with the lines; the self-test plants a bad line and must see it fail)
 */
'use strict';
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'public', 'app');
const FAMILY = /^(books-.*|cap-books.*|cap-bank.*|bank-.*|cap-period.*|period-pick|cap-finance-returns|cap-returns.*)\.js$/;
const CLOCK_DAY = /(new Date\(\s*\)|new Date\(\s*Date\.now\(\)[^)]*\)|Date\.now\(\))[^;]*\.toISOString\(\)\s*\.(slice|substr|substring|split)\(\s*(0\s*,\s*(10|7)|'T')/;
const STORED_DAY = /\.(at|made_at|signed_at|added_at)\b\s*(\|\|\s*'')?\s*\)?\s*\.slice\(\s*0\s*,\s*10\s*\)/;
const skip = (line) => /utc-ok/.test(line) || /^\s*(\/\/|\*|\/\*)/.test(line);
function scan(text, name) {
  const bad = [];
  text.split('\n').forEach((line, i) => {
    if (!skip(line) && (CLOCK_DAY.test(line) || STORED_DAY.test(line))) bad.push(name + ':' + (i + 1) + '  ' + line.trim().slice(0, 120));
  });
  return bad;
}
if (process.argv.includes('--self-test')) {
  const planted = scan("var today = new Date().toISOString().slice(0, 10);\nvar d = String(item.at || '').slice(0, 10);\nvar ok = new Date().toISOString().slice(0, 10); /* utc-ok: test */", 'planted');
  if (planted.length !== 2) { console.log('guard-app-utc-today self-test FAILED: expected 2 planted lines caught, got ' + planted.length); process.exit(1); }
  console.log('guard-app-utc-today self-test: 2 planted UTC days caught, 1 utc-ok line passed');
  process.exit(0);
}
const files = fs.readdirSync(APP).filter((f) => FAMILY.test(f));
const bad = [];
for (const f of files) bad.push(...scan(fs.readFileSync(path.join(APP, f), 'utf8'), 'public/app/' + f));
if (bad.length) { console.log('guard-app-utc-today: ' + bad.length + ' UTC day(s) in a books / bank / returns screen. Use CBShopTime.today(moment?) or add `utc-ok: why`:\n' + bad.join('\n')); process.exit(1); }
console.log('guard-app-utc-today: ' + files.length + ' books / bank / returns files, no UTC day cut from a clock or a stored moment');
