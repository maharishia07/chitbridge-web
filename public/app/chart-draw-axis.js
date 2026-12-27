/* app/chart-draw-axis.js — CBDraw part: the value axis of a month chart — where it starts, where it ends and its round steps (25 Dec 2026).
 * OWNS      CBDraw.axis.scale(values, fromZero) → { low, high, step, ticks } in the values' own minor units · CBDraw.axis.labels(ticks, short) → one text for each tick, no two neighbours alike ·
 *           CBDraw.axis.frame(values, opts, fromZero) → the scale with its texts and the left gutter · CBDraw.axis.grid(made, yOf, width) → the lines and their amounts · CBDraw.axis.place(marks, box) → where each level amount stands, clear of the line ·
 *           CBDraw.axis.amounts and CBDraw.axis.ground → the two parts the line and column views put in their svg · CBDraw.axis.side / base → the upright and bottom lines ·
 *           CBDraw.axis.bare(texts) → the side amounts without their currency, and that currency · CBDraw.axis.note(made) → the sentence for a scale that does not start at nil
 * ID        CHS009
 * OWNER     cb-ux-locale
 * RISK      ui (screen only; picks the ends and steps of a scale, adds no money)
 * CARD      26-reporting-mis-and-bi/charts
 * CALLED BY chart-draw-views.js (line and columns) · engine/chart-draw-rows.js (cashLine, the days ahead); loaded after chart-draw.js on every page that loads either
 * FLOW      a chart's values ──▶ scale ──▶ low, high, ticks
 *
 * The owner, 25 Dec: "also the chart hangs on the middle, there is no x / y bar 0 line?" · "it has to be a chart form with amounts in it" · "we don;t need to start from zero" ·
 * "depends on the size of the money, starting point can vary" · "here it can start from 50K, closest to the chart begining".
 * The rule: the step is 1, 2 or 5 times a power of ten, chosen from the spread so that there are about 4 to 6 lines. A line chart starts at the nearest multiple of the step below the lowest value
 * (one step lower when the lowest lies exactly on it, so no point sits on the floor), never below zero when every value is above it; where values cross or come near zero, zero is on the axis.
 * The owner, 27 Dec: "it has to have y column and amt" · "draw x and y line and with amount": every chart has its side line with round amounts (the currency once, on top), its bottom line and light lines across.
 * Columns and bars always start from zero (their length is the amount). Values all equal: a step above and below. Charts side by side that are compared are handed one list of values, so they share a scale.
 */
