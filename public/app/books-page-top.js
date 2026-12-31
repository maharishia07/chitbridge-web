/* app/books-page-top.js — CBPageTop: THE ONE TOP OF A LIST PAGE. One line beside the title, always in the same order, then one line of figures that filter, then the list, which alone scrolls.
 * (the owner, 30 Dec: "a constant place in every page, not at a random place", "follow a standard for any + New", "simpler and easier ... vital information should not be missed".)
 * ID        BKS053
 * OWNER     cb-reports
 * RISK      ui (read only)
 * CARD      14-accounting/books
 * OWNS      CBPageTop.head(place, body, page): the line alone, for a page with its own body · CBPageTop.sortMark(dir): the arrow of a heading that sorts · CBPageTop.draw(body, page) → { list, figures } · CBPageTop.figures(host, list, chosen, press) · CBPageTop.fit(body)
 * ORDER     left: what the page adds (menus: a period), Find · right: what the page adds (menusRight: View, Download last), Enlarge · then the green button (add), always last
 * CALLED BY cap-bank-rules-list.js (Bank rules) · bank-transfers-page.js (Transfers) · books-daybook-drawn.js · books-ledgers-drawn.js · books-drawn.js (Trial balance, Profit and loss, Balance sheet)
 * FLOW      page = { id, menus, find: { said, value, typed }, menusRight, pick(key, value), large, add: { words, testid, press, hidden } } ──▶ the title's own line (bkTitleMore) or, where there is none, the top of the page
 * RULE      theme tokens only; no page draws its own top
 */
'use strict';
(function (root) {
  function headHtml(page) {
    var esc = root.esc, tx = root.tx, find = page.find;
    var menus = function (list, side) { return (list || []).length ? root.CBTopRow.html({ testid: page.id + '-row-' + side, menus: list }) : ''; };
    return '<div class="lgd-head" data-testid="' + page.id + '-head">' + menus(page.menus, 'left') +
      (find ? '<input type="search" class="inp dbd-find" data-cbsid="CMP005" data-testid="' + page.id + '-find" placeholder="' + esc(find.words || tx('Find')) + '" aria-label="' + esc(find.said) + '" value="' + esc(find.value || '') + '">' : '') +
      '<span class="lgd-sp"></span>' + menus(page.menusRight, 'right') +
      (page.large ? '<button type="button" class="btn lgd-sq" data-cbsid="CMP005" data-testid="' + page.id + '-large" title="' + esc(tx('Open this page large')) + '" aria-label="' + esc(tx('Open this page large')) + '">⤢</button>' : '') +
      (page.add ? '<button type="button" class="act" data-cbsid="CMP005" data-testid="' + page.add.testid + '"' + (page.add.hidden ? ' hidden' : '') + '>' + esc(page.add.words) + '</button>' : '') + '</div>';
  }
  function wireHead(box, body, page) {
    var by = function (name) { return box.querySelector('[data-testid=' + name + ']'); };
    root.CBTopRow.bind(box, { pick: page.pick || function () {}, remove: function () {} });
    if (page.find) by(page.id + '-find').oninput = function (event) { page.find.typed(event.target.value); };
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

  root.CBPageTop = { head: head, sortMark: sortMark, draw: draw, figures: figures, fit: fitBody };
})(window);
