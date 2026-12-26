'use strict';
/* the two written forms of a day (public/app/date-forms.js): 02 Jan 27 in tables, 02 Jan 2027 in titles and on paper (the owner, 26 Dec) */
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8');
const page = {};
vm.createContext(page);
vm.runInContext(`var CBLocale = {
  date: function (ts, opts) { return new Date(ts).toLocaleDateString('en-AU', Object.assign({ timeZone: 'Australia/Sydney' }, opts)); },
  datetime: function (ts, opts) { return new Date(ts).toLocaleString('en-AU', Object.assign({ timeZone: 'Australia/Sydney' }, opts)); }
};`, page);
vm.runInContext(read('date-forms.js'), page);
const form = page.dateForm;

assert.strictEqual(form('2027-01-02', 'short'), '02 Jan 27');
assert.strictEqual(form('2027-01-02', 'full'), '02 Jan 2027');
assert.strictEqual(form('2027-01-02'), '02 Jan 2027', 'no form asked: the full one');
assert.strictEqual(form('2026-10-14', 'short'), '14 Oct 26', 'a two-figure day is not padded again');
assert.strictEqual(form('2026-09-07', 'full'), '07 Sep 2026', 'September in three letters');
assert.strictEqual(form('2026-06-30', 'short'), '30 Jun 26');
assert.strictEqual(form('2026-07-01', 'short'), '01 Jul 26');
assert.strictEqual(form('2027-01-07', 'short'), '07 Jan 27', 'day 7 of year 27: only the day is padded');
assert.strictEqual(form('', 'short'), '—');
assert.strictEqual(form(null, 'full'), '—');
assert.strictEqual(form('not a day', 'short'), 'not a day');

/* a moment: the shop's day, the time as it was (its hour is never padded in place of the day) */
const stamp = form('2027-01-01T15:05:00Z', 'short', true);
assert(/^02 Jan 27\b.*\b2:05\s?am$/i.test(stamp), 'Sydney reads it on the next day: ' + stamp);
assert(form('2027-03-02T03:02:00Z', 'full', true).startsWith('02 Mar 2027'), 'day 2 at 2 pm: the day is padded, not the hour');

/* helpers.js hands a named form here, and writes as before when none is named; accounts.html loads this file before it */
const helpers = read('helpers.js');
assert(helpers.includes("return form && typeof dateForm === 'function' ? dateForm : plain;"), 'the one choice');
assert(helpers.includes('return shopWriter(form, shopDayPlain)(value, form);'), 'shopDay');
assert(helpers.includes('return shopWriter(form, shopStampPlain)(value, form, true);'), 'shopStamp');
const html = require('../e2e/lib/page-text.cjs').pageText('accounts.html');   /* the page's html and its own scripts, the one way a check reads a page */
assert(html.indexOf('/app/date-forms.js') > 0 && html.indexOf('/app/date-forms.js') < html.indexOf('/app/helpers.js'), 'accounts.html loads it first');
console.log('date-forms-1226: ok');