'use strict';
(function (root) {
  var INTERVALS = 5, NO_SPREAD = 100; /* about 4 to 6 lines; the step where there is nothing to measure it from (one unit of a two-decimal currency) */
  /** the first of 1, 2, 5 times a power of ten that is not under the size asked, never under one minor unit */
  function roundStep(size) {
    var unit = Math.pow(10, Math.floor(Math.log10(Math.max(size, 1)))); /* sum-ok: where a line of the axis is drawn, no money total */
    return [1, 2, 5, 10].map(function (times) { return times * unit; }).filter(function (step) { return step >= size; })[0] || unit; /* sum-ok: where a line of the axis is drawn, no money total */
  }
  /** every line's value, from the low end to the high end; counted in steps, so no error piles up */
  function ticksOf(low, high, step) {
    var ticks = [];
    for (var at = 0; low + at * step <= high; at++) ticks.push(low + at * step); /* sum-ok: the places of the axis lines, no money total */
    return ticks;
  }
  function axisOf(low, high, step) {
    return { low: low, high: high, step: step, ticks: ticksOf(low, high, step) };
  }
  /** one figure, or the same figure everywhere: a step above and below it */
  function flat(value) {
    var step = value ? roundStep(Math.abs(value) / 10) : NO_SPREAD; /* sum-ok: where a line of the axis is drawn, no money total */
    var low = Math.floor((value - step) / step) * step; /* sum-ok: where a line of the axis is drawn, no money total */
    return axisOf(value > 0 ? Math.max(0, low) : low, Math.ceil((value + step) / step) * step, step); /* sum-ok: where a line of the axis is drawn, no money total */
  }
  /** columns and bars: from zero, up to the round step over the highest and down to the one under the lowest */
  function fromZeroScale(lowest, highest) {
    var low = Math.min(0, lowest), high = Math.max(0, highest), step = high > low ? roundStep((high - low) / INTERVALS) : NO_SPREAD; /* sum-ok: where a line of the axis is drawn, no money total */
    return axisOf(Math.floor(low / step) * step, high > low ? Math.ceil(high / step) * step : step, step); /* sum-ok: where a line of the axis is drawn, no money total */
  }
  function lineScale(lowest, highest) {
    var step = roundStep((highest - lowest) / INTERVALS), low = Math.floor(lowest / step) * step; /* sum-ok: where a line of the axis is drawn, no money total */
    if (low === lowest) low -= step; /* sum-ok: where a line of the axis is drawn, no money total */
    if (lowest >= 0 && low <= step) low = 0; /* zero is near: it goes on the axis (and nothing above zero takes the scale below it) */
    return axisOf(low, Math.ceil(highest / step) * step, step); /* sum-ok: where a line of the axis is drawn, no money total */
  }
  /** values = the chart's figures in minor units (null = a month with none); fromZero = columns or bars */
  function scale(values, fromZero) {
    var kept = (values || []).filter(function (value) { return value !== null && value !== undefined && isFinite(value); }).map(Number); /* sum-ok: which months have a figure; adds no money */
    if (!kept.length) return null;
    var lowest = Math.min.apply(null, kept), highest = Math.max.apply(null, kept);
    if (fromZero) return fromZeroScale(lowest, highest);
    return lowest === highest ? flat(lowest) : lineScale(lowest, highest);
  }
  /** short(minor, places) = the caller's short money text; a decimal more until no two neighbouring labels read the same */
  function labels(ticks, short) {
    var places = 1, texts;
    do {
      places += 1;
      texts = ticks.map(function (tick) { return short(tick, places); });
    } while (places < 11 && texts.some(function (text, at) { return text === texts[at + 1]; }));
    return texts;
  }
  var FULL_SIDE = 10; /* the longest amount written in full at the side ("24,500,000"); a longer one is written short */
  /** every side amount in full as the currency's own writer groups it, without the sign; whole amounts without their zeros. null when one is too long for the side, or there is no such writer */
  function fullTexts(ticks, opts) {
    if (!root.CBLocale || !root.CBLocale.money || !root.CBUiMoney.minorToMajor) return null;
    var word = opts.sideWord || function () { return ''; };
    var written = ticks.map(function (tick) {
      var amount = root.CBUiMoney.minorToMajor(opts.sideWord ? Math.abs(tick) : tick, opts.currency); /* sum-ok: the side amount without its sign, its word says the side */
      return String(root.CBLocale.money(amount, opts.currency)).replace(/[\u200e\u200f\u061c\u2066-\u2069]/g, '');
    });
    var texts = bare(written).texts;
    if (texts.every(function (text) { return /[.,]00$/.test(text); })) texts = texts.map(function (text) { return text.slice(0, -3); });
    if (texts.some(function (text) { return text.length > FULL_SIDE; })) return null;
    return texts.map(function (text, at) { return text + word(ticks[at]); });
  }
  var OWN_BY = 4; /* px an amount must be nearer its own point than the next */
  var LABEL_CHAR = 6, AMOUNT_CHAR = 7.1, AMOUNT_HIGH = 11, AMOUNT_AIR = 4; /* one mono character of a 10px side label and of an 11px amount */
  /** the short money text of the chart's own currency (opts.currency, ui-money.js shortText); a chart that names none writes its own exact text */
  function shortOf(opts) {
    var write = opts.fmt || function () { return ''; }; /* no writer and no currency: the lines without amounts */
    if (!opts.currency || typeof root.CBUiMoney === 'undefined') {
      if (opts.sideWord) return function (tick) { return write(tick); }; /* a ledger's writer already says Dr or Cr */
      return function (tick) { var text = write(Math.abs(tick)); return (tick < 0 && text ? '-' : '') + text; }; /* sum-ok: the writer is asked for the figure, the axis puts the minus itself */
    }
    var bare = !!opts.sideWord; /* only a ledger's side drops the minus: its word (Dr, Cr) says the side. A loss chart's writer may drop the sign on the columns, the scale keeps it */ /* sum-ok: the side amount without its sign, as the points are written */
    var side = opts.sideWord || function () { return ''; }; /* a ledger says Dr or Cr, where its bars carry no sign */
    return function (tick, places) { return root.CBUiMoney.shortText(bare ? Math.abs(tick) : tick, opts.currency, places) + side(tick); }; /* sum-ok: the side amount without its sign, as the points are written */
  }
  /** the side amounts without their currency sign, and the sign: it is written once, over the side line */
  function bare(texts) {
    var unit = '';
    var out = texts.map(function (text) {
      return String(text).replace(/^([-\u2212(]?)\s*([^\d\-\u2212(]+)(?=[-\u2212]?\d)/, function (all, minus, sign) { unit = unit || sign.trim(); return minus; });
    });
    return { texts: out, unit: unit };
  }
  /** a chart's axis: its scale, the short text of each line and the room they need at the left; null when the chart has no figure */
  function frame(values, opts, fromZero) {
    var made = scale(values, fromZero);
    if (!made) return null;
    made.texts = labels(made.ticks, shortOf(opts));
    made.unit = '';
    if (opts.currency && root.CBUiMoney) { /* the short money writer names the currency on every amount; a caller's own writer is left as it writes */
      var shortened = bare(made.texts);
      made.texts = fullTexts(made.ticks, opts) || shortened.texts;
      made.unit = shortened.unit;
    }
    made.gutter = Math.max.apply(null, made.texts.concat(made.unit).map(function (text) { return text.length; })) * LABEL_CHAR + 8;
    return made;
  }
  /** a thin line across at every step with its amount at the side; zero, where it is on the chart, is the stronger line. These texts are drawn only: no page reads them back */
  var SIDE_GAP = 13; /* px two side amounts of 10px text must stand apart */
  /** which lines carry their amount: every one, or every k-th where they stand closer than the text is high, counted from zero (from the lowest line where zero is off the axis); never fewer than two */
  function writtenOn(made, yOf) {
    var count = made.ticks.length, base = Math.max(made.ticks.indexOf(0), 0);
    var apart = count > 1 ? Math.abs(yOf(made.ticks[1]) - yOf(made.ticks[0])) : SIDE_GAP;
    var every = Math.max(1, Math.ceil(SIDE_GAP / apart)); /* sum-ok: pixels between the axis lines, no money */
    var on = made.ticks.map(function (tick, at) { return (at - base) % every === 0; }); /* sum-ok: which line, by its place; no money */
    if (count > 1 && on.filter(Boolean).length < 2) on[base * 2 < count - 1 ? count - 1 : 0] = true; /* sum-ok: the end farther from the first amount */
    return on;
  }
  var EDGE = 'stroke:var(--muted,#6f6450);stroke-width:1';
  /** the upright line of the side, at x, from y1 down to y2 */
  function side(x, y1, y2) {
    return '<line x1="' + x + '" x2="' + x + '" y1="' + y1 + '" y2="' + y2 + '" data-axis="side" style="' + EDGE + '"/>';
  }
  /** the bottom line, from x1 to x2 at y */
  function base(x1, x2, y) {
    return '<line x1="' + x1 + '" x2="' + x2 + '" y1="' + y + '" y2="' + y + '" data-axis="base" style="' + EDGE + '"/>';
  }
  /** the side line, the bottom line (where nil is not itself the bottom) and the currency over the side */
  function edges(made, yOf, width) {
    var top = Number(yOf(made.high).toFixed(1)), foot = yOf(made.low).toFixed(1);
    return side(made.gutter, top.toFixed(1), foot) + (made.low === 0 ? '' : base(made.gutter, width, foot)) +
      (!made.unit ? '' : '<text x="' + (made.gutter - 6) + '" y="' + (top - 8).toFixed(1) + '" text-anchor="end" data-axis="unit" style="font:10px var(--mono,monospace);fill:var(--muted,#6f6450);stroke:none">' + root.CBDraw.kit.escape(made.unit) + '</text>');
  }
  /** a scale that does not start (or end) at nil says so: one sentence, from here for every chart */
  function note(made) {
    var words = 'The scale does not start at nil.';
    return made && (made.low > 0 || made.high < 0) ? (typeof root.tx === 'function' ? root.tx('The scale does not start at nil.') : words) : '';
  }
  function grid(made, yOf, width, zeroMark, dashedZero) {
    var written = writtenOn(made, yOf);
    return made.ticks.map(function (tick, at) {
      var y = yOf(tick).toFixed(1), zero = tick === 0;
      return '<line x1="' + made.gutter + '" x2="' + width + '" y1="' + y + '" y2="' + y + '" data-axis="' + (zero ? 'zero' : 'step') + '" style="stroke:' + (zero ? 'var(--muted,#6f6450)' : 'var(--line-3,#d8ccb0)') + ';stroke-width:' + (zero ? 1.5 : 0.5) + (zero && dashedZero ? ';stroke-dasharray:4 3' : '') + '"/>' +
        (!written[at] ? '' : '<text x="' + (made.gutter - 6) + '" y="' + (Number(y) + 3.5).toFixed(1) + '" text-anchor="end" data-axis="amount"' + (zero && zeroMark ? ' data-testid="cv-zero"' : '') + ' style="font:10px var(--mono,monospace);fill:var(--muted,#6f6450);stroke:none">' + root.CBDraw.kit.escape(made.texts[at]) + '</text>');
    }).join('') + edges(made, yOf, width);
  }
  /** does the straight run from a to b pass through the box */
  function crosses(a, b, box) {
    var from = Math.max(Math.min(a.x, b.x), box.left), to = Math.min(Math.max(a.x, b.x), box.right);
    if (from > to) return false; /* sum-ok: two x places on the drawing: not dates, not money */
    var yAt = function (x) { return b.x === a.x ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x); };
    var one = yAt(from), two = yAt(to);
    return Math.min(one, two) < box.bottom && Math.max(one, two) > box.top;
  }
  function meets(one, two) {
    return one.left < two.right + AMOUNT_AIR && two.left < one.right + AMOUNT_AIR && one.top < two.bottom && two.top < one.bottom; /* sum-ok: pixels of an amounts box on the drawing, no money */
  }
  /** the places tried for one amount, nearest first, every one level: above and below, further out, beside the point, then further rows */
  function candidates(mark, box) {
    var wide = mark.text.length * AMOUNT_CHAR, held = function (x) { return Math.max(box.left + wide / 2, Math.min(x, box.right - wide / 2)); }; /* sum-ok: pixels of an amounts box on the drawing, no money */
    var levelAt = function (dx, dy) {
      var x = held(mark.x + dx), y = mark.y + dy;
      return { x: x, y: y, upright: false, left: x - wide / 2, right: x + wide / 2, top: y - AMOUNT_HIGH + 2, bottom: y + 2 }; /* sum-ok: pixels of an amounts box on the drawing, no money */
    };
    var aside = wide / 2 + 8;
    var lean = wide / 2 - 6; /* starting or ending just past the point: the clear side of a sloping line */
    var level = [levelAt(0, -9), levelAt(0, 17), levelAt(lean, -9), levelAt(-lean, 17), levelAt(-lean, -9), levelAt(lean, 17), levelAt(0, -23), levelAt(0, 31)];
    [4, -9, 17].forEach(function (dy) { level.push(levelAt(-aside, dy), levelAt(aside, dy)); });
    [-37, 45].forEach(function (dy) { level.push(levelAt(0, dy)); });
    [-51, 59, -65, 73].forEach(function (dy) { level.push(levelAt(0, dy), levelAt(-aside, dy), levelAt(aside, dy)); }); /* rows further out, never a turned amount */
    return level;
  }
  /** how far a point is from an amount's box: an amount must read as its own point's, so it stands nearer to it than to any other */
  function away(mark, box) {
    var dx = Math.max(box.left - mark.x, 0, mark.x - box.right), dy = Math.max(box.top - mark.y, 0, mark.y - box.bottom);
    return Math.sqrt(dx * dx + dy * dy);
  }
  /** which side of its point an amount takes first, by the way the line runs there: 1 = falling, right above · -1 = rising, left above · 0 = level or a turn, centred */
  function sideOf(marks, at) {
    var from = marks[at - 1] || marks[at], to = marks[at + 1] || marks[at], run = to.y - from.y; /* sum-ok: pixels down the drawing, no money */
    return run > 1 ? 1 : run < -1 ? -1 : 0;
  }
  /** an amount level above its point, starting (side 1) or ending (side -1) just past it, held inside the box */
  function leaned(mark, box, side) {
    var wide = mark.text.length * AMOUNT_CHAR, x = Math.max(box.left + wide / 2, Math.min(mark.x + side * (wide / 2 - 6), box.right - wide / 2)), y = mark.y - 9; /* sum-ok: pixels of an amounts box on the drawing, no money */
    return { x: x, y: y, upright: false, left: x - wide / 2, right: x + wide / 2, top: y - AMOUNT_HIGH + 2, bottom: y + 2 }; /* sum-ok: pixels of an amounts box on the drawing, no money */
  }
  /** marks = [{ x, y, text }] along the line, box = { left, right, top, bottom, zero (its y, or null) }: each amount level where it is clear of the line, the zero line and the other amounts, upright where no level place is */
  function place(marks, box) {
    var taken = [];
    return marks.map(function (mark, index) {
      var all = candidates(mark, box), side = sideOf(marks, index), tried = side ? [leaned(mark, box, side)].concat(all) : all;
      var clear = function (spot) {
        return spot.top >= box.top && spot.bottom <= box.bottom && !taken.some(function (other) { return meets(spot, other); }) &&
          !marks.some(function (one) { return one !== mark && away(one, spot) < away(mark, spot) + OWN_BY; }) &&
          !(box.zero !== null && spot.top < box.zero + 1 && spot.bottom > box.zero - 1) &&
          !marks.some(function (one, at) { return at > 0 && crosses(marks[at - 1], one, spot); });
      };
      var apart = function (spot) { return spot.top >= box.top && spot.bottom <= box.bottom && !taken.some(function (other) { return meets(spot, other); }) && !marks.some(function (one, at) { return at > 0 && crosses(marks[at - 1], one, spot); }); };
      var chosen = tried.filter(clear)[0] || all.filter(apart)[0] || all[0];
      taken.push(chosen);
      return chosen;
    });
  }
  /** the amounts of a line, each level above or below its point and never across the line (place) → { month key: svg text }; middleX(index) = the middle of that month */
  function amounts(points, opts, range, middleX) {
    var kit = root.CBDraw.seriesKit, shown = [], out = {};
    points.forEach(function (point, index) {
      var value = kit.figure(point.value), text = kit.pointText(point, opts);
      if (value !== null && text) shown.push({ key: point.key, x: middleX(index), y: kit.heightOf(value, range), text: text }); /* sum-ok: which points get an amount; adds no money */
    });
    var spots = place(shown, { left: (opts.axis && opts.axis.gutter) || 0, right: kit.widthOf(opts), top: 0, bottom: range.top + range.plot, zero: range.lowest <= 0 && range.high >= 0 ? kit.heightOf(0, range) : null });
    shown.forEach(function (mark, at) { out[mark.key] = amountText(mark.text, spots[at], opts); });
    return out;
  }
  /** words drawn over lines stand on their own ground, the card's colour around each letter: the one look for it on every chart */
  var GROUND = 'stroke:var(--words-ground,var(--card,#fffdf8));stroke-width:3;paint-order:stroke'; /* a chart on another surface names it in --words-ground */
  function amountText(text, spot, opts) {
    var kit = root.CBDraw.seriesKit;
    return '<text x="' + spot.x.toFixed(1) + '" y="' + spot.y.toFixed(1) + '" text-anchor="middle" data-testid="' + kit.escape(opts.tid + '-value') +
      '" style="font:11px var(--mono,monospace);fill:' + kit.textColour + ';' + GROUND + '">' + kit.escape(text) + '</text>';
  }
  /** the lines across with their amounts; a chart with no figure keeps the one zero line */
  function ground(opts, range) {
    var kit = root.CBDraw.seriesKit;
    return opts.axis ? grid(opts.axis, function (value) { return kit.heightOf(value, range); }, kit.widthOf(opts), opts.valueLabels === 'inside' && opts.view === 'columns') : kit.zeroLine(range, kit.widthOf(opts));
  }
  if (root.CBDraw) root.CBDraw.axis = { scale: scale, labels: labels, frame: frame, grid: grid, place: place, amounts: amounts, ground: ground, GROUND: GROUND, side: side, base: base, bare: bare, note: note };
})(typeof window !== 'undefined' ? window : globalThis);
