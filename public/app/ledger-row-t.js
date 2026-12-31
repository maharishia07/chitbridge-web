/* app/ledger-row-t.js — the T-account under the one-row head (switch part 'ledgerrow'): the opening is the first line of its side, the columns sort, a pressed line says its entry.
 * OWNS      CBLedgerT.on() · .rows(reply, split, side, currency, mark) · .query(): a side's column headings, its opening balance and lines, and the order asked of the server
 * CALLED BY cap-books-taccount.js (bkTRowsHTML, bkTFootHTML, bkTFetch), each through window.CBLedgerT
 * FLOW      the T's own split (sides, opening, closing, totals) ──▶ lines ordered as chosen ──▶ a heading press orders them again; Date the other way is read from the server when not every entry is held
 * RULE      it adds up nothing and changes no figure: opening, closing and totals are the split's; an order by name or amount is offered only when every entry of the period is loaded, and said so otherwise
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-finance
 * RISK      ui (screen only)
 */
'use strict';
(function (root) {
  var state = { by: 'date', dir: 1 };
  var HEADS = [['date', 'Date'], ['name', 'Name'], ['amount', 'Amount']];
  var escape = function (text) { return root.esc(String(text === null || text === undefined ? '' : text)); };

  /** is the T drawn in the one-row form */
  function on() {
    return !!(root.CBLedgerRow && root.CBLedgerRow.on());
  }

  /** what a line is named by: the party, and where there is none, the account on the other side */
  function nameOf(line) {
    return line.party_name || (line.other && line.other.name) || line.what || '';
  }

  /** the opening balance as the first line of its side, drawn by the closing line's own helper (bkTCarryHTML), in bold; '' on the other side. A zero opening has no side of its own, so it stands on the account's normal side */
  function openingHtml(reply, split, side, currency) {
    var opening = split.opening;
    if (!opening) return '';
    var normal = root.CBLedgerOrder && root.CBLedgerOrder.ownSide(1, reply.account && reply.account.nature) < 0 ? 'credit' : 'debit';
    return (opening.minor ? opening.side : normal) === side ? root.bkTCarryHTML('tac-opening-' + side, reply.from, 'Balance b/d (opening balance)', plainAmount(opening.minor, currency), false) : '';
  }

  /** the lines of one side in the chosen order; the order they came in stands where nothing else is asked */
  function ordered(items, whole) {
    if (state.by !== 'date' && !whole) return items;
    var compare = {
      date: function (first, second) { return String(first.line.date).localeCompare(String(second.line.date)); },
      name: function (first, second) { return nameOf(first.line).localeCompare(nameOf(second.line), undefined, { numeric: true }); },
      amount: function (first, second) { return root.CBMoney.compareMinor(first.minor, second.minor, first.currency); }
    }[state.by];
    return items.slice().sort(function (first, second) { return compare(first, second) * state.dir; });
  }

  /** the column headings: a press orders by that column, a second press turns it */
  function headingHtml(side, whole) {

    var cells = HEADS.map(function (head) {
      var key = head[0], held = key === 'date' || whole, mark = state.by === key ? (state.dir > 0 ? ' ↑' : ' ↓') : '';
      var why = held ? '' : ' disabled title="' + escape(root.tx('Name and amount sort once every entry of the period is loaded.')) + '"';
      return '<button type="button" data-cbsid="BKS014-C36" class="lrt-h lrt-' + key + '" data-testid="tac-sort-' + side + '-' + key + '" data-lrt-sort="' + key + '"' + why + '>' + escape(root.tx(head[1]) + mark) + '</button>';
    }).join('');
    return '<div class="lrt-head">' + cells + '</div>';
  }

  /** a day as the lists write it: 18 Jul 26 */
  function shortDay(date) {
    return root.bkDvFmt ? root.bkDvFmt(String(date).slice(0, 10), { day: '2-digit', month: 'short', year: '2-digit' }) : root.bkDate(date);
  }

  /** an amount without its symbol, as the Day book writes one (the column head names the currency) */
  function plainAmount(minor, currency) {
    var view = root.CBDayView;
    return view && view.plain ? view.plain(minor, currency) : root.bkMoney(minor, currency);
  }

  /** one line: day, name with the line's marks, amount; its entry number and the other account stand under it once pressed; `mark` is the entry the page asked to see */
  function lineHtml(item, side, index, currency, mark) {
    var line = item.line, number = line.entry_no || line.ref || '';
    var marks = typeof root.bkTMarksHTML === 'function' ? root.bkTMarksHTML(item, 'tac-rev-' + side + '-' + index) : '';
    return '<div class="tac-row lrt-row' + (mark && mark === line.entry_id ? ' hit' : '') + '" role="button" tabindex="0" aria-expanded="false" data-cbsid="BKS014-C36" data-key="' + escape(line.entry_id || number) + '" data-chit="' + escape(line.source_chit_id) + '" data-no="' + escape(number) +
      '" data-testid="tac-' + side + '-' + index + '"><span class="tac-d">' + escape(shortDay(line.date)) + '</span><span class="tac-w">' + escape(nameOf(line)) + marks + '</span><span class="num">' + escape(plainAmount(item.minor, currency)) + '</span></div>';
  }

  /** the headings and lines of one side; an empty side keeps its headings, as the drawing does */
  function rows(reply, split, side, currency, mark) {
    var near = reply.lines || [];
    var items = split[side].map(function (item) { return { line: item.line, minor: item.minor, currency: currency, near: near }; });
    return headingHtml(side, split.whole || !items.length, currency) + openingHtml(reply, split, side, currency) + ordered(items, split.whole).map(function (item, index) { return lineHtml(item, side, index, currency, mark); }).join('');
  }

  /** the order asked of the server: newest first only when Date is turned round */
  function query() {
    return on() && state.by === 'date' && state.dir < 0 ? { order: 'desc' } : {};
  }

  /** what a pressed line opens: the entry number, the other account, Reverse and the entry itself */
  function detailHtml(line) {
    var other = root.bkLgOtherWords(line), pick = typeof root.bkPickOtherHTML === 'function' ? root.bkPickOtherHTML(line, other) : '';
    var actions = typeof root.bkLgActions === 'function' ? root.bkLgActions() : null;
    var may = actions && actions[0].when(line);
    return '<span class="mono">' + escape(line.entry_no || line.ref || '') + '</span> · ' + escape(root.tx('against')) + ' ' + (pick || escape(other)) +
      (may ? ' · <button type="button" data-cbsid="BKS014-C36" class="lrt-do" data-testid="tac-reverse" data-lrt-do="reverse">' + escape(root.tx('Reverse')) + '</button>' : '') +
      ' · <button type="button" data-cbsid="BKS014-C36" class="lrt-do" data-testid="tac-open-entry" data-lrt-do="open">' + escape(root.tx('Open')) + '</button>';
  }

  /** the words open under a line, or null; an entry opened from them stands between the two */
  function moreOf(row) {
    for (var next = row.nextElementSibling; next && !next.classList.contains('tac-row'); next = next.nextElementSibling) {
      if (next.classList.contains('lrt-more')) return next;
    }
    return null;
  }

  /** shut what is open under a line: the words and the entry opened from them */
  function shut(row) {
    var more = moreOf(row);
    if (!more) return false;
    root.bkTClose(row);
    more.remove();
    row.setAttribute('aria-expanded', 'false');
    return true;
  }

  /** open or shut the words under a line */
  function toggle(row) {
    if (shut(row)) return;
    var found = root.bkTLineAt(row);
    if (!found) return;
    var box = root.document.createElement('div');
    box.className = 'lrt-more';
    box.setAttribute('data-testid', 'tac-more');
    box.innerHTML = detailHtml(found.line);
    box.lrtRow = row;
    row.after(box);
    row.setAttribute('aria-expanded', 'true');
  }

  /** a press inside the words under a line: reverse the entry, or open it as a line press did before */
  function detailPress(button) {
    var row = button.closest('.lrt-more').lrtRow, found = root.bkTLineAt(row);
    if (!found) return;
    if (button.getAttribute('data-lrt-do') === 'reverse') root.bkLgActions()[0].run(found.line);
    else root.bkTPress(row);
  }

  /** order by a column: the same one turns round; newest or oldest first is read again when not every entry is held */
  function sortBy(key, host) {
    state = { by: key, dir: state.by === key ? -state.dir : 1 };
    var drawn = host && host.__t;
    if (drawn) root.bkTPaint(host, drawn.code, drawn.mark, drawn.testId);
  }

  /** a press this file answers: in a T of rows, not on a link */
  function ours(event) {
    return on() && !!event.target.closest('#lg_t,#bkw_ledger_pop .tac') && !event.target.closest('a');
  }
  /** every press in the T, in one place */
  function pressed(event) {
    if (!ours(event)) return;
    var head = event.target.closest('[data-lrt-sort]'), button = event.target.closest('[data-lrt-do]'), row = event.target.closest('.lrt-row');
    if (head) sortBy(head.getAttribute('data-lrt-sort'), head.closest('.tac').parentNode);
    else if (event.target.closest('#bkw_ledger_pop')) return; /* over a rule the lines are read only */
    else if (button) detailPress(button);
    else if (row && (event.type === 'click' || event.key === 'Enter' || event.key === ' ')) toggle(row);
  }

  var STYLES = 'html.bf-ledgerrow .lrt-head,html.bf-ledgerrow .tac .tac-row{display:grid;grid-template-columns:6rem minmax(0,1fr) auto;gap:8px}html.bf-ledgerrow .lrt-head{padding-inline:12px;position:sticky;top:0;background:var(--card);border-bottom:1px solid var(--line);z-index:1}' +
    'html.bf-ledgerrow :is(#bk_lt,#bkw_ledger_pop) button.lrt-h{border:0;border-radius:0;background:none;min-height:28px;color:var(--grey);font:inherit;font-size:12px;text-align:start;padding:4px 0;cursor:pointer}html.bf-ledgerrow :is(#bk_lt,#bkw_ledger_pop) button.lrt-amount{text-align:end}html.bf-ledgerrow :is(#bk_lt,#bkw_ledger_pop) button.lrt-h:disabled{cursor:default;opacity:.55}' +
    'html.bf-ledgerrow .lrt-why{margin:0;padding:2px 0;color:var(--grey);font-size:12px}html.bf-ledgerrow .lrt-more{padding:6px 8px;background:var(--card);font-size:13px}html.bf-ledgerrow :is(#bk_lt,#bkw_ledger_pop) button.lrt-do{border:0;background:none;min-height:0;color:inherit;font:inherit;text-decoration:underline;padding:0;cursor:pointer}';
  /** on a line: Enter or Space is its press, Escape shuts what is open under it */
  function keyed(event) {
    if (!event.target.classList.contains('lrt-row')) return;
    if (event.key === 'Escape') shut(event.target);
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pressed(event); }
  }

  if (root.document && root.document.head && on()) {
    var style = root.document.createElement('style');
    style.id = 'lrt_css';
    style.textContent = STYLES;
    root.document.head.appendChild(style);
    root.document.addEventListener('click', pressed);
    root.document.addEventListener('keydown', keyed);
  }

  root.CBLedgerT = { on: on, rows: rows, query: query, nameOf: nameOf, money: plainAmount, day: shortDay };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBLedgerT;
})(typeof window !== 'undefined' ? window : globalThis);
