/* app/shop-days.js — the ONE reader of which days are holidays, busy or closed for a shop (REQ-SHOP-HOLIDAYS H1, H2, H3).
 *
 * OWNS      CBShopDays.of(shop) → { state, days, busy?, closed?, special?, from, to } · CBShopDays.hold(entries) / held(): the shop's own entries, as their one source handed them over.
 * CALLED BY app/bank-group-calendar.js (bgcShop: the marks and the Days filter); test tests/shop-days-1226.test.cjs.
 * FLOW      the pack's official lists by state + the shop's state + its own entries ──▶ one map of dates for each kind ──▶ CBDraw.calendar.days (chart-draw-days.js)
 * ⭐ NOTHING IS GUESSED: a day is closed only when the shop's own list says so (never the viewer's "Working days"); with no official list the state says so.
 *   A firm's seat reads 'unread' (with only the days every state holds) until the server reads the client's list.
 * ⚠️ NO SERVER SOURCE FOR THE SHOP'S OWN LIST YET: hold() is its one way in; nothing on a page calls it today.
 * A LEGAL DUE DATE NEVER READS THIS (REQ-SHOP-HOLIDAYS H5): it reads the pack alone.
 * ID        BKS036
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      plain
 */
(function (root) {
  'use strict';
  /* the kinds of an own entry and the map each one fills: a new kind is one line here */
  var KINDS = { holiday: 'days', busy: 'busy', closed: 'closed', special: 'special' };
  var holding = [];

  var twoDigits = function (number) {
    return (number < 10 ? '0' : '') + number;
  };

  /** the days every list holds are marked for anyone; the shop's own state adds its days; an unconfirmed list says so */
  function official(shop) {
    var lists = shop.lists || null,
      out = {};
    if (!lists) return out;
    var calendar = root.CBDraw && root.CBDraw.calendar; /* "held by every list" is the calendar's one answer, never a second one here */
    var everywhere = calendar && calendar.holidaysInAll ? Object.keys(calendar.holidaysInAll(lists)) : [];
    var stateList = shop.state ? lists[shop.state] : null;
    everywhere.forEach(function (day) { out[day] = { name: '', source: 'official' }; });
    ((stateList && stateList.days) || []).forEach(function (day) {
      out[day] = { name: '', source: 'official' };
      if (stateList.list_status !== 'verified') out[day].unsure = true;
    });
    return out;
  }

  /** the dates one entry stands on: its own date, or that day and month in each year asked for */
  function datesOf(entry, years) {
    var date = String((entry && entry.date) || '');
    if (!entry.every_year) return [date];
    return (years || []).map(function (year) { return year + date.slice(4); }).filter(function (day) {
      var at = new Date(day + 'T12:00:00Z');
      return !isNaN(at) && day === at.getUTCFullYear() + '-' + twoDigits(at.getUTCMonth() + 1) + '-' + twoDigits(at.getUTCDate());
    });
  }

  /** the weekly closed days the shop said (1 = Monday), as entries on every such date of the years asked for; not said = none */
  function weekly(weekdays, years) {
    var out = [];
    if (!weekdays || !weekdays.length) return out;
    (years || []).forEach(function (year) {
      for (var at = new Date(year + '-01-01T12:00:00Z'); at.getUTCFullYear() === +year; at.setUTCDate(at.getUTCDate() + 1)) {
        if (weekdays.indexOf(at.getUTCDay() || 7) >= 0) out.push({ date: at.toISOString().slice(0, 10), name: '', kind: 'closed' });
      }
    });
    return out;
  }

  /** the shop's own entries laid beside the official days; the same kind twice on a day is one day with both names */
  function layEntries(maps, entries, years) {
    (entries || []).forEach(function (entry) {
      var slot = KINDS[entry && entry.kind];
      if (!slot) return;
      datesOf(entry, years).forEach(function (day) {
        var map = maps[slot] || (maps[slot] = {}),
          had = map[day],
          names = had && had.name ? [had.name] : [];
        if (entry.name && names.indexOf(entry.name) < 0) names.push(entry.name);
        map[day] = { name: names.join(', '), source: had ? had.source : 'own' };
        if (had && had.unsure) map[day].unsure = true;
      });
    });
  }

  /** the first and last day the official list answers for; empty when the shop's state has no list here */
  function cover(shop) {
    var own = shop.lists && shop.state ? shop.lists[shop.state] : null;
    var last = own && own.days && own.days.length ? own.days.slice().sort().pop() : '';
    return last && shop.from ? { from: shop.from, to: last.slice(0, 4) + '-12-31' } : { from: '', to: '' };
  }

  /** 'loading' until the shop's state is answered, then 'ready' when a day is marked, else 'none' */
  function stateOf(asked, days) {
    if (asked.lists && asked.state === null) return 'loading';
    return Object.keys(days).length ? 'ready' : 'none';
  }

  /**
   * shop = { lists: { NSW: { days, list_status } } | null, from: 'YYYY-MM-DD', state: 'NSW' | '' | null (not answered), entries?: [{ date, name, kind, every_year }],
   *          removed?: ['YYYY-MM-DD'] (official days that are not holidays for this shop), closedWeekdays?: [7], years: ['2026'], firm: boolean }
   */
  function of(shop) {
    var asked = shop || {};
    if (asked.firm) return { state: 'unread', days: official({ lists: asked.lists }), from: '', to: '' }; /* the days every state holds are true for any client; the viewer's state and list are not the client's */
    var maps = { days: official(asked) };
    (asked.removed || []).forEach(function (day) { delete maps.days[day]; });
    layEntries(maps, (asked.entries || holding).concat(weekly(asked.closedWeekdays, asked.years)), asked.years);
    var range = cover(asked);
    var answer = { state: stateOf(asked, maps.days), days: maps.days, from: range.from, to: range.to };
    if (maps.busy) answer.busy = maps.busy;
    if (maps.closed) answer.closed = maps.closed;
    if (maps.special) answer.special = maps.special;
    return answer;
  }

  var api = {
    of: of,
    hold: function (entries) { holding = (entries || []).slice(); },
    held: function () { return holding.slice(); }
  };
  root.CBShopDays = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
