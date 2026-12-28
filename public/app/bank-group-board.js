/* app/bank-group-board.js — the Needs you lines BY GROUP: one row per payee words (lines, share of the money, total, our guess, Open); one group opens with every line picked for the one answer; the odd ones are unpicked and moved; ONE review line, ONE confirm, ONE post
 * OWNS      GROUP_BOARD (which group is open, the odd lines, where they move, the one answer) · bgbBoardHtml (the board above the Needs you lines) · bgbOpenHtml (the open group) · bgbReviewWords (the review line) · bgbAccept (confirm, then the two sets in one post) · bgbPersonalOk (Personal only for a sole trader or partnership) · bgbFreshAnswer (a group opens with ITS OWN answer: its suggestion or nothing) · bgbAnswer (the tax kind follows the account) · bgbWhyNot (why Accept is off) · bgbOrdered (the order shown) · bgbInAmount (the At least / Under limits: a line they hide is never posted) · bgbToolsHtml (sort and the limits, over the list)
 * CALLED BY bank-guess-tabs.js (bghNeedsHtml); tests e2e/bank-group-board.test.cjs
 * FLOW      Needs you items ──▶ bgpGroup (bank-groups.js) ──▶ board rows ──▶ Open: the group's own suggestion in the two boxes (bgpSuggest), lines, odd ones unpicked ──▶ Move N to Personal / another account / later ──▶ controller.resolveMany per set (one projection each) ──▶ review line ──▶ confirmAsk ──▶ bghRunYes (many) ──▶ the one post
 * ⭐ NOTHING IS CALCULATED HERE: every figure is a sum of the lines' own engine amounts and tax (CBMoney); the entries are the engine's (resolveMany); the odd lines teach no rule (controller.forget); a company is never offered Personal.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (adds entries; two answers on one group)
 */
