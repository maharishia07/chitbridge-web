/* engine/chart-draw-views.js — CBDraw part: ONE period chart with a view switch, and its period control (ACC-460, 2026-12-06).
 * ID        CHS002
 * OWNER     cb-ux-locale
 * RISK      plain
 * CARD 26-reporting-mis-and-bi/charts
 *
 * Athi, 6 Dec walk: a period chart offers Line (default) · Columns · Bars (horizontal) · Table; the viewer's choice is remembered; every month's value is shown WITH its currency symbol
 * (rotated upright on Line and Columns, at the bar end on Bars); the period is Financial year (default) · Last 13 months · Calendar year, stepped by ‹ ›.
 * ⭐ ONE CALCULATION: nothing here adds, rounds or compares money. The component takes a SERIES (months, each a figure or null); the text of a figure comes from opts.fmt
 *   (the caller's ONE shop-currency formatter, so the symbol is always there). A null month is blank (no value, no zero): future months and months before the books start.
 * OWNS      CBDraw.series(view, points, opts) — the svg or table of one view · CBDraw.seriesMount(host, points, opts) — switch + body + click per point + remembered choice ·
 *           CBDraw.seriesViews — the four view names · CBDraw.periodKeys(kind, today, step, fyStartMonth) — the 12/13 month keys of a period · CBDraw.periodFill(keys, values, bounds) — the series, blank where no books ·
 *           CBDraw.periodTitle(period, opts) — "FY 2026-27 (Apr 2026 to Mar 2027)" · CBDraw.periodMount(host, opts) — the period picker with ‹ › · CBDraw.remembered / remember — localStorage, guarded.
 * CALLED BY e2e/chart-draw-views.test.cjs · public/chart-sample.html (the sample panel); Bank home (ACC-459) and the Trend / overview month charts move onto it next — loaded AFTER engine/chart-draw.js (the core, which owns CBDraw.kit).
 * FLOW      series (+ fmt) in → svg / table html out → the viewer's pick remembered → click on a point calls opts.onPoint(point).
 * Point shape: { key 'YYYY-MM', label, value (as the caller carries it, minor units) | null, title }. A caller passes opts.codes { switch, view, period } (register codes, written as data-cbsid).
 */
