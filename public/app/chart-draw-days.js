/* app/chart-draw-days.js — CBDraw part: the "Days" filter any calendar page can use (REQ-SHOP-HOLIDAYS H1, H1b, H3; 2026-12-26).
 *
 * OWNS      CBDraw.calendar.days: on() · kinds(day, shop) · fit(rows, dayOf, choice, shop) → { fit, out, dim } · control(holder, choice, shop, onChange, opts) ·
 *           sentence(choice, shop, range, totals, opts) · table(holder, rows, opts) — "By day of the week".
 * CALLED BY the bank group's calendar (hand-off by calsort-1225); test tests/cal-days-1226.test.cjs. Loaded AFTER app/chart-draw-calendar.js.
 * FLOW      the shop's list (CBShopDays.of) + the ticks ──▶ kinds of each day ──▶ rows in / rows out ──▶ sentence and weekday table
 * ⭐ A DAY CAN BE SEVERAL THINGS and is found under each; A ROW IS COUNTED ONCE in every sum. It formats no money and adds none of its own:
 *   opts.sum, opts.format and opts.average come from the caller.
 * THE SHOP  { state: 'ready' | 'loading' | 'none' | 'unread', days: { 'YYYY-MM-DD': { name, source, unsure } }, busy: { 'YYYY-MM-DD': … }, closed: { … }, special: { … }, from, to }
 * THE CHOICE { weekdays: [1..7, Monday 1], days: ['YYYY-MM-DD'], holiday, closed, busy, special, other: true }; nothing ticked = every row. 'other' = none of holiday, closed, busy, special
 * ID        CHS007
 * CARD      26-reporting-mis-and-bi/charts
 * OWNER     cb-ux-locale
 * RISK      plain
 */
