/* cap-bank-home.js — the BANK HOME and the way back to it (l16, W15-84; the owner 16 Nov: "you always need to land on one page when you press the bank").
 * OWNS      the page the menu's Bank always opens on (the Statements box: the sign-off lines, what is owed, the chart of cap-bank-chart.js) · the trail "← Bank" (the band names the account and period) over a statement's lines and its Back · the #bank/<account>/<YYYY-MM> entry the browser's Back and Forward walk · bankHomeSaid() (the words of a failed sign-off read).
 * ACC-459 (the owner 6 Dec, FROZEN): the twelve month cards, the grid of ✓ ● cells, its six-symbol key, the ‹ FY › stepper and All years are gone; ONE figure + ONE month-end balance chart replace them (cap-bank-chart.js). 16 Dec 2026 (bank flow slice 1, the owner approved the mock): the figure now sits INSIDE a card per account (bank-hub-card.js: name, that same figure block, ONE next action, a strip of month words); the ONE chart stays below, unchanged; no grid or key returns. A month opens its statement from the chart (#bank/<account>/<YYYY-MM>); Re-open stays on the account's sign-off line.
 * CALLED BY cap-bank.js (bankView lands here; bankPaint → bankHomeEnter when lines show) and cap-bank-statements.js (bankStmtPaint draws the home; Read → bankStmtReadFile). Loaded after cap-bank-statements.js by public/accounts.html.
 * FLOW      menu Bank → bankView → BANK_PAGE.view = 'home' → bankStmtMount (GET /bank/statement-files) + bankHomeSigned (GET /bank/log per account: the sign-offs) → a month pressed on the chart → the kept file into the ONE reader → bankPaint → bankHomeEnter (view 'lines', pushState #bank/<code>/<month>) → Back = history.back() → popstate → bankHomeShow.
 * ⭐ ONE LANDING: the device's last statement never decides the landing page (cap-bank.js no longer restores it on open); it may still be picked when the account is changed on the plain picker.
 * ⭐ NO NEW READ AND NO MONEY: a month is signed only when GET /bank/log (the page's own sign-off record) lists a statement signed for that account whose period ends in it; kept and not signed is "Sign off". When the log cannot be read the state says "kept", never signed.
 * IDS       BKS014-B46 (Back to the Bank home) · BKS014-B65 (the chooser: which kept statement of a month) · BKS014-B66 (Re-open a month's sign-off). RETIRED by ACC-459 (the register rows are retired in the docs PR): B44 (Add statement in a missing month) · B47 (a month cell) · B48 (Continue) · B49/B50 (year steps) · B51 (All years) · B52 (and n more) · B53 (a year row of All years).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
const BANK_HOME = { signed: {}, known: false, blind: false, said: '', noPush: false, deepDone: false };
window.BKH = BANK_HOME; /* the name accounts.html and cap-bank-statements.js read */
/** the words of the sign-off read that failed, '' when it was read: another file asks here, not the state itself */
const bankHomeSaid = () => BANK_HOME.said;
const bkhE = (text) => (typeof bkbE === 'function' ? bkbE(text) : String(text));
/** 'September 2026' for '2026-09', in the reader's language (a date helper, no money) */
function bkhMonthLong(month) {
  try { return CBShopTime.day(month, { month: 'long', year: 'numeric' }); } catch (_) { return month; /* no shop clock on the page: the YYYY-MM itself */ }
}
/** FW3-02 (e): a statement is named by its own days, "20 Oct 2026 – 18 Nov 2026": the ONE name the hub's rows, the Kept line and the sign-off offer all say (the name a file was uploaded under is never its name) */
const bkhStatementName = (from, to) => (from === to ? bkDate(from) : bkDate(from) + ' – ' + bkDate(to)); /* FW5-05: a one-day file is that day, never "18 Dec 2026 – 18 Dec 2026" */
const bkhAccountById = (id) => ((BKST.data && BKST.data.accounts) || []).filter((item) => item.account_id === id)[0] || null;
const bkhAccountByCode = (code) => ((BKST.data && BKST.data.accounts) || []).filter((item) => String(item.code) === String(code))[0] || null;
const bkhCellOf = (account, month) => BKST.data.cells.filter((item) => item.account_id === account.account_id && item.month === month)[0];
/** the days the sign-offs are asked for: from the first day of the oldest year the stepper reaches (the shown year when the pack gives no years to keep) to the last day of this year's end */
function bkhSignedRange() {
  if (BKST.fy === null) return {};
  const years = bkhRetention(),
    start = bkhStartMonth(),
    oldest = years ? BKST.cur - (years - 1) : BKST.fy,
    end = bkhFyEnd(BKST.cur);
  return { from: oldest + '-' + bkhPad(start) + '-01', to: end + '-' + bkhPad(new Date(Date.UTC(Number(end.slice(0, 4)), Number(end.slice(5, 7)), 0)).getUTCDate()) };
}
/** the sign-offs of every account the box lists: the same GET /bank/log the lines view reads; one that fails leaves the whole answer unknown (cells say Kept) */
async function bankHomeSigned() {
  const accounts = (BKST.data && BKST.data.accounts) || [],
    next = {};
  let known = true,
    said = '',
    blind = false;
  await Promise.all(
    accounts.map(async (account) => {
      try {
        const log = await api('booksBankLog', { query: Object.assign({ account: String(account.code), marks_limit: 0 }, bkhSignedRange()), fresh: true }); /* only the sign-offs, of the years on show: no marks, never the whole record */
        next[account.account_id] = (log && log.statements) || [];
      } catch (failure) {
        known = false;
        said = cbRefusalSaid(failure, bksWhy(failure) || tx('Could not read the sign-offs.'));
        if (bksCostBlind(failure)) blind = true; /* said once on the Bank home (cap-bank-statements.js bkstSummary), never a silent "Kept" */
      }
    })
  );
  BANK_HOME.signed = next;
  BANK_HOME.known = known && accounts.length > 0;
  BANK_HOME.blind = blind;
  BANK_HOME.said = said; /* the failed read's own words (bkstSummary says them; the code rides on the line) */
}
/* ── the financial year: one year on screen (W15-100). Its first month and its name are the shop's own (the country pack through bkYearStart and bkFyName); how far back the stepper reaches is the pack's record-keeping years ── */
const bkhPad = (n) => (n < 10 ? '0' : '') + n;
const bkhStartMonth = () => bkYearStart(); /* ACC-468: the one year helper (cap-books.js), no silent fallback of our own */
/** this month, by the SHOP's day: the api's own (GET /bank/statement-files today, the shop clock); the page's bkToday only before the first answer */
const bkhThisMonth = () => String((typeof BKST !== 'undefined' && BKST.data && BKST.data.today) || (typeof bkToday === 'function' ? bkToday() : new Date().toISOString())).slice(0, 7);
/** the year (its first calendar year) holding a month 'YYYY-MM' */
const bkhFyOf = (month) => (Number(month.slice(5, 7)) >= bkhStartMonth() ? Number(month.slice(0, 4)) : Number(month.slice(0, 4)) - 1);
/** the last month of a year: its 12 months end here */
const bkhFyEnd = (fy) => (bkhStartMonth() === 1 ? fy + '-12' : fy + 1 + '-' + bkhPad(bkhStartMonth() - 1));
const bkhFyLabel = (fy) => tx('FY') + ' ' + (typeof bkFyName === 'function' ? bkFyName(fy) : String(fy));
/** the years the pack says to keep records for; 0 when it says nothing (then the stepper follows the data, no number is made up) */
function bkhRetention() {
  const pack = typeof shopReg === 'function' ? shopReg() : null,
    years = Number(pack && pack.retentionYears);
  return years > 0 ? Math.floor(years) : 0;
}
/** is there a signed-off statement (the reconciliation record) for this account and month: the SAME record the practice list's Bank column reads */
/** a sign-off covers every month from its period_from to its period_to (a year signed in one go is twelve months signed, not one); a record with no period_from covers its own end month only */
const bkhCovers = (item, month) => String(item.period_from || item.period_to || '').slice(0, 7) <= month && month <= String(item.period_to || '').slice(0, 7);
/** a sign-off just made joins the account's signed list at once (newest first), the log's own shape; the next read of GET /bank/log replaces the list */
const bkhSignedAdd = (account, statement) => { BANK_HOME.signed[account.account_id] = [statement].concat(BANK_HOME.signed[account.account_id] || []); };
/** a day text as a UTC moment */
const bkhDayMs = (text) => Date.parse(String(text).slice(0, 10) + 'T00:00:00Z');
/** the days a sign-off covers as moments { from, to }; a period without a start covers its end day only */
const bkhSpanOf = (item) => ({ from: bkhDayMs(item.period_from || item.period_to), to: bkhDayMs(item.period_to) });
/** the bank itself says nothing lies between two signed statements: the later one opens on the exact figure the one before closed on (not zero, same currency). Source: the api's run rule, lib/bank-rec-log.js RUN_GAP_AT (FW4-03) */
const bkhSameBalance = (before, item) => !!before && before.closing_bank_minor != null && item.opening_minor != null && Number(item.opening_minor) !== 0 && Number(item.opening_minor) === Number(before.closing_bank_minor) && (before.currency || null) === (item.currency || null); /* sum-ok: two figures the server sent are compared, nothing is added */
/** ⭐ HOW FAR the account's sign-offs TOGETHER reach from a day, without a gap: the first day (a UTC moment) they do not reach. bridged = also pass the days bkhSameBalance says hold nothing */
function bkhReach(account, from, bridged, file) {
  const rows = (BANK_HOME.signed[account.account_id] || []).filter((item) => bkhSignsFile(item, file)).sort((x, y) => String(x.period_to).localeCompare(String(y.period_to)) || Number(x.seq) - Number(y.seq));
  let next = from;
  rows.map((item, index) => ({ item, before: rows[index - 1], span: bkhSpanOf(item) })).sort((x, y) => x.span.from - y.span.from).forEach(({ item, before, span }) => {
    const joins = span.from <= next || (bridged && bkhSameBalance(before, item) && bkhDayMs(before.period_to) + 86400000 === next); /* sum-ok: days, not money */
    if (joins && span.to >= next) next = span.to + 86400000;
  });
  return next;
}
/** FW3-02 (Fable walk 22 Dec): the days of one kept file are covered by the account's sign-offs TOGETHER (a union with no gap, so a statement signed month by month still counts). Never bridged: days no sign-off covers are not a signed file */
const bkhDaysCovered = (account, from, to, file) => bkhReach(account, bkhDayMs(from), false, file) > bkhDayMs(to);
/** ⭐ THE ONE RULE OF "does this sign-off reach that kept statement" (Athi 1 Jan 2027): signed belongs to the statement that was signed, never to a span of days, so one kept AFTER the sign-off was made is open */
const bkhStampMs = (text) => Date.parse(String(text || '').replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')); /* the server writes a time as the database's text or as ISO; one that cannot be read compares false: signed, as before */
const bkhSignsFile = (signoff, file) => !(file && bkhStampMs(signoff.at) < bkhStampMs(file.added_at)) || !!(file.hash && signoff.file_hash === file.hash); /* a sign-off holding the file's own fingerprint always reaches it */
/** ⭐ THE ONE READER OF "is this statement signed": a KEPT file of the account, by its own days (never by a month name) */
const bkhFileSigned = (account, file) => bkhDaysCovered(account, file.period_from, file.period_to, file);
/** signed belongs to what was signed: the statement on the page was kept no later than the sign-off (cap-bank-home's one rule) */
const bankStoreSigns = (item) => {
  const shown = typeof BKST !== 'undefined' && BKST.data && typeof BANK_PAGE !== 'undefined' ? bkhKept(BKST.data).filter((file) => file.id === BANK_PAGE.fileId)[0] : null;
  const hash = bankStoreState.view && bankStoreState.view.file && bankStoreState.view.file.hash;
  return typeof bkhSignsFile !== 'function' || bkhSignsFile(item, shown && Object.assign({ hash }, shown));
};
/** a sign-off of the account covers the month (the record's own word, by days) */
const bkhMonthCovered = (account, month) => (BANK_HOME.signed[account.account_id] || []).some((item) => bkhCovers(item, month));
/**
 * ⭐ THE ONE READER OF "all kept statements": every figure, count, "No statement" and Sign off hold of the Bank page asks here, never `data.files`, which is ONE page of the list (newest 25, or a search's matches).
 * OWNS      the choice between the server's `kept` (every file of the shown months and older unsigned ones) and, from a server that sends none, `files`.
 * CALLED BY bank-flow.js · bank-flow-views.js · bank-hub-card.js · bank-hub-tabs.js · bank-guess-tabs.js · bank-overlap.js · cap-bank-chart.js · cap-bank-home.js · cap-bank-statements.js. The paged list alone reads `files`.
 *           A reader in another file asks `typeof bkhKept === 'function'` first, as for this file's other words: a check loads one reader without this file; the page always has it.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * RISK      bank figures and the Sign off hold: a reader that takes `files` is wrong from the 26th statement (guard: tests/bank-kept-files.test.cjs)
 */
const bkhKept = (data) => (data && (data.kept || data.files)) || [];
/** the kept files the month's cell names: { ids, files } or null when the month holds none (signed, no file) */
function bkhFilesOfMonth(account, month) {
  const cell = BKST && BKST.data && BKST.data.cells ? bkhCellOf(account, month) : null;
  if (!cell || cell.missing || !(cell.file_ids || []).length) return null;
  return { ids: cell.file_ids, files: bkhKept(BKST.data).filter((file) => cell.file_ids.indexOf(file.id) >= 0) };
}
/** FW3-02 (b): what the month's Sign off offer names: the days of the ONE unsigned statement kept for the month; '' when there is none or more than one (then the month's own name stands) */
function bkhOfferName(account, month) {
  const kept = bkhFilesOfMonth(account, month), open = kept ? kept.files.filter((file) => !bkhFileSigned(account, file)) : [];
  return open.length === 1 ? bkhStatementName(open[0].period_from, open[0].period_to) : '';
}
/** a month is signed when a sign-off covers it AND every kept file of the account that touches it is signed; a file the page cannot resolve reads NOT signed (never the other way); a month with no kept file keeps the record's own word */
function bkhSignedIn(account, month) {
  if (!bkhMonthCovered(account, month)) return false;
  const kept = bkhFilesOfMonth(account, month);
  return !kept || (kept.files.length === kept.ids.length && kept.files.every((file) => bkhFileSigned(account, file)));
}
/** the last day a month is signed to, when that is before the month's end; '' when it is signed to its end, or no sign-off covers it (the question Period end asks: "signed off to") */
function bkhSignedShort(account, month) {
  const starts = (BANK_HOME.signed[account.account_id] || []).filter((item) => bkhCovers(item, month)).map((item) => bkhSpanOf(item).from);
  if (!starts.length) return '';
  const next = bkhReach(account, Math.max(bkhDayMs(month + '-01'), Math.min(...starts)), true);
  return next > Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0) ? '' : new Date(next - 86400000).toISOString().slice(0, 10);
}
/** the words for a signed month, for every place that says it: the place's own word, or "Signed off to {day}" */
function bkhSignedSaid(account, month, whole) {
  const to = bkhSignedShort(account, month);
  return to ? txf('Signed off to {day}', { day: bkDate(to) }) : whole;
}
/** a kept file that is the PREVIOUS statement of an account for a day: it ends before it, has a closing, no sign-off covers it, and no signed row ends the same day (the engine would meet two rows of one end) */
const bkhIsPreviousKept = (account, file, before, signedEnds) => file.account_id === account.account_id && file.closing_minor != null && file.period_to < before && signedEnds.indexOf(String(file.period_to)) < 0 && !bkhFileSigned(account, file);
/** the account's kept files that no sign-off covers and that END before a day, shaped as the log rows the engine's check reads (a closing the api did not send is skipped: cannot tell) */
function bkhKeptAsPrevious(account, before) {
  const signedEnds = (BANK_HOME.signed[account.account_id] || []).map((item) => String(item.period_to));
  return (before && typeof BKST !== 'undefined' && BKST ? bkhKept(BKST.data) : []).filter((file) => bkhIsPreviousKept(account, file, before, signedEnds))
    .map((file) => ({ period_from: file.period_from, period_to: file.period_to, closing_bank_minor: file.closing_minor, currency: file.currency, made_by: file.by_name || null, made_at: file.added_at || null, kept: true }));
}
/** the log rows the engine's check reads for an account (by its code): the signed ones given, plus the previous statement that is only KEPT (FW3-02), one door for the Add page and the sheet */
const bkhWithKept = (code, rows, before) => rows.concat(bkhAccountByCode(code) ? bkhKeptAsPrevious(bkhAccountByCode(code), before) : []);
/** ⭐ THE ONE ORDER OF SIGN-OFFS, the api's (lib/bank-rec-log LATEST_SQL: the one signed to the LATEST PERIOD END, a later re-sign of the same end winning: period_to DESC, seq DESC; never the last one MADE).
 *  Cold walk 29 Nov, finding 1: the month cells sorted by when a sign-off was made, so October read a later Oct-only sign-off (A$75, before the rule) over the Oct–28 Nov statement that ties the
 *  bank to the books, and the grid said "Oct: A$75.00 unexplained" while the api, Home and the practice list said nothing is unexplained. A later statement that ties clears the earlier difference. */
