/* app/cap-bank-rules-fit.js — what a rule being written would do to the lines on hand: which fit, the entry each makes, posts or waits, and what waits for the ledger behind it.
 * ID        BKS029
 * OWNS      bkwDoes(line, when, out) (posts, waits or by the month's total) · bkwDoesPill(line, when) · bkwFitLines() · bkwFitHtml(said, out) · bkwCount() · bkwEntryWords(line) · bkwWaitPaint()
 * CALLED BY cap-bank-written-rules.js (the form, as it is typed; See the ledger)
 * FLOW      the form's when ──▶ CBBankReconMatch.ruled (which lines) ──▶ CBBankEntry.resolve on each shown line (its entry, tax and all) ──▶ words
 * ⭐ NOTHING IS WORKED OUT HERE: which line fits and what entry it makes are the engine's answers; a line the engine cannot answer says so.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (shows what a rule would post)
 */
'use strict';
/** every line of the open statement, else the lines waiting */
const bkwFitLines = () => (typeof bkpStatement === 'function' && bkpStatement()) || bkwWaiting();
/** the rule the ONE matcher picks for a line, asked with the LINE's own direction: the engine takes only rules of that side, so a money-in line never fits a money-out rule */
const bkwRuled = (line, rules, account) => CBBankReconMatch.ruled(line, rules, +line.debit_minor ? 'out' : 'in', account);
/** the entry the chosen answer makes of one line, as the engine composes it: its ledgers and figures beside the bank, tax and all; '' when the engine cannot say yet */
function bkwEntryWords(line) {
  const chosen = bkwGiven();
  if (chosen.why) return '';
  const kept = (BANK_RULES.conditions || []).filter((one) => one.id === WRITTEN.id)[0];
  let made = null;
  try {
    made = CBBankEntry.resolve(line, chosen.given, Object.assign(bkwEngineOpts(), { learned: [], tax_invoice: ((kept || {}).answer || {}).tax_invoice }));
  } catch (error) {
    bkQuiet(error, 'rules.entry-of-line');
  }
  if (!made || made.ok === false || !made.entry) return '';
  return bnoLegs({ entry: made.entry }).filter((leg) => !leg.bank).map((leg) => leg.name + ' ' + bnoMoney(leg.dr || leg.cr)).join(' + ');
}
/** what a rule as typed asks, as the engine reads a rule; null while it cannot be read */
function bkwDraft(when, side) {
  const asked = when && ((when.text || []).length || (when.any_of || []).length || ['amount_from', 'amount_to', 'day_from', 'day_to', 'account'].some((name) => when[name] !== undefined));
  if (!asked || [when.amount_from, when.amount_to].some((minor) => minor !== undefined && !Number.isSafeInteger(minor))) return null;
  return { id: WRITTEN.id || 'draft', side, when, source: {} };
}
/** the rules of the book with this one in its place */
function bkwAmong(draft) {
  const at = (BANK_RULES.conditions || []).filter((one) => one.id === draft.id)[0];
  const source = typeof bkrcpSame === 'function' && bkrcpSame(); /* a copy not yet changed is not said to lose to its own original */
  return bkwThereHeld(BANK_PAGE.rules || []).filter((rule) => rule.when && rule.id !== draft.id && !(source && rule.id === source.id)).concat([Object.assign({}, draft, at && at.place ? { place: at.place } : null)]);
}
/** what the rule does with a line it takes: posts it, or leaves it waiting for a yes */
function bkwDoes(line, when) {
  const limit = bkwField('bkw_auto') === 'post' ? CBMoney.toMinor(bkwField('bkw_limit').replace(/,/g, ''), bkCur()) : 0;
  return !(limit > 0) || CBBankReconMatch.overPostLimit(line, limit) ? tx('waits for your yes') : bkwWider(when).month ? tx('by the month\'s total') : tx('posts');
}
/** that, in the list's pills; a month total keeps its own words */
function bkwDoesPill(line, when) {
  const does = bkwDoes(line, when), kind = does === tx('waits for your yes') ? 'sug' : 'post';
  return '<span class="bkrsg-pill bkrsg-' + kind + '">' + esc(does === tx('by the month\'s total') ? does : bkrsgPillWords()[kind]) + '</span>';
}
/** how many of the lines on this device fit, and of those this rule takes first, how many it posts and how many it only suggests */
function bkwFitSaid(matched, m, when, among, draft, account) {
  if (!matched.length) return txf('None of your last {m} bank lines on this device fit', { m });
  const own = matched.filter((line) => { const first = bkwRuled(line, among, account); return !first || first.id === draft.id; });
  const posts = own.filter((line) => bkwDoes(line, when) !== tx('waits for your yes')).length, sug = own.length - posts; /* sum-ok: a count of lines */
  const parts = [posts ? txn('{count} posts by itself', '{count} post by themselves', posts, {}) : '', sug ? txn('{count} is suggested', '{count} are suggested', sug, {}) : ''].filter(Boolean);
  return txf('{n} of your last {m} bank lines on this device fit', { n: matched.length, m }) + (parts.length ? ': ' + parts.join(', ') : '');
}
/** that, with the first five, the entry each makes, and how many a higher rule takes first */
function bkwFitHtml(said, out) {
  const when = said.when, lines = bkwFitLines(), side = out ? 'out' : 'in', account = bkwAccount();
  const note = (words) => '<p class="pe-note" data-testid="bkw-count">' + esc(words) + '</p>';
  if (when && bkwUncounted(when)) return note(tx('The lines that fit cannot be counted here yet for several words, "or when" or a month total. The rule can still be saved.'));
  const draft = bkwDraft(when, side);
  if (!draft) return ''; /* nothing said yet: the box holds its rows only */
  if (!lines.length) return note(tx('No bank lines on this device: open a statement to see which fit.')).replace('pe-note', 'pe-note bkw-nolines'); /* said only inside Try */
  const matched = lines.filter((line) => !!bkwRuled(line, [draft], account)), among = bkwAmong(draft);
  const over = matched.filter((line) => { const first = bkwRuled(line, among, account); return first && first.id !== draft.id; }).length; /* sum-ok: a count of lines */
  const row = (line) => '<tr><td>' + esc(bkDate(line.date)) + '</td><td>' + esc(line.narration || '') + '<div class="pe-note" data-testid="bkw-entry">' + esc(bkwEntryWords(line)) + '</div></td><td class="r">' + esc(bkMoney(out ? line.debit_minor : line.credit_minor, bkCur())) + '</td><td>' + bkwDoesPill(line, when) + '</td></tr>';
  return BKRSG_STYLE + '<h3 data-testid="bkw-count" role="status">' + esc(bkwFitSaid(matched, lines.length, when, among, draft, account)) + '</h3>' +
    bkwNearHtml(said, out) +
    (over ? '<p class="pe-warn">' + esc(txf('{n} of them: a higher rule speaks first.', { n: over })) + '</p>' : '') +
    (matched.length ? '<table class="bkw-fit">' + matched.slice(0, 5).map(row).join('') + '</table>' : note(tx('Change the words until the right lines stand here.')));
}
/** the lines that fit, said again as the rule is typed */
function bkwCount() {
  const box = document.getElementById('bkw_count');
  if (box && WRITTEN.line) box.innerHTML = bkwFitHtml(bkwWhen(), !WRITTEN.line.in);
  bkwTherePaint();
  bkwTryPaint();
  bkwWaitPaint();
}
/** under the ledger: the lines not yet in the books that a rule would bring into it, marked as waiting and counted in no balance */
function bkwWaitPaint() {
  const box = document.getElementById('bkw_wait');
  if (!box || !WRITTEN.line) return;
  const out = !WRITTEN.line.in, side = out ? 'out' : 'in', account = bkwAccount(), code = bflNumber(bkwField('bkw_post').split('|')[1] || '');
  const draft = bkwDraft(bkwWhen().when, side), among = draft && !bkwUncounted(draft.when) ? bkwAmong(draft) : (BANK_PAGE.rules || []).filter((rule) => rule.when);
  const into = (rule) => (draft && rule.id === draft.id ? true : (BANK_RULES.conditions || []).some((one) => one.id === rule.id && bflNumber(bkwAnswerKey(one)) === code));
  const waiting = bkwWaiting().filter((line) => !!+line.debit_minor === out).filter((line) => { const rule = bkwRuled(line, among, account); return !!rule && into(rule); });
  box.innerHTML = !waiting.length ? '' : '<details class="bkw-more"><summary>' + esc(tx('Waiting, not in the balance')) + ' (' + waiting.length + ')</summary>' + ('<table class="bkw-fit" data-testid="bkw-waiting">' + waiting.slice(0, 20).map((line) => '<tr class="pe-note"><td>' + esc(bkDate(line.date)) + '</td><td>' + esc(line.narration || '') + ' · ' + esc(tx('waits')) + '</td><td class="r">' + esc(bkMoney(out ? line.debit_minor : line.credit_minor, bkCur())) + '</td></tr>').join('') + '</table>' + '</details>');
}
