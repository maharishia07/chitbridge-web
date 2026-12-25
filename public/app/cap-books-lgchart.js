/* cap-books-lgchart.js — the LEDGERS page's one month-end balance chart (ACC-470, BKS028; mock docs/walks/mocks/journey/05-ledger.html, walk W6-16..18, 6 Dec 2026).
 * ID        BKS028
 * OWNER     cb-accounting
 * RISK      money
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * OWNS      the "Chart" button of the ledger's head and the box under it: ‹ [period ▾] › and [chart type ▾] over the month-end balance of the open ledger (Line · Columns · Bars · Table) · a month pressed narrows the entries to that month
 * CALLED BY cap-books.js (bkLgHead puts the button, bkLtOpen mounts it) · accounts-start.js (loads this file, as it does cap-books-focus.js: accounts.html needs no new tag); a host page that does not load it shows no button
 * FLOW      press Chart → bkLgChartMount → CBDraw.periodMount (‹ period ›) → onPeriod: the page's ONE ledger period (BK.lgp) becomes those months, so the entries table and the account list follow →
 *           ONE small ledger read per financial year of the period (limit 1: the server's own `months` bands) → CBDraw.periodFill → CBDraw.seriesMount
 * ⭐ NO SUM HERE: a month's figure is the api's own closing_minor of that month's band (api lib/ledger-months: a month with no line is not listed, its closing is the previous band's — carried, never added).
 *   An income or cost ledger is read from its financial year's first day, so it starts each year at nil (the api's period 0); the year's first month is the shop's own: bkYearStart (ACC-468), never a month written here.
 */
