/* books-practice-views.js - what the Network page's two client views ask of the one client list (books-practice.js builds it).
 * ID        HOM001
 * OWNER     cb-network
 * OWNS      "Returns due" (what is due when) and "Client work" (who works on it, what is left): their columns, groups and order. A column is shown only for what the server answers: no return carries a state (bas.lodged_known is false), so there is no State column.
 * FLOW      books-practice.js listOptions -> CBPracticeKit.viewOptions(options, practiceState) -> the same options with this view's columns and group -> CBList.mount
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 * RISK      plain
 * CALLED BY network.html (script tag, before books-practice.js); Home does not load the client list
 */
(function (root) {
  'use strict';
  var practiceKit = root.CBPracticeKit; /* made by the practice files loaded before this one; this file only adds its part */
  var WEEK = 7;
  var DUE_HEADS = { overdue: 'Overdue', week: 'Due this week', month: 'Due this month', later: 'Due later', none: 'No return date' };
  var WORK_HEADS = { you: 'Waiting for you', check: 'Still to check', done: 'Nothing open' };

  /** the date a row's return is judged by: the oldest late one, else the next one */
  function dueDay(r) {
    var bas = r.bas || {};
    return (bas.overdue && bas.overdue.due) || bas.due_date || '';
  }
  function dueKey(r, today) {
    var bas = r.bas || {};
    if (bas.overdue) return 'overdue';
    if (!bas.due_date) return 'none';
    if (bas.due_in_days <= WEEK) return 'week';
    return bas.due_date.slice(0, 7) === String(today || '').slice(0, 7) ? 'month' : 'later';
  }
  function returnCell(r) {
    var bas = r.bas || {}, late = bas.overdue;
    if (!late) return root.esc(bas.due_date ? bas.form || '' : bas.why || '');
    var more = late.n > 1 ? ' <span class="sub">+' + root.esc(late.n - 1) + '</span>' : '';
    return root.esc(late.form || '') + (late.label ? ' · ' + root.esc(late.label) : '') + more;
  }
  function daysWords(days, words) {
    return ' <span class="sub">(' + root.esc(days) + ' ' + root.esc(practiceKit.translate(words)) + ')</span>';
  }
  function dayCell(r) {
    var bas = r.bas || {}, late = bas.overdue;
    if (late) return '<span style="color:var(--red-i)" data-testid="bas-overdue-' + root.esc(r.entity_id) + '">' + root.esc(practiceKit.dayWords(late.due)) + daysWords(late.days_late, 'days late') + '</span>';
    if (!bas.due_date) return '';
    return root.esc(practiceKit.dayWords(bas.due_date)) + (bas.due_in_days <= 30 ? daysWords(bas.due_in_days, 'days') : '');
  }
  function group(name, heads, keyOf, quiet) {
    return {
      default: name, tid: 'bp', order: Object.keys(heads),
      by: function (r) { var key = keyOf(r); return [practiceKit.translate(heads[key]), key]; },
      folded: function (key, rows) { return key === quiet && rows.length > 12; }
    };
  }
  function column(columns, key) {
    return columns.filter(function (c) { return c.key === key; });
  }
  function dueView(options, today) {
    var translate = practiceKit.translate, saved = column(options.columns, 'saved');
    var dueColumns = [
      { key: 'return', label: translate('Return'), prio: 1, w: 220, html: true, keep: true, cell: returnCell },
      { key: 'bas', label: translate('Due'), prio: 1, w: 200, html: true, keep: true, sort: 'bas', hfilter: 'bas', cell: dayCell }
    ];
    var byDay = { key: 'bas', label: translate('Return due'), cmp: function (a, b) { return (dueDay(a) || '9999').localeCompare(dueDay(b) || '9999'); } };
    return Object.assign(options, {
      columns: column(options.columns, 'name').concat(dueColumns, saved),
      defaultCols: ['name', 'return', 'bas'].concat(saved.length ? ['saved'] : []),
      sorts: [byDay].concat(options.sorts.filter(function (s) { return s.key === 'name'; })),
      group: group('due', DUE_HEADS, function (r) { return dueKey(r, today); }, 'later'),
      cardMax: 3
    });
  }
  function workKey(r) {
    if (r.queries && r.queries.on_us) return 'you';
    var checked = r.checked || {};
    return checked.n < checked.of ? 'check' : 'done';
  }
  function workView(options, rows) {
    var cols = options.defaultCols.filter(function (key) { return key !== 'bas' && key !== 'status' && key !== 'changed'; });
    var changed = rows.some(function (r) { return r.changed && r.changed.n; });
    if (changed) cols.splice(cols.indexOf('queries') + 1, 0, 'changed');
    return Object.assign(options, { defaultCols: cols, group: group('work', WORK_HEADS, workKey, 'done') });
  }
  /** the list options of the view that is open: state.returns = "Returns due", else "Client work" */
  practiceKit.viewOptions = function (options, state) {
    return state.returns ? dueView(options, state.data.today) : workView(options, state.data.clients || []);
  };
})(typeof window !== 'undefined' ? window : globalThis);
