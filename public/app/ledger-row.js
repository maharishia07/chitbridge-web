/* app/ledger-row.js — the Ledgers head as ONE row (switch part 'ledgerrow'; drawing ledgers-polished-2, the owner's yes 27 Dec): ☰ · the box to type a ledger in · the period · Closing · View · ⤢.
 * OWNS      CBLedgerRow.on() · .slot(el) · .period(period): what the row adds to the head (☰, the View box, ⤢, the further periods) and what leaves it (the arrows, the Chart button, the row of view words)
 * CALLED BY cap-books.js (bkLgHeadSlot, bkLgHead) · cap-books-ledgerpick.js (the box is on for this row too)
 * FLOW      the head is drawn by the list ──▶ slot(el) reshapes it ──▶ a View pick: the T-account, the Statement or one of the three charts, through the page's own bkTShow and bkLgChartMount
 * RULE      LGCHART (cap-books-lgchart.js) says whether the chart is open
 * RULE      it reads nothing and keeps one thing, the view chosen on this device; the list, the picker, the period and the charts are the page's own
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-finance
 * RISK      ui (screen only)
 */
'use strict';
(function (root) {
  var KEY = 'cb.books.ledgerView', CHART_KEY = 'cb.books.ledgerChartView';
  var CHARTS = [['columns', 'Columns'], ['line', 'Line'], ['bars', 'Bars']];
  var escape = function (text) { return root.esc(String(text)); };

  /** is the one row on, for this device */
  function on() {
    return typeof root.bookForm === 'function' && root.bookForm('ledgerrow');
  }

  /** the view chosen on this device: t (T-account), s (Statement) or a chart; the page's own choice until one is made here */
  function chosen() {
    var saved = typeof root.cbStoreRead === 'function' ? root.cbStoreRead(KEY, '', { where: 'ledger-row' }) : '';
    if (saved) return saved;
    return typeof root.bkTView === 'function' && root.bkTView() === 'T' ? 't' : 's';
  }

  function remember(key, value) {
    try { root.localStorage.setItem(key, value); } catch (failure) { if (root.cbQuiet) root.cbQuiet('ledger-row: the choice could not be saved', failure); }
  }

  /** show the chosen view: a chart stands alone, without the entries under it */
  function show(view) {
    var chart = CHARTS.some(function (one) { return one[0] === view; });
    remember(KEY, view);
    if (chart) remember(CHART_KEY, view);
    root.document.documentElement.classList.toggle('lg-chartonly', chart);
    root.bkTShow(view === 't' ? 'T' : 'S');
    /* LGCHART is the chart file's own constant: a global name that is not on the window */
    if (typeof LGCHART === 'undefined') return;
    if (LGCHART.open !== chart) root.bkLgChartToggle();
    else if (chart) root.bkLgChartMount();
  }

  /** is the Statement in another order than the date, under the one-row head */
  function otherOrder(list) {
    var sort = on() && list && list.state ? list.state().sort : null;
    return !!(sort && sort.key && sort.key !== 'date');
  }

  /** the View box, naming the view that shows */
  function viewBox() {
    var option = function (value, words) { return '<option value="' + value + '"' + (chosen() === value ? ' selected' : '') + '>' + escape(root.tx(words)) + '</option>'; };
    return '<label class="lr-view"><span class="lr-word">' + escape(root.tx('View')) + '</span> <select data-cbsid="CMP035-S01" data-testid="lg-viewbox">' + option('t', 'T-account') + option('s', 'Statement') +
      '<optgroup label="' + escape(root.tx('Chart')) + '">' + CHARTS.map(function (one) { return option(one[0], one[1]); }).join('') + '</optgroup></select></label>';
  }

  /** ⤢: the large window of this ledger and period */
  function openLarge(code, opener, say) {
    var range = root.bkRange('lg');
    var go = function () { root.CBLedgerWindow.open(code, range.from, range.to, opener); };
    if (root.CBLedgerWindow) return go();
    if (!root.CBLate) return;
    return root.CBLate.file('books-ledger-window.js', 'CBLedgerWindow').then(go, function () {
      var told = say || root.toast;
      if (typeof told === 'function') told(root.tx('The window did not load. Press again.'));
    });
  }

  /** the ☰ press: the list as it is today, opened or shut by its own controls (on a phone, its own way back) */
  function toggleList() {
    if (root.bkLtNarrow()) return root.bkLtBackPressed(); /* a phone shows the list or the ledger, never both */
    var control = ['lt-unfold', 'lt-fold'].map(function (id) { return root.document.querySelector('[data-testid="' + id + '"]'); }).filter(Boolean)[0]; /* one after the other: the shut list keeps its own fold button in the page, before the one that opens it */
    if (control) control.click();
  }

  /** ☰ stands in front of the name, once */
  function opener() {
    var title = root.document.querySelector('#bk_lt .cbl-title');
    if (!title || title.querySelector('[data-testid="lr-list"]')) return;
    title.insertAdjacentHTML('afterbegin', '<button type="button" data-cbsid="CMP042-B06" class="cbl-tbtn cbl-ico" data-testid="lr-list" aria-label="' + escape(root.tx('Ledgers')) + '" title="' + escape(root.tx('Ledgers')) + '">☰</button>');
    title.querySelector('[data-testid="lr-list"]').addEventListener('click', toggleList);
  }

  /** the sum's pill says the closing only; the whole line is on hover */
  function shortSum(box) {
    var pill = box && box.querySelector('[data-testid="lg-sum"]');
    if (!pill) return;
    var words = pill.textContent.split(' · ');
    pill.title = pill.textContent;
    pill.textContent = words.filter(function (part) { return part.indexOf(root.tx('Closing')) === 0; })[0] || words[0];
  }

  /** the head's slot reshaped: the steps, the Chart button and the list's text button leave; the View box and ⤢ stand at its end. A party's statement keeps its own buttons. */
  function slot(el) {
    if (!on()) return;
    /* a chart hides the entries only where the View box can bring them back: never on a party's statement, which has none */
    var mine = root.BK.lt.sel && !root.BK.lt.sel.party;
    root.document.documentElement.classList.toggle('lg-chartonly', Boolean(mine) && CHARTS.some(function (one) { return one[0] === chosen(); }));
    if (!root.BK.lt.sel) return;
    el.querySelectorAll('[data-lt^="step"], [data-testid="lg-chart-toggle"]').forEach(function (node) { node.remove(); });
    shortSum(el.parentElement);
    if (!root.BK.lt.sel.party) {
      el.insertAdjacentHTML('beforeend', viewBox() + '<button type="button" data-cbsid="CMP006-B01" class="cbl-tbtn cbl-ico" data-testid="lr-large" aria-label="' + escape(root.tx('Open this ledger large')) + '" title="' + escape(root.tx('Open this ledger large')) + '">⤢</button>');
      el.querySelector('[data-testid="lg-viewbox"]').addEventListener('change', function (event) { show(event.target.value); });
      el.querySelector('[data-testid="lr-large"]').addEventListener('click', function () { openLarge(root.BK.lt.sel.code); });
    }
    (root.requestAnimationFrame || root.setTimeout)(opener);
  }

  /** the further periods, since the arrows leave: last month, last financial year and the five months before this one, each a span the period already knows */
  function spans(today) {
    var year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)), list = [];
    var isoDay = function (date) { return date.toISOString().slice(0, 10); };
    for (var back = 1; back <= 5; back++) {
      var from = new Date(Date.UTC(year, month - 1 - back, 1)), to = new Date(Date.UTC(year, month - back, 0));
      var words = back === 1 ? root.tx('Last month') : root.bkDvFmt(isoDay(from), { month: 'short', year: 'numeric' });
      list.push(['r:' + isoDay(from) + ':' + isoDay(to), words]);
    }
    var starts = root.bkFyFrom();
    var before = String(Number(starts.slice(0, 4)) - 1) + starts.slice(4);
    var ends = new Date(starts + 'T00:00:00Z');
    ends.setUTCDate(ends.getUTCDate() - 1);
    list.splice(1, 0, ['r:' + before + ':' + isoDay(ends), root.tx('Last FY')]);
    return list;
  }

  /** the period box with the further spans; a span is picked as a custom period */
  function period(declared) {
    if (!on() || !declared) return declared;
    var declaredSpans = declared.presets.slice(0, -1), custom = declared.presets.slice(-1), pick = declared.onPick;
    return Object.assign({}, declared, {
      presets: declaredSpans.concat(spans(root.bkToday()), custom),
      onPick: function (value, range) {
        if (value.indexOf('r:') !== 0) return pick(value, range);
        var parts = value.split(':');
        return pick('custom', { from: parts[1], to: parts[2] });
      }
    });
  }

  /* the head is ONE line (the drawing): the grid gives the name the whole row, so it is narrowed here with two ids; the View word stands beside its box (#bk_body's label and button styles would win without the id) */
  var ONE_LINE = '@media (min-width:701px){html.bf-ledgerrow #bk_lt #lg_out > .cbl-title{flex-wrap:wrap;align-items:center;gap:8px;padding-inline-end:52px}' +
    'html.bf-ledgerrow #bk_lt #lg_out > .cbl-title:has([data-testid="lr-large"]){padding-inline-end:8px}html.bf-ledgerrow #bk_lt #lg_out > .cbl-title h1 .lp-box{flex:1 1 0;width:100%;min-width:0;max-width:100%;box-sizing:border-box;text-overflow:ellipsis}html.bf-ledgerrow #bk_lt #lg_out > .cbl-title h1{flex:1 1 0;min-width:10ch;max-width:22ch;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:17px;margin:0}html.bf-ledgerrow #bk_lt #lg_out > .cbl-title h1:has(.lp-pstep){max-width:30ch}html.bf-ledgerrow #bk_lt #lg_out > .cbl-title [data-cbl-pop="period"],html.bf-ledgerrow #bk_lt #lg_out > .cbl-title > .cbl-chip{white-space:nowrap}html.bf-ledgerrow #bk_lt #lg_out > .cbl-tools .cbl-count{display:none}html.bf-ledgerrow #bk_lt #lg_out > .cbl-tools .cbl-search{flex:0 0 110px;width:110px}html.bf-ledgerrow #bk_lt #lg_out > .cbl-title > .cbl-chip{flex:0 0 auto}' +
    'html.bf-ledgerrow #bk_lt #lg_out > .cbl-title > .cbl-slot{flex:0 0 auto}}' +
    '@container lt (min-width:621px) and (max-width:920px){html.bf-ledgerrow #bk_lt #lg_out{grid-template-rows:auto auto minmax(0,1fr)}html.bf-ledgerrow #bk_lt #lg_out > .cbl-title{grid-column:1/-1}html.bf-ledgerrow #bk_lt #lg_out > .cbl-tools{grid-column:1/-1;grid-row:2}html.bf-ledgerrow #bk_lt #lg_out > .cbl-list{grid-row:3}}' +
    'html.bf-ledgerrow #bk_lt .lr-view{display:inline-flex;flex-direction:row;gap:6px;align-items:center;margin:0;width:auto}html.bf-ledgerrow #bk_lt .lr-view select{width:auto}' +
    '@media (max-width:700px){html.bf-ledgerrow #bk_lt .lr-word{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}'; /* on a phone the box says itself which view it is: its word is for the screen reader, so the notice stays on the same line */
  var STYLES = 'html.bf-ledgerrow #bk_lt .lp-step,html.bf-ledgerrow #bk_lt [data-testid="lg-view"],html.bf-ledgerrow #bk_lt [data-testid="lt-unfold"]{display:none!important}' +
    ONE_LINE + 'html.bf-ledgerrow #bk_lt .lr-view select{min-height:32px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--ink);font:inherit;padding:2px 8px}' +
    'html.bf-ledgerrow.lg-chartonly #bk_lt #lg_out > :not(.cbl-title),html.bf-ledgerrow.lg-chartonly #bk_lt #lg_pager,html.bf-ledgerrow.lg-chartonly #bk_lt #lg_t{display:none!important}';
  if (root.document && root.document.head && on()) {
    var style = root.document.createElement('style');
    style.id = 'lr_css';
    style.textContent = STYLES + 'html.bf-ledgerrow:has(#bk_lt [data-testid="lr-large"]) .fp-btn{display:none!important}'; /* one enlarge arrow: the row's own; the floating one is shut while it stands */
    root.document.head.appendChild(style);
  }

  root.CBLedgerRow = { openLarge: openLarge, on: on, otherOrder: otherOrder, slot: slot, period: period, spans: spans, show: show };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBLedgerRow;
})(typeof window !== 'undefined' ? window : globalThis);
