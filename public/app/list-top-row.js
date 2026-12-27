/* app/list-top-row.js — a list's own choices on the ONE top row (top-row.js): Group, Sort and the page's further dropdowns, in the list's line of controls (27 Dec).
 * OWNS      CBListTopRow.html(options, now) · CBListTopRow.bind(box, choose) · CBListTopRow.forList(list, sorts, own): the list's grouping and sorting said as menus, and a pick handed back
 * CALLED BY list-ctl.js, for a list declared with `toprow` (first: the Day book, cap-books.js bkDvMount)
 * FLOW      list-ctl ──▶ html(list options, { group, sort, sorts, t }) ──▶ CBTopRow.html ──▶ a pick ──▶ choose(key, value): Group and Sort are the list's, any other key is the page's
 * RULE      it keeps nothing and draws no look of its own: top-row.js draws, the list keeps the choice
 * CARD      14-accounting/books
 * ID        CMP033
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  /** the grouping as a menu, when the list offers more than one */
  function groupMenu(options, now) {
    var group = options.group;
    if (!group || (group.options || []).length < 2) return [];
    var choices = group.options.map(function (choice) { return [choice[0], now.t(choice[1])]; });
    return [{ key: 'group', label: now.t('Group'), value: now.group, options: choices, testid: (group.tid || options.key) + '-group', plain: true }];
  }

  /** the orders as a menu; the arrow on the chosen one says which way it runs, and a second press turns it */
  function sortMenu(options, now) {
    if ((now.sorts || []).length < 2 || (options.toprow && options.toprow.sortInFilters)) return [];
    var sort = now.sort || {};
    var choices = now.sorts.map(function (choice) {
      var arrow = choice.id === sort.key ? (sort.dir === -1 ? ' ↓' : ' ↑') : '';
      return [choice.id, now.t(choice.label) + arrow];
    });
    return [{ key: 'sort', label: now.t('Sort'), value: sort.key, options: choices, testid: options.key + '-sortby', plain: true }];
  }

  /** the row's markup: Group, Sort, then what the page adds */
  function html(options, now) {
    var own = options.toprow.menus ? options.toprow.menus() : [];
    return root.CBTopRow.html({ testid: options.key + '-toprow', menus: groupMenu(options, now).concat(sortMenu(options, now), own) });
  }

  /** once per list: a pick goes back to the list */
  function bind(box, choose) {
    if (box.__toprow) return;
    box.__toprow = true;
    root.CBTopRow.bind(box, { pick: choose, remove: function () {} });
  }

  /** a list's own top row; `own` is what the list lets it read and change: its words, grouping, order, and how a pick is kept and drawn again */
  function forList(list, sorts, own) {
    bind(list.el, function (key, value) { chosen(list, key, value, own); });
    return html(list.o, { group: own.group(list), sort: own.sort(list), sorts: sorts, t: function (words) { return own.words(list, words); } });
  }
  /** a pick on the top row: the list keeps its grouping and order, the page keeps its own */
  function chosen(list, key, value, own) {
    if (key !== 'group' && key !== 'sort') return list.o.toprow.pick(key, value);
    var current = own.sort(list);
    if (key === 'group') list.s.group = value;
    else list.s.sort = { key: value, dir: current && current.key === value ? -current.dir : 1 };
    own.keep();
  }

  root.CBListTopRow = { html: html, bind: bind, forList: forList };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBListTopRow;
})(typeof window !== 'undefined' ? window : globalThis);