'use strict';
const GROUP_BOARD = { tab: 'needs', guessedKeys: [], open: '', odd: {}, move: 'none', as: 'lines', sel: {}, seen: '', view: 'payee', account: '', kind: '', kindBy: '', takes: null, takesAsked: false, failed: '', sort: 'date', over: '', limit: '', dropped: 0 }; /** the one way another file reads it */ function groupBoardNow() { return GROUP_BOARD; }
/** no answer in the two boxes: what a closed board holds, and a group whose lines suggest nothing */
const BGB_NO_ANSWER = { account: '', kind: '', kindBy: '', guess: null };
/** no amount limit on the open group: another group, view, tab or statement starts with every line shown (the sort stays: it changes only the order) */
const BGB_NO_LIMITS = { over: '', limit: '', dropped: 0 };
/** the open group's key and the count of picked-odd lines, read through the board's own doors (bank-keys.js reads no board state itself) */
/** lines are being added right now (the sheet's own flag; this file may be loaded and drawn before the sheet is) */
const bgbPosting = () => typeof BKSH !== 'undefined' && !!bulkSheet().posting;
const bgbOpenKey = () => GROUP_BOARD.open;
const bgbOddCount = () => Object.keys(GROUP_BOARD.odd).length;
const bgbEsc = (text) => bkstE(String(text == null ? '' : text));
const bgbCur = () => String(typeof bkCur === 'function' ? bkCur() : '').toUpperCase();
const bgbAmount = (minor) => bkMoney(minor, bgbCur());
const bgbMoney = () => (typeof CBMoney !== 'undefined' ? CBMoney : require('../engine/money.js'));
/** Personal (owner drawings, no tax) follows the books' ONE answer GET /api/governance/country-setup takes_drawings: true offers it, false (a company) says ask the client, null (no business type set) says where to set it; nothing here guesses a business type */
const bgbPersonalOk = (takes) => takes === true;
/** why Personal is not offered, in words: a company (ask the client), or no business type set (the way out is named) */
const bgbNoPersonalWords = (takes) => (takes === false ? tx("A company can't take drawings: ask the client.") : tx('Tell us your business type to move lines to Personal (Country setup).'));
const bgbTakes = () => (GROUP_BOARD.takes === undefined ? null : GROUP_BOARD.takes);
/** one read of takes_drawings the first time the board is on screen; a failure leaves it unknown (Personal stays off, never guessed) */
async function bgbLoadTakes() {
  if (GROUP_BOARD.takesAsked) return;
  GROUP_BOARD.takesAsked = true;
  try {
    const status = (await api('countrySetup')) || {};
    GROUP_BOARD.takes = typeof status.takes_drawings === 'boolean' ? status.takes_drawings : null;
    if (typeof bankStmtPaint === 'function') bankStmtPaint();
  } catch (failure) {
    GROUP_BOARD.failed = typeof scrErr === 'function' ? scrErr(failure, tx('your business type')) : ''; /* the ONE failure card, shown beside the Move to box; Personal stays off */
    if (typeof bkQuiet === 'function') bkQuiet('bank-group-takes-drawings', failure);
    if (typeof bankStmtPaint === 'function') bankStmtPaint();
  }
}
/** the lines of a set: its amount and the tax the engine composed for them, added once each through the money unit */
function bgbSetFigures(items) {
  const cur = bgbCur(), unit = bgbMoney();
  return { count: items.length, total: unit.sumMinor(items, cur, (item) => item.line.debit_minor), tax: unit.sumMinor(items, cur, (item) => (item.tax && item.tax.tax_minor) || 0) }; /* sum-ok: the lines' own amounts and the engine's own tax, added once through the money unit */
}
/** the one review line, in words: each set, its count, its ledger, its total and its tax; "left for later" counts as a set with nothing posted */
function bgbReviewWords(sets) {
  return sets.map((set) => {
    const figures = set.figures, what = set.later ? txn('{count} line left for later', '{count} lines left for later', figures.count, {}) : txf('{count} to {where}, {total}', { count: figures.count, where: set.where, total: bgbAmount(figures.total) }) + (set.noTax ? ', ' + txf('no {name} claimed', { name: bulkTaxName() }) : figures.tax ? ', ' + bulkTaxWords(bgbAmount(figures.tax)) : '');
    return what;
  }).join('; ');
}
/** the groups of the Needs you lines (money out, ordinary), through the one grouping module */
const bgbGroups = (items) => bgpGroup(items.filter(bulkEligible), bgbCur(), GROUP_BOARD.view);
const bgbItem = (key) => bkshGuessItem(key).item;
/** the group under a key; with the window open it stays a group when one line or none is left */
const bgbGroupOf = (key) => (key && (GROUP_BOARD.win === key || (GROUP_BOARD.wantWin === key && GROUP_BOARD.view === 'payee' && typeof bwnOn === 'function' && bwnOn())) ? bgwGroup(key) : bgbGroups(bgbNeedItems()).filter((one) => one.key === key)[0]);
/** the group's own door to the payments window: payee groups of Needs you */
function bgbWindowButton(group) {
  if (typeof bwnOn === 'function' && bwnOn()) return '';
  if (!group.key || GROUP_BOARD.view !== 'payee' || GROUP_BOARD.tab !== 'needs' || typeof bgwOpen !== 'function') return '';
  return '<button data-cbsid="BKS014-C18" type="button" class="bks-btn" data-testid="bank-group-window-open" data-group="' + bgbEsc(group.key) + '" onclick="bgwOpen(this.dataset.group)">' + bgbEsc(tx('Open payments window')) + '</button>';
}
/** one row of the board */
function bgbRowHtml(group, share, chart) {
  const open = GROUP_BOARD.open === group.key && group.key !== '', guess = bgbGuessWords(group, chart);
  const head = '<b>' + bgbEsc(bgbRowLabel(group, chart, guess)) + '</b> <small>' + bgbEsc(txn('{count} line', '{count} lines', group.count, {})) + ' · ' + bgbEsc(bgbAmount(group.total_minor)) + bgbGuessTag(group, guess) + '</small>';
  const bar = '<span class="bgb-bar" aria-hidden="true"><i style="width:' + share + '%"></i></span>';
  if (typeof bwnOn === 'function' && bwnOn()) return bwnRowHtml(group, head, bar);
  const press = group.key ? '<button data-cbsid="BKS014-C18" type="button" class="bks-btn" data-testid="bank-group-open" data-group="' + bgbEsc(group.key) + '" onclick="bgbToggle(this.dataset.group)">' + bgbEsc(open ? tx('Close') : tx('Open')) + '</button>' : '';
  return '<div class="bgb-row" data-testid="bank-group" data-group="' + bgbEsc(group.key) + '"><span class="grow">' + head + bar + '</span>' + bgbWindowButton(group) + press + '</div>' + (open && !(typeof bgwOn === 'function' && bgwOn()) ? bgbOpenHtml(group, chart) : '');
}
/** a row's name: the group's own label; the Our guess view groups by the proposed ledger, so there it is the ledger's name in the chart's words, never its key */
const bgbRowLabel = (group, chart, guess) => (GROUP_BOARD.view === 'account' && group.guess ? bgbAccountName(chart, group.guess) || guess || group.label : group.label);
/** the end of a row's small line: our guess in words; for a payee group without one, "mixed" when its lines are guessed differently, else "no guess yet" */
const bgbGuessTag = (group, guess) => (guess ? ' · ' + bgbEsc(tx('guess')) + ' ' + bgbEsc(guess) : group.key ? ' · ' + bgbEsc(tx(bgpDisagree(group.items, bgbPack(), bgbEntry()) ? 'mixed' : 'no guess yet')) : '');
/** the pack of the open books and the engine's bank-entry readers (null where a page or a test has none: then nothing is suggested) */
const bgbPack = () => (typeof CBRegulation !== 'undefined' && typeof bkbCountry === 'function' ? CBRegulation.resolve({ country: bkbCountry() }) : null);
const bgbEntry = () => (typeof CBBankEntry !== 'undefined' ? CBBankEntry : null);
/** the answer a group suggests (bank-groups.js bgpSuggest: the pack's charge table and words, the controller's proposal), read, never made here */
const bgbSuggestOf = (group, chart) => bgpSuggest(group.items, chart, bgbPack(), bgbEntry());
/** an account in the chart's own words: its name, never its key */
const bgbAccountName = (chart, role) => ((chart.expense.filter((one) => one.role === role || (role && one.code === role))[0]) || {}).name || ''; /* a learned rule proposes the account by its code ("6080"): the same name, never the number */
/** the guess of a group in words for its row: the suggested account's own name; a proposal the chart does not list is said as plain words (never a raw key); '' when the lines do not agree */
function bgbGuessWords(group, chart) {
  const suggested = bgbSuggestOf(group, chart);
  return bgbAccountName(chart, suggested.account) || bgbAccountName(chart, group.guess) || String(group.guess || '').replace(/_/g, ' ');
}
/** another statement or account: nothing picked, answered or said about the last one stays */
function bgbStatementChanged() {
  const stamp = typeof BANK_PAGE === 'undefined' ? '' : BANK_PAGE.acct + ':' + ((BANK_PAGE.file || {}).hash || '');
  if (GROUP_BOARD.stamp === stamp) return;
  if (GROUP_BOARD.stamp === undefined) { GROUP_BOARD.stamp = stamp; return; } /* the first statement seen: there is nothing of another one to drop */
  Object.assign(GROUP_BOARD, { stamp, open: '', odd: {}, move: 'none', as: 'lines', sel: {}, seen: '', top: 0 }, BGB_NO_ANSWER, BGB_NO_LIMITS);
  if (typeof bulkForgetLeft === 'function') bulkForgetLeft();
}
/** a group of the other tab is not open here */
function bgbEnterTab(shown) {
  if (GROUP_BOARD.tab !== shown) Object.assign(GROUP_BOARD, { tab: shown, open: '', odd: {}, move: 'none', sel: {}, seen: '', as: 'lines' }, BGB_NO_ANSWER, BGB_NO_LIMITS);
}
/** the board: the groups, and how much of the statement they hold (a share of the money, whole percent read from the lines' own totals) */
/** the ONE board is on two tabs: Needs you (the lines nobody guessed) and Guessed (the likely guesses, confirmed by group); each tab hands in its own lines, and the pick, the review line, the post are the same */
function bgbBoardHtml(items, tabName) {
  bgbLoadTakes();
  bgbStatementChanged();
  if (typeof bgwLater === 'function') bgwLater();
  if (typeof bwnLater === 'function') bwnLater();
  const shown = tabName === 'guessed' ? 'guessed' : 'needs';
  bgbEnterTab(shown);
  GROUP_BOARD.guessedKeys = shown === 'guessed' ? items.map((item) => item.key) : [];
  const groups = bgbGroups(shown === 'needs' && typeof bulkRunItems === 'function' ? bulkRunItems(items) : items); /* a run's own lines stay on the board until each is added (bank-bulk.js bulkRunItems) */
  if (groups.length < 1 || (GROUP_BOARD.view === 'payee' && !groups.some((group) => group.key))) return ''; /* a payee view with nothing to group has no board; the other views always split what there is */
  const all = bgbMoney().sumMinor(groups, bgbCur(), (group) => group.total_minor); /* sum-ok: the groups' own totals, added once through the money unit */
  const sharePct = (group) => (all > 0 ? Math.max(2, Math.round((group.total_minor * 100) / all)) : 0); /* sum-ok: a bar width, never shown as a figure */
  const chart = bulkChart(); /* read once for the board: every row says its guess in the chart's words */
  return '<div class="bgb" data-testid="bank-groups">' + bgbViewHtml() + bgbLeftHtml() + groups.map((group) => bgbRowHtml(group, sharePct(group), chart)).join('') + '</div>';
}
/** why the last Accept left lines: each line's own words (the engine's or the server's answer, never a rule of this screen), the same words counted once */
function bgbLeftHtml() {
  const left = typeof bulkLeft === 'function' ? bulkLeft() : {}, counts = new Map();
  const waiting = Object.keys(left).length ? new Set(bgbNeedItems().map((item) => item.key)) : new Set(); /* a line added since, one by one, is no longer left */
  Object.keys(left).filter((key) => waiting.has(key)).forEach((key) => counts.set(left[key], (counts.get(left[key]) || 0) + 1)); /* sum-ok: a count of lines */
  if (!counts.size) return '';
  const rows = [...counts].map(([why, count]) => '<li>' + bgbEsc((GROUP_BOARD.win ? txn('{count} payment', '{count} payments', count, {}) : txn('{count} line', '{count} lines', count, {})) + ': ' + why) + '</li>').join('');
  return '<div class="bgb-left" role="status" data-testid="bank-group-left"><b>' + bgbEsc(tx('Left for you')) + '</b><ul>' + rows + '</ul></div>';
}
/** open or close a group: a new one opens with every line kept (no odd ones) */
/** the Group by control: the same lines read by payee, suggested account, amount or week (one pure module, one key function per view) */
function bgbViewHtml() {
  return '<div class="bgb-views" role="group" aria-label="' + bgbEsc(tx('Group by')) + '"><small>' + bgbEsc(tx('Group by')) + '</small>' + BGP_VIEWS.map((view) => '<button data-cbsid="BKS014-C17" type="button" class="seg2-btn" data-testid="bank-group-view" data-view="' + view + '" aria-pressed="' + (GROUP_BOARD.view === view) + '" onclick="bgbView(this.dataset.view)">' + bgbEsc(tx(BGP_VIEW_WORDS[view])) + '</button>').join('') + '</div>';
}
/** another view: the open group and the picked lines belong to the old view, so they close */
function bgbView(view) {
  Object.assign(GROUP_BOARD, { view: BGP_VIEWS.indexOf(view) >= 0 ? view : 'payee', open: '', odd: {}, move: 'none', sel: {}, seen: '', as: 'lines' }, BGB_NO_LIMITS);
  bgbFreshAnswer();
  bankStmtPaint();
}
function bgbToggle(key) {
  Object.assign(GROUP_BOARD, { open: GROUP_BOARD.open === key ? '' : key, odd: {}, move: 'none', sel: {}, seen: '', as: 'lines', wantWin: '' }, BGB_NO_LIMITS);
  bgbFreshAnswer();
  bankStmtPaint();
}
/**
 * a group opens with ITS OWN answer: the account and tax kind its lines suggest, else nothing chosen; never the answer given to the group before it.
 * (24 Dec 2026: after Car wash was accepted as Motor vehicle + Taxable, the bank fee group opened with the same two choices and Accept one press away.) The ONE place the two boxes are reset: every open, close, view change and finished run comes here.
 */
