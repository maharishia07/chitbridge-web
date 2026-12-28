/* app/bank-bulk.js — answer MANY money-out lines with ONE answer: filter, select, check, add (the auditor's demo, 23 Dec 2026: "petrol under $60, select all, verify, accept")
 * OWNS      BULK (the selection and the one answer) · bulkBarHtml (the bar on the Needs you tab) · bulkTickHtml (a line's tick box) · bulkReview (lay the one answer on each selected line) · bulkAccept (confirm, then add) · bulkLimitMinor (the typed limit, in minor units)
 * CALLED BY bank-guess-tabs.js (bghNeedsHtml: the bar and the tick box); tests e2e/bank-bulk.test.cjs
 * FLOW      words + "under X" pick the lines (the engine's own phrase; the limit is whole minor units, strictly less) ──▶ ONE answer (account + tax kind, the lists the single line uses) ──▶ Check: ctl.resolveLine(key, answer) on each selected line, the engine composes each entry ──▶ the lines laid out with their own entry and tax ──▶ Add: confirm with count and total ──▶ bghRunYes (widened: a per-line prepare and settle step) ──▶ bkshPostLine, the ONE single-line post (own client_ref per line, so a replay adds nothing).
 * ⭐ NOTHING IS CALCULATED HERE: each line's entry and tax come from the engine through the controller; the totals are sums of the lines' own minor amounts and the engine's own tax figures. One side only (money out); a line with a question, a blocker or a locked month is named and left; the tax-invoice word is applied only to lines the engine asks it of, and only with the owner's one ticked box.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (adds entries; each is the line's own engine entry)
 */
