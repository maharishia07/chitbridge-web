/* app/chart-draw-control.js — CBDraw part: the CONTROL CHART of one payee's payments (payments window, PM shots/walk-1225/SUNDAY-WINDOW.md, 25 Dec 2026). One dot a payment on its day,
 * the usual line, the limit line, and the line the person pulls. It draws and reports; the caller keeps every choice.
 *
 * OWNS      the frame the chart stands in, the same on every page · CBDraw.control(points, opts) → HTML · CBDraw.control.stats(points) → { usual, limit } (the one place the two lines are worked out) · the drag on the pulled line
 * CALLED BY the payments window (bank group, app/bank-group-*.js). Loaded AFTER engine/chart-draw.js (CBDraw); words through tx()/txf(), dates through CBLocale
 * FLOW      points + limits + side ──▶ scale (to scale up to the limit; higher payments squeezed at the top and said so) ──▶ SVG ──▶ drag / arrows / side button / dot ──▶ onLimits · onSide · onDay
 * SPEC      usual = the median of the payments. limit = median + 3.145 × the median moving range (the differences between one payment and the next, in day order). Fewer than 20 payments, or a
 *           median moving range of 0 (the same charge every time): no limit. The limit is DRAWN ONLY: it holds nothing, picks nothing, posts nothing. "At least" keeps >=, "Under" keeps <.
 *           Hand cases: e2e/chart-draw-control.test.cjs. Baseline: the individuals chart with a median moving range (3.145 = 3 / 0.954).
 * CONTRACT  points [{key, day:'YYYY-MM-DD', minor, held, shown}] · opts { id, limits:{atLeast, under} (minor or null), side:'above'|'below', month:'YYYY-MM'|'', seen:'YYYY-MM-DD'|'',
 *           from, to (the days across, when the caller shows a span of its own), onMonth('YYYY-MM') (a month's name is pressed), plain (the legend says entries, nothing is held), basis (all the payee's payments, for the two lines, when `points` is fewer), format(minor)→text, step (minor, default 100), codes:{side, line} from the screen register, onLimits({atLeast, under}), onSide(side), onDay(day) }
 *           The caller sets its state in a callback and draws again; the drag and the keyboard focus carry over the new HTML.
 * CARD      26-reporting-mis-and-bi/charts
 * ID        CHS007
 * OWNER     cb-ux-locale
 * RISK      plain (draws; no money is added, stored or sent)
 */
