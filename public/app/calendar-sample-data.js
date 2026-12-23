/* app/calendar-sample-data.js — the SAMPLE DATA of the day grid: each case is exactly what a real caller passes to CBDraw.calendar (rows, then the parameters). Made up: no real shop, person or brand.
 * ID        CHS004
 * OWNER     cb-reports
 * OWNS      window.CB_CALENDAR_SAMPLES: empty · one day · twelve months of one payee · large figures · holidays, closed days and flags
 * FLOW      plain data -> app/calendar-sample.js -> CBDraw.calendar
 * CARD      26-reporting-mis-and-bi/charts
 * RISK      plain
 */
(function (root) {
  'use strict';
  /** a made-up run of rows { date, amount_minor }: `perMonth` a month from July 2026, on the 1st, 2nd, 3rd ... */
  function madeRows(months, perMonth, amountOf) {
    var rows = [];
    for (var at = 0; at < months * perMonth; at += 1) {
      var date = new Date(Date.UTC(2026, 6 + Math.floor(at / perMonth), 1 + (at % perMonth)));
      rows.push({ date: date.toISOString().slice(0, 10), amount_minor: amountOf(at) });
    }
    return rows;
  }
  var fuel = function (at) {
    return 4400 + 110 * (at % 23);
  };
  var samples = [
    { key: 'empty', title: 'No lines yet', note: 'A range with nothing in it: the months stay, the sentence says why.', rows: [], params: { from: '2026-07-01', to: '2026-09-30' } },
    { key: 'one', title: 'One day', note: 'One row: its month only, the figure in the cell.', rows: [{ date: '2026-08-14', amount_minor: 6490 }], params: {} },
    { key: 'year', title: 'Twelve months, one payee', note: '300 lines, 25 a month. Press a day to list its lines.', rows: madeRows(12, 25, fuel), params: {} },
    { key: 'large', title: 'Large figures', note: 'The box grows with the longest figure; fewer months sit in a row.', rows: madeRows(3, 9, function (at) { return 1250000000 + 987654321 * (at % 5); }), params: {} },
    {
      key: 'marks', title: 'Holidays, closed days and flags', note: 'What the caller passes: holidays by day, closed weekdays (7 = Sunday), flags with a reason.', rows: madeRows(3, 27, fuel),
      params: {
        holidays: { '2026-08-03': 'Bank holiday (sample)', '2026-09-07': true },
        closed: [7],
        flags: { '2026-07-05': 'A Sunday: the shop is closed', '2026-08-12': 'Two lines of the same amount' }
      }
    }
  ];
  root.CB_CALENDAR_SAMPLES = samples;
  if (typeof module !== 'undefined' && module.exports) module.exports = samples;
})(typeof window !== 'undefined' ? window : globalThis);
