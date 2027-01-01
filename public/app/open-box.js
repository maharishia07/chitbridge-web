/* app/open-box.js — CBOpenBox: THE OPEN BOX. An opened entry stands out the same way everywhere: the pressed line is the box's head (the brand colour, light words), what opens under it sits in a 2 px frame of
 * the same colour on the card colour with a soft shadow. (29 Dec: "it has to be boxed", "one helper module ... every where the same. not handdrawing everywhere".)
 * ID        BKS052
 * OWNER     cb-reports
 * RISK      ui (read only)
 * CARD      14-accounting/books
 * OWNS      CBOpenBox.open(head, content) · (options.act: the open head's own press, a pencil) · close(head) · toggle(head, content) · isOpen(head) · bind(box, options) · keep(box, options, paint) · reveal(head) · follow(table, selector) · injectCss()
 *           head: a table row (the detail goes in a row of its own under it) or any line element, such as a line of a T-account column (the detail is a block under it). content: html, or fill(body, head).
 *           A shared list (CBList) takes the same look by giving its mount element the class cbo-list; nothing of the list is changed.
 * RULE      theme tokens only; no page styles an opened row itself (tests/open-box-guard.test.cjs, with today's others as a written list that only shrinks)
 * RULE      aria-expanded stands on the pressed control, never on a table row: a row gets a plain button in its first cell when the page gave none (data-cbo-press)
 * CALLED BY the drawn Ledgers and Day book pages (books-*-drawn.js), and any list that opens an entry
 * FLOW      press (click, Enter, Space) ──▶ toggle ──▶ the page fills the body ──▶ Esc in the head or the box closes and returns to the line
 */
