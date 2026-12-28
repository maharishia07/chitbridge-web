/* cap-books-ledgerpick.js — go from one ledger to another without the list: the ledger's title is a box (number or name), ‹ › to the neighbour, and the T-account's other side opens its ledger (the owner, 25 Dec 2026).
 * OWNS      bkPickAll (every ledger in the tree's order) · bkPickShown (what the box lists for the typed words) · bkPickMount (the box in the Ledgers title) · bkPickOtherHTML (the T's other side as a link)
 * CALLED BY its own watcher of the Ledgers head (bkPickWatch → bkPickMount) · cap-books-taccount.js bkTLineWords (bkPickOtherHTML) · tests/ledger-pick-1225.test.cjs
 * FLOW      the tree's own answer (BK.lt.model, BK.lt.bal) and its own search (bkLtLedgerHit) ──▶ a combobox (WAI-ARIA) ──▶ bkLtPickLedger, the tree's own way of opening a ledger; no read of its own, the chosen period and view stay
 * ⭐ Behind bookForm('ledgerpick'): off or missing, the page is as before. In the one-row head ('ledgerrow') the same box carries a party's statement: the parties of
 *   that side (cbPartyList), ‹ › between them, and no second picker; otherwise a party's statement keeps its own (cbPartyPickHtml).
 * CARD      14-accounting/books
 * ID        BKS032
 * OWNER     cb-accounting
 * RISK      ui (screen only; posts nothing)
 */
'use strict';

/** the box's state while it is open: the typed words, whether all ledgers are listed, the highlighted row */
var BK_PICK = { open: false, words: '', all: false, at: 0 };
/** the box last mounted: the list's own control rewrites the title when the lines arrive, and the next box takes over from it */
var BK_PICK_BOX = null;

/** is the part switched on for this device */
function bkPickOn() {
  return typeof bookForm === 'function' && (bookForm('ledgerpick') || bookForm('ledgerrow')); /* the one-row head types its ledger in this box */
}

/** the open statement of one party, where the box carries it (the one-row head); null = a ledger, or the statement keeps its own picker */
function bkPickParty() {
  var selection = BK.lt.sel;
  return selection && selection.party && typeof cbPartyList === 'function' && typeof bookForm === 'function' && bookForm('ledgerrow') ? selection : null;
}

/** one party of the list: the words the statement's own picker said, and what the server says is owed */
function bkPickPartyRowHTML(row, index) {
  var owed = Math.abs(Number(row.balance_minor) || 0);
  return '<div data-cbsid="CMP079-B03"' + bkPickMark() + ' role="option" id="lp-o-' + index + '" class="lp-row" data-testid="lp-party-' + esc(row.party_id) + '" data-party="' + esc(row.party_id) + '" aria-selected="' + (index === BK_PICK.at) + '"><span>' +
    esc(bkPartyLabel(row.party_id, row.name)) + '</span><span>' + (owed ? esc(bkMoney(owed, BK.duesCur)) : '') + '</span></div>';
}

/** the parties of the open one's side, the typed words narrowing them by number or name */
function bkPickPartyListHTML(selection) {
  var query = BK_PICK.words.trim().toLowerCase();
  var rows = cbPartyList(selection.party, selection.code).filter(function (row) { return !query || bkPartyLabel(row.party_id, row.name).toLowerCase().indexOf(query) >= 0; });
  if (!rows.length) return '<div class="lp-none" data-testid="lp-none">' + esc(txf('No ledger with “{q}”.', { q: BK_PICK.words.trim() })) + '</div>';
  return rows.map(bkPickPartyRowHTML).join('');
}

/** every ledger of the tree, in the order of the list on the left (a band's control accounts, then its groups) */
function bkPickAll() {
  var out = [];
  (BK.lt.model || []).forEach(function (band) {
    band.ctrl.forEach(function (entry) { out.push(entry); });
    band.groups.forEach(function (group) { group.accts.forEach(function (entry) { out.push(entry); }); });
  });
  return out;
}

/** a ledger as the box names it: its number and the tree's short name */
function bkPickName(entry) {
  var name = String(entry.short || bkShort(null, entry.name)); /* the tree's short name may already start with the number */
  return name.indexOf(entry.code + ' ') === 0 ? name : entry.code + ' ' + name;
}