const bkhSignOffOrder = (a, b) => String(b.period_to || '').localeCompare(String(a.period_to || '')) || Number(b.seq) - Number(a.seq);
/** the sign-off that answers for a month: of those covering it, the first in THE ONE ORDER; null when none covers it */
const bkhNewestCovering = (account, month) => (BANK_HOME.signed[account.account_id] || []).filter((item) => bkhCovers(item, month)).sort(bkhSignOffOrder)[0] || null;
/** FABLE-1130C-01: the cell of a sign-off a later statement overtook: the later file is named, no figure */
const bkhLaterCell = (row) => ({ minor: null, currency: row.currency, why: 'contradicted', later: row.later_statement || null });
/** RW2-02 (SUPERSEDED for new sign-offs by RULEQ-4, 29 Nov: the api now refuses a sign-off with a difference; this reads the OLD records already stored with one): a month signed off WITH a difference still counts as signed (the rw1fin decision) but never reads clean: the newest sign-off covering the month, when it carries an unexplained remainder, { minor, currency }; else null. The api's difference_minor as carried, never recomputed. */
function bkhUnexplainedIn(account, month) {
  const newest = bkhNewestCovering(account, month);
  if (!newest) return null;
  /* BANKGRID1: the api lays the ONE status on every sign-off row (lib/bank-status statusOfRow: carried difference first, then the books moved since the sign-off). The cell reads it: books_moved is not reconciled either. A row from an older api (no status) falls back to its carried difference. */
  const carried = Math.abs(Number(newest.difference_minor || 0));
  if (newest.why === 'contradicted') return bkhLaterCell(newest);
  const own = newest.why === 'unexplained' || newest.why === 'books_moved';
  const minor = newest.status === undefined ? carried : own ? Number(newest.apart_now_minor || 0) : 0;
  return minor ? { minor, currency: newest.currency, why: own ? newest.why : 'unexplained', legacy: newest.legacy_difference_minor != null, legacy_minor: newest.legacy_difference_minor } : null;
}
/** R7-09: the newest sign-off covering the month was overtaken (an entry dated in it was made after it was signed: the api's `overtaken`), so its figures are as they were, not as they are */
function bkhOvertakenIn(account, month) {
  const newest = bkhNewestCovering(account, month);
  return !!(newest && newest.overtaken);
}
/** a sign-off stored with a difference (made before rule 4, 29 Nov 2026), the api carries the fact (`legacy_difference_minor`), this says it in the shop's money format, never hidden: "Signed with a difference of A$75.00 (before the rule)" */
/** the newest LIVE sign-off of an account (latest period end, then the latest made): the only one the api lets be re-opened (409 BANK_SIGNOFF_NOT_LATEST otherwise) */
const bkhNewestSignOff = (account) => (BANK_HOME.signed[account.account_id] || []).slice().sort(bkhSignOffOrder)[0] || null;
/** who is offered Re-open: the owner and the shop's own accountant or bookkeeper (the api's bankWriter, which stays the authority); never the auditor, never an adviser firm (that door is out) */
const bkhMayReopen = () => bankHomeMayAdd() && !(typeof bkbActing === 'function' && bkbActing());
/** the Re-open press on the month the newest sign-off ends in (BKS014-B66); '' for everyone else */
function bkhReopenHtml(account, month, key) {
  const newest = bkhNewestSignOff(account);
  if (!bkhMayReopen() || !newest || String(newest.period_to).slice(0, 7) !== month) return '';
  return ' <button data-cbsid="BKS014-B66" type="button" class="bks-link bkh-reopen" data-testid="bank-home-reopen-' + key + '" data-acct="' + bkhE(account.account_id) + '" data-seq="' + bkhE(String(newest.seq)) + '" data-month="' + bkhE(month) + '" title="' + bkhE(tx('Undo this sign-off. Needs a reason.')) + '" onclick="bankHomeReopen(this)">' + bkhE(tx('Re-open')) + '</button>';
}
/** Re-open pressed: the ONE reason dialog (bkReasonDialog) with the caution, then POST /bank/statements/:seq/reopen; the grid is read again, so the month shows not signed */
function bankHomeReopen(btn) {
  const account = bkhAccountById(btn.getAttribute('data-acct')),
    signoffSeq = btn.getAttribute('data-seq'),
    month = btn.getAttribute('data-month');
  if (!account || !signoffSeq || typeof bkReasonDialog !== 'function') return;
  bkReasonDialog({
    title: txf('Re-open {m}?', { m: bkhMonthLong(month) }),
    ask: 'Why re-open this month?',
    hint: 'Needed to correct this month',
    yes: 'Re-open sign-off',
    caution: tx('The month is not signed off until you sign it again. The old sign-off and your reason stay in the history. A month with a difference cannot be signed again with that difference.'),
    /** open the signed month again with the reason, then draw what changed */
    go: (reason) => bkOnce('bank-reopen-' + signoffSeq, btn, async () => {
      try {
        await api('booksBankReopen', { params: { seq: signoffSeq }, body: { account: String(account.code), reason } });
        await bankHomeSigned();
        if (typeof bankStoreState !== 'undefined' && bankStoreState.view) BANK_PAGE.rec = await bankStoreLoad(bankStoreState.view); /* step 4 says "signed" from the month's own record: read it again too */
        bankStmtPaint();
        if (typeof bnoAgain === 'function') bnoAgain(); /* the one-screen page: Sign off is back, the signed line gone */
        const done = txf('{m} is open again. Reason kept.', { m: bkhMonthLong(month) });
        if (!document.getElementById || document.getElementById('bks_out')) peOk('bks_out', bkhE(done));
        else toast(done);
      } catch (failure) {
        if (!document.getElementById || document.getElementById('bks_out')) peBad('bks_out', failure);
        else toast(cbRefusalSaid(failure, bkWhy(failure)));
      }
    })
  });
}
const bkhLegacyWords = (un) => txf('Signed with a difference of {a} (before the rule)', { a: bkMoney(un.legacy_minor, un.currency) });
/** the words of that remainder, the Bank page's own: "A$354.32 unexplained" */
const bkhUnexplainedWords = (un) => (un.legacy ? bkhLegacyWords(un) : un.why === 'contradicted' ? CBBankTbLine.laterWords(txf, un.later) : un.why === 'books_moved' ? txf('Books changed since the sign-off: {a} apart from the statement', { a: bkMoney(un.minor, un.currency) }) : txf('{a} unexplained', { a: bkMoney(un.minor, un.currency) }));
const bkhBooksStartDay = () => (BKST.data && BKST.data.books_start ? String(BKST.data.books_start).slice(0, 10) : null); /* MSC-028: the ONE reader of the day the books start on the Bank side (the api's books_start), null = not known */
const bkhBeforeBooks = (month) => !!bkhBooksStartDay() && String(month) < bkhBooksStartDay().slice(0, 7); /* PATTERN-A (W-15): a month that ended before the day the books start (the api's books_start) is "before your books": never a statement or a sign-off to do */
/** FW4-02: a month before the account's own first day (the api's accounts[].starts_on: its first entry or kept statement, else the day an owner-added ledger was made): the hub never asks for a statement from before the account existed. null / no day sent = ask from the books' start as before */
const bkhBeforeAccount = (account, month) => !!(account && account.starts_on) && String(month) < String(account.starts_on).slice(0, 7);
/** FW2-08 (walk 27 Nov): a ledger the chart gives another payment role (card or UPI settlements: a clearing channel, api lib/cash-roles TRANSIT) is not a bank account; a user's own bank ledger has role 'bank' or none */
/** the Bank page's own state, for a page of the Bank that is not part of its files */
const bkhPage = () => BANK_PAGE;
const bkhClearingLedger = (account) => ((typeof BANK_PAGE !== 'undefined' && BANK_PAGE.accts) || []).some((row) => String(row.code) === String(account.code) && !!row.role && row.role !== 'bank');
/** a clearing ledger is ASKED for no statement until one is kept or signed for it; from then on its gaps count like a bank's */
const bkhNotAsked = (account) => bkhClearingLedger(account) && !((BKST.data && BKST.data.cells) || []).some((cell) => cell.account_id === account.account_id && !cell.missing) && !(BANK_HOME.signed[account.account_id] || []).length;
/** a month with no statement: before the books · a clearing ledger's month, never asked (FW2-08) · else by the calendar (the month in progress is not due yet: never Missing) */
function bkhGapOf(account, month) {
  if (bkhBeforeBooks(month) || bkhBeforeAccount(account, month)) return 'before';
  return bkhNotAsked(account) ? 'not_asked' : bkhGapState(month);
}
/** a month with no file, by the calendar: not begun, running, or past and missing */
function bkhGapState(month) {
  const now = bkhThisMonth();
  return month > now ? 'future' : month === now ? 'current' : 'missing';
}
/** 'before' (a month before the books start) · 'missing' · 'signed' · 'open' (kept, lines to do) · 'unfiled' (signed off, but no file kept: the record is shown, never "Missing") · 'kept' (the sign-off record could not be read) · 'future' (a month not begun) · 'current' (the month in progress: not due yet, never "missing") */
function bankHomeState(account, month, cell) {
  const gap = !cell || cell.missing;
  if (gap && BANK_HOME.known && bkhSignedIn(account, month)) return 'unfiled'; /* l16 fable2 R2-2: the practice row says "unexplained to 31 Oct" from these sign-offs; the Bank page shows them too */
  if (gap) return bkhGapOf(account, month);
  if (!BANK_HOME.known) return 'kept';
  return bkhSignedIn(account, month) ? 'signed' : 'open';
}
/** the count of each state over some accounts and an answer's months: { signed, open, kept, missing } */
function bkhTally(data, accounts) {
  const cells = {},
    out = { signed: 0, open: 0, kept: 0, missing: 0, unfiled: 0 };
  data.cells.forEach((cell) => (cells[cell.account_id + '|' + cell.month] = cell));
  accounts.forEach((account) =>
    data.months.forEach((month) => {
      const state = bankHomeState(account, month, cells[account.account_id + '|' + month]);
      if (out[state] !== undefined) out[state] += 1;
    })
  );
  return out;
}
const bankHomeMayAdd = () => typeof bkbMayAct === 'function' && bkbMayAct();
/** another financial year picked: the statements list read afresh for it */
function bankHomePickFy(fy) {
  BKST.fy = fy;
  return bankStmtLoad({ fresh: true });
}
/** RW2-02: " · Oct: A$354.32 unexplained" for each signed month that carries a remainder, beside the count; '' when none */
function bkhUnexplainedMonths(data, account) {
  return data.months.map((month) => ({ month, un: bankHomeStateOf(data, account, month) === 'signed' ? bkhUnexplainedIn(account, month) : null })).filter((row) => row.un).map((row) => ' · ' + bkstMonth(row.month) + ': ' + bkhUnexplainedWords(row.un)).join('');
}
/** the state of one account's month in an answer (cells read by account and month) */
function bankHomeStateOf(data, account, month) {
  return bankHomeState(account, month, data.cells.filter((cell) => cell.account_id === account.account_id && cell.month === month)[0]);
}
/** MSC-006 (older server, no months_due): the months that are DUE to be signed counted from the month list here */
const bkhMonthsDueHere = (data) => Math.max(data.months.filter((month) => month < bkhThisMonth() && !bkhBeforeBooks(month)).length, ...data.accounts.map((account) => { const t = bkhTally(data, [account]); return t.signed + t.unfiled; }));
/** W4-10 / MSC-006: the months that are DUE to be signed (the ones before this month began), never the twelve of the year: a month not begun or in progress is not owed yet; a sign-off already made on a later month still counts, so the count never passes the total */
const bkhMonthsDue = (data) => (data.months_due === undefined ? bkhMonthsDueHere(data) : Number.isInteger(data.months_due) ? data.months_due : null);
/** bankfix2: the signed months that still HOLD (not overtaken by a later entry, no difference carried) + the signed-no-file ones: the "n of m" counts these, never a month the books moved under */
function bankHomeLapsed(data, account, month) {
  return bankHomeStateOf(data, account, month) === 'signed' && !!(bkhOvertakenIn(account, month) || bkhUnexplainedIn(account, month));
}
/** FW3-02: only the months that are DUE count, the same rule as the total (bkhMonthsDue), so "n of m" can never pass m: a month in progress that is signed early is shown Signed but is not counted yet */
const bkhDueHere = (month, account) => month < bkhThisMonth() && !bkhBeforeBooks(month) && !bkhBeforeAccount(account, month);
/** of the months that are due, how many are held signed off, and how many have lapsed since */
function bkhHeldCount(data, account) {
  const due = { ...data, months: data.months.filter((month) => bkhDueHere(month, account)) };
  const t = bkhTally(due, [account]);
  const lapsed = due.months.filter((month) => bankHomeLapsed(data, account, month)).length;
  return { held: t.signed + t.unfiled - lapsed, lapsed };
}
/** bankfix2: months where two statements cover the month (the cell's ⚠), said in words beside the count, never a bare mark */
function bkhCrossedWords(data, account) {
  return data.months.filter((month) => (bkhCellOf(account, month) || {}).overlaps === true).map((month) => ' · ' + bkstMonth(month) + ': ' + tx('two statements cover this month')).join('');
}
/** an amount in a warning: the words "hidden" for a seat that may not see the books, else the money */
const bkhWarnMoney = (hidden) => (hidden ? () => tx('hidden') : bkMoney);
/** the words of one account's status (the api's why): the later statement named with no figure, the books moved, an untied earlier month, or the plain amount unexplained */
function bkhStatusSentence(one, money = bkMoney) {
  return one.status === 'not_comparable' || one.why === 'not_comparable' ? CBBankTbLine.notComparableWords(tx) : one.why === 'contradicted' ? CBBankTbLine.laterWords(txf, one.later_statement) : one.why === 'books_moved' ? txf('Books changed since the sign-off: {a} apart from the statement', { a: money(one.apart_minor, one.currency) }) : one.why === 'earlier_untied' ? txf('An earlier month is signed with {a} unexplained', { a: money(one.apart_minor, one.currency) }) : txf('{a} unexplained', { a: money(one.apart_minor, one.currency) });
}
/** bankfix2 (FABLE-1130-1/-3): the api's ONE status of an account (unexplained.accounts[]): when the books changed after the sign-off or a month is untied, the amount in words and the entries that make it up; '' when reconciled */
function bkhStatusHtml(data, hidden) {
  const status = (data.unexplained && data.unexplained.accounts) || [];
  return status.filter((one) => one.status !== 'reconciled' && data.accounts.some((account) => account.account_id === one.account_id)).map((one) => {
    const sentence = bkhStatusSentence(one, bkhWarnMoney(hidden));
    const items = (hidden ? [] : one.since || []).map((item) => '<li data-testid="bank-home-since-item">' + bkhE(bkDate(item.date) + ' · ' + (item.narration || item.entry_no) + ' · ' + bkMoney(item.amount_minor, one.currency)) + '</li>').join('');
    const more = !hidden && one.since_n > (one.since || []).length ? '<li>' + bkhE(txf('and {n} more', { n: one.since_n - one.since.length })) + '</li>' : '';
    return '<div class="pe-note bkh-status" role="status" data-testid="bank-home-status">⚠ ' + bkhE(sentence) + (items ? '<div class="sub">' + bkhE(tx('Entries made after the sign-off:')) + '</div><ul>' + items + more + '</ul>' : '') + '</div>';
  }).join('');
}
/** the Re-open press for the month the account's newest sign-off ends in ('' when none, or the seat may not) */
const bkhReopenOf = (account) => { const newest = bkhNewestSignOff(account); return newest ? bkhReopenHtml(account, String(newest.period_to).slice(0, 7), bkhE(account.account_id) + '-' + String(newest.period_to).slice(0, 7)) : ''; };
/** one line per account: its monthly sign-offs "n of m" (named when there is more than one account) */
function bkhSignedLinesHtml(data) {
  /* 25 Dec (walk): the month chips and the chart say signed or not; a line stays here only for a warning, with its Re-open */
  const many = data.accounts.length > 1;
  return data.accounts.filter((account) => bkhSignedWarns(data, account)).map((account) => '<div data-testid="bank-home-signed-' + bkhE(account.account_id) + '">' + (many ? bkhE(bkstAccountName(account)) + ' · ' : '') + bkhE(bkhSignedWords(data, account)) + bkhReopenOf(account) + '</div>').join('');
}
/** does this account's sign-off record carry a warning: a signed month that no longer agrees, a difference carried, two statements over one month */
const bkhSignedWarns = (data, account) => !bkhNotAsked(account) && !!(bkhHeldCount(data, account).lapsed || bkhUnexplainedMonths(data, account) || bkhCrossedWords(data, account));
/** "Monthly sign-offs: n of m"; nothing when no month is due and none is signed (a "0 of 0" tally says nothing, so only what waits is said) */
function bkhTallyWords(due, held) {
  if (due === null) return txf('Monthly sign-offs: {n} signed, how many are due is not known', { n: held.held });
  return due === 0 && !held.held && !held.lapsed ? '' : txf('Monthly sign-offs: {n} of {m}', { n: held.held, m: due });
}
/** one bank account's sign-off words: "Monthly sign-offs: n of m", what no longer holds, the unexplained months, two statements over a month, the shop's no-run phrase */
function bkhSignedWords(data, account) {
  const t = bkhTally(data, [account]), held = bkhHeldCount(data, account);
  const noRun = t.signed + t.unfiled > 0 && data.unexplained && data.unexplained.no_run && data.unexplained.words ? ' · ' + tx(data.unexplained.words) : ''; /* DRIFT 10b: the shop-level phrase only on an account that HAS a signed month */
  const all = bkhMonthsDue(data), mine = data.months.filter((month) => bkhDueHere(month, account)).length, due = all === null ? null : mine < all ? mine : all; /* sum-ok: a count of months, not money */ /* FW4-02: the months before THIS account existed are not owed by it. MSC-006: null = the server could not tell how many months are due: said, never a count made up here */
  return (bkhTallyWords(due, held) + (held.lapsed ? ' · ' + txn('{count} signed month no longer agrees: sign it again', '{count} signed months no longer agree: sign them again', held.lapsed) : '') + bkhUnexplainedMonths(data, account) + bkhCrossedWords(data, account) + noRun).replace(/^ · /, '');
}
/** P2-11: card and EFTPOS takings still unsettled beyond the server's threshold, each with its oldest day and age; the owner and the shop's auditor read the same line (the server's figures, none made here) */
function bkhCardFlagHtml(data, hidden) {
  const owed = (data.card_unsettled && data.card_unsettled.accounts) || [];
  return owed
    .map((item) => '<div class="pe-note bkh-cardflag" role="status" data-testid="bank-home-card-unsettled-' + bkhE(item.account_id) + '">⚠ ' + bkhE(txf('{account}: {amount} of card takings not yet settled to the bank, the oldest from {day} ({days} days). Check the settlements against the bank statement.', { account: item.name || item.code, amount: bkhWarnMoney(hidden)(item.aged_minor, item.currency), day: bkDate(item.since), days: item.age_days })) + '</div>')
    .join('');
}
/** the home under the figure: the sign-off lines (with Re-open), the api's status, the card flags, then the slot the chart is drawn into (cap-bank-chart.js; the months are the chart's, no grid of cells) */
function bankHomeGridHtml() {
  const data = BKST.data;
  return data && data.accounts.length ? '<div data-testid="bank-home-chart">' + bkcSlotsHtml(data) + '</div><div class="pe-note bkh-signed" data-testid="bank-home-signed">' + bkhSignedLinesHtml(data) + '</div>' + bkhStatusHtml(data) + bkhCardFlagHtml(data) + bkhDelegateHtml() : '';
}
/** NET-102: the way to Accounts > Delegate work from where the bank work is done, so the owner need not know the address */
function bkhDelegateHtml() {
  if (window.CBBooksActing && CBBooksActing.isFirm()) return ''; /* a firm seat cannot open Delegate work: no dead link */
  return '<div class="pe-note" data-testid="bank-delegate"><a href="#delegate">' + bkhE(tx('Delegate work: let your accountant, auditor or staff do this work for you')) + '</a></div>';
}
/** open the lines of the newest file kept for this account and month (the cell names it); a month with none says so on the home */
function bankHomeOpen(account, month) {
  const cell = account && BKST.data ? bkhCellOf(account, month) : null;
  if (!cell || cell.missing || !cell.newest_id) return peBad('bks_out', CBBankWords.say('statementGone'));
  BANK_PAGE.month = month; /* cleared by bankHomeShow */
  const kept = bkhFilesOf(cell);
  if (kept.length > 1 && typeof modal === 'function') return bkhChoose(account, month, kept); /* R7-08: several statements touch this month: the person chooses, nothing is picked silently */
  return bankStmtReadFile(cell.newest_id, { code: account.code, name: cell.newest_name, to: cell.newest_to });
}
/** the kept files of a month's cell, the longest period first */
function bkhFilesOf(cell) {
  const all = bkhKept(BKST.data),
    span = (file) => String(file.period_to).localeCompare(String(file.period_from));
  return (cell.file_ids || []).map((id) => all.filter((file) => file.id === id)[0]).filter(Boolean).sort((a, b) => (a.period_from < b.period_from ? -1 : a.period_from > b.period_from ? 1 : String(b.period_to).localeCompare(String(a.period_to))) || span(b));
}
/** R7-08: the chooser: one button per kept statement of the month, named by its days */
function bkhChoose(account, month, kept) {
  const rows = kept.map((file) => '<li><button data-cbsid="BKS014-B65" type="button" class="bks-btn" data-testid="bank-home-choose-' + bkhE(file.id) + '" data-acct="' + bkhE(account.account_id) + '" data-file="' + bkhE(file.id) + '" onclick="bankHomeChosen(this)">' + bkhE(bkhStatementName(file.period_from, file.period_to)) + '</button></li>').join('');
  modal('<h3>' + bkhE(txf('{n} statements touch {m}. Which one?', { n: kept.length, m: bkhMonthLong(month) })) + '</h3><ul data-testid="bank-home-choose" class="bkh-choose">' + rows + '</ul>');
}
/** a statement chosen in the chooser */
function bankHomeChosen(button) {
  const account = bkhAccountById(button.getAttribute('data-acct')),
    file = bkhKept(BKST.data).filter((item) => item.id === button.getAttribute('data-file'))[0];
  if (typeof closeModal === 'function') closeModal();
  if (account && file) return bankStmtReadFile(file.id, { code: account.code, name: file.name, to: file.period_to });
}

