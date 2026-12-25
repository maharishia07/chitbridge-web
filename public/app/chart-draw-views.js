/* app/chart-draw-views.js — CBDraw part: ONE period chart with a view switch, and its period control (ACC-460, 2026-12-06).
 * ID        CHS002
 * OWNER     cb-ux-locale
 * RISK      plain
 * CARD 26-reporting-mis-and-bi/charts
 *
 * The owner, 6 Dec walk: a period chart offers Line (default) · Columns · Bars (horizontal) · Table; the viewer's choice is remembered; every month's value is shown WITH its currency symbol
 * (rotated upright on Line and Columns, at the bar end on Bars); the period is Financial year (default) · Last 13 months · Calendar year, stepped by ‹ ›.
 * ⭐ ONE CALCULATION: nothing here adds, rounds or compares money. The component takes a SERIES (months, each a figure or null); the text of a figure comes from opts.fmt
 *   (the caller's ONE shop-currency formatter, so the symbol is always there). A null month is blank (no value, no zero): future months and months before the books start.
 * OWNS      CBDraw.seriesCaption(points, opts) — the caption line · CBDraw.series(view, points, opts) — the svg or table of one view · CBDraw.seriesMount(host, points, opts) — switch + body + click per point + remembered choice ·
  CBDraw.seriesViews — the four view names · CBDraw.periodKeys(kind, today, step, fyStartMonth) — the 12/13 month keys of a period · CBDraw.periodFill(keys, values, bounds) — the series, blank where no books ·
 *           CBDraw.periodTitle(period, opts) — "FY 2026-27 (Apr 2026 to Mar 2027)" · CBDraw.periodMount(host, opts) — the period picker with ‹ › · CBDraw.remembered / remember — localStorage, guarded.
 * CALLED BY e2e/chart-draw-views.test.cjs · public/chart-sample.html (the sample panel); Bank home (ACC-459) and the Trend / overview month charts move onto it next — loaded AFTER engine/chart-draw.js (the core, which owns CBDraw.kit).
 * FLOW      series (+ fmt) in → svg / table html out → the viewer's pick remembered → click on a point calls opts.onPoint(point).
 * Point shape: { key 'YYYY-MM', label, value (as the caller carries it, minor units) | null, reason ('later' | 'before' | null: why a month is blank), title }.
 * Per-month hooks (optional, each takes the month key): hrefOf = a drill-down link on the point and the table month · colourOf = the point's colour · noteOf = a status word under the month (Line/Columns), after the value (Bars), in the last table column ·
 *   changeOf = the Change column's text, the caller's own (engine) figure, never worked out here. The caption (seriesCaption) names what is blank: later months · no books before a month. A caller passes opts.codes { view, period, step } (register codes, written as data-cbsid).
 */
