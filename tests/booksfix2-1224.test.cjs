/* tests/booksfix2-1224.test.cjs — four findings of the 24 Dec 2026 walks on the web (lane booksfix2-1224), each in both directions.
 * (3) T-ACCOUNT AT SCALE (AUDITOR-ASKS A16: "total line should be frozen ... assume 1000 entries ... in both the sides"). HAND-COMPUTED, 1,000 lines on the bank, opening 5,000.00 Dr:
 *     500 debit lines of 30.00 = 15,000.00 · 500 credit lines of 20.00 = 10,000.00 · closing 5,000 + 15,000 − 10,000 = 10,000.00 Dr
 *     debit side: b/d 5,000.00 + 15,000.00 = 20,000.00 · credit side: 10,000.00 + c/d 10,000.00 = 20,000.00 · b/d 10,000.00 under the double rule.
 *     With ONE page of 100 lines held (50 + 50) the two Totals already read 20,000.00: they come from the read's own sums, never from the lines on the page.
 * (1) REVERSAL LINK both ways, one renderer · (2) a reversal's evidence chip is never "No receipt" · (4) a refused return period is said above the fold.
 * GUARD: take the totals from the held lines, move a Total or c/d into the scrolling rows, drop either direction of the link, or let a reversal read "No receipt", and this fails.   CARD 14-accounting/books */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const APP = path.join(__dirname, '..', 'public', 'app'), read = (name) => fs.readFileSync(path.join(APP, name), 'utf8');
/** the text of one top-level function of a page script (the whole file needs a page; one function does not) */
const cut = (src, name) => { const at = src.indexOf('\nfunction ' + name + '('); assert.ok(at >= 0, name + ' is in the file'); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
const money = require('../public/engine/money.js');
const txf = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? v[k] : m));

