/* app/top-row.js — the ONE top row of a window or page that shows entries: a button for each thing to set (Group first), its popup, and a chip for what is chosen (Athi, 26 Dec).
 * OWNS      CBTopRow.pickButton(one): the ONE button of a choice, for a list here and for a panel a page fills ({ key, value, words, chosen, testid, code? })
 *           CBTopRow.html(spec) · CBTopRow.bind(box, handlers) · CBTopRow.reopen(box, key): opening and shutting a popup, arrows and Escape, the pick and the chip's ×
 *           a menu is a list of choices (options) or a panel the page fills (panel: its html, count: the badge)
 * CALLED BY books-ledger-window.js (first user); the payments window, Dues and Profit and loss are to use this file, never a copy of it
 * RULE      the look is the shared list's own (.cbl-tbtn, .cbl-pop, .cbl-fchip in list-ctl-css.js). The list's popup and chip functions cannot be called from outside CBList.mount, so this file draws its own.
 * RULE      the list's styles are asked for at bind (CBList.injectCss): a page with no list yet has none, and its popup then stands in the row itself. They name every part with an id's weight (.cbl:not(#_)), so this file's own rules carry it too.
 * RULE      the row is not a container: .cbl is one, and as a part of a flex line that collapses it to no width, lays its buttons over the next ones and opens its popup as the phone's sheet
 * RULE      it sets nothing and keeps nothing: the page gives the choices and the value, and draws again on a pick
 * FLOW      page draws html(spec) ──▶ bind(box) once ──▶ press: popup opens ──▶ pick or × ──▶ the page's own handler, which draws again
 * CARD      14-accounting/books
 * ID        CMP033
 * OWNER     cb-finance
 * RISK      ui (read only)
 */
