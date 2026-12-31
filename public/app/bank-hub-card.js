/* app/bank-hub-card.js — the Bank hub: one CARD per bank account (name · what the books hold · ONE next action · month strip), and the press that opens an account's tab (bank flow slice 1, item D)
 * OWNS      bankHubCardsHtml (the cards; replaces the old figure block of cap-bank-chart.js, the chart stays the one chart below) · bhcRows (an account's months as the page already knows them) · bankHubOpen (a card's press → the account page at a tab)
 * CALLED BY cap-bank-statements.js bkstHomeHtml (one call, where bkcHeroHtml was); bank-hub-tabs.js; tests e2e/bank-hub-next.test.cjs (the words), e2e/bank-hub-wiring.test.cjs (the wiring)
 * FLOW      bankStmtPaint → bkstHomeHtml → bankHubCardsHtml (a card per account) → a press → bankHubOpen → the Add box, or bankHubShow (bank-hub-tabs.js)
 * ACC-459 (FROZEN, the owner 6 Dec): ONE figure and ONE chart. Kept: the figure inside the card IS cap-bank-chart.js's own figure block (bkcHeroHtml, filled by the same ledger read: no second balance), the chart below is unchanged. Added: words and a strip, never a grid.
 * ⭐ NO NEW READ, NO NEW SUM: the months' states are bankHomeStateOf (the api's cells and the sign-off log); "N lines need you" appears only for the count the server keeps of the account's files, never one the browser remembers.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (reads only)
 */
'use strict';
const bhcE = (text) => (typeof bkhE === 'function' ? bkhE(text) : String(text));
/** an account's months as bhnStrip / bhnNext read them: [{ month, state, lapsed }] */
const bhcRows = (data, account) => data.months.map((month) => ({ month, state: bankHomeStateOf(data, account, month), lapsed: bankHomeLapsed(data, account, month) }));
/** the month by month counts added up (bkcToAnswer: the server's count of the files that end in each month) */
const bhcToAnswer = (data, account) => data.months.reduce((sum, month) => sum + bkcToAnswer(account, month), 0); /* sum-ok: a count of lines, not money */
/** FW2-02: the month of the account's NEWEST kept file when this page has not read its lines yet (the controller is not primed for the account), else ''. Older kept months keep today's rule: only the newest file is ever read by the page */
function bhcUnreadMonth(data, account) {
  const files = (typeof bkhKept === 'function' ? bkhKept(data) : data.files).filter((file) => file.account_id === account.account_id).sort((a, b) => String(b.period_to).localeCompare(String(a.period_to))), primed = typeof bghPrimed === 'function' && bghPrimed(account);
  return files.length && !primed ? String(files[0].period_to || '').slice(0, 7) : '';
}
/**
 * FW4-04: what the SERVER knows of the account's unsigned kept files: { counted: true, open (lines still to answer, summed), unknown (the month of the first file never counted) } or null when the box sends no open_lines (an older server: nothing is said). Never the browser's last fetch.
 */
