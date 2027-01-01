/* tests/firm-walk-1225.test.cjs - the Sunday rehearsal and the owner's look at the firm's pages (25 Dec): a loss is called a loss; the caret sits on the name's line; a short entry's lines take their own height; a firm's Home is full width.
 * HAND: a balance sheet line of -8,101.36 reads "Loss for the year to date", the figure keeps its sign; a P&L of -8,101.36 reads "Loss".
 * CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8').replace(/\r\n/g, '\n');
const networkPage = pageText('public/network.html');
const books = read('app/cap-books.js');
const block = (name) => books.slice(books.indexOf('function ' + name + '('), books.indexOf('\n}\n', books.indexOf('function ' + name + '(')) + 3);
const grab = (name) => { const at = books.indexOf('function ' + name + '('), one = books.slice(at, books.indexOf('\n', at)); return /\}\s*(\/\*.*)?$/.test(one) ? one : block(name); };
const box = { tx: (s) => s, bkBsShownDay: () => '2026-12-25', bkBooksStart: () => '', bkSpan: (a, b) => a + ' to ' + b };
vm.createContext(box);
vm.runInContext(grab('bkProfitWord') + '\n' + grab('bkProfitShown') + '\n' + block('bkBsLineName'), box);
const line = (amount) => box.bkBsLineName({ role: 'profit_to_date', name: 'Profit for the year to date', amount_minor: amount }, { fy_from: '2026-07-01' });
assert.strictEqual(line(-810136), 'Loss for the year to date · 2026-07-01 to 2026-12-25');
assert.strictEqual(line(810136), 'Profit for the year to date · 2026-07-01 to 2026-12-25');
assert.strictEqual(box.bkProfitWord(-810136), 'Loss');
assert.ok(!/tx\(profit >= 0 \? 'Profit' : 'Loss'\)/.test(books), 'both P&L bottom lines read the one word');
/* LW25-01: the client list's own rule keeps the caret on the name's line; no other list's cell is laid out differently */
assert.ok(read('app/books-practice.js').includes('#bp_list .cbl-row[aria-expanded]>.cbl-cell:has(>.bp-nm){display:flex;align-items:center;gap:6px}'));
assert.ok(read('app/books-grant-drill.js').includes("(longEntry(entry) ? '' : ' bd-fit')") && networkPage.includes('.bd-list.bd-fit{height:auto;min-height:0;flex:none}'), 'a short entry takes its lines\' height');
assert.ok(read('app/books-practice.js').includes('html.bp-firm .cbsh-main[data-tab=home] .cbsh-inner{max-width:none}'), 'a firm\'s Home uses the whole width');
const practice = read('app/books-practice.js');
assert.ok(practice.indexOf("flagButton() + '</span>' + (practiceKit.addClient") > 0 && read('app/books-practice-mine.js').includes('<p class="bp-addline">'), 'Add a client ends the title line');
/* LW25-15: one name for the journal act, read by the button, the menu and the sheet */
const acting = read('app/books-acting.js'), view = read('app/books-grant-view.js');
const nameFor = (role, posting) => vm.runInNewContext(acting.slice(acting.indexOf('  function journalWords() {'), acting.indexOf('  /** LW25-13:')) + 'journalWords();', { context: role && { role, posting }, words: (s) => s });
assert.strictEqual(nameFor('adviser', 'owner_approves'), 'Prepare a journal');
assert.strictEqual(nameFor('adviser', 'adviser_posts'), 'Write a journal');
assert.strictEqual(nameFor(null), 'Write a journal');
assert.strictEqual(view.split('CBBooksActing.journalWords()').length, 3, 'the button and the menu option');
assert.ok(!view.includes("'Prepare a journal'") && read('app/cap-entry.js').includes("e.kind === 'journal' ? enJournalWords()"));
/* LW25-13 and 14: the ways back read alike; the prepare button is quiet */
assert.ok(view.includes('class="act quiet" id="bv_prepare"') && !view.includes('id="bv_back"') && acting.includes('class="ba-crumbs"') && /* the band itself has no second way back: Clients stands in the crumb line */acting.includes('.bv-band .act.quiet,#bd_back,#bd_src_back{background:transparent'));
/* LW25-12: a client never marked is never told that nothing changed */
const list = read('app/books-grant-list.js');
const empty = (seen) => vm.runInNewContext(list.slice(list.indexOf('  function sinceEmpty() {'), list.indexOf('  /** UX-223:')) + 'sinceEmpty();', { Number, grantKit: { viewState: { seen }, words: (s) => s, neverCheckedWords: (n) => n + ' entries posted since your access began.' } });
assert.strictEqual(empty({ total: 0, since: { never: true } }).title, 'You have not checked this client yet');
assert.strictEqual(empty({ total: 0, since: { never: false } }).title, 'Nothing has changed since your last check');
/* LW25-23: the band is one line: the ABN in the pack's groups, the facts never wrap, an empty period slot takes no room */
const reg = read('app/tax-registration.js');
const box2 = { root: { shopReg: () => ({ abn: { check: (n) => (n === '53004931591' ? { ok: true, formatted: '53 004 931 591' } : { ok: false }) } }) } };
box2.root.taxNumberShown = require('./support-tax-number.cjs')(box2.root.shopReg);
const shown = (n) => vm.runInNewContext(reg.slice(reg.indexOf('  /** the number as every screen shows it'), reg.indexOf('  /** the tax number with')) + 'grouped("AU", "' + n + '");', box2);
assert.strictEqual(shown('53004931591'), '53 004 931 591');
assert.strictEqual(shown('123'), '123');
/* LW25-23 (25 Dec): one line, never two. The owner's yes of 1 Jan 2027: the tax number line may wrap on phones only, so white-space:normal stands inside @media(max-width:700px) and nowhere else */
const wide = reg.replace(/@media\(max-width:700px\)\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
assert.ok(reg.includes('.bv-band .bv-slot:empty{display:none}') && /\.ba-reg\{[^}]*white-space:nowrap/.test(wide) && !/\.ba-reg[\w.:-]*\{[^}]*white-space:normal/.test(wide));
/* LW25-26: under 1280 the period line of a statement has a line of its own in the firm's seat */
assert.ok(/@media \(min-width:701px\) and \(max-width:1279px\)\{[^}]*\.supacts\{flex-wrap:wrap\}/.test(read('app/accounts-seat.css')));
console.log('firm-walk-1225: ok');
