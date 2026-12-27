/* app/list-lab-page-lists.js — List Lab: the three list declarations (day book, dues, stock), the page's own code (second of three files).
 * ID        LLB001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      THE DECLARATIONS, the only part a page writes: the columns, groups, filters, search, detail and actions of the day book, the dues list and the 600-row stock list; published as window.ListLabLists(context)
 * CALLED BY list-lab.html (<script src>, after app/list-lab-page-sample.js and before app/list-lab-page.js, which mounts one of them)
 * FLOW      ListLabLists({ toast, refresh }) → { daybook, dues, big }, each a function that returns the declaration CBList.mount reads
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: it runs as one function and leaves only window.ListLabLists behind.
 */
(function () {
  'use strict';
  var sample = window.ListLabSample;
  var rupees = sample.rupees,
    shortDate = sample.shortDate;
  /** a function that reads one field of a row: the plain cell of most columns */
  function field(name) {
    return function (row) {
      return row[name];
    };
  }
  /** an action or bulk entry that says what it would do: a toast in the lab, the real work in the product */
  function says(id, label, context, words) {
    return {
      id: id,
      label: label,
      run: function (target) {
        context.toast(words(target));
      }
    };
  }
  /** a column of the day book: its key, its words and its layout, with the plain cell unless one is given */
  function daybookColumn(key, label, layout, cell) {
    return Object.assign({ key: key, label: label, cell: cell || field(key) }, layout);
  }
  /** the day book's columns, in their order, each with the priority that decides when a narrow window drops it */
  function daybookColumns() {
    var billCell = function (entry) {
      return entry.bill
        ? '<span class="cbl-link">' + esc(entry.bill) + '</span> <span class="cbl-dim">' + esc(entry.time) + '</span>'
        : '<span class="cbl-dim">—</span>';
    };
    return [
      daybookColumn('date', 'Date', { prio: 1, w: 110, sort: true, value: function (entry) { return +entry.date; } }, function (entry) { return shortDate(entry.date); }),
      daybookColumn('entry', 'Entry', { prio: 3, w: 190, sort: true, mono: true }),
      daybookColumn('party', 'Party', { prio: 2, w: 240, sort: true }),
      daybookColumn('kind', 'Kind', { prio: 5, w: 110, sort: true }),
      daybookColumn('bill', 'Bill', { prio: 4, w: 210, html: true }, billCell),
      daybookColumn('tender', 'Tender', { prio: 6, w: 110 }),
      daybookColumn('counter', 'Counter', { prio: 7, w: 110 }),
      daybookColumn('person', 'Rung by', { prio: 8, w: 110 }),
      daybookColumn('amount', 'Amount', { pin: 'end', w: 130, sort: true, value: field('amount') }, function (entry) { return rupees(entry.amount); })
    ];
  }
  /** the group a date falls in: its day, its week (from Monday) or its month, as [heading, key] */
  function dateGroup(date, mode) {
    if (mode === 'day') return [shortDate(date, { weekday: 'short', day: '2-digit', month: 'short' }), date.toDateString()];
    if (mode === 'week') {
      var monday = new Date(date);
      monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      return ['Week of ' + shortDate(monday), monday.toDateString()];
    }
    return [shortDate(date, { month: 'long', year: 'numeric' }), date.getFullYear() + '-' + date.getMonth()];
  }
  /** the day book's grouping by day, week or month, and the debit and credit figure of a group */
  function daybookGroup() {
    return {
      default: 'day',
      options: [
        ['day', 'Day'],
        ['week', 'Week'],
        ['month', 'Month']
      ],
      by: function (entry, mode) {
        return dateGroup(entry.date, mode);
      },
      fig: function (rows) {
        var total = rows.reduce(function (sum, entry) {
          return sum + entry.amount;
        }, 0);
        return rows.length + ' entr' + (rows.length === 1 ? 'y' : 'ies') + ' · Dr ' + rupees(total) + ' · Cr ' + rupees(total);
      }
    };
  }
  /** a filter that keeps the rows whose one field equals the chosen option */
  function equalsFilter(key, label, options, fieldName) {
    return {
      key: key,
      label: label,
      options: options,
      match: function (row, value) {
        return row[fieldName] === value;
      }
    };
  }
  /** the day book's four filters: kind, tender, counter and who rang it */
  function daybookFilters() {
    return [
      equalsFilter('kind', 'Kind', sample.kinds.map(function (item) { return item[0]; }), 'kind'),
      equalsFilter('tender', 'Tender', sample.tenders, 'tender'),
      equalsFilter('counter', 'Counter', ['Counter C1', 'Counter C2'], 'counter'),
      equalsFilter('person', 'Rung by', sample.people, 'person')
    ];
  }
  /** the open entry: its gist and its ledger lines in debit and credit columns */
  function entryDetail(entry) {
    var cell = function (words) {
      return '<div style="text-align:end">' + (words ? rupees(words) : '') + '</div>';
    };
    return (
      '<div class="gist">' +
      esc(entry.gist) +
      '</div><div style="display:grid;grid-template-columns:minmax(0,1fr) 120px 120px;gap:0 12px;max-width:720px;font-size:13.5px"><div class="cbl-dim">Code · Ledger</div><div class="cbl-dim" style="text-align:end">Debit</div><div class="cbl-dim" style="text-align:end">Credit</div>' +
      entry.lines
        .map(function (item) {
          return '<div><b>' + esc(item[0]) + '</b> ' + esc(item[1]) + '</div>' + cell(item[2]) + cell(item[3]);
        })
        .join('') +
      '</div>'
    );
  }
  /** the head of a list: its title and the notices that carry their own fix */
  function noticeHead(title, notices, context) {
    return {
      title: title,
      notices: notices.map(function (notice) {
        return {
          cls: notice[0],
          text: notice[1],
          onOpen: function () {
            context.toast(notice[2]);
          }
        };
      })
    };
  }
  /** the day book's head: the period picker (a pick refreshes the list) and its two warnings */
  function daybookHead(period, context) {
    var head = noticeHead(
      'Day book',
      [
        ['warn', '2 supplier bills to accept', 'Opens Bills (the warning carries its fix)'],
        ['warn', 'Walk-ins not closed', 'Opens the counter']
      ],
      context
    );
    head.period = {
      label: sample.periodLabel[period.value],
      value: period.value,
      custom: period.custom,
      presets: sample.periods,
      onPick: function (value, range) {
        period.value = value;
        if (range) period.custom = range;
        context.toast('Showing ' + value);
        context.refresh();
      }
    };
    return head;
  }
  /** the day book declaration: the long list with a period, groups, filters, an open row and two actions */
  function daybookOf(context, period) {
    return {
      key: 'lab-daybook',
      defaultCols: ['date', 'entry', 'party'],
      view: 'grid',
      rows: function () {
        return sample.entries;
      },
      id: field('id'),
      head: function () {
        return daybookHead(period, context);
      },
      columns: daybookColumns(),
      group: daybookGroup(),
      filters: daybookFilters(),
      search: function (entry) {
        return [entry.entry, entry.party, entry.bill, entry.kind, rupees(entry.amount)].join(' ');
      },
      searchHint: 'Search party, bill, amount',
      gist: field('gist'),
      next: entryDetail,
      actions: [
        says('open', 'Open bill', context, function (entry) { return 'Opens ' + entry.entry + ' in the one detail page'; }),
        says('reverse', 'Reverse this entry', context, function (entry) { return 'In the product: reverses ' + entry.entry; })
      ],
      onOpen: null
    };
  }
  /** a column of the dues list; the ageing buckets show their amount in rupees */
  function duesColumn(key, label, layout, cell, value) {
    var column = Object.assign({ key: key, label: label, cell: cell }, layout);
    if (value) column.value = value;
    return column;
  }
  /** the dues list's columns: party, total, oldest and the four ageing buckets */
  function duesColumns() {
    var bucket = function (at) {
      return function (due) {
        return rupees(due.b[at]);
      };
    };
    return [
      duesColumn('party', 'Party', { prio: 1, w: 260, sort: true }, field('party')),
      duesColumn('total', 'Total due', { prio: 2, w: 130, sort: true, num: true }, function (due) { return due.total ? rupees(due.total) : 'Settled'; }, field('total')),
      duesColumn('oldest', 'Oldest', { prio: 3, w: 110, sort: true }, function (due) { return due.days ? due.days + ' days' : '—'; }, field('days')),
      duesColumn('b0', 'Not due', { prio: 4, w: 120, num: true }, bucket(0)),
      duesColumn('b1', '< 30 d', { prio: 5, w: 120, num: true }, bucket(1)),
      duesColumn('b2', '30–90 d', { prio: 6, w: 120, num: true }, bucket(2)),
      duesColumn('b3', '> 90 d', { prio: 7, w: 120, num: true }, bucket(3))
    ];
  }
  /** how long a party has owed: the age band its oldest bill falls in */
  function ageBand(days) {
    return days > 90 ? 'Over 90 days' : days > 30 ? '30–90 days' : days > 0 ? 'Under 30 days' : 'Settled';
  }
  /** the dues list's grouping by age (or none) and the party count and total of a group */
  function duesGroup() {
    return {
      default: 'none',
      options: [
        ['age', 'By age'],
        ['none', 'None']
      ],
      by: function (due, mode) {
        if (mode !== 'age') return null;
        var band = ageBand(due.days);
        return [band, band];
      },
      fig: function (rows) {
        var total = rows.reduce(function (sum, due) {
          return sum + due.total;
        }, 0);
        return rows.length + ' part' + (rows.length === 1 ? 'y' : 'ies') + ' · ' + rupees(total);
      }
    };
  }
  /** the open party: its open bills, oldest first, or the note that nothing is open */
  function duesDetail(due) {
    var first = Math.round(due.total * 0.6);
    return (
      '<div class="gist">Open bills, oldest first</div>' +
      (due.total ? '<div>C2/26-27/0031 · ' + rupees(first) + '</div><div>C2/26-27/0044 · ' + rupees(due.total - first) + '</div>' : '<div class="cbl-dim">Nothing is open.</div>')
    );
  }
  /** the dues list declaration: parties that owe, aged, with receive-payment and reminder actions */
  function duesOf(context) {
    return {
      key: 'lab-dues',
      defaultCols: ['party', 'total', 'oldest'],
      rows: function () {
        return sample.dues;
      },
      id: field('id'),
      head: function () {
        return noticeHead('Dues', [['bad', '2 parties over 90 days', 'Opens the oldest']], context);
      },
      columns: duesColumns(),
      group: duesGroup(),
      filters: [
        {
          key: 'state',
          label: 'Showing',
          options: ['Owing', 'Settled'],
          match: function (due, value) {
            return value === 'Owing' ? due.total > 0 : !due.total;
          }
        }
      ],
      search: field('party'),
      next: duesDetail,
      actions: [
        says('pay', 'Receive payment', context, function (due) { return 'Receive payment from ' + due.party; }),
        says('remind', 'Send reminder', context, function (due) { return 'Reminder to ' + due.party; })
      ]
    };
  }
  /** the stock list's four columns: SKU, item, in stock and price */
  function stockColumns() {
    return [
      { key: 'no', label: 'SKU', prio: 1, w: 140, sort: true, mono: true, cell: field('no') },
      { key: 'name', label: 'Item', prio: 2, w: 260, sort: true, cell: field('name') },
      { key: 'stock', label: 'In stock', prio: 3, w: 110, sort: true, num: true, cell: field('stock') },
      {
        key: 'price',
        label: 'Price',
        pin: 'end',
        w: 130,
        sort: true,
        cell: function (item) {
          return rupees(item.price);
        },
        value: field('price')
      }
    ];
  }
  /** the 600-row stock list declaration: drawn 50 at a time, with a low-stock filter and two bulk actions */
  function bigOf(context) {
    var bulk = function (verb) {
      return function (rows) {
        return verb + ' ' + rows.length + ' items';
      };
    };
    return {
      key: 'lab-big',
      rows: function () {
        return sample.stock;
      },
      id: field('id'),
      head: function () {
        return { title: 'Stock (600 rows, drawn 50 at a time)' };
      },
      defaultCols: 'top3', columns: stockColumns(),
      search: function (item) {
        return item.no + ' ' + item.name;
      },
      filters: [
        {
          key: 'low',
          label: 'Stock',
          options: ['Low (under 10)'],
          match: function (item) {
            return item.stock < 10;
          }
        }
      ],
      bulk: [says('reprice', 'Reprice', context, bulk('Reprice')), says('hide', 'Hide', context, bulk('Hide'))],
      actions: [says('edit', 'Edit', context, function (item) { return 'Edit ' + item.no; })]
    };
  }
  /** the three declarations for a page that gives a toast and a refresh; the day book keeps its period between mounts */
  window.ListLabLists = function (context) {
    var period = { value: 'fy', custom: { from: '2026-07-01', to: '2026-09-30' } };
    return {
      daybook: function () {
        return daybookOf(context, period);
      },
      dues: function () {
        return duesOf(context);
      },
      big: function () {
        return bigOf(context);
      }
    };
  };
})();