'use strict';
/** a bulk run posts this many lines to a call, then yields to the page (0 = one call for the lot, the way it was) */
const BULK_CHUNK = 50; /* lines to a call. The batch door takes up to 100; 50 lets the strip and the board move as the entries land. Measured on a box (24 Dec, one Accept of 152 lines): 100 to a call 4.4 s, 50 to a call 4.2 s, 25 to a call 6.8 s, so 25 cost too much */
const BULK = { words: '', limit: '', over: '', from: '', to: '', picked: {}, keys: [], account: '', kind: '', held: false, review: false, frozen: {}, progress: null, left: {}, leftAnswer: {}, run: [], summary: null };
const bulkSheet = () => BKSH;
/** why the last run left lines, { key: words }: the group board and its calendar read it through here; forgotten at the next run or statement */
const bulkLeft = () => BULK.left;
/** the answer a line carries, in the words that tell two answers apart */
const bulkAnswerSign = (item) => JSON.stringify(item && item.event ? [item.event.class, item.event.tax_kind, item.event.party] : null);
/** a run left this line and it still carries the answer it was left with */
const bulkLeftStands = (item) => !!(BULK.left[item.key] && BULK.leftAnswer[item.key] === bulkAnswerSign(item));
const bulkForgetLeft = () => { BULK.left = {}; if (BULK.summary) bulkSummarySet(null); }; /* another statement or account: the last run's summary goes with its left lines (the hub moves by pushState, which no hashchange tells) */
const bulkMoney = () => (typeof CBMoney !== 'undefined' ? CBMoney : require('../engine/money.js'));
const bulkCurrency = () => String(typeof bkCur === 'function' ? bkCur() : '').toUpperCase();
/** the typed limit ("60", "60.00") → whole minor units in the statement's currency, or null when it is empty or not a plain positive number */
function bulkLimitMinor(typed) {
  const text = String(typed || '').trim();
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const minor = bulkMoney().toMinor(Number(text), bulkCurrency());
  return minor > 0 ? minor : null; // sum-ok: a positive-limit test on the typed amount, nothing is added
}
/** the engine's phrase of some words (digits and noise dropped), '' for none */
const BULK_PHRASES = new Map(); /* SPD-1223: the phrase of a narration is the same every time it is asked, and every paint and filter asked it for every line (10,000 lines: 1.5 s a filter); kept per words, let go at 20,000 */
const bulkPhrase = (text) => {
  const words = String(text || '');
  if (typeof CBBankRecon === 'undefined') return words.toUpperCase();
  if (!BULK_PHRASES.has(words)) {
    if (BULK_PHRASES.size >= 20000) BULK_PHRASES.clear();
    BULK_PHRASES.set(words, String(CBBankRecon.phrase(words) || ''));
  }
  return BULK_PHRASES.get(words);
};
/** a money-out line that is an ordinary cost the engine has not called something else (a transfer or a tax payment is not bulk-answered) and whose month is open */
/* sum-ok: a side test (money out) and a limit compare on the line's own minor amount, nothing is added */
const bulkEligible = (item) => (typeof bghMayAct !== 'function' || bghMayAct()) && !!item && item.line && item.line.debit_minor > 0 && item.state !== 'closed' && !(item.what && item.what.kind && item.what.kind !== 'expense');
/** the lines the filters show: strictly under the limit, between the dates, and every typed word inside the narration (any part of it, any case: "coles" finds "SHELL COLES EXPRESS") */
function bulkShown(items) {
  const terms = String(BULK.words || '').toLowerCase().split(/\s+/).filter(Boolean);
  /* sum-ok: the limit compare is on whole minor units, nothing is added */
  return items.filter((item) => bulkEligible(item) && bulkAmountIn(item, BULK) && bulkTermsIn(item, terms) && bulkDayIn(item));
}
/** strictly under the limit and at least the floor (an empty box does not cut); `box` holds the typed { over, limit }: the bar's own, or the open group's (bank-group-board.js) */
const bulkAmountIn = (item, box) => { const limit = bulkLimitMinor(box.limit), floor = bulkLimitMinor(box.over); return (limit === null || item.line.debit_minor < limit) && (floor === null || item.line.debit_minor >= floor); }; /* sum-ok: compares on whole minor units, nothing is added */
/** every typed word is somewhere inside the narration (any case) */
const bulkTermsIn = (item, terms) => { const said = String(item.line.narration || '').toLowerCase(); return terms.every((word) => said.includes(word)); };
/** the line's day is on or after From and on or before To (a box left empty does not cut) */
const bulkDayIn = (item) => { const day = String(item.line.date || '').slice(0, 10); return (!BULK.from || day >= BULK.from) && (!BULK.to || day <= BULK.to); };
/** any filter box holds something */
const bulkFiltering = () => !!(BULK.words || BULK.limit || BULK.over || BULK.from || BULK.to);
const bulkPickedKeys = (items) => items.filter((item) => BULK.picked[item.key]).map((item) => item.key);
/** the tick box of one line (money out only) */
const bulkTickHtml = (item) => (bulkEligible(item) ? '<input data-cbsid="BKS014-C04" type="checkbox" class="bulk-tick" data-testid="bank-bulk-tick" data-key="' + bkstE(item.key) + '" aria-label="' + bkstE(tx('Select this line')) + '"' + (BULK.picked[item.key] ? ' checked' : '') + ' onchange="bulkTick(this.dataset.key,this.checked)">' : '');
/** one press on a tick box */
function bulkTick(key, on) {
  if (on) BULK.picked[key] = true; else delete BULK.picked[key];
  BULK.review = false;
  bankStmtPaint();
}
/** a filter box changed: the filter is kept and the shown lines are drawn again (the ticks of lines no longer shown are dropped) */
function bulkFilter(field, value) {
  BULK[field] = value;
  BULK.review = false;
  const shown = new Set(bulkShown(bulkNeedItems()).map((item) => item.key));
  Object.keys(BULK.picked).forEach((key) => { if (!shown.has(key)) delete BULK.picked[key]; });
  bankStmtPaint();
}
/** every line shown, ticked (never a mixed selection: only money-out lines are ever shown) */
function bulkAll() {
  bulkShown(bulkNeedItems()).forEach((item) => { BULK.picked[item.key] = true; });
  BULK.review = false;
  bankStmtPaint();
}
/** the Needs you lines of the page, as controller items */
/** while a run adds lines, its own lines stay listed until each is in the books (laid with an answer they would read as guessed, and the open group would vanish at the Yes): the board and its calendar then empty as the work is done. No run: the lines as given */
function bulkRunItems(items) {
  if (!BULK.progress) return items;
  const listed = new Set(items.map((item) => item.key)), more = BULK.run.filter((key) => !listed.has(key)).map((key) => bkshGuessItem(key).item).filter(Boolean);
  return items.concat(more).filter((item) => !bulkDone(item.key).added);
}
const bulkNeedItems = () => bulkRunItems(bgrNeedKeys().map((key) => bkshGuessItem(key).item).filter(Boolean));
/** the one answer's boxes: the account and the tax kind, from the same lists the single line offers */
function bulkAnswerHtml(count) {
  const chart = bulkChart();
  const options = (list, valueOf, nameOf, picked) => '<option value="">' + bkstE(tx('Choose')) + '</option>' + list.map((one) => '<option value="' + bkstE(valueOf(one)) + '"' + (picked === valueOf(one) ? ' selected' : '') + '>' + bkstE(nameOf(one)) + '</option>').join('');
  return '<div class="bulk-ask"><b>' + bkstE(tx('What was it?')) + '</b> <select data-cbsid="BKS014-C06" data-testid="bank-bulk-account" aria-label="' + bkstE(tx('Account')) + '" onchange="bulkSet(\'account\',this.value)">' + options(chart.expense, (one) => one.role, (one) => one.name, BULK.account) + '</select> <select data-cbsid="BKS014-C07" data-testid="bank-bulk-kind" aria-label="' + bkstE(tx('Tax kind')) + '" onchange="bulkSet(\'kind\',this.value)">' + options(chart.taxKinds, (one) => one.id, (one) => one.name, BULK.kind) + '</select> <button data-cbsid="BKS014-C08" type="button" class="bkp-pri" data-testid="bank-bulk-check"' + (BULK.account && BULK.kind && count ? '' : ' disabled') + ' onclick="bulkReview()">' + bkstE(txn('Check {count} line', 'Check {count} lines', count, {})) + '</button></div>';
}
/** the account and tax-kind lists the single line uses (the preview's own chartOf; mounted on a host of the bar's own) */
function bulkChart() {
  const host = document.getElementById('bank-bulk-host') || document.createElement('div'), ui = typeof bkshPageUi === 'function' ? bkshPageUi(host, () => {}, '', false) : null;
  return ui && ui.chartOf ? ui.chartOf() : { expense: [], taxKinds: [] };
}
/** a box of the answer changed */
function bulkSet(field, value) {
  BULK[field] = value;
  BULK.review = field === 'held' ? BULK.review : false;
  if (field === 'held' && value) BULK.keys.forEach((key) => bulkDeps().prepare(key)); /* the owner's one tick: the word 'held' goes only to the lines the engine asks it of, now, so the checked picture shows them ready; it cannot be taken back here (there is no unset: start again) */
  bankStmtPaint();
}
/** Check: the one answer is laid on each selected line, the engine composes each entry; the lines are then drawn with their own entry */
function bulkReview() {
  BULK.keys = bulkPickedKeys(bulkNeedItems());
  bulkSheet().ctl.resolveMany(BULK.keys, { account: BULK.account, tax_kind: BULK.kind }); /* one projection for all, not two per line */
  BULK.review = true;
  bankStmtPaint();
}
/** the pack's own name for its tax (helpers.js packWord: GST, VAT), plain "tax" when the pack says none: the ONE place the bulk bar, its summary and the group board read it */
const bulkTaxName = () => (typeof packWord === 'function' && packWord('taxName')) || tx('tax');
/** a tax figure with its name: "GST A$810.21" */
const bulkTaxWords = (amount) => txf('{name} {amount}', { name: bulkTaxName(), amount });
/** one checked line, from the controller as it stands now: its words, its own tax, and why not when it is not ready */
function bulkReviewRow(item) {
  /* sum-ok: the line's own tax figure is said beside its amount, nothing is added */
  const amountOf = (minor) => bkMoney(minor, bulkCurrency()), ready = bulkWillPost(item), tax = item.tax && item.tax.tax_minor ? ' · ' + bulkTaxWords(amountOf(item.tax.tax_minor)) : '';
  /* sum-ok: words joined, the line's own amount and the engine's own tax said side by side, nothing added */
  return '<div class="bulk-row" data-testid="bank-bulk-row" data-ready="' + ready + '"><span class="grow">' + bkstE(bkDate(item.line.date) + ' · ' + String(item.line.narration || '').slice(0, 60)) + '</span><span>' + bkstE(bulkAmountWords(item.line.debit_minor, item.line.credit_minor, amountOf) + tax) + '</span><span class="bulk-state">' + bkstE(ready ? tx('Ready') : String(item.why || tx('Needs you'))) + '</span></div>';
}
/** will this line be added by a run: the engine calls it ready and holds no blocker. The ONE test of the checked picture, the runner's settle and the group board's confirm, so a confirm never counts a line the run then leaves */
const bulkWillPost = (item) => !!(item && item.ready && !item.resolveWhy && !(item.blockers || []).length); /* FIN-194: a line whose answer was refused still carries its old guess: a run never adds it */
/** the lines' own amounts (money out as `total`, money in as `in`, only when some moved) and the engine's own tax, each added once through the money unit: the ONE sum of the checked picture, the strip and a run's summary */
function bulkSums(items) {
  const add = (of) => bulkMoney().sumMinor(items, bulkCurrency(), of), moneyIn = add((item) => item.line.credit_minor || 0);
  return Object.assign({ total: add((item) => item.line.debit_minor || 0), tax: add((item) => (item.tax && item.tax.tax_minor) || 0) }, moneyIn ? { in: moneyIn } : {}); /* sum-ok: the lines' own amounts and the engine's own tax figure */
}
/** those amounts in words: money out alone is the bare figure; money in is named, with money out beside it when both moved; never a net, never a 0 for what moved */
function bulkAmountWords(out, moneyIn, amountOf) {
  if (!moneyIn) return amountOf(out);
  return [txf('money in {a}', { a: amountOf(moneyIn) }), out ? txf('money out {b}', { b: amountOf(out) }) : ''].filter(Boolean).join(' · ');
}
/** the lines of the run (running, or just finished) that are in the books now, in the order they were sent */
const bulkAddedItems = () => BULK.run.filter((key) => bulkDone(key).added).map((key) => bkshGuessItem(key).item).filter(Boolean);
/** the checked picture: each line, the totals (lines' own amounts and the engine's tax), the tax-invoice box when the engine asks it, the Add button */
function bulkReviewHtml(keys) {
  const items = keys.map((key) => bkshGuessItem(key).item).filter(Boolean), ready = items.filter(bulkWillPost), asking = items.filter((item) => item.needs === 'tax_invoice');
  const amountOf = (minor) => bkMoney(minor, bulkCurrency()), sums = bulkSums(ready), taxed = sums.tax;
  const box = asking.length ? '<label class="bulk-held"><input data-cbsid="BKS014-C09" type="checkbox" data-testid="bank-bulk-held"' + (BULK.held ? ' checked disabled' : '') + ' onchange="bulkSet(\'held\',this.checked)"> ' + bkstE(txn('I hold a tax invoice for this line. Without one the tax is not claimed.', 'I hold a tax invoice for each of these {count} lines. Without one the tax is not claimed.', asking.length, {})) + '</label>' : '';
  return '<div class="bulk-review" data-testid="bank-bulk-review">' + items.map(bulkReviewRow).join('') + box + '<div class="bulk-total" data-testid="bank-bulk-total">' + bkstE(txf('Adds {n} lines, {total}, {tax}', { n: ready.length, total: bulkAmountWords(sums.total, sums.in, amountOf), tax: bulkTaxWords(amountOf(taxed)) })) + '</div><button data-cbsid="BKS014-C10" type="button" class="bkp-pri" data-testid="bank-bulk-add"' + (ready.length && !bulkSheet().posting ? '' : ' disabled') + ' onclick="bulkAccept()">' + bkstE(txn('Add {count} line', 'Add {count} lines', ready.length, {})) + '</button></div>';
}
/** the bar above the Needs you lines: nothing until two or more money-out lines can be answered together */
function bulkBarHtml(allItems) {
  const eligible = allItems.filter(bulkEligible);
  if (eligible.length < 2 && !BULK.review) return '';
  const shown = bulkShown(allItems), picked = bulkPickedKeys(shown), say = bkstE;
  return '<details class="bulk-bar" data-testid="bank-bulk"' + (picked.length || BULK.review || bulkFiltering() ? ' open' : '') + '><summary>' + say(tx('Answer many lines at once')) + '</summary><div id="bank-bulk-host"></div><div class="bulk-filters">' + bulkFiltersHtml() + ' <button data-cbsid="BKS014-C05" type="button" class="bks-btn" data-testid="bank-bulk-all" onclick="bulkAll()">' + say(txn('Select the {count} line shown', 'Select the {count} lines shown', shown.length, {})) + '</button></div>' + bulkChipsHtml() + (picked.length && !BULK.review ? bulkAnswerHtml(picked.length) : '') + (BULK.review ? bulkReviewHtml(BULK.keys) : '') + '</details>';
}
/** what one line's own result says after the one post: added, or failed with its words */
function bulkDone(key) {
  const result = (bulkSheet().ctl.view().results || {})[key] || {};
  return result.same ? { there: 1 } : result.ok ? { added: 1, held: !!result.held } : /* held: sent to the owner (owner_approves): answered, not in the books */ result.why ? { failed: 1 } : {}; /* the runner's own words name a line nothing was added for */
}
/** widened bghRunYes deps for a bulk add: no tier test, the answer is laid, and a line is settled only when it is ready with no question */
function bulkDeps() {
  const sheet = bulkSheet();
  return {
    item: bkshGuessItem, tier: () => 'likely', tick: () => {}, ledger: () => '', many: (keys) => bkshPostLine(keys, true), done: bulkDone, chunk: BULK_CHUNK, progress: bulkProgress, moved: bulkMoved,
    check: (deps, key) => (bkshGuessItem(key).item ? { ok: true, item: bkshGuessItem(key).item } : { why: 'This line is not on the statement any more.' }),
    prepare: (key) => { const item = bkshGuessItem(key).item; if (BULK.held && item && item.needs === 'tax_invoice') sheet.ctl.invoice(key, 'held'); },
    settle: (deps, key) => { const item = bkshGuessItem(key).item; return bulkWillPost(item) ? { ok: true } : { why: item && item.needs === 'tax_invoice' ? 'Needs a tax invoice: say you hold it, or answer this line on its own.' : String((item && item.why) || 'A question is still open on this line.') }; } /* a line held for a tax invoice says so, not the reason of its guess */
  };
}
/** an open question about the statement is asked BEFORE "Add these lines?" (the check's own words and its Confirm, cap-bank-opening.js): the books take nothing while it is open. true = asked, `then` runs after Confirm */
function bulkAskFirst(then) {
  const blocker = typeof bankCheckBlocker === 'function' ? bankCheckBlocker() : null;
  if (!blocker) return false;
  confirmAsk(tx('Before these lines are added'), '<p data-testid="bank-add-question">' + bkstE(blocker.words) + '</p>', tx('Confirm'), () => { bankConfirmCheck(blocker.confirm); then(); });
  return true;
}
/** the open question, said where Accept stands (the tabs and the payments window), with its Confirm: nobody has to guess why nothing is added */
function bulkQuestionHtml() {
  const blocker = typeof bankCheckBlocker === 'function' ? bankCheckBlocker() : null;
  if (!blocker) return '';
  const confirm = typeof bkbReadOnly === 'function' && bkbReadOnly() ? '' : ' <button data-cbsid="BKS014-B80" type="button" class="bks-btn" data-testid="bank-question-confirm" data-code="' + bkstE(blocker.confirm) + '" onclick="bulkConfirm(this.getAttribute(\'data-code\'))">' + bkstE(tx('Confirm')) + '</button>';
  return '<p class="pe-note" role="status" data-testid="bank-question">' + bkstE(blocker.words) + confirm + '</p>';
}
function bulkConfirm(code) {
  bankConfirmCheck(code);
  bankStmtPaint();
}
/** Add: asks with the count and the total, then the lines one after another through the one post; the books are read once, whatever happens */
function bulkAccept() {
  const keys = BULK.keys.slice(), adds = keys.filter((key) => bulkWillPost(bkshGuessItem(key).item)); /* the confirm counts what the run adds (the runner's own check), never every checked line */
  if (!adds.length || bulkSheet().posting || typeof confirmAsk !== 'function') return;
  if (bulkAskFirst(bulkAccept)) return;
  const body = '<p>' + bkstE(txn('Adds {count} line, each as its own entry.', 'Adds {count} lines, each as its own entry.', adds.length, {})) + '</p>';
  confirmAsk(tx('Add these lines?'), body, tx('Yes, add them'), () => bulkRun(keys));
}
/** what a line's answer is now, to tell whether it changed after the Yes */
const bulkLaidAnswer = (key) => { const item = bkshGuessItem(key).item; return JSON.stringify((item && item.event) || null); };
const bulkMoved = (key) => BULK.frozen[key] !== undefined && BULK.frozen[key] !== bulkLaidAnswer(key);
/** the progress strip ("Adding 240 of 1,000…"), drawn in the Needs you tab while a run is on */
const bulkStripWords = (progress) => (progress.done > 0 && progress.so_far != null
  ? txf('Adding {done} of {total} · {amount} so far', { done: String(progress.done), total: String(progress.total), amount: bulkAmountWords(progress.so_far, progress.so_far_in, (minor) => bkMoney(minor, bulkCurrency())) })
  : txf('Adding {done} of {total}…', { done: String(progress.done), total: String(progress.total) }));