/** what the box lists: the matches of the typed words; with none typed the ledgers with activity, then the rest behind "All N ledgers" */
function bkPickShown(words) {
  var all = bkPickAll(), query = String(words || '').trim().toLowerCase();
  if (query) {
    var matches = bkLtHit(query);
    var rank = function (entry) { return String(entry.code) === query ? 0 : bkLtMoved(entry.code) ? 1 : 2; }; /* the exact number, then ledgers with entries, then the rest; each in list order */
    var found = all.filter(function (entry) { return bkLtLedgerHit(entry, query, matches); }).sort(function (left, right) { return rank(left) - rank(right); });
    return { total: all.length, found: found, active: [] };
  }
  return { total: all.length, found: null, active: all.filter(function (entry) { return bkLtActive(entry.code); }) };
}

/** the ledger before and after this one among those with activity (null at an end) */
function bkPickNeighbours(code) {
  var list = bkPickShown('').active;
  var at = list.map(function (entry) { return String(entry.code); }).indexOf(String(code));
  return { before: at > 0 ? list[at - 1] : null, after: at >= 0 && at < list.length - 1 ? list[at + 1] : null };
}

/** where the box is mounted, for the controls' marks (the page's own helper; '' outside the page) */
function bkPickMark() {
  return typeof bkMountAttribute === 'function' ? bkMountAttribute('CMP079') : '';
}

/** 'no entries' beside a ledger that did not move in the period (the tree's own answer, no new read) */
function bkPickQuietHTML(entry) {
  return bkLtMoved(entry.code) ? '' : ' <small class="lp-quiet">' + esc(tx('no entries')) + '</small>';
}

/** one row of the list: number, name, the balance the tree shows */
function bkPickRowHTML(entry, index) {
  var balance = bkLtBal(entry.code).replace(/ data-testid="[^"]*"/, ''); /* the tree keeps the one bal-<code> */
  return '<div data-cbsid="CMP079-B03"' + bkPickMark() + ' role="option" id="lp-o-' + index + '" class="lp-row" data-testid="lp-opt-' + esc(entry.code) + '" data-code="' + esc(entry.code) + '" aria-selected="' + (index === BK_PICK.at) + '"><span>' + esc(bkPickName(entry)) + bkPickQuietHTML(entry) + '</span>' + balance + '</div>';
}

/** a headed block of rows */
function bkPickGroupHTML(heading, entries, from) {
  if (!entries.length) return '';
  var rows = entries.map(function (entry, index) { return bkPickRowHTML(entry, from + index); }).join('');
  return '<div role="group" aria-label="' + esc(heading) + '"><div class="lp-head" aria-hidden="true">' + esc(heading) + '</div>' + rows + '</div>';
}

/** the list for typed words: the matches, or the words that found nothing */
function bkPickFoundHTML(found) {
  if (found.length) return bkPickGroupHTML(tx('Ledgers'), found, 0);
  return '<div class="lp-none" data-testid="lp-none">' + esc(txf('No ledger with “{q}”.', { q: BK_PICK.words.trim() })) + '</div>';
}

/** the list's inside for the current words */
function bkPickListHTML() {
  var party = bkPickParty();
  if (party) return bkPickPartyListHTML(party);
  var shown = bkPickShown(BK_PICK.words);
  if (shown.found) return bkPickFoundHTML(shown.found);
  var everyLabel = txf('All {n} ledgers', { n: shown.total }), at = shown.active.length;
  var html = bkPickGroupHTML(tx('Ledgers with activity'), shown.active, 0);
  if (BK_PICK.all) return html + bkPickGroupHTML(everyLabel, bkPickAll(), at);
  return html + '<div data-cbsid="CMP079-B04"' + bkPickMark() + ' role="option" id="lp-o-' + at + '" class="lp-row lp-all" data-all="1" data-testid="lp-all" aria-selected="' + (at === BK_PICK.at) + '">' + esc(everyLabel) + '</div>';
}

/** tell the box which row is highlighted */
function bkPickHighlight(box, list) {
  var rows = list.querySelectorAll('[role="option"]');
  if (BK_PICK.at >= rows.length) BK_PICK.at = Math.max(0, rows.length - 1);
  var row = rows[BK_PICK.at];
  if (!row) { box.removeAttribute('aria-activedescendant'); return; }
  row.setAttribute('aria-selected', 'true');
  box.setAttribute('aria-activedescendant', row.id);
  row.scrollIntoView({ block: 'nearest' });
}

/** the list hangs at the box's lower edge, over the row below, at least as wide as the box */
function bkPickPlace(box, list) {
  if (!list.style) return;
  list.style.top = box.offsetTop + box.offsetHeight + 'px';
  list.style.insetInlineStart = box.offsetLeft + 'px';
  list.style.minWidth = box.offsetWidth + 'px';
}

