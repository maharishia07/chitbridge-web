/**
 * focus-pop-frame.js - the FRAME of a Focus popup: where it opens, how it moves and resizes, what it remembers (the owner 7 Dec 2026: "Focus popup 90%, movable, resizable").
 *
 * ID        CMP069
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      CBFocusFrame.opening(...) - the first rectangle: 90% x 90% of the room left of a docked panel (94% wide on a phone, so the page keeps a gutter), a nested popup offset 24px
 *           CBFocusFrame.clamp(rect, room) - any rectangle forced inside the viewport and above the minimum size (320 x 220) so the table stays readable
 *           CBFocusFrame.attach(box, head, key) - drag by the header, arrow keys on the focused header (Shift = bigger steps), a corner handle that resizes (arrow keys too when it has the focus)
 *           CBFocusFrame.attach also adds the minimise button (CMP069-B05, aria-pressed): 90% <-> 50% of the screen; at 50% the page behind stays usable (no dimming, clicks pass through), and it stays movable and resizable
 *           CBFocusFrame.recall(key) / remember(key, rect, half) - the rectangle and the 90% / 50% state per box for this viewer, in localStorage; a blocked or full store changes nothing (try/catch)
 * CALLED BY focus-pop.js (layer) - the Close, Esc and click-outside ways out are NOT here and are unchanged
 * FLOW      layer() → opening() or recall() → clamp() → attach() → drag / key / handle → clamp() → remember()
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/popup
 */
