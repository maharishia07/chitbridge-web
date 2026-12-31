/* books-drawn.js — CBDrawn: what the three drawn report pages share: the one row of choices, the large figures without boxes, a row's figure
 * without a currency sign, and Download. Each page keeps only what it reads and which lines it lists.
 * ID        BKS051
 * OWNER     cb-reports
 * RISK      money (display only: every figure is the server's; nothing is added up here)
 * CARD      14-accounting/books
 * OWNS      CBDrawn.figure · figures · paint · download
 * CALLED BY books-pl-drawn.js · books-bs-drawn.js · books-tb-drawn.js
 * FLOW      the page reads → CBDrawn.paint(body, parts) → the row (CBTopRow) beside the title, the figures, the list in its own scroll box
 */
(function (root) {
  'use strict';

  /** a figure in a row: grouped as the reader reads it, no currency sign (the large figures above carry it); a dash where there is none */
  function figure(minor, currency) {
    return minor === null || minor === undefined ? '—' : root.esc(root.CBUiMoney.groupedText(minor, currency));
  }

  /** the large figures: list = [{ key, words, shown (already formatted text), tone: 'loss' | 'profit' | '' }]; `when` says which period they are of */
  function figures(list, when) {
    var mark = { loss: '▼ ', profit: '▲ ' };
    return '<div class="bkd-figs" data-testid="bkd-figs">' + list.map(function (one) {
      var tone = one.tone || '';
      var shown = String(one.shown); /* money as the one helper writes it (bkMoney), the same on every page */
      return '<div class="bkd-fig ' + (tone ? 'bkd-' + tone : '') + '" data-testid="bkd-' + one.key + '"><b>' + (mark[tone] || '') + root.esc(shown) + '</b><span>' + root.esc(one.words) + '</span></div>';
    }).join('') + (when ? '<span class="bkd-when" data-testid="bkd-when">' + root.esc(when) + '</span>' : '') + '</div>';
  }

  /** the Download menu of a page's row */
  function downloadMenu() {
    var choices = [['print', 'Print'], ['pdf', 'Print or save as PDF'], ['csv', 'CSV file (Excel opens it)']];
    return { key: 'get', label: root.tx('Download'), testid: 'bkd-get', value: '', options: choices.map(function (one) { return [one[0], root.tx(one[1])]; }), bare: true, plain: true };
  }

  /** `kind` is the page's own export of the last read ('tb' | 'pl' | 'bs'); Print and PDF are the browser's */
  function download(kind, value) {
    if (value !== 'csv') return root.print();
    return root.bkTbExport({ value: 'csv', getAttribute: function () { return kind; } });
  }

  /** Find on a report: the ledgers whose name or number holds the words; headings and totals step aside while something is typed, an opened ledger keeps its box */
  function find(body, typed) {
    var want = String(typed).trim().toLowerCase(), stands = true, shown = false;
    Array.prototype.forEach.call(body.querySelectorAll('.bkd-list tbody tr'), function (row) {
      if (!row.hasAttribute('data-drill')) stands = !want || (!row.matches('.bk-sec, .bk-tot') && row.cells[0].textContent.toLowerCase().indexOf(want) >= 0); /* data-drill: the opened box under its ledger */
      row.hidden = !stands;
      if (stands) shown = true;
    });
    body.querySelector('[data-testid=bkd-none]').hidden = shown;
  }

  /** the ledger whose box is open on the page: the Analytics window opens on it; '' when none is */
  function openedArea(body) {
    var box = body.querySelector('.bkd-list tr[data-drill]'), code = box && box.getAttribute('data-drill');
    return code ? 'ledger:' + code : '';
  }

  /** the row beside the title, or above the page where the title is not drawn: the one top (CBPageTop), the page's choices left, View and Download right */
  function placeRow(body, parts) {
    var atRight = function (menu) { return menu.key === 'view-door' || menu.key === 'get'; };
    var host = typeof root.bkTitleMore === 'function' ? root.bkTitleMore() : null;
    if (!host) {
      body.insertAdjacentHTML('afterbegin', '<div class="bkd-host"></div>');
      host = body.firstElementChild;
    }
    root.CBPageTop.head(host, body, {
      id: 'bkd', pick: parts.pick, large: parts.title,
      /* Analytics is hidden here until each page has its own chart: a page names its `area` to show it again */
      analytics: parts.area && function () { var year = root.bkDbPeriod('fy'); return { area: openedArea(body) || parts.area, from: year.from, to: year.to }; },
      menus: parts.menus.filter(function (menu) { return !atRight(menu); }), menusRight: parts.menus.filter(atRight),
      find: { said: root.tx('Find a ledger'), words: root.tx('Find a ledger'), typed: function (typed) { find(body, typed); } }
    });
  }

  /** parts = { title, area (what Analytics opens), menus, pick, figures, table (rows with their thead), testid, after (notes under the list) } */
  function paint(body, parts) {
    body.innerHTML = root.bkStmtCss() + '<div class="bkd" data-testid="' + parts.testid + '">' + parts.figures +
      '<div class="bk-scroll"><table class="bk-st bkd-list" data-testid="' + parts.testid + '-table">' + parts.table + '</table><p class="lgd-say" data-testid="bkd-none" hidden>' + root.esc(root.tx('No ledger matches.')) + '</p></div>' + (parts.after || '') + '</div>';
    placeRow(body, parts);
    var table = body.querySelector('.bkd-list');
    /* a ledger's name is words that can be pressed: the drill's small arrow is left off */
    Array.prototype.forEach.call(table.querySelectorAll('.bk-dl'), function (name) {
      var last = name.lastChild;
      if (last && last.nodeType === 3) last.textContent = last.textContent.replace(/ ▸$/, '');
    });
    if (root.CBOpenBox) root.CBOpenBox.follow(table, 'tr[data-drill]');
  }

  root.CBDrawn = { figure: figure, figures: figures, downloadMenu: downloadMenu, download: download, paint: paint };
})(typeof window !== 'undefined' ? window : globalThis);
