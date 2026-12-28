/* app/risk-open.js — CBRiskOpen: a row of the Cash table opens what it is made of: the party's open bills (each opens the bill), the tax return's screen, or the row's own amounts.
 * ID        LIB021
 * OWNER     cb-compliance with cb-finance
 * OWNS      CBRiskOpen.keep(rows, say) · link(row, at, words) → the row's words as a real link · the window a press opens
 * CALLED BY place-risk-cash.js
 * FLOW      a press on a row ──▶ one amount of a party: GET /api/books/party/:id/bills (the Dues list's own read) · several amounts: a list of them, each pressable · tax: Tax close
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or worked out here)
 * ALSO      the late list window of cap-books-risk.js: rkShown (what it lists) · rkAlreadyOpen (one window at a time) · rkCsv (its Download)
 * Host globals (cap-books-risk.js): api · RISK · rkBill · rkAway · rkNoticeIn · rkOrdered · rkLateOf
 */
'use strict';
(function (root) {
  var held = { rows: [], say: null, next: null };
  var cell = function (words, classes) { return '<td' + (classes ? ' class="' + classes + '"' : '') + '>' + words + '</td>'; };
  var sideOf = function (item) { return /_in$/.test(item.kind) ? 'customer' : 'supplier'; };

  /** the rows the table drew, the page's writers and the return that comes next, for the press that follows */
  function keep(rows, writers, next) {
    held = { rows: rows, say: writers, next: next || null };
  }
  /** the tax screen on the row's own month, where the server named the period of that due day; else on the period that needs action first */
  function taxScreen(item) {
    var next = held.next, ask = next && next.period && next.date === item.due_date && !item.overdue ? '?period=' + encodeURIComponent(next.period) : '';
    return '/accounts.html' + ask + '#gstclose';
  }
  /** tax goes to its screen; a row with a party, or several amounts, opens a window; anything else is words */
  function link(row, at, words) {
    var first = row.items[0] || {};
    if (row.items.length === 1 && first.kind === 'gst') return '<a href="' + held.say.esc(taxScreen(first)) + '" target="_blank" rel="noopener">' + words + '</a>';
    if (row.items.length === 1 && !first.party_id) return words;
    return '<a href="/accounts.html#dues" data-rk-open="' + at + '">' + words + '</a>';
  }
  /** the house sheet with a head and a body */
  function sheet(title) {
    var writers = held.say, dialog = root.document.createElement('dialog');
    dialog.className = 'sheet rk-pop';
    dialog.setAttribute('data-testid', 'rk-open');
    dialog.setAttribute('data-pop', 'POP227');
    dialog.innerHTML = '<div class="mhd"><span class="t">' + writers.esc(title) + '</span><button type="button" class="mx" data-rk-shut data-cbsid="BKS031-B12" title="' + writers.esc(writers.tx('Close')) + '" aria-label="' + writers.esc(writers.tx('Close')) + '">✕</button></div><div class="mbody"></div>';
    root.document.body.appendChild(dialog);
    var mine = { dialog: dialog, away: false };
    dialog.addEventListener('close', function () {
      root.rkNoticeIn(root.document.body);
      if (!mine.away) dialog.remove();
    });
    dialog.onclick = function (event) { pressed(event, mine); };
    dialog.showModal();
    root.rkNoticeIn(dialog);
    return dialog.querySelector('.mbody');
  }
  /** what a press inside the window does */
  function pressed(event, mine) {
    var press = event.target.closest('button, tr[data-rk-bill], a[data-rk-item]');
    if (!press) return;
    if (press.hasAttribute('data-rk-shut')) mine.dialog.close();
    else if (press.dataset.rkBill) {
      root.RISK.popup = mine; /* the page's own "a bill opens on top and we come back" */
      root.rkAway(press.dataset.rkBill);
    } else if (press.dataset.rkItem !== undefined) {
      event.preventDefault();
      var row = held.rows[Number(press.dataset.rkRow)];
      mine.dialog.close();
      party(row.items[Number(press.dataset.rkItem)]);
    }
  }
  /** the bills the pressed amount is made of: the same due date, and the same number where one of them has it */
  function pressedBills(item, list) {
    var sameDay = list.filter(function (bill) { return bill.due_date === item.due_date; }); /* sum-ok: matches bills by due date, not by amount */
    var sameNo = sameDay.filter(function (bill) { return bill.bill_no === item.ref; });
    return sameNo.length ? sameNo : sameDay;
  }
  var billTable = function (rows, mark) { return '<table class="tbl rk-bills" data-testid="' + mark + '"><tbody>' + rows.map(function (bill) { return root.rkBill(bill, false); }).join('') + '</tbody></table>'; };
  /** the pressed bills first; what else is open with the party stands below them, apart */
  function bills(item, list, writers) {
    var mine = pressedBills(item, list.bills), others = list.bills.filter(function (bill) { return mine.indexOf(bill) < 0; });
    var line = function (words) { return '<p class="hint">' + writers.esc(words) + '</p>'; };
    var more = list.total > list.bills.length ? line(writers.txf('Showing {shown} of {total} open bills', { shown: list.bills.length, total: list.total })) : '';
    var rest = mine.length && others.length ? line(writers.tx('Also open')) + billTable(others, 'rk-also') : '';
    return billTable(mine.length ? mine : others, 'rk-pressed') + rest + more;
  }
  /** one amount of one party: what it is, and the party's open bills, the Dues list's own */
  async function party(item) {
    var writers = held.say, body = sheet(item.name || '');
    var about = item.ref ? writers.txf('{amount} due {date}, bill {ref}', { amount: writers.money(item.amount_minor), date: writers.date(item.due_date), ref: item.ref }) : writers.money(item.amount_minor);
    var head = '<p><b>' + writers.esc(about) + '</b></p>';
    body.innerHTML = head + '<p class="hint">' + writers.esc(writers.tx('Being read')) + '</p>';
    try {
      var list = await root.api('booksPartyBills', { params: { id: String(item.party_id) }, query: { side: sideOf(item), tab: 'open', limit: '50' } });
      body.innerHTML = head + bills(item, list, writers);
    } catch (error) {
      console.warn('risk: party bills not read', error);
      body.innerHTML = head + billsUnread(writers, error);
      var again = body.querySelector && body.querySelector('[data-rk-again]');
      if (again) again.onclick = function () { party(item); };
    }
  }
  /** the bills did not come: what that means, why, and a Try again */
  function billsUnread(writers, error) {
    var said = typeof root.cbRefusalSaid === 'function' ? root.cbRefusalSaid(error, writers.tx('The bills could not be read')) : writers.tx('The bills could not be read');
    var why = typeof root.errWhy === 'function' ? root.errWhy(error) : (error && error.message) || '';
    return '<p class="hint">' + writers.esc(said) + (why ? '. ' + writers.esc(why) : '') + '</p><button type="button" class="btn" data-rk-again>' + writers.esc(writers.tx('Try again')) + '</button>';
  }
  /** a row of several amounts: each one, with its own way on */
  function several(row, at) {
    var writers = held.say, body = sheet(writers.tx('What makes this row'));
    body.innerHTML = '<table class="tbl"><tbody>' + row.items.map(function (item, index) {
      var name = writers.esc(item.name || '');
      if (item.party_id) name = '<a href="/accounts.html#dues" data-rk-item="' + index + '" data-rk-row="' + at + '">' + name + '</a>';
      return '<tr>' + cell(name) + cell(writers.esc(item.due_date ? writers.date(item.due_date) : '')) + cell(writers.esc(writers.money(item.amount_minor)), 'num') + '</tr>';
    }).join('') + '</tbody><tfoot>' + together(row, writers) + '</tfoot></table>';
  }
  /** under the amounts, the row's own money in and money out: the figures that were pressed */
  function together(row, writers) {
    return [['Coming in', row.in_minor], ['Going out', row.out_minor]].filter(function (side) { return side[1]; }).map(function (side) {
      return '<tr data-testid="rk-together"><td colspan="2"><b>' + writers.esc(writers.tx(side[0])) + '</b></td>' + cell('<b>' + writers.esc(writers.money(side[1])) + '</b>', 'num') + '</tr>';
    }).join('');
  }
  /** the window for the row pressed: one party's bills, or the row's amounts */
  function open(at) {
    var row = held.rows[at];
    if (!row) return;
    if (row.items.length === 1) party(row.items[0]);
    else several(row, at);
  }

  if (root.document && root.document.addEventListener) root.document.addEventListener('click', function (event) {
    var press = event.target.closest && event.target.closest('a[data-rk-open]');
    if (!press || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    open(Number(press.getAttribute('data-rk-open')));
  });

  root.CBRiskOpen = { keep: keep, link: link, open: open };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBRiskOpen;
})(typeof window !== 'undefined' ? window : globalThis);
/** the rows the list shows: in the chosen order, and of the picked day when the calendar holds one */
function rkShown(popup) {
  const rows = typeof CBRiskCalendar === 'undefined' ? rkOrdered(popup) : CBRiskCalendar.onDay(popup, rkOrdered(popup));
  popup.total = rows.length;
  return rows;
}
/** one window at a time: a second press while it stands opens nothing; one stepped aside for a bill is put away for the new one */
function rkAlreadyOpen() {
  const held = RISK.popup;
  if (held && held.away) { held.away = false; held.dialog.remove(); return false; }
  return !!(held && held.dialog.open);
}
/** one line of the file, through the books' one CSV cell */
const rkCsvLine = (cells) => cells.map(bkCsvCell).join(',') + '\r\n';
/** what the list holds, as a file; the amounts as the books write plain figures */
function rkCsv(popup, rows) {
  const aged = popup.band !== 'any', money = (minor) => bkMinorText(minor, RISK.answer.currency);
  const lines = rows.map((row) => rkCsvLine([row.name || '', row.days_late || ''].concat(aged ? [money(row.age_minor)] : [], money(rkLateOf(row)))));
  const head = popup.head.map((words) => rkCsvLine([words])).join('');
  bkSaveCsv('late-customers.csv', head + rkCsvLine([tx('Customer'), tx('Days late')].concat(aged ? [tx('Amount'), tx('Late in all')] : tx('Amount'))) + lines.join(''));
}
