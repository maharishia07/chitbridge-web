/* tests/period-handled-outside.test.cjs — MOVEIN-PAST-YEAR-2 web twin (16 Dec 2026): a period or year before the live day is "Handled in your earlier system", read-only.
 * HAND-COMPUTED  the server's keys (api f5c8253d4): periods[].handled_outside + outside_words (GET /returns), handled_outside (GET /year/:fy/status), POST close ok:false + refusals[{name:'handled_outside'}].
 *   A BAS period handled outside (also before_books): its picker label says "handled in your earlier system" (no due / open / overdue), the foot is ONE card with the server's sentence and NO Close button, no "before your books" card.
 *   A year handled outside: the one sentence in place of the list (no "12 of 12 months are not locked yet", no "Bank not reconciled"), the Close button greyed and titled with it.
 *   A period not handled outside keeps its path: before_books still draws its card; an ordinary period keeps its due day and word.
 * Fails without the change: the picker prints due/open, the foot is the before-books card or the Close card, the year page prints the month and bank checks.
 * Run: node tests/period-handled-outside.test.cjs (CI; not on the laptop) */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const app = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8').split('\r\n').join('\n');
const pick = (text, head) => { const at = text.indexOf(head); assert.ok(at >= 0, head); return text.slice(at, text.indexOf('\n}\n', at) + 2); };
const line = (text, head) => { const at = text.indexOf(head); assert.ok(at >= 0, head); return text.slice(at, text.indexOf('\n', at) + 1); };
const period = app('cap-period.js'), year = app('cap-period-year.js');
const WORDS = 'These periods were kept and lodged before you moved here. Their figures are shown for reference.';
const ctx = {
  tx: (s) => s, txf: (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o || {})[k]),
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
  bkDate: (d) => d, peOwner: () => true, peYearLodgedTick: () => '', peYearReopenHtml: () => '', peNote: () => '', peRetReadOnly: () => '',
  peBtn: () => '<button data-testid="pr-close">Close</button>', CBMay: { of: () => ({ show: true }) }, peNoOwner: () => '', peOwnerOnlyCloses: () => '', peReturnClosedCard: () => ''
};
vm.createContext(ctx);
vm.runInContext([
  'const PE_RET_STATE = { set_off: "closed", months_locked: "closed", year_closed: "closed with the year", declared_lodged: "lodged, as you said" };',
  line(period, 'const peRetStateWord = '), pick(period, 'function peRetPickTail('),
  line(period, 'const peOutsideLabel = '), line(period, 'const peRetOutside = '), pick(period, 'function peReturnOutsideCard('),
  pick(period, 'function peReturnBeforeBooksCard('), pick(period, 'function peReturnCloseCard('), pick(period, 'function peReturnCloseSection('),
  line(year, 'const peYearOutsideWords = '), pick(year, 'function peYearOutsideHtml('), pick(year, "function peYearCloseButton("), pick(year, "function peYearActionsHtml(")
].join('\n') + '\nthis.api = { peRetPickTail, peReturnCloseSection, peYearOutsideHtml, peYearActionsHtml };', ctx);
const A = ctx.api;
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ok   ' + name); };

ok('picker: a handled-outside period says so, no due / open / overdue', () => {
  assert.strictEqual(A.peRetPickTail({ handled_outside: true, before_books: true, due: '2025-10-28', ended: true, overdue: true }), ' · handled in your earlier system');
});
ok('picker: an ordinary period keeps its due day and word', () => {
  assert.strictEqual(A.peRetPickTail({ due: '2026-10-28', ended: false }), ' · due 2026-10-28 · open');
  assert.strictEqual(A.peRetPickTail({ due: '2026-10-28', ended: true, overdue: true }), ' · due 2026-10-28 · overdue');
});
ok('BAS foot: handled_outside wins over before_books: the label, the server sentence, no Close', () => {
  const html = A.peReturnCloseSection({ period: { label: 'Q1', before_books: true, handled_outside: true }, outside_words: WORDS, periods: [] });
  assert.ok(html.includes('data-testid="pr-outside"') && html.includes('Handled in your earlier system'), 'the label');
  assert.ok(html.includes(WORDS), "the server's sentence, as sent");
  assert.ok(!/pr-close|pr-before-books|<button/.test(html), 'no Close, no before-books card');
});
ok('BAS foot: before_books alone keeps its own card (a shop that never moved in)', () => {
  assert.ok(A.peReturnCloseSection({ period: { label: 'Q1', before_books: true }, periods: [] }).includes('pr-before-books'));
});
ok('year close: one sentence in place of the list, Close greyed with it', () => {
  const st = { fiscal_year: 'FY2026', closed: false, can_close: false, refusals: [], warnings: [], months: [], handled_outside: WORDS };
  const body = A.peYearOutsideHtml(st), acts = A.peYearActionsHtml(st);
  assert.ok(body.includes(WORDS) && body.includes('py-outside'));
  assert.ok(!/not locked|reconciled/.test(body));
  assert.ok(/data-testid="py-close" disabled title="These periods were kept/.test(acts), 'Close greyed and titled with the sentence');
});
ok('year close: the paint chooses the sentence over the checks, and a refused close is said in its words', () => {
  const card = pick(period, 'function peYearCardHtml(');
  assert.ok(card.indexOf('yearStatus.closed') < card.indexOf('yearStatus.handled_outside') && card.indexOf('yearStatus.handled_outside') < card.indexOf('peYearChecksHtml'));
  assert.ok(/closed\.ok === false/.test(pick(period, 'function peYearClose(')), 'the ok:false refusal branch');
});
console.log('\n' + n + ' passed');
