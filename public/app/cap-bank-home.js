/* cap-bank-home.js — the BANK HOME and the way back to it (l16, W15-84; Athi 16 Nov: "you always need to land on one page when you press the bank").
 * OWNS      the page the menu's Bank always opens on (the Statements box grown: one row per account, the months across: ✓ signed off · ● not signed off · Missing) · the cards for unfinished months (Continue) ·
 *           the trail "← Bank › account › Month YYYY" over a statement's lines and its Back · the #bank/<account>/<YYYY-MM> entry the browser's Back and Forward walk.
 * W15-100 (Athi 16 Nov, hundreds of months): ONE financial year on the grid (‹ FY › stepper, All years), cards newest three + "and n more", a count per account row; the kept files are a CBList paged by the SERVER (cap-bank-statements.js).
 * CALLED BY cap-bank.js (bankView lands here; bankPaint → bankHomeEnter when lines show) and cap-bank-statements.js (bankStmtPaint draws the grid and cards; Read → bankStmtReadFile). Loaded after cap-bank-statements.js by public/accounts.html.
 * FLOW      menu Bank → bankView → BKB.view = 'home' → bankStmtMount (GET /bank/statement-files) + bankHomeSigned (GET /bank/log per account: the sign-offs) → a month pressed / Continue / Read → the kept file into the ONE reader → bankPaint → bankHomeEnter (view 'lines', pushState #bank/<code>/<month>) → Back = history.back() → popstate → bankHomeShow.
 * ⭐ ONE LANDING: the device's last statement never decides the landing page (cap-bank.js no longer restores it on open); it may still be picked when the account is changed on the plain picker.
 * ⭐ NO NEW READ AND NO MONEY: a month is ✓ only when GET /bank/log (the page's own sign-off record) lists a statement signed for that account whose period ends in it; kept and not signed is ●. When the log cannot be read the cell says "Kept", never ✓.
 * ⭐ A LINE COUNT only where it is known: the device's count of lines that need a person (bankTodoItem's record) is shown on the card of the statement it was counted for; else the card says "Not signed off yet".
 * IDS       BKS014-B46 (Back to the Bank home) · BKS014-B47 (a month: open its lines) · BKS014-B65 (the chooser: which kept statement of a month) · BKS014-B66 (Re-open a month's sign-off) · BKS014-B48 (Continue an unfinished month) · BKS014-B49 (earlier year) · BKS014-B50 (later year) · BKS014-B51 (All years) · BKS014-B52 (and n more / Show fewer) · BKS014-B53 (a year row of All years). A missing month keeps BKS014-B44 (cap-bank-statements.js).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
'use strict';
const BANK_HOME = { signed: {}, known: false, blind: false, noPush: false, shown: 3, deepDone: false };
window.BKH = BANK_HOME; /* the name accounts.html and cap-bank-statements.js read */
const bkhE = (text) => (typeof bkbE === 'function' ? bkbE(text) : String(text));
/** 'September 2026' for '2026-09', in the reader's language (a date helper, no money) */
function bkhMonthLong(month) {
  try {
    return CBShopTime.day(month, { month: 'long', year: 'numeric' });
  } catch (_) {
    return month;
  }
}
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
    blind = false;
  await Promise.all(
    accounts.map(async (account) => {
      try {
        const log = await api('booksBankLog', { query: Object.assign({ account: String(account.code), marks_limit: 0 }, bkhSignedRange()), fresh: true }); /* only the sign-offs, of the years on show: no marks, never the whole record */
        next[account.account_id] = (log && log.statements) || [];
      } catch (failure) {
        known = false;
        if (bksCostBlind(failure)) blind = true; /* said once on the Bank home (cap-bank-statements.js bkstSummary), never a silent "Kept" */
      }
    })
  );
  BANK_HOME.signed = next;
  BANK_HOME.known = known && accounts.length > 0;
  BANK_HOME.blind = blind;
}
/* ── the financial year: one year on screen (W15-100). Its first month and its name are the shop's own (the country pack through bkYearStart and bkFyName); how far back the stepper reaches is the pack's record-keeping years ── */
const bkhPad = (n) => (n < 10 ? '0' : '') + n;
const bkhStartMonth = () => (typeof bkYearStart === 'function' ? bkYearStart() : 1);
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
/** can the stepper go one year later (never past this year) or earlier (back to the record-keeping years; without them, while the box holds older files) */
function bkhCanStep(step) {
  if (step > 0) return BKST.fy < BKST.cur;
  const years = bkhRetention();
  if (years) return BKST.fy > BKST.cur - (years - 1);
  return !!BKST.data && BKST.data.older > 0 && BKST.fy > BKST.cur - 40;
}
/** is there a signed-off statement (the reconciliation record) for this account and month: the SAME record the practice list's Bank column reads */
/** a sign-off covers every month from its period_from to its period_to (a year signed in one go is twelve months signed, not one); a record with no period_from covers its own end month only */
const bkhCovers = (item, month) => String(item.period_from || item.period_to || '').slice(0, 7) <= month && month <= String(item.period_to || '').slice(0, 7);
const bkhSignedIn = (account, month) => (BANK_HOME.signed[account.account_id] || []).some((item) => bkhCovers(item, month));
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
const bkhLegacyWords = (un) => txf('Signed with a difference of {a} (before the rule)', { a: bkMoney(un.legacy_minor, un.currency) });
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
    go: (reason) => bkOnce('bank-reopen-' + signoffSeq, btn, async () => {
      try {
        await api('booksBankReopen', { params: { seq: signoffSeq }, body: { account: String(account.code), reason } });
        await bankHomeSigned();
        bankStmtPaint();
        peOk('bks_out', bkhE(txf('{m} is open again. Reason kept.', { m: bkhMonthLong(month) })));
      } catch (failure) {
        peBad('bks_out', failure);
      }
    })
  });
}
/** the words of that remainder, the Bank page's own: "A$354.32 unexplained" */
const bkhUnexplainedWords = (un) => (un.why === 'contradicted' ? CBBankTbLine.laterWords(txf, un.later) : un.why === 'books_moved' ? txf('Books changed since the sign-off: {a} apart from the statement', { a: bkMoney(un.minor, un.currency) }) : txf('{a} unexplained', { a: bkMoney(un.minor, un.currency) }));
/** the state of a month with no statement: still to come, in progress (not due yet, never Missing) or missing */
const bkhBeforeBooks = (month) => !!(BKST.data && BKST.data.books_start) && String(month) < String(BKST.data.books_start).slice(0, 7); /* PATTERN-A (W-15): a month that ended before the day the books start (the api's books_start) is "before your books": never a statement or a sign-off to do */
/** FW2-08 (walk 27 Nov): a ledger the chart gives another payment role (card or UPI settlements: a clearing channel, api lib/cash-roles TRANSIT) is not a bank account; a user's own bank ledger has role 'bank' or none */
const bkhClearingLedger = (account) => ((typeof BKB !== 'undefined' && BKB.accts) || []).some((row) => String(row.code) === String(account.code) && !!row.role && row.role !== 'bank');
/** a clearing ledger is ASKED for no statement until one is kept or signed for it; from then on its gaps count like a bank's */
const bkhNotAsked = (account) => bkhClearingLedger(account) && !((BKST.data && BKST.data.cells) || []).some((cell) => cell.account_id === account.account_id && !cell.missing) && !(BANK_HOME.signed[account.account_id] || []).length;
/** a month with no statement: before the books · a clearing ledger's month, never asked (FW2-08) · else by the calendar (the month in progress is not due yet: never Missing) */
function bkhGapOf(account, month) {
  if (bkhBeforeBooks(month)) return 'before';
  return bkhNotAsked(account) ? 'not_asked' : bkhGapState(month);
}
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
/** "9 ✓ · 1 ● · 2 missing": what a year holds for an account (or for all of them) */
function bkhTallyWords(tally) {
  return tally.signed + ' ✓ · ' + tally.open + ' ● · ' + txf('{n} missing', { n: tally.missing }) + (tally.kept ? ' · ' + txf('{n} kept', { n: tally.kept }) : '') + (tally.unfiled ? ' · ' + txf('{n} signed, no file', { n: tally.unfiled }) : '');
}
const bankHomeMayAdd = () => typeof bkbMayAct === 'function' && bkbMayAct();
/** ‹ FY 2024-25 · FY 2025-26 · FY 2026-27 › and All years: the year on screen, one step either way */
function bankHomeFyHtml() {
  const financialYear = BKST.fy,
    canStep = (step) => bkhCanStep(step),
    btn = (cbsid, tid, step, text, label) => '<button ' + cbsid + ' type="button" class="bks-btn bkh-step" data-testid="' + tid + '" onclick="bankHomeFyStep(' + step + ')" aria-label="' + bkhE(label) + '"' + (canStep(step) ? '' : ' disabled') + '>' + bkhE(text) + '</button>';
  return (
    '<div class="bkh-fy" data-testid="bank-home-fy" role="group" aria-label="' + bkhE(tx('Financial year')) + '">' +
    btn('data-cbsid="BKS014-B49"', 'bank-home-fy-prev', -1, '‹ ' + (canStep(-1) ? bkhFyLabel(financialYear - 1) : ''), tx('Earlier year')) +
    '<b class="bkh-fynow" data-testid="bank-home-fy-now" aria-live="polite">' + bkhE(bkhFyLabel(financialYear)) + '</b>' +
    btn('data-cbsid="BKS014-B50"', 'bank-home-fy-next', 1, (canStep(1) ? bkhFyLabel(financialYear + 1) : '') + ' ›', tx('Later year')) +
    (bkhRetention() ? '<button data-cbsid="BKS014-B51" type="button" class="bks-btn bkh-step" data-testid="bank-home-fy-all" aria-pressed="' + !!BKST.all + '" onclick="bankHomeAllYears()">' + bkhE(tx('All years')) + '</button>' : '') +
    '</div>'
  );
}
/** a step: the year changes, the box is read for it, the focus stays on the press that was used */
async function bankHomeFyStep(step) {
  if (!bkhCanStep(step) || BKST.busy) return;
  BKST.fy += step;
  BKST.all = false;
  BKST.focus = step < 0 ? 'bank-home-fy-prev' : 'bank-home-fy-next';
  await bankStmtLoad({ fresh: true });
}
/** All years: one row per year the pack says to keep, newest first (one small read per year: the counts, no files); a row opens that year */
async function bankHomeAllYears() {
  BKST.all = !BKST.all;
  BKST.focus = 'bank-home-fy-all';
  if (BKST.all) await bankStmtAllLoad();
  else bankStmtPaint();
}
function bankHomeAllHtml() {
  const rows = BKST.allRows;
  if (!rows) return '<div class="pe-note" data-testid="bank-home-all">' + bkhE(tx('Reading what is kept')) + '</div>';
  const many = BKST.data.accounts.length > 1;
  return (
    '<div class="bkh-all" data-testid="bank-home-all">' + (many ? '<div class="pe-note">' + bkhE(tx('Months across all accounts')) + '</div>' : '') +
    rows.map((row) => '<button type="button" class="bks-btn bkh-allrow" data-cbsid="BKS014-B53" data-testid="bank-home-all-' + bkhE(row.fy) + '" onclick="bankHomePickFy(' + row.fy + ')"><b>' + bkhE(bkhFyLabel(row.fy)) + '</b> · ' + bkhE(bkhTallyWords(row.tally)) + '</button>').join('') +
    '</div>'
  );
}
function bankHomePickFy(fy) {
  BKST.fy = fy;
  BKST.all = false;
  BKST.focus = 'bank-home-fy-now';
  return bankStmtLoad({ fresh: true });
}
/** the unfinished months of the shown year, newest first: the newest three as cards, the rest said as a count that opens the whole list */
function bankHomeCardsHtml() {
  const data = BKST.data;
  if (!data || !data.accounts.length) return '';
  const open = [];
  data.accounts.forEach((account) => data.months.forEach((month) => bankHomeState(account, month, bkhCellOf(account, month)) === 'open' && open.push({ account, month })));
  if (!open.length) return '';
  open.sort((first, second) => second.month.localeCompare(first.month));
  const todo = bkbLoad('todo', null),
    many = data.accounts.length > 1;
  const card = ({ account, month }) => {
    const counted = todo && Number(todo.n) > 0 && String(todo.acct) === String(account.code) && String(todo.to || '').slice(0, 7) === month,
      words = counted ? txn('{count} line needs you', '{count} lines need you', Number(todo.n)) : tx('Not signed off yet');
    return (
      '<div class="bkh-card" data-testid="bank-home-card-' + bkhE(account.account_id) + '-' + bkhE(month) + '"><span class="bkh-dot" aria-hidden="true">●</span><span class="bkh-words">' + bkhE(bkhMonthLong(month)) + (many ? ' · ' + bkhE(bkstAccountName(account)) : '') + ' · ' + bkhE(words) + '</span>' +
      '<button data-cbsid="BKS014-B48" type="button" class="bks-btn bkh-go" data-testid="bank-home-continue" data-acct="' + bkhE(account.account_id) + '" data-month="' + bkhE(month) + '" onclick="bankHomePress(this)">' + bkhE(tx('Continue')) + '</button></div>'
    );
  };
  const all = !!BKST.cards,
    shown = all ? open : open.slice(0, BANK_HOME.shown),
    rest = open.length - BANK_HOME.shown;
  const more = rest > 0 ? '<button data-cbsid="BKS014-B52" type="button" class="bks-link bkh-more" data-testid="bank-home-more" aria-expanded="' + all + '" onclick="bankHomeCardsMore()">' + bkhE(all ? tx('Show fewer') : txf('and {n} more', { n: rest })) + '</button>' : '';
  return '<div class="bkh-cards' + (all ? ' bkh-cards-all' : '') + '" data-testid="bank-home-cards">' + shown.map(card).join('') + more + '</div>';
}
function bankHomeCardsMore() {
  BKST.cards = !BKST.cards;
  BKST.focus = 'bank-home-more';
  bankStmtPaint();
}
/** a year with no statement file kept, whose every month that has begun is signed off: ONE line instead of a grid of cells (never "Missing" for a signed month; nothing invented) */
function bkhFoldedHtml(data) {
  if (BKST.fileTotal || !BANK_HOME.known) return '';
  const tallies = data.accounts.map((account) => ({ account, tally: bkhTally(data, [account]) }));
  if (!tallies.length || tallies.some((row) => row.tally.missing || row.tally.signed || row.tally.open || row.tally.kept) || !tallies.some((row) => row.tally.unfiled)) return '';
  const many = tallies.length > 1;
  return (
    '<div class="pe-note bkh-folded" data-testid="bank-home-folded">' +
    tallies.filter((row) => row.tally.unfiled).map((row) => '<div data-testid="bank-home-folded-' + bkhE(row.account.account_id) + '">' + (many ? '<b>' + bkhE(bkstAccountName(row.account)) + '</b> · ' : '') + bkhE(txn('Signed off for {count} month, no statement file kept', 'Signed off for {count} months, no statement file kept', row.tally.unfiled)) + '</div>').join('') +
    '</div>'
  );
}
/** the head row of the grid: Account · the shown year's months · This year */
function bkhHeadRowHtml(data) {
  return '<tr><th scope="col">' + bkhE(tx('Account')) + '</th>' + data.months.map((month) => '<th scope="col">' + bkhE(bkstMonth(month)) + '</th>').join('') + '<th scope="col">' + bkhE(tx('This year')) + '</th></tr>';
}
/** RW2-02: " · Oct: A$354.32 unexplained" for each signed month that carries a remainder, beside the count; '' when none */
function bkhUnexplainedMonths(data, account) {
  return data.months.map((month) => ({ month, un: bankHomeStateOf(data, account, month) === 'signed' ? bkhUnexplainedIn(account, month) : null })).filter((row) => row.un).map((row) => ' · ' + bkstMonth(row.month) + ': ' + bkhUnexplainedWords(row.un)).join('');
}
/** the state of one account's month in an answer (cells read by account and month) */
function bankHomeStateOf(data, account, month) {
  return bankHomeState(account, month, data.cells.filter((cell) => cell.account_id === account.account_id && cell.month === month)[0]);
}
/** W4-10: the months that are DUE to be signed (the ones before this month began), never the twelve of the year: a month not begun or in progress is not owed yet; a sign-off already made on a later month still counts, so the count never passes the total */
const bkhMonthsDue = (data) => Math.max(data.months.filter((month) => month < bkhThisMonth() && !bkhBeforeBooks(month)).length, ...data.accounts.map((account) => { const t = bkhTally(data, [account]); return t.signed + t.unfiled; }));
/** bankfix2: the signed months that still HOLD (not overtaken by a later entry, no difference carried) + the signed-no-file ones: the "n of m" counts these, never a month the books moved under */
function bkhHeldCount(data, account) {
  const t = bkhTally(data, [account]);
  const lapsed = data.months.filter((month) => bankHomeStateOf(data, account, month) === 'signed' && (bkhOvertakenIn(account, month) || bkhUnexplainedIn(account, month))).length;
  return { held: t.signed + t.unfiled - lapsed, lapsed };
}
/** bankfix2: months where two statements cover the month (the cell's ⚠), said in words beside the count, never a bare mark */
function bkhCrossedWords(data, account) {
  return data.months.filter((month) => (bkhCellOf(account, month) || {}).overlaps === true).map((month) => ' · ' + bkstMonth(month) + ': ' + tx('two statements cover this month')).join('');
}
/** the words of one account's status (the api's why): the later statement named with no figure, the books moved, an untied earlier month, or the plain amount unexplained */
function bkhStatusSentence(one) {
  return one.why === 'contradicted' ? CBBankTbLine.laterWords(txf, one.later_statement) : one.why === 'not_comparable' ? CBBankTbLine.notComparableWords(tx) : one.why === 'books_moved' ? txf('Books changed since the sign-off: {a} apart from the statement', { a: bkMoney(one.apart_minor, one.currency) }) : one.why === 'earlier_untied' ? txf('An earlier month is signed with {a} unexplained', { a: bkMoney(one.apart_minor, one.currency) }) : txf('{a} unexplained', { a: bkMoney(one.apart_minor, one.currency) });
}
/** bankfix2 (FABLE-1130-1/-3): the api's ONE status of an account (unexplained.accounts[]): when the books changed after the sign-off or a month is untied, the amount in words and the entries that make it up; '' when reconciled */
function bkhStatusHtml(data) {
  const status = (data.unexplained && data.unexplained.accounts) || [];
  return status.filter((one) => one.status !== 'reconciled' && data.accounts.some((account) => account.account_id === one.account_id)).map((one) => {
    const sentence = bkhStatusSentence(one);
    const items = (one.since || []).map((item) => '<li data-testid="bank-home-since-item">' + bkhE(bkDate(item.date) + ' · ' + (item.narration || item.entry_no) + ' · ' + bkMoney(item.amount_minor, one.currency)) + '</li>').join('');
    const more = one.since_n > (one.since || []).length ? '<li>' + bkhE(txf('and {n} more', { n: one.since_n - one.since.length })) + '</li>' : '';
    return '<div class="pe-note bkh-status" role="status" data-testid="bank-home-status">⚠ ' + bkhE(sentence) + (items ? '<div class="sub">' + bkhE(tx('Entries made after the sign-off:')) + '</div><ul>' + items + more + '</ul>' : '') + '</div>';
  }).join('');
}
/** one line per account: its monthly sign-offs "n of m" (named when there is more than one account) */
function bkhSignedLinesHtml(data) {
  const many = data.accounts.length > 1;
  return data.accounts.map((account) => '<div data-testid="bank-home-signed-' + bkhE(account.account_id) + '">' + (many ? bkhE(bkstAccountName(account)) + ' · ' : '') + bkhE(bkhNotAsked(account) ? tx('No statement asked: a clearing account') : bkhSignedWords(data, account)) + '</div>').join('');
}
/** one bank account's sign-off words: "Monthly sign-offs: n of m", what no longer holds, the unexplained months, two statements over a month, the shop's no-run phrase */
function bkhSignedWords(data, account) {
  const t = bkhTally(data, [account]), held = bkhHeldCount(data, account);
  const noRun = t.signed + t.unfiled > 0 && data.unexplained && data.unexplained.no_run && data.unexplained.words ? ' · ' + tx(data.unexplained.words) : ''; /* DRIFT 10b: the shop-level phrase only on an account that HAS a signed month */
  return txf('Monthly sign-offs: {n} of {m}', { n: held.held, m: bkhMonthsDue(data) }) + (held.lapsed ? ' · ' + txf('{n} no longer hold (the books changed)', { n: held.lapsed }) : '') + bkhUnexplainedMonths(data, account) + bkhCrossedWords(data, account) + noRun;
}
/** the quiet dot of a month nothing is asked for: not begun, before the books, or a clearing ledger's month (FW2-08); its title says why */
const BKH_DOT_TITLE = { future: '', before: 'Before your books', not_asked: 'No statement asked: a clearing account' };
function bkhDotCellHtml(state, month, key) {
  const title = BKH_DOT_TITLE[state] ? ' title="' + bkhE(tx(BKH_DOT_TITLE[state])) + '"' : '';
  return '<td data-m="' + bkhE(bkstMonth(month)) + '" class="bks-gap bkh-future" data-testid="bank-stmts-' + state + '-' + key + '"' + title + '><span aria-hidden="true">·</span></td>';
}
/** a month with no statement: the month in progress, a month not yet due, a month signed off with no file kept, or a gap (the person who may add gets the button to add it) */
function bkhGapCellHtml(state, account, month, key, mayAdd) {
      if (state === 'current') return '<td data-m="' + bkhE(bkstMonth(month)) + '" class="bks-gap bkh-future" data-testid="bank-stmts-current-' + key + '" title="' + bkhE(tx('Not due yet')) + '"><span aria-hidden="true">·</span><span class="sr-only">' + bkhE(tx('Not due yet')) + '</span></td>';
      if (BKH_DOT_TITLE[state] !== undefined) return bkhDotCellHtml(state, month, key);
      if (state === 'unfiled') return '<td data-m="' + bkhE(bkstMonth(month)) + '" class="bks-gap"><span class="bks-sum" data-testid="bank-stmts-unfiled-' + key + '" title="' + bkhE(tx('Signed off; no statement file is kept for this month')) + '">' + bkhE(tx('Signed off')) + '</span></td>';
      if (state === 'missing')
  return mayAdd
          ? '<td data-m="' + bkhE(bkstMonth(month)) + '" class="bks-gap"><button data-cbsid="BKS014-B44" type="button" class="bks-miss" data-testid="bank-stmts-miss-' + key + '" data-acct="' + bkhE(account.code || '') + '" onclick="bankStmtPickGap(this)" title="' + bkhE(tx('Add a statement for this account')) + '">' + '<span aria-hidden="true">○</span><span class="sr-only">' + bkhE(tx('no statement kept')) + '</span>' + '</button></td>'
          : '<td data-m="' + bkhE(bkstMonth(month)) + '" class="bks-gap"><span class="bks-sum" data-testid="bank-stmts-miss-' + key + '">' + '<span aria-hidden="true">○</span><span class="sr-only">' + bkhE(tx('no statement kept')) + '</span>' + '</span></td>';
  return '';
}
/** the mark on a kept month: open ● · signed ✓ (✓! with something unexplained) · else ◦ */
function bkhHaveMark(state, remainder, late) {
  if (state === 'open') return '●';
  if (state === 'signed' && late) return '✓⟳'; /* R7-09: signed, then the books moved */
  if (state === 'signed') return (remainder ? '✓!' : '✓');
  return '◦';
}
/** the words on a kept month: signed off (and what is unexplained) · not signed off yet · else Kept */
function bkhHaveWord(state, remainder, late) {
  if (state === 'signed' && remainder && remainder.legacy) return bkhLegacyWords(remainder) + (late ? ' · ' + tx('the books have changed since') : ''); /* a before-the-rule difference is said in words, never hidden behind the late note */
  if (state === 'signed' && late) return tx('Signed off · the books have changed since');
  if (state === 'signed') return remainder ? tx('Signed off') + ' · ' + bkhUnexplainedWords(remainder) : tx('Signed off');
  return state === 'open' ? tx('Not signed off yet') : tx('Kept');
}
/** a month with a statement kept: its press (open the lines), its mark, its count and the crossed-statements warning */
function bkhHaveCellHtml(account, month, cell, state, key) {
      const crossed = cell.overlaps === true,
  remainder = state === 'signed' ? bkhUnexplainedIn(account, month) : null,
  late = state === 'signed' && bkhOvertakenIn(account, month),
  mark = bkhHaveMark(state, remainder, late),
  word = bkhHaveWord(state, remainder, late),
  warn = crossed ? tx('Two statements cover this month') : '';
      return (
  '<td data-m="' + bkhE(bkstMonth(month)) + '" class="bks-have bkh-' + state + '" data-testid="bank-stmts-have-' + key + '"><button data-cbsid="BKS014-B47" type="button" class="bkh-cell" data-testid="bank-home-month-' + key + '" data-acct="' + bkhE(account.account_id) + '" data-month="' + bkhE(month) + '" onclick="bankHomePress(this)" title="' + bkhE(word + ' · ' + bkhMonthLong(month) + (warn ? ' · ' + warn : '')) + '" aria-label="' + bkhE(bkstAccountName(account) + ', ' + bkhMonthLong(month) + ', ' + word + (warn ? ', ' + warn : '')) + '"><span aria-hidden="true">' + mark + '</span> ' + bkhE(String(cell.file_ids.length)) + (crossed ? ' <span class="bks-flag" data-testid="bank-stmts-cross-' + key + '" aria-hidden="true">⚠</span>' : '') + '</button>' + (state === 'signed' ? bkhReopenHtml(account, month, key) : '') + '</td>'
      );
}
/** one month of one account: a gap cell, or the press that opens its lines */
function bkhMonthCellHtml(account, month, mayAdd) {
  const cell = bkhCellOf(account, month),
  state = bankHomeState(account, month, cell),
  key = bkhE(account.account_id) + '-' + bkhE(month);
  if (['current', 'future', 'before', 'not_asked', 'unfiled', 'missing'].indexOf(state) >= 0) return bkhGapCellHtml(state, account, month, key, mayAdd);
  return bkhHaveCellHtml(account, month, cell, state, key);
}
/** one row of the grid: the account and its months across, the year's tally at the end */
function bkhAccountRowHtml(data, account, mayAdd) {
  const cells = data.months.map((month) => bkhMonthCellHtml(account, month, mayAdd)).join('');
  return '<tr><th scope="row" title="' + bkhE(bkstAccountName(account)) + '">' + bkhE(bkstAccountName(account)) + '</th>' + cells + '<td class="bkh-tally" data-testid="bank-home-tally-' + bkhE(account.account_id) + '">' + bkhE(bkhTallyWords(bkhTally(data, [account]))) + '</td></tr>';
}
/** P2-11: card and EFTPOS takings still unsettled beyond the server's threshold, each with its oldest day and age; the owner and the shop's auditor read the same line (the server's figures, none made here) */
function bkhCardFlagHtml(data) {
  const owed = (data.card_unsettled && data.card_unsettled.accounts) || [];
  return owed
    .map((item) => '<div class="pe-note bkh-cardflag" role="status" data-testid="bank-home-card-unsettled-' + bkhE(item.account_id) + '">⚠ ' + bkhE(txf('{account}: {amount} of card takings not yet settled to the bank, the oldest from {day} ({days} days). Check the settlements against the bank statement.', { account: item.name || item.code, amount: bkMoney(item.aged_minor, item.currency), day: bkDate(item.since), days: item.age_days })) + '</div>')
    .join('');
}
/** the grid: one row per account, the shown year's months across, the year's count at the end; a month with a statement opens its lines */
function bankHomeGridHtml() {
  const data = BKST.data;
  if (!data || !data.accounts.length) return '';
  const mayAdd = bankHomeMayAdd();
  const folded = bkhFoldedHtml(data);
  if (folded) return folded;
  const rows = data.accounts.map((account) => bkhAccountRowHtml(data, account, mayAdd)).join('');
  return (
    '<div class="pe-note bkh-signed" data-testid="bank-home-signed">' + bkhSignedLinesHtml(data) + '</div>' + bkhStatusHtml(data) + bkhCardFlagHtml(data) +
    '<div class="bks-wrap bkh-gridwrap"><table class="bks-grid" data-testid="bank-stmts-grid"><thead>' + bkhHeadRowHtml(data) + '</thead><tbody>' + rows + '</tbody></table></div>' +
    '<div class="pe-note bkh-key" data-testid="bank-home-key">✓ ' + bkhE(tx('signed off')) + ' · ✓! ' + bkhE(tx('signed off, an amount still unexplained')) + ' · ✓⟳ ' + bkhE(tx('signed off, the books changed since')) + ' · ● ' + bkhE(tx('not signed off')) + ' · ○ ' + bkhE(tx('no statement kept')) + ' · ⚠ ' + bkhE(tx('two statements cover the month')) + '</div>'
  );
}
/** a month pressed, or Continue: that statement's lines */
function bankHomePress(button) {
  return bankHomeOpen(bkhAccountById(button.getAttribute('data-acct')), button.getAttribute('data-month'));
}
/** open the lines of the newest file kept for this account and month (the cell names it); a month with none says so on the home */
function bankHomeOpen(account, month) {
  const cell = account && BKST.data ? bkhCellOf(account, month) : null;
  if (!cell || cell.missing || !cell.newest_id) return peBad('bks_out', CBBankWords.say('statementGone'));
  BKB.month = month; /* cleared by bankHomeShow */
  const kept = bkhFilesOf(cell);
  if (kept.length > 1 && typeof modal === 'function') return bkhChoose(account, month, kept); /* R7-08: several statements touch this month: the person chooses, nothing is picked silently */
  return bankStmtReadFile(cell.newest_id, { code: account.code, name: cell.newest_name, to: cell.newest_to });
}
/** the kept files of a month's cell, the longest period first */
function bkhFilesOf(cell) {
  const all = (BKST.data && BKST.data.files) || [],
    span = (file) => String(file.period_to).localeCompare(String(file.period_from));
  return (cell.file_ids || []).map((id) => all.filter((file) => file.id === id)[0]).filter(Boolean).sort((a, b) => (a.period_from < b.period_from ? -1 : a.period_from > b.period_from ? 1 : String(b.period_to).localeCompare(String(a.period_to))) || span(b));
}
/** R7-08: the chooser: one button per kept statement of the month, with its name and its days */
function bkhChoose(account, month, kept) {
  const rows = kept.map((file) => '<li><button data-cbsid="BKS014-B65" type="button" class="bks-btn" data-testid="bank-home-choose-' + bkhE(file.id) + '" data-acct="' + bkhE(account.account_id) + '" data-file="' + bkhE(file.id) + '" onclick="bankHomeChosen(this)">' + bkhE((file.name || tx('Statement')) + ' · ' + bkDate(file.period_from) + ' – ' + bkDate(file.period_to)) + '</button></li>').join('');
  modal('<h3>' + bkhE(txf('{n} statements touch {m}. Which one?', { n: kept.length, m: bkhMonthLong(month) })) + '</h3><ul data-testid="bank-home-choose" class="bkh-choose">' + rows + '</ul>');
}
/** a statement chosen in the chooser */
function bankHomeChosen(button) {
  const account = bkhAccountById(button.getAttribute('data-acct')),
    file = ((BKST.data && BKST.data.files) || []).filter((item) => item.id === button.getAttribute('data-file'))[0];
  if (typeof closeModal === 'function') closeModal();
  if (account && file) return bankStmtReadFile(file.id, { code: account.code, name: file.name, to: file.period_to });
}

