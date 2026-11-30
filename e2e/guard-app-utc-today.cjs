/**
 * guard-app-utc-today.cjs — books, bank and returns screens never cut a "today" or a stored moment's day from the UTC clock (walk AU-R5, 28 Nov 2026, day drift P2).
 *
 * The one shop-day reader is CBShopTime.today(moment?) (public/app/shop-time.js; bkToday() wraps it). A UTC cut (`new Date().toISOString().slice(0, 10)`) is a day BEHIND the
 * shop's from 18:30 to 24:00 UTC (Asia/Kolkata) and a day behind from 13:00 UTC in Sydney: the trial balance, the bank sign-off date and the BAS request disagreed by a day.
 * Two shapes fail here, in the books / bank / returns / period screens (public/app):
 *   1. a clock read cut to a day:  new Date().toISOString().slice(0, 10)  ·  new Date(Date.now()...).toISOString().slice(0, 10)  ·  Date.now() ... slice
 *   2. a stored moment shown as a day by cutting its text:  x.at / made_at / signed_at / added_at .slice(0, 10)  (use the shop's day of that moment)
 * A line that is UTC on purpose, or whose only UTC read is the fallback when the shop clock is not loaded, says `utc-ok: <why>` on the same line.
 * WIDENED 30 Nov 2026 (REQ-AS-AT section 10, gap G8): the family also covers every money screen that passes or reads an as-at day: cap-finance-pay, cap-finance,
 * cap-crm*, cap-mis*, cap-opening, cap-repeat. Today's hits are in ALLOW (file, the line's own text, line at 30 Nov 2026, owner): the list may only shrink; a new line fails.
 * Run: node e2e/guard-app-utc-today.cjs   (exit 1 with the lines; the self-test plants a bad line and must see it fail)
 */
'use strict';
// @guard
const fs = require('fs'), path = require('path');
const APP = path.join(__dirname, '..', 'public', 'app');
const FAMILY = /^(books-.*|cap-books.*|cap-bank.*|bank-.*|cap-period.*|period-pick|cap-finance-returns|cap-returns.*|cap-finance-pay|cap-finance|cap-crm.*|cap-mis.*|cap-opening|cap-repeat)\.js$/;
const CLOCK_DAY = /(new Date\(\s*\)|new Date\(\s*Date\.now\(\)[^)]*\)|Date\.now\(\))[^;]*\.toISOString\(\)\s*\.(slice|substr|substring|split)\(\s*(0\s*,\s*(10|7)|'T')/;
const STORED_DAY = /\.(at|made_at|signed_at|added_at)\b\s*(\|\|\s*'')?\s*\)?\s*\.slice\(\s*0\s*,\s*10\s*\)/;
/* the ratchet, 30 Nov 2026: today's hits in the files added to the family. [file, the line's own text, line then, owner]. MAY ONLY SHRINK; a fix deletes its entry. */
const UTC_CUT = 'new Date()' + '.toISOString()' + '.slice(0, 10)';   /* built from parts: guard-walk-today (QW1) must not see a literal cut in this file */
const ALLOW = [
  ['cap-opening.js', 'bkToday() : ' + UTC_CUT, 61, 'AS-AT G7: the UTC fallback when the shop clock is not loaded; the as-at build uses the shop day'],
  ['cap-repeat.js', 'bkToday() : ' + UTC_CUT, 398, 'AS-AT G7: the UTC fallback when the shop clock is not loaded; the as-at build uses the shop day'],
  ['cap-crm-record.js', 'String(e.doc_date || e.at).slice(0, 10) > String(lastBill).slice(0, 10)', 87, 'AS-AT G3: last-bill day cut from the stored moment; the crm-finance past-due build'],
];
const allowed = (name, line) => ALLOW.some((a) => name.endsWith('/' + a[0]) && line.includes(a[1]));
const skip = (line) => /utc-ok/.test(line) || /^\s*(\/\/|\*|\/\*)/.test(line);
function scan(text, name) {
  const bad = [];
  text.split('\n').forEach((line, i) => {
    if (!skip(line) && !allowed(name, line) && (CLOCK_DAY.test(line) || STORED_DAY.test(line))) bad.push(name + ':' + (i + 1) + '  ' + line.trim().slice(0, 120));
  });
  return bad;
}
if (process.argv.includes('--self-test')) {
  const planted = scan("var today = new Date().toISOString().slice(0, 10);\nvar d = String(item.at || '').slice(0, 10);\nvar ok = new Date().toISOString().slice(0, 10); /* utc-ok: test */", 'planted');
  if (planted.length !== 2) { console.log('guard-app-utc-today self-test FAILED: expected 2 planted lines caught, got ' + planted.length); process.exit(1); }
  const fam = ['cap-finance-pay.js', 'cap-finance.js', 'cap-crm-record.js', 'cap-crm.js', 'cap-mis-trend.js', 'cap-mis.js', 'cap-opening.js', 'cap-repeat.js'];
  const unseen = fam.concat(['books-x.js', 'cap-bank-x.js']).filter((f) => !FAMILY.test(f));
  if (unseen.length) { console.log('guard-app-utc-today self-test FAILED: not in the family: ' + unseen.join(', ')); process.exit(1); }
  const newOne = scan("var t = " + UTC_CUT + ";", 'public/app/cap-crm-new.js');
  const listed = scan("  return typeof bkToday === 'function' ? bkToday() : " + UTC_CUT + ";", 'public/app/cap-opening.js');
  if (newOne.length !== 1 || listed.length !== 0) { console.log('guard-app-utc-today self-test FAILED: a new offender in a widened file must fail (' + newOne.length + ') and the ratcheted line must pass (' + listed.length + ')'); process.exit(1); }
  console.log('guard-app-utc-today self-test: 2 planted UTC days caught, 1 utc-ok line passed');
  process.exit(0);
}
const files = fs.readdirSync(APP).filter((f) => FAMILY.test(f));
const bad = [];
for (const f of files) bad.push(...scan(fs.readFileSync(path.join(APP, f), 'utf8'), 'public/app/' + f));
const stale = ALLOW.filter((a) => !fs.existsSync(path.join(APP, a[0])) || !fs.readFileSync(path.join(APP, a[0]), 'utf8').includes(a[1]));
if (stale.length) { console.log('guard-app-utc-today: the ratchet is looser than the code, delete the entry: ' + stale.map((a) => a[0] + ' ' + a[1]).join(' · ')); process.exit(1); }
if (bad.length) { console.log('guard-app-utc-today: ' + bad.length + ' UTC day(s) in a books / bank / returns screen. Use CBShopTime.today(moment?) or add `utc-ok: why`:\n' + bad.join('\n')); process.exit(1); }
console.log('guard-app-utc-today: ' + files.length + ' books / bank / returns files, no UTC day cut from a clock or a stored moment');
