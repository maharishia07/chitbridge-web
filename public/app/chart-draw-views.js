/* app/chart-draw-views.js — CBDraw part: ONE period chart with a view switch, (ACC-460, 2026-12-06).
 * ID        CHS002
 * OWNER     cb-ux-locale
 * RISK      plain
 * CARD 26-reporting-mis-and-bi/charts
 *
 * The owner, 6 Dec walk: a period chart offers Line (default) · Columns · Bars (horizontal) · Table; the viewer's choice is remembered; every month's value is shown WITH its currency symbol
 * (level on Line and Columns, at the column or bar end); the period is Financial year (default) · Last 13 months · Calendar year, stepped by ‹ ›.
 * ⭐ ONE CALCULATION: nothing here adds, rounds or compares money. The component takes a SERIES (months, each a figure or null); the text of a figure comes from opts.fmt
 *   (the caller's ONE shop-currency formatter, so the symbol is always there). A null month is blank (no value, no zero): future months and months before the books start.
 * OWNS      CBDraw.seriesCaption(points, opts) — the caption line · CBDraw.series(view, points, opts) — the svg or table of one view · CBDraw.seriesMount(host, points, opts) — switch + body + click per point + remembered choice ·
  CBDraw.seriesViews — the four view names · the period picker and its months are chart-draw-period.js · CBDraw.remembered / remember — localStorage, guarded.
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
  var TEXT_COLOUR = 'var(--ink,#2b2418)',
    LINE = 'var(--green-d,#1f6b46)',
    GRID = 'var(--line-3,#d8ccb0)',
    MUTED = 'var(--muted,#6f6450)';
  var CHART_WIDTH = 640,
    TOP = 84, LEVEL_TOP = 30,
    BOTTOM = 22,
    PLOT = 150; /* every amount stands level: one line over the plot is LEVEL_TOP */
  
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
  var AMOUNT_CHAR = 6.8, AMOUNT_LINE = 12, BOTH_WAYS_PLOT = 230; /* one 11px mono character and one line of amounts; bars both ways take a taller plot */
  var isInside = function (opts) { return !!opts && opts.valueLabels === 'inside'; };
  /** 'inside' draws at the host's true width (opts.width), so the words keep their size on a phone; every other chart keeps the fixed frame */
  var widthOf = function (opts) { return (isInside(opts) && opts.width) || (opts && opts.fitWidth) || CHART_WIDTH; };
  /** a page's own svg style may stroke every text: an 'inside' chart says no stroke on its words */
  var noStroke = function (opts) { return isInside(opts) ? ';stroke:none' : ''; };
  var topOf = function (opts) { if (opts && opts.view === 'columns') return LEVEL_TOP + (opts.over || 0); return opts && (opts.valueLabels === 'ends' || (opts.axis && opts.view === 'line')) ? LEVEL_TOP : TOP; }; /* amounts stand level, one line over the plot, two where neighbours would meet */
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
  function textOf(point, opts) {
    var value = figure(point.value);
    return value === null ? '' : opts.fmt(value);
  }
  /** the amount written at a point or a column: the caller's words without the currency sign, which the headline and the side amounts say (a chart has one currency) */
  function pointText(point, opts) {
    var words = textOf(point, opts);
    return opts.currency ? words.replace(/^([-\u2212(]?)\s*[^\d\-\u2212(]+(?=[-\u2212]?\d)/, '$1') : words;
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
  /** the month names under the plot. Where a full name is wider than its month: the name alone, the year under it once; where even that is too wide, every second or third month, counted back from the latest */
  function monthNames(points, opts) {
    var step = stepOf(points, opts), full = points.map(function (point) { return String(point.label || ''); });
    var wide = function (texts) { return Math.max.apply(null, texts.map(function (text) { return text.length; }).concat(0)) * NOTE_CHAR + NOTE_GAP; };
    if (wide(full) <= step) return { names: full, years: [], below: 0 };
    var parts = full.map(function (text) { return /^(.*) (\d{2}|\d{4})$/.exec(text) || [text, text, '']; });
    var every = Math.max(1, Math.ceil(wide(parts.map(function (part) { return part[1]; })) / step)), said = '', years = [];
    var names = parts.map(function (part, index) {
      if ((points.length - 1 - index) % every) return ''; /* sum-ok: which month, by its place; no money */
      if (part[2] !== said) { said = part[2]; years[index] = said.length === 2 ? '20' + said : said; } /* four figures: "26" under "Jan" reads as a day */
      return part[1];
    });
    return { names: names, years: years, below: years.length ? NOTE_LINE : 0 };
  }
  /** how one chart's status words are set out: each month's lines, the rows of the tallest, and stagger = one word alone is wider than its month (a narrow box), so every second month stands below */
  function noteLayout(points, opts) {
    var room = stepOf(points, opts) - NOTE_GAP;
    var lines = points.map(function (point) { return noteLines(hookOf(opts, 'noteOf', point), room); });
    var rows = Math.max.apply(null, lines.map(function (own) { return own.length; }).concat(0));
    var stagger = lines.some(function (own) { return own.some(function (line) { return line.length * NOTE_CHAR > room; }); });
    var month = monthNames(points, opts);
    return { lines: lines, rows: rows, stagger: stagger, month: month, below: month.below + (opts.under || 0) + (rows ? NOTE_LINE * (rows * (stagger ? 2 : 1) - 1) + 14 : 0) };
  }
  /** the touch target of one point: a group the page's delegate reads (data-point), focusable, titled with the caller's words */
  function pointGroup(point, inner, opts) {
    return (
      '<g data-point="' + escape(point.key) + '" data-testid="' + escape(opts.tid + '-pt-' + point.key) + '" data-state="' + (figure(point.value) === null ? 'blank' : 'value') +
      '" tabindex="0" role="button" style="cursor:pointer"><title>' + escape(point.title || point.label || '') + '</title>' + linked(point, inner, opts) + '</g>'
    );
  }
  /** where a level figure stands: centred on its point, or held at the frame's edge when its width would cross it (a max-data shop's A$1,234,567.89 on the first month is never cut off; 11px mono is about 6.8px a character) */
  function levelAnchor(text, x, left, right) {
    var half = text.length * 3.4; return x - half < left ? { x: left, anchor: 'start' } : x + half > right ? { x: right, anchor: 'end' } : { x: x, anchor: 'middle' };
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
    var lines = layout.lines[index], foot = topOf(opts) + plotOf(opts) + (opts.under || 0), year = layout.month.years[index];
    var muted = function (y, words) { return '<text x="' + x.toFixed(1) + '" y="' + y + '" text-anchor="middle" style="font:10px var(--mono,monospace);fill:' + MUTED + noStroke(opts) + '">' + escape(words) + '</text>'; };
    var down = layout.stagger && index % 2 ? layout.rows * NOTE_LINE : 0;
    return (
      (layout.month.names[index] ? muted(foot + 15, layout.month.names[index]) : '') + (year ? muted(foot + 15 + NOTE_LINE, year) : '') +
      (lines.length ? monthNote(lines, x, foot + 29 + layout.month.below + down, opts) : '')
    );
  }
  function chartHeight(points, opts, layout) {
    return topOf(opts) + plotOf(opts) + BOTTOM + layout.below;
  }
  function frame(inner, height, opts) {
    return (
      '<svg viewBox="0 0 ' + widthOf(opts) + ' ' + height + '" role="img" aria-label="' + escape(opts.aria || '') + '" data-testid="' + escape(opts.tid + '-chart') + '" data-view="' + escape(opts.view) +
      '" style="display:block;width:100%;height:auto;aspect-ratio:' + widthOf(opts) + '/' + height + ';max-width:' + Math.max(760, widthOf(opts)) + 'px;overflow:visible;stroke:none;fill:none">' + inner + '</svg>'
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
  CBDraw.seriesKit = { codeOf: codeOf, addStyle: addStyle, escape: escape, figure: figure, hookOf: hookOf, colourFor: colourFor, textOf: textOf, pointText: pointText, zeroLine: zeroLine, rangeOf: rangeOf, heightOf: heightOf, frame: frame, pointGroup: pointGroup, widthOf: widthOf, linked: linked, textColour: TEXT_COLOUR, muted: MUTED };

  /* ── the four views ── */
  /** a point of the line: filled, or open for a part period (opts.valueLabels 'inside') */
  function dotOf(point, x, y, opts) {
    var colour = colourFor(point, opts), look = isInside(opts) && point.hatch ? 'fill:var(--card,#fffdf8);stroke:' + colour + ';stroke-width:2' : 'fill:' + colour;
    return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" style="' + look + '"/>';
  }
  /** the soft area under each unbroken run of the line, down to the zero line, or to the foot of the plot when zero is off the scale */
  function areaUnder(runs, range, colour, tid) {
    var floor = heightOf(Math.min(Math.max(0, range.lowest), range.high), range).toFixed(1); /* sum-ok: where the area ends on the drawing: zero, held inside the scale */
    return runs.filter(function (run) { return run.length > 1; }).map(function (run) {
      return '<path data-testid="' + escape(tid + '-area') + '" d="M' + run[0].x + ' ' + floor + ' L' + run.map(function (at) { return at.x + ' ' + at.y; }).join(' L') + ' L' + run[run.length - 1].x + ' ' + floor + ' Z" style="fill:' + colour + ';fill-opacity:.12;stroke:none"/>';
    }).join('');
  }
  function lineView(points, opts) {
    var range = rangeOf(points, opts),
      amounts = CBDraw.axis.amounts(points, opts, range, function (index) { return middleOf(index, points, opts); }),
      step = stepOf(points, opts),
      path = '',
      runs = [],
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
      if (!penDown) runs.push([]);
      runs[runs.length - 1].push({ x: x.toFixed(1), y: y.toFixed(1) });
      penDown = true;
      dots += pointGroup(point, dotOf(point, x, y, opts) + (amounts[point.key] || ''), opts);
    });
    var layout = noteLayout(points, opts), labels = points
      .map(function (point, index) {
        return monthLabel(point, index, middleOf(index, points, opts), opts, layout);
      })
      .join('');
    var colour = opts.lineColour ? opts.lineColour() : LINE;
    return frame(CBDraw.axis.ground(opts, range) + areaUnder(runs, range, colour, opts.tid) + (path ? '<path d="' + path.trim() + '" style="fill:none;stroke:' + colour + ';stroke-width:2"/>' : '') + dots + labels, chartHeight(points, opts, layout), opts);
  }
  /** would neighbouring columns' amounts meet on one line, or even on two */
  function columnLevels(points, opts) {
    var long = points.map(function (point) { return pointText(point, opts).length * AMOUNT_CHAR; }), step = stepOf(points, opts); /* sum-ok: pixels of an amount on the drawing, no money */
    var close = function (apart) { return long.some(function (wide, at) { return at >= apart && (wide + long[at - apart]) / 2 + 4 > step * apart; }); }; /* sum-ok: pixels of two amounts side by side, no money */
    return { meet: close(2) };
  }
  /** the box of each column amount: level, at its column's own end (above a gain, below a loss); one that would meet an earlier one stands a line further out */
  function columnSpots(points, opts) {
    var range = rangeOf(points, opts), zero = heightOf(0, range), placed = [];
    return points.map(function (point, index) {
      var value = figure(point.value), text = pointText(point, opts);
      if (value === null || !text) return null;
      var spot = levelAnchor(text, middleOf(index, points, opts), leftOf(opts), widthOf(opts)), wide = text.length * AMOUNT_CHAR; /* sum-ok: pixels of an amount on the drawing, no money */
      var left = spot.x - (spot.anchor === 'start' ? 0 : spot.anchor === 'end' ? wide : wide / 2); /* sum-ok: pixels of the drawing, no money */
      var out = value < 0 ? AMOUNT_LINE : -AMOUNT_LINE, y = value < 0 ? Math.max(zero + 1, heightOf(value, range)) + AMOUNT_LINE : Math.min(zero - 1, heightOf(value, range)) - 5; /* sum-ok: where an amount stands on the drawing */
      var meets = function (other) { return left < other.right + 4 && other.left < left + wide + 4 && Math.abs(y - other.y) < AMOUNT_LINE; }; /* sum-ok: pixels of the drawing, no money */
      while (placed.some(meets)) y += out; /* sum-ok: one line further out, pixels */
      var made = { x: spot.x, anchor: spot.anchor, y: y, left: left, right: left + wide, text: text }; /* sum-ok: pixels of the drawing, no money */
      placed.push(made);
      return made;
    });
  }
  /** the room the columns' amounts take over the plot and under it */
  function columnRoom(points, asked) {
    var loss = points.some(function (point) { return figure(point.value) < 0; });
    var opts = Object.assign({}, asked, { over: 0, under: 0 });
    if (isInside(asked) && loss && points.some(function (point) { return figure(point.value) > 0; })) opts.plot = BOTH_WAYS_PLOT;
    var spots = columnSpots(points, opts).filter(Boolean), foot = topOf(opts) + plotOf(opts);
    var over = Math.max.apply(null, spots.map(function (spot) { return 10 - spot.y; }).concat(0)); /* sum-ok: pixels of the drawing, no money */
    var under = Math.max.apply(null, spots.map(function (spot) { return spot.y + 3 - foot; }).concat(0)); /* sum-ok: pixels of the drawing, no money */
    return Object.assign(opts, { over: Math.ceil(over), under: Math.ceil(under) });
  }
  function columnAmount(spot, opts) {
    return !spot ? '' : '<text x="' + spot.x.toFixed(1) + '" y="' + spot.y.toFixed(1) + '" text-anchor="' + spot.anchor + '" data-testid="' + escape(opts.tid + '-value') + '" style="font:11px var(--mono,monospace);fill:' + TEXT_COLOUR + ';' + CBDraw.axis.GROUND + '">' + escape(spot.text) + '</text>';
  }
  function columnsView(points, asked) {
    var opts = columnRoom(points, asked),
      range = rangeOf(points, opts),
      step = stepOf(points, opts),
      width = Math.max(4, Math.floor(step * 0.6)),
      zero = heightOf(0, range),
      spots = columnSpots(points, opts);
    var body = points
      .map(function (point, index) {
        var value = figure(point.value),
          x = middleOf(index, points, opts);
        if (value === null) return pointGroup(point, '<rect x="' + (x - width / 2).toFixed(1) + '" y="' + (zero - 3).toFixed(1) + '" width="' + width + '" height="3" style="fill:none;stroke:' + GRID + ';stroke-dasharray:2 2"/>', opts);
        var height = Math.max(1, Math.abs(heightOf(value, range) - zero)),
          top = value >= 0 ? zero - height : zero;
        var at = 'x="' + (x - width / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + width + '" height="' + height.toFixed(1) + '"';
        var rect = isInside(opts) ? CBDraw.inside.fill(point, opts, at) : '<rect ' + at + ' rx="2" style="fill:' + colourFor(point, opts) + '"/>';
        return pointGroup(point, rect + columnAmount(spots[index], opts), opts);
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
      area = widthOf(opts) - labelW - endW,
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
    if (!list.some(function (point) { return figure(point.value); })) return; /* every month blank or zero: nothing to keep tall */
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

  var MONTH_ROOM = 40, SIDE_ROOM = 60; /* a narrow page: the least one month and the side amounts take, at the page's own letter size */
  /** while the months scroll sideways the side amounts stay: a copy of them lies over the left edge */
  function keepSide(body, drawing) {
    var texts = drawing.querySelectorAll('[data-axis="amount"]'), doc = body.ownerDocument;
    var scroller = doc.createElement('div'), side = drawing.cloneNode(false), high = drawing.getAttribute('viewBox').split(' ')[3], wide = 0;
    scroller.style.overflowX = 'auto';
    body.style.position = 'relative';
    body.insertBefore(scroller, drawing);
    scroller.appendChild(drawing);
    scroller.scrollLeft = scroller.scrollWidth; /* it opens on the newest months */
    if (!texts.length) return;
    [].forEach.call(texts, function (text) { wide = Math.max(wide, Number(text.getAttribute('x')) + 4); var copy = text.cloneNode(true); copy.removeAttribute('data-testid'); side.appendChild(copy); }); /* sum-ok: pixels of the side amounts, no money */
    ['data-testid', 'role', 'aria-label'].forEach(function (name) { side.removeAttribute(name); }); /* one chart to a page and to a screen reader: the copy is only for the eye */
    side.setAttribute('aria-hidden', 'true');
    side.setAttribute('viewBox', '0 0 ' + wide + ' ' + high);
    side.style.cssText = 'position:absolute;left:0;top:0;width:' + wide + 'px;height:' + high + 'px;background:var(--card,#fffdf8);pointer-events:none';
    body.appendChild(side);
  }
  /** the chart is drawn at its box's own width, narrow or wide, so it fills its card and its letters keep their size; months that do not fit scroll inside the chart's box */
  function fitNarrow(host, state, options) {
    var body = host.querySelector ? host.querySelector('.cb-cv-body') : null, room = body && body.clientWidth; /* a host without a page (a test stand-in) keeps the plain drawing */
    if (!(room > 0) || room === CHART_WIDTH || isInside(options) || state.view === 'table') return;
    options.fitWidth = Math.max(room, state.points.length * MONTH_ROOM + SIDE_ROOM); /* sum-ok: the drawing's width in pixels, no money */
    body.innerHTML = series(state.view, state.points, options);
    var drawing = body.querySelector('svg');
    if (!drawing || options.fitWidth <= room) return;
    drawing.style.width = options.fitWidth + 'px';
    drawing.style.maxWidth = 'none';
    keepSide(body, drawing);
  }

  /* ── the type dropdown: a select at every width (Athi 6 Dec), never a segmented switch ── */
  var STYLE =
    '.cb-cv-head{display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:0 0 8px}' +
    '.cb-cv-select{display:inline-block;max-width:100%;font:inherit;min-height:40px;border:1px solid var(--line-3,#d8ccb0);border-radius:8px;background:var(--card,#fffdf8);color:var(--ink,#2b2418);padding:0 8px}' +
        '.cb-cv-body,.cb-cv-caption{flex:0 0 100%;min-width:0}.cb-cv-figure{flex:0 0 100%;margin:2px 0 4px}.cb-cv-figure b{font-size:24px;font-variant-numeric:tabular-nums}.cb-cv-figure span{font-size:13px;color:var(--muted,#6f6450)}.cb-cv-caption{position:relative;z-index:1;margin:0 0 6px;line-height:1.4;white-space:normal;font-size:13px;color:var(--muted,#6f6450)}.cb-cv-note{color:var(--muted,#6f6450)}.cb-cv-period{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 8px}.cb-cv-period button{min-width:36px;min-height:36px}';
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
  /** the chart's headline: the latest figure and which point it is; '' when the caller shows its own (opts.headline false) or nothing has a figure */
  function headlineHtml(points, opts) {
    var last = points.filter(function (point) { return figure(point.value) !== null; }).pop();
    return !last || opts.headline === false ? '' : '<p class="cb-cv-figure" data-testid="' + escape(opts.tid + '-figure') + '"><b>' + escape(opts.fmt(figure(last.value))) + '</b> <span>' + escape(last.title || last.label || '') + '</span></p>';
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
  /** the form a chart opens in when nobody has chosen one: on a narrow page where the amounts would meet even on two levels, the bars, which give each amount its own row */
  function openingForm(host, points, options) {
    var first = viewOf(options.firstView || 'line'), room = host.clientWidth;
    if (!(room > 0 && room < CHART_WIDTH) || !points.length || first === 'table') return first;
    return columnLevels(points, { fmt: options.fmt, currency: options.currency, fitWidth: room }).meet ? 'bars' : first;
  }
  /** the chart as it stands: whose, what, over which months, then the drawing or the table of the form on screen (sheet-tab.js); null when there is nothing drawn */
  function chartSheet(host, state, options) {
    var drawing = state.view === 'table' ? sheetTable(state.points, options) : sheetDrawing(host);
    if (!drawing) return null;
    var name = options.aria || '', whose = (root.CBBooksPrint && root.CBBooksPrint.whose()) || {};
    var lines = [whose.facts, sheetMonths(state.points), options.currency && root.bkAmountsIn ? root.bkAmountsIn(options.currency) : options.currency].filter(Boolean);
    return {
      title: [name, whose.name].filter(Boolean).join(' '),
      html: (whose.name ? '<h1>' + escape(whose.name) + '</h1>' : '') + '<h2>' + escape(name) + '</h2>' + lines.map(function (line) { return '<p>' + escape(line) + '</p>'; }).join('') + drawing
    };
  }
  /** the first and the last month the chart covers, in their own words */
  function sheetMonths(points) {
    return points.length ? [points[0], points[points.length - 1]].map(function (point) { return point.title || point.label; }).join(' – ') : '';
  }
  /** the drawing on screen without anything that can be pressed */
  function sheetDrawing(host) {
    var svg = host.querySelector('.cb-cv-body svg');
    if (!svg) return '';
    var copy = svg.cloneNode(true);
    Array.prototype.forEach.call(copy.querySelectorAll('a'), function (link) { while (link.firstChild) link.parentNode.insertBefore(link.firstChild, link); link.remove(); });
    Array.prototype.forEach.call(copy.querySelectorAll('[tabindex],[role=button]'), function (node) { node.removeAttribute('tabindex'); node.removeAttribute('role'); });
    return '<figure>' + copy.outerHTML + '</figure>';
  }
  /** a cell's words without the page's own markup */
  function sheetWords(words) {
    return escape(String(words == null ? '' : words).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  }
  /** the Table view's rows as a plain table */
  function sheetTable(points, options) {
    var rows = (CBDraw.seriesRows ? CBDraw.seriesRows(points, options) : []).map(function (row) {
      return '<tr><td>' + sheetWords(row.month) + '</td><td class="n">' + escape(row.amount || '–') + '</td><td>' + sheetWords(row.note) + '</td></tr>';
    });
    return rows.length ? '<table><tbody>' + rows.join('') + '</tbody></table>' : '';
  }
  function seriesMount(host, list, opts) {
    var options = Object.assign({ tid: 'cv', storeKey: 'cb.chartView' }, opts || {});
    var chosen = options.view || remembered(options.storeKey, '', options.storage); /* a form a person has chosen is never changed for them */
    var state = { points: list || [], view: viewOf(chosen || options.firstView || 'line') };
    addStyle(host.ownerDocument);
    function paint() {
      options.fitWidth = 0;
      if (!chosen) state.view = openingForm(host, state.points, options);
      host.innerHTML = switchHtml(state.view, options) + headlineHtml(state.points, options) + captionHtml(state.points, options) + '<div class="cb-cv-body" data-testid="' + escape(options.tid + '-body') + '">' + series(state.view, state.points, options) + '</div>';
      fitNarrow(host, state, options);
      if (state.view === 'table' && state.points.length) CBDraw.tableMount(host.querySelector('.cb-cv-body'), state.points, options); /* chart-draw-table.js */
    }
    function choose(name) {
      chosen = state.view = viewOf(name);
      remember(options.storeKey, state.view, options.storage);
      paint();
    }
    wireSeries(host, state, options, choose);
    paint();
    if (root.CBSheetTab) root.CBSheetTab.offer(host, options.aria || options.tid, function () { return chartSheet(host, state, options); }); /* the arrow: this chart on a page of its own, in the form shown */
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

  /** ACC-499: { from, to } = first and last point with a value or a last-year line (null when none): blank months at either end are not drawn, a gap inside stays a tick */
  CBDraw.dataSpan = function (points) { var at = []; (points || []).forEach(function (point, i) { if (point.value != null || point.line != null) at.push(i); }); return at.length ? { from: at[0], to: at[at.length - 1] } : null; };
  CBDraw.series = series;
  CBDraw.seriesMount = seriesMount;
  CBDraw.seriesViews = VIEWS.slice();
  CBDraw.remembered = remembered;
  CBDraw.remember = remember;
})(typeof window !== 'undefined' ? window : globalThis);
