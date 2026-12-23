'use strict';
// @type: unit
/**
 * screen-notes.test.cjs — the HELP SLOT guard (coverage-map focus, 23 Dec 2026). Fails if a swept screen loses its help note or its slot.
 *
 * Cases: every code the screen sweep covers (46 nav screens, PM/SCREEN-SWEEP.json 23 Dec) has a row in app/screen-notes.js and is a code of the register
 * (screens.js or the small apps' rows in screen-id.js) · each note obeys the copy budget · screen-id.js draws the slot with testid help-q-<code> ·
 * app.html stamps it after the heading code (stampScreenHelp) and loads the table · customer-bar.js draws it for the customer pages ·
 * every page that loads screen-id.js, and the four customer pages, load screen-notes.js (screen-id.js after it).
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/screen-id
 * Run: node e2e/screen-notes.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const SWEPT = ('CTR001 RAL001 RAL002 RAL003 RAL004 RAL005 RAL006 WRK001 WRK002 WRK003 WRK004 CAT001 CAT002 CAT003 CAT004 CAT005 CTG002 BUS002 BUS003 BUS004 BUS005 BUS006 BUS007 BUS008 BUS009 BUS010 BUS011 BUS012 BUS013 BUS015 ' +
  'DTL001 DTL006 DTL007 MSG001 INS001 INS003 TSK003 TSK006 TSK007 EMP001 DOC001 KYB001 STR001 NSH001 SHP001 STD001 PRM001').split(' ');
const sb = { console }; sb.window = sb; vm.createContext(sb);
vm.runInContext(read('public/app/screen-notes.js'), sb);
const N = sb.CBScreenNotes;
const regSrc = read('public/app/screens.js') + read('public/app/screen-id.js');
const missing = SWEPT.filter((c) => !N.has(c));
check(missing.length === 0, 'every swept screen has a note (' + SWEPT.length + ' codes)' + (missing.length ? ': missing ' + missing.join(' ') : ''));
const unknown = Object.keys(N.NOTES).filter((c) => !new RegExp('["\']' + c + '["\']').test(regSrc));
check(unknown.length === 0, 'every note is keyed by a register code' + (unknown.length ? ': ' + unknown.join(' ') : ''));
const words = (s) => s.trim().split(/\s+/).length;
const long = Object.entries(N.NOTES).filter(([, n]) => words(n[0]) > 5 || words(n[1]) > 14 || words(n[2]) > 14 || n.some((x) => /[{}<>]/.test(x)));
check(long.length === 0, 'the copy budget: title <= 5 words, lines <= 14 words, no markup' + (long.length ? ': ' + long.map((x) => x[0]).join(' ') : ''));
const id = read('public/app/screen-id.js');
check(/testid: 'help-q-' \+ code/.test(id) && /CBScreenNotes\.has\(code\)/.test(id), 'screen-id.js draws the one slot as help-q-<code> from the notes');
const app = read('public/app.html');
check(/function stampScreenHelp\(/.test(app) && /stampScreenHelp\(tag, info\.code\)/.test(app) && /app\/screen-notes\.js/.test(app), 'app.html stamps the slot after the heading code and loads the table');
check(/testid: 'help-q-' \+ opts\.screen/.test(read('public/app/customer-bar.js')), 'customer-bar.js draws the slot as help-q-<screen>');
const pages = fs.readdirSync(path.join(__dirname, '..', 'public')).filter((f) => f.endsWith('.html')).map((f) => 'public/' + f);
const bad = pages.filter((f) => {
  const t = read(f), a = t.indexOf('app/screen-id.js'), n = t.indexOf('app/screen-notes.js');
  return a >= 0 && !(n >= 0 && n < a);
});
check(bad.length === 0, 'every page with screen-id.js loads screen-notes.js first' + (bad.length ? ': ' + bad.join(' ') : ''));
const customer = ['store', 'shop', 'network-shop', 'promo'].filter((p) => !/app\/screen-notes\.js/.test(read('public/' + p + '.html')));
check(customer.length === 0, 'the customer pages load screen-notes.js' + (customer.length ? ': ' + customer.join(' ') : ''));
console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
