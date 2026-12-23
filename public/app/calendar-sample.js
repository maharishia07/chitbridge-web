/* app/calendar-sample.js — the day grid on screen from sample data: each case drawn through the parameter contract, with what was passed and what a press hands back.
 * ID        CHS005
 * OWNER     cb-reports
 * OWNS      the calendar panels of public/chart-sample.html (#calendar), the ?theme= look of that section
 * CALLED BY public/chart-sample.html
 * FLOW      CB_CALENDAR_SAMPLES -> CBDraw.calendar -> press a day -> onPick(day, rows) -> the rows listed
 * CARD      26-reporting-mis-and-bi/charts
 * RISK      plain
 */
(function (root) {
  'use strict';
  var CURRENCY = 'AUD';
  var chosen = {};
  var amountText = function (minor) {
    return root.fmtMoney(root.CBUiMoney.minorToMajor(minor, CURRENCY), CURRENCY);
  };
  var whole = function (minor) {
    return root.CBLocale.number(root.CBUiMoney.minorToMajor(minor, CURRENCY), { maximumFractionDigits: 0 });
  };
  var addMoney = function (values) {
    return root.CBMoney.sumMinor(values, CURRENCY, function (value) {
      return value;
    });
  };

  /** the parameters every case shares: how a row gives its day and value, and how a total is written */
  function paramsOf(sample) {
    return Object.assign(
      {
        id: 'sample-' + sample.key,
        day: function (row) { return row.date; },
        value: function (row) { return row.amount_minor; },
        sum: addMoney,
        format: amountText,
        short: whole,
        selected: chosen[sample.key] || '',
        onPick: function (day) {
          chosen[sample.key] = day;
          paint(sample);
        }
      },
      sample.params
    );
  }

  /** what a real caller would write, as text */
  function passedText(sample) {
    var head = 'rows: ' + sample.rows.length + ' of { date, amount_minor }\n' + (sample.rows.length ? 'first: ' + JSON.stringify(sample.rows[0]) + '\n' : '');
    return head + 'day: row.date · value: row.amount_minor · sum: CBMoney.sumMinor · format: money · short: whole units\n' + 'also: ' + JSON.stringify(sample.params);
  }

  function pickedHtml(sample) {
    var day = chosen[sample.key];
    if (!day) return '';
    var rows = sample.rows.filter(function (row) { return row.date === day; });
    return '<ul data-testid="calendar-picked">' + rows.map(function (row) { return '<li>' + root.esc(row.date + ' · ' + amountText(row.amount_minor)) + '</li>'; }).join('') + '</ul>';
  }

  function paint(sample) {
    var host = root.document.getElementById('cal-' + sample.key);
    host.innerHTML = root.CBDraw.calendar(sample.rows, paramsOf(sample)) + pickedHtml(sample);
  }

  /** ?theme=dark or cream: that theme's own tokens on this section only */
  function themeSection(section) {
    var asked = /[?&]theme=([a-z-]+)/.exec(root.location.search);
    var theme = asked && root.CBScreen.APP_THEMES[asked[1]];
    if (!theme) return;
    var vars = theme.vars || {};
    Object.keys(vars).forEach(function (name) { section.style.setProperty(name, vars[name]); });
    section.style.background = 'var(--paper)';
    section.style.color = 'var(--ink)';
  }

  function mount() {
    var section = root.document.getElementById('calendar');
    if (!section) return;
    themeSection(section);
    section.innerHTML = '<h2>Calendar, from sample data</h2>' + root.CB_CALENDAR_SAMPLES.map(function (sample) {
      return '<section class="card" data-testid="calendar-case-' + sample.key + '"><h3>' + root.esc(sample.title) + '</h3><p>' + root.esc(sample.note) + '</p><div id="cal-' + sample.key + '"></div><pre style="white-space:pre-wrap;word-break:break-word;font-size:12px">' + root.esc(passedText(sample)) + '</pre></section>';
    }).join('');
    root.CB_CALENDAR_SAMPLES.forEach(paint);
  }
  mount();
})(window);
