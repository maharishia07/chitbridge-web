/**
 * focus-pop.js - THE FOCUS POPUP (ACC-472; the owner 6 Dec 2026: "the entire page goes up ... a separate popup for each of the boxes, like our coverage map";
 * "inside Focus, if I click an item the data popup should be on top"; "popup has to be simple").
 *
 * ID        CMP069
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      CBFocusPop.mark(selector, title) - every box matching the selector (or already carrying data-focus="<title>") gets a small Focus button floating over its top corner, taking no row and no place inside the box
 *           CBFocusPop.open(box) - the box MOVES into a popup and back on close, so its state (period, scroll, pick) is kept
 *           CBFocusPop.item(resolver) - a press on a link inside a popup opens that item in a NEW popup ON TOP (slight offset); resolver(el) returns
 *           { title, html } (or a promise of it) for the items it knows, or null; a plain a[href] on this site opens as a page inside the popup
 *           CBFocusPop.close() - closes the TOP popup only. Close button, backdrop press and Escape (CBSheetKeys.exit, sheet-keys.js) all end here.
 *           Popups stay left of a docked side panel ([data-docked-panel]); the title is one line with an ellipsis and never runs into the Close button or an amount.
 * CALLED BY accounts.html (Bank home, Ledgers, Trial balance, Day book through cap-books-focus.js); any page that marks a box with data-focus
 * FLOW      mark → bar + button → open(box) → popup (POP221) → item press → second popup on top → Esc / Close → top one closes, focus returns to its opener
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 */
(function (root) {
  'use strict';
  var doc = root.document;
  var marks = [], stack = [], resolvers = [], busy = false;
  var POPUP_STYLES = '.fp-body .lgd-head .lgd-sq{display:none}' + /* large already: the arrow that opened it is not offered inside */
    '.fp-btn{position:fixed;z-index:40;display:none}' +
    '.fp-btn,.fp-head button{margin-inline-start:auto;flex:none;min-height:32px;padding:3px 10px;border:1px solid var(--line,#DDD6C6);border-radius:8px;background:var(--card,#fff);color:var(--blue,#0b5cad);font:inherit;font-weight:600;cursor:pointer}' +
    '.fp-btn{color:var(--ink,#1B1B1B);min-width:40px;min-height:40px}' + /* the same arrow as the one in a page's title line */
    '.fp-grip{position:absolute;inset-block-end:2px;inset-inline-end:2px;min-width:24px;min-height:24px;padding:0;border:0;background:transparent;color:var(--grey,#5B5B5B);cursor:nwse-resize;touch-action:none;line-height:1}' +
    '.fp-wrap.fp-half{background:transparent;pointer-events:none}.fp-wrap.fp-half .fp-box{pointer-events:auto}' +
    '.fp-wrap{position:fixed;inset:0;background:var(--scrim,rgba(8,24,32,.45));display:flex;align-items:flex-start}' +
    '.fp-box{display:flex;flex-direction:column;background:var(--bg,#faf9f5);color:var(--ink,#1B1B1B);border-radius:12px;box-shadow:var(--shadow,0 12px 40px rgba(0,0,0,.3));max-width:calc(100vw - 16px)}' +
    '.fp-head{display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--line,#DDD6C6);font-weight:700}' +
    '.fp-head .fp-t{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.fp-body{flex:1;min-height:0;overflow:auto;padding:12px 14px}' +
    '@media (max-width:700px){body:not(.lg-on) .titlebar{min-height:45px!important}}'; /* a phone: the title row is at least as high as the arrow's touch target, so it stands inside it; on Ledgers (lg-on, set as the page opens) no arrow stands there */
  function ensureCss() {
    if (doc.getElementById('fp_css')) return;
    var style = doc.createElement('style');
    style.id = 'fp_css';
    style.textContent = POPUP_STYLES;
    doc.head.appendChild(style);
  }
  function translated(text) {
    return root.tx ? root.tx(text) : text;
  }
  /** the right edge popups may use: the window, or the left edge of a docked side panel */
  function rightEdge() {
    var side = doc.querySelector('[data-docked-panel]'),
      right = root.innerWidth;
    if (side) {
      var rect = side.getBoundingClientRect();
      if (rect.width && rect.left > root.innerWidth / 2) right = rect.left;
    }
    return right;
  }
  function layer(title) {
    ensureCss();
    var level = stack.length,
      wrap = doc.createElement('div'),
      right = rightEdge(),
      frame = root.CBFocusFrame,
      room = { width: right, height: root.innerHeight },
      rect = frame.clamp(frame.recall(title) || frame.opening(room, level), room); /* what this viewer left this box with, else 90% x 90% */
    wrap.className = 'fp-wrap';
    wrap.style.zIndex = 5000 + level;
    wrap.innerHTML = '<div class="fp-box" role="dialog" aria-modal="true" data-pop="POP221" style="position:absolute">' +
      '<div class="fp-head"><span class="fp-t"></span><button type="button" data-cbsid="CMP069-B02"></button></div><div class="fp-body"></div></div>';
    frame.paint(wrap.querySelector('.fp-box'), rect);
    frame.attach(wrap.querySelector('.fp-box'), wrap.querySelector('.fp-head'), title, rightEdge, function (half) { wrap.querySelector('.fp-box').setAttribute('aria-modal', half ? 'false' : 'true'); /* at 50% the page behind is usable: not modal */ });
    var closeButton = wrap.querySelector('.fp-head [data-cbsid="CMP069-B02"]'); /* the Close button by its code: attach() put the 50% minimiser before it, so the first button in the head is NOT Close (UX-250) */
    closeButton.textContent = '× ' + translated('Close');
    closeButton.title = translated('Close') + ' (Esc)';
    wrap.querySelector('.fp-t').textContent = title;
    wrap.querySelector('.fp-box').setAttribute('aria-label', title);
    closeButton.onclick = close;
    wrap.addEventListener('click', function (event) { if (event.target === wrap) close(); });
    wrap.querySelector('.fp-body').addEventListener('click', onItem);
    doc.body.appendChild(wrap);
    return wrap;
  }
  /** the item a resolver knows for this control, or null */
  function knownItem(el) {
    for (var at = 0; at < resolvers.length; at++) {
      var found = resolvers[at](el);
      if (found) return found;
    }
    return null;
  }
  /** a plain link to a page of this site: that page, shown on top with ?pop=1 so it draws only its own boxes; null for anything else */
  function pageItem(el) {
    var href = el.tagName === 'A' ? el.getAttribute('href') : '';
    if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(href)) return null;
    var title = (el.textContent || '').replace(/\s+/g, ' ').trim();
    return { title: title, url: el.href + (el.href.indexOf('?') < 0 ? '?' : '&') + 'pop=1' };
  }
  /** a press inside a popup: the first resolver that knows the item opens it on top; a plain link opens its page on top */
  function onItem(event) {
    var el = event.target.closest && event.target.closest('a[href],button,[data-focus-item]');
    if (!el || busy) return;
    var found = knownItem(el) || pageItem(el);
    if (!found) return;
    event.preventDefault();
    event.stopPropagation();
    openItem(found, el);
  }
  function openItem(found, opener) {
    busy = true;
    Promise.resolve(found).then(function (item) {
      var wrap = layer(item.title || ''),
        body = wrap.querySelector('.fp-body');
      if (item.url) {
        body.style.padding = '0';
        body.innerHTML = '<iframe style="border:0;width:100%;height:100%;display:block" title=""></iframe>';
        body.firstChild.src = item.url;
      } else body.innerHTML = item.html || '';
      stack.push({ wrap: wrap, opener: opener });
      wrap.querySelector('.fp-head [data-cbsid="CMP069-B02"]').focus();
    }).catch(function (failure) {
      if (root.cbQuiet) root.cbQuiet('focus-pop:item', failure);
    }).then(function () { busy = false; });
  }
  /** the TOP popup closes: a moved box goes back to where it was, the opener takes the focus */
  var lastOpener = null;
  function close() {
    var top = stack.pop();
    if (!top) return;
    lastOpener = top.opener;
    if (top.el && top.home) {
      if (top.home.parentNode) top.home.parentNode.insertBefore(top.el, top.home);
      top.home.remove();
    }
    top.wrap.remove();
    place(); /* the box is back on the page: its Focus button shows again, so it can take the focus */
    if (top.opener && top.opener.isConnected && top.opener.focus) top.opener.focus();
  }
  /** open a marked box large: it moves into the popup; `title` when the caller knows a better name than the box carries */
  function open(box, opener, title) {
    if (stack.some(function (one) { return one.wrap.contains(box); })) return; /* it is large already: a press inside opens no second window */
    var home = doc.createComment('focus-home');
    box.parentNode.insertBefore(home, box);
    var wrap = layer(title || box.getAttribute('data-focus') || '');
    wrap.querySelector('.fp-body').appendChild(box);
    stack.push({ wrap: wrap, el: box, home: home, opener: opener });
    wrap.querySelector('.fp-head [data-cbsid="CMP069-B02"]').focus();
  }
  /** a page part may put its own window behind the Focus button of the boxes it names, with its own spoken name; run(button) returns false to leave the box to the popup */
  var owners = [];
  function takeOver(selector, name, run) {
    owners.push({ sel: selector, name: name, run: run });
  }
  /** one small Focus button per marked box, floating over the box's top corner: it is no child of the box and takes no row, so the data starts where it did */
  var buttons = [];
  function bar(box) {
    if (buttons.some(function (entry) { return entry.box === box; })) return;
    var button = doc.createElement('button');
    button.type = 'button';
    button.className = 'fp-btn';
    button.setAttribute('data-cbsid', 'CMP069-B01');
    button.textContent = '⤢';
    var owner = owners.filter(function (one) { return box.matches(one.sel); })[0];
    button.title = translated('Focus') + ': ' + translated(owner ? owner.name : 'Open this box large');
    button.setAttribute('aria-label', button.title);
    button.onclick = function () { if (!owner || owner.run(button, box) === false) open(box, button); };
    doc.body.appendChild(button);
    buttons.push({ box: box, button: button });
  }
  /** a screen that stopped being poppable (its tab changed): the mark and its button go */
  function unmark(box) {
    box.removeAttribute('data-focus');
  }
  /** is the corner point of the box showing the box itself (not under a popup, a scroller's clip or another screen) */
  function cornerShows(box, x, y) {
    var top = doc.elementFromPoint(x, y);
    return !!top && box.contains(top);
  }
  /** the control of the page (a button, link or field) under this point, or null */
  function controlAt(x, y) {
    var under = doc.elementFromPoint(x, y);
    return under && !under.classList.contains('fp-btn') ? under.closest('button,a,select,input,[role=button]') : null;
  }
  /** the control the arrow would lie on at this place: asked at its four corners (2px inside) and its middle, with its real size (P1-1: it covered the way back, "← Client", by its edge) */
  function coveredControl(left, top, size) {
    var right = left + size.wide - 2, foot = top + size.tall - 2; /* sum-ok: pixels, no money */
    return controlAt(left + 2, top + 2) || controlAt(right, top + 2) || controlAt(left + 2, foot) || controlAt(right, foot) || controlAt(left + size.wide / 2, top + size.tall / 2);
  }
  /** the corner slot's top: above the box when there is room and no control is there, else inside the box's top corner */
  function cornerTop(rect, left, size) {
    var above = rect.top >= 90 ? rect.top - size.tall : null; /* the button's own height (44 on a phone), so it ends where the box begins and never lies over its first control */
    return above !== null && !coveredControl(left, above, size) ? above : Math.max(rect.top, 0) + 4;
  }
  /** a box standing just under the page's title row: its button belongs to that row, centred on it, left of the row's own button; else null (rect, row, act = measured boxes; tall = the button) */
  function titleSlot(rect, row, act, tall, width, name) {
    if (!row || !row.height || rect.top < row.top || rect.top > row.bottom + 40 || rect.right < row.left + row.width * 0.75) return null; /* sum-ok: pixels; only the box at the right end of the row: two side by side never share one place */
    var left = Math.min(rect.right, width) - 40; /* sum-ok: pixels on the page, no money */
    if (act && act.width) left = Math.min(left, act.left - 40); /* sum-ok: pixels, no money */
    var line = name && name.height ? name : row; /* the page's name: where a Back line stands over it, the arrow belongs beside the name, not between the two */
    return { left: left, top: line.top + (line.height - tall) / 2 }; /* sum-ok: pixels, no money */
  }
  /** that place when no control is under the arrow there, else just left of the control it met, else null */
  function freeSlot(slot, size) {
    var met = coveredControl(slot.left, slot.top, size);
    if (!met) return slot;
    var aside = { left: met.getBoundingClientRect().left - size.wide, top: slot.top }; /* sum-ok: pixels, no money */
    return aside.left >= 0 && !coveredControl(aside.left, aside.top, size) ? aside : null;
  }
  /** where a box's button stands: in the title row when the box stands under it and there is a free place, else in the box's own corner slot */
  function slotOf(rect, size) {
    var row = doc.querySelector('.titlebar'), act = doc.querySelector('.titlebar .title-act');
    var name = doc.querySelector('.titlebar h1');
    var titled = titleSlot(rect, row && row.getBoundingClientRect(), act && act.getBoundingClientRect(), size.tall, root.innerWidth, name && name.getBoundingClientRect());
    var free = titled && freeSlot(titled, size);
    if (free) return free;
    var left = Math.min(rect.right, root.innerWidth) - 40; /* sum-ok: pixels on the page, no money */
    return { left: left, top: cornerTop(rect, left, size) }; /* the corner slot: above the box (the title line's empty end) when there is room and no control is there, else inside it */
  }
  /** the buttons follow their boxes: top-right corner, held inside the window; hidden while the box is gone, in a popup, or covered */
  function place() {
    buttons = buttons.filter(function (entry) {
      var box = entry.box, rect = box.isConnected && box.hasAttribute('data-focus') ? box.getBoundingClientRect() : null;
      if (!rect) { entry.button.remove(); return false; }
      entry.button.style.display = 'block'; var size = { wide: Math.max(34, entry.button.offsetWidth), tall: Math.max(34, entry.button.offsetHeight) }; entry.button.style.display = 'none'; /* measured, then out of its own probes */
      var slot = slotOf(rect, size), left = slot.left, top = slot.top;
      var shows = rect.width > 80 && rect.height > 40 && rect.bottom > 40 && !box.closest('.fp-body') && cornerShows(box, left + 30, Math.max(rect.top, 0) + 6) && !coveredControl(left, top, size); /* a control already there (the way back) wins: the Focus button hides rather than cover it */
      entry.button.style.display = shows ? 'block' : 'none';
      entry.button.style.left = left + 'px';
      entry.button.style.top = top + 'px';
      return true;
    });
  }
  function sweep() {
    ensureCss();
    marks.forEach(function (m) {
      [].forEach.call(doc.querySelectorAll(m.sel), function (box) {
        var title = typeof m.title === 'function' ? m.title(box) : m.title;
        if (!title) unmark(box);
        else if (box.getAttribute('data-focus') !== title) box.setAttribute('data-focus', title);
      });
    });
    [].forEach.call(doc.querySelectorAll('[data-focus]'), bar);
    place();
  }
  var observer = null, queued = false;
  function later() {
    if (queued) return;
    queued = true;
    (root.requestAnimationFrame || root.setTimeout)(function () { queued = false; sweep(); });
  }
  /** mark every box matching `selector` poppable; `title` is text or a function of the box (a screen's name can change with its tab) */
  function mark(selector, title) {
    marks = marks.filter(function (one) { return one.sel !== selector; });
    marks.push({ sel: selector, title: title });
    if (!observer && root.MutationObserver) {
      observer = new root.MutationObserver(later);
      observer.observe(doc.body, { childList: true, subtree: true });
      root.addEventListener('scroll', later, true);
      root.addEventListener('resize', later);
    }
    later();
  }
  function item(resolver) {
    resolvers.push(resolver);
  }
  /** Escape ends the TOP popup (CBSheetKeys.exit: a box opened later closes before the one under it) */
  if (root.CBSheetKeys && root.CBSheetKeys.exit)
    root.CBSheetKeys.exit(doc.body, { over: true, open: function () { return stack.length > 0; }, close: close, opener: function () { return lastOpener; } });
  else
    doc.addEventListener('keydown', function (event) { if (event.key === 'Escape' && stack.length && !event.defaultPrevented) { event.preventDefault(); close(); } });
  root.CBFocusPop = { mark: mark, takeOver: takeOver, open: open, titleSlot: titleSlot, item: item, close: close, depth: function () { return stack.length; } };
})(typeof window !== 'undefined' ? window : globalThis);