(function (root) {
  'use strict';
  var CBDraw = root.CBDraw;
  if (!CBDraw || !CBDraw.kit) return; /* chart-draw.js loads first */
  var escape = CBDraw.kit.escape;
  var figure = CBDraw.kit.figure;
  var codeAttr = CBDraw.kit.codeAttr;

  var VIEWS = ['line', 'columns', 'bars', 'table'];
  var VIEW_WORDS = { line: 'Line', columns: 'Columns', bars: 'Bars', table: 'Table' };
  var PERIODS = ['fy', 'last13', 'calendar'];
  var PERIOD_WORDS = { fy: 'Financial year', last13: 'Last 13 months', calendar: 'Calendar year' };
  var TEXT_COLOUR = 'var(--ink,#2b2418)',
    LINE = 'var(--green-d,#1f6b46)',
    GRID = 'var(--line-3,#d8ccb0)',
    MUTED = 'var(--muted,#6f6450)';
  var CHART_WIDTH = 640,
    TOP = 84,
    BOTTOM = 22,
    PLOT = 150; /* the top room holds the upright values: a figure with its symbol is about 70px at 11px type */

  /** logs a quiet failure through the page's cbQuiet when it has one (the person sees the default instead) */
  function quiet(words, failure) {
    if (typeof root.cbQuiet === 'function') root.cbQuiet(words, failure);
  }
  /* ── the remembered choice (per viewer; storage may be absent or throw, then the default holds) ── */
  function viewOf(name) {
    return VIEWS.indexOf(name) < 0 ? 'line' : name;
  }
  /** what the viewer chose last, or the fallback when nothing is stored or the storage throws */
  function remembered(storeKey, fallback, storage) {
    try {
      var found = (storage || root.localStorage).getItem(storeKey);
      return found === null || found === undefined ? fallback : found;
    } catch (storageGone) {
      quiet('chart view: the stored choice could not be read, the default holds', storageGone);
      return fallback;
    }
  }
  /** keeps the choice; false when the storage refuses (the choice then lasts the visit only) */
  function remember(storeKey, value, storage) {
    try {
      (storage || root.localStorage).setItem(storeKey, value);
      return true;
    } catch (storageGone) {
      quiet('chart view: the choice could not be kept, it lasts this visit', storageGone);
      return false;
    }
  }

  /* ── geometry shared by the three pictures ── */
  function rangeOf(points) {
    var high = 0,
      lowest = 0;
    points.forEach(function (point) {
      var value = figure(point.value);
      if (value !== null) {
        high = Math.max(high, value);
        lowest = Math.min(lowest, value);
      }
    });
    return { high: high, lowest: lowest, span: high - lowest || 1 };
  }
  function textOf(point, opts) {
    var value = figure(point.value);
    return value === null ? '' : opts.fmt(value);
  }
  /** the touch target of one point: a group the page's delegate reads (data-point), focusable, titled with the caller's words */
  function pointGroup(point, inner, opts) {
    return (
      '<g data-point="' + escape(point.key) + '" data-testid="' + escape(opts.tid + '-pt-' + point.key) + '" data-state="' + (figure(point.value) === null ? 'blank' : 'value') +
      '" tabindex="0" role="button" style="cursor:pointer"><title>' + escape(point.title || point.label || '') + '</title>' + inner + '</g>'
    );
  }
  /** the value, upright-rotated, standing on (x, y) and reading upwards */
  function upright(text, x, y, opts, anchor) {
    return text
      ? '<text transform="rotate(-90 ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" x="' + x.toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="' + (anchor || 'start') +
          '" data-testid="' + escape(opts.tid + '-value') + '" style="font:11px var(--mono,monospace);fill:' + TEXT_COLOUR + '">' + escape(text) + '</text>'
      : '';
  }
  function monthLabel(point, x) {
    return '<text x="' + x.toFixed(1) + '" y="' + (TOP + PLOT + 15) + '" text-anchor="middle" style="font:10px var(--mono,monospace);fill:' + MUTED + '">' + escape(point.label || '') + '</text>';
  }
  function frame(inner, height, opts) {
    return (
      '<svg viewBox="0 0 ' + CHART_WIDTH + ' ' + height + '" role="img" aria-label="' + escape(opts.aria || '') + '" data-testid="' + escape(opts.tid + '-chart') + '" data-view="' + escape(opts.view) +
      '" style="display:block;width:100%;height:auto;aspect-ratio:' + CHART_WIDTH + '/' + height + ';overflow:visible;stroke:none;fill:none">' + inner + '</svg>'
    );
  }
  function heightOf(value, range) {
    return TOP + ((range.high - value) / range.span) * PLOT;
  }
  function zeroLine(range) {
    var y = heightOf(0, range).toFixed(1);
    return '<line x1="0" x2="' + CHART_WIDTH + '" y1="' + y + '" y2="' + y + '" style="stroke:' + GRID + ';stroke-width:1"/>';
  }

  /* ── the four views ── */
  function lineView(points, opts) {
    var range = rangeOf(points),
      step = CHART_WIDTH / points.length,
      path = '',
      penDown = false,
      dots = '';
    points.forEach(function (point, index) {
      var value = figure(point.value),
        x = index * step + step / 2;
      if (value === null) {
        penDown = false;
        dots += pointGroup(point, '<rect x="' + (x - step / 2).toFixed(1) + '" y="' + TOP + '" width="' + step.toFixed(1) + '" height="' + PLOT + '" style="fill:transparent"/>', opts);
        return;
      }
      var y = heightOf(value, range);
      path += (penDown ? ' L' : ' M') + x.toFixed(1) + ' ' + y.toFixed(1);
      penDown = true;
      dots += pointGroup(point, '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" style="fill:' + LINE + '"/>' + upright(textOf(point, opts), x, y - 10, opts), opts);
    });
    var labels = points
      .map(function (point, index) {
        return monthLabel(point, index * step + step / 2);
      })
      .join('');
    return frame(zeroLine(range) + (path ? '<path d="' + path.trim() + '" style="fill:none;stroke:' + LINE + ';stroke-width:2"/>' : '') + dots + labels, TOP + PLOT + BOTTOM, opts);
  }
  function columnsView(points, opts) {
    var range = rangeOf(points),
      step = CHART_WIDTH / points.length,
      width = Math.max(4, Math.floor(step * 0.6)),
      zero = heightOf(0, range);
    var body = points
      .map(function (point, index) {
        var value = figure(point.value),
          x = index * step + step / 2;
        if (value === null) return pointGroup(point, '<rect x="' + (x - width / 2).toFixed(1) + '" y="' + (zero - 3).toFixed(1) + '" width="' + width + '" height="3" style="fill:none;stroke:' + GRID + ';stroke-dasharray:2 2"/>', opts);
        var height = Math.max(1, Math.abs(heightOf(value, range) - zero)),
          top = value >= 0 ? zero - height : zero;
        var rect = '<rect x="' + (x - width / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + width + '" height="' + height.toFixed(1) + '" rx="2" style="fill:' + LINE + '"/>';
        return pointGroup(point, rect + upright(textOf(point, opts), x, (value >= 0 ? top : zero) - 8, opts), opts);
      })
      .join('');
    var labels = points
      .map(function (point, index) {
        return monthLabel(point, index * step + step / 2);
      })
      .join('');
    return frame(zeroLine(range) + body + labels, TOP + PLOT + BOTTOM, opts);
  }
  function barsView(points, opts) {
    var range = rangeOf(points),
      row = 24,
      labelW = 64,
      endW = 96,
      area = CHART_WIDTH - labelW - endW,
      zero = labelW + (-range.lowest / range.span) * area;
    var body = points
      .map(function (point, index) {
        var value = figure(point.value),
          y = index * row,
          label = '<text x="0" y="' + (y + 15) + '" style="font:10px var(--mono,monospace);fill:' + MUTED + '">' + escape(point.label || '') + '</text>';
        if (value === null) return pointGroup(point, label, opts);
        var length = Math.max(1, (Math.abs(value) / range.span) * area),
          x = value >= 0 ? zero : zero - length,
          end = value >= 0 ? zero + length + 6 : zero + 6;
        return pointGroup(
          point,
          label + '<rect x="' + x.toFixed(1) + '" y="' + (y + 4) + '" width="' + length.toFixed(1) + '" height="14" rx="2" style="fill:' + LINE + '"/><text x="' + end.toFixed(1) + '" y="' + (y + 15) +
            '" data-testid="' + escape(opts.tid + '-value') + '" style="font:11px var(--mono,monospace);fill:' + TEXT_COLOUR + '">' + escape(textOf(point, opts)) + '</text>',
          opts
        );
      })
      .join('');
    return frame(body, points.length * row, opts);
  }
  function tableView(points, opts) {
    var rows = points
      .map(function (point) {
        var text = textOf(point, opts);
        return '<tr data-point="' + escape(point.key) + '"><th scope="row">' + escape(point.label || '') + '</th><td data-testid="' + escape(opts.tid + '-value') + '">' + (text ? escape(text) : '—') + '</td></tr>';
      })
      .join('');
    return '<table data-testid="' + escape(opts.tid + '-table') + '" data-view="table" class="cb-cv-table"><caption>' + escape(opts.aria || '') + '</caption>' + rows + '</table>';
  }

  /**
   * series(view, points, opts) → svg or table html. opts { fmt (minor → text WITH the currency symbol: required), tid, aria }.
   * An unknown view is Line. No points → ''.
   */
  function series(view, points, opts) {
    var list = points || [],
      options = Object.assign({ tid: 'cv', aria: '' }, opts || {}, { view: viewOf(view) });
    if (!list.length || typeof options.fmt !== 'function') return '';
    var draw = { line: lineView, columns: columnsView, bars: barsView, table: tableView }[options.view];
    return draw(list, options);
  }

  /* ── the switch: segmented on a desktop, a dropdown at phone width (CSS only; both hold the one choice) ── */
  var STYLE =
    '.cb-cv-head{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:0 0 8px}' +
    '.cb-cv-switch{display:inline-flex;border:1px solid var(--line-3,#d8ccb0);border-radius:8px;overflow:hidden}' +
    '.cb-cv-switch button{font:inherit;font-size:13px;padding:6px 12px;min-height:36px;border:0;background:var(--card,#fffdf8);color:var(--ink,#2b2418);cursor:pointer}' +
    '.cb-cv-switch button[aria-pressed=true]{background:var(--green-d,#1f6b46);color:var(--on-accent,#fff)}' +
    '.cb-cv-select{display:none;font:inherit;min-height:40px;border:1px solid var(--line-3,#d8ccb0);border-radius:8px;background:var(--card,#fffdf8);color:var(--ink,#2b2418);padding:0 8px}' +
    '.cb-cv-table{width:100%;border-collapse:collapse}.cb-cv-table th,.cb-cv-table td{padding:6px 8px;border-bottom:1px solid var(--line-3,#d8ccb0);text-align:left}.cb-cv-table td{text-align:right}' +
    '.cb-cv-period{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px}.cb-cv-period button{min-width:36px;min-height:36px}' +
    '@media (max-width:520px){.cb-cv-switch{display:none}.cb-cv-select{display:inline-block}.cb-cv-head{justify-content:stretch}}';
  function addStyle(doc) {
    if (!doc || doc.getElementById('cb-cv-style')) return;
    var style = doc.createElement('style');
    style.id = 'cb-cv-style';
    style.textContent = STYLE;
    doc.head.appendChild(style);
  }
  function switchHtml(current, opts) {
    var words = Object.assign({}, VIEW_WORDS, opts.words || {});
    var buttons = VIEWS.map(function (name) {
      return '<button type="button" data-view-pick="' + name + '" aria-pressed="' + (name === current) + '" data-testid="' + escape(opts.tid + '-pick-' + name) + '">' + escape(words[name]) + '</button>';
    }).join('');
    var options = VIEWS.map(function (name) {
      return '<option value="' + name + '"' + (name === current ? ' selected' : '') + '>' + escape(words[name]) + '</option>';
    }).join('');
    return (
      '<div class="cb-cv-head"' + codeAttr(opts.codes, 'switch') + '><div class="cb-cv-switch" role="group" aria-label="' + escape(words.group || 'Chart view') + '">' + buttons +
      '</div><select class="cb-cv-select" aria-label="' + escape(words.group || 'Chart view') + '" data-testid="' + escape(opts.tid + '-select') + '">' + options + '</select></div>'
    );
  }
  /**
   * seriesMount(host, points, opts) → { setPoints(points), view() } — paints the switch and the chosen view into host, remembers a change under opts.storeKey,
   * and calls opts.onPoint(point) on a click (or Enter) on a month. opts { fmt, tid, aria, storeKey, storage, words, codes, onPoint, view (a first choice that beats the stored one) }.
   */
  function seriesMount(host, list, opts) {
    var options = Object.assign({ tid: 'cv', storeKey: 'cb.chartView' }, opts || {});
    var state = { points: list || [], view: viewOf(options.view || remembered(options.storeKey, 'line', options.storage)) };
    addStyle(host.ownerDocument);
    function paint() {
      host.innerHTML = switchHtml(state.view, options) + '<div data-testid="' + escape(options.tid + '-body') + '">' + series(state.view, state.points, options) + '</div>';
    }
    function choose(name) {
      state.view = viewOf(name);
      remember(options.storeKey, state.view, options.storage);
      paint();
    }
    function pointOf(target) {
      var hit = target.closest ? target.closest('[data-point]') : null;
      return hit ? state.points.filter(function (point) { return point.key === hit.getAttribute('data-point'); })[0] : null;
    }
    host.addEventListener('click', function (event) {
      var pick = event.target.closest && event.target.closest('[data-view-pick]');
      if (pick) return choose(pick.getAttribute('data-view-pick'));
      var point = pointOf(event.target);
      if (point && options.onPoint) options.onPoint(point);
    });
    host.addEventListener('change', function (event) {
      if (event.target.classList && event.target.classList.contains('cb-cv-select')) choose(event.target.value);
    });
    host.addEventListener('keydown', function (event) {
      var point = event.key === 'Enter' ? pointOf(event.target) : null;
      if (point && options.onPoint) options.onPoint(point);
    });
    paint();
    return {
      setPoints: function (next) {
        state.points = next || [];
        paint();
      },
      view: function () {
        return state.view;
      }
    };
  }

  /* ── the period: which months, the title that names them, the blank where there are no books ── */
  function keyOf(year, month) {
    return year + '-' + (month < 10 ? '0' : '') + month;
  }
  function monthsFrom(year, month, count) {
    var keys = [];
    for (var at = 0; at < count; at++) {
      var total = year * 12 + (month - 1) + at;
      keys.push(keyOf(Math.floor(total / 12), (total % 12) + 1));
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
      start = fyStartMonth || 1,
      chosen = PERIODS.indexOf(kind) < 0 ? 'fy' : kind;
    if (chosen === 'calendar') return { kind: chosen, step: moved, keys: monthsFrom(today.year + moved, 1, 12) };
    if (chosen === 'last13') {
      var back = today.year * 12 + (today.month - 1) + moved * 12 - 12;
      return { kind: chosen, step: moved, keys: monthsFrom(Math.floor(back / 12), (back % 12) + 1, 13) };
    }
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
      var outside = (range.last && key > range.last) || (range.first && key < range.first);
      var carried = outside || !values ? null : figure(values[key]);
      return { key: key, label: labelOf ? labelOf(key) : key.slice(2), value: carried, title: labelOf ? labelOf(key, 'long') : key };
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
   * periodMount(host, opts) → { period() } — the picker: a dropdown (Financial year · Last 13 months · Calendar year) and ‹ ›, remembered under opts.storeKey; calls opts.onChange(period, title).
   * opts { today, fyStartMonth, storeKey, storage, words, monthWord, codes, tid, onChange }.
   */
  function periodMount(host, opts) {
    var options = Object.assign({ tid: 'cp', storeKey: 'cb.chartPeriod' }, opts || {});
    var words = Object.assign({}, PERIOD_WORDS, options.words || {});
    var kind = remembered(options.storeKey, 'fy', options.storage),
      step = 0;
    addStyle(host.ownerDocument);
    function current() {
      return periodKeys(kind, options.today, step, options.fyStartMonth);
    }
    function paint() {
      var period = current(),
        pick = PERIODS.map(function (name) {
          return '<option value="' + name + '"' + (name === period.kind ? ' selected' : '') + '>' + escape(words[name]) + '</option>';
        }).join('');
      host.innerHTML =
        '<div class="cb-cv-period"' + codeAttr(options.codes, 'period') + '><select class="cb-cv-select cb-cv-kind" style="display:inline-block" aria-label="' + escape(words.group || 'Period') + '" data-testid="' + escape(options.tid + '-kind') + '">' + pick +
        '</select><button type="button" data-step="-1" aria-label="' + escape(words.earlier || 'Earlier') + '" data-testid="' + escape(options.tid + '-earlier') + '">‹</button><button type="button" data-step="1" aria-label="' + escape(words.later || 'Later') +
        '" data-testid="' + escape(options.tid + '-later') + '">›</button><strong data-testid="' + escape(options.tid + '-title') + '">' + escape(periodTitle(period, options)) + '</strong></div>';
      if (options.onChange) options.onChange(period, periodTitle(period, options));
    }
    host.addEventListener('change', function (event) {
      if (!event.target.classList || !event.target.classList.contains('cb-cv-kind')) return;
      kind = PERIODS.indexOf(event.target.value) < 0 ? 'fy' : event.target.value;
      step = 0;
      remember(options.storeKey, kind, options.storage);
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

  CBDraw.series = series;
  CBDraw.seriesMount = seriesMount;
  CBDraw.seriesViews = VIEWS.slice();
  CBDraw.periodKeys = periodKeys;
  CBDraw.periodFill = periodFill;
  CBDraw.periodTitle = periodTitle;
  CBDraw.periodMount = periodMount;
  CBDraw.remembered = remembered;
  CBDraw.remember = remember;
})(typeof window !== 'undefined' ? window : globalThis);
