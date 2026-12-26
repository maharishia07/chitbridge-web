/**
 * auditor-path-1223.test.cjs — the auditor's walkthrough parts: the entry's one timeline (oldest first, undated last), the trail of steps, the Lock's facts list (reads bkLockWhyWords and the row's own figures), and the cash-basis sentence on the BAS basis line.
 * Run: node tests/auditor-path-1223.test.cjs
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { pageText } = require('../e2e/lib/page-text.cjs');
let pass = 0, fail = 0;
const ok = (name, cond, why) => { if (cond) { pass++; console.log('   ok   ' + name); } else { fail++; console.log('   FAIL ' + name + (why ? '\n          ' + why : '')); } };
const src = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', file), 'utf8');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const sandbox = (extra) => { const box = Object.assign({ esc, tx: (t) => t, txf: (t) => t, console }, extra || {}); box.globalThis = box; box.window = box; vm.createContext(box); return box; };

/* 1. the timeline */
const hist = sandbox({ shopStamp: (iso) => String(iso).slice(0, 16), CBBooksActing: { madeByWords: () => 'Sam Owner (owner)' } });
vm.runInContext(src('app/cap-entry-history.js'), hist);
const H = hist.CBEntryHistory;
const entry = { entry_no: 'MJ/2026-27/000002', narration: 'Bank statement 12 Oct: RENT', recorded_at: '2026-12-23T12:31:00Z', reversed_by: 'MJ/2026-27/000009' };
const mark = { at: '2026-12-27T10:04:00Z', by_name: 'Alex Accountant', note: 'Is the lease in the business name?' };
const list = H.items(entry, mark);
ok('timeline order: added, sealed, the mark, then the undated reversal', list.length === 4 && /^Added:/.test(list[0].what) && /^Sealed/.test(list[1].what) && /^Asked:/.test(list[2].what) && /^Reversed by MJ\/2026-27\/000009/.test(list[3].what), JSON.stringify(list.map((i) => i.what)));
const early = H.items(entry, { at: '2026-12-01T00:00:00Z', by_name: 'Alex', note: '' });
ok('a mark made BEFORE the entry was recorded sorts first (by time, not by the order told)', /^Marked/.test(early[0].what), JSON.stringify(early.map((i) => i.what)));
ok('the block names its title, one list item per step', /History of this entry/.test(H.html(entry, mark)) && (H.html(entry, mark).match(/<li /g) || []).length === 4);
ok('a reversal entry says it reverses', /Reverses an earlier entry/.test(H.html({ entry_no: 'MJ/9', reverses_entry_id: 'e1', recorded_at: '2026-12-23T12:31:00Z' }, null)));
ok('the drill paints it under the entry and passes the trail', /historyBlock\(ctx, entry\)/.test(src('app/books-grant-drill.js')) && /CBTrail\.html\(deeper\)/.test(src('app/books-grant-drill.js')));

const quiet = sandbox({ CBBooksActing: { madeByWords: () => '' } });
vm.runInContext(src('app/cap-entry-history.js'), quiet);
const bankEntry = quiet.CBEntryHistory.items({ entry_no: 'MJ/5', narration: 'RENT', bank_line: { id: 'b1' }, recorded_at: '2026-12-23T12:31:00Z' }, null);
ok('a bank-line entry with no posted_by is never blank: it says from the bank statement and maker not recorded', /Added from the bank statement\. Added: RENT/.test(bankEntry[0].what) && bankEntry[0].who === 'maker not recorded', JSON.stringify(bankEntry[0]));
/* FW25-R15: History names the maker from the server's posted_by, the owner included (the real formatter, not a stand-in) */
const real = sandbox({ document: { addEventListener() {}, getElementById: () => null, querySelector: () => null } });
vm.runInContext(src('app/books-acting.js'), real);
vm.runInContext(src('app/cap-entry-history.js'), real);
const whoOf = (stamped) => real.CBEntryHistory.items(Object.assign({ entry_no: 'MJ/7', narration: 'RENT', recorded_at: '2026-12-25T05:00:00Z' }, stamped), null)[0].who;
const byOwner = { posted_by: { name: null, role: 'owner', firm: null } };
ok('an owner-made entry with no name says Owner, never "not recorded" (FW25-R15)', whoOf(byOwner) === 'Owner', whoOf(byOwner));
ok('an owner stamp that carries a name shows it with the role', whoOf({ posted_by: { name: 'Asha Rao', role: 'owner', firm: null } }) === 'Asha Rao (owner)');
ok('a staff-made entry keeps the sentence', whoOf({ posted_by: { name: 'Ravi Kumar', role: 'staff', firm: null } }) === 'Made by Ravi Kumar (staff)');
ok('no posted_by key, or a null one, still says not recorded', whoOf({}) === 'maker not recorded' && whoOf({ posted_by: null }) === 'Maker not recorded', whoOf({}) + ' | ' + whoOf({ posted_by: null }));
real.CBBooksActing.enter({ id: 's1', name: 'Client Co' }, 'auditor');
ok('in a client\'s books the owner is still just Owner', whoOf(byOwner) === 'Owner', whoOf(byOwner));
ok('the lists stay silent on the owner\'s own entry (ACC-501)', real.CBBooksActing.madeByWords(byOwner) === '');