(function (root) {
  'use strict';
  var CBDraw = root.CBDraw;
  if (!CBDraw || !CBDraw.kit) return; /* chart-draw.js loads first */
  var escape = CBDraw.kit.escape;
  var MIN_PAYMENTS = 20, RANGE_FACTOR = 3.145;
  var BASE_Y = 160, TOP_Y = 10, SQUEEZE_PX = 36, HEIGHT = 186, TWIN_PX = 8;
  var DRAG_SLOP_PX = 4;
  var instances = {};
  var dragging = '', startY = 0, moved = false;

  function translated(english) { return typeof root.tx === 'function' ? root.tx(english) : english; }
  function fill(english, values) {
    if (typeof root.txf === 'function') return root.txf(english, values);
    return english.replace(/\{(\w+)\}/g, function (whole, name) { return values[name]; });
  }

  /** a place across the chart, in per cent of its width */
  function percent(share) { return Math.round(share * 100) / 100 + '%'; } /* sum-ok: drawing geometry, not money */

  function median(numbers) {
    var sorted = numbers.slice().sort(function (one, two) { return one - two; }), half = sorted.length >> 1;
    return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; /* sum-ok: the middle of two amounts, for a drawn line only */
  }

  /** day order; payments of one day keep the order they came in (the statement's) */
  function byDay(points) {
    return points.slice().sort(function (one, two) { return one.day < two.day ? -1 : one.day > two.day ? 1 : 0; });
  }

  /** the two drawn lines in minor units: usual, and limit (null when there is nothing honest to draw) */
  function stats(points) {
    var amounts = byDay(points || []).map(function (point) { return point.minor; });
    if (!amounts.length) return { usual: null, limit: null };
    var usual = median(amounts);
    var moves = amounts.slice(1).map(function (minor, index) { return Math.abs(minor - amounts[index]); }); /* sum-ok: the step from one payment to the next */
    var range = amounts.length >= MIN_PAYMENTS ? median(moves) : 0;
    return { usual: Math.round(usual), limit: range > 0 ? Math.round(usual + RANGE_FACTOR * range) : null }; /* sum-ok: the control limit, drawn only */
  }

  /** the vertical scale: to scale from just under the smallest payment up to the knee (the limit, or the highest payment inside it); what is higher is squeezed */
  function scaleOf(points, lines) {
    var amounts = points.map(function (point) { return point.minor; });
    var most = Math.max.apply(null, amounts), least = Math.min.apply(null, amounts); /* sum-ok: drawing geometry, no figure is made */
    var inside = lines.limit === null ? amounts : amounts.filter(function (minor) { return minor <= lines.limit; });
    var knee = Math.max(lines.limit || 0, inside.length ? Math.max.apply(null, inside) : most); /* sum-ok: drawing geometry, no figure is made */
    var squeezed = most > knee;
    return { least: least, most: most, knee: knee, low: Math.floor(least * 0.85), squeezed: squeezed, normal: BASE_Y - TOP_Y - (squeezed ? SQUEEZE_PX : 0) }; /* sum-ok: drawing geometry, no figure is made */
  }

  function heightOf(minor, scale) {
    if (minor > scale.knee && scale.squeezed) {
      return BASE_Y - scale.normal - Math.min(1, Math.log(minor / scale.knee) / Math.log(scale.most / scale.knee)) * SQUEEZE_PX; /* sum-ok: drawing geometry, no figure is made */
    }
    var share = (minor - scale.low) / Math.max(1, scale.knee - scale.low); /* sum-ok: drawing geometry, no figure is made */
    return BASE_Y - Math.max(0, Math.min(1, share)) * scale.normal; /* sum-ok: drawing geometry, no figure is made */
  }

  /** the amount at a height: the reverse of heightOf */
  function minorAt(y, scale) {
    var up = BASE_Y - y;
    if (up <= scale.normal || !scale.squeezed) return scale.low + Math.min(1, up / scale.normal) * (scale.knee - scale.low); /* sum-ok: drawing geometry, no figure is made */
    return scale.knee * Math.exp(Math.min(1, (up - scale.normal) / SQUEEZE_PX) * Math.log(scale.most / scale.knee)); /* sum-ok: drawing geometry, no figure is made */
  }

  var dayStamp = function (day) { return Date.parse(day + 'T00:00:00Z'); };
  var dateText = function (day, shape) { return root.CBLocale.date(dayStamp(day), Object.assign({ timeZone: 'UTC' }, shape)); };

  /** across: the share of the days shown, kept off both edges. The days are the caller's span (options.from, options.to) when it gives one, else from the first point to the last */
  function acrossOf(points, options) {
    var days = points.map(function (point) { return dayStamp(point.day); });
    var first = options.from ? dayStamp(options.from) : Math.min.apply(null, days), span = (options.to ? dayStamp(options.to) : Math.max.apply(null, days)) - first;
    return function (stamp) { return percent(span ? 2 + Math.max(0, Math.min(1, (stamp - first) / span)) * 96 : 50); };
  }

  /** the line the person pulls: which limit, and its level (null = everything) */
  function levelOf(options) {
    var limits = options.limits || {};
    var level = options.side === 'below' ? limits.under : limits.atLeast;
    return level === undefined || level === null || level === '' ? null : Number(level);
  }

  function wordsOfLevel(view) {
    if (view.level === null) return translated('everything');
    return fill(view.below ? 'under {amount}' : 'at least {amount}', { amount: view.options.format(view.level) });
  }

  /** one mark: a filled dot (in the list), a hollow ring (filtered out), a diamond (held): shape, not colour alone */
  function markOf(point, view, shift) {
    var kind = point.held ? 'held' : point.shown ? 'in' : 'out';
    var shape = point.held ? '<path d="M0-8L8 0L0 8L-8 0Z"/>' : '<circle r="' + (point.shown ? 4.5 : 3.5) + '"/>';
    var words = dateText(point.day, { day: 'numeric', month: 'short' }) + ' · ' + view.options.format(point.minor) + (point.held ? ' · ' + translated('held as suspicious') : ''); /* sum-ok: drawing geometry, no figure is made */
    var ring = view.options.seen === point.day ? '<circle class="cbctl-seen" r="11"/>' : '';
    return '<svg x="' + view.across(dayStamp(point.day)) + '" y="' + heightOf(point.minor, view.scale).toFixed(1) + '" overflow="visible"><g class="cbctl-mark cbctl-' + kind + (point.held && !point.shown ? ' cbctl-off' : '') + /* sum-ok: drawing geometry, no figure is made */
      '" data-cbctl-day="' + point.day + '" data-cbctl-key="' + escape(point.key) + '" transform="translate(' + shift + ',0)"><title>' + escape(words) + '</title><circle class="cbctl-hit" r="9"/>' + ring + shape + '</g></svg>';
  }

  /** payments of the same day and amount sit side by side, not on top of each other */
  function marks(view) {
    var total = {}, seen = {};
    var keyOf = function (point) { return point.day + ' ' + point.minor; }; /* sum-ok: drawing geometry, no figure is made */
    view.points.forEach(function (point) { total[keyOf(point)] = (total[keyOf(point)] || 0) + 1; }); /* sum-ok: drawing geometry, no figure is made */
    return view.points.map(function (point) {
      var key = keyOf(point), at = seen[key] || 0;
      seen[key] = at + 1;
      return markOf(point, view, Math.round((at - (total[key] - 1) / 2) * TWIN_PX * 2)); /* sum-ok: drawing geometry, no figure is made */
    }).join('');
  }

  /** a level line across the chart */
  function ruleOf(kind, minor, view) {
    var y = heightOf(minor, view.scale).toFixed(1);
    return '<line class="cbctl-' + kind + '" x1="0" x2="100%" y1="' + y + '" y2="' + y + '"/>';
  }

  /** the side of the chart: round amounts from the lowest to the knee (above it the drawing is squeezed, so no amount stands there), light lines across, the upright and bottom lines, the currency once */
  function sideScale(view) {
    var axis = root.CBDraw.axis, scale = view.scale;
    if (!axis) return '';
    var made = axis.frame([scale.low, scale.knee], { fmt: view.options.format }, false);
    var ticks = made.ticks.filter(function (tick) { return tick >= scale.low && tick <= scale.knee; });
    var shortened = axis.bare(made.ticks.map(function (tick) { return view.options.format(tick); }));
    if (shortened.texts.every(function (text) { return /[.,]00$/.test(text); })) shortened.texts = shortened.texts.map(function (text) { return text.slice(0, -3); });
    var lines = ticks.map(function (tick) {
      var y = heightOf(tick, scale).toFixed(1);
      return '<line class="cbctl-step" x1="0" x2="100%" y1="' + y + '" y2="' + y + '"/><text class="cbctl-amt" x="-6" y="' + (Number(y) + 3.5).toFixed(1) + '" text-anchor="end" data-axis="amount">' + escape(shortened.texts[made.ticks.indexOf(tick)]) + '</text>';
    }).join('');
    var top = BASE_Y - scale.normal - (scale.squeezed ? SQUEEZE_PX : 0);
    return lines + axis.side(0, top, BASE_Y) + axis.base(0, '100%', BASE_Y) + (shortened.unit ? '<text class="cbctl-amt" x="-6" y="' + (top - 9) + '" text-anchor="end" data-axis="unit">' + escape(shortened.unit) + '</text>' : '');
  }

  /** the words of a line at its right end: drawn after the dots, so that no dot covers them */
  function ruleWords(kind, minor, words, view) {
    var y = +heightOf(minor, view.scale).toFixed(1) + (kind === 'usual' ? 13 : -4); /* sum-ok: drawing geometry, no figure is made */
    return '<text class="cbctl-' + kind + '-words" x="100%" y="' + y + '" text-anchor="end">' + escape(fill(words, { amount: view.options.format(minor) })) + '</text>'; /* sum-ok: drawing geometry, no figure is made */
  }

  function rules(view) {
    var lines = view.lines;
    return (view.scale.squeezed ? ruleOf('break', view.scale.knee, view) : '') + ruleOf('usual', lines.usual, view) + (lines.limit === null ? '' : ruleOf('limit', lines.limit, view)); /* sum-ok: drawing geometry, no figure is made */
  }

  function words(view) {
    var lines = view.lines;
    return ruleWords('usual', lines.usual, 'usual {amount}', view) + (lines.limit === null ? '' : ruleWords('limit', lines.limit, 'limit {amount}', view)); /* sum-ok: drawing geometry, no figure is made */
  }

  /** the month the lists are on, as a box over its days */
  function monthBox(view) {
    var month = view.options.month;
    if (!month) return '';
    var from = dayStamp(month + '-01'), parts = month.split('-'), to = Date.UTC(+parts[0], +parts[1], 0);
    var left = parseFloat(view.across(from)), right = parseFloat(view.across(to));
    return '<rect class="cbctl-month" x="' + percent(left - 1) + '" y="4" width="' + percent(Math.max(2, right - left + 2)) + '" height="' + (BASE_Y - 2) + '" rx="6"/>';
  }

  /** the months named under the points: those of the caller's span when it gives one, else those the points stand in */
  function monthsOf(view) {
    var from = view.options.from, to = view.options.to;
    if (!from || !to) return view.points.map(function (point) { return point.day.slice(0, 7); }).filter(function (month, index, all) { return all.indexOf(month) === index; });
    var out = [], year = +from.slice(0, 4), month = +from.slice(5, 7);
    for (var at = from.slice(0, 7); at <= to.slice(0, 7); at = new Date(Date.UTC(year, month++, 1)).toISOString().slice(0, 7)) out.push(at);
    return out;
  }

  /** a month's name; with options.onMonth it is pressed for that month */
  function monthNames(view) {
    var press = view.options.onMonth ? function (month) { return ' cbctl-mm" data-cbctl-month="' + month + '" role="button" tabindex="0'; } : function () { return ''; };
    return monthsOf(view).map(function (month) {
      return '<text class="cbctl-axis' + press(month) + '" x="' + view.across(dayStamp(month + '-01')) + '" y="' + (HEIGHT - 8) + '">' + escape(dateText(month + '-01', { month: 'short' })) + '</text>';
    }).join('');
  }

  /** the pulled line with its grip in the left gutter; parked at the open end while nothing is cut */
  function pullLine(view, held) {
    var parked = view.below ? TOP_Y - 4 : BASE_Y;
    var y = view.level === null ? parked : Math.max(TOP_Y - 4, Math.min(BASE_Y, heightOf(Math.min(view.level, view.scale.most), view.scale))); /* sum-ok: drawing geometry, no figure is made */
    var words = view.level === null ? translated('pull') : view.options.format(view.level);
    return '<line class="cbctl-pull" x1="0" x2="100%" y1="' + y + '" y2="' + y + '"/><g class="cbctl-grab" data-cbctl-pull' + (held || '') + '><line class="cbctl-pull-hit" x1="0" x2="100%" y1="' + y + '" y2="' + y + '"/><rect class="cbctl-grip-hit" x="-74" y="' + (y - 16) + '" width="74" height="32"/><rect class="cbctl-grip" x="-72" y="' + (y - 10) + '" width="70" height="20" rx="6"/>' +
      '<text class="cbctl-grip-words" x="-37" y="' + (y + 4) + '" text-anchor="middle">' + escape(words) + '</text></g>';
  }

  var codeOf = function (options, part) {
    var code = (options.codes || {})[part];
    return code ? ' data-cbsid="' + escape(code) + '"' : '';
  };

  function slider(view) {
    var options = view.options;
    var names = view.options.plain ? ['Show entries under this amount', 'Show entries of at least this amount'] : ['Show payments under this amount', 'Show payments of at least this amount'];
    var label = translated(names[view.below ? 0 : 1]);
    var now = view.level === null ? (view.below ? view.scale.most : 0) : view.level;
    var held = ' tabindex="0" role="slider" aria-orientation="vertical" aria-label="' + escape(label) + '" aria-valuemin="0" aria-valuemax="' + view.scale.most / 100 + '" aria-valuenow="' + now / 100 + '" aria-valuetext="' + escape(wordsOfLevel(view)) + '"'; /* sum-ok: drawing geometry, no figure is made */
    /* where a month's name can be pressed the slider is the pulled line itself: a slider may hold no press inside it (screen readers do not reach it) */
    var inside = Boolean(options.onMonth);
    return '<svg class="cbctl-plot" width="100%" height="' + HEIGHT + '"' + (inside ? ' role="group" aria-label="' + escape(label) + '"' : held) + codeOf(options, 'line') + '>' +
      sideScale(view) + monthBox(view) + rules(view) + marks(view) + monthNames(view) + pullLine(view, inside ? held : '') + words(view) + '</svg>';
  }

  function legend(view) {
    var keys = view.options.plain ? '<span><b aria-hidden="true">●</b> ' + escape(translated('an entry')) + '</span><span><b aria-hidden="true">○</b> ' + escape(translated('not in the list')) + '</span>' : '<span><b aria-hidden="true">●</b> ' + escape(translated('a payment')) + '</span><span><b aria-hidden="true">◆</b> ' + escape(translated('held as suspicious')) + '</span><span><b aria-hidden="true">○</b> ' + escape(translated('not in the list')) + '</span>';
    var squeeze = view.scale.squeezed ? '<span>' + escape(fill('Above {amount} the chart is squeezed, not to scale.', { amount: view.options.format(view.scale.knee) })) + '</span>' : ''; /* sum-ok: drawing geometry, no figure is made */
    return '<div class="cbctl-legend">' + keys + squeeze + '</div>';
  }

  function sideButton(view) {
    var words = view.below ? translated('Keep below the line ▼') : translated('Keep above the line ▲');
    var code = (view.options.codes || {}).side || '';
    return '<button data-cbsid="' + escape(code) + '" type="button" class="cbctl-side" data-cbctl-side aria-pressed="' + view.below + '">' + escape(words) + '</button>';
  }

  /** CBDraw.control(points, opts) → HTML string ('' when there is no payment) */
  function control(points, opts) {
    var options = Object.assign({ id: 'cbctl', side: 'above', step: 100, format: String }, opts);
    if (!points || !points.length) return '';
    var lines = stats(options.basis && options.basis.length ? options.basis : points);
    var view = { points: byDay(points), options: options, lines: lines, below: options.side === 'below', level: levelOf(options) };
    view.scale = scaleOf(points, lines);
    view.across = acrossOf(view.points, options);
    instances[options.id] = view;
    return '<div class="cbctl" data-cbctl="' + escape(options.id) + '"><div class="cbctl-head">' + sideButton(view) + legend(view) + '</div>' + slider(view) + '</div>';
  }

  var rounded = function (minor, step) { return Math.round(minor / step) * step; }; /* sum-ok: drawing geometry, no figure is made */

  /** a level held in range: null when it would cut nothing (at or below the smallest; under more than the highest) */
  function held(minor, view) {
    if (view.below) return minor > view.scale.most ? null : Math.max(view.options.step, minor); /* sum-ok: drawing geometry, no figure is made */
    return minor <= view.scale.least ? null : Math.min(view.scale.most, minor); /* sum-ok: drawing geometry, no figure is made */
  }

  function hostOf(id) {
    return root.document.querySelector('[data-cbctl="' + id + '"]');
  }

  function focusOn(id, selector) {
    var host = hostOf(id);
    if (host) host.querySelector(selector).focus();
  }

  /** what holds the keyboard: the whole plot, or the pulled line where the plot holds pressable months */
  var keyed = function (view) { return view && view.options.onMonth ? '.cbctl-grab' : '.cbctl-plot'; };

  /** tell the caller the new level of the pulled line (the other limit is cleared: one line, one side), only when it moved */
  function move(id, level) {
    var view = instances[id];
    if (!view || level === view.level || !view.options.onLimits) return false;
    view.options.onLimits(view.below ? { atLeast: null, under: level } : { atLeast: level, under: null });
    return true;
  }

  /** the key pressed → the next level; undefined when the key is not the chart's */
  function keyLevel(key, view) {
    var step = view.options.step, steps = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 };
    if (key === 'Home') return null;
    if (key === 'End') return view.scale.most;
    if (!steps[key]) return undefined;
    var open = view.below ? (Math.floor(view.scale.most / step) + 1) * step : Math.floor(view.scale.least / step) * step; /* sum-ok: drawing geometry, no figure is made */
    var from = view.level === null ? open : view.level;
    return held(rounded(from + steps[key] * step, step), view); /* sum-ok: drawing geometry, no figure is made */
  }

  function pull(event) {
    var view = instances[dragging], host = view && hostOf(dragging);
    if (!host) return;
    var y = event.clientY - host.querySelector('.cbctl-plot').getBoundingClientRect().top;
    var atOpenEnd = view.below ? y <= TOP_Y - 1 : y >= BASE_Y - 1;
    if (move(dragging, atOpenEnd ? null : held(rounded(minorAt(Math.max(TOP_Y, Math.min(BASE_Y, y)), view.scale), view.options.step), view))) keyboardTo(dragging); /* the caller drew the chart again */ /* sum-ok: drawing geometry, no figure is made */
  }

  var idOf = function (event) {
    var host = event.target && event.target.closest ? event.target.closest('[data-cbctl]') : null;
    return host ? host.getAttribute('data-cbctl') : '';
  };

  /** press the side button: the same amount, the other side of the line */
  function swap(id) {
    var view = instances[id];
    if (!view.options.onSide) return;
    var level = view.level, side = view.below ? 'above' : 'below';
    view.options.onSide(side);
    if (level !== null && view.options.onLimits) view.options.onLimits(side === 'below' ? { atLeast: null, under: level } : { atLeast: level, under: null });
    focusOn(id, '[data-cbctl-side]');
  }

  /** the dot lying under the grab areas at the pointer (they are drawn over the dots), or null */
  function dotUnder(event) {
    var page = root.document;
    if (!event.target.closest('[data-cbctl-pull]') || !page.elementsFromPoint) return null;
    var found = page.elementsFromPoint(event.clientX, event.clientY).map(function (node) { return node.closest ? node.closest('[data-cbctl-day]') : null; });
    return found.filter(Boolean)[0] || null;
  }

  /** a press or a key on a month's name asks for that month; false when it was not on one */
  function monthPressed(view, event) {
    var month = event.target.closest('[data-cbctl-month]');
    if (!month || (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ')) return false;
    event.preventDefault();
    view.options.onMonth(month.getAttribute('data-cbctl-month'));
    return true;
  }

  function onClick(event) {
    var id = idOf(event), view = instances[id];
    if (!view) return;
    if (monthPressed(view, event)) return;
    var mark = event.target.closest('[data-cbctl-day]') || dotUnder(event);
    if (event.target.closest('[data-cbctl-side]')) swap(id);
    else if (mark && !moved && view.options.onDay) view.options.onDay(mark.getAttribute('data-cbctl-day'), mark.getAttribute('data-cbctl-key'));
  }

  function onKey(event) {
    var id = idOf(event), view = instances[id];
    if (!view || event.altKey || event.metaKey || event.ctrlKey || !event.target.closest('.cbctl-plot')) return;
    if (monthPressed(view, event)) return;
    var level = keyLevel(event.key, view);
    if (level === undefined) return;
    event.preventDefault();
    if (move(id, level)) focusOn(id, keyed(view));
  }

  /** the keyboard on the chart for a mouse pull: no ring round the whole plot, the arrows work from where the mouse left it */
  function keyboardTo(id) {
    var host = hostOf(id);
    var plot = host && host.querySelector(keyed(instances[dragging]));
    if (!plot) return;
    if (plot.style) plot.style.outline = 'none'; /* Chrome draws the keyboard's ring on a focus given by script, asked or not */
    plot.focus({ preventScroll: true });
  }

  /** a drag starts only on the grip or the pulled line, and moves nothing until the pointer really moves; a press anywhere else is not the chart's to move */
  function onDown(event) {
    var id = idOf(event);
    moved = false;
    if (!id || !event.target.closest('[data-cbctl-pull]')) return;
    dragging = id;
    startY = event.clientY;
    keyboardTo(id); /* the mouse press is held back below, so the keyboard is given here */
  }

  function onMove(event) {
    if (!dragging) return;
    if (event.buttons === 0) { dragging = ''; return; } /* let go outside the page */
    moved = moved || Math.abs(event.clientY - startY) > DRAG_SLOP_PX;
    if (moved) pull(event);
  }

  var STYLESHEET = '.cbctl{color:var(--ink,#1D1B16);font-size:13px;border:1px solid var(--line,#e6dcc6);border-radius:12px;background:color-mix(in srgb,var(--ink,#1D1B16) 3%,var(--card,var(--surface,#fffdf8)));padding:8px 10px;margin-bottom:6px}.cbctl-head{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;margin-bottom:6px}' +
    '.cbctl-side{min-height:32px;padding:4px 10px;font:inherit;font-weight:600;border:1px solid var(--line-3,#8a8272);border-radius:8px;background:var(--surface,var(--card,#fff));color:inherit;cursor:pointer}' +
    '.cbctl-legend{display:flex;flex-wrap:wrap;gap:2px 12px;color:var(--muted-2,var(--grey,#5E594D));font-size:12px}' +
    '.cbctl{-webkit-user-select:none;user-select:none}.cbctl-grab{cursor:ns-resize;touch-action:none}.cbctl-pull-hit{fill:none;stroke:transparent;stroke-width:15}.cbctl-grip-hit{fill:transparent;stroke:none}' +
    '.cbctl-plot{display:block;overflow:visible;cursor:default;margin-left:72px;width:calc(100% - 76px)}' +
    '.cbctl-side:focus-visible,.cbctl-plot:focus-visible,.cbctl-grab:focus-visible{outline:3px solid var(--amber,#B4690E);outline-offset:2px}' +
    '.cbctl-mark{cursor:pointer}.cbctl-hit{fill:transparent}.cbctl-in{fill:var(--accent,#1f5f5b)}.cbctl-out{fill:none;stroke:var(--muted-2,var(--grey,#5E594D));stroke-width:1.5}.cbctl-out .cbctl-hit,.cbctl-held .cbctl-hit{stroke:none}' +
    '.cbctl-held{fill:var(--amber,#B4690E)}.cbctl-held.cbctl-off{fill:none;stroke:var(--amber,#B4690E);stroke-width:1.5}.cbctl-mark .cbctl-seen{fill:none;stroke:var(--ink,#1D1B16);stroke-width:2.5}' +
    '.cbctl-usual{stroke:var(--accent,#1f5f5b);stroke-width:1.5}.cbctl-limit{stroke:var(--warn-2,var(--amber,#B4690E));stroke-width:1.5;stroke-dasharray:3 4}.cbctl-break{stroke:var(--muted-2,var(--grey,#5E594D));stroke-width:1;stroke-dasharray:1 6}' +
    '.cbctl-pull{stroke:var(--ink,#1D1B16);stroke-width:2;stroke-dasharray:7 4}.cbctl-grip{fill:var(--ink,#1D1B16)}.cbctl-grip-words{fill:var(--surface,var(--card,#fff));font-size:12px}' +
    '.cbctl-plot text{font-variant-numeric:tabular-nums}.cbctl-axis,.cbctl-usual-words,.cbctl-limit-words{pointer-events:none;fill:var(--ink,#1D1B16);font-size:12px}.cbctl{--words-ground:var(--surface,var(--card,#fff))}' +
    '.cbctl-step{stroke:var(--line-3,#d8ccb0);stroke-width:.5;pointer-events:none}.cbctl-amt{fill:var(--muted,#6f6450);font-size:10px;pointer-events:none}' +
    '.cbctl-plot text{font-variant-numeric:tabular-nums}.cbctl-axis,.cbctl-usual-words,.cbctl-limit-words{pointer-events:none;fill:var(--ink,#1D1B16);font-size:12px}.cbctl{--words-ground:color-mix(in srgb,var(--ink,#1D1B16) 3%,var(--card,var(--surface,#fffdf8)))}' +
    '.cbctl-axis.cbctl-mm{pointer-events:auto;cursor:pointer}.cbctl-mm:hover,.cbctl-mm:focus-visible{text-decoration:underline}' +
    '.cbctl-month{fill:none;stroke:var(--accent,#1f5f5b);stroke-width:1.5;pointer-events:none}';

  /** while the line is pulled the page selects no text */
  function noSelect(event) {
    var onGrab = event.type === 'mousedown' && event.target.closest && event.target.closest('[data-cbctl-pull]');
    if (dragging || onGrab) event.preventDefault();
  }

  /** once, when the file loads: the chart's one style tag and its listeners */
  function listen(page) {
    if (page.createElement && page.head) page.head.appendChild(page.createElement('style')).textContent = STYLESHEET + (root.CBDraw.axis ? '.cbctl-axis,.cbctl-usual-words,.cbctl-limit-words{' + root.CBDraw.axis.GROUND + '}' : ''); /* the charts' one ground for words over lines */
    var stop = function () { dragging = ''; };
    page.addEventListener('click', onClick);
    page.addEventListener('keydown', onKey, true);
    page.addEventListener('pointerdown', onDown);
    page.addEventListener('pointermove', onMove);
    page.addEventListener('mousedown', noSelect);
    page.addEventListener('selectstart', noSelect);
    page.addEventListener('pointerup', stop);
    page.addEventListener('pointercancel', stop);
  }
  if (root.document && root.document.addEventListener) listen(root.document);

  control.stats = stats;
  CBDraw.control = control;
})(typeof window !== 'undefined' ? window : globalThis);
