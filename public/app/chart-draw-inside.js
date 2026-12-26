/* app/chart-draw-inside.js — CBDraw part: the period chart with EVERY VALUE ON ITS BAR (opts.valueLabels 'inside'), for columns and bars (LW25-16/27, 25 Dec 2026).
 * OWNS      CBDraw.inside: the columns and bars that carry every value on the bar; signLooks, the one profit rule of a month chart: its colours and its words Loss and Profit
 * ID        CHS008
 * OWNER     cb-ux-locale
 * RISK      ui (screen only; draws the figures the caller hands it, sums nothing)
 * CARD      26-reporting-mis-and-bi/charts
 * CALLED BY chart-draw-views.js (a caller that passes valueLabels 'inside': today the P&L month by month, cap-books-plcols.js); signLooks also by cap-books-findings.js (How we are doing); loaded after chart-draw-views.js
 * FLOW      CBDraw.seriesKit (the views file's geometry) ──▶ CBDraw.inside.column / barsView / tallerBothWays ──▶ svg text
 * A part period (point.hatch) is drawn hatched with its words on a plain ground; a bar too short for its words carries them beside it, inside the chart's box.
 */
'use strict';
(function (root) {
  var CBDraw = root.CBDraw, views = CBDraw.seriesKit;
  var CHAR_PX = 6.8, BOTH_WAYS_PLOT = 230; /* one 11px mono character; bars both ways need a taller plot to hold their words */
  /** a part period is drawn hatched in the bar's own colour */
  function barFill(point, opts, rect) {
    var colour = views.colourFor(point, opts);
    if (!point.hatch) return '<rect ' + rect + ' rx="2" style="fill:' + colour + '"/>';
    var id = views.escape(opts.tid + '-part-' + point.key);
    return '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" style="stroke:' + colour + ';stroke-width:2.5"/></pattern>' +
      '<rect ' + rect + ' rx="2" data-state="partial" style="fill:url(#' + id + ');stroke:' + colour + ';stroke-width:1.5"/>';
  }
  /** a plain ground under the words that stand on a hatched bar, so the stripes never run through a figure */
  function ground(point, x, y, width, height) {
    return point.hatch ? '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + width.toFixed(1) + '" height="' + height.toFixed(1) + '" rx="3" data-ground="words" style="fill:var(--card,#fffdf8);stroke:none"/>' : '';
  }
  /** the words on a bar: light on a solid bar; ink with a halo on a hatched one or beside a bar too short to hold them */
  function barWords(text, at, inBar, point, opts) {
    var solid = inBar && !point.hatch;
    var look = solid ? 'fill:var(--card,#fffdf8);stroke:none' : 'fill:' + views.textColour + ';' + root.CBDraw.axis.GROUND;
    return '<text ' + at + ' data-testid="' + views.escape(opts.tid + '-value') + '" data-at="' + (inBar ? 'inside' : 'beside') + '" style="font:600 11px var(--mono,monospace);' + look + '">' + views.escape(text) + '</text>';
  }
  /** how long an upright amount is, in pixels */
  function longOf(point, opts) { return views.textOf(point, opts).length * CHAR_PX + 8; }
  /** an upright value inside its column, or past the column's own end when it is too short: always on the column's side of the zero line, so a loss is never read beside the profits */
  function columnValue(point, box, opts) {
    var text = views.textOf(point, opts), long = longOf(point, opts), inBar = box.height >= long, down = views.figure(point.value) < 0;
    var y = inBar ? box.top + box.height / 2 : down ? box.top + box.height + long / 2 : box.top - long / 2;
    return (inBar ? ground(point, box.x - 8, y - long / 2, 16, long) : '') + barWords(text, 'transform="rotate(-90 ' + box.x.toFixed(1) + ' ' + y.toFixed(1) + ')" x="' + box.x.toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="middle"', inBar, point, opts);
  }
  /** the room an 'inside' chart needs: bars both ways take a taller plot; an amount past the end of a short column takes room under the plot (a loss) or over it (a gain) */
  function tallerBothWays(points, opts) {
    var range = views.rangeOf(points, opts);
    var taller = range.high > 0 && range.lowest < 0 ? Object.assign({}, opts, { plot: BOTH_WAYS_PLOT }) : Object.assign({}, opts);
    var drawn = views.rangeOf(points, taller), zero = views.heightOf(0, drawn), under = 0, over = 0;
    points.forEach(function (point) {
      var value = views.figure(point.value);
      if (value === null) return;
      var end = views.heightOf(value, drawn), long = longOf(point, taller);
      if (Math.abs(end - zero) >= long) return;
      if (value < 0) under = Math.max(under, end + long + 4 - (drawn.top + drawn.plot)); /* sum-ok: pixels of the drawing, no money */
      else over = Math.max(over, drawn.top - (end - long)); /* sum-ok: pixels of the drawing, no money */
    });
    taller.under = Math.ceil(under); /* whole pixels: the drawing's height stays a whole number */
    taller.over = Math.ceil(over);
    return taller;
  }
  var ROW_HEIGHT = 26, ROW_LABEL_WIDTH = 64; /* "Sept 2026" in full; the same gutter as the kit's own bars */
  /** one row of the 'inside' bars: the month, the bar from the zero edge, the value at its end */
  function insideBarRow(point, index, scale, opts) {
    var value = views.figure(point.value), y = index * ROW_HEIGHT,
      label = '<text x="0" y="' + (y + 16) + '" style="font:10px var(--mono,monospace);fill:' + views.muted + ';stroke:none">' + views.escape(point.label || '') + '</text>';
    if (value === null) return views.pointGroup(point, label, opts);
    var length = Math.max(1, (Math.abs(value) / scale.span) * scale.area), back = value < 0 && !scale.flipped;
    var rect = 'x="' + (back ? scale.zero - length : scale.zero).toFixed(1) + '" y="' + (y + 3) + '" width="' + length.toFixed(1) + '" height="18"';
    return views.pointGroup(point, label + barFill(point, opts, rect) + rowWords(point, { y: y, zero: scale.zero, length: length, back: back }, opts), opts);
  }
  /** where the words of a short bar start: past its end; words that would leave the box end at its edge (a loss) or left of the zero line (a gain) */
  function rowPast(bar, wide, opts) {
    var x = bar.zero + (bar.back ? 0 : bar.length) + 6, width = views.widthOf(opts);
    if (x + wide <= width) return { x: x, anchor: 'start' };
    return { x: bar.back ? width - 1 : bar.zero - 6, anchor: 'end' };
  }
  /** the value of a row: at the end of its bar, or beside a bar too short to hold it */
  function rowWords(point, bar, opts) {
    var note = views.hookOf(opts, 'noteOf', point), text = views.textOf(point, opts) + (note ? ' · ' + note : '');
    var inBar = bar.length >= text.length * CHAR_PX + 12;
    var within = { x: bar.back ? bar.zero - bar.length + 6 : bar.zero + bar.length - 6, anchor: bar.back ? 'start' : 'end' };
    var spot = inBar ? within : rowPast(bar, text.length * CHAR_PX, opts);
    var at = 'x="' + spot.x.toFixed(1) + '" y="' + (bar.y + 16) + '" text-anchor="' + spot.anchor + '"';
    var wide = text.length * CHAR_PX, left = spot.anchor === 'end' ? spot.x - wide : spot.x;
    return (inBar ? ground(point, left - 3, bar.y + 5, wide + 6, 14) : '') + barWords(text, at, inBar, point, opts);
  }
  /** 'inside' bars; when no value is above zero the bars grow from the left (the title says Loss) */
  function insideBarsView(points, opts) {
    var range = views.rangeOf(points, opts), area = views.widthOf(opts) - ROW_LABEL_WIDTH, flipped = range.high === 0;
    var scale = { span: range.span, area: area, flipped: flipped, zero: ROW_LABEL_WIDTH + (flipped ? 0 : (-range.lowest / range.span) * area) };
    var body = points.map(function (point, index) { return insideBarRow(point, index, scale, opts); }).join('');
    return views.frame(body, points.length * ROW_HEIGHT, opts);
  }
  /** one column: its bar and its value */
  function column(point, box, opts) {
    return barFill(point, opts, box.at) + columnValue(point, box, opts);
  }
  var ABOVE = 'var(--green-d,#1f6b46)', BELOW = 'var(--red-i,#8E3517)', NEITHER = 'var(--blue,#2468BD)';
  function signColour(sign) {
    return sign > 0 ? ABOVE : sign < 0 ? BELOW : NEITHER;
  }
  /** the one rule of a month chart's profit, for every page that draws it (Athi 25 Dec): green only above zero, red only below, blue at zero, with no figure, and for a line that runs both ways; a picture with no profit sign hands 0.
   * side = 'loss' | 'profit' | 'mixed', said once in the title; a month carries its own word only when both happen */
  function signLooks(keys, figureOf) {
    var signOf = function (key) { return Math.sign(Number(figureOf(key)) || 0); }; /* sum-ok: the sign of the server's figure picks the colour; the word says it too */
    var side = function () {
      var signs = keys.map(signOf), above = signs.indexOf(1) >= 0, below = signs.indexOf(-1) >= 0;
      return below && above ? 'mixed' : below ? 'loss' : 'profit';
    };
    return {
      side: side,
      wordOf: function (key) { return side() !== 'mixed' || !signOf(key) ? '' : signOf(key) < 0 ? 'Loss' : 'Profit'; },
      colourOf: function (key) { return signColour(signOf(key)); },
      lineColour: function () {
        var above = keys.map(signOf).indexOf(1) >= 0;
        return signColour(side() === 'mixed' ? 0 : side() === 'loss' ? -1 : above ? 1 : 0);
      }
    };
  }
  CBDraw.inside = { column: column, barsView: insideBarsView, tallerBothWays: tallerBothWays, signLooks: signLooks };
})(typeof window !== 'undefined' ? window : globalThis);