const drillSource = src('app/books-grant-drill.js');
ok('the entry sheet fits its lines and hides the list tools on a short entry', /fill: false/.test(drillSource) && /tools: \{ bar: longEntry\(entry\) \}/ .test(drillSource));
ok('the entry sheet words the marks through the one markLine', /CBEntryHistory\.markLine\(ctx\.mk/.test(drillSource) && !/Mark checked, or ask a question/.test(drillSource));
const focusSource = src('app/focus-pop.js');
const askedAt = (focusSource.match(/function coveredControl\([^)]*\) \{[\s\S]*?\n {2}\}/) || [''])[0].match(/controlAt\(/g);
ok('the Focus button never covers a control (the way back)', /var shows = [^\n]*!coveredControl\(left, top, size\)/.test(focusSource));
ok('the control under the Focus button is asked at its four corners and its middle', (askedAt || []).length === 5);

/* P1-3: an entry opened from a ledger line (so from a Trial balance figure) carries the mark chip with words */
const withMarks = sandbox({ CBBooksActing: { madeByWords: () => '' }, BK: { mk: { state: () => ({ may: true }), mayCheck: () => true, row: () => null, chip: (id) => '<span class="mk" data-id="' + id + '"></span>' } }, bkLgNext: (line) => '<div>JOURNAL ' + line.entry_id + '</div>' });
vm.runInContext(src('app/cap-entry-history.js'), withMarks);
const opened = withMarks.bkLgNext({ entry_id: 'e1', _ix: 0 }, 'AUD');
ok('the ledger-opened entry is the page painter\'s result with the mark chip and its words above it', /^<div class="nw-acts"[^>]*><span class="sub">Mark checked, or ask a question<\/span> <span class="mk" data-id="e1">/.test(opened) && /JOURNAL e1/.test(opened), opened);
withMarks.BK.mk.state = () => ({ may: false });
ok('a seat that reads no marks gets the plain entry', withMarks.bkLgNext({ entry_id: 'e1', _ix: 0 }) === '<div>JOURNAL e1</div>');
ok('accounts.html loads the history part after cap-books.js', /cap-books\.js"><\/script><script src="\/app\/cap-entry-history\.js"/.test(pageText('accounts.html')));

/* 2. the trail */
const acting = { role: 'auditor', store: { id: 's1', name: 'Saltbush Lane Hardware' } };
const act = sandbox({ document: { getElementById: (id) => (id === 'ba_screen' ? { textContent: 'Trial balance' } : null) }, CBBooksActing: { current: () => acting, isFirm: () => acting.role !== 'owner' } });
vm.runInContext(src('app/cap-trail.js'), act);
const trail = act.CBTrail.html(['Ledger 6010', 'Entry MJ/000002']);
ok('trail: Practice, client, the page\'s own screen, deeper steps; the last is current', /Practice[\s\S]*Saltbush Lane Hardware[\s\S]*Trial balance[\s\S]*Ledger 6010[\s\S]*ba-trail-now">Entry MJ\/000002/.test(trail), trail);
acting.role = 'owner';
ok('trail: nothing in the owner\'s own books', act.CBTrail.html([]) === '');

/* 3. the Lock's facts */
const lw = sandbox({ shopDay: (d) => d });
vm.runInContext(src('app/lock-words.js'), lw);
const lockBox = sandbox({ CBLockWords: lw.CBLockWords, bkMonths: () => ['January', 'February', 'March', 'April', 'May', 'June', 'July'], bkMoney: (m) => 'A$' + (m / 100).toFixed(2), BK_PERIOD_SYM: {} });
vm.runInContext(src('app/cap-books-lock.js'), lockBox);
const good = lockBox.bkLockFactsHTML({ lock: { may: true }, entries: 4, profit_minor: 90000 });
ok('facts: earlier months locked ticked, entries and profit beside', /✓ Earlier months are locked/.test(good) && />4</.test(good) && /A\$900\.00/.test(good), good);
const waits = lockBox.bkLockFactsHTML({ lock: { may: false, why: 'Lock the earlier month first', first: { period: 7, start_date: '2026-07-01' } }, entries: 0 });
ok('facts: a month that waits shows the SAME words as bkLockWhyWords ("Lock July 2026 first.")', /✗ Lock July 2026 first\./.test(waits) && lockBox.bkLockWhyWords({ lock: { may: false, why: 'x', first: { period: 7, start_date: '2026-07-01' } } }, 'lock') === 'Lock July 2026 first.', waits);
ok('facts: no profit sent, a dash (never the sales)', />—</.test(lockBox.bkLockFactsHTML({ lock: { may: true }, entries: 1 })));
ok('the Lock confirm carries the facts', /\(info \? bkLockFactsHTML\(info\) : ''\) \+ esc\(tx\('No entries can be added/.test(src('app/cap-books-lock.js')));

/* 4. the basis line */
const bas = sandbox({});
vm.runInContext(src('app/cap-period-year.js'), bas);
const cash = bas.peReturnBasisHtml({ tax_basis: 'cash' }), acc = bas.peReturnBasisHtml({ tax_basis: 'accrual' });
ok('cash basis says box figures are paid-only and the ledger link shows every entry', /paid-only on the cash basis; the ledger link shows every entry/.test(cash), cash);
ok('accrual says no such thing; an unnamed basis says nothing', !/paid-only/.test(acc) && bas.peReturnBasisHtml({}) === '');
/* 5. the entry sheet head carries the poster (the ONE reader CBBooksActing.madeByWords, never a second sentence) */
ok('entry head: the poster line reads madeByWords and is drawn in the head', /entryMadeBy\(entry\)/.test(drillSource) && /madeByWords\(entry\)/.test(drillSource) && /data-testid="bd-who">' \+ esc\(madeBy\)/.test(drillSource));

/* 6. W-RH1-P2-PL: in a firm seat the Profit/Loss row IS the result (carries pl-profit, no bar); the owner keeps the bar and the row has no pl-profit */
const capSrc = src('app/cap-books.js');
const lift = (name) => { const at = capSrc.indexOf('function ' + name + '('); let depth = 0, end = capSrc.indexOf('{', at); for (let k = end; k < capSrc.length; k++) { if (capSrc[k] === '{') depth++; if (capSrc[k] === '}' && --depth === 0) { end = k + 1; break; } } return capSrc.slice(at, end); };
const plFns = ['bkResultIsRow', 'bkResultRowTag', 'bkProfitWord', 'bkProfitShown', 'bkPlLeadFor', 'bkPlProfitRow'].map(lift).join('\n');
const plBox = (firm) => { const b = sandbox({ BK_PL_FOOT_ON: true, BK_PL: { compare: 'none' }, bkFig: (m) => 'F' + m, bkChangePct: (x) => (x == null ? '' : 'P' + x), bkSharePct: (x) => (x == null ? '' : 'P' + x), bkPlLeadHTML: () => 'BAR', bkStRow: (cls, label, cells) => '<tr class="' + cls + '"><td>' + label + '</td></tr>' }); if (firm !== null) b.CBBooksActing = { isFirm: () => firm }; vm.runInContext(plFns, b); return b; };
const reply = { profit_minor: -41200, profit_share_bp: -4580 };
ok('firm seat: the row carries pl-profit and no bar is drawn', /<tr data-testid="pl-profit" class="bk-tot"><td>Loss/.test(plBox(true).bkPlProfitRow(reply, null, 'AUD')) && plBox(true).bkPlLeadFor(reply, null, 'AUD') === '');
ok('owner seat: the bar leads and the row has no pl-profit; no seat object the same', plBox(false).bkPlLeadFor(reply, null, 'AUD') === 'BAR' && !/pl-profit/.test(plBox(false).bkPlProfitRow(reply, null, 'AUD')) && plBox(null).bkPlLeadFor(reply, null, 'AUD') === 'BAR');

console.log('\n   ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
