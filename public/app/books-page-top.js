/* app/books-page-top.js — CBPageTop: THE ONE TOP OF A LIST PAGE. One line beside the title, always in the same order, then one line of figures that filter, then the list, which alone scrolls.
 * (the owner, 30 Dec: "a constant place in every page, not at a random place", "follow a standard for any + New", "simpler and easier ... vital information should not be missed".)
 * ID        BKS053
 * OWNER     cb-reports
 * RISK      ui (read only)
 * CARD      14-accounting/books
 * OWNS      CBPageTop.head(place, body, page): the line alone, for a page with its own body · CBPageTop.sortMark(dir): the arrow of a heading that sorts · CBPageTop.draw(body, page) → { list, figures } · CBPageTop.figures(host, list, chosen, press) · CBPageTop.fit(body)
 * ORDER     left: what the page adds (menus: a period), Find · right: what the page adds (menusRight: View), Analytics, Download, Enlarge · then the green button (add), always last
 * ANALYTICS page.analytics() → { area, from, to }: one control-chart icon, the first of the right-hand icons; books-analytics.js opens the ledger window for it
 * CALLED BY place-duesrow.js (Dues) · accounts-bills.js (Unpaid bills) · cap-bank-rules-list.js (Bank rules) · bank-transfers-page.js (Transfers) · books-daybook-drawn.js · books-ledgers-drawn.js · books-drawn.js (Trial balance, Profit and loss, Balance sheet)
 * FLOW      page = { id, menus, find: { said, value, typed, testid }, menusRight, pick(key, value), large, add: { words, testid, press, hidden } } ──▶ the title's own line (bkTitleMore) or, where there is none, the top of the page
 * RULE      theme tokens only; no page draws its own top
 */
