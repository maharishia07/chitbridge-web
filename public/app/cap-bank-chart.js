/* cap-bank-chart.js — the BANK HOME's one figure and its one month-end balance chart (ACC-459, BKS014; design FROZEN by the owner 6 Dec 2026, mock docs/walks/mocks/journey/01-bank.html).
 * ID        BKS014
 * OWNER     cb-accounting
 * RISK      money
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNS      "In your books today" (one figure per bank account) · the compact control line ‹ [period ▾] › … [chart type ▾] · the month-end balance chart (Line · Columns · Bars · Table) with the currency on every value ·
 *           the status word under every month that has a state (Done · Check · Sign off · Add · N to answer; Missing for a seat that may not add) · each month's link to its statement (#bank/<account>/<YYYY-MM>, the address bankHomeRoute reads).
 * CALLED BY cap-bank-statements.js (bkstHomeHtml draws the figure, bankStmtPaint calls bankChartMount) · cap-bank-home.js (bankHomeGridHtml draws the slot). Loaded after cap-bank-home.js (accounts.html); CBDraw (engine/chart-draw.js + app/chart-draw-views.js) and the list control (CBList) load with the overview group.
 * FLOW      paint → bankChartMount → per account: ONE small ledger read of this month (the figure) + ONE ledger read of the shown period (the months) → CBDraw.periodMount (‹ period ›) → CBDraw.seriesMount (view) → a step to another financial year reloads the box for that year (bankHomePickFy) so the links and words follow.
 * ⭐ ONE READER, NO NEW SUM: every figure is the ledger's OWN running balance in the one reply, cut by the page's one reader bkbAsAt (cap-bank.js): the books figure of a statement's days, the Trial balance bank line and the Balance sheet read the same ledger, so
 *   the figure ties to them (tests/bank-chart-ties.test.cjs holds it against a trial-balance reply). A month-end is that balance at the month's last day (or today); nothing here adds, rounds or compares money.
 * ⭐ THE YEAR'S FIRST MONTH is the shop's own: bkhStartMonth → bkYearStart (the registration setting, defaulted from the country pack); no month is written here.
 * ⭐ THE BANK'S SIDE of the gap is the sign-off line the page already says (bkstBalanceHtml: the statement figure and what is unexplained), drawn under the figure; no second difference is worked out.
 */
