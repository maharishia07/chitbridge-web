'use strict';
/* UX-196 (practice authenticity, leaders walk 19 Nov): a practice (firm) Home draws no till-pairing row and no "Try the new Home" line; the People count reads
   "No people yet" / "1 person" / "N people", never "0 on"; the sign-in id in the Added sheet wraps whole and keeps Copy. Each check fails when its fix is undone.
   By source + the real function, offline. Run: node tests/ux196-practice-home.test.cjs */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let n = 0;
const ok = (cond, what) => { assert(cond, what); n++; console.log('  ok  ' + what); };
const rd = (p) => fs.readFileSync(__dirname + '/../' + p, 'utf8');
const practice = rd('public/app/books-practice.js');
const firmRule = (practice.match(/'(html\.bp-firm \[data-testid="shell-sidetools"\][^']*)'/) || [])[1] || '';
ok(/html\.bp-firm [^{]*\[data-testid="till-paired"\][^{]*\{display:none!important\}/.test(firmRule), 'a firm Home hides the till-pairing row (bp-firm rule names till-paired)');
ok(/classList\.toggle\('bp-firm', hidesShopCards\('sides'\)\)/.test(practice), 'bp-firm is set from the one practice rule');
const shipped = ['public/app.html', 'public/app/shell.js', 'public/app/accounts-shell.js', 'public/app/books-practice.js', 'public/app/cap-employees.js'].map(rd).join('\n');
ok(!/Try the new Home/i.test(shipped), 'no "Try the new Home" line is drawn on Home or Setup');
const sandbox = { esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'), tx: (s) => s };
sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(rd('public/app/cap-employees-copy.js'), sandbox);
const C = sandbox.CBEmployeesCopy;
ok(C.peopleCount(0) === 'No people yet' && !/\bon\b/.test(C.peopleCount(0)), 'zero people reads "No people yet", never "0 on"');
ok(C.peopleCount(1) === '<b>1 person</b>', 'one person reads "1 person"');
ok(C.peopleCount(3) === '<b>3 people</b>', 'three people read "3 people"');
const id = 'asha01@a-very-long-practice-name-pty-ltd';
const html = C.nameWithCopy(id, 'emp-added-id', 'mono');
ok(/data-testid="emp-added-id"[^>]*overflow-wrap:anywhere;word-break:break-all;min-width:0/.test(html) || /overflow-wrap:anywhere;word-break:break-all;min-width:0[^>]*>/.test(html), 'the sign-in id wraps instead of being cut off');
ok(html.includes(id) && /data-testid="emp-copy"[^>]*data-copy="asha01@a-very-long-practice-name-pty-ltd"/.test(html), 'the whole id is drawn and Copy keeps it');
ok(/Copy\.nameWithCopy\(.*'emp-added-id'/.test(rd('public/app/cap-employees.js')) && /Copy\.peopleCount\(E\.counts\.on/.test(rd('public/app/cap-employees.js')), 'the Added sheet and the People count go through the one helper');
console.log(n + ' checks passed');
