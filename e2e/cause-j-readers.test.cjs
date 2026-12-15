/* e2e/cause-j-readers.test.cjs — ONE READER PER FACT (rule 2b; walk 14 Dec cause J: "the same thing counted or worded two ways", rows 9, 33, 35d). Offline, no browser.
 * OWNS      three pairs, each a reader that must go through the one helper the screen already uses (a second reader is a failure):
 *           · row 33  the trial balance's compare: the screen reads bkTbComparison(reply) (null when "No comparison" is chosen); the CSV export read reply.compare, so it still drew the three compare columns
 *           · row 9   whether Google is on: the sign-in window asks CBSignin.provider.liveKeys (REG_LIVE here); the registration PIN sentence promised Google whatever the api said
 *           · row 35d the Day book's "no file" line counts the api's `quiet` (no file + no receipt, flags apart), the To do counts no file and no receipt apart: the Day book words say "no file or receipt"
 * CALLED BY CI (the offline unit step).
 * FLOW      read the three source files ──▶ assert each fact has one reader and the words say what is counted
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 */
'use strict';
const fs = require('fs');
const path = require('path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', rel), 'utf8');
let bad = 0;
const check = (ok, words) => { console.log((ok ? '  ok  ' : '  FAIL ') + words); if (!ok) bad++; };
/** the text of one named function, from its `function name(` to the next top-level `\nfunction ` */
const bodyOf = (text, name) => { const at = text.indexOf('function ' + name + '('); if (at < 0) return ''; const end = text.indexOf('\nfunction ', at + 10); return text.slice(at, end < 0 ? undefined : end); };

const tb = read('cap-books-tbline.js');
const csv = bodyOf(tb, 'bkTbCsv');
check(csv.length > 0, 'the trial balance CSV function is found');
check(/bkTbComparison\(reply\)/.test(csv) && !/reply\.compare\b/.test(csv), 'row 33: the CSV export reads the compare through bkTbComparison(reply), never reply.compare (a second reader)');

const reg = read('register-country.js');
const lock = bodyOf(reg, 'regLockHtml');
check(lock.length > 0 && /REG_LIVE/.test(lock), 'row 9: the PIN sentence asks the same provider list as the sign-in window (REG_LIVE) before it promises Google');

const books = read('cap-books.js');
check(/entries have no file or receipt/.test(books) && !/'\{count\} entries have no file'/.test(books), 'row 35d: the Day book line says what the api counts: no file or receipt');

console.log(bad ? bad + ' failed' : 'all passed');
process.exit(bad ? 1 : 0);