function bgbFreshAnswer() {
  const group = GROUP_BOARD.open ? bgbGroupOf(GROUP_BOARD.open) : null;
  const suggested = group && group.items.length ? bgbSuggestOf(group, bulkChart()) : BGB_NO_ANSWER;
  Object.assign(GROUP_BOARD, { account: suggested.account, kind: suggested.kind, kindBy: suggested.kind ? 'guess' : '', guess: suggested.account ? suggested : null }); /* the guess is kept as it was at the opening: an answer the person lays later is never called ours */
}
/**
 * a box of the group's answer changed. The account: the tax kind FOLLOWS the kind the pack gives that account (bank account fees are input-taxed), a kind that had only followed a guess or another account is cleared
 * when the new account has none, and a kind the PERSON chose is never overwritten (the line under the boxes says when it differs from the account's usual kind). The tax kind: the person's own from here on. Nothing is posted.
 */
function bgbAnswer(field, value) {
  if (field === 'kind') Object.assign(GROUP_BOARD, { kind: value, kindBy: value ? 'person' : '' });
  else Object.assign(GROUP_BOARD, { account: value }, GROUP_BOARD.kindBy === 'person' ? {} : bgbFollowed(value));
  bankStmtPaint();
}
/** the account's usual kind when the chart offers it, '' when the pack gives none */
const bgbUsualKind = (role, chart) => { const usual = bgpKindOfAccount(bgbPack(), role); return usual && chart.taxKinds.some((one) => one.id === usual) ? usual : ''; };
/** the kind after an account pick: the account's usual kind, unless the lines' own guess said another kind (then nothing: the person is asked, never told Taxable on a fee the pack calls input-taxed) */
function bgbFollowed(role) {
  const usual = bgbUsualKind(role, bulkChart()), guessed = (GROUP_BOARD.guess && GROUP_BOARD.guess.kind) || '';
  return usual && (!guessed || guessed === usual) ? { kind: usual, kindBy: 'account' } : { kind: '', kindBy: '' };
}
/** a line unpicked (odd) or picked back */
function bgbPick(key, odd) {
  if (odd) GROUP_BOARD.odd[key] = true; else delete GROUP_BOARD.odd[key];
  GROUP_BOARD.dropped = 0;
  bankStmtPaint();
}
function bgbSet(field, value) {
  GROUP_BOARD[field] = value;
  bankStmtPaint();
}
/** the lines inside the amount limits typed on the open group (the one match, bank-bulk.js bulkAmountIn); an empty box does not cut */
const bgbInAmount = (items) => items.filter((item) => bulkAmountIn(item, GROUP_BOARD));
/** the lines in the order shown: by date, or by amount, largest first (equal amounts stay in date order). Order only: the picks, the totals and what Accept posts come from bgbSets */
function bgbOrdered(items) {
  const byDate = items.slice().sort((one, two) => String(one.line.date).localeCompare(String(two.line.date)));
  return GROUP_BOARD.sort === 'amount' ? byDate.sort((one, two) => two.line.debit_minor - one.line.debit_minor) : byDate; /* sum-ok: ordering by the lines' own amounts, nothing is added */
}
/** another order: the list starts from its top again */
function bgbSortBy(sort) {
  Object.assign(GROUP_BOARD, { sort: sort === 'amount' ? 'amount' : 'date', top: 0 });
  bankStmtPaint();
}
/** an amount limit changed: a picked line it now hides is unpicked (and said), so a hidden line is never posted */
function bgbLimit(field, value) {
  if (bgbPosting()) return; /* lines being added keep their picks: the boxes are off until the run ends */
  bgbLimitSet(field, value);
  if (GROUP_BOARD.win && typeof bgwRetick === 'function') bgwRetick();
  bankStmtPaint();
}
/** the limit kept, and a picked line it now hides unpicked (nothing is painted: the window paints itself while the line is pulled) */
function bgbLimitSet(field, value) {
  GROUP_BOARD[field === 'over' ? 'over' : 'limit'] = value;
  const hidden = Object.keys(GROUP_BOARD.sel).filter((key) => !bgbInAmount([bgbItem(key)].filter(Boolean)).length);
  hidden.forEach((key) => delete GROUP_BOARD.sel[key]);
  GROUP_BOARD.dropped = hidden.length;
}
/** what the limits show, in words: the lines shown of all, their total, the limits, and that hidden lines are not added; a box that is not an amount is named */
function bgbLimitWords(all, shown) {
  const limits = bulkAmountWords(GROUP_BOARD), figures = bgbSetFigures(shown);
  const bad = ['over', 'limit'].filter((field) => String(GROUP_BOARD[field]).trim() && bulkLimitMinor(GROUP_BOARD[field]) === null).map((field) => txf('"{typed}" is not an amount and hides nothing. Type it like 500.00.', { typed: GROUP_BOARD[field] }));
  const shownWords = GROUP_BOARD.win ? 'Showing {shown} of {all} payments, {total}: {limits}.' : 'Showing {shown} of {all} lines, {total}: {limits}.';
  const said = limits.length ? [txf(shownWords, { shown: figures.count, all: all.length, total: bgbAmount(figures.total), limits: limits.join(' · ') }), tx('Hidden lines are not picked or added.')] : [];
  if (GROUP_BOARD.dropped) said.push((GROUP_BOARD.win ? txn('{count} ticked payment is now hidden and was unticked.', '{count} ticked payments are now hidden and were unticked.', GROUP_BOARD.dropped, {}) : txn('{count} picked line is now hidden and was unpicked.', '{count} picked lines are now hidden and were unpicked.', GROUP_BOARD.dropped, {})));
  return said.concat(bad).join(' ');
}
/** over the list: sort by date or amount, and the At least / Under limits (the bar's own money field and words) */
function bgbSortHtml() {
  const press = (sort, words) => '<button data-cbsid="BKS014-C36" type="button" class="seg2-btn" data-testid="bank-group-sort" data-sort="' + sort + '" aria-pressed="' + (GROUP_BOARD.sort === sort) + '" onclick="bgbSortBy(this.dataset.sort)">' + bgbEsc(words) + '</button>';
  return '<div class="bgb-views bgb-sort" role="group" aria-label="' + bgbEsc(tx('Sort by')) + '"><small>' + bgbEsc(tx('Sort by')) + '</small>' + press('date', tx('Date')) + press('amount', tx('Amount, largest first')) + '</div>';
}
/** the At least / Under boxes (off while a run adds lines) */
function bgbBoxesHtml() {
  const busy = bgbPosting();
  const box = (field, code, tid, label) => bulkAmountBoxHtml({ id: 'bgb_' + field, tid, label, text: GROUP_BOARD[field], extra: 'data-cbsid="' + code + '" data-field="' + field + '" onchange="bgbLimit(this.dataset.field,this.value)"' + (busy ? ' disabled' : '') });
  return '<div class="bulk-filters">' + box('over', 'BKS014-C37', 'bank-group-over', 'At least') + box('limit', 'BKS014-C38', 'bank-group-under', 'Under') + '</div>';
}
/** what the limits show, under the boxes ('' when no box is typed in) */
function bgbChipsHtml(all, shown) {
  const said = bgbLimitWords(all, shown);
  return said ? '<div class="bulk-chips" role="status" data-testid="bank-group-limits">' + bgbEsc(said) + '</div>' : '';
}
/** over the list: sort by date or amount, and the At least / Under limits (the bar's own money field and words) */
function bgbToolsHtml(all, shown) {
  return '<div class="bgb-tools">' + bgbSortHtml() + bgbBoxesHtml() + bgbChipsHtml(all, shown) + '</div>';
}
/** the open group's lines (all but the odd ones are the group's answer), both sets read from the controller now; a line the amount limits hide is in neither set, so it is never posted */
function bgbSets(group) {
  const inside = bgbInAmount(group.items.map((item) => bgbItem(item.key) || item)), items = typeof bgwCut === 'function' ? bgwCut(inside, group) : inside;
  if (GROUP_BOARD.pickedOnly || (typeof bgcPicking === 'function' && bgcPicking(GROUP_BOARD))) return { odd: [], rest: items.filter((item) => GROUP_BOARD.sel[item.key]) }; /* the calendar view answers the picked lines only */
  const odd = items.filter((item) => GROUP_BOARD.odd[item.key]), rest = items.filter((item) => !GROUP_BOARD.odd[item.key]);
  return { odd, rest };
}
/** two sentences the board and the large window both say: kept here only */
const bgbPersonalWords = () => tx('Personal (owner drawings, no tax)');
const bgbTickWords = () => tx('Tick at least one line for this answer.');
const bgbKindWords = () => tx('Now choose the tax kind.');
const bgbOption = (value, picked, words) => '<option value="' + bgbEsc(value) + '"' + (picked === value ? ' selected' : '') + '>' + bgbEsc(words) + '</option>';
const bgbOptions = (list, valueOf, nameOf, picked) => bgbOption('', picked, tx('Choose')) + list.map((one) => bgbOption(valueOf(one), picked, nameOf(one))).join('');
/** a held line's grey tick says why on a press */
const bgbHeldPress = (item, row) => (row.held ? ' data-cbsid="BKS014-C19" data-key="' + bgbEsc(item.key) + '" onclick="bgwWhyHeld(this.dataset.key)"' : '');
const bgbListDay = (day) => (typeof shopDay === 'function' ? shopDay(day, 'short') : bkDate(day)); /* a day as the list says it */
/** THE ONE ROW of a group's line, used by the Lines list and by the calendar's list: tick · date · the bank's words · amount in a money column; what is said about it goes under.
 * row = { on, odd, seen, see (the words are a button that outlines the day, and the tick picks the line; else the tick keeps it in the group), under (ready HTML) }. A div, not a label: the page stacks labels */
