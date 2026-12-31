/* app/top-row.js — the ONE dropdown, and the ONE top row of a window or page that shows entries: a button for each thing to set (Group first), its popup, and a chip for what is chosen (26 Dec).
 * OWNS      CBTopRow.pickButton(one): the ONE button of a choice, for a list here and for a panel a page fills ({ key, value, words, chosen, testid, code? })
 *           CBTopRow.html(spec) · CBTopRow.bind(box, handlers) · CBTopRow.reopen(box, key): opening and shutting a popup, arrows and Escape, the pick and the chip's ×
 *           a menu is a list of choices (options) or a panel the page fills (panel: its html, count: the badge)
 *           CBTopRow.dropHtml(menu): one dropdown on its own, also inside a panel. An option is [value, words, icon?, off?]; a menu may carry heading and said (the button's words)
 *           { group: words } among the options: a heading for the options after it; it cannot be pressed, the arrows pass it, a search that leaves nothing under it hides it, and the stripes start again
 * RULE      every dropdown is this one (29 Dec): rows striped by the theme's --zebra, a tick on the chosen, over 7 choices a search by number or name, arrows, Esc back to the button, kept inside the window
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
  var STYLES = '.cbl.cbtr:not(#_){container-type:normal;background:none;display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;gap:8px;height:auto;min-height:0;overflow:visible;width:auto}.cbl.cbtr:not(#_) .cbl-pop button[role="menuitemradio"]{display:block;width:100%;min-height:32px;border:0;background:none;color:inherit;font:inherit;text-align:start;border-radius:7px;padding:4px 10px;cursor:pointer;white-space:nowrap}.cbl.cbtr:not(#_) .cbl-pop button[aria-checked="true"]{font-weight:700;background:var(--cl-blue-t)}.cbl.cbtr:not(#_) .cbl-pop{max-height:60vh;overflow:auto}.cbl.cbtr:not(#_) .cbtr-panel{width:max-content;max-width:min(560px,90vw);padding:8px}' +
    '.cbl.cbtr:not(#_) .cbtr-list button[role="menuitemradio"]{display:flex;align-items:center;gap:8px}' +
    '.cbl.cbtr:not(#_) .cbtr-list button[aria-checked="true"]{background:var(--cl-blue-t)}.cbl.cbtr:not(#_) .cbtr-list button[aria-checked="true"]::after{content:"\\2713";margin-inline-start:auto;padding-inline-start:12px}' +
    '.cbl.cbtr:not(#_) .cbtr-list button[hidden]{display:none}.cbl.cbtr:not(#_) .cbtr-h{padding:4px 10px;font-weight:700}.cbl.cbtr:not(#_) .cbtr-q{display:block;width:100%;box-sizing:border-box;margin:0 0 4px}' +
    '.cbl.cbtr:not(#_) .cbtr-g{padding:8px 10px 2px;font-size:12px;font-weight:700;color:var(--grey)}' +
    /* a menu is as wide as its words and never narrower than its button; a list's words stand under the button's word (a phone's sheet at the foot is the list styles' own) */
    '@media(min-width:701px){.cbl.cbtr:not(#_) .cbl-pop{min-width:0;width:max-content;box-sizing:border-box}.cbl.cbtr:not(#_) .cbtr-list{padding:4px 0}.cbl.cbtr:not(#_) .cbtr-list .cbtr-q{width:calc(100% - 16px);margin-inline:8px}}' +
    '.cbl.cbtr:not(#_) .cbl-tbtn[aria-expanded="true"]{border-color:var(--cl-blue-b);background:var(--cl-blue-t)}';

  var SEARCH_OVER = 7; /* more choices than this: a box to find one by number or name */

  var escape = function (text) {
    return root.esc(String(text === null || text === undefined ? '' : text));
  };

  /** the button that opens a popup */
  function openerHtml(menu, words, on, kind) {
    return '<span class="cbl-anchor"><button type="button" data-cbsid="' + escape(menu.code || 'CMP033-B01') + '" class="cbl-tbtn' + (on ? ' on' : '') + '" data-cbtr-open="' + escape(menu.key) + '" data-testid="' + escape(menu.testid) + '"' + (menu.bare ? ' title="' + escape(menu.label) + '"' : '') + ' aria-haspopup="' + kind + '" aria-expanded="false">' + words + '</button>';
  }

  /** one button with a panel: { key, label, panel, count, testid } */
  function panelHtml(menu) {
    var button = openerHtml(menu, escape(menu.label) + ' ▾' + (menu.count ? ' <span class="badge">' + menu.count + '</span>' : ''), menu.count, 'dialog');
    if (menu.open) button = button.replace('aria-expanded="false"', 'aria-expanded="true"'); /* a page drawn again under an open panel: it stays open */
    return button +
      '<div class="cbl-pop left cbtr-panel" role="dialog" data-pop="POP136" aria-label="' + escape(menu.label) + '" data-cbtr-menu="' + escape(menu.key) + '"' + (menu.open ? '' : ' hidden') + '>' + menu.panel + '</div></span>';
  }

  /** the one button of a choice: a list's, or one a page puts in its own panel (`code`: the page's own control id). `chosen: null`: a plain press (a stepper), no radio; `off`, `label`, `hidden` as the words say */
  function pickButton(one) {
    var radio = one.chosen === null ? '' : ' role="menuitemradio" aria-checked="' + !!one.chosen + '"';
    var extra = (one.off ? ' disabled' : '') + (one.hidden ? ' hidden' : '') + (one.label ? ' aria-label="' + escape(one.label) + '"' : '');
    return '<button type="button" data-cbsid="' + escape(one.code || 'CMP035-S01') + '"' + radio + ' data-cbtr-pick="' + escape(one.key) + '" data-value="' + escape(one.value) + '" data-testid="' + escape(one.testid) + '"' + extra + '>' + (one.icon ? '<span aria-hidden="true">' + (one.icon.draw || escape(one.icon)) + '</span> ' : '') /* an icon is a letter, or { draw }: a line drawing this code wrote itself */ + escape(one.words) + '</button>';
  }

  /** the options that can be pressed: all but the group headings */
  function choices(menu) {
    return menu.options.filter(function (option) { return !option.group; });
  }

  /** the list, each group heading over its own options; a list with no heading stays flat */
  function listHtml(menu) {
    var out = '', open = false;
    menu.options.forEach(function (option) {
      if (!option.group) {
        out += optionHtml(menu, option);
        return;
      }
      out += (open ? '</div>' : '') + '<div class="cbtr-grp" role="group" aria-label="' + escape(option.group) + '"><div class="cbtr-g" aria-hidden="true">' + escape(option.group) + '</div>';
      open = true;
    });
    return out + (open ? '</div>' : '');
  }

  /** the button's words: the page's own (said), else "label: chosen"; bare: the choice says enough by itself, with none chosen the menu's name */
  function saidBy(menu) {
    if (menu.said) return escape(menu.said);
    var real = choices(menu);
    var chosen = real.filter(function (option) { return option[0] === menu.value; })[0] || real[0];
    return !menu.bare ? escape(menu.label) + ': ' + escape(chosen[1]) : escape(menu.value ? chosen[1] : menu.label);
  }

  /** one choice of a list: its icon where it has one, shut off where the page says so */
  function optionHtml(menu, option) {
    return pickButton({ key: menu.key, value: option[0], words: option[1], icon: option[2], off: option[3], chosen: option[0] === menu.value, testid: menu.testid + '-' + (option[0] || 'none') });
  }

  /** what stands above the choices: a heading where given, the search where the list is long */
  function listHead(menu) {
    var find = root.tx ? root.tx('Number or name') : 'Number or name';
    return (menu.heading ? '<div class="cbtr-h">' + escape(menu.heading) + '</div>' : '') +
      (choices(menu).length > SEARCH_OVER ? '<input type="search" class="inp cbtr-q" data-cbsid="CMP035-S01" data-cbtr-q data-testid="' + escape(menu.testid) + '-find" placeholder="' + escape(find) + '" aria-label="' + escape(find) + '">' : '');
  }

  /** one button with its list: { key, label, value, options, testid, plain: never shown as switched on, heading, said } */
  function menuHtml(menu) {
    if (menu.panel) return panelHtml(menu);
    return openerHtml(menu, saidBy(menu) + ' ▾', menu.value && !menu.plain, 'menu') + '<div class="cbl-pop left cbtr-list" role="menu" aria-label="' + escape(menu.label) + '" data-cbtr-menu="' + escape(menu.key) + '" hidden>' +
      listHead(menu) + listHtml(menu) + '</div></span>';
  }

  /** the row: { testid, menus: [menu], chips: [{ key, words, remove }] } */
  function html(spec) {
    return '<div class="cbl cbtr" data-testid="' + escape(spec.testid) + '">' + (spec.menus || []).map(menuHtml).join('') +
      (spec.chips || []).map(function (chip) {
        return '<span class="cbl-fchip">' + escape(chip.words) + '<button type="button" data-cbsid="CMP014-B01" data-cbtr-remove="' + escape(chip.key) + '" title="' + escape(chip.remove) + '" aria-label="' + escape(chip.remove) + '">×</button></span>';
      }).join('') + '</div>';
  }

  /** shut one button's popup */
  function close(button) {
    button.setAttribute('aria-expanded', 'false');
    button.nextElementSibling.hidden = true;
  }

  /** shut every popup under the box but one the pressed button stands in (a dropdown inside a panel); answers the last one shut, if any */
  function shut(box, inside) {
    var opener = null;
    box.querySelectorAll('[data-cbtr-open][aria-expanded="true"]').forEach(function (button) {
      var popup = button.nextElementSibling;
      if (inside && popup.contains && popup.contains(inside)) return;
      close(button);
      opener = button;
    });
    return opener;
  }

  /** an open popup is kept inside the window: one that would pass the right edge hangs by its right side from its button's right side (the width of a scroll bar is left free, or the popup makes the bar that then hides
   *  its edge); opened upwards where there is more room, never taller than the room. A dropdown inside a panel is laid over the window, so the panel's own scroll does not cut it */
  /** a popup past the right edge is brought back: a fixed one moves left, another is pinned to the button's end */
  function keepInside(popup, fixed, at, box, edge) {
    if (fixed) {
      putAt(popup, 'left', Math.max(edge, at.right - box.width)); /* sum-ok: screen pixels */
      return box;
    }
    popup.style.insetInlineStart = 'auto';
    popup.style.insetInlineEnd = '0';
    var moved = popup.getBoundingClientRect();
    if (moved.left < edge) popup.style.marginLeft = edge - moved.left + 'px'; /* sum-ok: screen pixels */
    return moved;
  }
  /** nothing to place: no screen to measure on, or a sheet on a phone, which its own stylesheet puts at the foot */
  function leaveAsItIs(button, popup) {
    if (!popup.getBoundingClientRect || !button.getBoundingClientRect) return true;
    return !popup.style.position && !!root.getComputedStyle && root.getComputedStyle(popup).position === 'fixed';
  }
  /** does the popup stand in a pane that scrolls or cuts, or in another dropdown's panel: there it must be laid over the window */
  function cutByAPane(popup) {
    if (popup.parentNode && popup.parentNode.closest && popup.parentNode.closest('[data-cbtr-menu]')) return true;
    for (var pane = popup.parentNode; pane && pane.nodeType === 1 && pane !== root.document.body; pane = pane.parentNode) {
      if (root.getComputedStyle && /auto|scroll|hidden/.test(root.getComputedStyle(pane).overflowY)) return true;
    }
    return false;
  }

  /** puts a popup laid over the window at a place OF THE WINDOW: a blurred or moved parent (a title bar) becomes the frame a fixed box is measured from, so where it landed is read and taken off */
  function putAt(popup, side, wanted) {
    popup.style[side] = wanted + 'px';
    var landed = popup.getBoundingClientRect ? popup.getBoundingClientRect()[side] : wanted;
    if (isFinite(landed) && landed !== wanted) popup.style[side] = wanted - (landed - wanted) + 'px'; /* sum-ok: screen pixels */
  }
  /** the popup over the window, under its button, free of the pane around it */
  function layOver(popup, at) {
    popup.style.position = 'fixed';
    popup.style.right = popup.style.bottom = 'auto';
    popup.style.zIndex = '40';
    putAt(popup, 'left', at.left);
    putAt(popup, 'top', at.bottom + 4); /* sum-ok: screen pixels */
  }

  /** puts a menu's popup where all of it can be seen */
  function place(button, popup) {
    ['position', 'top', 'left', 'right', 'bottom', 'minWidth', 'maxHeight', 'zIndex'].forEach(function (name) { popup.style[name] = ''; });
    if (leaveAsItIs(button, popup)) return;
    var edge = 8, bar = 16, wide = root.innerWidth, high = root.innerHeight, at = button.getBoundingClientRect();
    popup.style.insetInlineStart = popup.style.insetInlineEnd = popup.style.marginLeft = '';
    popup.style.boxSizing = 'border-box'; /* the room is the whole box, its padding too */
    popup.style.minWidth = at.width + 'px'; /* never narrower than its button: in pixels, for a menu laid over the window takes a percentage of the window */
    var fixed = cutByAPane(popup);
    if (fixed) layOver(popup, at);
    var box = popup.getBoundingClientRect();
    if (box.right > wide - edge - bar) box = keepInside(popup, fixed, at, box, edge);
    var below = high - edge - box.top, above = at.top - edge - 4; /* sum-ok: screen pixels */
    if (box.height <= below) return;
    if (above > below && fixed) putAt(popup, 'top', Math.max(edge, at.top - 4 - Math.min(box.height, above))); /* sum-ok: screen pixels */
    else if (above > below) popup.style.top = -Math.min(box.height, above) - 4 + 'px';
    popup.style.maxHeight = Math.max(above, below) + 'px';
  }

  /** a popup laid over the window moves with its button when a pane behind it scrolls; the listener goes once it is shut */
  function follow(button, popup) {
    if (!root.addEventListener || popup.style.position !== 'fixed') return;
    var moved = function (event) {
      if (popup.hidden || !popup.isConnected) return root.removeEventListener('scroll', moved, true);
      if (!popup.contains(event.target)) place(button, popup);
    };
    root.addEventListener('scroll', moved, true);
  }

  /** open one popup on its button, the chosen item holding the keyboard; a second press shuts it */
  function toggle(box, button) {
    var wasOpen = button.getAttribute('aria-expanded') === 'true';
    shut(box, button);
    if (wasOpen) return close(button);
    button.setAttribute('aria-expanded', 'true');
    var popup = button.nextElementSibling;
    popup.hidden = false;
    place(button, popup);
    var first = popup.querySelector('[data-cbtr-q]') || popup.querySelector('[aria-checked="true"]') || popup.querySelector('button');
    if (first) first.focus();
    if (first && first.hasAttribute && first.hasAttribute('data-cbtr-q')) popup.scrollTop = 0; /* it starts at its search and first choices */
    follow(button, popup);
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

  /** the open popup the key was pressed in, the innermost one; else any open one */
  function openAt(box, target) {
    var open = Array.from(box.querySelectorAll('[data-cbtr-open][aria-expanded="true"]'));
    var holding = open.filter(function (button) { var popup = button.nextElementSibling; return !!popup.contains && popup.contains(target); });
    return holding[holding.length - 1] || open[open.length - 1];
  }

  /** the arrows move between the choices that stand */
  function move(popup, event) {
    event.preventDefault();
    var items = Array.from(popup.querySelectorAll('button')).filter(function (one) { return !one.hidden && !one.disabled; }), at = items.indexOf(event.target);
    if (!items.length) return;
    var next = at < 0 && event.key === 'ArrowUp' ? items.length - 1 : (at + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; /* sum-ok: a place in a list */
    items[next].focus();
  }

  /** Escape shuts the popup only (not the window it stands in) and goes back to its button; the arrows move between the items */
  function onKey(box, event) {
    var popup = event.target.closest && event.target.closest('[data-cbtr-menu]');
    if (event.key === 'Escape' && openKey(box)) {
      event.preventDefault();
      event.stopPropagation();
      var opener = openAt(box, event.target);
      close(opener);
      opener.focus();
      return;
    }
    if (!popup || popup.getAttribute('role') !== 'menu' || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    move(popup, event);
  }

  /** what is typed in a long list's search: the choices whose words or number hold it stand */
  function onFind(event) {
    var box = event.target;
    if (!box || !box.getAttribute || box.getAttribute('data-cbtr-q') === null) return;
    var typed = String(box.value).trim().toLowerCase();
    box.parentNode.querySelectorAll('[data-cbtr-pick]').forEach(function (one) {
      one.hidden = !!typed && (one.textContent + ' ' + one.getAttribute('data-value')).toLowerCase().indexOf(typed) < 0;
    });
    box.parentNode.querySelectorAll('.cbtr-grp').forEach(function (group) {
      group.hidden = !Array.from(group.querySelectorAll('[data-cbtr-pick]')).some(function (one) { return !one.hidden; });
    });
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
    box.addEventListener('input', onFind);
  }

  root.CBTopRow = { press: function (host) { host.querySelector('[data-cbtr-open]').click(); }, pickButton: pickButton, dropHtml: menuHtml, html: html, bind: bind, openKey: openKey, reopen: reopen };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBTopRow;
})(typeof window !== 'undefined' ? window : globalThis);
