/* app/figure-page.js — THE ONE SHAPE of a front page: a title row with its small boxes, a row of large figures (the pressed one says what shows below), then the part that shows (the owner, 27 Dec).
 * ID        CMP105
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 * OWNS      CBFigurePage.html(about) · CBFigurePage.paint(host, about, onPick)
 * CALLED BY app/place-doing.js (How we are doing); Risk & Compliance's page takes the same shape
 * FLOW      about ──▶ html ──▶ paint into the host ──▶ a press or Enter on a figure ──▶ onPick(key) ──▶ the page paints again, the focus stays where it was
 * ABOUT     { title, controls (html at the title), lead (html between the title row and the figures), items: [{ key, label, figure, notes: [html], href, warn (the figure in the warning colour) }], pressed (a key), body (html; class "cb-figure-grow" on the part that takes the spare height) }
 *           An item with href is a way to another page (shown with an arrow), not a choice. No figure is made or added here: every word and amount is the caller's.
 * OWNER     cb-ux-locale
 * RISK      ui
 */
(function (root) {
  'use strict';
  /** one large figure: a button that chooses what shows, or a link to the page that holds it */
  function figureHtml(item, pressed) {
    const notes = (item.notes || []).filter(Boolean).map((note) => '<small>' + note + '</small>').join('');
    const inner = '<span class="cb-figure-name">' + root.esc(item.label) + (item.href ? ' <span aria-hidden="true">↗</span>' : '') + '</span><strong>' + root.esc(item.figure) + '</strong>' + notes;
    const mark = ' class="cb-figure-item' + (item.warn ? ' cb-figure-warn' : '') + '" data-testid="cb-figure-item-' + root.esc(item.key) + '"';
    if (item.href) return '<a' + mark + ' href="' + root.esc(item.href) + '">' + inner + '</a>';
    return '<button data-cbsid="CMP105-B01" type="button"' + mark + ' data-cb-figure-key="' + root.esc(item.key) + '" aria-pressed="' + (item.key === pressed) + '">' + inner + '</button>';
  }
  /** does the app's own heading already say this page's name */
  function headingSays(title) {
    const head = root.document && root.document.getElementById('title');
    return !!(head && head.getClientRects && head.getClientRects().length && head.textContent.trim() === title);
  }
  function html(about) {
    const name = headingSays(about.title) ? '' : '<h1>' + root.esc(about.title) + '</h1>';
    const items = about.items || [];
    return '<div class="cb-figure-bar">' + name + '<div class="cb-figure-controls">' + (about.controls || '') + '</div></div>' + (about.lead || '') +
      (items.length ? '<div class="cb-figure-row">' + items.map((item) => figureHtml(item, about.pressed)).join('') + '</div>' : '') +
      '<div class="cb-figure-body">' + (about.body || '') + '</div>';
  }
  /** one listener on the host, put once: the host stays, what is inside it is painted again */
  function wire(host) {
    if (host.cbFigureWired || !host.addEventListener) return;
    host.cbFigureWired = true;
    host.addEventListener('click', (event) => {
      const pressed = event.target.closest && event.target.closest('[data-cb-figure-key]');
      if (pressed && host.cbFigurePick) host.cbFigurePick(pressed.getAttribute('data-cb-figure-key'));
    });
  }
  function paint(host, about, onPick) {
    const active = root.document && root.document.activeElement;
    const held = active && host.contains && host.contains(active) ? active.getAttribute('data-testid') : null;
    if (host.classList) host.classList.add('cb-figure');
    host.cbFigurePick = onPick;
    host.innerHTML = html(about);
    wire(host);
    const again = held && host.querySelector('[data-testid="' + held + '"]');
    if (again && again.focus) again.focus();
  }
  root.CBFigurePage = { html: html, paint: paint };
  if (typeof module !== 'undefined') module.exports = root.CBFigurePage;
})(typeof window !== 'undefined' ? window : globalThis);