(function (root) {
  'use strict';
  var CBDraw = root.CBDraw;
  if (!CBDraw || !CBDraw.kit) return; /* chart-draw.js loads first */
  var escape = CBDraw.kit.escape;
  var figure = CBDraw.kit.figure;

  var VIEWS = ['line', 'columns', 'bars', 'table'];
  var VIEW_WORDS = { line: 'Line', columns: 'Columns', bars: 'Bars', table: 'Table' };
  var PERIODS = ['fy', 'last13', 'calendar'];
  var PERIOD_WORDS = { fy: 'Financial year', last13: 'Last 13 months', calendar: 'Calendar year' };
  var TEXT_COLOUR = 'var(--ink,#2b2418)',
    LINE = 'var(--green-d,#1f6b46)',
    GRID = 'var(--line-3,#d8ccb0)',
    MUTED = 'var(--muted,#6f6450)';
  var CHART_WIDTH = 640,
    TOP = 84, LEVEL_TOP = 30,
    BOTTOM = 22,
    PLOT = 150; /* the top room holds the upright values: a figure with its symbol is about 70px at 11px type; level figures (opts.valueLabels 'ends') need one line, LEVEL_TOP */
  var INSIDE_TOP = 12; /* opts.valueLabels 'inside' (chart-draw-inside.js): the values sit in the bars, so columns need no label room on top */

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
  var isInside = function (opts) { return !!opts && opts.valueLabels === 'inside'; };
  /** 'inside' draws at the host's true width (opts.width), so the words keep their size on a phone; every other chart keeps the fixed frame */
  var widthOf = function (opts) { return (isInside(opts) && opts.width) || CHART_WIDTH; };
  /** a page's own svg style may stroke every text: an 'inside' chart says no stroke on its words */
  var noStroke = function (opts) { return isInside(opts) ? ';stroke:none' : ''; };
  var topOf = function (opts) { if (isInside(opts) && opts.view === 'columns') return INSIDE_TOP; return opts && (opts.valueLabels === 'ends' || (opts.axis && opts.view === 'line')) ? LEVEL_TOP : TOP; }; /* a line's amounts stand level, so it keeps no room for upright ones */ /* the room over the plot: upright figures need TOP, level figures one line, so the months and their words are not pushed out of a box that scrolls */
  /** the plot's height: the fixed one, or the taller one a caller of this render asked for */
  var plotOf = function (opts) { return (opts && opts.plot) || PLOT; };
  function rangeOf(points, opts) {
    var high = 0,
      lowest = 0;
    points.forEach(function (point) {
      var value = figure(point.value);
      if (value !== null) {
        high = Math.max(high, value);
        lowest = Math.min(lowest, value);
      }
    });
    if (opts && opts.axis) { high = opts.axis.high; lowest = opts.axis.low; } /* chart-draw-axis.js says where the scale starts and ends */
    return { high: high, lowest: lowest, span: high - lowest || 1, top: topOf(opts), plot: plotOf(opts) };
  }
  function textOf(point, opts, thin) {
    var value = figure(point.value);
    if (thin && opts.shownKeys && !opts.shownKeys[point.key]) return '';
    return value === null ? '' : opts.fmt(value);
  }
  /** the register code the caller gave a control of this chart (opts.codes { view · period · step }); '' when none: CBDraw knows no code of its own */
  function codeOf(opts, role) {
    return opts.codes && opts.codes[role] ? String(opts.codes[role]) : '';
  }
  /** a caller's per-month hook (hrefOf · colourOf · noteOf · changeOf) read for one point; null when the caller passed none */
  function hookOf(opts, name, point) {
    return typeof opts[name] === 'function' ? opts[name](point.key) : null;
  }
  /** the month's own colour from the caller (a status, a sign), else the one chart colour; never colour alone: the note and the value say it too */
  function colourFor(point, opts) {
    return hookOf(opts, 'colourOf', point) || LINE;
  }
  /** the month's drill-down link around a drawn point, when the caller gave one */
  function linked(point, inner, opts) {
    var href = figure(point.value) === null ? null : hookOf(opts, 'hrefOf', point);
    return href ? '<a href="' + escape(href) + '">' + inner + '</a>' : inner;
  }
  /* the status words are 10px mono (6px a character); two months' words keep half a blank between them */
  var NOTE_CHAR = 6, NOTE_GAP = 3, NOTE_LINE = 12;
  /** a status word broken at its blanks into lines no wider than its month; one word is never cut */
  function noteLines(note, room) {
    return String(note || '').split(' ').reduce(function (lines, word) { /* sum-ok: words gathered into lines, no money */
      var joined = lines.length ? lines[lines.length - 1] + ' ' + word : word;
      if (lines.length && joined.length * NOTE_CHAR <= room) lines[lines.length - 1] = joined;
      else if (word) lines.push(word);
      return lines;
    }, []);
  }
  /** the room the side amounts take at the left, the width of one month and the middle of a month */
  var leftOf = function (opts) { return (opts.axis && opts.axis.gutter) || 0; };
  var stepOf = function (points, opts) { return (widthOf(opts) - leftOf(opts)) / points.length; };
  var middleOf = function (index, points, opts) { return leftOf(opts) + (index + 0.5) * stepOf(points, opts); };
  /** how one chart's status words are set out: each month's lines, the rows of the tallest, and stagger = one word alone is wider than its month (a narrow box), so every second month stands below */
  function noteLayout(points, opts) {
    var room = stepOf(points, opts) - NOTE_GAP;
    var lines = points.map(function (point) { return noteLines(hookOf(opts, 'noteOf', point), room); });
    var rows = Math.max.apply(null, lines.map(function (own) { return own.length; }).concat(0));
    var stagger = lines.some(function (own) { return own.some(function (line) { return line.length * NOTE_CHAR > room; }); });
    return { lines: lines, rows: rows, stagger: stagger, below: rows ? NOTE_LINE * (rows * (stagger ? 2 : 1) - 1) + 14 : 0 };
  }
  /** the touch target of one point: a group the page's delegate reads (data-point), focusable, titled with the caller's words */
  function pointGroup(point, inner, opts) {
    return (
      '<g data-point="' + escape(point.key) + '" data-testid="' + escape(opts.tid + '-pt-' + point.key) + '" data-state="' + (figure(point.value) === null ? 'blank' : 'value') +
      '" tabindex="0" role="button" style="cursor:pointer"><title>' + escape(point.title || point.label || '') + '</title>' + linked(point, inner, opts) + '</g>'
    );
  }
  /** where a level figure stands: centred on its point, or held at the frame's edge when its width would cross it (a max-data shop's A$1,234,567.89 on the first month is never cut off; 11px mono is about 6.8px a character) */
  function levelAnchor(text, x) {
    var half = text.length * 3.4; return x - half < 0 ? { x: 0, anchor: 'start' } : x + half > CHART_WIDTH ? { x: CHART_WIDTH, anchor: 'end' } : { x: x, anchor: 'middle' };
  }
  /** the value, upright-rotated, standing on (x, y) and reading upwards */
  function upright(text, x, y, opts, anchor, aside) {
    if (text && opts.valueLabels === 'ends') {
      /* level figures (opts.valueLabels 'ends'): above the point; a figure BELOW the zero line stands beside its point (aside { y, dx }), to the left, so it never sits on the dot or the month words */
      var beside = !!aside, edge = beside ? { x: x - aside.dx, anchor: 'end' } : levelAnchor(text, x);
      return '<text x="' + edge.x.toFixed(1) + '" y="' + ((beside ? aside.y : y) + 4).toFixed(1) + '" text-anchor="' + edge.anchor + '" data-testid="' + escape(opts.tid + '-value') + '" style="font:11px var(--mono,monospace);fill:' + TEXT_COLOUR + '">' + escape(text) + '</text>';
    }
    return text
      ? '<text transform="rotate(-90 ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" x="' + x.toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="' + (anchor || 'start') +
          '" data-testid="' + escape(opts.tid + '-value') + '" style="font:11px var(--mono,monospace);fill:' + TEXT_COLOUR + noStroke(opts) + '">' + escape(text) + '</text>'
      : '';
  }
  /** the status word under a month, on as many lines as its layout says; it stays inside the box at both ends */
  function monthNote(lines, x, top, opts) {
    var long = Math.max.apply(null, lines.map(function (line) { return line.length; }));
    var at = (isInside(opts) ? Math.max(leftOf(opts) + long * 3, Math.min(x, widthOf(opts) - long * 3.1)) : x).toFixed(1); /* an 'inside' chart keeps the first and last month's words in the box */
    var body = lines.length > 1 ? lines.map(function (line, row) { return '<tspan x="' + at + '" dy="' + (row ? NOTE_LINE : 0) + '">' + escape(line) + (row < lines.length - 1 ? '<tspan style="font-size:0"> </tspan>' : '') + '</tspan>'; }).join('') : escape(lines[0]);
    return '<text x="' + at + '" y="' + top + '" text-anchor="middle" data-testid="' + escape(opts.tid + '-note') + '" style="font:600 10px var(--mono,monospace);fill:' + TEXT_COLOUR + noStroke(opts) + '">' + body + '</text>';
  }
  /** the month under its point, the caller's note (a status word) below it */
  function monthLabel(point, index, x, opts, layout) {
    var lines = layout.lines[index], foot = topOf(opts) + plotOf(opts);
    var down = layout.stagger && index % 2 ? layout.rows * NOTE_LINE : 0;
    return (
      '<text x="' + x.toFixed(1) + '" y="' + (foot + 15) + '" text-anchor="middle" style="font:10px var(--mono,monospace);fill:' + MUTED + noStroke(opts) + '">' + escape(point.label || '') + '</text>' +
      (lines.length ? monthNote(lines, x, foot + 29 + down, opts) : '')
    );
  }
  function chartHeight(points, opts, layout) {
    return topOf(opts) + plotOf(opts) + BOTTOM + layout.below;
  }
  function frame(inner, height, opts) {
    return (
      '<svg viewBox="0 0 ' + widthOf(opts) + ' ' + height + '" role="img" aria-label="' + escape(opts.aria || '') + '" data-testid="' + escape(opts.tid + '-chart') + '" data-view="' + escape(opts.view) +
      '" style="display:block;width:100%;height:auto;aspect-ratio:' + widthOf(opts) + '/' + height + ';max-width:760px;overflow:visible;stroke:none;fill:none">' + inner + '</svg>'
    );
  }
  function heightOf(value, range) {
    return range.top + ((range.high - value) / range.span) * range.plot;
  }
  function zeroLine(range, width) {
    var y = heightOf(0, range).toFixed(1);
    return '<line x1="0" x2="' + (width || CHART_WIDTH) + '" y1="' + y + '" y2="' + y + '" style="stroke:' + GRID + ';stroke-width:1"/>';
  }

  /* what chart-draw-inside.js draws with: this file's own geometry, never a second copy */
  CBDraw.seriesKit = { escape: escape, figure: figure, hookOf: hookOf, colourFor: colourFor, textOf: textOf, zeroLine: zeroLine, rangeOf: rangeOf, heightOf: heightOf, frame: frame, pointGroup: pointGroup, widthOf: widthOf, linked: linked, textColour: TEXT_COLOUR, muted: MUTED };

  /* ── the four views ── */
  /** a point of the line: filled, or open for a part period (opts.valueLabels 'inside') */
  function dotOf(point, x, y, opts) {
    var colour = colourFor(point, opts), look = isInside(opts) && point.hatch ? 'fill:var(--card,#fffdf8);stroke:' + colour + ';stroke-width:2' : 'fill:' + colour;
    return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" style="' + look + '"/>';
  }
  function lineView(points, opts) {
    var range = rangeOf(points, opts),
      amounts = CBDraw.axis.amounts(points, opts, range, function (index) { return middleOf(index, points, opts); }),
      step = stepOf(points, opts),
      path = '',
      penDown = false,
      dots = '';
    points.forEach(function (point, index) {
      var value = figure(point.value),
        x = middleOf(index, points, opts);
      if (value === null) {
        penDown = false;
        dots += pointGroup(point, '<rect x="' + (x - step / 2).toFixed(1) + '" y="' + range.top + '" width="' + step.toFixed(1) + '" height="' + PLOT + '" style="fill:transparent"/>', opts);
        return;
      }
      var y = heightOf(value, range);
      path += (penDown ? ' L' : ' M') + x.toFixed(1) + ' ' + y.toFixed(1);
      penDown = true;
      dots += pointGroup(point, dotOf(point, x, y, opts) + (amounts[point.key] || ''), opts);
    });
    var layout = noteLayout(points, opts), labels = points
      .map(function (point, index) {
        return monthLabel(point, index, middleOf(index, points, opts), opts, layout);
      })
      .join('');
    return frame(CBDraw.axis.ground(opts, range) + (path ? '<path d="' + path.trim() + '" style="fill:none;stroke:' + (opts.lineColour ? opts.lineColour() : LINE) + ';stroke-width:2"/>' : '') + dots + labels, chartHeight(points, opts, layout), opts);
  }
  function columnsView(points, asked) {
    var opts = isInside(asked) ? CBDraw.inside.tallerBothWays(points, asked) : asked,
      range = rangeOf(points, opts),
      step = stepOf(points, opts),
      width = Math.max(4, Math.floor(step * 0.6)),
      zero = heightOf(0, range);
    var body = points
      .map(function (point, index) {
        var value = figure(point.value),
          x = middleOf(index, points, opts);
        if (value === null) return pointGroup(point, '<rect x="' + (x - width / 2).toFixed(1) + '" y="' + (zero - 3).toFixed(1) + '" width="' + width + '" height="3" style="fill:none;stroke:' + GRID + ';stroke-dasharray:2 2"/>', opts);
        var height = Math.max(1, Math.abs(heightOf(value, range) - zero)),
          top = value >= 0 ? zero - height : zero;
        var at = 'x="' + (x - width / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + width + '" height="' + height.toFixed(1) + '"';
        if (isInside(opts)) return pointGroup(point, CBDraw.inside.column(point, { x: x, top: top, height: height, at: at }, range, opts), opts);
        var rect = '<rect ' + at + ' rx="2" style="fill:' + colourFor(point, opts) + '"/>';
        return pointGroup(point, rect + upright(textOf(point, opts, true), x, (value >= 0 ? top : zero) - 8, opts, null, value < 0 ? { y: zero + height / 2, dx: width / 2 + 6 } : null), opts);
      })
      .join('');
    var layout = noteLayout(points, opts), labels = points
      .map(function (point, index) {
        return monthLabel(point, index, middleOf(index, points, opts), opts, layout);
      })
      .join('');
    return frame(CBDraw.axis.ground(opts, range) + body + labels, chartHeight(points, opts, layout), opts);
  }
  function barsView(points, opts) {
    if (isInside(opts)) return CBDraw.inside.barsView(points, opts);
    var range = rangeOf(points, opts),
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
          label + '<rect x="' + x.toFixed(1) + '" y="' + (y + 4) + '" width="' + length.toFixed(1) + '" height="14" rx="2" style="fill:' + colourFor(point, opts) + '"/><text x="' + end.toFixed(1) + '" y="' + (y + 15) +
            '" data-testid="' + escape(opts.tid + '-value') + '" style="font:11px var(--mono,monospace);fill:' + TEXT_COLOUR + '">' + escape(textOf(point, opts) + (hookOf(opts, 'noteOf', point) ? ' · ' + hookOf(opts, 'noteOf', point) : '')) + '</text>',
          opts
        );
      })
      .join('');
    return frame(body, points.length * row, opts);
  }
  /** the scale rounds up past the highest column, so the plot grows by the same share and no column gets shorter than its words */
  function keepBars(list, options) {
    var own = rangeOf(list, Object.assign({}, options, { axis: null })).span;
    options.plot = Math.round(plotOf(options) * Math.max(1, (options.axis.high - options.axis.low) / own)); /* sum-ok: the plot's height on screen, no money figure */
  }
  /**
   * series(view, points, opts) → the svg of Line, Columns or Bars ('' for table: the Table is mounted by seriesMount through CBList). opts { fmt (minor → text WITH the currency symbol: required), tid, aria }.
   * An unknown view is Line. No points → ''.
   */
  function series(view, points, opts) {
    var list = points || [],
      options = Object.assign({ tid: 'cv', aria: '' }, opts || {}, { view: viewOf(view) });
    if (!list.length || typeof options.fmt !== 'function') return '';
    if (options.view === 'line' || options.view === 'columns') options.axis = CBDraw.axis.frame(list.map(function (point) { return figure(point.value); }), options, options.view === 'columns');
    if (options.view === 'columns' && options.axis) keepBars(list, options);
    var draw = { line: lineView, columns: columnsView, bars: barsView }[options.view];
    return draw ? draw(list, options) : ''; /* the Table is the list control's: seriesMount mounts it */
  }

  /* ── the type dropdown: a select at every width (Athi 6 Dec), never a segmented switch ── */
  var STYLE =
    '.cb-cv-head{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:0 0 8px}' +
    '.cb-cv-select{display:inline-block;max-width:100%;font:inherit;min-height:40px;border:1px solid var(--line-3,#d8ccb0);border-radius:8px;background:var(--card,#fffdf8);color:var(--ink,#2b2418);padding:0 8px}' +
        '.cb-cv-body,.cb-cv-caption{flex:0 0 100%;min-width:0}.cb-cv-caption{position:relative;z-index:1;margin:0 0 6px;line-height:1.4;white-space:normal;font-size:13px;color:var(--muted,#6f6450)}.cb-cv-note{color:var(--muted,#6f6450)}.cb-cv-period{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px}.cb-cv-period button{min-width:36px;min-height:36px}';
  function addStyle(doc) {
    if (!doc || doc.getElementById('cb-cv-style')) return;
    var style = doc.createElement('style');
    style.id = 'cb-cv-style';
    style.textContent = STYLE;
    doc.head.appendChild(style);
  }
  function captionHtml(points, opts) {
    var text = seriesCaption(points, opts);
    return text ? '<p class="cb-cv-caption" data-testid="' + escape(opts.tid + '-caption') + '">' + escape(text) + '</p>' : '';
  }
  function switchHtml(current, opts) {
    var words = Object.assign({}, VIEW_WORDS, opts.words || {});
    var options = VIEWS.map(function (name) {
      return '<option value="' + name + '"' + (name === current ? ' selected' : '') + '>' + escape(words[name]) + '</option>';
    }).join('');
    return (
      '<div class="cb-cv-head">' + (opts.title ? '<strong class="cb-cv-title" data-testid="' + escape(opts.tid + '-title') + '" style="flex:1 1 auto;margin-right:auto;min-width:0">' + escape(opts.title) + '</strong>' : '') + (opts.headHtml || '') + '<select class="cb-cv-select" data-cbsid="' + escape(codeOf(opts, 'view')) + '" aria-label="' + escape(words.group || 'Chart view') + '" data-testid="' + escape(opts.tid + '-select') + '">' + options + '</select></div>'
    );
  }
  /** the line under the controls: what the chart leaves blank and why (months still to come say it by standing empty, Athi 25 Dec), built from the series (a blank month's reason) and opts.firstKey / opts.monthWord; '' when nothing is blank */
  function seriesCaption(points, opts) {
    var options = opts || {},
      list = points || [],
      words = Object.assign({ before: 'no books before' }, options.words || {}),
      parts = [];
    if (list.some(function (point) { return point.reason === 'before'; })) {
      parts.push(words.before + (options.firstKey ? ' ' + (options.monthWord ? options.monthWord(options.firstKey) : options.firstKey) : ''));
    }
    return parts.join(' · ');
  }
  /**
   * seriesMount(host, points, opts) → { setPoints(points), view() } — paints the type dropdown and the chosen view into host, remembers a change under opts.storeKey,
   * and calls opts.onPoint(point) on a click (or Enter) on a month. opts { fmt, tid, aria, storeKey, storage, words, codes, onPoint, view (a first choice that beats the stored one), title (the heading of the head row), headHtml (the caller's own controls, in the same row), valueLabels 'ends' (level figures on the first, last and highest point only) or 'inside' (every value on its bar, a point with hatch drawn as a part period, drawn at opts.width), firstView (the view before the viewer picks one) }.
   */
  /** the clicks, the keyboard and the type select of one mounted chart: a point is read from the state, a choice goes to the caller's choose */
  function wireSeries(host, state, options, choose) {
    function pointOf(target) {
      var hit = target.closest ? target.closest('[data-point]') : null;
      return hit ? state.points.filter(function (point) { return point.key === hit.getAttribute('data-point'); })[0] : null;
    }
    host.addEventListener('click', function (event) {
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
  }
  /** the keys that carry a level figure on a chart with opts.valueLabels 'ends': the first, the last and the highest point that has a value */
  function endsOf(points) {
    var shown = {}, high = null;
    points.forEach(function (point) {
      if (figure(point.value) !== null && (high === null || figure(point.value) > figure(high.value))) high = point;
    });
    var valued = points.filter(function (point) { return figure(point.value) !== null; });
    [valued[0], valued[valued.length - 1], high].forEach(function (point) { if (point) shown[point.key] = true; });
    return shown;
  }
  function seriesMount(host, list, opts) {
    var options = Object.assign({ tid: 'cv', storeKey: 'cb.chartView' }, opts || {});
    var state = { points: list || [], view: viewOf(options.view || remembered(options.storeKey, options.firstView || 'line', options.storage)) };
    addStyle(host.ownerDocument);
    function paint() {
      options.shownKeys = options.valueLabels === 'ends' ? endsOf(state.points) : null;
      host.innerHTML = switchHtml(state.view, options) + captionHtml(state.points, options) + '<div class="cb-cv-body" data-testid="' + escape(options.tid + '-body') + '">' + series(state.view, state.points, options) + '</div>';
      if (state.view === 'table' && state.points.length) CBDraw.tableMount(host.querySelector('.cb-cv-body'), state.points, options); /* chart-draw-table.js */
    }
    function choose(name) {
      state.view = viewOf(name);
      remember(options.storeKey, state.view, options.storage);
      paint();
    }
    wireSeries(host, state, options, choose);
    paint();
    return {
      setOptions: function (next) {
        Object.assign(options, next || {});
      },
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
    var kind = remembered(options.storeKey, 'fy', options.storage),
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

  /** ACC-499: { from, to } = first and last point with a value or a last-year line (null when none): blank months at either end are not drawn, a gap inside stays a tick */
  CBDraw.dataSpan = function (points) { var at = []; (points || []).forEach(function (point, i) { if (point.value != null || point.line != null) at.push(i); }); return at.length ? { from: at[0], to: at[at.length - 1] } : null; };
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
