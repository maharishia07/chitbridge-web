/* app/chart-draw-calendar.js — CBDraw part: ONE day grid for any dated rows (SPEC-group-calendar, 2026-12-24). The caller says what a row's day, value and words are; this file only draws and moves focus.
 *
 * OWNS      CBDraw.calendar(rows, opts) → HTML of one month table after another (role="grid") · CBDraw.calendar.months(rows, opts) — the month totals the grid's captions show ·
 *           opts.dim(day) → that day is drawn pale and cannot be pressed · CBDraw.calendar.weekdayOf / shiftDays for the parts beside it ·
 *           CBDraw.calendar.holidaysInAll(lists) — the days every jurisdiction list holds · one document listener for press and keys (it survives the caller's repaints).
 * CALLED BY app/bank-group-calendar.js (first use, behind a switch); tests e2e/chart-draw-calendar.test.cjs, e2e/walk-group-calendar.cjs. Loaded AFTER engine/chart-draw.js.
 * FLOW      rows ──▶ collect per day (opts.sum) ──▶ 4 shade levels ──▶ month tables ──▶ press/keys ──▶ opts.onPick(day, rows)
 * ⭐ IT FORMATS NO MONEY AND FINDS NOTHING: values are added by opts.sum, written by opts.format / opts.short; holidays, closed days and flags arrive from the caller.
 * ID        CHS006
 * CARD      26-reporting-mis-and-bi/charts
 * OWNER     cb-ux-locale
 * RISK      plain
 */