'use strict';
const BANK_CHART = { step: null, tokens: {}, data: null, reads: {} };
const bkcE = (text) => (typeof bkhE === 'function' ? bkhE(text) : String(text));
/** the last day 'YYYY-MM-DD' of a month 'YYYY-MM' */
const bkcMonthEnd = (month) => month + '-' + bkhPad(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate());
/** the balance at the end of a day as the one reader gives it (the ledger's running balance), or null when the reply cannot be read that way */
function bkcBalanceAt(reply, from, day) {
  const at = bkbAsAt(reply, from, day);
  return at.ok ? at.closing_minor : null;
}
/** { 'YYYY-MM': minor|null } for each month key up to this month: its last day (today for this month), read from the one period reply; a month the reply cannot answer stays null */
function bkcMonthEnds(reply, keys, today) {
  const from = keys[0] + '-01',
    values = {};
  keys.forEach((key) => {
    if (key > today.slice(0, 7)) return;
    values[key] = bkcBalanceAt(reply, from, key === today.slice(0, 7) ? today : bkcMonthEnd(key));
  });
  return values;
}
/** a read of one account's ledger over days (every page, the page's own whole-range read; cached for the answer on screen) */
function bkcRead(account, from, to) {
  if (BANK_CHART.data !== BKST.data) Object.assign(BANK_CHART, { data: BKST.data, reads: {} }); /* a reloaded box is a new answer: nothing carried */
  const key = account.code + '|' + from + '|' + to;
  if (!BANK_CHART.reads[key]) {
    BANK_CHART.reads[key] = CBPageMore.readAllPages((after, limit) => api('booksLedger', { params: { account: String(account.code) }, query: Object.assign({ from, to, limit }, after ? { after } : {}) }).catch((failure) => { throw Object.assign(failure || new Error('read'), { message: cbRefusalSaid(failure, tx('Could not read your books')) }); /* the api's code rides on the words; bkcFill and the hub paint them */ }));
  }
  return BANK_CHART.reads[key];
}
const bkcToday = () => String((BKST.data && BKST.data.today) || (typeof bkToday === 'function' ? bkToday() : new Date().toISOString())).slice(0, 10);
/** the figure of the home: one block per bank account, filled when its ledger is read */
function bkcHeroHtml(data) {
  const many = data.accounts.length > 1;
  return data.accounts
    .map((account) => '<div class="bkc-hero' + (many ? ' bkc-many' : '') + '" data-testid="bank-chart-hero-' + bkcE(account.account_id) + '">' + (many ? '<b>' + bkcE(bkstAccountName(account)) + '</b>' : '') + '<small>' + bkcE(tx(typeof bkhClearingLedger === 'function' && bkhClearingLedger(account) ? 'Left to clear' : 'In your books today')) + '</small><span class="bkc-big" data-testid="bank-chart-now-' + bkcE(account.account_id) + '" aria-live="polite">…</span></div>')
    .join('');
}
/** where each account's controls and chart go (filled by bankChartMount) */
function bkcSlotsHtml(data) {
  return data.accounts.map((account) => '<div class="bkc" data-bkc="' + bkcE(account.account_id) + '" data-testid="bank-chart-' + bkcE(account.account_id) + '"></div>').join('');
}
/** FW4-04: the account's kept files that END in the month when the box sends their server-kept count (open_lines present on each), else null (an older server: nothing is said) */
function bkcServerFiles(account, month) {
  const data = typeof BKST !== 'undefined' ? BKST.data : null;
  const files = data ? data.files.filter((file) => file.account_id === account.account_id && String(file.period_to || '').slice(0, 7) === month && !(typeof bkhFileSigned === 'function' && bkhFileSigned(account, file))) : [];
  return files.length && files.every((file) => file.open_lines !== undefined) ? files : null;
}
/** the lines to answer of one account and month: the SERVER's count of the kept files (FIN-218: nothing is kept in this browser); 0 when the box sends none */
function bkcToAnswer(account, month) {
  const kept = typeof bkcServerFiles === 'function' ? bkcServerFiles(account, month) : null;
  if (kept) return bhcOpenOf(kept);
  return 0;
}
/** the status of a month the box's answer covers; '' for a month outside it (nothing is known, nothing is said) */
function bkcStateOf(account, month) {
  const data = BKST.data;
  return data && data.months.indexOf(month) >= 0 ? bankHomeStateOf(data, account, month) : '';
}
/** FW2-02: "Sign off" under a kept month, but "Check lines" while this page has not read that month's lines (an unknown count is not nothing to answer) */
const bkcSignWords = (account, month) => { const kept = typeof bkcServerFiles === 'function' ? bkcServerFiles(account, month) : null; return (kept ? kept.some((file) => file.open_lines === null) : typeof bhcUnreadMonth === 'function' && BKST.data && bhcUnreadMonth(BKST.data, account)) ? tx('Check lines') : tx('Sign off'); }; /* FW4-04: never counted on the server = Check lines, never Sign off */
/** 'open' while a line of the month or of its files still waits (a waiting line holds back Sign off), 'unknown' when never counted, else '' */
function bkcOpenWord(files, read, month) {
  if (read && typeof bankOpenLinesInMonth === 'function' && bankOpenLinesInMonth(month) > 0) return 'open';
  return files.some((file) => file.open_lines > 0) ? 'open' : files.some((file) => file.open_lines === null) ? 'unknown' : '';
}
/**
 * what waits for a month: own = its own lines (null until this page reads them) · open = 'open' when a kept, unsigned file over the month still has waiting lines, 'unknown' when never counted · many = such a file runs over several months
 */