'use strict';
(function (root) {
  /* the control chart, as drawn (look-next.html, 29 Dec) */
  var CHART = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><path d="M4 4v16h16"/><path d="M7 9h13" stroke-dasharray="2 3"/><path d="M8 16l3-3 3 2 4-9"/></svg>';

  /** a control's own screen code, else the shared top's */
  function codeOf(control) { return control.code || 'CMP005'; }
  /** an icon's button on the line */
  function iconHtml(id, words, mark) {
    return '<button type="button" class="btn lgd-sq" data-cbsid="CMP005" data-testid="' + id + '" title="' + root.esc(words) + '" aria-label="' + root.esc(words) + '">' + mark + '</button>';
  }

  function headHtml(page) {
    var esc = root.esc, tx = root.tx, find = page.find;
    var menus = function (list, side) { return (list || []).length ? root.CBTopRow.html({ testid: page.id + '-row-' + side, menus: list }) : ''; };
    var right = page.menusRight || [], download = right.filter(function (menu) { return menu.key === 'get'; }), others = right.filter(function (menu) { return menu.key !== 'get'; });
    return '<div class="lgd-head" data-testid="' + page.id + '-head">' + menus(page.menus, 'left') +
      (find ? '<input type="search" class="inp dbd-find" data-cbsid="' + codeOf(find) + '" data-testid="' + (find.testid || page.id + '-find') + '" placeholder="' + esc(find.words || tx('Find')) + '" aria-label="' + esc(find.said) + '" value="' + esc(find.value || '') + '">' : '') +
      '<span class="lgd-sp"></span>' + menus(others, 'right') + (page.analytics ? iconHtml(page.id + '-chart', tx('Analytics'), CHART) : '') + menus(download, 'get') +
      (page.large ? iconHtml(page.id + '-large', tx('Open this page large'), '⤢') : '') +
      (page.add ? '<button type="button" class="act" data-cbsid="CMP005" data-testid="' + page.add.testid + '"' + (page.add.hidden ? ' hidden' : '') + '>' + esc(page.add.words) + '</button>' : '') + '</div>';
  }
  function wireHead(box, body, page) {
    var by = function (name) { return box.querySelector('[data-testid=' + name + ']'); };
    root.CBTopRow.bind(box, { pick: page.pick || function () {}, remove: function () {} });
    if (page.find) by(page.find.testid || page.id + '-find').oninput = function (event) { page.find.typed(event.target.value); };
    if (page.analytics) by(page.id + '-chart').onclick = function () { root.CBAnalytics.open(page.analytics(), this); };
    if (page.large) by(page.id + '-large').onclick = function () { root.CBFocusPop.open(body, this, typeof page.large === 'function' ? page.large() : page.large); }; /* a function: the title follows what is chosen on the page */
    if (page.add) by(page.add.testid).onclick = page.add.press;
  }
  function head(place, body, page) {
    place.innerHTML = headHtml(page);
    wireHead(place.querySelector('.lgd-head'), body, page);
  }
  /** the arrow of a heading that sorts: up or down where the list stands in its order, a faint double arrow where a press would put it */
  function sortMark(dir) {
    return dir ? '<i class="cbpt-sort on" aria-hidden="true">' + (dir > 0 ? '↑' : '↓') + '</i>' : '<i class="cbpt-sort" aria-hidden="true">↕</i>';
  }
  /** the page's frame, once per opening; a redraw fills list and figures again and leaves the line above, so Find keeps the keyboard */
  function draw(body, page) {
    var frame = body.querySelector('.cbpt');
    if (!frame) {
      var host = root.bkTitleMore();
      body.innerHTML = '<div class="cbpt" data-testid="' + page.id + '-page"><div class="cbpt-here"></div><div class="cbpt-figs" role="group"></div><div class="cbpt-main"><div class="cbpt-list"></div><aside class="cbpt-side" hidden></aside></div></div>';
      frame = body.querySelector('.cbpt');
      var place = host || frame.querySelector('.cbpt-here');
      head(place, body, page);
    }
    fitBody(body);
    return { list: frame.querySelector('.cbpt-list'), figures: frame.querySelector('.cbpt-figs'), side: frame.querySelector('.cbpt-side') };
  }
  /** the one right-hand pane with a form in it: its head (what is being done, to what, and ×) and its presses stand still, only the middle scrolls.
   *  pane = { title, name, shut (the × press, a fixed string), body, foot } */
  function pane(side, what) {
    side.innerHTML = '<div class="cbpt-pane" data-testid="bkw-window"><div class="bkp-head cbpt-pane-head"><div><h3>' + root.esc(what.title) + '</h3>' + (what.name ? '<p class="cbpt-pane-of" data-testid="pane-of">' + root.esc(what.name) + '</p>' : '') + '</div>' +
      '<button type="button" data-cbsid="CMP005" class="bkw-x" data-testid="bkp-shut" onclick="bkpClose()" title="' + root.esc(root.tx('Close')) + '" aria-label="' + root.esc(root.tx('Close')) + '">×</button></div>' +
      '<div class="bkw cbpt-pane-body">' + what.body + '</div><div class="bkp-foot cbpt-pane-foot">' + what.foot + '</div></div>';
    side.hidden = false;
  }
  /** the figures: { key, n, words, amount } each; the chosen one is marked, a press shows only its lines */
  function figures(host, list, chosen, press) {
    host.innerHTML = list.map(function (one) {
      return '<button type="button" data-cbsid="CMP005" class="cbpt-fig' + (one.key === chosen ? ' on' : '') + '" aria-pressed="' + (one.key === chosen) + '" data-key="' + root.esc(one.key) + '" data-testid="fig-' + root.esc(one.key) + '"><b>' + root.esc(String(one.n)) + '</b><span>' + root.esc([one.words, one.amount].filter(Boolean).join(' · ')) + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(host.children, function (button) { button.onclick = function () { press(button.getAttribute('data-key')); }; });
  }
  /** on a desk screen the page is the window's height and only the list scrolls; a phone scrolls as a page */
  function fitBody(body) {
    var frame = body.querySelector('.cbpt');
    if (!frame) return;
    if (root.innerWidth <= 900 || frame.closest('.fp-body')) { frame.style.height = ''; return; }
    frame.style.height = Math.max(320, root.innerHeight - frame.getBoundingClientRect().top - 10) + 'px'; /* sum-ok: screen pixels */
  }
  root.addEventListener('resize', function () { var body = root.document.getElementById('bk_body'); if (body) fitBody(body); });

  root.CBPageTop = { head: head, sortMark: sortMark, draw: draw, pane: pane, figures: figures, fit: fitBody };
})(window);
