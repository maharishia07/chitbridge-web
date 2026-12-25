/* app/chart-draw-period.js — CBDraw part: the period of a month chart — which months, the title that names them, the picker with its arrows (ACC-460; moved out of chart-draw-views.js, 25 Dec 2026).
 * OWNS      CBDraw.periodKeys(kind, today, step, fyStartMonth) — the 12 or 13 month keys of a period · CBDraw.periodFill(keys, values, bounds, labelOf) — the series, blank before the books and after today ·
 *           CBDraw.periodTitle(period, opts) — "FY 2026-27 (Apr 2026 to Mar 2027)" · CBDraw.periodMount(host, opts) — the period picker
 * ID        CHS010
 * OWNER     cb-ux-locale
 * RISK      plain
 * CARD      26-reporting-mis-and-bi/charts
 * CALLED BY cap-bank-chart.js and the other month charts; loaded after chart-draw-views.js
 * FLOW      today + the year's start month ──▶ month keys ──▶ the caller's figures laid on them
 */
(function (root) {
  'use strict';
  var CBDraw = root.CBDraw;
  if (!CBDraw || !CBDraw.seriesKit) return; /* chart-draw-views.js loads first */
  var views = CBDraw.seriesKit,
    escape = views.escape, figure = views.figure, codeOf = views.codeOf, addStyle = views.addStyle;
  var PERIODS = ['fy', 'last13', 'calendar'];
  var PERIOD_WORDS = { fy: 'Financial year', last13: 'Last 13 months', calendar: 'Calendar year' };

  /* ── the period: which months, the title that names them, the blank where there are no books ── */
  function keyOf(year, month) {
    return year + '-' + (month < 10 ? '0' : '') + month;
  }
  function monthsFrom(year, month, count) {
    var keys = [];
    for (var at = 0; at < count; at++) {
      var monthNo = year * 12 + (month - 1) + at;
      keys.push(keyOf(Math.floor(monthNo / 12), (monthNo % 12) + 1));
    }
    return keys;
  }
  /**
   * periodKeys(kind, today { year, month 1-12 }, step, fyStartMonth) → { kind, step, keys [oldest first] }.
   * fy = the 12 months of the financial year holding today (the shop's start month, from its country pack), step moves whole years · last13 = today's month and the 12 before, step moves whole years ·
   * calendar = Jan..Dec of today's year. An unknown kind is fy.
   */
  function periodKeys(kind, today, step, fyStartMonth) {
    var moved = step || 0,
      start = Number(fyStartMonth),
      chosen = PERIODS.indexOf(kind) < 0 ? 'fy' : kind;
    if (chosen === 'calendar') return { kind: chosen, step: moved, keys: monthsFrom(today.year + moved, 1, 12) };
    if (chosen === 'last13') {
      var back = today.year * 12 + (today.month - 1) + moved * 12 - 12;
      return { kind: chosen, step: moved, keys: monthsFrom(Math.floor(back / 12), (back % 12) + 1, 13) };
    }
    if (!(start >= 1 && start <= 12)) return { kind: chosen, step: moved, keys: [] }; /* ACC-468: a year with no stated start month is shown empty, never as a calendar year */
    var firstYear = (today.month >= start ? today.year : today.year - 1) + moved;
    return { kind: chosen, step: moved, keys: monthsFrom(firstYear, start, 12) };
  }
  /**
   * periodFill(keys, values { 'YYYY-MM': minor|null }, bounds { first 'YYYY-MM' (where the books start), last 'YYYY-MM' (this month) }, labelOf) → points.
   * A month after bounds.last or before bounds.first is null (blank, never 0); a month inside takes the figure the caller carried (absent = null).
   */
  function periodFill(keys, values, bounds, labelOf) {
    var range = bounds || {};
    return keys.map(function (key) {
      var reason = range.last && key > range.last ? 'later' : range.first && key < range.first ? 'before' : null;
      var carried = reason || !values ? null : figure(values[key]);
      return { key: key, label: labelOf ? labelOf(key) : key.slice(2), value: carried, reason: reason, title: labelOf ? labelOf(key, 'long') : key };
    });
  }
  /** "FY 2026-27 (Apr 2026 to Mar 2027)" · "Last 13 months (Dec 2025 to Dec 2026)" · "2026 (Jan 2026 to Dec 2026)": always names the period. opts { words {fy,to}, monthWord(key) } */
  function periodTitle(period, opts) {
    var options = opts || {},
      words = Object.assign({ fy: 'FY', to: 'to' }, options.words || {}),
      name = options.monthWord || function (key) { return key; },
      keys = period.keys,
      first = keys[0],
      last = keys[keys.length - 1],
      range = ' (' + name(first) + ' ' + words.to + ' ' + name(last) + ')';
    if (period.kind === 'last13') return (options.words && options.words.last13 || PERIOD_WORDS.last13) + range;
    if (period.kind === 'calendar') return first.slice(0, 4) + range;
    var from = +first.slice(0, 4),
      to = +last.slice(0, 4);
    return words.fy + ' ' + (to === from ? from : from + '-' + String(to).slice(2)) + range;
  }
  /**
   * periodMount(host, opts) → { period() } — the picker: a dropdown (Financial year · Last 13 months · Calendar year) and ‹ ›, remembered under opts.storeKey; calls opts.onChange(period, title) and opts.onPeriod(monthKeys, title) on every change.
   * opts { today, fyStartMonth, step (whole years from today, a first position), storeKey, storage, words, monthWord, codes, tid, onChange, onPeriod }.
   */
  function periodMount(host, opts) {
    var options = Object.assign({ tid: 'cp', storeKey: 'cb.chartPeriod' }, opts || {});
    var words = Object.assign({}, PERIOD_WORDS, options.words || {});
    var kind = CBDraw.remembered(options.storeKey, 'fy', options.storage),
      step = options.step || 0; /* a host that repaints (the Bank home reloads its year) hands the step back so the picker stays on the year it was on */
    addStyle(host.ownerDocument);
    function current() {
      return periodKeys(kind, options.today, step, options.fyStartMonth);
    }
    function paint() {
      var period = current(),
        pick = PERIODS.map(function (name) {
          var named = periodTitle(periodKeys(name, options.today, step, options.fyStartMonth), options); /* the option text names the actual period */
          return '<option value="' + name + '"' + (name === period.kind ? ' selected' : '') + '>' + escape(named) + '</option>';
        }).join('');
      host.innerHTML =
        '<div class="cb-cv-period"><button type="button" data-cbsid="' + escape(codeOf(options, 'step')) + '" data-step="-1" aria-label="' + escape(words.earlier || 'Earlier') + '" data-testid="' + escape(options.tid + '-earlier') + '">‹</button>' +
        '<select class="cb-cv-select cb-cv-kind" data-cbsid="' + escape(codeOf(options, 'period')) + '" aria-label="' + escape(words.group || 'Period') + '" data-testid="' + escape(options.tid + '-kind') + '">' + pick + '</select>' +
        '<button type="button" data-cbsid="' + escape(codeOf(options, 'step')) + '" data-step="1" aria-label="' + escape(words.later || 'Later') + '" data-testid="' + escape(options.tid + '-later') + '">›</button></div>';
      var title = periodTitle(period, options);
      if (options.onChange) options.onChange(period, title);
      if (options.onPeriod) options.onPeriod(period.keys, title); /* a host screen (entries table, account list) follows the period by its month keys */
    }
    host.addEventListener('change', function (event) {
      if (!event.target.classList || !event.target.classList.contains('cb-cv-kind')) return;
      kind = PERIODS.indexOf(event.target.value) < 0 ? 'fy' : event.target.value;
      step = 0;
      CBDraw.remember(options.storeKey, kind, options.storage);
      paint();
    });
    host.addEventListener('click', function (event) {
      var arrow = event.target.closest && event.target.closest('[data-step]');
      if (!arrow) return;
      step += +arrow.getAttribute('data-step');
      paint();
    });
    paint();
    return { period: current };
  }

  CBDraw.periodKeys = periodKeys;
  CBDraw.periodFill = periodFill;
  CBDraw.periodTitle = periodTitle;
  CBDraw.periodMount = periodMount;
})(typeof window !== 'undefined' ? window : globalThis);
