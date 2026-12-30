/* app/chart-draw-table.js — CBDraw part: the period chart's TABLE view, one row per month, mounted with the one list control (moved out of chart-draw-views.js, ACC-460; 25 Dec 2026).
 * OWNS      CBDraw.tableMount: the Table view of the period chart
 * ID        CHS009
 * OWNER     cb-ux-locale
 * RISK      ui (screen only; shows the figures the chart was handed, sums nothing)
 * CARD      26-reporting-mis-and-bi/charts
 * CALLED BY chart-draw-views.js (seriesMount, the Table view); loaded after chart-draw-views.js on accounts.html and chart-sample.html
 * FLOW      CBDraw.seriesKit (the views file's words and links) ──▶ rows and columns ──▶ CBList.mount
 */
'use strict';
(function (root) {
  var CBDraw = root.CBDraw, views = CBDraw.seriesKit;
  /** a blank month says WHY: 'Not yet' (after this month) or 'No books' (before the books start); no reason given is a plain dash */
  function blankWords(point, opts) {
    var words = Object.assign({ notYet: 'Not yet', noBooks: 'No books' }, opts.words || {});
    return point.reason === 'later' ? words.notYet : point.reason === 'before' ? words.noBooks : '';
  }
  /** one row of the Table view: the month (a link when the caller gave one), the amount with its symbol, the Change (the caller's text), the note or the reason the month is blank */
  function tableRowOf(point, opts) {
    var text = views.textOf(point, opts);
    return {
      key: point.key,
      state: text ? 'value' : 'blank',
      month: views.linked(point, views.escape(point.label || ''), opts),
      amount: text,
      change: text && typeof opts.changeOf === 'function' ? opts.changeOf(point.key) || '' : '',
      note: (text ? views.hookOf(opts, 'noteOf', point) : blankWords(point, opts)) || ''
    };
  }
  /** the Table view's columns, for the ONE list control (CBList draws the header, resizing and phone cards: a table is never hand-drawn): Month · Amount · Change (only when the caller gives changeOf) · note */
  function seriesColumns(opts) {
    var words = Object.assign({ month: 'Month', amount: 'Amount', change: 'Change', note: 'Note' }, opts.words || {}),
      columns = [
        { key: 'month', label: words.month, prio: 1, keep: true, w: 120, html: true, cell: function (row) { return row.month; } },
        { key: 'amount', label: words.amount, prio: 2, keep: true, num: true, w: 140, cell: function (row) { return row.amount || '–'; } }
      ];
    if (typeof opts.changeOf === 'function') columns.push({ key: 'change', label: words.change, prio: 3, num: true, w: 120, cell: function (row) { return row.change || '–'; } });
    columns.push({ key: 'note', label: words.note, prio: 4, w: 160, cell: function (row) { return row.note || ''; } });
    return columns;
  }
  /** the Table view's rows, one per month of the series */
  function seriesRows(points, opts) {
    return (points || []).map(function (point) {
      return tableRowOf(point, opts);
    });
  }
  /** mounts the Table view with the one list control; false when the page did not load it (the page must load app/list-ctl.js) */
  function tableMount(body, points, opts) {
    if (!root.CBList || typeof root.CBList.mount !== 'function') return false;
    var rows = seriesRows(points, opts);
    root.CBList.mount(body, { key: opts.tid + '-table', rows: function () { return rows; }, id: function (row) { return row.key; }, defaultCols: 'top3', columns: seriesColumns(opts), rowTid: function (row) { return opts.tid + '-row-' + row.key; } });
    return true;
  }
  CBDraw.tableMount = tableMount;
  CBDraw.seriesColumns = seriesColumns; /* the Table view's columns, for its check */
  CBDraw.seriesRows = seriesRows; /* the rows the Table view shows, for its check (e2e/chart-draw-views) */
})(typeof window !== 'undefined' ? window : globalThis);
