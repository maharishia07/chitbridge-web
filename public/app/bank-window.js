/* app/bank-window.js — a payee's lines (or a guess's, or a week's) in the LARGE LEDGER WINDOW with a tick in front of each and one answer at the foot (switch word bankwin; the owner, 27 Dec 2026).
 * OWNS      bwnOn() · bwnRowHtml() (the board's row, the whole row pressable) · bwnOpen(key) · CBBankWindow (ticks, the answer, Accept, "Authorise and add" for held lines, ask me later) · BANK_WIN (what the person ticked)
 * CALLED BY bank-group-board.js (bgbRowHtml, bgbWindowButton, bgbBoardHtml → bwnLater); tests e2e/bank-window.test.cjs
 * FLOW      a row pressed ──▶ CBLedgerWindow.list(host) (the ONE window) ──▶ ticks ──▶ the board's answer and bgbAccept (the same confirm, run and post as before)
 * RULE      what is not shown is not accepted. A line held as suspicious (bank-group-window.js BGW_HOLDS) is never ticked for the person and goes only by "Authorise and add", never in the same post as the others.
 * ⭐ NOTHING IS CALCULATED OR POSTED HERE: flags, sums, entries and the post are the board's and the engines'.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (which lines the one answer is posted to)
 */
'use strict';
/* key = the open group ('' = shut); off = ordinary lines unticked by hand; held = held lines ticked by hand; holds = "I hold a tax invoice"; invoice = the lines the dry run would ask one for */
const BANK_WIN = { key: '', label: '', off: {}, held: {}, shown: [], holds: false, later: false, invoice: { sign: '', keys: {} }, reply: null, kept: '' };
/** the person's own choices in the window, as one text: lines unticked, held lines ticked, Ask me later chosen, the tax invoice tick */
const bwnChoices = (off, held, later, holds) => JSON.stringify([Object.keys(off).sort(), Object.keys(held).sort(), later, holds]);
/** did the person change something in the open window that no Accept or Ask me later has taken yet (kept = what is already taken) */
const bwnMoved = () => !!BANK_WIN.key && bwnChoices(BANK_WIN.off, BANK_WIN.held, BANK_WIN.later, BANK_WIN.holds) !== (BANK_WIN.kept || bwnChoices({}, {}, false, false));
/** after a run or Ask me later: lines no longer listed are done with, and what was left unticked was left on purpose; a ticked held line the run could not add stays unsaved */
function bwnSent(sent) {
  if (!BANK_WIN.key) return;
  const listed = new Set(bwnItems().map((item) => item.key));
  if (sent.every((key) => listed.has(key))) return; /* nothing went through: the choices are still unsaved */
  Object.keys(BANK_WIN.held).filter((key) => !listed.has(key)).forEach((key) => delete BANK_WIN.held[key]);
  BANK_WIN.kept = bwnChoices(BANK_WIN.off, {}, false, BANK_WIN.holds);
}
const bwnOn = () => typeof bookForm === 'function' && (bookForm('bankwin') || bookForm('bankflow')); /* the payee window is part of the flow */
/** the board's row under the switch: one pressable line, no button inside it; the lines that are no payee stand under One by one */
function bwnRowHtml(group, head, bar) {
  const press = group.key ? 'onclick="bwnOpen(this.dataset.group)"' : 'onclick="bwnSingle(true)"';
  return '<button data-cbsid="BKS014-C18" type="button" class="bgb-row bwn-row" data-testid="bank-group" data-group="' + bgbEsc(group.key) + '" ' + press + '><span class="grow">' + head + bar + '</span></button>';
}
/** Needs you lists the groups only; the single lines (money in among them) stand behind "One by one", and there is one press back */
const bwnListOnly = () => bwnOn() && !groupBoardNow().single && !(typeof bankRowNow === 'function' && bankRowNow().key);
function bwnSingle(on) {
  groupBoardNow().single = on;
  if (!on && typeof bankRowNow === 'function') bankRowNow().key = '';
  bankStmtPaint();
}
/** every door that says "Answer n lines" ends here: the payee list of THAT statement (the month pressed), never the one-line screen */
function bwnDoor(code, month) {
  if (typeof bankHomeShow === 'function' && typeof bankPageNow === 'function' && bankPageNow().view === 'lines') bankHomeShow();
  bankHubOpen(code, 'needs', month);
}
/** the statement of the month asked for, else the newest */
const bwnFileOf = (files, month) => (bwnOn() && month && files.filter((file) => String(file.period_to || '').slice(0, 7) === month)[0]) || files[0] || null;
/** the title button on the payee list counts the statement shown, not the account: the same count its "Needs you" tab says */
function bwnNext(account, next) {
  const shown = bwnOn() && bankHubNow().tab === 'needs' && next.tab === 'needs' ? bghCountOf(account, 'needs') : 0;
  return shown > 0 ? Object.assign({}, next, { month: bankHubNow().month, go: txf(shown === 1 ? 'Answer {n} line' : 'Answer {n} lines', { n: shown }), words: txf(shown === 1 ? '{n} line needs you' : '{n} lines need you', { n: shown }) }) : next;
}
/** which statement the list below is read from */
function bwnMonthHtml() {
  const account = typeof bhtAccount === 'function' ? bhtAccount() : null, file = account ? bhtNewestFile(account) : null;
  return file ? '<p class="pe-note" data-testid="bank-window-month">' + bgbEsc(txf('Statement {from} to {to}', { from: bkDate(file.period_from), to: bkDate(file.period_to) })) + '</p>' : '';
}
/** the row under the list: to the single lines, and from them back to the list by payee */
function bwnOneHtml(items) {
  const incoming = items.filter((item) => item.line.credit_minor > 0).length; /* sum-ok: a count of lines */
  const words = groupBoardNow().single ? tx('Show by payee') : txn('One by one: {count} line', 'One by one: {count} lines', items.length, {}) + (incoming ? ' · ' + txn('{count} of them money in', '{count} of them money in', incoming, {}) : '');
  return '<button data-cbsid="BKS014-C18" type="button" class="bgb-row bwn-row" data-testid="bank-window-one" data-single="' + !groupBoardNow().single + '" onclick="bwnSingle(this.dataset.single === \'true\')">' + bgbEsc(words) + '</button>';
}
/** the open group's lines that can still be answered, as the board reads them */
function bwnGroup() {
  const key = BANK_WIN.key;
  const listed = groupBoardNow().view === 'payee' ? bgwGroup(key) : bgbGroups(bgbNeedItems()).filter((one) => one.key === key)[0];
  return listed || { key, label: BANK_WIN.label, items: [], count: 0, total_minor: 0, guess: '' };
}
/** of those, the ones not set aside with Ask me later: the board does not count them, so the window does not tick or show them */
function bwnItems() {
  const account = typeof bhtAccount === 'function' ? bhtAccount() : null, later = account && typeof bghLater === 'function' ? bghLater(account) : new Set();
  return bwnGroup().items.map((item) => bgbItem(item.key) || item).filter((item) => bulkEligible(item) && !later.has(item.ref));
}
/** one line of the window's list, in the ledger window's own shape */
const bwnEntry = (item) => ({ key: item.key, day: bgcDayOf(item), minor: item.line.debit_minor, line: { date: bgcDayOf(item), what: String(item.line.narration || ''), party_name: '', ref: '' } });
/** every flag of the group's lines, read once for each drawing of the window */
const bwnFlags = () => BANK_WIN.all || (BANK_WIN.all = bgwFlags(bwnGroup()));
/** the public holidays of the years on screen, from the shop's one reader; {} where it is not on the page */
const bwnHolidays = () => BANK_WIN.days || (BANK_WIN.days = typeof bgcHolidays === 'function' ? bgcHolidays(bwnItems()) : {});
/** under a line, what is unusual about its timing (the holding reasons are said apart) and that its day is a public holiday */
function bwnMarksHtml(entry) {
  const usual = (bwnFlags()[entry.key] || []).filter((flag) => BGW_HOLDS.indexOf(flag.code) < 0).map(bgcFlagWords).join('; ');
  return (usual ? '<small class="lw-flag" data-testid="bank-window-flag">' + bgbEsc(usual) + '</small>' : '') +
    (bwnHolidays()[entry.day] ? '<small class="lw-flag" data-testid="bank-window-holiday">' + bgbEsc(tx('Public holiday')) + '</small>' : '');
}
/** the calendar's marks, through its own options: public holidays, flagged days, and the days whose lines are all ticked */
function bwnCalendar() {
  if (typeof bgcFlagDays !== 'function') return {};
  const lines = bwnItems(), held = bwnHeldMap(), ticked = (day) => lines.filter((item) => bgcDayOf(item) === day).every((item) => bwnTicked(item.key, held));
  return { multi: true, holidays: bwnHolidays(), flags: bgcFlagDays(lines, bwnFlags()), selected: [...new Set(lines.map(bgcDayOf))].filter(ticked) };
}
/** why each held line is held: { key: words }; flags are read over every money-out line of the statement */
function bwnHeldMap() {
  if (BANK_WIN.flagged) return BANK_WIN.flagged; /* read once for each drawing of the window */
  const group = bwnGroup(), flags = bwnFlags(), out = {};
  group.items.forEach((item) => {
    const reason = (flags[item.key] || []).filter((flag) => BGW_HOLDS.indexOf(flag.code) >= 0);
    if (reason.length) out[item.key] = reason.map(bgcFlagWords).join('; ');
  });
  BANK_WIN.flagged = out;
  return out;
}
const bwnTicked = (key, held) => (held[key] ? !!BANK_WIN.held[key] : !BANK_WIN.off[key]);
/** the lines ticked now, of those shown: the ordinary ones, and the held ones ticked by hand */
function bwnPicks() {
  const held = bwnHeldMap(), shown = BANK_WIN.shown.filter((key) => bgbItem(key) && bulkEligible(bgbItem(key)));
  return { plain: shown.filter((key) => !held[key] && bwnTicked(key, held)), held: shown.filter((key) => held[key] && bwnTicked(key, held)) };
}
/** a line ticked or not: an ordinary one is ticked unless the person says no, a held one only when the person says yes */
function bwnSet(key, on, held) {
  if (held[key]) { if (on) BANK_WIN.held[key] = true; else delete BANK_WIN.held[key]; } else if (on) delete BANK_WIN.off[key]; else BANK_WIN.off[key] = true;
}
/** a chart point ticks its one line; a calendar day ticks or unticks the day's ordinary lines shown */
function bwnPick(day, key) {
  if (bgbPosting()) return;
  const held = bwnHeldMap();
  if (key) return void bwnSet(key, !bwnTicked(key, held), held);
  const rows = BANK_WIN.shown.filter((one) => !held[one] && bgbItem(one) && bgcDayOf(bgbItem(one)) === day), all = rows.every((one) => bwnTicked(one, held));
  rows.forEach((one) => bwnSet(one, !all, held));
}
const bwnAct = (code, testid, extra, call, words) => '<button data-cbsid="' + code + '" type="button" class="bks-btn" data-testid="' + testid + '"' + extra + ' onclick="' + escJs(call) + '">' + bgbEsc(words) + '</button>';
function bwnRowOf(entry, seen) {
  const held = bwnHeldMap(), reason = typeof bulkLeft === 'function' ? bulkLeft()[entry.key] : '', on = bwnTicked(entry.key, held);
  const note = (held[entry.key] ? '<small class="lw-flag" data-testid="bank-window-held">' + bgbEsc(tx('Please look') + ': ' + held[entry.key]) + '</small>' : '') + (reason ? '<small class="lw-flag">' + bgbEsc(reason) + '</small>' : '') + bwnMarksHtml(entry);
  return '<label class="lw-row bwn-line' + (seen === entry.day ? ' seen' : '') + '" data-testid="bank-group-row" data-day="' + entry.day + '"><input data-cbsid="BKS014-C19" type="checkbox" data-testid="bank-group-line" data-key="' + bgbEsc(entry.key) + '"' + (on ? ' checked' : '') + (bgbPosting() ? ' disabled' : '') + ' onchange="CBBankWindow.tick(this.dataset.key,this.checked)"><span>' + bgbEsc(bgbListDay(entry.day)) + '</span><span class="lw-what">' + bgbEsc(entry.line.what) + '</span><span class="num">' + bgbEsc(bgbAmount(entry.minor)) + '</span>' + note + '</label>';
}
/** the headings, with the one tick for every ordinary line shown in front */
function bwnHeadingHtml(sort) {
  const held = bwnHeldMap(), plain = BANK_WIN.shown.filter((key) => !held[key]), all = plain.length && plain.every((key) => bwnTicked(key, held));
  const heads = typeof CBSortHeads !== 'undefined' ? CBSortHeads : null;
  const head = (words, first, second, marks) => (heads ? heads.button({ sort, first, second, firstMark: marks[0], secondMark: marks[1], words: tx(words), testid: 'bank-window-col-' + first, cbsid: 'BKS014-C36', cls: 'lw-col', press: 'data-what="sort" onclick="CBLedgerWindow.press(this.dataset)"' }) : '<span>' + bgbEsc(tx(words)) + '</span>');
  return '<div class="lw-cols bwn-cols"><input data-cbsid="BKS014-C35" type="checkbox" data-testid="bank-group-all" aria-label="' + bgbEsc(tx('Select all')) + '"' + (all ? ' checked' : '') + ' onchange="CBBankWindow.all(this.checked)">' + head('Date', 'date', 'newest', ['▲', '▼']) + head('Name', 'name', 'name-desc', ['▲', '▼']) + head('Amount', 'amount', 'smallest', ['▼', '▲']) + '</div>';
}
/** "I hold a tax invoice" is shown when the engine would ask for one: the answer is laid on the group, read, and taken back (once for each answer) */
function bwnAsksInvoice(items) {
  const account = groupBoardNow().account, kind = groupBoardNow().kind, sign = [account, kind, items.map((item) => item.key).join()].join('|');
  if (!account || !kind || account === 'drawings' || bgbPosting()) return {};
  if (BANK_WIN.invoice.sign !== sign) {
    const controller = bulkSheet().ctl, undo = controller.checkpoint(), keys = items.map((item) => item.key);
    controller.resolveMany(keys, { account, tax_kind: kind }, true);
    BANK_WIN.invoice = { sign, keys: Object.fromEntries(keys.filter((key) => (bgbItem(key) || {}).needs === 'tax_invoice').map((key) => [key, true])) };
    undo();
  }
  return BANK_WIN.invoice.keys;
}
/** What was it: the chart's accounts, owner drawings where the business takes them, and Ask me later on Needs you; the tax box only while the kind is not the account's own */
function bwnAnswerHtml(chart) {
  const picked = BANK_WIN.later ? 'later' : groupBoardNow().account, busy = bgbPosting() ? ' disabled' : '';
  const choices = bgbOptions(chart.expense, (one) => one.role, (one) => one.name, picked).replace(bgbEsc(tx('Choose')), bgbEsc(tx('What was it?'))) +
    (bgbPersonalOk(bgbTakes()) ? bgbOption('drawings', picked, bgbPersonalWords()) : '') + (groupBoardNow().tab === 'needs' ? bgbOption('later', picked, tx('Ask me later')) : '');
  const kind = !BANK_WIN.later && groupBoardNow().account && groupBoardNow().account !== 'drawings' && (!groupBoardNow().kind || groupBoardNow().kindBy === 'person');
  return '<select data-cbsid="BKS014-C14" data-testid="bank-group-account" aria-label="' + bgbEsc(tx('What was it?')) + '" onchange="CBBankWindow.account(this.value)"' + busy + '>' + choices + '</select>' +
    (kind ? ' <select data-cbsid="BKS014-C15" data-testid="bank-group-kind" aria-label="' + bgbEsc(tx('Tax kind')) + '" onchange="bgbAnswer(\'kind\',this.value)"' + busy + '>' + bgbOptions(chart.taxKinds, (one) => one.id, (one) => one.name, groupBoardNow().kind) + '</select>' : '');
}
/** why nothing can be added yet ('' when it can) */
function bwnWhyNot(picks) {
  if (!picks.plain.length && !picks.held.length) return bgbTickWords();
  if (BANK_WIN.later) return '';
  if (!groupBoardNow().account) return tx('Choose the account first.');
  return groupBoardNow().kind ? '' : bgbKindWords();
}
function bwnButtonsHtml(picks) {
  const off = bwnWhyNot(picks) || bgbPosting() ? ' disabled' : '';
  if (BANK_WIN.later) return bwnAct('BKS014-B31', 'bank-window-later', off, 'CBBankWindow.askLater()', txf('Ask me later {count}', { count: picks.plain.length + picks.held.length }));
  const held = picks.held.length ? bwnAct('BKS014-C16', 'bank-window-authorise', off, 'CBBankWindow.accept(true)', txf('Authorise and add {count}', { count: picks.held.length })) + ' ' : '';
  return held + '<button data-cbsid="BKS014-C16" type="button" class="bkp-pri" data-testid="bank-group-accept"' + (off || !picks.plain.length ? ' disabled' : '') + ' onclick="CBBankWindow.accept(false)">' + bgbEsc(txf('Accept {count}', { count: picks.plain.length })) + '</button>';
}
/** the window's foot: what is picked, the one answer and its buttons; with no line left, the words for done and Close */
function bwnFootHtml(shown, all) {
  /* this foot is painted by the ledger window: what is picked and the answer are held by the group's one leave guard (registered when the window opens)
     and Close asks in bwnMayClose. unsaved-covered-by: public/app/bank-group-board.js::bgbHoldLeave */
  const left = typeof bgbLeftHtml === 'function' ? bgbLeftHtml() : '', progress = bgwProgressHtml();
  if (!all.length) return '<div class="bgw-foot"><b data-testid="bank-group-done">' + bgbEsc(bgwDoneWords(bwnGroup())) + '</b>' + progress + left + bwnAct('CMP005', 'bank-group-back', '', 'CBLedgerWindow.close()', tx('Close')) + '</div>';
  const picks = bwnPicks(), items = bwnItems(), chosen = new Set(picks.plain.concat(picks.held)), asks = bwnAsksInvoice(items), reason = bwnWhyNot(picks);
  const sum = bgbSetFigures(items.filter((item) => chosen.has(item.key))).total;
  const words = txf('{n} of {all} picked · {total}', { n: chosen.size, all: all.length, total: bgbAmount(sum) });
  const invoice = [...chosen].filter((key) => asks[key]).length; /* sum-ok: a count of lines */
  const box = invoice && !BANK_WIN.later ? '<label class="bulk-held"><input data-cbsid="BKS014-C09" type="checkbox" data-testid="bank-window-invoice"' + (BANK_WIN.holds ? ' checked' : '') + ' onchange="CBBankWindow.holds(this.checked)"> ' + bgbEsc(txn('I hold a tax invoice for this line. Without one the tax is not claimed.', 'I hold a tax invoice for each of these {count} lines. Without one the tax is not claimed.', invoice, {})) + '</label>' : '';
  return '<div class="bgw-foot"><b class="bgw-sum" data-testid="bank-group-summary" aria-live="polite">' + bgbEsc(words) + '</b>' + progress + (typeof bulkQuestionHtml === 'function' ? bulkQuestionHtml() : '') + left + box +
    '<div class="bgw-answer">' + bwnAnswerHtml(bulkChart()) + (reason ? ' <small class="bd-why" role="status" data-testid="bank-group-why">' + bgbEsc(reason) + '</small> ' : ' ') + bwnButtonsHtml(picks) + '</div></div>';
}
/** the lines on screen; a line a filter or the pulled line hides is not in them, so it is not accepted */
function bwnShown(entries) {
  BANK_WIN.flagged = BANK_WIN.all = BANK_WIN.days = null;
  BANK_WIN.shown = entries.map((entry) => entry.key);
}
/** the lines picked go to the board's one Accept (the same confirm, run and post); held ones by themselves, with "Authorise and add?" */
function bwnAccept(authorise) {
  const picks = bwnPicks(), keys = authorise ? picks.held : picks.plain;
  if (!keys.length || bwnWhyNot(picks) || bgbPosting()) return;
  Object.assign(groupBoardNow(), { open: BANK_WIN.key, wantWin: BANK_WIN.key, as: 'calendar', odd: {}, move: 'none', over: '', limit: '', authorise, pickedOnly: true, holds: BANK_WIN.holds, sel: Object.fromEntries(keys.map((key) => [key, true])) });
  bgbAccept(BANK_WIN.key);
}
/** Ask me later, for the ticked lines, through the one writer (bank-guess-tiers.js bgtLaterToggle): nothing is posted or answered */
function bwnAskLater() {
  const picks = bwnPicks(), account = bhtAccount();
  if (!account || bgbPosting()) return;
  picks.plain.concat(picks.held).forEach((key) => bgtLaterToggle(window.localStorage, bghPlace(account), bgbItem(key).ref));
  BANK_WIN.later = false;
  bwnSent(picks.plain.concat(picks.held));
  bankStmtPaint();
  bwnRepaint();
}
function bwnAccount(value) {
  BANK_WIN.later = value === 'later';
  if (BANK_WIN.later) return void CBLedgerWindow.repaint();
  bgbAnswer('account', value);
  if (value === 'drawings') { Object.assign(groupBoardNow(), { kind: 'drawings', kindBy: 'account' }); bankStmtPaint(); }
}
/** not while lines are being added; an answer chosen and not yet accepted is asked about first */
function bwnMayClose(close) {
  if (bgbPosting()) return false;
  if (!BANK_WIN.leaving && bgbMoved() && typeof CBUnsaved !== 'undefined' && CBUnsaved.leave) {
    CBUnsaved.leave(() => { BANK_WIN.leaving = true; close(); }, () => {});
    return false;
  }
  return true;
}
function bwnClosed() {
  const key = BANK_WIN.key;
  Object.assign(BANK_WIN, { key: '', leaving: false, reply: null });
  Object.assign(groupBoardNow(), { open: '', wantWin: '', sel: {}, ran: [], authorise: false, pickedOnly: false, holds: false });
  bgbFreshAnswer();
  bankStmtPaint();
  const row = [...document.querySelectorAll('.bwn-row')].find((one) => one.dataset.group === key);
  if (row) row.focus({ preventScroll: true });
}
/** the window's lines as they stand, drawn again (after a board paint) */
function bwnRepaint() {
  if (!BANK_WIN.key || !BANK_WIN.reply) return;
  BANK_WIN.reply.entries = bwnItems().map(bwnEntry);
  CBLedgerWindow.repaint();
}
const bwnLater = () => { if (BANK_WIN.key && typeof queueMicrotask === 'function') queueMicrotask(bwnRepaint); };
/** what the window asks of this list (books-ledger-window.js list) */
const bwnHost = (title, whose) => ({ title, whose, calendar: bwnCalendar, note: () => (typeof bgcNoStateNote === 'function' ? bgcNoStateNote() : ''), held: (key) => !!bwnHeldMap()[key], on: (key) => bwnTicked(key, bwnHeldMap()), rowHtml: (entry, dup, seen) => bwnRowOf(entry, seen), headingHtml: bwnHeadingHtml, footHtml: bwnFootHtml, shown: bwnShown, pick: bwnPick, mayClose: bwnMayClose, closed: bwnClosed });
/** the ledger window's file, loaded with the first press (it loads its own further parts) */
function bwnWindow() {
  if (window.CBLedgerWindow) return Promise.resolve();
  return new Promise((done, failed) => {
    const node = document.createElement('script');
    node.src = '/app/books-ledger-window.js?v=' + (typeof CB_BUILD !== 'undefined' ? CB_BUILD : '');
    node.onload = () => done();
    node.onerror = () => failed(new Error('window not loaded'));
    document.head.appendChild(node);
  });
}
/** a row pressed: the window opens on that group's lines, every ordinary one ticked */
async function bwnOpen(key) {
  Object.assign(BANK_WIN, { key, label: key, flagged: null, all: null, days: null, off: {}, held: {}, shown: [], holds: false, later: false, leaving: false, invoice: { sign: '', keys: {} }, kept: '' });
  Object.assign(groupBoardNow(), { open: key, wantWin: key, as: 'calendar', odd: {}, move: 'none', sel: {}, ran: [], over: '', limit: '', authorise: false, holds: false });
  try {
    await bwnWindow();
    if (typeof bgcDrawReady === 'function') bgcDrawReady();
    const group = bwnGroup(), account = bhtAccount() || {};
    BANK_WIN.label = typeof bgbRowLabel === 'function' ? bgbRowLabel(group, bulkChart(), bgbGuessWords(group, bulkChart())) : group.label;
    const entries = bwnItems().map(bwnEntry), days = entries.map((entry) => entry.day).sort();
    bwnShown(entries);
    BANK_WIN.reply = { entries, account: {} };
    bgbFreshAnswer();
    if (typeof bgbHoldLeave === 'function') bgbHoldLeave(); /* the one leave guard of a group's answer (bank-group-board.js), also when the group is open as this window */
    await CBLedgerWindow.list({ host: bwnHost(BANK_WIN.label, [account.name, bgbCur()].filter(Boolean).join(' · ')), reply: BANK_WIN.reply, currency: bgbCur(), from: days[0], to: days[days.length - 1] });
  } catch (failure) {
    bkQuiet('bank-window', failure);
    toast(tx('The window did not open. Try again.'));
    BANK_WIN.key = '';
  }
}
const CBBankWindow = {
  tick: (key, on) => { if (!bgbPosting()) { bwnSet(key, on, bwnHeldMap()); CBLedgerWindow.repaint(); } },
  all: (on) => { const held = bwnHeldMap(); if (!bgbPosting()) { BANK_WIN.shown.filter((key) => !held[key]).forEach((key) => bwnSet(key, on, held)); CBLedgerWindow.repaint(); } },
  holds: (on) => { BANK_WIN.holds = on; CBLedgerWindow.repaint(); },
  account: bwnAccount, accept: bwnAccept, askLater: bwnAskLater,
};
if (typeof window !== 'undefined') window.CBBankWindow = CBBankWindow;
if (typeof module !== 'undefined') module.exports = { BANK_WIN, bwnNext, bwnDoor, bwnFileOf, bwnOn, bwnListOnly, bwnOneHtml, bwnRowHtml, bwnPicks, bwnSet, bwnPick, bwnShown, bwnWhyNot, bwnAccept };