function bkcHeldOf(account, month) {
  const data = typeof BKST !== 'undefined' ? BKST.data : null;
  const files = data ? data.files.filter((file) => file.account_id === account.account_id && String(file.period_from || '').slice(0, 7) <= month && month <= String(file.period_to || '').slice(0, 7) && !(typeof bkhFileSigned === 'function' && bkhFileSigned(account, file))) : [];
  const read = typeof bankOpenInMonth === 'function' && typeof bghPrimed === 'function' && bghPrimed(account);
  const open = bkcOpenWord(files, read, month);
  return { own: read ? bankOpenInMonth(month) : null, open, many: files.some((file) => String(file.period_from || '').slice(0, 7) !== String(file.period_to || '').slice(0, 7)) };
}
/** the lines to answer said under a month: its own once read; a file over several months keeps ONE count, which is never put on its last month */
const bkcOwedIn = (account, month, held) => (held.own !== null ? held.own : held.many ? 0 : bkcToAnswer(account, month));
/** a month's kind for the one look (bank-hub-next.js bhnMonthLook), from the state the page already knows */
const bkcKindOf = (account, month) => bhnKind({ state: bkcStateOf(account, month), lapsed: bkcLapsed(account, month) }); /* the card's own step from state to kind */
/** the status word under EVERY month that has a state (Athi, 10 Dec P-01: a box says what to do, not only where it is late): "Done" (signed, and it holds) · "Check" (signed, then the books moved or a difference is carried) · "Sign off" (kept, lines to do) · "Add" (no statement, and this seat may add one; else "Missing") · "3 to answer"; a month before the books, not begun, or in progress says nothing */
function bkcNoteOf(account, month) {
  const held = typeof bkcHeldOf === 'function' ? bkcHeldOf(account, month) : { own: null, open: '', many: false };
  const owed = bkcOwedIn(account, month, held);
  if (owed) return txf('{n} to answer', { n: owed });
  const state = bkcStateOf(account, month);
  if (bkcLapsed(account, month)) return tx('Check');
  const said = { signed: 'Done', unfiled: 'Done', kept: 'Statement' }[state]; /* kept: the sign-off record was not read, nothing is claimed */
  if (said) return tx(said);
  if (state === 'open') return held.open === 'open' ? tx('Not signed off') : bkcSignWords(account, month); /* a sign-off is made over the whole file: no month of it is offered while a line of it waits */
  return state === 'missing' ? (bankHomeMayAdd() ? tx('Add') : tx('Missing')) : '';
}
/** R7-09: a month signed off and then overtaken by the books, or signed with a difference still unexplained, owes a fresh look, so it wears words like any month owed */
const bkcLapsed = (account, month) => !!BKST.data && BKST.data.months.indexOf(month) >= 0 && bankHomeLapsed(BKST.data, account, month);
const bkcColourOf = (account, month) => {
  const kind = bkcKindOf(account, month), tone = bhnMonthLook(kind, month < bkcToday().slice(0, 7)).tone;
  if (tone) return tone === 'due' ? 'var(--red-i,#8E3517)' : 'var(--green,#16693F)';
  return bkcToAnswer(account, month) ? 'var(--amber,#E0A020)' : kind === 'statement' ? 'var(--blue,#2468BD)' : '';
};
/** a month links to its statement when one is kept; no kept statement, no link */
function bkcHrefOf(account, month) {
  const cell = BKST.data && BKST.data.months.indexOf(month) >= 0 ? bkhCellOf(account, month) : null;
  return cell && !cell.missing ? '#bank/' + encodeURIComponent(account.code) + '/' + month : null;
}
/** the figure of today and the months of the shown period, both read from the ledger through the one reader: { now, values, currency } (now is null when the books could not be read that way) */
async function bkcFigures(account, keys, today) {
  const monthKey = today.slice(0, 7),
    [nowReply, periodReply] = await Promise.all([bkcRead(account, monthKey + '-01', today), keys[0] > monthKey ? Promise.resolve(null) : bkcRead(account, keys[0] + '-01', bkcMonthEnd(keys[keys.length - 1]) > today ? today : bkcMonthEnd(keys[keys.length - 1]))]),
    now = bkcBalanceAt(nowReply, monthKey + '-01', today),
    values = periodReply ? bkcMonthEnds(periodReply, keys, today) : {};
  if (now !== null && values[monthKey] !== undefined) values[today.slice(0, 7)] = now; /* this month's point IS the figure above it */
  return { now, values, currency: nowReply.currency || BKST.data.currency };
}
/** the hero's text: a figure in the large type, or (said) a sentence that is not a figure ("Could not read your books") in the small type, so ten unreadable accounts do not fill the page with giant words */
function bkcHeroSay(hero, text, said) {
  hero.textContent = text;
  hero.classList.toggle('bkc-said', !!said);
}
/** a clearing account (card or UPI settlements) with 0.00 today and in every month shown has nothing to draw; a bank account at zero is still drawn, and so is a figure that could not be read */
const bkcNothingToDraw = (account, figures) => typeof bkhClearingLedger === 'function' && !!bkhClearingLedger(account) && figures.now === 0 && Object.values(figures.values).every((minor) => !minor);
/** the figure of today, then the months of the shown period, painted into the account's hero and chart */
async function bkcFill(account, keys, view, token) {
  const today = bkcToday(),
    hero = document.querySelector('[data-testid="bank-chart-now-' + account.account_id + '"]');
  try {
    const figures = await bkcFigures(account, keys, today);
    if (token !== BANK_CHART.tokens[account.account_id]) return; /* a newer step answered first */
    if (hero) bkcHeroSay(hero, figures.now === null ? tx('Could not read your books') : bkMoney(figures.now, figures.currency), figures.now === null);
    const first = bkhBooksStartDay() ? bkhBooksStartDay().slice(0, 7) : null;
    const slot = document.querySelector('[data-bkc="' + account.account_id + '"]');
    if (slot) slot.hidden = bkcNothingToDraw(account, figures); /* it comes back by itself when a month is not zero */
    view.setPoints(CBDraw.periodFill(keys, figures.values, { first, last: today.slice(0, 7) }, (key, long) => (long ? bkhMonthLong(key) : bkstMonth(key))));
  } catch (failure) {
    if (hero) bkcHeroSay(hero, cbRefusalSaid(failure, tx('Could not read your books')), true); /* the api's code rides on the line (data-cb-error-code, cbStampRefusal) */
    bkQuiet('bank-chart', failure);
    BANK_CHART.reads = {}; /* a failed read is asked again next time, never kept */
  }
}
/** on a phone the picture is scaled to a third of its size and its words are unreadable: the month list (Table) is the first choice until the person picks another (their pick is remembered by the chart) */
const bkcPhoneView = () => (window.innerWidth <= 560 && CBDraw.remembered('cb.bank.chartView', null) === null ? 'table' : undefined);
/** one account: the control line and the chart */
function bkcMountOne(host, account) {
  const slot = host.querySelector('[data-bkc="' + account.account_id + '"]');
  if (!slot) return;
  const now = bkcToday(),
    currency = BKST.data.currency,
    id = String(account.account_id);
  slot.innerHTML = '<div class="bkc-ctl"><div class="bkc-per" data-bkc-per></div><div class="bkc-view" data-bkc-view></div></div>';
  const view = CBDraw.seriesMount(slot.querySelector('[data-bkc-view]'), [], {
    tid: 'bank-chart-' + id, view: bkcPhoneView(),
    storeKey: 'cb.bank.chartView',
    codes: { view: 'BKS014-S02' },
    aria: tx('Month-end balance in your books'),
    fmt: (minor) => bkMoney(minor, currency), currency,
    hrefOf: (month) => bkcHrefOf(account, month),
    colourOf: (month) => bkcColourOf(account, month),
    noteOf: (month) => bkcNoteOf(account, month), /* FW6-11 (Athi 23 Dec): every month's figure stands UPRIGHT (the chart helper's default), never level 'ends' labels that print over each other */
    firstKey: bkhBooksStartDay() ? bkhBooksStartDay().slice(0, 7) : null,
    monthWord: (key) => bkstMonth(key) + ' ' + key.slice(0, 4),
    words: { later: tx('later months still to come'), before: tx('no books before'), notYet: tx('Not yet'), noBooks: tx('No books'), month: tx('Month'), amount: tx('Balance'), note: tx('Note'), group: tx('Chart type'), line: tx('Line'), columns: tx('Columns'), bars: tx('Bars'), table: tx('Table') }
  });
  const loaded = { first: true };
  CBDraw.periodMount(slot.querySelector('[data-bkc-per]'), {
    tid: 'bank-chart-period-' + id,
    storeKey: 'cb.bank.chartPeriod',
    codes: { period: 'BKS014-S03', step: 'BKS014-B70' },
    today: { year: Number(now.slice(0, 4)), month: Number(now.slice(5, 7)) },
    fyStartMonth: bkhStartMonth(),
    step: BANK_CHART.step,
    monthWord: (key) => bkstMonth(key) + ' ' + key.slice(0, 4),
    words: { fy: tx('FY'), to: tx('to'), earlier: tx('Earlier'), later: tx('Later'), group: tx('Period'), last13: tx('Last 13 months'), calendar: tx('Calendar year') },
    onChange: (period) => (BANK_CHART.step = period.step),
    onPeriod: (keys) => {
      const year = bkhFyOf(keys[keys.length - 1]);
      if (!loaded.first && year !== BKST.fy && !BKST.busy) return bankHomePickFy(year); /* another financial year: the box is read for it, then the chart is painted again on that step */
      loaded.first = false;
      BANK_CHART.tokens[id] = (BANK_CHART.tokens[id] || 0) + 1;
      return bkcFill(account, keys, view, BANK_CHART.tokens[id]);
    }
  });
}
/** after the home is painted: the picker's first position is the year on screen, then every account's chart is drawn (CBDraw loads with the overview group: waited for, never skipped) */
async function bankChartMount(host) {
  if (!BKST.data || !BKST.data.accounts.length) return;
  if (BANK_CHART.step === null) BANK_CHART.step = BKST.fy - BKST.cur;
  if (!(window.CBDraw && CBDraw.periodMount) && window.CBLate) await CBLate.ready('overview');
  if (!(window.CBDraw && CBDraw.periodMount)) return bkQuiet('bank-chart', new Error('the chart helper did not load'));
  BKST.data.accounts.forEach((account) => bkcMountOne(host, account));
}
