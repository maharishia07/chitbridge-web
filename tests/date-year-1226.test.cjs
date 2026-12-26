'use strict';
/* UX-294 (the owner, 26 Dec: "year is required at least 2 characters"): a written day with its month carries the year. A day and month without one is red
 * unless the line says why ("no-year-ok: <reason>": a chart axis, a calendar, today). TO_DO holds the places still to be changed; it only shrinks. */
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'public');
/* not read here: the till changes last, with date-forms.js on its shelf; public/engine is a copy of the engine and follows its release */
const LATER = ['till.html', 'engine'];
const TO_DO = {
  'app.html': 3, 'offer-lab-next.html': 1, 'shop.html': 1, 'testing.html': 1,
  'app/cap-books-overview.js': 2, 'app/cap-chit2.js': 1, 'app/cap-crm-chits.js': 1, 'app/cap-daybook-view.js': 1, 'app/cap-evidence.js': 1,
  'app/cap-messages.js': 1, 'app/cap-settings.js': 1, 'app/cap-tasks-assign.js': 1, 'app/cap-tasks-words.js': 1, 'app/cap-worklist.js': 1, 'app/cart.js': 1,
  'app/chart-draw-control.js': 1, 'app/list-lab-page-lists.js': 1, 'app/list-lab-page-sample.js': 1, 'app/mis-charts.js': 1, 'app/rail-bell-html.js': 1,
};

/** the lines of a source that ask for a day and a month and no year, and give no reason */
function yearless(source) {
  return source.split('\n').filter((line) => !/no-year-ok: \S/.test(line)).flatMap((line) => line.match(/\{[^{}]*\}/g) || [])
    .filter((o) => /\bday: *'(numeric|2-digit)'/.test(o) && /\bmonth: *'/.test(o) && !/\byear:/.test(o));
}
assert.strictEqual(yearless("CBLocale.date(d, { day: '2-digit', month: 'short' })").length, 1, 'a planted day without its year is seen');
assert.strictEqual(yearless("{ day: '2-digit', month: 'short' } /* no-year-ok: chart axis */").length, 0, 'a stated reason passes');
assert.strictEqual(yearless("{ day: '2-digit', month: 'short', year: '2-digit' }").length, 0);

const found = {};
(function walk(folder) {
  for (const entry of fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true })) {
    const name = folder ? folder + '/' + entry.name : entry.name;
    if (LATER.includes(name)) continue;
    if (entry.isDirectory()) walk(name);
    else if (/\.(js|html)$/.test(entry.name)) {
      const n = yearless(fs.readFileSync(path.join(ROOT, name), 'utf8')).length;
      if (n) found[name] = n;
    }
  }
})('');
const more = Object.keys(found).filter((name) => found[name] > (TO_DO[name] || 0));
assert.deepStrictEqual(more.map((name) => name + ': ' + found[name]), [], 'a day and month without the year: add year, or say why with "no-year-ok: <reason>"');
const done = Object.keys(TO_DO).filter((name) => (found[name] || 0) < TO_DO[name]);
assert.deepStrictEqual(done, [], 'these places are changed: take them off TO_DO');
console.log('date-year-1226: ok, ' + Object.values(found).reduce((a, b) => a + b, 0) + ' places still to do');