/* ── (3) the T at scale ── */
const tsrc = read('cap-books-taccount.js'), books = read('cap-books.js');
const ctx = { window: { CBMoney: money }, esc: String, escJs: String, tx: (s) => s, txf, txn: (one, other, n) => (n === 1 ? one : other).replace('{count}', n), bkDate: String, bkMoney: (m) => (m / 100).toFixed(2), BK_CASHBANK: /^1[45]\d\d/, BK: { lt: { sel: { code: '1500' }, r: null } }, bkLgOtherWords: () => 'Sales', bkEntryHeadWord: () => 'Entry', bkMountAttribute: () => '' };
vm.createContext(ctx);
vm.runInContext(cut(books, 'bkDvEntryById') + cut(books, 'bkRevLinkHTML') + cut(books, 'bkRevOtherNo') + (/\nvar BK_REV_WORDS = [^\n]*\n/.exec(books) || [''])[0] + tsrc + '\nthis.f = { bkTSplit, bkTHTML, bkTRowsHTML, bkTCountHTML, bkRevLinkHTML };', ctx);
const line = (n) => ({ date: '2026-12-01', entry_id: 'e' + n, entry_no: 'MJ/' + String(n).padStart(4, '0'), dr_minor: n % 2 ? 3000 : 0, cr_minor: n % 2 ? 0 : 2000 });
const ALL = Array.from({ length: 1000 }, (unused, at) => line(at + 1));
const head = { account: { code: '1500', name: 'Bank' }, from: '2026-07-01', to: '2026-12-31', opening_minor: 500000, closing_minor: 1000000, totals: { dr_minor: 1500000, cr_minor: 1000000 }, total: 1000, currency: 'AUD' };
const page1 = Object.assign({}, head, { lines: ALL.slice(0, 100), next: 'cursor-2' });
const one = ctx.f.bkTSplit(page1, 'AUD');
assert.deepStrictEqual([one.debit.length, one.credit.length], [50, 50], 'one page: 50 lines on each side');
assert.deepStrictEqual([one.totals.debit, one.totals.credit, one.balanced], [2000000, 2000000, true], 'the two Totals are whole (20,000.00) with ONE page of 1,000 held');
assert.deepStrictEqual([one.whole, one.linesAgree], [false, true], 'part of the ledger held: the lines are not yet compared with the sums');
const html1 = ctx.f.bkTHTML(page1, one, 'AUD', 'tac', null);
/** one side of the drawn T, cut in two: what scrolls (its rows box) and what does not (its foot) */
const sideOf = (html, name) => {
  const from = html.indexOf('data-testid="tac-rows-' + name + '"'), foot = html.indexOf('data-testid="tac-foot-' + name + '"'), end = name === 'debit' ? html.indexOf('data-testid="tac-rows-credit"') : html.indexOf('data-testid="tac-count"');
  assert.ok(from >= 0 && foot > from && end > foot, name + ': the rows box comes first, its foot after it');
  return { rows: html.slice(from, foot), foot: html.slice(foot, end) };
};
for (const name of ['debit', 'credit']) {
  const part = sideOf(html1, name);
  assert.ok(!/tac-total-|tac-cd-|tac-bd2-/.test(part.rows), name + ': no Total, c/d or closing b/d inside the scrolling rows');
  assert.ok(new RegExp('tac-total-' + name).test(part.foot) && /20000\.00/.test(part.foot), name + ': the Total 20,000.00 stands in the frozen foot');
  assert.strictEqual((part.rows.match(new RegExp('data-testid="tac-' + name + '-\\d+"', 'g')) || []).length, 50, name + ': 50 lines drawn in its own scroll box');
  assert.ok(/tac-blank/.test(part.foot), name + ': the foot has the same three rows on each side, so the two Totals stand on one line');
}
assert.ok(/tac-bd-debit/.test(sideOf(html1, 'debit').rows) && /5000\.00/.test(sideOf(html1, 'debit').rows), 'the opening b/d 5,000.00 is the first row of the debit side');
assert.ok(/tac-cd-credit/.test(sideOf(html1, 'credit').foot) && /tac-bd2-debit/.test(sideOf(html1, 'debit').foot), 'c/d 10,000.00 on the credit foot, b/d on the debit foot');
assert.ok(/100 of 1000 entries\. Scroll either side for more\./.test(html1), 'the count says how much is on the page: ' + (html1.match(/tac-count">([^<]*)/) || [])[1]);
assert.ok(!/tac-mismatch|tac-lines-differ/.test(html1), 'nothing is said to differ on a part-read ledger');
const whole = Object.assign({}, head, { lines: ALL, next: null }), all = ctx.f.bkTSplit(whole, 'AUD');
assert.deepStrictEqual([all.debit.length, all.credit.length, all.totals.debit, all.totals.credit, all.whole, all.linesAgree, all.balanced], [500, 500, 2000000, 2000000, true, true, true], 'all 1,000 held: the same Totals, and the lines agree with the sums the read carried');
assert.ok(/All 1000 entries/.test(ctx.f.bkTHTML(whole, all, 'AUD', 'tac', null)), 'every page read: "All 1000 entries"');
const short = Object.assign({}, head, { lines: ALL.slice(0, 999), next: null }), off = ctx.f.bkTSplit(short, 'AUD');
assert.deepStrictEqual([off.linesAgree, off.totals.debit, off.balanced], [false, 2000000, true], 'a line missing from a whole read: the Totals stay the carried ones, and the difference is found by comparing');
assert.ok(/tac-lines-differ/.test(ctx.f.bkTHTML(short, off, 'AUD', 'tac', null)), 'and it is said in words');
const unpaged = ctx.f.bkTSplit({ opening_minor: 0, closing_minor: 1000, lines: [line(1), line(2)] }, 'AUD');
assert.deepStrictEqual([unpaged.totals.debit, unpaged.totals.credit, unpaged.linesAgree], [3000, 3000, true], 'a read with no carried sums (unpaged) still adds its own lines');
assert.ok(/CBPageMore\.create\(/.test(tsrc) && !/bkDrillReadAll\(/.test(tsrc), 'the T pages through the one pager (page-more.js); it no longer reads every page before drawing');
const css = read('cap-books-taccount.css');
assert.ok(/\.tac-rows\{[^}]*overflow-y:auto/.test(css) && /@media print\{[^\n]*\.tac-rows\{max-height:none!important;overflow:visible\}/.test(css) && !/@media print\{[^\n]*\.tac-count/.test(css), 'the rows scroll on screen; on paper every line held prints and the count line ("200 of 1,000") stays');

/* ── (1) the two-way reversal link ── */
const rows = [{ entry_id: 'o1', entry_no: 'MJ/0003', reversed_by: 'MJ/0008', reversed_why: 'Wrong amount' }, { entry_id: 'r1', entry_no: 'MJ/0008', reverses_entry_id: 'o1' }, { entry_id: 'p1', entry_no: 'MJ/0004' }, { entry_id: 'r2', entry_no: 'MJ/0009', reverses_entry_id: 'gone' }];
const link = (row, chip) => ctx.f.bkRevLinkHTML(row, { near: rows, go: 'bkDvGoto', box: 'db-rev-' + row.entry_no, chip });
assert.ok(/Reversed by <a[^>]*onclick="event\.stopPropagation\(\);bkDvGoto\('MJ\/0008'\);return false">MJ\/0008<\/a> — Wrong amount/.test(link(rows[0])), 'the original links to its reversal and says why: ' + link(rows[0]));
assert.ok(/Reverses <a[^>]*bkDvGoto\('MJ\/0003'\)[^>]*>MJ\/0003<\/a>/.test(link(rows[1])), 'the reversal links back to the entry it reverses: ' + link(rows[1]));
assert.strictEqual(link(rows[2]), '', 'an entry that is neither has no link');
assert.strictEqual(link(rows[3]), '', 'a reversal whose original is not on the page draws no link (its own words still name it)');
assert.ok(/class="cbl-chip" data-testid="db-rev-MJ\/0003">reversed by /.test(link(rows[0], true)) && /reverses <a/.test(link(rows[1], true)), 'the ledger chip keeps its words and gains both directions');
assert.ok(/data-no="MJ\/0001"/.test(ctx.f.bkTRowsHTML(whole, all, 'debit', 'AUD', null)), 'a T-account line carries its number, so a link can find it');
const withRev = Object.assign({}, head, { lines: [Object.assign(line(1), { reversed_by: 'MJ/0002' }), Object.assign(line(2), { reverses_entry_id: 'e1' })], next: null });
const tRev = ctx.f.bkTHTML(withRev, ctx.f.bkTSplit(withRev, 'AUD'), 'AUD', 'tac', null);
assert.ok(/reversed by <a[^>]*bkTGoto\('MJ\/0002'\)/.test(tRev) && /reverses <a[^>]*bkTGoto\('MJ\/0001'\)/.test(tRev), 'the T-account shows the link on both lines');
const view = read('cap-daybook-view.js');
assert.strictEqual((view.match(/\+ revLine\((entry|e|row\.entry)\)/g) || []).length, 5, 'the Day book says the link in every view: Table, Journal, Words, List, Accounts');

/* ── (2) the evidence chip of a reversal ── */
const win = { document: { addEventListener() {}, getElementById: () => null, head: { appendChild() {} }, createElement: () => ({ style: {}, setAttribute() {} }) }, tx: (s) => s, esc: (s) => String(s) };
vm.createContext(win); vm.runInContext(read('cap-evidence.js'), Object.assign(win, { window: win }));
const E = win.CBEvidence;
assert.deepStrictEqual([E.stateOf({ doc: null, count: 0, flag: null, reversal: true }).key, E.stateOf({ doc: null, count: 0, flag: null, reversal: true }).word], ['held', 'Reversal'], 'a reversal with nothing of its own is not a gap: it reads Reversal');
assert.strictEqual(E.stateOf({ doc: { chit_id: 'c' }, count: 0, flag: null, reversal: true }).key, 'held', 'a reversal that carries the chit of its original is not "No file" either');
assert.strictEqual(E.stateOf({ doc: null, count: 2, flag: null, reversal: true }).word, 'Evidence 2', 'the files of the entry it reverses are counted on it');
assert.strictEqual(E.stateOf({ doc: null, count: 0, flag: null }).key, 'nodoc', 'an ordinary entry with nothing behind it still reads No receipt');
assert.ok(!/No receipt|No file/.test(E.use({ raw() {} }).chip({ entry_id: 'r', entry_no: 'MJ-9', evidence: { doc: null, count: 0, flag: null, reversal: true } })), 'the chip of a reversal never says No receipt');

/* ── (4) a refused return period is said above the fold ── */
const pctx = { esc: String, tx: (s) => s, txf, bkWhy: (failure, fallback) => (failure && failure.message) || fallback, peRetKey: () => 'k', cbQuiet() {}, localStorage: { removeItem() {} }, PE_RET: { q: { period: '2026-12', frequency: 'quarterly' } } };
vm.createContext(pctx);
vm.runInContext(cut(read('cap-period-stock.js'), 'peReturnForget') + cut(read('cap-period-stock.js'), 'peReturnForgot') + cut(read('cap-period-close.js'), 'peAskedHTML') + '\nthis.f = { peReturnForget, peReturnForgot, peAskedHTML };', pctx);
const refused = { status: 422, message: 'A period that is not one of the return periods of this business: no return was read for it.', data: { code: 'RETURN_PERIOD_UNKNOWN' } };
assert.strictEqual(pctx.f.peReturnForget(refused), true, 'the refusal drops the asked period, so ONE more read is made');
assert.strictEqual(pctx.PE_RET.q.period, null);
const again = pctx.f.peReturnForgot({ form: 'BAS', period: { period: '2026-Q1', label: 'FY27 Q1' }, notes: ['n1'] }, refused);
assert.deepStrictEqual([again.asked_refused, again.asked_code], [refused.message, 'RETURN_PERIOD_UNKNOWN'], 'the answer read again carries the sentence the server gave and its code');
assert.deepStrictEqual(again.notes, ['n1'], 'and its notes are untouched');
const card = pctx.f.peAskedHTML(again);
assert.ok(/data-testid="pr-asked-refused" data-cb-error-code="RETURN_PERIOD_UNKNOWN"/.test(card) && /no return was read for it/.test(card) && /This is FY27 Q1\./.test(card), 'the page says the asked period was not read and which period this is: ' + card);
assert.strictEqual(pctx.f.peAskedHTML({ form: 'BAS', period: { period: '2026-Q1' } }), '', 'a return read as asked says nothing');
assert.strictEqual(pctx.f.peReturnForgot(null, refused), null, 'no return here (a rail shop): nothing to mark');
assert.strictEqual(pctx.f.peReturnForget({ status: 422, data: { code: 'BOOKS_REFUSED' } }), false, 'any other refusal is not swallowed');
const period = read('cap-period.js');
assert.ok(/return peReturnForgot\(await peReturnLoad\(true\), failure\)/.test(period) && (period.match(/peAskedHTML\(returnAnswer\)/g) || []).length === 2, 'the load marks the re-read and the page paints it BEFORE the figures, and on the page that asks for a setup answer');
assert.ok(period.indexOf('peAskedHTML(returnAnswer) + peReturnTotalsHTML(returnAnswer)') > 0, 'the card stands above the totals of the period that was read');
assert.ok(pctx.f.peReturnForgot({ needs: 'stagger' }, refused).asked_refused, 'a return that first asks a setup answer is marked too');
console.log('booksfix2-1224: ok');