/** draw the list, or take it away */
function bkPickPaint(box, list) {
  list.hidden = !BK_PICK.open;
  box.setAttribute('aria-expanded', String(BK_PICK.open));
  list.innerHTML = BK_PICK.open ? bkPickListHTML() : '';
  if (BK_PICK.open) bkPickPlace(box, list);
  bkPickHighlight(box, list);
}

/** nothing typed, nothing open */
function bkPickReset() {
  BK_PICK = { open: false, words: '', all: false, at: 0 };
}

/** close the list and put the open ledger's own name back */
function bkPickClose(box, list) {
  bkPickReset();
  box.value = box.getAttribute('data-name');
  bkPickPaint(box, list);
}

/** open what was taken (open = the page's own opener), and leave the keyboard on the box */
function bkPickOpen(open) {
  bkPickReset();
  if (BK_PICK_BOX) { BK_PICK_BOX.value = BK_PICK_BOX.getAttribute('data-name'); BK_PICK_BOX.bkHeld = true; }
  open();
  setTimeout(function () { var box = document.getElementById('lp_q'); if (!box) return; box.focus(); if (box.value === box.getAttribute('data-name')) box.select(); }, 0); /* letters already typed are not selected away */
}

/** open a ledger the way the list on the left does */
function bkPickLedger(code) {
  bkPickOpen(function () { bkLtPickLedger(String(code)); });
}

/** open another party's statement, under the same control account */
function bkPickPartyOpen(partyId) {
  var control = BK.lt.sel.code;
  bkPickOpen(function () { bkLtPickParty(partyId, control); });
}

/** what a box taken away by a redraw held: its typed words and its open list; null when the keyboard was not in it */
function bkPickKept(was) {
  if (!was || was.isConnected || !was.bkHeld) return null;
  var typed = was.value === was.getAttribute('data-name') ? '' : was.value;
  return { typed: typed, words: BK_PICK.words, open: BK_PICK.open, all: BK_PICK.all, at: BK_PICK.at };
}

/** give the new box the keyboard: with the words typed before, else with the name selected so typing replaces it */
function bkPickRestore(box, list, kept) {
  box.focus();
  if (!kept.typed) box.select();
  else box.value = kept.typed;
  BK_PICK = { open: kept.open, words: kept.words, all: kept.all, at: kept.at };
  bkPickPaint(box, list);
}

/** the box lost the keyboard: told apart from a box a redraw took away, which keeps what it held for the next one */
function bkPickLeft(box, list) {
  setTimeout(function () {
    if (!box.isConnected || document.activeElement === box) return;
    box.bkHeld = false;
    if (BK_PICK.open) bkPickClose(box, list);
  }, 0);
}

/** take a row of the list: a ledger opens, "All N ledgers" lists them */
function bkPickTake(box, list, row) {
  if (!row) return;
  if (row.getAttribute('data-party')) { bkPickPartyOpen(row.getAttribute('data-party')); return; }
  if (!row.getAttribute('data-all')) { bkPickLedger(row.getAttribute('data-code')); return; }
  BK_PICK.all = true;
  bkPickPaint(box, list);
}

/** move the highlight; a closed list opens first */
function bkPickMove(box, list, step) {
  if (BK_PICK.open) BK_PICK.at = Math.max(0, BK_PICK.at + step);
  else BK_PICK.open = true;
  bkPickPaint(box, list);
}

/** the combobox keys: arrows move, Enter takes the highlighted row (the first match), Escape closes */
function bkPickKey(event, box, list) {
  var key = event.key;
  if (key === 'ArrowDown' || key === 'ArrowUp') bkPickMove(box, list, key === 'ArrowDown' ? 1 : -1);
  else if (key === 'Enter' && BK_PICK.open) bkPickTake(box, list, list.querySelectorAll('[role="option"]')[BK_PICK.at]);
  else if (key === 'Escape' && BK_PICK.open) bkPickClose(box, list);
  else return;
  event.preventDefault();
  event.stopPropagation();
}