/* ── the lines view: the trail and the Back ── */
/** P2-10: the month the person PRESSED names the page (a statement kept across two months opens under each cell's own month); the file's last day is only the fallback for a reload */
const bkhMonthOf = () => BKB.month || String(BKB.to || '').slice(0, 7);
/** the one line over a statement's lines: ← Bank › account › Month YYYY */
function bankHomeTrailHtml() {
  const account = bkhAccountByCode(BKB.acct),
    ledger = (BKB.accts || []).filter((item) => String(item.code) === String(BKB.acct))[0] || {},
    name = account ? bkstAccountName(account) : ledger.name || '',
    month = bkhMonthOf();
  return (
    '<nav class="bkh-trail" data-testid="bank-home-trail" aria-label="' + bkhE(tx('Where you are')) + '"><button data-cbsid="BKS014-B46" type="button" class="bks-btn bkh-back" id="bkh_back" data-testid="bank-home-back" onclick="bankHomeBack()">← ' + bkhE(tx('Bank')) + '</button>' +
    '<span class="bkh-crumbs" aria-current="page"><span aria-hidden="true">›</span> ' + bkhE(name) + (month ? ' <span aria-hidden="true">›</span> ' + bkhE(bkhMonthLong(month)) : '') + '</span></nav>'
  );
}
/** the lines are on screen (cap-bank.js bankPaint): the view is 'lines' and the browser has an entry to go Back to */
function bankHomeEnter() {
  if (BKB.view === 'lines') return;
  BKB.view = 'lines';
  if (BANK_HOME.noPush) {
    BANK_HOME.noPush = false; /* the browser's Forward brought us here: the entry is in the history already */
    return;
  }
  const month = bkhMonthOf();
  try {
    history.pushState({ bk: 1 }, '', '#bank/' + encodeURIComponent(BKB.acct) + (month ? '/' + month : ''));
  } catch (failure) {
    bkQuiet('bank-home-history', failure);
  }
}
/** Back: one step in the browser's history when the lines were entered from the home (the popstate paints the home), else straight to the home */
function bankHomeBack() {
  if (history.state && history.state.bk) history.back();
  else bankHomeShow();
}
/** the home over everything: the lines are cleared from the screen, the box is read again (a sign-off just made shows) */
function bankHomeShow() {
  BKB.view = 'home';
  BKB.month = '';
  try {
    if (/^#bank\//.test(location.hash)) history.replaceState(null, '', '#bank');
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
  if (pane) pane.classList.toggle('bk-home', BKB.view === 'home' && BKST.mode === 'server');
}
/** the keyboard lands on the first press of the home */
function bankHomeFocus() {
  const node = document.querySelector('.bkh-cell,.bkh-go,.bks-tog');
  if (node) node.focus({ preventScroll: true });
}
/** is this account and month the statement whose lines are on screen */
function bkhShowing(code, month) {
  return BKB.view === 'lines' && String(BKB.acct) === code && bkhMonthOf() === month;
}
/** the browser's Back and Forward: #bank is the home, #bank/<code>/<YYYY-MM> is that statement's lines */
function bankHomeRoute() {
  const hash = (location.hash || '').replace(/^#\/?/, '#'); /* R7-13: '#/bank/…' (the form the firm and auditor doors write, auditAddressOf) and '#bank/…' are ONE address, as the page's own router reads them */
  if (!/^#bank(\/|$)/.test(hash) || !bkbEl('bk_stmts')) return;
  const route = /^#bank\/([^/]+)\/(\d{4}-\d{2})$/.exec(hash);
  if (!route) return BKB.view === 'lines' ? bankHomeShow() : undefined;
  const code = decodeURIComponent(route[1]);
  if (bkhShowing(code, route[2])) return;
  const account = bkhAccountByCode(code),
    cell = account ? bkhCellOf(account, route[2]) : null;
  if (cell && !cell.missing) {
    BKB.view = 'home'; /* the entry is already in the history: bankHomeEnter pushes none */
    BANK_HOME.noPush = true;
    return bankHomeOpen(account, route[2]);
  }
  bankHomeShow();
}
/** once, when the first list has come in: a reload or a bookmark on #bank/<account>/<month> opens that account's month (the same route the browser's Back and Forward walk) */
function bankHomeDeepOnce() {
  if (BANK_HOME.deepDone) return;
  BANK_HOME.deepDone = true;
  if (BKST.mode === 'server') bankHomeRoute();
}
window.addEventListener('popstate', bankHomeRoute);