/** the strip is one small fixed note put on the page by itself: drawing the 1,000-row list again just to show it cost over a second (measured on 2,000 lines, 23 Dec) */
function bulkStripSet(progress) {
  let strip = document.querySelector('[data-testid="bank-bulk-progress"]');
  if (!progress) return void (strip && strip.remove());
  if (!strip) { strip = document.createElement('p'); strip.className = 'bulk-strip'; strip.setAttribute('data-testid', 'bank-bulk-progress'); strip.setAttribute('role', 'status'); document.body.appendChild(strip); }
  strip.textContent = bulkStripWords(progress);
}
const bulkYield = () => new Promise((resume) => setTimeout(resume, 0));
/** FIN-210 B25: the accepted marks go with each part, so a run cut off later leaves no entry of an earlier part under "posted from a bank line, not yet accepted" */
function bulkAcceptPart() {
  const view = bulkSheet().ctl.view(), results = view.results || {}, parsed = bkshBook().parsed;
  if (!parsed) return;
  const refs = bkshPairing(parsed.lines).line_refs || [];
  const ruleOf = (bulkSheet().ruleOf = bulkSheet().ruleOf || {});
  (view.items || []).filter((item) => item.rule === 'learned' && item.learned_id).forEach((item) => { ruleOf[item.key] = item.learned_id; }); /* the mark's `how` names the rule that decided the line */
  bankStoreBatch(() => (bkshBook().rows || []).forEach((row) => {
    const ref = refs[row.i], done = results[ref];
    if (done && done.ok && !done.held && done.entry_no && row.status !== 'accepted') bankAccept(bkshHowRule(Object.assign({}, row, { chits: [], books: [{ entry_no: done.entry_no }] }), ref), true, true);
  }));
}
/** after each part: the strip says how far, and the page gets a turn (scroll, view switch) before the next call */
async function bulkProgress(done, total) {
  const soFar = bulkSums(bulkAddedItems());
  BULK.progress = { done, total, so_far: soFar.total, so_far_in: soFar.in || 0 };
  bulkStripSet(BULK.progress);
  try { bulkAcceptPart(); } catch (failure) { bkQuiet('bank-bulk-marks', failure); } /* a mark that fails never stops the run */
  bulkRunPaint();
  await bulkYield();
}
/** the board drawn again after a part of a run, so its lines leave as they are added; never while the owner is in a box of the page (a redraw would close the list they have open) */
function bulkRunPaint() {
  if (typeof bgwRunning === 'function' && bgwRunning()) return void bgwProgressPaint(); /* the payments window moves its own bar: the page behind it is drawn when the run ends */
  const busy = document.activeElement && /^(SELECT|INPUT|TEXTAREA)$/.test(document.activeElement.tagName || '');
  try { if (!busy && typeof bankStmtPaint === 'function') bankStmtPaint(); } catch (failure) { bkQuiet('bank-bulk-paint', failure); } /* a drawing fault never stops the run: the lines still to send are sent */
}
/** what a finished run added, in one line: how many entries, to which account when it was one, the lines' total and tax, the first and last entry number. Read from the run's own results before the books are read again; null when nothing was added */
function bulkSummaryOf(left) {
  const held = BULK.run.filter((key) => bulkDone(key).held).length, items = BULK.run.filter((key) => bulkDone(key).added && !bulkDone(key).held).map((key) => bkshGuessItem(key).item).filter(Boolean); /* sum-ok: counts of the lines just sent in this run, on this device */
  if (!items.length && !left && !held) return null;
  const sums = bulkSums(items), results = bulkSheet().ctl.view().results || {}, numbers = items.map((item) => (results[item.key] || {}).entry_no).filter(Boolean);
  const classes = [...new Set(items.map((item) => (item.event && item.event.class) || ''))], account = classes.length === 1 && typeof bgbAccountName === 'function' ? bgbAccountName(bulkChart(), classes[0]) : '';
  return { count: items.length, account, total: sums.total, in: sums.in || 0, tax: sums.tax, first: numbers[0] || '', last: numbers[numbers.length - 1] || '', left: left || 0, held };
}
/** the summary in words (the figures are the run's own, nothing is added here) */
function bulkSummaryWords(summary) {
  const amountOf = (minor) => bkMoney(minor, bulkCurrency());
  const stays = summary.left ? txn('{count} left, shown on this page', '{count} left, shown on this page', summary.left, {}) : '';
  const waits = summary.held ? bankHeldWords(summary.held) : ''; /* never "added" for what waits for the owner */
  if (!summary.count) return [waits, stays].filter(Boolean).join(' · ');
  const head = summary.account ? txn('{count} entry added to {account}', '{count} entries added to {account}', summary.count, { account: summary.account }) : txn('{count} entry added', '{count} entries added', summary.count, {});
  const numbers = !summary.first ? '' : summary.first === summary.last ? summary.first : txf('entries {first} … {last}', { first: summary.first, last: summary.last });
  return [head, bulkAmountWords(summary.total, summary.in, amountOf), summary.tax > 0 ? bulkTaxWords(amountOf(summary.tax)) : '', numbers, waits, stays].filter(Boolean).join(' · '); /* sum-ok: words joined side by side, no figure made */
}
/** the summary stays on the page after a run (the strip's own place), with the way to the Day book; it goes at its cross, at the next run or when the owner leaves Bank */
function bulkSummarySet(summary) {
  const old = document.querySelector('[data-testid="bank-bulk-summary"]');
  if (old) old.remove();
  BULK.summary = summary || null;
  if (!summary) return;
  const note = document.createElement('p');
  note.className = 'bulk-strip'; note.setAttribute('data-testid', 'bank-bulk-summary'); note.setAttribute('role', 'status');
  note.innerHTML = bkstE(bulkSummaryWords(summary)) + (summary.count ? ' · <a href="#daybook" data-testid="bank-bulk-summary-daybook">' + bkstE(tx('See them in the Day book')) + '</a>' : '') + ' <button data-cbsid="CMP005" type="button" class="bks-link" data-testid="bank-bulk-summary-close" aria-label="' + bkstE(tx('Dismiss')) + '" title="' + bkstE(tx('Dismiss')) + '" onclick="bulkSummarySet(null)">×</button>';
  document.body.appendChild(note);
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('hashchange', () => { if (BULK.summary && !/^#\/?bank/.test(location.hash)) bulkSummarySet(null); });
/** the books' read after a run. On an account's page the reader is held quiet while it reads (as when the page reads a file: bank-guess-tabs.js bghReadFile), or it paints its summary over the page and writes its own address; the page is then drawn again at its tab (bank-guess-row.js bgrBackToPage), so a run ends where it was made and the next group can be answered at once */
async function bulkReadAfter() {
  if (typeof bhtPlace !== 'function' || !bhtPlace().acct) return bkshAfterPost();
  bankHubQuiet(true);
  try {
    await bkshAfterPost();
    await bghReadSettled(bhtAccount()); /* the reader paints in more than one step: quiet until the last */
  } finally {
    bankHubQuiet(false);
  }
  bgrBackToPage();
}
const bulkLeaving = (event) => { event.preventDefault(); event.returnValue = ''; };
/** the run after the owner said yes */
async function bulkRun(keys) {
  bulkSheet().posting = true;
  bulkSummarySet(null);
  BULK.run = keys.slice();
  let summary = null, signedOut = false;
  const leftBefore = Object.fromEntries(Object.entries(BULK.left).filter(([key]) => keys.indexOf(key) < 0)); /* what an earlier run left keeps its reason until that line is answered: only this run's own lines are judged again */
  BULK.left = leftBefore;
  BULK.frozen = {};
  for (let at = 0; at < keys.length; at++) { BULK.frozen[keys[at]] = bulkLaidAnswer(keys[at]); if (at % 200 === 199) await bulkYield(); } /* the answers as the owner said yes to them, the page getting a turn every 200 */
  BULK.progress = { done: 0, total: keys.length };
  bulkStripSet(BULK.progress);
  window.addEventListener('beforeunload', bulkLeaving);
  bkshPaint();
  try {
    const res = await bghRunYes(keys, bulkDeps());
    signedOut = !!res.signedOut;
    bkshSay(bghYesOf(res), !res.failed);
    summary = bulkRunLeft(bulkLeftOf(res, keys), leftBefore);
    BULK.picked = {};
    BULK.keys = [];
    BULK.review = false;
    BULK.held = false;
  } catch (failure) {
    bkQuiet('bank-bulk', failure);
    bkshSayAddFailed();
    summary = bulkRunLeft(bulkLeftOf({ skipped: [] }, keys, 'The run stopped before this line: nothing was added for it.'), leftBefore); /* a run that broke: what was added has left, every other line stays with these words */
  } finally {
    if (!signedOut) await bulkReadAfter().catch((failure) => bkQuiet('bank-bulk-after', failure));
    window.removeEventListener('beforeunload', bulkLeaving);
    BULK.progress = null;
    BULK.run = [];
    bulkStripSet(null);
    bulkSummarySet(summary);
    bulkSheet().posting = false;
    bkshPaint();
    bankStmtPaint();
    if (summary && summary.left) bulkShowLeft();
  }
}
/** what THIS run left is kept with what an earlier run left (each line's own reason, said on the group board), then the run's summary: made after the left lines are known, it counts this run's own */
function bulkRunLeft(leftNow, leftBefore) {
  BULK.left = Object.assign({}, leftBefore, leftNow);
  Object.keys(leftNow).forEach((key) => { BULK.leftAnswer[key] = bulkAnswerSign((bkshGuessItem(key) || {}).item); });
  return bulkSummaryOf(Object.keys(leftNow).length);
}
/** what was left is brought into view: nothing is left out of sight */
function bulkShowLeft() {
  const leftBlock = document.querySelector('[data-testid="bank-group-left"]');
  if (leftBlock && leftBlock.scrollIntoView) leftBlock.scrollIntoView({ block: 'center' });
}
/** every line of a run that is NOT in the books, with its reason in words: the runner's own (not ready, changed, the books did not answer), the books' refusal of that line, or the given words for a line the run never reached. Nothing is dropped without a word */
function bulkLeftOf(res, keys, unreached) {
  const results = bulkSheet().ctl.view().results || {}, inBooks = (key) => !!(results[key] && (results[key].ok || results[key].same));
  const left = Object.fromEntries(res.skipped.filter((one) => !inBooks(one.key)).map((one) => [one.key, one.why])); /* a line the books did add is never called left, whatever the call said afterwards */
  keys.filter((key) => !left[key]).forEach((key) => { const result = results[key] || {}; if (!result.ok && !result.same && (result.why || unreached)) left[key] = String(result.why || unreached); });
  return left;
}
/** the lines the Needs you tab lists: all of them, or only the ones the filter shows when a filter is on; and whether the checked picture is up (the tab then does not say 'nothing waits') */
const bulkRows = (items) => (bulkFiltering() ? bulkShown(items) : items);
const bulkReviewing = () => BULK.review;
if (typeof module !== 'undefined') module.exports = { bulkQuestionHtml, bulkLeftStands, bulkRunLeft, bulkAskFirst, bulkRows, bulkLimitMinor, bulkAmountIn, bulkShown, bulkEligible, bulkDeps, bulkWillPost, bulkSums, bulkRunItems, bulkSummaryWords, bulkLeftOf, bulkStripWords, bulkTaxName, bulkTaxWords, BULK_CHUNK, BULK };
