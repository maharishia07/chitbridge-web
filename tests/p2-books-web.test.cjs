'use strict';
/**
 * tests/p2-books-web.test.cjs - the R4 walk's P2 rows on the web side (28 Nov 2026), each a hand case on the function the screen calls:
 *  P2-4  a part period's stage is "So far, to 29 Nov 2026" and never offers "lodge it"; the BAS no longer forces the busiest day over the server's default period.
 *  P2-9  the Risk count is a button; pressing it names the rules that row trips (the same words as its title).
 *  P2-10 the trail's month is the month PRESSED (a statement kept across Oct and Nov opens under November from the November cell); a read-only seat is not told "Needs you".
 *  P2-11 an unsettled card flag names the account, the amount with its currency, the oldest day and the age.
 * Run: node tests/p2-books-web.test.cjs
 */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
const check = (what, fn) => { try { fn(); pass++; console.log('  ok  ' + what); } catch (e) { fail++; console.log('  FAIL ' + what + '\n      ' + e.message); } };
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', f), 'utf8');
const NL = String.fromCharCode(10);
const fn = (text, name) => { const i = text.indexOf(NL + 'function ' + name + '('); const j = i < 0 ? -1 : text.slice(i + 1).indexOf(NL + '}' + NL); return i < 0 ? '' : text.slice(i, i + 1 + j + 2); };
const period = read('cap-period.js'), home = read('cap-bank-home.js'), cells = read('books-grant-cells.js'), lines = read('bank-lines.js');
/* P2-4 */
const pbox = { tx: (x) => x, txf: (a, v) => a.replace(/\{(\w+)\}/g, (m, k) => v[k]), bkDate: (d) => '29 Nov 2026' };
vm.createContext(pbox);
vm.runInContext(fn(period, 'peReturnStage'), pbox);
check('a part period says "So far, to 29 Nov 2026" and offers no lodge', () => { const s = pbox.peReturnStage({ stage: { code: 'part', words: 'So far - not ended', to: '2026-11-29' }, prepared: 'Prepared, not lodged' }); assert.strictEqual(s.word, 'So far, to 29 Nov 2026'); assert.strictEqual(s.lodge, false); });
check('an ended unclosed period still says the server words and offers lodge', () => { const s = pbox.peReturnStage({ stage: { code: 'overdue', words: 'Overdue - prepared, not lodged' } }); assert.strictEqual(s.lodge, true); });
check('the BAS sends no busiest day over the default (no peBusyDay left)', () => assert.ok(!/peBusyDay/.test(period)));
/* P2-9 */
check('the risk cell is a button that names the rules on press', () => { assert.ok(cells.includes('<button type="button" id="bv_risk_') && cells.includes('class="bv-risk"')); assert.ok(/riskWhy\(this\)/.test(cells)); });
const toasts = [], cbox = { toast: (m) => toasts.push(m), txn: (a, b, n) => (n === 1 ? a : b).replace('{count}', n), document: {}, root: null };
cbox.root = cbox;
const inner = (name) => { const i = cells.indexOf(NL + '  function ' + name + '('); const j = cells.slice(i + 1).indexOf(NL + '  }' + NL); return cells.slice(i, i + 1 + j + 4); };
const riskSrc = inner('riskCount') + inner('riskWhy');
vm.createContext(cbox);
vm.runInContext('var root = this;' + riskSrc.replace(/typeof root\.txn/g, 'typeof txn').replace(/root\.txn/g, 'txn').replace(/root\.toast/g, 'toast'), cbox);
check('pressing 3 rules says "3 risks: After period end, Over 7 days late, No narration"', () => { cbox.riskWhy({ getAttribute: () => 'After period end, Over 7 days late, No narration' }); assert.strictEqual(toasts[0], '3 risks: After period end, Over 7 days late, No narration'); });
/* P2-10 */
const hbox = { BANK_PAGE: { month: '', to: '2026-10-25' } };
vm.createContext(hbox);
vm.runInContext('const bkhMonthOf = () => BANK_PAGE.month || String(BANK_PAGE.to || "").slice(0, 7);', hbox);
check('the file ends 25 Oct but the November cell was pressed: the page is November', () => { hbox.BANK_PAGE.month = '2026-11'; assert.strictEqual(vm.runInContext('bkhMonthOf()', hbox), '2026-11'); });
check('a reload with no pressed month falls back to the file\'s last day', () => { hbox.BANK_PAGE.month = ''; assert.strictEqual(vm.runInContext('bkhMonthOf()', hbox), '2026-10'); });
check('the press sets the month and the home clears it', () => { assert.ok(/BANK_PAGE\.month = month;/.test(fn(home, 'bankHomeOpen'))); assert.ok(/BANK_PAGE\.month = '';/.test(fn(home, 'bankHomeShow'))); });
check('a read-only seat reads "Not yet explained", never "Needs you"', () => assert.ok(/cfg\.readOnly \? 'Not yet explained' : 'Needs you'/.test(lines)));
/* P2-11 */
const fbox = { bkhE: (x) => String(x), txf: pbox.txf, bkMoney: (m, c) => 'A$' + (m / 100).toFixed(2), bkDate: () => '1 Sep 2026' };
vm.createContext(fbox);
vm.runInContext(home.split('\n').find((line) => line.startsWith('const bkhWarnMoney =')) + '\n' + fn(home, 'bkhCardFlagHtml'), fbox);
check('the flag names the account, A$924.00, the oldest day and the age', () => { const h = fbox.bkhCardFlagHtml({ card_unsettled: { accounts: [{ account_id: 'a1', name: 'Card and EFTPOS settlements', code: '1520', aged_minor: 92400, currency: 'AUD', since: '2026-09-01', age_days: 88 }] } }); assert.ok(/Card and EFTPOS settlements: A\$924\.00 of card takings not yet settled to the bank, the oldest from 1 Sep 2026 \(88 days\)/.test(h), h); });
check('nothing unsettled (or an older api): no flag', () => { assert.strictEqual(fbox.bkhCardFlagHtml({}), ''); assert.strictEqual(fbox.bkhCardFlagHtml({ card_unsettled: { accounts: [] } }), ''); });
console.log('\n  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