function bgbRowOfLine(item, row) {
  const tickId = 'bgl-' + bgbEsc(item.key), lineDay = String(item.line.date).slice(0, 10), listDay = bgbListDay(lineDay), words = listDay + ' ' + bgbAmount(item.line.debit_minor);
  const near = typeof blbDay === 'function' ? blbDay(lineDay) : bkDate(item.line.date); /* a narrow screen says the day without the year: the month captions carry it */
  const said = '<span class="bgc-date"><span class="bgc-long">' + bgbEsc(listDay) + '</span><span class="bgc-short">' + bgbEsc(near) + '</span></span><span class="bgc-desc">' + bgbEsc(item.line.narration) + '</span>';
  const what = row.see
    ? '<button data-cbsid="BKS014-C34" type="button" class="bgc-what" data-testid="bank-group-see" data-day="' + lineDay + '" onclick="bgcSet(\'seen\',this.dataset.day)">' + said + '</button>'
    : '<label class="bgc-what" for="' + tickId + '">' + said + '</label>'; /* in the Lines view the words and the amount are the tick box's own label */
  return '<div class="bgc-row' + (row.on ? ' on' : '') + (row.odd ? ' bgb-odd' : '') + (row.seen ? ' seen' : '') + '" data-testid="bank-group-row" data-day="' + lineDay + '">' +
    '<label class="bgc-tick"' + bgbHeldPress(item, row) + '><input id="' + tickId + '" data-cbsid="BKS014-C19" type="checkbox" data-testid="bank-group-line" data-key="' + bgbEsc(item.key) + '"' + (row.on ? ' checked' : '') + (row.held ? ' disabled' : '') + ' aria-label="' + bgbEsc(words) + (row.see ? '" onchange="bgcTick(this.dataset.key,this.checked)"></label>' : '" onchange="bgbPick(this.dataset.key,!this.checked)"></label>') +
    what + '<label class="bgc-amt" for="' + tickId + '">' + bgbEsc(bgbAmount(item.line.debit_minor)) + '</label>' + (row.under ? '<span class="bgc-chips">' + row.under + '</span>' : '') + '</div>';
}
/** one line of the Lines view: ticked = the group's answer; unticked = picked as odd (blue edge and a "picked" tag) */
function bgbLineHtml(item) {
  const odd = !!GROUP_BOARD.odd[item.key];
  return bgbRowOfLine(item, { on: !odd, odd, under: (odd ? '<span class="bgb-tag">' + bgbEsc(tx('picked')) + '</span>' : '') + bgbWhyHtml(item.key) });
}
/** why the last Accept left this line, under it ('' when it did not) */
function bgbWhyHtml(key) {
  const why = typeof bulkLeft === 'function' ? bulkLeft()[key] : '';
  return why ? ' <span class="bgb-why">' + bgbEsc(why) + '</span>' : '';
}
/** where the odd lines go: Personal only for a shop known to take drawings (else the reason, in words), another account, or later */
function bgbMoveHtml(oddCount) {
  if (!oddCount) return '';
  const known = bgbPersonalOk(bgbTakes()), move = GROUP_BOARD.move;
  const choices = bgbOption('none', move, tx('Choose')) + (known ? bgbOption('personal', move, bgbPersonalWords()) : '') + bgbOption('account', move, tx('Another account (the one answer below)')) + bgbOption('later', move, tx('Leave for later'));
  return '<div class="bgb-move"><b>' + bgbEsc(txn('Move {count} line to…', 'Move {count} lines to…', oddCount, {})) + '</b> <select data-cbsid="BKS014-C13" data-testid="bank-group-move" aria-label="' + bgbEsc(tx('Move to')) + '" onchange="bgbSet(\'move\',this.value)">' + choices + '</select>' + (known ? '' : '<small data-testid="bank-group-nopersonal"> ' + bgbEsc(bgbNoPersonalWords(bgbTakes())) + '</small>' + GROUP_BOARD.failed) + '</div>';
}
/** the group's one answer: the account and the tax kind, each showing exactly what the board holds (the group's own suggestion from its opening, or the person's choice), and one line that says which */
function bgbAnswerHtml(group, chart) {
  const account = bgbOptions(chart.expense, (one) => one.role, (one) => one.name, GROUP_BOARD.account), kind = bgbOptions(chart.taxKinds, (one) => one.id, (one) => one.name, GROUP_BOARD.kind), hint = bgbHintWords(chart);
  return '<div class="bulk-ask"><b>' + bgbEsc(tx('What was it?')) + '</b> <select data-cbsid="BKS014-C14" data-testid="bank-group-account" aria-label="' + bgbEsc(tx('Account')) + '" onchange="bgbAnswer(\'account\',this.value)">' + account + '</select> <select data-cbsid="BKS014-C15" data-testid="bank-group-kind" aria-label="' + bgbEsc(tx('Tax kind')) + '" onchange="bgbAnswer(\'kind\',this.value)">' + kind + '</select></div>' + (hint ? '<div class="bd-why" data-testid="bank-group-hint">' + bgbEsc(hint) + '</div>' : '');
}
/** the one line under the two boxes: our guess in words with the pack's reason while the boxes still hold it, or that nothing is chosen (the single line's own words, CBBankPreview.stepOneWords); '' once the person has chosen */
function bgbHintWords(chart) {
  return bgbGuessHint(chart) || bgbKindHint(chart) || (GROUP_BOARD.account || GROUP_BOARD.kind || typeof CBBankPreview === 'undefined' ? '' : CBBankPreview.stepOneWords({})); /* nothing chosen: the single line's own sentence, from its one home */
}
/** our guess in words with the pack's own reason, while both boxes still hold it ('' once the person changed either) */
function bgbGuessHint(chart) {
  const guess = GROUP_BOARD.guess;
  if (!guess || GROUP_BOARD.account !== guess.account || GROUP_BOARD.kind !== guess.kind) return '';
  return txf('Our guess: {account}.', { account: bgbAccountName(chart, guess.account) }) + (guess.why ? ' ' + guess.why : '') + ' ' + tx('Check it before you accept.');
}
/** what the tax kind box holds against the account's usual kind: it followed the account, or the person's own kind differs from it ('' otherwise) */
function bgbKindHint(chart) {
  const usual = bgbUsualKind(GROUP_BOARD.account, chart), kindName = (id) => (chart.taxKinds.filter((one) => one.id === id)[0] || {}).name || '';
  if (GROUP_BOARD.kindBy === 'account') return txf('The tax kind follows the account: {kind}. Change it if this is not so.', { kind: kindName(GROUP_BOARD.kind) });
  return usual && GROUP_BOARD.kind && GROUP_BOARD.kind !== usual ? txf('This account is usually {kind}. Check the tax kind.', { kind: kindName(usual) }) : '';
}
/** why Accept is off, in one line: the first thing still missing ('' when Accept is on, or while a run is adding lines) */
function bgbWhyNot(sets, busy) {
  if (busy) return '';
  if (GROUP_BOARD.dead) return bgwHeldWords(GROUP_BOARD.dead);
  if (!sets.rest.length) return bgbTickWords();
  if (!GROUP_BOARD.account) return tx('Choose the account first.');
  if (!GROUP_BOARD.kind) return bgbKindWords();
  return sets.odd.length ? txn('Say where the unticked line goes.', 'Say where the {count} unticked lines go.', sets.odd.length, {}) : '';
}
/** the person's own answer on the open group that no Accept has sent yet: an account or a tax kind they chose, a line unticked, or where the unticked ones go. The group's own suggestion is ours, not work. */
function bgbMoved() {
  const guessed = (GROUP_BOARD.guess || BGB_NO_ANSWER).account;
  const onBoard = !!GROUP_BOARD.open && (GROUP_BOARD.kindBy === 'person' || GROUP_BOARD.account !== guessed || bgbOddCount() > 0 || GROUP_BOARD.move !== 'none');
  return onBoard || (typeof bwnMoved === 'function' && bwnMoved()); /* the same group open as the payments window keeps its ticks there (bank-window.js) */
}
/** UNSAVED-LEAVE-2 (as UNS-REAL-3 on a single line): that answer asks before the side menu, Back, reload or a client switch drops it. ONE registration by its key (a repaint replaces it), read only while the window is on screen. While Accept is adding the lines the answer is being sent, not lost: nothing is asked (reload and tab close during a run ask through the runner's own guard). */
function bgbHoldLeave() {
  if (typeof CBUnsaved !== 'undefined' && CBUnsaved.form) CBUnsaved.form({ key: 'bank-group', dirty: () => bgbMoved() && !bgbPosting() && !!(document.querySelector('[data-testid="bank-group-window"]') || document.querySelector('dialog[data-pop="POP224"][open]')) });
}
/** the button that adds: off with its reason; in the window it stays pressable, so a press can say why */
function bgbAcceptButton(group, sets, ok) {
  const busy = bgbPosting(), inWindow = GROUP_BOARD.win === group.key;
  let off = '';
  if (busy || (!ok && !inWindow)) off = ' disabled';
  else if (!ok) off = ' aria-disabled="true" title="' + bgbEsc(bgbWhyNot(sets, busy)) + '"';
  return '<button data-cbsid="BKS014-C16" type="button" class="bkp-pri" data-testid="bank-group-accept"' + off + ' data-group="' + bgbEsc(group.key) + '" onclick="bgbAcceptPress(this.dataset.group)">' + bgbEsc(inWindow ? bgwAcceptWords(sets.rest.length) : tx('Accept')) + '</button>';
}
/** the button pressed: in the window it first says what is missing (bgwPress), else it asks and adds */
const bgbAcceptPress = (key) => (GROUP_BOARD.win === key ? bgwPress(key) : bgbAccept(key));
/** the words beside the button; a view with every line held says it in the window's own place */
const bgbSaidWhy = (sets, ok, nothing) => (ok ? nothing : GROUP_BOARD.dead ? '' : bgbWhyNot(sets, bgbPosting()));
/** why nothing can be added, beside the button */
function bgbNoteHtml(group, sets, ok) {
  const nothing = GROUP_BOARD.nothing && GROUP_BOARD.nothing.picks === bgbPickSign(group) ? GROUP_BOARD.nothing.words : '';
  const said = bgbSaidWhy(sets, ok, nothing);
  if (!said) return '';
  const quiet = !ok && GROUP_BOARD.win === group.key && !GROUP_BOARD.asked ? ' data-quiet="1"' : ''; /* in the window the reason is said when the button is pressed */
  return ' <small class="bd-why" role="status"' + quiet + ' data-testid="bank-group-why">' + bgbEsc(said) + '</small>';
}
/** where the unticked lines go, the one answer, the review line and the button that adds (with why it is off) */
function bgbActionsHtml(group, chart) {
  const sets = bgbSets(group), review = bgbReviewLine(group, chart);
  return bgbMoveHtml(sets.odd.length) + bgbAnswerHtml(group, chart) + (review.ok ? '<div class="bulk-total" data-testid="bank-group-review">' + bgbEsc(review.words) + '</div>' : '') + bgbAcceptButton(group, sets, review.ok) + bgbNoteHtml(group, sets, review.ok);
}
/** the window of one group: the lines with their pick, the one answer, where the odd ones go, the review line and Accept */
function bgbOpenHtml(group, chart) {
  bgbHoldLeave();
  const whole = group.items.map((item) => bgbItem(item.key) || item), lines = bgbOrdered(bgbInAmount(whole)), tools = { html: bgbToolsHtml(whole, lines), whole };
  const actions = bgbActionsHtml(group, chart);
  return '<div class="bgb-open" data-testid="bank-group-window">' + (typeof bgcOpenHtml === 'function' ? bgcOpenHtml(lines, bgbLineHtml, GROUP_BOARD, actions, tools) : tools.html + lines.map(bgbLineHtml).join('') + actions) + '</div>';
}
/** the answer of the odd set: Personal is the drawings kind; another account is the one answer; later posts nothing */
function bgbOddAnswer() {
  if (GROUP_BOARD.move === 'personal' && bgbPersonalOk(bgbTakes())) return { kind: 'drawings', account: 'drawings' }; /* the drawings card's own account (role drawings, 3100): the engine composes only with it chosen */
  if (GROUP_BOARD.move === 'account' && GROUP_BOARD.account && GROUP_BOARD.kind) return { account: GROUP_BOARD.account, tax_kind: GROUP_BOARD.kind };
  return null;
}
/** the odd set's part of the review line: its words, or null while the owner has not said where they go */
function bgbOddPart(sets, name) {
  if (!sets.odd.length) return [];
  const figures = bgbSetFigures(sets.odd);
  if (GROUP_BOARD.move === 'later') return [{ later: true, figures }];
  if (!bgbOddAnswer()) return null;
  return [{ where: GROUP_BOARD.move === 'personal' ? tx('Owner drawings') : name(GROUP_BOARD.account), figures, noTax: GROUP_BOARD.move === 'personal' }];
}
/** FIN-194: a set as the confirm says it once the engine has composed it: one part per account the lines were composed with, from the same entries that are posted */
function bgbComposedParts(items, name) {
  const accounts = [...new Set(items.map((item) => item.event && item.event.class))];
  return accounts.map((account) => ({ where: name(account || GROUP_BOARD.account), figures: bgbSetFigures(items.filter((item) => (item.event && item.event.class) === account)), noTax: false }));
}
/** the review line from the controller as it stands now (nothing is posted): the group's answer, then the odd set's */
function bgbReviewLine(group, chart, waits) {
  const all = bgbSets(group), posts = (items) => (waits ? items.filter((item) => !waits[item.key]) : items), sets = { rest: posts(all.rest), odd: posts(all.odd) }, name = (role) => ((chart.expense.filter((one) => one.role === role)[0]) || {}).name || (role === 'drawings' ? tx('Owner drawings') : role), odd = bgbOddPart(sets, name);
  if (!GROUP_BOARD.account || !GROUP_BOARD.kind || !sets.rest.length || !odd) return { ok: false, words: '' };
  const rest = waits ? bgbComposedParts(sets.rest, name) : [{ where: name(GROUP_BOARD.account), figures: bgbSetFigures(sets.rest), noTax: false }];
  return { ok: true, words: bgbReviewWords(rest.concat(odd)) };
}
/** both sets answered: the odd set first (Personal or the account; they teach no rule), then the group's answer; each set is projected once; nothing is posted. Returns the keys in the order to post */
function bgbLay(group) {
  const sets = bgbSets(group), controller = bulkSheet().ctl, oddAnswer = bgbOddAnswer(), oddKeys = oddAnswer ? sets.odd.map((item) => item.key) : [], restKeys = sets.rest.map((item) => item.key);
  const part = sets.rest.length + sets.odd.length < group.items.length; /* sum-ok: a count of lines. A part of the group teaches no rule: the lines not picked keep their standing */
  if (oddKeys.length) { controller.resolveMany(oddKeys, oddAnswer, part); controller.forget(oddKeys); }
  const own = GROUP_BOARD.account === 'drawings'; /* owner drawings: the drawings card's own answer, no tax kind, and it teaches no rule */
  controller.resolveMany(restKeys, own ? { kind: 'drawings', account: 'drawings' } : { account: GROUP_BOARD.account, tax_kind: GROUP_BOARD.kind }, part);
  if (own) controller.forget(restKeys);
  return oddKeys.concat(restKeys);
}
/** may Accept go on: a group, no run on, the line ready to be reviewed, and no open question about the statement (asked first, then Accept again) */
const bgbMayAsk = (key, group) => !!group && !bulkSheet().posting && typeof confirmAsk === 'function' && bgbReviewLine(group, bulkChart()).ok && !(typeof bulkAskFirst === 'function' && bulkAskFirst(() => bgbAccept(key)));
/** Accept: the engine composes both sets (as the bulk Check does, nothing posted), the review line then carries each set's own tax and IS the confirm's body; Yes posts both sets in ONE call */
function bgbAccept(key) {
  const group = bgbGroupOf(key);
  if (!bgbMayAsk(key, group)) return;
  const undo = bulkSheet().ctl.checkpoint(), back = () => { undo(); bankStmtPaint(); }; /* nothing posts, or the confirm is not answered Yes: no answer and no taught rule stays */
  const keys = bgbLay(group);
  if (GROUP_BOARD.holds) keys.filter((one) => (bgbItem(one) || {}).needs === 'tax_invoice').forEach((one) => bulkSheet().ctl.invoice(one, 'held')); /* the window's own tick: I hold a tax invoice */
  const waits = bgbStays(keys), waiting = Object.keys(waits).length, words = GROUP_BOARD.win === key ? bgwStayWords(keys, waits) : bgbStayWords(keys, waits);
  const review = bgbReviewLine(bgbGroups(bgbUnique(bgbNeedItems().concat(keys.map(bgbItem)))).filter((one) => one.key === key)[0] || group, bulkChart(), waits);
  if (!review.ok && waiting) { GROUP_BOARD.nothing = { words, picks: bgbPickSign(group) }; back(); return void bkshSay(words, false); } /* no picked line will be added: nothing is asked, the reason is said (beside the button too) */
  bgbAsk(key, { group, keys, waits, words: waiting ? words : '', review: review.words, back });
}
/** the one question before posting; the window's lines held as suspicious are authorised in their own words */
function bgbAsk(key, ask) {
  const inWindow = GROUP_BOARD.win === key, held = inWindow || GROUP_BOARD.authorise ? bgwConfirm(ask.group, ask.keys, ask.waits) : null;
  const own = held || { title: tx('Add these lines?'), yes: tx('Yes, add them'), extra: '' };
  const stop = () => { ask.back(); if (inWindow) setTimeout(bgwFocusAccept); };
  const waitsHtml = ask.words ? '<p data-testid="bank-group-confirm-waits">' + bgbEsc(ask.words) + '</p>' : '';
  confirmAsk(own.title, '<p data-testid="bank-group-confirm">' + bgbEsc(ask.review) + '.</p>' + waitsHtml + own.extra, own.yes, () => bgbRun(ask.keys), false, stop);
}
/** the picks and the answer a "nothing will be added" sentence belongs to: the sentence goes when either moves */
function bgbPickSign(group) {
  const sets = bgbSets(group);
  return sets.rest.concat(sets.odd).map((item) => item.key).join() + '|' + GROUP_BOARD.account + '|' + GROUP_BOARD.kind;
}
/** the laid lines a run will NOT add (the runner's own test, bulkWillPost): the confirm counts and totals only the others */
function bgbStays(keys) {
  return Object.fromEntries(keys.filter((key) => !bulkWillPost(bgbItem(key))).map((key) => [key, true]));
}
/** why the left lines stay: those the engine holds for a tax invoice (and where the owner says they hold one), then any held for another question */
function bgbStayWords(keys, stays) {
  const forInvoice = (key) => (bgbItem(key) || {}).needs === 'tax_invoice', left = keys.filter((key) => stays[key]), invoice = left.filter(forInvoice).length, other = left.filter((key) => !forInvoice(key)).length; /* sum-ok: how many picked lines stay, by reason: a count of lines on this page, no money and no figure the server answers */
  return [invoice ? bgbInvoiceWords(invoice, bgbBarStays(keys, stays)) : '', other ? txn('{count} line still has a question open and stays here.', '{count} lines still have a question open and stay here.', other, {}) : ''].filter(Boolean).join(' ');
}
/** will the bar "Answer many lines at once" still be drawn once these lines are added: only Needs you has it (never the Guessed tab), and only with two or more lines it can answer (bank-bulk.js bulkBarHtml) */
function bgbBarStays(keys, stays) {
  if (GROUP_BOARD.tab === 'guessed') return false;
  return bgbUnique(bulkNeedItems().concat(keys.map(bgbItem)).filter(Boolean)).filter(bulkEligible).filter((item) => stays[item.key] || keys.indexOf(item.key) < 0).length >= 2; /* sum-ok: how many lines the bar could still answer, a count of lines on this page, no money */
}
/** what happens to the lines that wait for a tax invoice; where the owner says they hold one is said only when that bar is on the page */
function bgbInvoiceWords(count, pointer) {
  if (!pointer) return txn('{count} line needs a tax invoice and stays here.', '{count} lines need a tax invoice and stay here.', count, {});
  return txn('{count} line needs a tax invoice and stays here. Say you hold it under "Answer many lines at once".', '{count} lines need a tax invoice and stay here. Say you hold them under "Answer many lines at once".', count, {});
}
const bgbNeedItems = () => (GROUP_BOARD.tab === 'guessed' ? GROUP_BOARD.guessedKeys.map((key) => bgbItem(key)).filter(Boolean) : bulkNeedItems()); /* the lines of the tab the board is on */
/** each line once (a laid line may still be listed on Needs you) */
const bgbUnique = (items) => [...new Map(items.map((item) => [item.key, item])).values()];
/** what keeps the run's progress on screen: the window's own, else the picked calendar's; 0 = neither */
function bgbRunTimer() {
  return GROUP_BOARD.win ? setInterval(bgwProgressPaint, 250) : GROUP_BOARD.pickedOnly ? setInterval(bwnLater, 500) : 0;
}
/** what a run has added is no longer unsaved work in the payments window */
const bgbTaken = (keys) => { if (typeof bwnSent === 'function') bwnSent(keys); };
/** the run after Yes: one runner, one post for both sets; the lines left for later are not in it. The calendar view stays open with its picks cleared, so what was left is read where it was picked */
async function bgbRun(keys) {
  BULK.keys = keys;
  BULK.held = false;
  if (GROUP_BOARD.win || GROUP_BOARD.wantWin) GROUP_BOARD.ran = keys; /* the window says how far the run is */
  const moving = bgbRunTimer();
  if (moving && GROUP_BOARD.win) queueMicrotask(bgwStart); /* at the run's first wait: by then it says it is on */
  try {
    await bulkRun(keys);
  } finally {
    if (moving) clearInterval(moving);
  }
  bgbTaken(keys);
  const stay = GROUP_BOARD.pickedOnly || (typeof bgcPicking === 'function' && bgcPicking(GROUP_BOARD));
  const pickedSince = Object.fromEntries(Object.keys(GROUP_BOARD.sel || {}).filter((picked) => keys.indexOf(picked) < 0).map((picked) => [picked, true])); /* the owner may go on picking while a run adds lines: those picks stay */
  Object.assign(GROUP_BOARD, stay ? { sel: pickedSince, odd: {}, move: 'none', dropped: 0 } : Object.assign({ open: '', odd: {}, move: 'none', sel: {}, seen: '', as: 'lines' }, BGB_NO_LIMITS));
  bgbFreshAnswer();
  bankStmtPaint();
}
if (typeof module !== 'undefined') module.exports = { bgbLoadTakes, bgbNoPersonalWords, bgbReviewWords, bgbPersonalOk, bgbOddAnswer, bgbToggle, bgbAnswer, bgbAccept, bgbRun, bgbBoardHtml, bgbWhyNot, bgbGuessWords, bgbOrdered, bgbSets, bgbLimit, bgbSortBy, bgbToolsHtml, bgbAcceptButton, GROUP_BOARD, bgbPick };