const bhcOpenOf = (files) => files.reduce((sum, file) => sum + (Number(file.open_lines) || 0), 0); /* sum-ok: a count of lines, not money; the ONE place the server's counts are added */
const bhcUnsigned = (data, account) => (typeof bkhKept === 'function' ? bkhKept(data) : data.files).filter((file) => file.account_id === account.account_id && !(typeof bkhFileSigned === 'function' && bkhFileSigned(account, file)));
/** how the account's open figure is made, seen from one statement: the statements holding lines, the lines here, the others (oldest first) and their lines: the same files and the same count as bhcServerOpen */
function bhcSpread(data, account, fileId) {
  const waiting = bhcUnsigned(data, account).filter((file) => file.open_lines > 0).sort((a, b) => String(a.period_from).localeCompare(String(b.period_from)) || String(a.period_to).localeCompare(String(b.period_to)));
  const others = waiting.filter((file) => file.id !== fileId);
  return { files: waiting.length, here: bhcOpenOf(waiting.filter((file) => file.id === fileId)), others, elsewhere: bhcOpenOf(others) };
}
/** ", 4 statements" when the lines to answer lie in more than one: the statement page shows one at a time */
const bhcOverSaid = (data, account) => { const n = bhcSpread(data, account, '').files; return n > 1 ? ', ' + txf('{n} statements', { n }) : ''; };
function bhcServerOpen(data, account) {
  const files = bhcUnsigned(data, account);
  if (!files.length || files.some((file) => file.open_lines === undefined)) return null;
  const never = files.filter((file) => file.open_lines === null).sort((a, b) => String(a.period_to).localeCompare(String(b.period_to)))[0];
  return { open: bhcOpenOf(files), unknown: never ? String(never.period_to || '').slice(0, 7) : '' };
}
/** FIN-154: THE lines of an account still to answer, for the card and the tabs alike: the server's count; an older server sends none and nothing is said */
const bhcOwed = (shown, account) => { const data = bhcNowOf(shown), server = bhcServerOpen(data, account); return server ? (server.unknown ? 0 : server.open) : bhcToAnswer(data, account); }; /* one statement not counted: no number is said, never a part of it */
/** the kept files of this account in the shown months (`kept` also holds older unsigned ones, which `older` already counts), plus those outside them */
const bhcFiles = (data, account) => (typeof bkhKept === 'function' ? bkhKept(data) : data.files).filter((file) => file.account_id === account.account_id && String(file.period_to) >= data.months[0]).length + (data.older || 0); /* sum-ok: a count of files */
/** what waits is a fact of TODAY: while another year is on screen, the next step and the count are read from this year's answer */
const bhcNowOf = (data) => { const state = typeof bhtBankState === 'function' ? bhtBankState() : null; return state && state.now && state.fy !== state.cur ? state.now : data; };
/** the words and tab of an account's ONE next action */
function bhcNextOf(shown, account) {
  const data = bhcNowOf(shown);
  const server = bhcServerOpen(data, account); /* FW4-04: the server's count; null on an older server */
  /* FIN-217 put the guessed lines into the server's count: once this page has read them the tabs say how many are guesses; before that they are only lines "to answer" */
  const read = typeof bghPrimed === 'function' && bghPrimed(account), guessed = read && typeof bghCountOf === 'function' ? Number(bghCountOf(account, 'guessed')) || 0 : 0;
  return bhnNext({ rows: bhcRows(data, account), files: bhcFiles(data, account), toAnswer: bhcOwed(data, account), unread: server ? server.unknown : bhcUnreadMonth(data, account), unsorted: !!server && !read, guessed, mayAdd: bankHomeMayAdd() /* FIN-245: asked for every step, not only Add */,clearing: typeof bkhClearingLedger === 'function' && bkhClearingLedger(account), monthName: bkhMonthLong, rangeOf: (month) => (typeof bkhOfferName === 'function' ? bkhOfferName(account, month) : ''), say: tx, fill: txf });
}
/** the sentence only repeats a button that names the same act (Add July 2026, Sign off November, Answer 92 lines): it stays for a screen reader */
const bhcSaysTwice = (next) => !!next.go && (next.once || next.words.indexOf(next.go) === 0 || (/^(Add|Sign off) /.test(next.words) && next.words.split(' ')[0] === next.go.split(' ')[0]));
/** one month's look for its chip: the tone, the mark and the word; part = signed, but not to the month's end (its own words) */
function bhcLookOf(data, chip, account) {
  const look = bhnMonthLook(chip.kind, chip.month < bkhThisMonth());
  const said = chip.kind === 'signed' && account && typeof bkhSignedSaid === 'function' ? bkhSignedSaid(account, chip.month, chip.words) : chip.words;
  return { month: chip.month, kind: chip.kind, tone: look.tone, mark: look.mark, part: said !== chip.words, words: look.tone === 'due' && chip.kind === 'statement' ? tx('Not signed off') : said };
}
/** whether a month's look carries on the run before it: same kind and tone, neither signed only in part; a signed one, or an open one too when `open` says so */
function bhcCarries(before, look, open) {
  if (!before || look.part || before.part) return false;
  return look.kind === before.kind && look.tone === before.tone && (look.tone === 'done' || (open && look.tone === 'due'));
}
/** months side by side with the same kind and tone become ONE run: the signed ones, and the open ones too when `open` says so */
function bhcJoined(data, strip, open, account) {
  const runs = [];
  let before = null;
  strip.forEach((chip) => {
    const look = chip.kind ? bhcLookOf(data, chip, account) : null;
    if (look && bhcCarries(before, look, open)) runs[runs.length - 1].to = look.month;
    else if (look) runs.push(Object.assign({ to: look.month }, look));
    before = look;
  });
  return runs;
}
/** one row for a year: signed months are joined; the open ones only when more than six chips would still be left */
function bhcRuns(data, strip, account) {
  const runs = bhcJoined(data, strip, false, account);
  return runs.length > 6 ? bhcJoined(data, strip, true, account) : runs; /* sum-ok: how many chips the row holds, a layout fact, not a figure */
}
/** one chip of a month, or of a run of months: its mark and colour from the one look, its word for the eye (phone), the title and a screen reader; a press opens the first month */
function bhcChipHtml(account, run) {
  const id = bhcE(account.account_id), many = run.to !== run.month;
  const label = many ? bkstMonth(run.month) + '\u2013' + bkstMonth(run.to) : bkstMonth(run.month), when = many ? bkhMonthLong(run.month) + ' \u2013 ' + bkhMonthLong(run.to) : bkhMonthLong(run.month);
  return '<button data-cbsid="BKS014-B91" type="button" class="bhc-chip k-' + run.kind + (run.tone ? ' t-' + run.tone : '') + (many ? ' bhc-run' : '') + '" data-testid="bank-hub-chip-' + id + '-' + run.month + '" title="' + bhcE(when + ': ' + run.words) + '" data-code="' + bhcE(account.code) + '" data-tab="months" data-month="' + bhcE(run.month) + '" onclick="bankHubOpen(this.dataset.code,this.dataset.tab,this.dataset.month)">' + (run.tone === 'done' ? '<i class="bhc-mark" aria-hidden="true">' + run.mark + '</i>' : '') /* a tick only (26 Dec): the other months show their name, the words stay in the title and for a screen reader */ + '<b>' + bhcE(label) + '</b><small>' + bhcE(run.words) + '</small></button>';
}
/** one card */
function bhcCardHtml(data, account) {
  const id = bhcE(account.account_id), next = bhcNextOf(data, account), strip = bhnStrip(bhcRows(data, account), tx);
  const chips = bhcRuns(data, strip, account).map((run) => bhcChipHtml(account, run)).join('');
  return '<div class="bhc" data-testid="bank-hub-card-' + id + '"><div class="bhc-head"><b>' + bhcE(bkstAccountName(account)) + '</b>' + bkcHeroHtml({ accounts: [account] }) + '</div>' +
    '<div class="bhc-next"><span' + (bhcSaysTwice(next) ? ' class="sr-only"' : '') + ' data-testid="bank-hub-next-' + id + '">' + bhcE(next.words) + '</span>' + (next.done || !next.go ? '' : '<button data-cbsid="BKS014-B90" type="button" class="bhc-go" data-testid="bank-hub-go-' + id + '" data-code="' + bhcE(account.code) + '" data-tab="' + bhcE(next.tab) + '" data-month="' + bhcE(next.month) + '" onclick="bankHubOpen(this.dataset.code,this.dataset.tab,this.dataset.month)">' + bhcE(next.go) + '</button>') + '</div>' +
    (chips ? '<div class="bhc-strip" data-testid="bank-hub-strip-' + id + '">' + chips + '</div>' : '') + '</div>';
}
/** the cards of every bank account the box lists */
const bankHubCardsHtml = (data) => data.accounts.map((account) => bhcCardHtml(data, account)).join('');
/** no single line stays open behind the groups */
function bankHubNoRow() {
  GROUP_BOARD.single = false;
  if (typeof BANK_ROW !== 'undefined') BANK_ROW.key = '';
}
/** the month's lines on the one-screen page, where its switch is on */
const bankHubOneScreen = (code, tabName, month) => tabName === 'needs' && typeof bnoOpenFromList === 'function' && bnoOpenFromList(code, month);
/** a press on a card: 'add' opens the one Add a statement box; 'needs' opens the one-screen page where its switch is on; any other tab opens the account's page at that tab (and month) */
function bankHubOpen(code, tabName, month) {
  if (tabName === 'add') return bankAddOpen(); /* bank-redesign-1218 step 3: its own page */
  if (bankHubOneScreen(code, tabName, month)) return undefined;
  if (tabName === 'needs' && typeof bwnOn === 'function' && bwnOn()) bankHubNoRow();
  const read = bankHubShow(code, tabName, month);
  if (tabName === 'needs' && read) read.then(() => bankHubNoNeeds(code));
  if (tabName === 'needs' && typeof bgrOpenFirst === 'function') bgrOpenFirst(); /* the button "Answer n lines" opens the first row in place */
}
if (typeof module !== 'undefined') module.exports = { bhcRows };
/** two statements of one day disagree: the sentence and its way out stand under the account's name, never in a figure's column */
function bhcSameSaid(data, account) {
  const same = (bflBankOf(data, account) || {}).same, id = bkstE(account.account_id);
  return !same ? '' : '<div class="pe-note bfl-signed"><span class="bfl-said">' + bkstE(same.words) + '</span>' + bflPress('account', account, '', bkstE(tx('See the statements')), 'bank-flow-same-day-' + id, 'bks-btn') + '</div>';
}
