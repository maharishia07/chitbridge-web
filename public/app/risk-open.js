/* app/risk-open.js — CBRiskOpen: a row of the Cash table opens what it is made of: the party's open bills (each opens the bill), the tax return's screen, or the row's own amounts.
 * ID        LIB021
 * OWNER     cb-compliance with cb-finance
 * OWNS      CBRiskOpen.keep(rows, say) · link(row, at, words) → the row's words as a real link · the window a press opens
 * CALLED BY place-risk-cash.js
 * FLOW      a press on a row ──▶ one amount of a party: GET /api/books/party/:id/bills (the Dues list's own read) · several amounts: a list of them, each pressable · tax: Tax close
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      ui (the server's figures; nothing is added or worked out here)
 * Host globals (cap-books-risk.js): api · RISK · rkBill · rkAway · rkNoticeIn
 */
'use strict';
(function (root) {
  var held = { rows: [], say: null };
  var cell = function (words, classes) { return '<td' + (classes ? ' class="' + classes + '"' : '') + '>' + words + '</td>'; };
  var sideOf = function (item) { return /_in$/.test(item.kind) ? 'customer' : 'supplier'; };

  /** the rows the table drew and the page's writers, for the press that follows */
  function keep(rows, writers) {
    held = { rows: rows, say: writers };
  }
  /** tax goes to its screen; a row with a party, or several amounts, opens a window; anything else is words */
  function link(row, at, words) {
    var first = row.items[0] || {};
    if (row.items.length === 1 && first.kind === 'gst') return '<a href="/accounts.html#gstclose" target="_blank" rel="noopener">' + words + '</a>';
    if (row.items.length === 1 && !first.party_id) return words;
    return '<a href="/accounts.html#dues" data-rk-open="' + at + '">' + words + '</a>';
  }
  /** the house sheet with a head and a body */
  function sheet(title) {
    var writers = held.say, dialog = root.document.createElement('dialog');
    dialog.className = 'sheet rk-pop';
    dialog.setAttribute('data-testid', 'rk-open');
    dialog.innerHTML = '<div class="mhd"><span class="t">' + writers.esc(title) + '</span><button type="button" class="mx" data-rk-shut aria-label="' + writers.esc(writers.tx('Close')) + '">✕</button></div><div class="mbody"></div>';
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
  /** one amount of one party: what it is, and the party's open bills, the Dues list's own */
  async function party(item) {
    var writers = held.say, body = sheet(item.name || '');
    var about = item.ref ? writers.txf('{amount} due {date}, bill {ref}', { amount: writers.money(item.amount_minor), date: writers.date(item.due_date), ref: item.ref }) : writers.money(item.amount_minor);
    var head = '<p><b>' + writers.esc(about) + '</b></p>';
    body.innerHTML = head + '<p class="hint">' + writers.esc(writers.tx('Being read')) + '</p>';
    try {
      var list = await root.api('booksPartyBills', { params: { id: String(item.party_id) }, query: { side: sideOf(item), tab: 'open', limit: '50' } });
      var more = list.total > list.bills.length ? '<p class="hint">' + writers.esc(writers.txf('Showing {shown} of {total} open bills', { shown: list.bills.length, total: list.total })) + '</p>' : '';
      body.innerHTML = head + '<table class="tbl rk-bills"><tbody>' + list.bills.map(function (bill) { return root.rkBill(bill, false); }).join('') + '</tbody></table>' + more;
    } catch (error) {
      console.warn('risk: party bills not read', error);
      body.innerHTML = head + '<p class="hint">' + writers.esc(writers.tx('The bills could not be read')) + '</p>';
    }
  }
  /** a row of several amounts: each one, with its own way on */
  function several(row, at) {
    var writers = held.say, body = sheet(writers.tx('What makes this row'));
    body.innerHTML = '<table class="tbl"><tbody>' + row.items.map(function (item, index) {
      var name = writers.esc(item.name || '');
      if (item.party_id) name = '<a href="/accounts.html#dues" data-rk-item="' + index + '" data-rk-row="' + at + '">' + name + '</a>';
      return '<tr>' + cell(name) + cell(writers.esc(item.due_date ? writers.date(item.due_date) : '')) + cell(writers.esc(writers.money(item.amount_minor)), 'num') + '</tr>';
    }).join('') + '</tbody></table>';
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
