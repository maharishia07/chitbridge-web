/* date-forms.js — THE TWO WRITTEN FORMS of a day (the owner, 26 Dec: the day in two digits and always a year, so that all look aligned).
 * OWNS      dateForm(value, form, withTime): 'short' = 02 Jan 27 (tables, lists) · 'full' = 02 Jan 2027 (titles, sentences, printed papers, a return); the month word in three letters.
 *           Chart axes, calendars and "today / 3h ago" write no year and do not come here.
 * CALLED BY helpers.js shopDay(value, form) and shopStamp(value, form); loaded before helpers.js
 * FLOW      a stored day or moment → CBLocale's words (the locale's own language and order of day and month) → day padded, month cut to three letters
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 */
function dateForm(value, form, withTime) {
  var text = String(value == null ? '' : value);
  if (!text) return '—';
  var bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  var ts = bare ? Date.UTC(+bare[1], +bare[2] - 1, +bare[3], 12) : value; /* sum-ok: a calendar month's number for Date, no money */
  if (isNaN(new Date(ts).getTime())) return text;
  var zoned = bare ? { timeZone: 'UTC' } : {};
  var opts = Object.assign({ day: 'numeric', month: 'short', year: form === 'short' ? '2-digit' : 'numeric' }, zoned);
  var timed = withTime && !bare;
  if (timed) Object.assign(opts, { hour: 'numeric', minute: '2-digit' });
  var out = typeof CBLocale !== 'undefined' ? (timed ? CBLocale.datetime(ts, opts) : CBLocale.date(ts, opts)) : '';
  if (!out) return text.slice(0, 10);
  var day = String(CBLocale.date(ts, Object.assign({ day: 'numeric' }, zoned))).replace(/\D/g, '');
  /* a lone digit that is the day: not part of the time or of a longer number */
  if (day.length === 1) out = out.replace(new RegExp('(^|[^0-9:.])' + day + '(?![0-9:.])'), '$10' + day);
  return out.replace(/\b(Sept|June|July)\b/, function (word) { return word.slice(0, 3); });
}
