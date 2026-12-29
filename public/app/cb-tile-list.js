/* app/cb-tile-list.js — TILES OVER A LIST, the shared part of the pages that answer "who, how much, how late" (Dues, Payables).
 * OWNS      window.CBTileList.mount(host, opts) → { list, press(key), pressed() } · the tile row, the heading line and the list's host; the list itself is CBList (nothing is re-made here)
 * CALLED BY app/dues-list.js (the Payables page uses the same)
 * FLOW      opts.tiles (the SERVER's counts and amounts) ──▶ tiles · a press ──▶ opts.list.rows(pressedKey) is read again and the list repaints; pressed again = all
 * OPTS      { tiles: [{ key, label, amount (words, already formatted), count (words) }], head: (pressedKey) → words, list: CBList options whose rows(pressedKey) answers the rows }
 *           Nothing is added up here and nothing is read from the server: the caller reads, this draws.
 * CARD      16-finance/collections
 * ID        BKS001
 * OWNER     cb-finance
 * RISK      money (it shows figures the books sent; it works none out)
 */
'use strict';
(function (root) {
  function text(words) {
    return String(words == null ? '' : words).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /** the tile row: a press filters; the pressed one says so to the eye and to a reader */
  function tilesHTML(tiles, pressed) {
    return (tiles || [])
      .map(function (tile) {
        return '<button data-cbsid="BKS001-B13" type="button" class="cbtl-tile" data-testid="tile-' + text(tile.key) + '" data-tile="' + text(tile.key) + '" aria-pressed="' + (tile.key === pressed) + '">' +
          '<span class="cbtl-label">' + text(tile.label) + '</span><b class="cbtl-amount">' + text(tile.amount) + '</b><span class="cbtl-count">' + text(tile.count) + '</span></button>';
      })
      .join('');
  }
  /** draws the tiles, the heading line and the list; a press on a tile narrows the list and repaints → { list, press, pressed } */
  function mount(host, opts) {
    var pressed = null;
    host.innerHTML = '<div class="cbtl"><div class="cbtl-tiles"></div><div class="cbtl-head" role="status" data-testid="tile-head"></div><div class="cbtl-list"></div></div>';
    var tileRow = host.querySelector('.cbtl-tiles'), head = host.querySelector('.cbtl-head');
    function paintTop() {
      tileRow.innerHTML = tilesHTML(opts.tiles, pressed);
      head.textContent = opts.head ? opts.head(pressed) : '';
    }
    paintTop();
    var list = root.CBList.mount(host.querySelector('.cbtl-list'), Object.assign({}, opts.list, {
      rows: function () { return opts.list.rows(pressed); }
    }));
    function press(key) {
      pressed = key === pressed ? null : key;
      paintTop();
      list.refresh();
    }
    tileRow.addEventListener('click', function (event) {
      var tile = event.target.closest && event.target.closest('[data-tile]');
      if (tile) press(tile.getAttribute('data-tile'));
    });
    return { list: list, press: press, pressed: function () { return pressed; } };
  }
  /* the two ways an age is said, in one place: Dues groups a customer by the oldest late bill; "How we are doing" ages each bill by itself */
  var basis = {
    oldestBill: function () { return tx((root.CB_SAID || {}).oldestLate || ''); }, /* the shared words (day-book-kind.js) */
    eachBill: function () { return tx('by the age of each bill'); }
  };
  root.CBTileList = { mount: mount, tilesHTML: tilesHTML, basis: basis };
})(typeof window !== 'undefined' ? window : globalThis);