/** the box's own events */
function bkPickWire(box, list) {
  box.addEventListener('click', function () { BK_PICK.open = true; box.select(); bkPickPaint(box, list); });
  box.addEventListener('input', function () { BK_PICK.open = true; BK_PICK.words = box.value; BK_PICK.at = 0; bkPickPaint(box, list); });
  box.addEventListener('keydown', function (event) { bkPickKey(event, box, list); });
  box.addEventListener('focus', function () { box.bkHeld = true; });
  box.addEventListener('blur', function () { bkPickLeft(box, list); });
  list.addEventListener('mousedown', function (event) { event.preventDefault(); }); /* the box keeps the keyboard, so a press on a row is not lost to blur */
  list.addEventListener('click', function (event) { bkPickTake(box, list, event.target.closest('[role="option"]')); });
}

/** ‹ or ›: the neighbour ledger, named for the ear and in the tooltip so it is not taken for the period's arrows */
function bkPickArrow(testId, glyph, word, entry) {
  var button = document.createElement('button');
  var label = entry ? tx(word) + ': ' + bkPickName(entry) : tx(word);
  button.type = 'button';
  button.setAttribute('data-cbsid', testId === 'lp-prev' ? 'CMP079-B01' : 'CMP079-B02');
  button.className = 'cbl-tbtn cbl-ico lp-step';
  button.setAttribute('data-testid', testId);
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = glyph;
  button.disabled = !entry;
  if (entry) button.addEventListener('click', function () { bkPickLedger(entry.code); });
  return button;
}

/** ‹ or › between the parties of one side, in the box's own order; shown in the one-row head, where a ledger's arrows are not */
function bkPickPartyArrow(step, row) {
  var button = document.createElement('button');
  var label = tx(step < 0 ? 'Earlier' : 'Later') + (row ? ': ' + bkPartyLabel(row.party_id, row.name) : '');
  button.type = 'button';
  button.setAttribute('data-cbsid', step < 0 ? 'CMP042-B29' : 'CMP042-B30');
  button.className = 'cbl-tbtn cbl-ico lp-pstep';
  button.setAttribute('data-testid', step < 0 ? 'cb_party_pick-prev' : 'cb_party_pick-next');
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = step < 0 ? '‹' : '›';
  button.disabled = !row;
  if (row) button.addEventListener('click', function () { bkPickPartyOpen(row.party_id); });
  return button;
}

/** the two arrows of a party's statement */
function bkPickPartyArrows(selection) {
  var rows = cbPartyList(selection.party, selection.code);
  var at = rows.map(function (row) { return row.party_id; }).indexOf(selection.party);
  return [bkPickPartyArrow(-1, at > 0 ? rows[at - 1] : null), bkPickPartyArrow(1, at >= 0 && at < rows.length - 1 ? rows[at + 1] : null)];
}

/** the box that holds the open ledger's name; the same name stands beside it for a screen reader, so the heading it sits in is never without words */
function bkPickBoxHTML(name, label) {
  return '<input data-cbsid="CMP079-B05"' + bkPickMark() + ' id="lp_q" data-testid="lp-box" class="lp-box" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="lp_list" autocomplete="off" spellcheck="false" aria-label="' +
    esc(label || tx('Ledger: number or name')) + '" value="' + esc(name) + '" title="' + esc(name) + '" data-name="' + esc(name) + '"><span class="sr-only">' + esc(name) + '</span>';
}

/** the (hidden) list under the box */
function bkPickListBoxHTML() {
  return '<div data-cbsid="CMP079"' + bkPickMark() + ' id="lp_list" class="lp-list" role="listbox" aria-label="' + esc(tx('Ledgers')) + '" data-testid="lp-list" hidden></div>';
}

/** put the box in the Ledgers title, where the ledger's (or the party's) name stood */
function bkPickMount(heading) {
  var selection = BK.lt.sel;
  if (!bkPickOn() || !selection) return;
  var party = bkPickParty();
  if (party) return bkPickStand(heading, bkPickBoxHTML(bkLtTitle(), tx('Find a customer')), bkPickPartyArrows(party));
  if (selection.party) return;
  var entry = bkLtAcct(selection.code);
  if (!entry) return;
  var around = bkPickNeighbours(entry.code);
  bkPickStand(heading, bkPickBoxHTML(bkPickName(entry)), [bkPickArrow('lp-prev', '‹', 'Previous ledger', around.before), bkPickArrow('lp-next', '›', 'Next ledger', around.after)]);
}

/** the box between its two arrows, its list under the title, and what the box before it held */
function bkPickStand(heading, boxHtml, arrows) {
  var title = heading.parentNode, kept = bkPickKept(BK_PICK_BOX);
  heading.innerHTML = boxHtml;
  var box = heading.firstChild;
  heading.insertBefore(arrows[0], box);
  heading.appendChild(arrows[1]);
  title.querySelectorAll('#lp_list').forEach(function (old) { old.remove(); });
  title.insertAdjacentHTML('beforeend', bkPickListBoxHTML());
  var list = title.lastElementChild;
  bkPickReset();
  bkPickWire(box, list);
  BK_PICK_BOX = box;
  if (kept) bkPickRestore(box, list, kept);
}