/* ── the lines view: the trail and the Back ── */
/** P2-10: the month the person PRESSED names the page (a statement kept across two months opens under each cell's own month); the file's last day is only the fallback for a reload */
const bkhMonthOf = () => BANK_PAGE.month || String(BANK_PAGE.to || '').slice(0, 7);
/** FIN-26: the heading of the statement screens, "Bank reconciliation as at <the statement's last day>", on the trail's own line (no row added); '' when no statement is read */
function bankAsAtHtml() {
  const day = BANK_PAGE.parsed && BANK_PAGE.parsed.to;
  return day ? '<h2 class="bkh-asat" data-testid="bank-home-asat">' + bkhE(txf('Bank reconciliation as at {d}', { d: bkDate(day) })) + '</h2>' : '';
}
/** the one line over a statement's lines: ← Bank, nothing else. ACC-509 (Athi 10 Dec, P-02): the band under it already names the account large and says the period, so the trail no longer says them a second time */
function bankHomeTrailHtml() {
  return '<nav class="bkh-trail" data-testid="bank-home-trail" aria-label="' + bkhE(tx('Where you are')) + '">' + (window.CBBack ? CBBack.html() : '') + bankAsAtHtml() + '</nav>';
}
/** the lines are on screen (cap-bank.js bankPaint): the view is 'lines' and the browser has an entry to go Back to */
function bankHomeEnter() {
  if (BANK_PAGE.view === 'lines') return;
  BANK_PAGE.view = 'lines';
  if (BANK_HOME.noPush) {
    BANK_HOME.noPush = false; /* the browser's Forward brought us here: the entry is in the history already */
    return;
  }
  if (typeof bnoAt === 'function' && bnoAt()) return; /* #bank-one keeps its address */
  const month = bkhMonthOf();
  try {
    history.pushState({ bk: 1 }, '', '#bank/' + encodeURIComponent(BANK_PAGE.acct) + (month ? '/' + month : ''));
  } catch (failure) {
    bkQuiet('bank-home-history', failure);
  }
}
/** back on the home after a Read: the list is where it was left, on the button pressed (after the chart above has taken its height) */
function bkstBackToRead() {
  const id = BKST.readFrom;
  if (!id || BANK_PAGE.view !== 'home') return;
  BKST.readFrom = '';
  setTimeout(() => {
    const node = document.querySelector('[data-testid="bank-stmts-read"][data-file="' + id + '"]');
    if (node) {
      node.scrollIntoView({ block: 'center' });
      node.focus({ preventScroll: true });
    }
  }, 600);
}
/** the waiting lines DATED in one month of the statement this page has read; null when the page has not read a statement over that month (not known, never 0) */
const bankOpenInMonth = (month) => { const read = BANK_PAGE.counts && BANK_PAGE.parsed; return !read || month < String(read.from || '').slice(0, 7) || month > String(read.to || '').slice(0, 7) ? null : bankLineCounts(month).toAdd; }; /* the figure said "to answer": the button's own (a line that waits, is before the books or signed is not in it) */
/** lines of the month still open for a sign-off (waiting ones too), else 0: a month with none to answer and some open is never offered "Sign off" */
const bankOpenLinesInMonth = (month) => (bankOpenInMonth(month) === null ? 0 : bankLineCounts(month).open);
/** the home over everything: the lines are cleared from the screen, the box is read again (a sign-off just made shows) */
function bankHomeShow() {
  BANK_PAGE.view = 'home';
  BANK_PAGE.month = '';
  try {
    if (bankAddress().inside && !(typeof BANK_HUB !== 'undefined' && BANK_HUB.acct)) history.replaceState(null, '', '#bank'); /* an account page keeps its own address */
  } catch (failure) {
    bkQuiet('bank-home-history', failure);
  }
  const res = bkbEl('bk_res'),
    out = bkbEl('bk_out');
  if (res) res.innerHTML = '';
  if (out) out.innerHTML = '';
  bankLayout(false, false);
  bankHomeClass();
  if (BKST.mode === 'server') bankStmtLoad().then(bankHomeFocus).catch((failure) => bkQuiet('bank-home-load', failure));
  else bankStmtPaint();
}
/** the pane wears bk-home while the box is the page (the plain picker folds; it stays when the box is not ready) */
function bankHomeClass() {
  const pane = document.querySelector('.pe-bank');
  if (pane) pane.classList.toggle('bk-home', BANK_PAGE.view === 'home' && BKST.mode === 'server');
}
/** the keyboard lands on the first press of the home */
function bankHomeFocus() {
  const node = document.querySelector('.cb-cv-kind,.bks-tog');
  if (node) node.focus({ preventScroll: true });
}
/** is this account and month the statement whose lines are on screen */
function bkhShowing(code, month) {
  return BANK_PAGE.view === 'lines' && String(BANK_PAGE.acct) === code && bkhMonthOf() === month;
}
/** the browser's Back and Forward: #bank is the home, #bank/<code>/<YYYY-MM> is that statement's lines */
function bankHomeRoute() {
  const at = bankAddress(); /* both forms of the address, as the page's own router reads them */
  if (!at.top || !bkbEl('bk_stmts')) return;
  const route = at.lines;
  if (!route) return BANK_PAGE.view === 'lines' ? bankHomeShow() : undefined;
  const code = decodeURIComponent(route.code);
  if (bkhShowing(code, route.month)) return;
  const account = bkhAccountByCode(code),
    cell = account ? bkhCellOf(account, route.month) : null;
  if (cell && !cell.missing) {
    BANK_PAGE.view = 'home'; /* the entry is already in the history: bankHomeEnter pushes none */
    BANK_HOME.noPush = true;
    return bankHomeOpen(account, route.month);
  }
  bankHomeShow();
}
/** once, when the first list has come in: a reload or a bookmark on #bank/<account>/<month> opens that account's month (the same route the browser's Back and Forward walk) */
function bankHomeDeepOnce() {
  if (BANK_HOME.deepDone) return;
  BANK_HOME.deepDone = true;
  if (BKST.mode === 'server') {
    bankHomeRoute();
    if (typeof bankAddRoute === 'function') bankAddRoute(); /* a reload on #bank/add opens the Add page */
    if (typeof bankHubRoute === 'function') bankHubRoute(); /* FW-03 e: a reload on #bank/acct/<code>/<tab> opens that account page */
  }
}
window.addEventListener('popstate', bankHomeRoute);
