/* app/cap-books-ltree.js — CB ACCOUNTS: the Ledgers pane's tree handlers (click, keys, drag, fold, width). Split out of cap-books.js, code moved verbatim.
 * OWNS      bkLtClickTree · bkLtFoldSet · bkLtClearFind · bkLtBackToTab · bkLtAskedByAddress · bkLtAddressChanged · bkLtBackPressed · bkLtPayOpenParty · bkLtClickAction · bkLtKeySearch · bkLtArrow · bkLtKeyTree · bkLtBindDrag · bkLtBind · bkLtWidth · bkLtFoldPaint
 * CALLED BY public/accounts.html, crm.html, finance.html, tasks.html (script tag right after cap-books-needs.js); cap-books.js calls it at run time (bkLtBind from bkLedgers); its functions are global
 * FLOW      bkLedgers paints the shell → bkLtBind(root) → a click or key → bkLtClickTree / bkLtKeyTree / bkLtClickAction → bkLtFoldPaint · bkLtWidth
 * CARD      16-finance/cb-finance
 * ID        BKS003
 * OWNER     cb-finance
 * RISK      plain
 */
'use strict';
/** a click on a tree row: a band or group folds, a ledger or party opens; true when the click was the tree's (else the click falls to the pane's buttons) */
function bkLtClickTree(event, element) {
  var id = element.getAttribute('data-tn'),
    k = id.charAt(0),
    code = id.slice(2),
    expanded = element.getAttribute('aria-expanded');
  if (k === 'B' || k === 'G') {
    bkLtSet(id, !bkLtOpenNow(id, true));
    bkLtTreePaint(id);
    return true;
  }
  if (k === 'L') {
    if (expanded != null && event.target.closest('.tw')) {
      bkLtSet(id, expanded !== 'true');
      bkLtTreePaint(id);
      return true;
    }
    bkLtPickLedger(code);
    bkLtFocus(id);
    return true;
  }
  if (k === 'P') {
    bkLtPickParty(code, element.getAttribute('data-ctrl'));
    bkLtFocus(id);
    return true;
  }
  return false;
}
/** fold the tree away (its Unfold button takes the focus) or bring it back (the find box takes it); on a narrow laptop that is the overlay, elsewhere the kept width */
function bkLtFoldSet(fold) {
  if (bkLtOverlay()) BK.lt.over = !fold;
  else {
    BK.lt.folded = fold;
    bkLtPrefsSave();
  }
  bkLtFoldPaint();
  var target = fold ? document.querySelector('[data-lt="unfold"]') : document.getElementById('lt_q');
  if (target) target.focus();
}
/** the tree's find box emptied and refocused, then the tree repainted in full */
function bkLtClearFind() {
  BK.lt.tq = '';
  var innerNode = document.getElementById('lt_q');
  if (innerNode) {
    innerNode.value = '';
    innerNode.focus();
  }
  bkLtTreePaint();
}
/** back to the tab the person came from (a return opened from another tab), once */
function bkLtBackToTab() {
  var back = BK.backTo;
  BK.backTo = null;
  if (back && typeof show === 'function') { show(back.tab); if (window.CBBooksWhere) window.CBBooksWhere.restore(); /* a page that does not load cap-books-where.js (crm, finance, tasks: no statements) just skips it */ }
}
/** UX-282: the ledger code the address names (#ledgers/6100); '' when it names none */
function bkLtAskedCode() {
  var found = /^#\/?ledgers\/([^/?]+)/.exec(location.hash || '');
  if (!found) return '';
  try {
    return decodeURIComponent(found[1]);
  } catch (notAnAddress) {
    return found[1]; /* a broken code ("%") is still a code the books do not have: the list says so */
  }
}
/** UX-282: a link to one ledger opens it, on a phone too (bkOpenLedger's own two flags, read by bkLtReopenSelection); the list goes under it in history, so Back shows the list. A code the books do not have says so over the list. */
function bkLtAskedByAddress(root) {
  var code = bkLtAskedCode();
  if (!code || (history.state && history.state.cbLedger === code)) return;
  if (!bkLtAcct(code)) {
    root.insertAdjacentHTML('beforebegin', '<div class="pe-note" role="status" data-testid="bk-lt-unknown">' + esc(txf('There is no ledger {code} in these books.', { code: code })) + '</div>');
    return;
  }
  BK.lt.sel = { code: code };
  BK.lt.go = true;
  BK.lt.byAddress = code;
  history.replaceState(null, '', '#ledgers');
  history.pushState({ cbLedger: code }, '', '#ledgers/' + encodeURIComponent(code));
}
/** the ledger a page opened by its address stands on (a link, a reload): the code it names when these books have it, else null; a code they do not have is said */
function bkLtAddressed(accounts) {
  var code = bkLtAskedCode();
  if (!code) return null;
  if (accounts.some(function (one) { return String(one.code) === code && !one.is_group; })) return { code: code };
  toast(txf('There is no ledger {code} in these books.', { code: code }));
  return null;
}
/** the page's own Back on a ledger: where the address opened it, the same one step as the browser's Back */
function bkLtBackPressed() {
  if (history.state && BK.lt.sel && history.state.cbLedger === BK.lt.sel.code) return history.back();
  bkLtBack();
}
/** a ledger's address typed or followed while the Ledgers page is already up: no view is painted again, so it opens here */
function bkLtAddressChanged() {
  var root = document.getElementById('bk_lt'), code = bkLtAskedCode();
  if (!root || !code) return;
  var said = document.querySelector('[data-testid="bk-lt-unknown"]');
  if (said) said.remove();
  if (history.state && history.state.cbLedger === code) {
    if (!BK.lt.sel) {
      BK.lt.byAddress = code;
      bkLtOpen({ code: code });
    }
    return;
  }
  bkLtAskedByAddress(root);
  if (BK.lt.go) bkLtReopenSelection();
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('hashchange', bkLtAddressChanged);
if (typeof window !== 'undefined' && window.addEventListener)
  window.addEventListener('popstate', function () {
    if (typeof BK === 'undefined' || !BK.lt || !BK.lt.sel || !/^#\/?ledgers$/.test(location.hash) || BK.lt.sel.code !== BK.lt.byAddress) return; /* a ledger opened from the list is not the address's to close */
    BK.lt.byAddress = null;
    bkLtBack();
  });
/** the Pay button on an open party ledger: opens the payment for that party */
function bkLtPayOpenParty() {
  var sp = BK.lt.sel && BK.lt.sel.party;
  if (sp) payOpen(bkPartyKind(sp, BK.lt.sel.code), sp);
}
/** a click on one of the pane's own buttons (data-lt): clear the find box · fold / unfold the tree · back to the tree · back to where the person came from · Statement · Pay */
function bkLtClickAction(action) {
  if (action === 'clear') { bkLtClearFind(); return; }
  if (action === 'act-on' || action === 'act-all') { BK.lt.all = action === 'act-all'; bkLtTreePaint(); return; }
  if (action === 'stepback' || action === 'stepnext') { bkLgStep(action === 'stepback' ? -1 : 1); return; }
  if (action === 'fold' || action === 'unfold') { bkLtFoldSet(action === 'fold'); return; }
  var simple = { back: bkLtBackPressed, backto: bkLtBackToTab, statement: bkLgStatement, pay: bkLtPayOpenParty };
  if (simple[action]) simple[action]();
}
/** keys in the tree's find box: Escape clears it, ArrowDown steps into the tree; true when the key was handled */
function bkLtKeySearch(event, element) {
  if (event.key === 'Escape' && BK.lt.tq) {
    event.preventDefault();
    BK.lt.tq = '';
    element.value = '';
    bkLtTreePaint();
    return true;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    var nestedNode = document.querySelector('#lt_tree .tn');
    if (nestedNode) bkLtFocus(nestedNode.getAttribute('data-tn'));
    return true;
  }
  return false;
}
/** ArrowLeft on a tree row: close it when open, else step out to the nearest row of a lower level */
function bkLtArrowLeft(id, element, expanded, at, all) {
  if (expanded === 'true') {
    bkLtSet(id, false);
    bkLtTreePaint(id);
    return;
  }
  var level = +element.getAttribute('aria-level');
  for (var up = at - 1; up >= 0; up--) {
    if (+all[up].getAttribute('aria-level') < level) {
      bkLtFocus(all[up].getAttribute('data-tn'));
      break;
    }
  }
}
/** the arrow keys on a tree row: ↑ ↓ move · → open / step in · ← close / step out (to the nearest row of a lower level) */
function bkLtArrow(key, element, all) {
  var at = all.indexOf(element),
    expanded = element.getAttribute('aria-expanded'),
    id = element.getAttribute('data-tn');
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    var neighbour = all[at + (key === 'ArrowDown' ? 1 : -1)];
    if (neighbour) bkLtFocus(neighbour.getAttribute('data-tn'));
  } else if (key === 'ArrowRight') {
    if (expanded === 'false') {
      bkLtSet(id, true);
      bkLtTreePaint(id);
    } else if (expanded === 'true' && all[at + 1]) bkLtFocus(all[at + 1].getAttribute('data-tn'));
  } else bkLtArrowLeft(id, element, expanded, at, all);
}
/** keys on a tree row: arrows move and fold, Home / End jump, Enter or Space opens; true when the key was handled */
function bkLtKeyTree(event, element) {
  var all = Array.prototype.slice.call(document.querySelectorAll('#lt_tree .tn'));
  if (['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].indexOf(event.key) >= 0) {
    event.preventDefault();
    bkLtArrow(event.key, element, all);
    return true;
  }
  if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    bkLtFocus(all[event.key === 'Home' ? 0 : all.length - 1].getAttribute('data-tn'));
    return true;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    element.click();
    return true;
  }
  return false;
}
/** the tree's width handle: drag it (pointer) to size the tree, the width is kept on this device when the drag ends */
function bkLtBindDrag(root) {
  var node = root.querySelector('#lt_rz'),
    drag = null;
  if (node) {
    node.addEventListener('pointerdown', function (event) {
      event.preventDefault();
      drag = { x: event.clientX, w: BK.lt.w };
      node.classList.add('drag');
      try {
        node.setPointerCapture(event.pointerId);
      } catch (failure) { bkQuiet('pointer-capture', failure); }
    });
    node.addEventListener('pointermove', function (ev) {
      if (drag) bkLtWidth(drag.w + (ev.clientX - drag.x), true);
    });
    var end = function () {
      if (!drag) return;
      drag = null;
      node.classList.remove('drag');
      bkLtPrefsSave();
    };
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  }
}
/** Escape while the tree is an overlay: close it and give the focus to its Unfold button; true when handled */
function bkLtKeyOverlay(event) {
  if (event.key !== 'Escape' || !BK.lt.over) return false;
  BK.lt.over = false;
  bkLtFoldPaint();
  var localNode = document.querySelector('[data-lt="unfold"]');
  if (localNode) localNode.focus();
  return true;
}
/** ArrowLeft / ArrowRight on the resize handle: narrow or widen the tree by 16 px */
function bkLtKeyResize(event) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  bkLtWidth(BK.lt.w + (event.key === 'ArrowRight' ? 16 : -16));
}
/** a key anywhere in the pane: the find box and tree rows first, then Escape closes the overlay, the resize handle's arrows widen or narrow the tree */
function bkLtKeyDown(event) {
  var element = event.target;
  if (element.id === 'lt_q' && bkLtKeySearch(event, element)) return;
  if (element.getAttribute && element.getAttribute('data-tn') && bkLtKeyTree(event, element)) return;
  if (bkLtKeyOverlay(event)) return;
  if (element.id === 'lt_rz') bkLtKeyResize(event);
}
/** the tree's three behaviours — click · keyboard · find box · fold · resize — bound ONCE on the pane that holds them */
function bkLtBind(root) {
  bkLtAskedByAddress(root);
  root.addEventListener('click', function (ev) {
    var element = ev.target.closest('[data-tn]'),
      nestedNode = ev.target.closest('[data-lt]');
    if (element && root.contains(element) && bkLtClickTree(ev, element)) return;
    if (nestedNode) bkLtClickAction(nestedNode.getAttribute('data-lt'));
  });
  root.addEventListener('input', function (ev) {
    if (ev.target.id === 'lt_q') {
      BK.lt.tq = ev.target.value;
      bkLtTreePaint();
    }
  });
  root.addEventListener('keydown', bkLtKeyDown);
  bkLtBindDrag(root);
}
function bkLtWidth(w, quiet) {
  BK.lt.w = Math.max(240, Math.min(520, Math.round(w)));
  var el = document.getElementById('bk_lt');
  if (el) el.style.setProperty('--lt-w', BK.lt.w + 'px');
  var node = document.getElementById('lt_rz');
  if (node) node.setAttribute('aria-valuenow', String(BK.lt.w));
  if (!quiet) bkLtPrefsSave();
}
function bkLtFoldPaint() {
  var el = document.getElementById('bk_lt');
  if (!el) return;
  el.classList.toggle('folded', bkLtFolded() && !!BK.lt.sel);
  if (BK.lt.api) BK.lt.api.refresh(); /* the title row's ☰ Ledgers appears / goes with the fold */
}
/** open a ledger as a press on it in the list does: a control account opens its folder too (also the title's switch box) */
function bkLtPickLedger(code) {
  if (BK_CTRL[code]) bkLtPickCtrl(code);
  else bkLtPick(code);
}
/** a control account: its folder opens (its parties appear) and its own ledger shows — total of the parties beside its closing */
function bkLtPickCtrl(code) {
  BK.lt.open['L:' + code] = true;
  BK.lt.open['B:people'] = true;
  bkLtPick(code);
}