/** the period's two arrows stand beside the period button and say what they step: only the ledger's arrows stand beside the box */
function bkPickStepper(page) {
  var period = page.querySelector('.cbl-title [data-cbl-pop="period"]');
  var fresh = page.querySelectorAll('.cbl-slot [data-lt^="step"]');
  if (!period || !fresh.length) return;
  page.querySelectorAll('[data-lp-moved]').forEach(function (old) { old.remove(); });
  var anchor = period.closest('.cbl-anchor') || period;
  Array.prototype.slice.call(fresh).reverse().forEach(function (button) {
    var label = tx(button.getAttribute('data-lt') === 'stepback' ? 'Earlier period' : 'Later period');
    button.setAttribute('data-lp-moved', '1');
    button.setAttribute('aria-label', label);
    button.title = label;
    anchor.after(button);
  });
}

/** the Ledgers head is redrawn by the list's own control: each time its title stands without the box, mount it */
function bkPickWatch() {
  var seen = function () {
    var page = document.getElementById('bk_lt');
    if (!page) { BK_PICK_BOX = null; return; } /* carried over only while the Ledgers page stands */
    var heading = page.querySelector('.cbl-title h1');
    if (heading && !heading.querySelector('#lp_q')) bkPickMount(heading);
    bkPickStepper(page);
  };
  new MutationObserver(seen).observe(document.body, { childList: true, subtree: true });
}
if (typeof document !== 'undefined' && document.body && typeof MutationObserver === 'function' && bkPickOn()) bkPickWatch();

/** the T-account's other side as a press that opens that ledger; '' when the part is off or the line carries no ledger of the list */
function bkPickOtherHTML(line, words) {
  var code = line && line.other && line.other.code;
  if (!words || code == null || !bkPickOn() || !bkLtAcct(String(code))) return '';
  return '<a data-cbsid="SCR013-B03" href="#" role="button" class="lp-go" data-testid="tac-ledger" data-code="' + esc(code) + '" onclick="event.stopPropagation();bkPickLedger(this.dataset.code);return false">' + esc(words) + '</a>';
}

/** the box's own style, only under html.bf-ledgerpick's marks (its elements exist only when the part is on) */
var BK_PICK_CSS = 'html.bf-ledgerpick #bk_lt .cbl-title{position:relative}html.bf-ledgerpick #bk_lt .cbl-title h1{display:flex;align-items:center;gap:4px;overflow:visible}' +
  '.lp-box{flex:0 1 30ch;min-width:0;font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:2px 8px;text-overflow:ellipsis}.lp-step,.lp-pstep{flex:0 0 auto}.lp-step:disabled,.lp-pstep:disabled{opacity:.35}' +
  '.lp-list{position:absolute;width:min(440px,calc(100% - 16px));max-height:60vh;overflow:auto;z-index:40;background:var(--card);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow-toast,none);font-size:14px}' +
  '.lp-list[hidden]{display:none}#bk_lt #lg_out.lg-tview > .cbl-title > .lp-list:not([hidden]){display:block}#bk_lt #lg_out.lg-tview,#bk_lt #lg_out.lg-tview > .cbl-title{overflow:visible}' +
  '.lp-head{padding:6px 12px 2px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--grey)}.lp-row{display:flex;justify-content:space-between;gap:12px;padding:6px 12px;cursor:pointer;min-height:32px;align-items:center}' +
  '.lp-row[aria-selected="true"],.lp-row:hover{background:color-mix(in srgb,var(--accent) 14%,transparent)}.lp-all{border-top:1px solid var(--line);font-weight:600}.lp-none{padding:10px 12px;color:var(--grey)}.lp-quiet{color:var(--grey);font-size:12px}.lp-go{color:var(--blue);text-decoration:none}.lp-go:hover{text-decoration:underline}@media print{.lp-go{color:inherit}}';
if (typeof document !== 'undefined' && document.head && bkPickOn() && !document.getElementById('lp_css')) {
  var bkPickStyle = document.createElement('style');
  bkPickStyle.id = 'lp_css';
  bkPickStyle.textContent = BK_PICK_CSS;
  document.head.appendChild(bkPickStyle);
}