'use strict';
(function (root) {
  var STYLES = '.cbl.cbtr:not(#_){container-type:normal;background:none;display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;height:auto;min-height:0;overflow:visible;width:auto}.cbl.cbtr:not(#_) .cbl-pop button[role="menuitemradio"]{display:block;width:100%;min-height:32px;border:0;background:none;color:inherit;font:inherit;text-align:start;border-radius:7px;padding:4px 10px;cursor:pointer;white-space:nowrap}.cbl.cbtr:not(#_) .cbl-pop button[aria-checked="true"]{font-weight:700;background:var(--cl-blue-t)}.cbl.cbtr:not(#_) .cbl-pop{max-height:60vh;overflow:auto}.cbl.cbtr:not(#_) .cbtr-panel{width:max-content;max-width:min(560px,90vw);padding:8px}';

  var escape = function (text) {
    return root.esc(String(text === null || text === undefined ? '' : text));
  };

  /** the button that opens a popup */
  function openerHtml(menu, words, on, kind) {
    return '<span class="cbl-anchor"><button type="button" data-cbsid="CMP033-B01" class="cbl-tbtn' + (on ? ' on' : '') + '" data-cbtr-open="' + escape(menu.key) + '" data-testid="' + escape(menu.testid) + '"' + (menu.bare ? ' title="' + escape(menu.label) + '"' : '') + ' aria-haspopup="' + kind + '" aria-expanded="false">' + words + '</button>';
  }

  /** one button with a panel: { key, label, panel, count, testid } */
  function panelHtml(menu) {
    return openerHtml(menu, escape(menu.label) + ' ▾' + (menu.count ? ' <span class="badge">' + menu.count + '</span>' : ''), menu.count, 'dialog') +
      '<div class="cbl-pop left cbtr-panel" role="dialog" data-pop="POP136" aria-label="' + escape(menu.label) + '" data-cbtr-menu="' + escape(menu.key) + '" hidden>' + menu.panel + '</div></span>';
  }

  /** the one button of a choice: a list's, or one a page puts in its own panel (`code`: the page's own control id) */
  function pickButton(one) {
    return '<button type="button" data-cbsid="' + escape(one.code || 'CMP035-S01') + '" role="menuitemradio" aria-checked="' + !!one.chosen + '" data-cbtr-pick="' + escape(one.key) + '" data-value="' + escape(one.value) + '" data-testid="' + escape(one.testid) + '">' + escape(one.words) + '</button>';
  }

  /** one button with its list: { key, label, value, options: [[value, words]], testid, plain: never shown as switched on } */
  function menuHtml(menu) {
    if (menu.panel) return panelHtml(menu);
    var chosen = menu.options.filter(function (option) { return option[0] === menu.value; })[0] || menu.options[0];
    var said = !menu.bare ? escape(menu.label) + ': ' + escape(chosen[1]) : escape(menu.value ? chosen[1] : menu.label); /* bare: the choice says enough by itself; with none chosen, the menu's name */
    return openerHtml(menu, said + ' ▾', menu.value && !menu.plain, 'menu') + '<div class="cbl-pop left" role="menu" aria-label="' + escape(menu.label) + '" data-cbtr-menu="' + escape(menu.key) + '" hidden>' +
      menu.options.map(function (option) {
        return pickButton({ key: menu.key, value: option[0], words: option[1], chosen: option[0] === menu.value, testid: menu.testid + '-' + (option[0] || 'none') });
      }).join('') + '</div></span>';
  }

  /** the row: { testid, menus: [menu], chips: [{ key, words, remove }] } */
  function html(spec) {
    return '<div class="cbl cbtr" data-testid="' + escape(spec.testid) + '">' + (spec.menus || []).map(menuHtml).join('') +
      (spec.chips || []).map(function (chip) {
        return '<span class="cbl-fchip">' + escape(chip.words) + '<button type="button" data-cbsid="CMP014-B01" data-cbtr-remove="' + escape(chip.key) + '" title="' + escape(chip.remove) + '" aria-label="' + escape(chip.remove) + '">×</button></span>';
      }).join('') + '</div>';
  }

  /** shut every popup under the box; answers the button of the one that was open, if any */
  function shut(box) {
    var opener = null;
    box.querySelectorAll('[data-cbtr-open][aria-expanded="true"]').forEach(function (button) {
      button.setAttribute('aria-expanded', 'false');
      button.nextElementSibling.hidden = true;
      opener = button;
    });
    return opener;
  }

  /** open one popup on its button, the chosen item holding the keyboard; a second press shuts it */
  function toggle(box, button) {
    var was = button.getAttribute('aria-expanded') === 'true';
    shut(box);
    if (was) return;
    button.setAttribute('aria-expanded', 'true');
    var popup = button.nextElementSibling;
    popup.hidden = false;
    var first = popup.querySelector('[aria-checked="true"]') || popup.querySelector('button');
    if (first) first.focus();
  }

  /** a press in the box: a button opens its popup, an item picks, a chip's × removes, a press elsewhere shuts */
  function onClick(box, handlers, event) {
    var opener = event.target.closest('[data-cbtr-open]');
    if (opener) return toggle(box, opener);
    var item = event.target.closest('[data-cbtr-pick]');
    if (item) {
      shut(box);
      return handlers.pick(item.getAttribute('data-cbtr-pick'), item.getAttribute('data-value'));
    }
    var chip = event.target.closest('[data-cbtr-remove]');
    if (chip) return handlers.remove(chip.getAttribute('data-cbtr-remove'));
    if (!event.target.closest('[data-cbtr-menu]')) shut(box);
  }

  /** Escape shuts the popup only (not the window it stands in); the arrows move between the items */
  function onKey(box, event) {
    var popup = event.target.closest && event.target.closest('[data-cbtr-menu]');
    if (event.key === 'Escape' && openKey(box)) {
      event.preventDefault();
      event.stopPropagation();
      var opener = shut(box);
      if (opener) opener.focus();
      return;
    }
    if (!popup || popup.getAttribute('role') !== 'menu' || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    var items = Array.from(popup.querySelectorAll('button')), at = items.indexOf(event.target);
    items[(at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  }

  /** the popup open now, '' when none: asked before the page draws the row again */
  function openKey(box) {
    var button = box.querySelector('[data-cbtr-open][aria-expanded="true"]');
    return button && button.getAttribute ? button.getAttribute('data-cbtr-open') : '';
  }

  /** after the page drew the row again: the popup that stood open is open again */
  function reopen(box, key) {
    var button = box.querySelector('[data-cbtr-open="' + key + '"]');
    if (!button) return;
    button.setAttribute('aria-expanded', 'true');
    button.nextElementSibling.hidden = false;
  }

  /** once per box (a window, a page part); the rows inside may be drawn again as often as the page likes */
  function bind(box, handlers) {
    if (root.CBList && root.CBList.injectCss) root.CBList.injectCss();
    if (!root.document.getElementById('cbtr_css')) {
      var style = root.document.createElement('style');
      style.id = 'cbtr_css';
      style.textContent = STYLES;
      root.document.head.appendChild(style);
    }
    box.addEventListener('click', function (event) { onClick(box, handlers, event); });
    box.addEventListener('keydown', function (event) { onKey(box, event); }, true);
  }

  root.CBTopRow = { pickButton: pickButton, html: html, bind: bind, openKey: openKey, reopen: reopen };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBTopRow;
})(typeof window !== 'undefined' ? window : globalThis);