(function (root) {
  'use strict';
  var CBDraw = root.CBDraw;
  if (!CBDraw || !CBDraw.calendar) return; /* chart-draw-calendar.js loads first */
  var calendar = CBDraw.calendar,
    escape = CBDraw.kit.escape,
    WEEK = [1, 2, 3, 4, 5, 6, 7],
    MANY_DAYS = 3700 /* a range longer than ten years is a mistake, not a period */;

  var TICKS = ['holiday', 'closed', 'busy', 'special', 'other'],
    NAMED = { holiday: 'public holidays', closed: 'closed days', busy: 'busy days', special: 'special days', other: 'other days' };
  var NOT_READY = { none: 'No holidays entered yet', failed: 'The holiday list could not be read', loading: 'Reading the holiday list', unread: 'Days of the week only here' };

  var same = function (text) {
    return text;
  };
  var wordsOf = function (opts) {
    return (opts && opts.words) || same;
  };
  /* 2026-06-01 was a Monday: the week's names come from the person's locale, never from a list typed here */
  var dayName = function (weekday, shape) {
    return root.CBLocale.date(Date.parse(calendar.shiftDays('2026-06-01', weekday - 1) + 'T12:00:00Z'), { timeZone: 'UTC', weekday: shape || 'short' });
  };
  /* the two groups a person asks for in one press: the words are theirs, the days are the ticks */
  var GROUPS = [['CMP104-B04', 'Weekend', [6, 7]], ['CMP104-B05', 'Weekdays', [1, 2, 3, 4, 5]]];

  var OWN_MAPS = [['days', 'holiday'], ['closed', 'closed'], ['busy', 'busy'], ['special', 'special']]; /* the shop's map, and the kind a date in it is */
  /** what a day is: its weekday number as 'd1'..'d7', then 'holiday', 'closed', 'busy', 'special' as the shop's list says, else 'other' */
  function kinds(day, shop) {
    var list = ['d' + calendar.weekdayOf(day)];
    OWN_MAPS.forEach(function (pair) { if (shop && shop[pair[0]] && shop[pair[0]][day]) list.push(pair[1]); });
    if (list.length === 1) list.push('other'); /* a weekday is not a kind of day: a plain Monday is Monday and other */
    return list;
  }

  /** the ticks as the same names kinds() gives */
  function wanted(choice) {
    var ticks = choice || {};
    return (ticks.weekdays || []).map(function (weekday) { return 'd' + weekday; }).concat(TICKS.filter(function (name) { return ticks[name]; }));
  }
  function chosen(choice) {
    return wanted(choice).length > 0 || ((choice && choice.days) || []).length > 0;
  }
  function takes(day, choice, shop) {
    if (!chosen(choice)) return true;
    var asked = wanted(choice);
    return ((choice.days || []).indexOf(day) >= 0) || kinds(day, shop).some(function (kind) { return asked.indexOf(kind) >= 0; });
  }

  /** the rows the ticks keep and the rows they hide, each row once; dim(day) is for the calendar (opts.dim) */
  function splitRows(rows, dayOf, choice, shop) {
    var kept = [],
      out = [];
    (rows || []).forEach(function (row) {
      (takes(dayOf(row), choice, shop) ? kept : out).push(row);
    });
    return { fit: kept, out: out, dim: function (day) { return !takes(day, choice, shop); } };
  }

  function daysIn(range, today) {
    var list = [], /* sum-ok: a date is compared, nothing is added */
      last = range && today && today < range.to ? today : range && range.to;
    if (!range || !range.from || !last) return list;
    for (var day = range.from; day <= last && list.length < MANY_DAYS; day = calendar.shiftDays(day, 1)) list.push(day);
    return list;
  }
  /** does the holiday list answer for the whole period */
  function covers(shop, range) { /* sum-ok: dates compared, no money */
    return !!(shop && shop.state === 'ready' && shop.from && shop.to && range && shop.from <= range.from && shop.to >= range.to);
  }

  /** what is said when the list does not answer for the period; null when it does */
  function listGap(choice, shop, range, words) {
    var state = (shop && shop.state) || 'loading';
    if (state !== 'ready') return choice && choice.holiday ? [words(NOT_READY[state]) + '.'] : []; /* a holiday tick without a list says why it kept nothing */
    if (!range) return [];
    if (!covers(shop, range)) return shop.from && shop.to ? [words('Public holidays are listed from') + ' ' + calendar.dayWords(shop.from, 'full') + ' ' + words('to') + ' ' + calendar.dayWords(shop.to, 'full') + '.'] : [];
    return null;
  }
  /** "1 of these 4 Mondays is a public holiday" for each ticked weekday, or what the list does not cover */
  function holidayLines(choice, shop, range, opts) {
    var words = wordsOf(opts),
      missing = listGap(choice, shop, range, words);
    if (missing) return missing;
    var days = daysIn(range, opts && opts.today);
    return ((choice && choice.weekdays) || []).map(function (weekday) {
      var these = days.filter(function (day) { return calendar.weekdayOf(day) === weekday; }); /* sum-ok: days are counted, no money */
      var holidays = these.filter(function (day) { return !!shop.days[day]; }).length;
      if (!holidays) return '';
      return holidays + ' ' + words('of these') + ' ' + these.length + ' ' + dayName(weekday, 'long') + 's ' + words(holidays === 1 ? 'is a public holiday' : 'are public holidays') + '.';
    }).filter(Boolean);
  }

  /** what is shown: the ticks by name, the caller's count and written total, then what the holidays say. '' when nothing is ticked */
  function sentence(choice, shop, range, totals, opts) {
    if (!chosen(choice)) return '';
    var words = wordsOf(opts);
    var names = ((choice.weekdays) || []).map(function (weekday) { return dayName(weekday, 'long') + 's'; })
      .concat((choice.days || []).map(function (day) { return calendar.dayWords(day, 'full'); }), TICKS.filter(function (name) { return choice[name]; }).map(function (name) { return words(NAMED[name]); }));
    var head = names.join(', ') + (totals ? ': ' + totals.count + ', ' + totals.value : '') + '.';
    return [head].concat(holidayLines(choice, shop, range, opts)).join(' ');
  }

  var tick = function (name, value, on, label, off) {
    return '<label class="cbdays-tick"><input data-cbsid="CMP104-B01" type="checkbox" data-days="' + name + '" value="' + value + '"' + (on ? ' checked' : '') + (off ? ' disabled' : '') + '> ' + escape(label) + '</label>';
  };
  /** the holiday tick in each state of the list: it stays where it is and says why it cannot be used */
  function holidayTick(choice, shop, words) {
    var state = (shop && shop.state) || 'loading';
    if (state === 'unread') return '<span class="cbdays-why">' + escape(words(NOT_READY.unread) + '.') + '</span>';
    var unsure = state === 'ready' && Object.keys(shop.days || {}).some(function (day) { return shop.days[day].unsure; });
    var why = state !== 'ready' ? words(NOT_READY[state]) : unsure ? words('not confirmed') : '';
    return tick('holiday', '1', choice.holiday, words('Public holiday'), state !== 'ready') + (why ? '<span class="cbdays-why">' + escape(why) + '</span>' : '');
  }
  function otherTick(choice, shop, words) { /* a list not read cannot say which days are other */
    return shop && (shop.state === 'ready' || shop.state === 'none') ? tick('other', '1', choice.other, words('Other days')) : '';
  }
  function controlHtml(choice, shop, opts) {
    var words = wordsOf(opts),
      week = WEEK.map(function (weekday) { return tick('weekday', weekday, (choice.weekdays || []).indexOf(weekday) >= 0, dayName(weekday)); }).join(''),
      groups = GROUPS.map(function (group) {
        return '<button data-cbsid="' + group[0] + '" type="button" class="cbdays-chip" data-days-week="' + group[2].join(',') + '" aria-pressed="' + ((choice.weekdays || []).join(',') === group[2].join(',')) + '">' + escape(words(group[1])) + '</button>';
      }).join(''),
      singles = (choice.days || []).map(function (day) {
        return '<button data-cbsid="CMP104-B02" type="button" class="cbdays-chip" data-days-off="' + day + '" aria-label="' + escape(words('Take off') + ' ' + calendar.dayWords(day, 'short')) + '">' + escape(calendar.dayWords(day, 'short')) + ' ×</button>';
      }).join('');
    return (
      '<fieldset data-cbsid="CMP104" class="cbdays"><legend>' + escape(words('Days')) + '</legend>' + week + groups + holidayTick(choice, shop, words) +
      (shop && shop.closed ? tick('closed', '1', choice.closed, words('Closed day')) : '') +
      (shop && shop.busy ? tick('busy', '1', choice.busy, words('Busy day')) : '') +
      (shop && shop.special ? tick('special', '1', choice.special, words('Special day')) : '') +
      otherTick(choice, shop, words) +
      '<label class="cbdays-tick">' + escape(words('One day')) + ' <input data-cbsid="CMP104-B03" type="date" data-cbdate data-days="day"></label>' + singles + '</fieldset>'
    );
  }
  /** a day chosen by date stands once */
  function addDay(days, day) {
    if (day && days.indexOf(day) < 0) days.push(day);
  }
  /** the choice after one tick, date or chip */
  function changed(choice, target) {
    var next = { weekdays: (choice.weekdays || []).slice(), days: (choice.days || []).slice() };
    TICKS.forEach(function (kind) { next[kind] = !!choice[kind]; });
    var name = target.getAttribute('data-days'),
      takenOff = target.getAttribute('data-days-off'),
      week = target.getAttribute('data-days-week');
    if (week) next.weekdays = next.weekdays.join(',') === week ? [] : week.split(',').map(Number); /* pressed again, the group is taken off */
    else if (takenOff) next.days = next.days.filter(function (day) { return day !== takenOff; });
    else if (name === 'day') addDay(next.days, target.value);
    else if (TICKS.indexOf(name) >= 0) next[name] = target.checked;
    else if (name === 'weekday') next.weekdays = WEEK.filter(function (weekday) { return weekday === +target.value ? target.checked : next.weekdays.indexOf(weekday) >= 0; });
    return next;
  }
  /** draws the ticks into holder; onChange gets the new choice and the caller draws again */
  function control(holder, choice, shop, onChange, opts) {
    injectCss();
    var held = choice || {};
    holder.innerHTML = controlHtml(held, shop, opts);
    var box = holder.querySelector('.cbdays');
    box.addEventListener('change', function (event) { onChange(changed(held, event.target)); });
    box.addEventListener('click', function (event) {
      var chip = event.target.closest ? event.target.closest('[data-days-off],[data-days-week]') : null;
      if (chip) onChange(changed(held, chip));
    });
  }

  /** one line of the table: how many such days the period holds, the rows on them, their total and the average per day */
  function lineOf(days, rows, opts) {
    var held = rows.filter(function (row) { return days.indexOf(opts.dayOf(row)) >= 0; });
    if (!held.length) return { days: days.length, count: '', total: '—', average: '—' }; /* nothing paid: a dash, never a written zero */
    var total = opts.sum(held.map(opts.value));
    return { days: days.length, count: held.length, total: opts.format(total), average: days.length && opts.average ? opts.format(opts.average(total, days.length)) : '' };
  }
  var cells = function (label, line, head) {
    var cell = head ? 'th scope="row"' : 'th';
    return '<tr><' + cell + '>' + escape(label) + '</th><td>' + line.days + '</td><td>' + line.count + '</td><td>' + escape(line.total) + '</td><td>' + escape(line.average) + '</td></tr>';
  };
  /** "By day of the week": seven rows that add to the total; the public holidays among them stand below and are not added again */
  function table(holder, rows, opts) {
    injectCss();
    var words = wordsOf(opts),
      shop = opts.shop,
      days = daysIn(opts.range, opts.today),
      inPeriod = (rows || []).filter(function (row) { return days.indexOf(opts.dayOf(row)) >= 0; });
    var body = WEEK.map(function (weekday) {
      return cells(dayName(weekday, 'long'), lineOf(days.filter(function (day) { return calendar.weekdayOf(day) === weekday; }), inPeriod, opts), true);
    }).join('');
    var holidays = days.filter(function (day) { return kinds(day, shop).indexOf('holiday') >= 0; });
    var below = covers(shop, opts.range) && holidays.length ? cells(words('of these, public holidays'), lineOf(holidays, inPeriod, opts), true) : '';
    var heads = [words('Day'), words('Days'), words(opts.countHead || 'Payments') /* the page's own word for what it counts */, words('Total'), words('Average a day')];
    holder.innerHTML =
      '<div class="cbdays-scroll" tabindex="0"><table class="cbdays-table"><caption>' + escape(words('By day of the week')) + '</caption><thead><tr>' +
      heads.map(function (head) { return '<th scope="col">' + escape(head) + '</th>'; }).join('') + '</tr></thead><tbody>' + body + '</tbody>' +
      '<tfoot>' + cells(words('Total'), lineOf(days, inPeriod, opts), true) + below + '</tfoot></table></div>';
  }

  var STYLESHEET =
    '.cbdays{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;border:0;padding:0;margin:0;font-size:13px}.cbdays legend{float:left;font-weight:700;padding:0;margin-inline-end:12px}' +
    '.cbdays-tick{display:inline-flex;align-items:center;gap:4px;min-height:32px}.cbdays-why{color:var(--muted-2,var(--grey,#5E594D))}.cbdays-chip{min-height:32px;border:1px solid var(--line-2,#DDD6C6);border-radius:9px;background:var(--card,#fff);color:var(--ink,#1D1B16);padding:0 8px;font:inherit}' +
    '.cbdays-chip[aria-pressed="true"]{border-color:var(--ink,#1D1B16);font-weight:700}.cbdays-scroll{overflow-x:auto}.cbdays-table{border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;color:var(--ink,#1D1B16)}.cbdays-table caption{text-align:start;font-weight:700;padding:4px 0}' +
    '.cbdays-table th,.cbdays-table td{padding:3px 8px;border-bottom:1px solid var(--line,#E6E0D2);text-align:end;white-space:nowrap}.cbdays-table th:first-child{text-align:start}.cbdays-table tfoot tr:first-child>*{font-weight:700}' +
    '@media (max-width:620px){.cbdays-tick,.cbdays-chip{min-height:44px}}';
  function injectCss() {
    var page = root.document;
    if (!page || !page.getElementById || page.getElementById('cbdays_css')) return;
    var tag = page.createElement('style');
    tag.id = 'cbdays_css';
    tag.textContent = STYLESHEET;
    page.head.appendChild(tag);
  }

  /** the part's own switch on this device (cb_bank_days = 1) */
  function on() {
    return typeof root.cbStoreRead === 'function' && root.cbStoreRead('cb_bank_days', '') === '1';
  }

  calendar.days = { on: on, kinds: kinds, fit: splitRows, control: control, sentence: sentence, table: table };
})(typeof window !== 'undefined' ? window : globalThis);
