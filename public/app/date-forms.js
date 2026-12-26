/* date-forms.js — THE TWO WRITTEN FORMS of a day (the owner, 26 Dec: the day in two digits and always a year, so that all look aligned).
 * ID        CMP101
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      dateForm(value, form, withTime): 'short' = 02 Jan 27 (tables, lists) · 'full' = 02 Jan 2027 (titles, sentences, printed papers, a return); the month word in three letters.
 *           Chart axes, calendars and "today / 3h ago" write no year and do not come here.
 * CALLED BY pages as shopDay(value, form) and shopStamp(value, form): loaded after helpers.js, it takes a named form and leaves every other call to the plain writers there
 * FLOW      a stored day or moment → CBLocale's words (the locale's own language and order of day and month) → day padded, month cut to three letters
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 */
/** a calendar day (YYYY-MM-DD) as its noon in UTC, so no zone moves it; null for anything else */
function dateFormNoon(text) {
  var parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return parts ? Date.UTC(+parts[1], +parts[2] - 1, +parts[3], 12) : null; /* sum-ok: a calendar month's number for Date, no money */
}

/** what the locale is asked to write */
function dateFormAsked(form, zoned, timed) {
  var opts = Object.assign({ day: 'numeric', month: 'short', year: form === 'short' ? '2-digit' : 'numeric' }, zoned);
  return timed ? Object.assign(opts, { hour: 'numeric', minute: '2-digit' }) : opts;
}

/** the locale's own words; '' on a page without CBLocale */
function dateFormWords(ts, opts, timed) {
  if (typeof CBLocale === 'undefined') return '';
  return timed ? CBLocale.datetime(ts, opts) : CBLocale.date(ts, opts);
}

/** the day in two digits and the month in three letters; a lone digit that is the day is padded, never part of the time or of a longer number */
function dateFormAligned(words, dayOfMonth) {
  var padded = dayOfMonth.length === 1 ? words.replace(new RegExp('(^|[^0-9:.])' + dayOfMonth + '(?![0-9:.])'), '$10' + dayOfMonth) : words;
  return padded.replace(/\b(Sept|June|July)\b/, function (word) { return word.slice(0, 3); });
}

/** a stored day or moment in the named form; '—' when there is none, the text itself when it is no date */
function dateForm(value, form, withTime) {
  var text = String(value == null ? '' : value);
  if (!text) return '—';
  var noon = dateFormNoon(text), ts = noon === null ? value : noon;
  if (isNaN(new Date(ts).getTime())) return text;
  var zoned = noon === null ? {} : { timeZone: 'UTC' }, timed = withTime && noon === null;
  var words = dateFormWords(ts, dateFormAsked(form, zoned, timed), timed);
  if (!words) return text.slice(0, 10);
  return dateFormAligned(words, String(CBLocale.date(ts, Object.assign({ day: 'numeric' }, zoned))).replace(/\D/g, ''));
}

/** a plain writer of helpers.js that also takes a named form: a call with a form is written here, one without stays the writer's own */
function dateFormOver(plain, withTime) {
  return function (value, form) {
    return form ? dateForm(value, form, withTime) : plain(value);
  };
}
if (typeof shopDay === 'function') shopDay = dateFormOver(shopDay, false);
if (typeof shopStamp === 'function') shopStamp = dateFormOver(shopStamp, true);
