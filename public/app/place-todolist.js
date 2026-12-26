/**
 * app/place-todolist.js — THE TO DO PAGE AS A LIST BY DAY (switch word "todolist"): three groups, Late · Coming · No fixed day, and columns By when · What · Amount · one button.
 * It takes the place of accounts-page-views.js accTodo when the switch is on; off, nothing here runs.
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      money (it shows figures the books sent; it works none out)
 * OWNS      CBTodoList.page(body) (reads and paints) · CBTodoList.html(rows) (the list's markup from a todo answer) · CBTodoList.again()
 * CALLED BY app/books-places.js (fetched only when the word is on; it paints the view todo through CBPlaces.add)
 * FLOW      GET /api/books/todo (todoRowsRead) → the SERVER's order, group, day and figures → painted; a button opens what the old row opened (todoGo)
 * ⭐ NOTHING IS WORKED OUT HERE: the group, the day and the days to it come on the row (api books-todo-order); an amount is shown only where the row or its one item carries it.
 * CARD      16-finance/books-todo
 */
(function (root) {
  'use strict';
  const RETURN_LINES = 3; /* the returns past their day that get a line each; the rest share one */
  const GROUPS = [['late', 'Late'], ['soon', 'Coming'], ['tidy', 'No fixed day']];
  let host = null;

  const dayWords = (day) => CBLocale.date(day, { day: '2-digit', month: 'short', year: '2-digit' });
  function farWords(days) {
    if (days === 0) return tx('today');
    if (days === -1) return tx('1 day late');
    if (days === 1) return tx('in 1 day');
    return days < 0 ? txf('{n} days late', { n: -days }) : txf('in {n} days', { n: days });
  }
  /** the By when cell: the server's day and how far it is; the late customers say Now; a row with no fixed day says so; a late row with no day says nothing */
  function whenHtml(line) {
    if (line.by) return '<span class="tl-day">' + esc(dayWords(line.by)) + '</span><span class="tl-far">' + esc(farWords(line.days)) + '</span>';
    if (line.kind === 'customers_late') return '<span class="tl-day">' + esc(tx('Now')) + '</span><span class="tl-far">' + esc(tx('all past their day')) + '</span>';
    return line.group === 'tidy' ? '<span class="tl-far">' + esc(tx('When you can')) + '</span>' : '';
  }
  /** the figure a row may show: its own, or the one item's tax still to pay; none when unknown, hidden from this seat or spread over several periods */
  function amountOf(row) {
    if (row.kind === 'customers_late') return { minor: row.amount_minor, currency: row.currency };
    const only = row.kind === 'gst_due' && row.items && row.items.length === 1 ? row.items[0] : null;
    return only ? { minor: only.owed_minor, currency: only.currency } : {};
  }
  function amountHtml(row) {
    const amount = amountOf(row);
    return amount.minor === null || amount.minor === undefined || typeof bkMoney !== 'function' ? '' : esc(bkMoney(amount.minor, amount.currency));
  }
  /** one line per row; the returns past their day get one each, the oldest first, then one for the rest */
  function linesOf(row, index) {
    const plain = { kind: row.kind, group: row.group || 'tidy', by: row.by, days: row.days, words: row.words, amount: amountHtml(row), row, index };
    const returns = row.kind === 'return_overdue' && Array.isArray(row.items) ? row.items.filter((item) => item.due && item.form).sort((a, b) => (a.due < b.due ? -1 : 1)) : [];
    if (returns.length < 2) return [plain];
    const lines = returns.slice(0, RETURN_LINES).map((item) => Object.assign({}, plain, { by: item.due, days: -item.days_late, words: txf('{form} {period} is not closed in the books. Close the period, or lodge it and say so when you close the year.', { form: item.form, period: item.label }) }));
    const rest = returns.length - lines.length;
    if (rest) lines.push(Object.assign({}, plain, { by: null, words: rest === 1 ? tx('1 more return is past its day.') : txf('{n} more returns are past their day.', { n: rest }) }));
    return lines;
  }
  /* the row's one button, only when the server named an action; a row the server could not check waits */
  function buttonHtml(line, filled) {
    const action = line.row.action || {};
    if (!action.screen && !action.label) return '';
    return '<button data-cbsid="BKS001-B05" type="button" class="act' + (filled ? '' : ' ghost') + ' tl-go" data-testid="todo-go-' + esc(line.kind) + (line.again ? '-' + line.again : '') + '" data-i="' + line.index + '"' + (todoOff(line.row) ? ' disabled' : '') + '>' + esc(action.label || tx('Open')) + '</button>';
  }
  function lineHtml(line, filled) {
    const off = todoOff(line.row);
    return '<div class="tl-line' + (off ? ' off' : '') + '" data-testid="todo-row-' + esc(line.kind) + (line.again ? '-' + line.again : '') + '" data-kind="' + esc(line.kind) + '" data-group="' + esc(line.group) + '">' +
      '<div class="tl-when">' + (off ? '' : whenHtml(line)) + '</div>' +
      '<div class="tl-what" data-testid="todo-words-' + esc(line.kind) + (line.again ? '-' + line.again : '') + '">' + esc(off ? tx('Starts after an update') : line.words) + '</div>' +
      '<div class="tl-amt mono" data-testid="todo-amount-' + esc(line.kind) + '">' + (off ? '' : line.amount) + '</div>' +
      '<div class="tl-act">' + buttonHtml(line, filled) + '</div></div>';
  }
  /** the entries with no receipt are a quiet line at the foot, not a warning */
  function footHtml(line) {
    return '<div class="tl-foot" data-testid="todo-row-' + esc(line.kind) + '"><span data-testid="todo-words-' + esc(line.kind) + '">' + esc(line.words) + '</span> ' +
      '<button type="button" class="tl-link tl-go" data-testid="todo-go-' + esc(line.kind) + '" data-i="' + line.index + '">' + esc((line.row.action || {}).label || tx('Open')) + '</button></div>';
  }
  /** the list from the server's rows, in the server's order inside each group; only the first late button is filled */
  function html(rows) {
    const lines = [].concat(...rows.map(linesOf)), seen = {};
    lines.forEach((line) => { line.again = seen[line.kind] || 0; seen[line.kind] = line.again + 1; });
    const quiet = lines.filter((line) => line.kind === 'receipts_unlinked');
    let filled = false;
    const groups = GROUPS.map(([group, title]) => {
      const inside = lines.filter((line) => line.group === group && line.kind !== 'receipts_unlinked');
      if (!inside.length) return '';
      return '<h3 class="tl-group" data-testid="todo-group-' + group + '">' + esc(tx(title)) + '</h3>' + inside.map((line) => {
        const first = group === 'late' && !filled && !!(line.row.action || {}).label && !todoOff(line.row);
        filled = filled || first;
        return lineHtml(line, first);
      }).join('');
    }).join('');
    const head = groups ? '<div class="tl-head" aria-hidden="true"><div>' + esc(tx('By when')) + '</div><div>' + esc(tx('What')) + '</div><div class="tl-amt">' + esc(tx('Amount')) + '</div><div></div></div>' : '';
    return '<div class="tl" data-testid="todo-list">' + head + groups + quiet.map(footHtml).join('') + '</div>';
  }
  function paint(body, rows) {
    ACCOUNTS_PAGE.todo = rows;
    body.innerHTML = rows.length ? html(rows) : todoNoneHtml(ON);
    const switchOn = body.querySelector('[data-testid="todo-switch-on"]');
    if (switchOn) switchOn.onclick = () => offCardChecked(undefined, true);
    body.querySelectorAll('.tl-go').forEach((button) => { button.onclick = () => todoGo(+button.getAttribute('data-i')); });
    if (typeof CBBooksHeldOk !== 'undefined') CBBooksHeldOk.paintUnder(body, rows, isOwner(), { api, tx, esc, money: bkMoney, modal, closeModal, reload: () => page(body) });
  }
  /** page(body) → reads the to-do rows and paints them; the bank rows and their words as the old page has them; a failed read says so and can be tried again */
  async function page(body) {
    host = body;
    const generation = ACCOUNTS_PAGE.gen;
    try {
      const read = await todoRowsRead();
      if (generation !== ACCOUNTS_PAGE.gen) return;
      const rows = todoRowsOf(read.reply);
      const show = () => { wordBankUnexplained(rows); paint(body, rows); };
      bankTodoRows(rows, () => { if (generation === ACCOUNTS_PAGE.gen && body.isConnected) show(); });
      show();
    } catch (failure) {
      body.innerHTML = failure && failure.status === 503 ? '<div class="todo-ok off" data-testid="todo-503">⏳ ' + esc(tx('Starts after an update')) + '</div>' : scrErr(failure, tx('the To do list'), 'CBTodoList.again()');
    }
  }
  root.CBTodoList = { page, html, again: () => page(host) };
  if (root.CBPlaces) root.CBPlaces.add('todolist', (body) => page(body));
})(typeof window === 'undefined' ? globalThis : window);