'use strict';
const LGCHART = { open: false, step: 0, token: 0, reads: {} };
const LGCHART_KEY = 'cb.books.ledgerChart';
const lgcPad = (number) => (number < 10 ? '0' : '') + number;
/** the last day 'YYYY-MM-DD' of a month 'YYYY-MM' */
const lgcMonthEnd = (key) => key + '-' + lgcPad(new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate());
/** the financial year (its first calendar year) a month key belongs to, by the shop's own year start */
const lgcFyOf = (key) => (Number(key.slice(5, 7)) >= bkYearStart() ? Number(key.slice(0, 4)) : Number(key.slice(0, 4)) - 1);
const lgcFyFirstDay = (fy) => fy + '-' + lgcPad(bkYearStart()) + '-01';
const lgcMonthWord = (key) => monthNames('short')[Number(key.slice(5, 7)) - 1] + ' ' + key.slice(0, 4); /* the one month-name helper (helpers.js), as the Balance sheet chart */
/** whether the person left the chart open last time (this device only; a blocked store is "closed") */
function lgcWasOpen() {
  return (typeof cbStoreRead === 'function' ? cbStoreRead(LGCHART_KEY, '', { where: 'ledger-chart' }) : '') === '1';
}
function lgcRemember(open) {
  try { window.localStorage.setItem(LGCHART_KEY, open ? '1' : '0'); } catch (failure) { bkQuiet('ledger-chart-store', failure); }
}
/** the head's button: no row of its own, it sits with the head's other tools */
function bkLgChartButtonHTML() {
  return '<button data-cbsid="BKS028-B01"' + bkMountAttribute('BKS028') + ' type="button" class="cbl-tbtn" data-testid="lg-chart-toggle" aria-expanded="' + (LGCHART.open ? 'true' : 'false') + '" onclick="bkLgChartToggle()">' + esc(tx('Chart')) + '</button>';
}
/** Escape inside the open chart closes it (the way out of the Chart button) */
function lgcEscape(event) {
  if (event.key === 'Escape' && LGCHART.open) bkLgChartToggle();
}
/** the box above the entries (made once per opened ledger, empty and hidden until the person asks for the chart) */
function lgcBox() {
  let box = document.getElementById('lg_chart');
  const entries = document.getElementById('lg_out');
  if (!box && entries) {
    box = document.createElement('div');
    box.id = 'lg_chart';
    box.setAttribute('data-testid', 'lg-chart');
    box.setAttribute('data-cbsid', 'BKS028-P01');
    box.addEventListener('keydown', lgcEscape);
    entries.parentNode.insertBefore(box, entries);
  }
  return box;
}
/** the ledger reply of one financial year's first day to the period's last day: one read, the server's bands only (limit 1: no lines wanted) */
function lgcRead(code, from, to) {
  const key = code + '|' + from + '|' + to;
  if (!LGCHART.reads[key]) {
    LGCHART.reads[key] = api('booksLedger', { params: { account: String(code) }, query: { from, to, limit: 1 } }).catch((failure) => {
      delete LGCHART.reads[key]; /* a failure is read again next time, never kept */
      const caption = document.querySelector('[data-lgc-title]');
      if (caption) caption.innerHTML = bkRefused(failure, 'Ledger chart'); /* said here, through the one renderer (data-cb-error-code) */
      return null; /* no figures for that year: its months stay blank */
    });
  }
  return LGCHART.reads[key];
}
/** { 'YYYY-MM': minor } for the months of ONE financial year that are not after this month: the band's closing, else the one before it, else the year's opening */
function lgcFigures(reply, keys, thisMonth) {
  const bands = {};
  ((reply && reply.months) || []).forEach((band) => (bands[band.month] = band.closing_minor));
  let carried = Number(reply.opening_minor || 0);
  const values = {};
  keys.forEach((key) => {
    if (key > thisMonth) return;
    if (bands[key] !== undefined) carried = bands[key];
    values[key] = carried;
  });
  return values;
}
/** the figures of every month of the period: one read per financial year it touches */
async function lgcMonths(code, keys, today) {
  const thisMonth = today.slice(0, 7),
    years = {};
  keys.forEach((key) => (years[lgcFyOf(key)] = (years[lgcFyOf(key)] || []).concat(key)));
  const parts = await Promise.all(
    Object.keys(years).map(async (year) => {
      const own = years[year],
        last = own[own.length - 1];
      if (own[0] > thisMonth) return { values: {}, currency: null };
      const reply = await lgcRead(code, lgcFyFirstDay(Number(year)), last >= thisMonth ? today : lgcMonthEnd(last));
      if (!reply) return { values: {}, currency: null };
      return { values: lgcFigures(reply, own, thisMonth), currency: reply.currency };
    })
  );
  return { values: Object.assign.apply(null, [{}].concat(parts.map((part) => part.values))), currency: (parts.find((part) => part.currency) || {}).currency };
}
/** the page's ONE ledger period becomes these months (the entries and the tree read it), unless it already is */
function lgcFollow(keys, today) {
  const from = keys[0] + '-01',
    last = lgcMonthEnd(keys[keys.length - 1]),
    to = last > today ? today : last,
    now = BK.lgp || {};
  if (from > today || (now.preset === 'custom' && now.from === from && now.to === to)) return;
  BK.lgp = bkDbPeriod('custom', { from, to });
  bkLgPeriodChanged();
}
/** a month pressed: the entries and the account list narrow to that month */
function lgcPickMonth(point) {
  const today = bkToday();
  if (point.key > today.slice(0, 7)) return;
  const last = lgcMonthEnd(point.key);
  BK.lgp = bkDbPeriod('custom', { from: point.key + '-01', to: last > today ? today : last });
  bkLgPeriodChanged();
}
/** the chart's words: Dr or Cr is never a sign on a bar */
function lgcWords() {
  return { later: tx('later months still to come'), before: tx('no books before'), notYet: tx('Not yet'), noBooks: tx('No books'), month: tx('Month'), amount: tx('Balance'), note: tx('Note'), group: tx('Chart type'), line: tx('Line'), columns: tx('Columns'), bars: tx('Bars'), table: tx('Table') };
}
const lgcFirstKey = () => bkBooksStartMonth();
/** the chart-type dropdown and the chart under it; its figures are set by setPoints */
function lgcMountView(slot, shown) {
  return CBDraw.seriesMount(slot, [], {
    tid: 'lg-chart-view',
    storeKey: 'cb.books.ledgerChartView',
    codes: { view: 'BKS028-S02' },
    aria: tx('Month-end balance of this ledger'),
    fmt: (minor) => bkDrCr(minor, shown.currency), currency: shown.currency, /* Dr or Cr on the month too, as at the side */
    sideWord: (minor) => bkDrCr(minor, shown.currency).slice(bkMoney(Math.abs(minor), shown.currency).length), /* the side amounts say Dr or Cr in the ledger's own words */
    onPoint: lgcPickMonth,
    firstKey: lgcFirstKey(),
    monthWord: lgcMonthWord,
    words: lgcWords()
  });
}
/** a period was picked: the page follows it, then the months are read and drawn (a newer pick or another ledger discards an older answer) */
async function lgcPaint(shown, keys, title) {
  const token = ++LGCHART.token,
    today = bkToday(),
    caption = shown.box.querySelector('[data-lgc-title]');
  caption.textContent = title;
  lgcFollow(keys, today);
  try {
    const months = await lgcMonths(shown.ledger, keys, today);
    if (token !== LGCHART.token || BK.lt.sel !== shown.selection) return;
    shown.currency = months.currency || shown.currency;
    shown.view.setPoints(CBDraw.periodFill(keys, months.values, { first: lgcFirstKey(), last: today.slice(0, 7) }, (key, long) => (long ? lgcMonthWord(key) : monthNames('short')[Number(key.slice(5, 7)) - 1])));
  } catch (failure) {
    caption.innerHTML = bkRefused(failure, 'Ledger chart'); /* the one renderer (data-cb-error-code) */
    bkQuiet('ledger-chart', failure);
  }
}
/** whether the chart shows: the person asked for it and a ledger (not a party) is open */
const lgcShown = (selection) => !!(LGCHART.open && selection && !selection.party);
/** the chart helper (CBDraw loads with the overview group): waited for, never skipped; false when it did not load */
async function lgcHelperReady() {
  if (!(window.CBDraw && CBDraw.periodMount) && window.CBLate) await CBLate.ready('overview');
  return !!(window.CBDraw && CBDraw.periodMount);
}
/** paint the open ledger's chart into its box (hidden while the chart is closed or the open item is a party) */
async function bkLgChartMount() {
  const selection = BK.lt && BK.lt.sel,
    box = lgcBox();
  if (!box) return;
  box.hidden = !lgcShown(selection);
  if (box.hidden) return;
  if (!(await lgcHelperReady())) return bkQuiet('ledger-chart', new Error('the chart helper did not load'));
  if (BK.lt.sel !== selection) return; /* another ledger opened while the helper loaded */
  const today = bkToday();
  LGCHART.reads = {}; /* a ledger opened or the chart shown again reads the books afresh */
  box.innerHTML = '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><div data-lgc-per></div><div data-lgc-view style="flex:1 1 280px;min-width:0"></div></div><div class="sub" data-lgc-title data-testid="lg-chart-title"></div>';
  const shown = { box, selection, ledger: selection.code, currency: BK.duesCur };
  shown.view = lgcMountView(box.querySelector('[data-lgc-view]'), shown);
  CBDraw.periodMount(box.querySelector('[data-lgc-per]'), {
    tid: 'lg-chart-period',
    storeKey: 'cb.books.ledgerChartPeriod',
    codes: { period: 'BKS028-S01', step: 'BKS028-B02' },
    today: { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) },
    fyStartMonth: bkYearStart(),
    step: LGCHART.step,
    monthWord: lgcMonthWord,
    words: { fy: tx('FY'), to: tx('to'), earlier: tx('Earlier'), later: tx('Later'), group: tx('Period'), last13: tx('Last 13 months'), calendar: tx('Calendar year') },
    onChange: (period) => (LGCHART.step = period.step),
    onPeriod: (keys, title) => lgcPaint(shown, keys, title)
  });
}
/** the Chart button pressed: open or close the box, remembered on this device */
function bkLgChartToggle() {
  LGCHART.open = !LGCHART.open;
  lgcRemember(LGCHART.open);
  const button = document.querySelector('[data-testid="lg-chart-toggle"]');
  if (button) button.setAttribute('aria-expanded', LGCHART.open ? 'true' : 'false');
  bkLgChartMount();
}
LGCHART.open = lgcWasOpen();