'use strict';
(function (root) {
  var LINE = 'var(--accent,#1f5f5b)', INK_ON = 'var(--accent-ink,var(--on-accent,#fbf6ec))', CARD = 'var(--card,#fffdf8)';
  var SHADOW = '0 7px 16px color-mix(in srgb,' + LINE + ' 24%,transparent)';
  /* the head: a row's cells, a list's row, or a line. What is inside takes the head's ink (links, small words, tags), but never a popup opened from it */
  var HEADS = ['tr.cbo-head>td', '.cbo-head:not(tr)', '.cbo-list .cbl-row.cbl-open'];
  var INSIDE = ['tr.cbo-head>td', '.cbo-head:not(tr)', '.cbo-list .cbl-row.cbl-open'].map(function (head) { return head + ' :not(.cbl-pop,.cbl-pop *)'; });
  var BODIES = ['tr.cbo-row>td.cbo-body', '.cbo-body:not(td)', '.cbo-list .cbl-row.cbl-open+.cbl-next'];
  var BOX_CSS = HEADS.join(',') + '{background:' + LINE + '!important;color:' + INK_ON + '!important;font-weight:600}' +
    INSIDE.join(',') + '{color:' + INK_ON + '!important;background-color:transparent!important;border-color:currentColor}.cbo-list .cbl-row.cbl-open .cbl-cell::before{color:inherit!important}' + /* a phone's small column words are drawn by ::before: they take the head's ink too */
    /* on a phone a row's cells are laid out apart (two lines an entry): the row itself is the head, so it is one green piece and not a patch a cell */
    '@media (max-width:620px){tr.cbo-head{background:' + LINE + '!important;border-radius:11px 11px 0 0;padding-inline:4px}tr.cbo-head>td{background:transparent!important;border-radius:0}}' +
    'tr.cbo-head>td:first-child{border-start-start-radius:11px}tr.cbo-head>td:last-child{border-start-end-radius:11px}' +
    '.cbo-head:not(tr){margin:7px 7px 0;border:0!important;border-radius:11px 11px 0 0;box-shadow:0 5px 16px color-mix(in srgb,' + LINE + ' 24%,transparent)}' +
    BODIES.join(',') + '{background:' + CARD + '!important;border:2px solid ' + LINE + '!important;border-top:0!important;box-shadow:' + SHADOW + ';white-space:normal;cursor:auto;font-weight:400}' +
    'tr.cbo-row>td.cbo-body{padding:10px 14px 12px;border-end-start-radius:11px;border-end-end-radius:11px}' +
    '.cbo-body:not(td){margin:0 7px 11px;padding:8px 10px 10px;border-radius:0 0 11px 11px}' +
    '.cbl.cbl-rows .cbl-next{margin:0 0 6px;border-radius:0;padding:4px 0}' + /* a list asked into its close phone form (.cbl-rows): the opened line has no frame */
    '.cbo-list .cbl-row.cbl-open+.cbl-next{margin:0 7px 11px;padding:10px 14px 12px;border-radius:0 0 11px 11px}' +
    /* the press is the head's own words, never one of a page's buttons (CB Accounts frames every button in #bk_body: accounts-page.css) */
    '.cbo-press,#bk_body button.cbo-press{display:inline;min-height:0;height:auto;border:0;border-radius:0;background:none;padding:0;margin:0;font:inherit;color:inherit;text-align:start;cursor:pointer}' +
    /* a row brought into view stops under a list's own sticky headings */
    'tr.cbo-head,.cbo-head:not(tr){scroll-margin-top:var(--cbo-under,52px)}' +
    /* the head's own press: white on the head, and seen under the pointer */
    '.cbo-head [data-cbo-act]{margin-inline-start:8px;vertical-align:middle;cursor:pointer}' +
    '#bk_body .cbo-head [data-cbo-act]:hover,#bk_body .cbo-head [data-cbo-act][aria-expanded=true]{background:color-mix(in srgb,' + INK_ON + ' 24%,transparent)!important}' +
    '.cbo-head :focus-visible,.cbo-head:focus-visible{outline:2px solid ' + INK_ON + ';outline-offset:-2px}';

  function injectCss() {
    var doc = root.document;
    if (!doc || doc.getElementById('cbo-css')) return;
    var style = doc.createElement('style');
    style.id = 'cbo-css';
    style.textContent = BOX_CSS;
    doc.head.appendChild(style);
  }

  function isRow(head) {
    return head.tagName === 'TR';
  }

  /** the control that says it is open: the one the page marked, else the line itself (a table row gets a button in its first cell) */
  function pressOf(head) {
    var marked = head.querySelector('[data-cbo-press]');
    if (marked) return marked;
    if (!isRow(head)) {
      if (head.tagName !== 'BUTTON') {
        head.setAttribute('role', 'button');
        head.setAttribute('tabindex', '0');
      }
      return head;
    }
    var button = root.document.createElement('button'), cell = head.cells[0];
    button.type = 'button';
    button.className = 'cbo-press';
    button.setAttribute('data-cbo-press', '');
    while (cell.firstChild) button.appendChild(cell.firstChild);
    cell.appendChild(button);
    return button;
  }

  function bodyOf(head) {
    var next = head.nextElementSibling;
    if (!next) return null;
    if (isRow(head)) return next.classList.contains('cbo-row') ? next.cells[0] : null;
    return next.classList.contains('cbo-body') ? next : null;
  }

  function isOpen(head) {
    return !!bodyOf(head);
  }

  /** the empty box under the head: a row with one wide cell, or a block */
  function newBody(head) {
    var doc = root.document;
    if (!isRow(head)) {
      var block = doc.createElement('div');
      block.className = 'cbo-body';
      head.parentNode.insertBefore(block, head.nextSibling);
      return block;
    }
    var row = doc.createElement('tr'), cell = doc.createElement('td');
    row.className = 'cbo-row';
    cell.className = 'cbo-body';
    cell.colSpan = Array.prototype.reduce.call(head.cells, function (columns, one) { return columns + one.colSpan; }, 0);
    row.appendChild(cell);
    head.parentNode.insertBefore(row, head.nextSibling);
    return cell;
  }

  /** the list this head stands in that gives its open head a press of its own (bind or keep, options.act), or null */
  function actOf(head) {
    for (var at = head.parentNode; at; at = at.parentNode) if (at.cboAct) return at.cboAct;
    return null;
  }

  /** the head's own press (a pencil): in the head only while it stands open, at its right. act(head) answers its HTML, '' for none */
  function addAct(head) {
    var act = actOf(head), html = act && !head.querySelector('[data-cbo-act]') ? act(head) : '';
    if (!html) return;
    /* a row whose last figure fills its cell names another place (data-cbo-acthost), so no figure is cut or moved */
    var holder = head.querySelector('[data-cbo-acthost]') || (isRow(head) ? head.cells[head.cells.length - 1] : head); /* sum-ok: the last cell's place */
    holder.insertAdjacentHTML('beforeend', html);
    holder.lastElementChild.setAttribute('data-cbo-act', '');
  }

  /** open the box under a line and put the content in it */
  function open(head, content) {
    injectCss();
    var body = bodyOf(head) || newBody(head);
    head.classList.add('cbo-head');
    pressOf(head).setAttribute('aria-expanded', 'true');
    addAct(head);
    body.setAttribute('data-testid', 'open-box');
    if (typeof content === 'function') content(body, head);
    else body.innerHTML = content || '';
    return body;
  }

  function close(head) {
    var body = bodyOf(head);
    if (!body) return false;
    (isRow(head) ? body.parentNode : body).remove();
    head.classList.remove('cbo-head');
    var act = head.querySelector && head.querySelector('[data-cbo-act]');
    if (act) act.remove();
    pressOf(head).setAttribute('aria-expanded', 'false');
    return true;
  }

  function toggle(head, content) {
    if (close(head)) return null;
    return open(head, content);
  }

  /** the box just opened is brought into sight, and its head with it: a line at the foot of a list would open where nobody sees it. Call it again when the box has filled later. */
  function reveal(head) {
    var body = bodyOf(head);
    if (!body || !head.scrollIntoView) return;
    body.scrollIntoView({ block: 'nearest' });
    head.scrollIntoView({ block: 'nearest' });
  }

  /** the head a press or a key belongs to: the line itself, or the line whose box holds the target */
  function headAt(box, selector, target) {
    var body = target.closest('.cbo-body');
    if (body && box.contains(body)) return (body.tagName === 'TD' ? body.parentNode : body).previousElementSibling;
    var head = target.closest(selector);
    return head && box.contains(head) ? head : null;
  }

  /** a press on a link or another control of the line (the pencil, the other ledger) is that control's own */
  function ownControl(head, target) {
    var control = target.closest('a,button,input,select,textarea,label');
    return !!control && head.contains(control) && control !== head && !control.hasAttribute('data-cbo-press');
  }

  /**
   * One pair of listeners for every line of a list, so a repaint needs no second bind.
   * options: { head: selector of the lines, fill(body, head), single: true closes the other open box, changed(head, isOpen), act(head): the HTML of the open head's own press }
   */
  function bind(box, options) {
    injectCss();
    box.cboAct = options.act || null;
    var press = function (head) {
      if (options.single && !isOpen(head)) {
        Array.prototype.forEach.call(box.querySelectorAll('.cbo-head'), close);
      }
      toggle(head, function (body) { options.fill(body, head); });
      reveal(head);
      if (options.changed) options.changed(head, isOpen(head));
    };
    var shut = function (head) {
      if (!close(head)) return false;
      pressOf(head).focus();
      if (options.changed) options.changed(head, false);
      return true;
    };
    box.addEventListener('click', function (event) {
      var head = headAt(box, options.head, event.target);
      if (!head || event.target.closest('.cbo-body') || ownControl(head, event.target)) return; /* a press inside the box is the box's own */
      press(head);
    });
    box.addEventListener('keydown', function (event) {
      var head = headAt(box, options.head, event.target);
      if (!head) return;
      if (event.key === 'Escape') {
        if (shut(head)) event.preventDefault();
        return;
      }
      /* a button answers Enter and Space with a click of its own; a line that is not a button is pressed here */
      var line = event.target === head && head.tagName !== 'BUTTON';
      if (line && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        press(head);
      }
    });
    Array.prototype.forEach.call(box.querySelectorAll(options.head), function (head) {
      if (!isOpen(head)) pressOf(head).setAttribute('aria-expanded', 'false');
    });
  }

  /** how a focused part of a line or its box is found again after a repaint: by its test id, else by its id */
  function markOf(element) {
    var testid = element.getAttribute && element.getAttribute('data-testid');
    if (testid) return '[data-testid="' + testid + '"]';
    return element.id ? '#' + element.id : '';
  }

  /** the open lines and the line the keyboard is on, by the key each line carries */
  function held(box, options) {
    var keyOf = function (head) { return head.getAttribute(options.key || 'data-key'); };
    var active = root.document.activeElement;
    var at = active && box.contains(active) ? headAt(box, options.head, active) : null;
    return {
      open: Array.prototype.map.call(box.querySelectorAll('.cbo-head'), keyOf),
      focus: at ? { key: keyOf(at), mark: active.hasAttribute('data-cbo-press') || active === at ? '' : markOf(active) } : null
    };
  }

  /** the page paints its list again: the lines that stood open are open again and the keyboard is back where it was. options as for bind, plus key: the attribute that names a line (data-key) */
  function keep(box, options, paint) {
    box.cboAct = options.act || null;
    var before = held(box, options);
    paint();
    var named = options.key || 'data-key';
    Array.prototype.forEach.call(box.querySelectorAll(options.head), function (head) {
      var key = head.getAttribute(named);
      var body = before.open.indexOf(key) >= 0 ? open(head, function (into) { options.fill(into, head); }) : null;
      if (!body) pressOf(head).setAttribute('aria-expanded', 'false'); /* every line says it can be opened, and a row has its button */
      if (!before.focus || before.focus.key !== key) return;
      var again = before.focus.mark && (head.querySelector(before.focus.mark) || (body && body.querySelector(before.focus.mark)));
      (again || pressOf(head)).focus({ preventScroll: true });
    });
  }

  /** rows that a page's own code opens and closes itself (a statement's drill row under its ledger's line) take the look as they come and go; `selector` names the opened row */
  function follow(table, selector) {
    injectCss();
    if (!root.MutationObserver) return;
    var dress = function (row) {
      var head = row.previousElementSibling;
      if (!head) return;
      head.classList.add('cbo-head');
      row.classList.add('cbo-row');
      Array.prototype.forEach.call(row.cells, function (cell) { cell.classList.add('cbo-body'); });
      reveal(head);
    };
    new root.MutationObserver(function (changes) {
      changes.forEach(function (change) {
        Array.prototype.forEach.call(change.addedNodes, function (node) { if (node.nodeType === 1 && node.matches(selector)) dress(node); });
        Array.prototype.forEach.call(change.removedNodes, function (node) {
          var head = change.previousSibling;
          if (node.nodeType === 1 && node.matches(selector) && head && head.classList) head.classList.remove('cbo-head');
        });
      });
    }).observe(table, { childList: true, subtree: true });
  }

  var api = { open: open, close: close, toggle: toggle, isOpen: isOpen, bind: bind, keep: keep, reveal: reveal, follow: follow, injectCss: injectCss, css: BOX_CSS };
  root.CBOpenBox = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