(function (root) {
  'use strict';
  var MIN_WIDTH = 320, MIN_HEIGHT = 220, NEST_STEP = 24, KEY_STEP = 16, KEY_STEP_BIG = 64, STORE = 'cb_focus_frame:';
  /** a rectangle held inside the room: never smaller than the minimum (unless the room is), never outside it */
  function clamp(rect, room) {
    var width = Math.min(Math.max(Number(rect.width) || 0, MIN_WIDTH), room.width),
      height = Math.min(Math.max(Number(rect.height) || 0, MIN_HEIGHT), room.height);
    return {
      width: width,
      height: height,
      left: Math.min(Math.max(Number(rect.left) || 0, 0), room.width - width),
      top: Math.min(Math.max(Number(rect.top) || 0, 0), room.height - height)
    };
  }
  /** the first rectangle of a popup at stack depth `level`: 90% x 90% centred (a phone keeps 94% wide), each nested popup a step down and right */
  function opening(room, level) {
    var phone = room.width < 761,
      width = Math.round(room.width * (phone ? 0.94 : 0.9)),
      height = Math.round(room.height * 0.9);
    return clamp({ width: width, height: height, left: Math.round((room.width - width) / 2) + level * NEST_STEP, top: Math.round((room.height - height) / 2) + level * NEST_STEP }, room);
  }
  /** the rectangle this viewer left this box with, or null (nothing kept, damaged, or storage blocked) */
  function recall(key) {
    try {
      var kept = JSON.parse(root.localStorage.getItem(STORE + key) || 'null');
      return kept && isFinite(kept.width) && isFinite(kept.height) && isFinite(kept.left) && isFinite(kept.top) ? kept : null;
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('focus-frame:recall', failure);
      return null; /* storage blocked or damaged: the popup simply opens at 90% */
    }
  }
  function remember(key, rect, half) {
    try {
      root.localStorage.setItem(STORE + key, JSON.stringify({ width: rect.width, height: rect.height, left: rect.left, top: rect.top, half: !!half }));
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('focus-frame:remember', failure);
      return false; /* private window or full store: nothing is kept, nothing breaks */
    }
    return true;
  }
  function paint(box, rect) {
    box.style.width = rect.width + 'px';
    box.style.height = rect.height + 'px';
    box.style.left = rect.left + 'px';
    box.style.top = rect.top + 'px';
  }
  /** is the popup at 50% (the page behind usable) */
  function halfOf(box) {
    return box.getAttribute('data-half') === '1';
  }
  /** the 50% state: a marker on the box and on its backdrop, which stops dimming and stops catching clicks */
  function setHalf(box, half, onHalf) {
    box.setAttribute('data-half', half ? '1' : '0');
    if (onHalf) onHalf(!!half); /* the popup owner says what a 50% popup is to a screen reader (it is no longer modal) */
    if (box.parentNode && box.parentNode.classList) box.parentNode.classList.toggle('fp-half', !!half);
  }
  function rectOf(box) {
    return { left: box.offsetLeft, top: box.offsetTop, width: box.offsetWidth, height: box.offsetHeight };
  }
  /** the room the popup may use: the window, or the part left of a docked panel */
  function roomOf(roomWidth) {
    return { width: roomWidth(), height: root.innerHeight };
  }
  /** a drag (pointer) that changes the rectangle by the pointer's travel: `change(start, dx, dy)` returns the new one */
  function drag(handle, box, key, roomWidth, change) {
    handle.addEventListener('pointerdown', function (event) {
      if (event.button || (event.target.closest && event.target.closest('button') && event.target !== handle)) return;
      var start = rectOf(box), fromX = event.clientX, fromY = event.clientY;
      event.preventDefault();
      if (handle.setPointerCapture) handle.setPointerCapture(event.pointerId);
      function move(next) { paint(box, clamp(change(start, next.clientX - fromX, next.clientY - fromY), roomOf(roomWidth))); }
      function stop() {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', stop);
        handle.removeEventListener('pointercancel', stop);
        remember(key, rectOf(box), halfOf(box));
      }
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', stop);
      handle.addEventListener('pointercancel', stop);
    });
  }
  /** arrow keys on a focused handle: `change(rect, dx, dy)` returns the new rectangle; Shift takes the big step */
  function keys(handle, box, key, roomWidth, change) {
    handle.addEventListener('keydown', function (event) {
      var arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!arrows || event.target !== handle) return;
      var step = event.shiftKey ? KEY_STEP_BIG : KEY_STEP;
      event.preventDefault();
      event.stopPropagation();
      paint(box, clamp(change(rectOf(box), arrows[0] * step, arrows[1] * step), roomOf(roomWidth)));
      remember(key, rectOf(box), halfOf(box));
    });
  }
  /** the minimise button: 90% <-> 50% of the room, same page, same popup; the state is kept with the position */
  function minimiser(head, box, key, roomWidth, onHalf) {
    var button = root.document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-cbsid', 'CMP069-B05');
    button.setAttribute('aria-pressed', halfOf(box) ? 'true' : 'false');
    button.title = root.tx ? root.tx('Smaller (50%) or larger (90%)') : 'Smaller (50%) or larger (90%)';
    button.setAttribute('aria-label', button.title);
    button.textContent = halfOf(box) ? '▢' : '▁';
    button.addEventListener('click', function () {
      var room = roomOf(roomWidth), half = !halfOf(box), now = rectOf(box);
      var next = half ? { left: now.left, top: now.top, width: room.width * 0.5, height: room.height * 0.5 } : opening(room, 0);
      setHalf(box, half, onHalf);
      button.setAttribute('aria-pressed', half ? 'true' : 'false');
      button.textContent = half ? '▢' : '▁';
      paint(box, clamp(next, room));
      remember(key, rectOf(box), half);
    });
    head.insertBefore(button, head.querySelector('button'));
  }
  /** make `box` movable by `head` and resizable by a corner handle; `roomWidth()` says how wide the room is now; `onHalf(half)` is told when the 50% state changes */
  function attach(box, head, key, roomWidth, onHalf) {
    var move = function (rect, dx, dy) { return { left: rect.left + dx, top: rect.top + dy, width: rect.width, height: rect.height }; };
    var size = function (rect, dx, dy) { return { left: rect.left, top: rect.top, width: rect.width + dx, height: rect.height + dy }; };
    var start = recall(key);
    setHalf(box, !!(start && start.half), onHalf);
    head.tabIndex = 0;
    head.setAttribute('data-cbsid', 'CMP069-B04');
    head.title = (root.tx ? root.tx('Drag to move; arrow keys move it') : 'Drag to move; arrow keys move it');
    head.setAttribute('aria-label', head.title);
    head.style.cursor = 'move';
    head.style.touchAction = 'none';
    drag(head, box, key, roomWidth, move);
    keys(head, box, key, roomWidth, move);
    var grip = root.document.createElement('button');
    grip.type = 'button';
    grip.className = 'fp-grip';
    grip.setAttribute('data-cbsid', 'CMP069-B03');
    grip.title = root.tx ? root.tx('Drag to resize; arrow keys resize it') : 'Drag to resize; arrow keys resize it';
    grip.setAttribute('aria-label', grip.title);
    grip.textContent = '◢';
    box.appendChild(grip);
    minimiser(head, box, key, roomWidth, onHalf);
    drag(grip, box, key, roomWidth, size);
    keys(grip, box, key, roomWidth, size);
  }
  root.CBFocusFrame = { MIN_WIDTH: MIN_WIDTH, MIN_HEIGHT: MIN_HEIGHT, opening: opening, halfOf: halfOf, clamp: clamp, recall: recall, remember: remember, attach: attach, paint: paint };
})(typeof window !== 'undefined' ? window : globalThis);