(function (root) {
  'use strict';
  var CBDraw = root.CBDraw;
  if (!CBDraw || !CBDraw.kit) return; /* chart-draw.js loads first */
  var escape = CBDraw.kit.escape;
  var DAY_MS = 86400000,
    CELL_PX = 24 /* WCAG 2.2 target size */,
    CHAR_PX = 7 /* one digit at the cell's text size */,
    SMALL_FROM = 6,
    HIDE_FROM = 11,
    NARROW_MAX = 7 /* a phone's cell is about 50px: longer figures are not drawn there */;
  var instances = {};

  /** 'YYYY-MM-DD' that names a real day, else '' */
  function isoDay(text) {
    var parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
    if (!parts) return '';
    return new Date(Date.UTC(+parts[1], +parts[2] - 1, +parts[3])).toISOString().slice(0, 10) === text ? text : '';
  }
  var stamp = function (day) {
    return Date.parse(day + 'T12:00:00Z');
  };
  /** ISO 8601 weekday: 1 Monday .. 7 Sunday, the numbers CBLocale.workdays uses */
  var weekdayOf = function (day) {
    return new Date(stamp(day)).getUTCDay() || 7;
  };
  var shiftDays = function (day, count) {
    return new Date(stamp(day) + count * DAY_MS).toISOString().slice(0, 10);
  };
  /** the same date in another month, held to that month's last day */
  function shiftMonths(day, count) {
    var year = +day.slice(0, 4),
      month = +day.slice(5, 7) - 1 + count,
      last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(+day.slice(8), last))).toISOString().slice(0, 10);
  }
  var dateWords = function (day, shape) {
    return root.CBLocale.date(stamp(day), Object.assign({ timeZone: 'UTC' }, shape));
  };
  /** a day in the product's written form (date-forms.js: 'short' 05 Oct 26, 'full' 05 Oct 2026); a page without it writes the same shape itself */
  var dayWords = function (day, form) {
    return typeof root.dateForm === 'function' ? root.dateForm(day, form) : dateWords(day, { day: '2-digit', month: 'short', year: form === 'short' ? '2-digit' : 'numeric' });
  };
  var addAll = function (values) {
    return values.reduce(function (total, value) { /* sum-ok: the default adds counts or minutes; a money caller passes CBMoney.sumMinor as opts.sum */
      return total + value; /* sum-ok: the same */
    }, 0);
  };

  /** the options with every default filled in */
  function settings(opts) {
    var plain = function (text) {
      return text;
    };
    return Object.assign(
      { id: 'cbcal', value: function () { return 1; }, sum: addAll, weekStart: 1, holidays: {}, closed: [], flags: {}, selected: '', words: plain, codes: {}, count: function (n) { return n + (n === 1 ? ' line' : ' lines'); } },
      opts
    );
  }

  /** rows by day; a row without a real day is counted, never dropped silently */
  function collect(rows, options) {
    var days = {},
      undated = 0;
    (rows || []).forEach(function (row) {
      var day = isoDay(options.day(row));
      if (!day) undated += 1;
      else (days[day] || (days[day] = [])).push(row);
    });
    var dated = Object.keys(days).sort(),
      totals = {};
    dated.forEach(function (day) {
      totals[day] = options.sum(days[day].map(options.value));
    });
    return { days: days, totals: totals, undated: undated, first: isoDay(options.from) || dated[0] || '', last: isoDay(options.to) || dated[dated.length - 1] || '' };
  }

  /** every 'YYYY-MM' from the first day's month to the last's */
  function monthsBetween(first, last) {
    var list = [];
    if (!first || !last) return list;
    for (var monthStart = first.slice(0, 7) + '-01'; monthStart.slice(0, 7) <= last.slice(0, 7); monthStart = shiftMonths(monthStart, 1)) list.push(monthStart.slice(0, 7));
    return list;
  }

  /** one month's total, row count and caption words, from the same per-day rows as the cells */
  function monthFacts(month, data, options) {
    var days = Object.keys(data.days).filter(function (day) {
        return day.slice(0, 7) === month;
      }),
      rows = [].concat.apply([], days.map(function (day) { return data.days[day]; }));
    return { key: month, total: options.sum(rows.map(options.value)), count: rows.length, label: dateWords(month + '-01', { month: 'short' }), title: dateWords(month + '-01', { month: 'short', year: 'numeric' }) };
  }

  /** CBDraw.calendar.months(rows, opts) → [{ key, label, title, total, count }] */
  function months(rows, opts) {
    var options = settings(opts),
      data = collect(rows, options);
    return monthsBetween(data.first, data.last).map(function (month) {
      return monthFacts(month, data, options);
    });
  }

  /** the shade bounds: actual day totals at the quarter positions of the sorted sizes (the sign is ignored) */
  function boundsOf(totals) {
    var sizes = Object.keys(totals).map(function (day) { return Math.abs(totals[day]); }).sort(function (a, b) { return a - b; }); /* sum-ok: orders day totals to pick shade bounds; no figure comes out of it */
    var picks = [1, 2, 3].map(function (quarter) { return sizes[Math.floor((sizes.length * quarter) / 4)]; }); /* sum-ok: orders day totals to pick shade bounds; no figure comes out of it */
    return picks.filter(function (bound, at) { return bound > sizes[0] && picks.indexOf(bound) === at; }); /* sum-ok: picks shade bounds, adds nothing */
  }
  var levelOf = function (total, bounds) {
    return 1 + bounds.filter(function (bound) { return Math.abs(total) >= bound; }).length; /* sum-ok: a shade number 1..4, not money */
  };

  /** what is true of a day besides its value: holiday, closed weekday, the caller's flag */
  function marksOf(day, options) {
    var holiday = options.holidays[day],
      marks = [];
    if (holiday) marks.push({ kind: 'holiday', words: holiday === true ? options.words('Public holiday') : holiday });
    if (options.closed.indexOf(weekdayOf(day)) >= 0) marks.push({ kind: 'closed', words: options.words('Closed day') });
    if (options.flags[day]) marks.push({ kind: 'flag', words: options.flags[day] });
    return marks;
  }

  /** the day said whole: weekday and date, value, count, then its marks */
  function sayDay(day, view) {
    var rows = view.data.days[day];
    var head = dateWords(day, { weekday: 'short' }) + ', ' + dayWords(day, 'full') + ': ';
    var body = rows ? view.options.format(view.data.totals[day]) + ', ' + view.options.count(rows.length) : view.options.words('nothing');
    return head + body + marksOf(day, view.options).map(function (mark) { return ', ' + mark.words; }).join('');
  }

  /** the pressed days: one day, or the caller's list (opts.multi) */
  var picks = function (options) {
    return [].concat(options.selected || []);
  };

  function dayCell(isoDay, view) {
    var held = !!view.data.days[isoDay],
      classes = ['cbcal-box', held ? 'cbcal-l' + levelOf(view.data.totals[isoDay], view.bounds) : 'cbcal-none'].concat(marksOf(isoDay, view.options).map(function (mark) { return 'cbcal-' + mark.kind; }), isoDay === view.options.seen ? ['cbcal-seen'] : []);
    var short = held && view.options.short ? String(view.options.short(view.data.totals[isoDay])) : '';
    var dimmed = view.options.dim && view.options.dim(isoDay) ? ' aria-disabled="true"' : ''; /* a day the caller's filter leaves out: pale, read, not pressed */
    var code = view.options.codes.day ? ' data-cbsid="' + escape(view.options.codes.day) + '"' : '';
    return (
      '<td role="gridcell" data-cbcal-day="' + isoDay + '"' + code + ' tabindex="' + (isoDay === view.tabDay ? 0 : -1) + '" aria-selected="' + (picks(view.options).indexOf(isoDay) >= 0) + '"' + dimmed + ' aria-label="' + escape(sayDay(isoDay, view)) + '">' +
      '<span class="' + classes.join(' ') + '" aria-hidden="true"><b class="cbcal-d">' + +isoDay.slice(8) + '</b><i class="cbcal-v">' + (short.length < HIDE_FROM ? escape(short) : '') + '</i></span></td>'
    );
  }

  /** the seven column heads in the caller's week order (2026-06-01 was a Monday) */
  function headRow(weekStart) {
    var cells = [0, 1, 2, 3, 4, 5, 6].map(function (at) {
      var day = shiftDays('2026-06-01', (weekStart - 1 + at) % 7);
      return '<th scope="col" abbr="' + escape(dateWords(day, { weekday: 'long' })) + '">' + escape(dateWords(day, { weekday: 'narrow' })) + '</th>';
    });
    return '<thead><tr>' + cells.join('') + '</tr></thead>';
  }

  function monthTable(month, view) {
    var first = month + '-01',
      lead = (weekdayOf(first) - view.options.weekStart + 7) % 7,
      cells = [];
    for (var gap = 0; gap < lead; gap += 1) cells.push('<td></td>');
    for (var dayIso = first; dayIso.slice(0, 7) === month; dayIso = shiftDays(dayIso, 1)) cells.push(dayCell(dayIso, view));
    while (cells.length % 7) cells.push('<td></td>');
    var weeks = [];
    for (var at = 0; at < cells.length; at += 7) weeks.push('<tr>' + cells.slice(at, at + 7).join('') + '</tr>');
    var facts = monthFacts(month, view.data, view.options);
    var many = view.options.multi ? ' aria-multiselectable="true"' : '';
    return (
      '<table role="grid"' + many + ' data-cbcal-month="' + month + '"><caption><b>' + escape(facts.title) + '</b> <span>' + escape(view.options.format(facts.total) + ' · ' + view.options.count(facts.count)) + '</span></caption>' +
      headRow(view.options.weekStart) + '<tbody>' + weeks.join('') + '</tbody></table>'
    );
  }

  /** the legend says the real bounds of the shades, then the marks that are on screen */
  function legend(view) {
    var bounds = view.bounds,
      words = view.options.words,
      money = function (value) { return view.options.format(value); };
    var names = bounds.length
      ? [words('under') + ' ' + money(bounds[0])].concat(bounds.map(function (bound, at) { return money(bound) + (at + 1 < bounds.length ? ' ' + words('to under') + ' ' + money(bounds[at + 1]) : ' ' + words('and over')); }))
      : [words('a day with lines')];
    var swatches = names.map(function (name, at) { return '<span><i class="cbcal-box cbcal-l' + (at + 1) + '"></i>' + escape(name) + '</span>'; });
    var kinds = { holiday: words('Public holiday'), closed: words('Closed day'), flag: words('Look at this day') };
    Object.keys(kinds).forEach(function (kind) {
      if (view.html.indexOf(' cbcal-' + kind) >= 0) swatches.push('<span><i class="cbcal-box cbcal-none cbcal-' + kind + '"></i>' + escape(kinds[kind]) + '</span>');
    });
    return '<div class="cbcal-legend">' + swatches.join('') + '</div>';
  }

  /** the longest in-cell text sizes the box, so months per row fall as figures grow */
  function sizeOf(data, options, count) {
    var longest = Object.keys(data.totals).reduce(function (most, day) { return Math.max(most, options.short ? String(options.short(data.totals[day])).length : 0); }, 0); /* sum-ok: the length of the longest written figure, for the box size; no money is added */
    var figures = count <= 3;
    var cell = figures ? Math.max(44, (longest + 1) * CHAR_PX) : CELL_PX;
    return { month: 7 * (cell + 2), classes: (figures ? ' cbcal-figures' : ' cbcal-compact') + (longest >= SMALL_FROM ? ' cbcal-small' : '') + (longest > NARROW_MAX ? ' cbcal-long' : '') };
  }

  /** the one tab stop: the pressed day, else the day last focused, else the first day with rows */
  function tabDayOf(data, options, months_) {
    var held = instances[options.id] && instances[options.id].focus,
      inRange = function (day) { return !!day && months_.indexOf(day.slice(0, 7)) >= 0; };
    var pressed = options.multi ? [held].concat(picks(options)) : [options.selected, held];
    return pressed.concat([Object.keys(data.days).sort()[0], months_[0] + '-01']).filter(inRange)[0];
  }

  function notes(data, options) {
    var lines = [];
    if (!Object.keys(data.days).length) lines.push(options.words('No dated lines to show.'));
    if (data.undated) lines.push(options.count(data.undated) + ' ' + options.words('with no date'));
    return lines.map(function (line) { return '<p class="cbcal-note">' + escape(line) + '</p>'; }).join('');
  }

  /** CBDraw.calendar(rows, opts) → HTML string (the contract is SPEC-group-calendar §3) */
  function calendar(rows, opts) {
    var options = settings(opts),
      data = collect(rows, options),
      list = monthsBetween(data.first, data.last);
    injectCss();
    if (!list.length) return '<div class="cbcal">' + notes(data, options) + '</div>';
    var view = { options: options, data: data, bounds: boundsOf(data.totals), tabDay: tabDayOf(data, options, list) };
    var size = sizeOf(data, options, list.length);
    view.html = list.map(function (month) { return monthTable(month, view); }).join('');
    instances[options.id] = { options: options, data: data, focus: view.tabDay, speak: function (wanted) { return sayDay(wanted, view); } };
    return (
      '<div class="cbcal' + size.classes + '" data-cbcal="' + escape(options.id) + '" style="--cbcal-month:' + size.month + 'px"><div class="cbcal-months">' + view.html + '</div>' +
      legend(view) + notes(data, options) + '<p class="cbcal-read" aria-live="polite">' + escape(sayDay(view.tabDay, view)) + '</p></div>'
    );
  }

  /** CBDraw.calendar.holidaysInAll({ NSW: { days: [...] }, ... }) → { day: true } for days EVERY list holds; a state-only day is not marked */
  function holidaysInAll(lists) {
    var names = Object.keys(lists || {}),
      held = {};
    names.forEach(function (name) {
      (lists[name].days || []).forEach(function (day) { held[day] = (held[day] || 0) + 1; });
    });
    var out = {};
    Object.keys(held).forEach(function (day) { if (held[day] === names.length) out[day] = true; });
    return out;
  }

  var cellIn = function (id, day) {
    return root.document.querySelector('[data-cbcal="' + id + '"] [data-cbcal-day="' + day + '"]');
  };

  /** press a day: the same day again clears it (opts.multi: the pressed day is handed on and the caller keeps the list); the caller repaints, then focus returns to the day */
  function press(id, day) {
    var held = instances[id];
    if (!held || !held.options.onPick || (held.options.dim && held.options.dim(day))) return;
    var picked = !held.options.multi && held.options.selected === day ? '' : day;
    held.focus = day;
    held.options.onPick(picked, picked ? held.data.days[day] || [] : []);
    var again = cellIn(id, day);
    if (again) again.focus();
  }

  /** the day a key moves to, or '' when the key is not a move */
  function moveOf(event, fromDay, weekStart) {
    var weekAt = (weekdayOf(fromDay) - weekStart + 7) % 7;
    var moves = {
      ArrowLeft: function () { return shiftDays(fromDay, -1); },
      ArrowRight: function () { return shiftDays(fromDay, 1); },
      ArrowUp: function () { return shiftDays(fromDay, -7); },
      ArrowDown: function () { return shiftDays(fromDay, 7); },
      PageUp: function () { return shiftMonths(fromDay, -1); },
      PageDown: function () { return shiftMonths(fromDay, 1); },
      Home: function () { return event.ctrlKey ? '0000' : shiftDays(fromDay, -weekAt); },
      End: function () { return event.ctrlKey ? '9999' : shiftDays(fromDay, 6 - weekAt); }
    };
    return moves[event.key] ? moves[event.key]() : '';
  }

  /** move focus to a day, held inside the months on screen */
  function focusDay(host, day) {
    var cells = host.querySelectorAll('[data-cbcal-day]');
    var first = cells[0],
      last = cells[cells.length - 1];
    var wanted = day < first.getAttribute('data-cbcal-day') ? first : day > last.getAttribute('data-cbcal-day') ? last : host.querySelector('[data-cbcal-day="' + day + '"]');
    if (wanted) wanted.focus();
  }

  var cellOf = function (event) {
    return event.target && event.target.closest ? event.target.closest('[data-cbcal-day]') : null;
  };
  function onKey(event) {
    var cell = cellOf(event);
    if (!cell || event.altKey || event.metaKey) return;
    var host = cell.closest('[data-cbcal]'),
      id = host.getAttribute('data-cbcal'),
      cellDay = cell.getAttribute('data-cbcal-day');
    var target = moveOf(event, cellDay, instances[id] ? instances[id].options.weekStart : 1);
    if (!target && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation(); /* a page's own letter and arrow keys do not also act */
    if (target) focusDay(host, target);
    else press(id, cellDay);
  }
  function onFocus(event) {
    var cell = cellOf(event);
    if (!cell) return;
    var host = cell.closest('[data-cbcal]'),
      held = instances[host.getAttribute('data-cbcal')];
    host.querySelectorAll('[tabindex="0"]').forEach(function (other) { other.setAttribute('tabindex', '-1'); });
    cell.setAttribute('tabindex', '0');
    if (!held) return;
    held.focus = cell.getAttribute('data-cbcal-day');
    host.querySelector('.cbcal-read').textContent = held.speak(held.focus);
  }
  function onClick(event) {
    var cell = cellOf(event);
    if (cell) press(cell.closest('[data-cbcal]').getAttribute('data-cbcal'), cell.getAttribute('data-cbcal-day'));
  }

  /** the shades: one hue, stronger with size. Small squares carry no text, so they use the full ramp; a cell with text stays light enough for AA ink */
  var ramp = function (scope, steps) {
    return steps.map(function (step, at) { return scope + ' .cbcal-l' + (at + 1) + '{background:color-mix(in srgb,var(--accent,var(--ok,#16693F)) ' + step + '%,var(--card,#fff))}'; }).join('');
  };
  /** a band is also a bar under the figure, 2px a level: in a dark theme four tints of one hue look almost the same */
  var bars = function (scope) {
    return [1, 2, 3, 4].map(function (level) { return scope + ' .cbcal-l' + level + '{box-shadow:inset 0 -' + 2 * level + 'px 0 var(--accent,var(--ok,#16693F))}'; }).join('');
  };
  var STYLESHEET =
    '.cbcal{container-type:inline-size;color:var(--ink,#1D1B16);text-align:start}.cbcal-months{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--cbcal-month)),1fr));gap:14px 18px;align-items:start}' +
    '.cbcal table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:2px;margin:0}.cbcal caption{text-align:start;font-size:12px;padding:0 2px 4px}.cbcal caption span{color:var(--muted-2,var(--grey,#5E594D))}' +
    '.cbcal th{font-size:11px;font-weight:400;color:var(--muted-2,var(--grey,#5E594D));padding:0;border:0;background:none;text-align:center}.cbcal td{padding:0;border:0;background:none;cursor:default}.cbcal td[data-cbcal-day]{cursor:pointer}' +
    '.cbcal-box{display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative;box-sizing:border-box;min-height:24px;aspect-ratio:1;border-radius:4px;border:1px solid transparent;font-size:12px;line-height:1.2;overflow:hidden}' +
    '.cbcal-box b{font-weight:600}.cbcal-box i{font-style:normal;font-variant-numeric:tabular-nums;white-space:nowrap}.cbcal-small .cbcal-box i{font-size:10px}.cbcal-none{background:var(--sub,var(--paper,#F3EFE6))}' +
    ramp('.cbcal', [14, 24, 34, 44]) + bars('.cbcal-figures') + ramp('.cbcal-compact', [22, 45, 70, 100]) + ramp('.cbcal-legend', [22, 45, 70, 100]) + ramp('.cbcal-figures .cbcal-legend', [14, 24, 34, 44]) /* a swatch is the shade its cells are painted with */ +
    '.cbcal-compact td .cbcal-d,.cbcal-compact td .cbcal-v{display:none}.cbcal-figures .cbcal-box{aspect-ratio:auto;min-height:44px}' +
    '.cbcal-closed{border:1px dashed var(--muted-2,var(--grey,#5E594D))}.cbcal-holiday::after{content:"";position:absolute;top:0;right:0;border-top:9px solid var(--ink,#1D1B16);border-left:9px solid transparent}' +
    '.cbcal-flag::before{content:"";position:absolute;left:2px;top:2px;width:7px;height:7px;border-radius:50%;background:var(--amber,#B4690E);box-shadow:0 0 0 1px var(--card,#fff)}' +
    '.cbcal-seen{outline:2px dashed var(--ink,#1D1B16);outline-offset:0}.cbcal td[aria-selected="true"] .cbcal-box{outline:2px solid var(--ink,#1D1B16);outline-offset:0;border:2px solid var(--card,#fff)}.cbcal td:focus-visible{outline:2px solid var(--blue,#2468BD);outline-offset:1px}' +
    '.cbcal-legend{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:10px;font-size:12px;color:var(--muted-2,var(--grey,#5E594D))}.cbcal-legend span{display:inline-flex;align-items:center;gap:5px}.cbcal-legend .cbcal-box{width:14px;height:14px;min-height:0}.cbcal-legend .cbcal-holiday::after{border-top-width:6px;border-left-width:6px}' +
    '.cbcal-read,.cbcal-note{margin:6px 0 0;font-size:13px}.cbcal td[aria-disabled="true"]{cursor:default}.cbcal td[aria-disabled="true"] .cbcal-box{opacity:.38}' +
    /* a narrow box (a phone): one month per row, every cell shows its day and figure */
    '@container (max-width:400px){.cbcal-months{grid-template-columns:minmax(0,1fr)}.cbcal td .cbcal-box{aspect-ratio:auto;min-height:44px}.cbcal-compact td .cbcal-d,.cbcal-compact td .cbcal-v{display:block}.cbcal-long td .cbcal-box i{display:none}' + ramp('.cbcal-compact td', [14, 24, 34, 44]) + ramp('.cbcal-legend', [14, 24, 34, 44]) + bars('.cbcal-compact td') + bars('.cbcal-legend') + '}';

  /** the one style tag, written on the first draw (the list-ctl-css.js precedent) */
  function injectCss() {
    var page = root.document;
    if (!page || !page.getElementById || page.getElementById('cbcal_css')) return;
    var tag = page.createElement('style');
    tag.id = 'cbcal_css';
    tag.textContent = STYLESHEET;
    page.head.appendChild(tag);
  }

  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('click', onClick);
    root.document.addEventListener('keydown', onKey, true);
    root.document.addEventListener('focusin', onFocus);
  }
  calendar.months = months;
  calendar.holidaysInAll = holidaysInAll;
  calendar.weekdayOf = weekdayOf;
  calendar.dayWords = dayWords;
  calendar.shiftDays = shiftDays;
  CBDraw.calendar = calendar;
})(typeof window !== 'undefined' ? window : globalThis);
