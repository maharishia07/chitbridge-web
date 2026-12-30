/* cap-books-taccount.js — any ledger as a T-account (the auditor's "T table", 23 Dec 2026): debit lines on the left, credit lines on the right, the balance carried down and brought down.
 * ID        BKS030
 * OWNER     cb-accounting
 * RISK      none (display only: every figure is the server's; nothing is posted, no route is added)
 * CARD      14-accounting/books
 * OWNS      bkTSplit (a ledger read split into its two sides, pure) · bkTHTML (the T: each side's rows in their own scroll box, the foot frozen under it) · bkTPaint (the first page, then more as either side is scrolled) · bkTPair (a contra: the entry's other account beside it) · bkSwitchHTML (the one row-of-words switch) · bkTShow / bkTView (the Ledgers switch)
 * CALLED BY cap-books.js bkLgHeadSlot (the switch) and bkLtOpen (the host); cap-daybook-view.js (the same switch row); loaded by accounts-start.js
 * FLOW      switch to T-account → CBPageMore (page-more.js, the one pager) reads GET /ledger/:account a page at a time (limit + after, the SAME read the Statement makes) → bkTSplit → bkTHTML; scrolling either side near its end reads the next page; a line opens its entry (openChitSheet); a contra line offers "Show the other side"
 * ⭐ AT SCALE (booksfix2-1224, AUDITOR-ASKS A16: "total line should be frozen ... assume 1000 entries ... in both the sides"): the rows of each side scroll in their own box; c/d, Total and b/d stand under it and never move.
 *   The frozen figures are whole from the FIRST page: the read carries the range's own Dr and Cr sums (`totals`), its opening and its closing, so no total waits for the last page.
 * ⭐ NOTHING IS RECOMPUTED: b/d is the read's opening_minor, c/d its closing_minor, each line its own dr_minor / cr_minor. The ONLY sums are the two side totals (CBMoney.sumMinor over the server's figures); when they differ the T says so in words
 *   and shows no made-up balancing figure. Once every page is read, the lines held are added and COMPARED with the carried sums (two carried totals, never a second calculation): a difference is said in words.
 */
'use strict';
var BK_T_KEY = 'cb.lg.viewas';
/** the lines of one side, each with its own figure: only the sign of the server's figure picks the side */
function bkTSideLines(lines, key) {
  return lines.filter(function (line) { return Number(line[key]) > 0; }).map(function (line) { return { line: line, minor: Number(line[key]) }; }); /* sum-ok: only the sign of the server's figure picks the side, nothing is added */
}
/** which side a signed balance stands on, and its size */
function bkTBalance(signed) {
  return { side: signed >= 0 ? 'debit' : 'credit', minor: Math.abs(signed) }; /* sum-ok: only the sign of the server's figure picks the side, nothing is added */
}
/** the two sides of a ledger read: { debit: [{ line, minor }], credit: [...], opening: { side, minor }, closing: { side, minor }, totals: { debit, credit }, balanced, whole, linesAgree }; a debit is never on the right.
 *  A paged read carries the range's own sums (`totals`): the side totals come from them, so they are whole before the last page; `whole` = every page is held, and only then are the held lines compared with the carried sums (linesAgree). */
function bkTSplit(read, currency) {
  var money = window.CBMoney, reply = read || {}, lines = reply.lines || [], carried = reply.totals,
    debit = bkTSideLines(lines, 'dr_minor'), credit = bkTSideLines(lines, 'cr_minor'),
    open = bkTBalance(Number(reply.opening_minor || 0)), close = bkTBalance(Number(reply.closing_minor || 0));
  var carriedDown = { side: close.side === 'debit' ? 'credit' : 'debit', minor: close.minor }; /* c/d sits on the LIGHTER side, opposite the balance's own */
  var pick = function (item) { return item.minor; };
  var held = { debit: money.sumMinor(debit, currency, pick), credit: money.sumMinor(credit, currency, pick) }; /* sum-ok: the lines held, added once to stand beside the read's own sums */
  var range = carried ? { debit: Number(carried.dr_minor), credit: Number(carried.cr_minor) } : held, whole = !reply.next;
  var totals = { debit: bkTSideTotal(range, [open, carriedDown], 'debit', currency), credit: bkTSideTotal(range, [open, carriedDown], 'credit', currency) };
  var same = function (side) { return money.compareMinor(held[side], range[side], currency) === 0; };
  return { debit: debit, credit: credit, opening: open, closing: close, carriedDown: carriedDown, totals: totals, balanced: money.compareMinor(totals.debit, totals.credit, currency) === 0, whole: whole, linesAgree: !carried || !whole || (same('debit') && same('credit')) };
}
/** the Total of one side of the T: the range's sum for that side plus the balances that stand on it (b/d, c/d), each one the server's own figure */
function bkTSideTotal(range, balances, side, currency) {
  var parts = [{ minor: range[side] }].concat(balances.filter(function (balance) { return balance.side === side && balance.minor; }));
  return window.CBMoney.sumMinor(parts, currency, function (item) { return item.minor; }); /* sum-ok: the side total of the T, the one sum here; the range's sum, b/d and c/d are the server's own figures */
}
/** one line of a side: date, the other account (the ledger's own Details words) with its entry number and its reversal link, the amount; a press opens the entry */
function bkTLineHTML(item, index, side, mark) {
  var line = item.line, number = line.entry_no || line.ref || '';
  var press = ' style="cursor:pointer" role="button" tabindex="0" data-key="' + esc(line.entry_id || number) + '" data-chit="' + esc(line.source_chit_id || '') + '" onclick="bkTPress(this)" onkeydown="bkTKey(event,this)"';
  return '<div class="tac-row' + (mark && mark === line.entry_id ? ' hit' : '') + '"' + press + ' data-no="' + esc(number) + '" data-testid="tac-' + side + '-' + index + '"><span class="tac-d">' + esc(bkDate(line.date)) + '</span><span class="tac-w">' + bkTLineWords(item, number, 'tac-rev-' + side + '-' + index) + '</span><b class="num">' + esc(item.amount) + '</b></div>';
}
/** ACC-554: every line opens: its chit, else its entry in place, as the Statement shows it */
function bkTPress(row) {
  if (row.dataset.chit) openChitSheet(row.dataset.chit);
  else bkTOpen(row);
}
/** Enter or Space on a line is its press (not on a link inside it); Escape closes the entry opened under it */
function bkTKey(event, row) {
  if (event.key === 'Escape') { bkTClose(row); return; }
  if (event.target !== row || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  row.click();
}
/** close the entry opened under a line; false when none is open there */
function bkTClose(row) {
  var shown = row.nextElementSibling;
  if (!shown || !shown.classList.contains('tac-open')) return false;
  shown.remove();
  row.setAttribute('aria-expanded', 'false');
  return true;
}
/** the T's own host of a row (it holds the ledger read drawn there) and that row's line */
function bkTLineAt(row) {
  var host = row.parentNode;
  while (host && !host.__tReply) host = host.parentNode;
  var reply = (host && host.__tReply) || { lines: [] }, key = row.getAttribute('data-key');
  var line = reply.lines.filter(function (one) { return (one.entry_id || one.entry_no || one.ref) === key; })[0];
  return line && { line: line, currency: reply.currency };
}
/** ACC-554: a line with no chit opens its entry under itself (the Statement's own journal read and renderer, bkLgJournal / bkLgNext); a second press closes it; the line's own links go where they say */
async function bkTOpen(row) {
  var at = window.event;
  if (at && at.target && at.target.closest && at.target.closest('a')) return;
  var found = !bkTClose(row) && bkTLineAt(row);
  if (!found) return;
  var box = row.parentNode.insertBefore(document.createElement('div'), row.nextSibling);
  box.className = 'tac-open';
  box.setAttribute('data-testid', 'tac-open');
  box.textContent = tx('Reading the entries…');
  row.setAttribute('aria-expanded', 'true');
  found.line._ix = row.getAttribute('data-testid');
  await bkLgJournal(found.line);
  box.innerHTML = bkLgNext(found.line, found.currency);
}
/** the marks of a line, in either form of the T: the contra offer and the reversal link (the page's one renderer, bkRevLinkHTML) */
function bkTMarksHTML(item, revId) {
  var reversal = typeof bkRevLinkHTML === 'function' ? bkRevLinkHTML(item.line, { near: item.near, go: 'bkTGoto', box: revId, chip: true }) : '';
  return bkTContraHTML(item.line) + reversal;
}
/** the words of a line: the other account (the ledger's own Details words), the entry number and the line's marks */
function bkTLineWords(item, number, revId) {
  var line = item.line;
  var other = bkLgOtherWords(line), press = typeof bkPickOtherHTML === 'function' ? bkPickOtherHTML(line, other) : ''; /* the other side's name opens its ledger (ledgerpick) */
  return (press || esc(other || bkEntryHeadWord(line))) + (number ? ' <small class="mono">' + esc(number) + '</small>' : '') + bkTMarksHTML(item, revId);
}
/** a line between two bank or cash accounts is a contra: it offers the other side beside it (a split has no single other account, so none is offered) */
function bkTContraHTML(line) {
  var other = line.other;
  if (!other || other.code == null || !BK_CASHBANK.test(String(other.code)) || !BK_CASHBANK.test(String((BK.lt.sel || {}).code || ''))) return '';
  return ' <span class="cbl-chip">' + esc(tx('contra')) + '</span> <a data-cbsid="SCR013-B01" href="#" role="button" class="tac-go" data-testid="tac-other" onclick="event.stopPropagation();bkTPair(\'' + escJs(other.code) + '\',\'' + escJs(line.entry_id) + '\');return false">' + esc(tx('Show the other side')) + '</a>';
}
/** a carried row (Balance b/d or c/d): the day, the words, the server's figure */
function bkTCarryHTML(testId, day, words, amount, carry) {
  return '<div class="tac-row' + (carry ? ' tac-carry' : '') + '" data-testid="' + testId + '"><span class="tac-d">' + esc(window.CBLedgerT && window.CBLedgerT.on() ? window.CBLedgerT.day(day) : bkDate(day)) + '</span><span class="tac-w">' + (carry ? '<i>' + esc(tx(words)) + '</i>' : '<b>' + esc(tx(words)) + '</b>') + '</span><b class="num">' + esc(amount) + '</b></div>';
}
/** the rows of one side that scroll: the balance brought down first, then every line held */
function bkTRowsHTML(reply, split, side, currency, mark) {
  if (window.CBLedgerT && window.CBLedgerT.on()) return window.CBLedgerT.rows(reply, split, side, currency, mark);
  var show = function (minor) { return bkMoney(minor, currency); }, near = reply.lines || [];
  var head = split.opening.side === side && split.opening.minor ? bkTCarryHTML('tac-bd-' + side, reply.from, 'Balance b/d (opening balance)', show(split.opening.minor), false) : '';
  return head + split[side].map(function (item, index) { return bkTLineHTML({ line: item.line, amount: show(item.minor), near: near }, index, side, mark); }).join('');
}
/** an empty row of the foot: it keeps the two Totals on one line when only the other side carries c/d or b/d (hidden where the sides stack) */
var BK_T_BLANK = '<div class="tac-row tac-blank" aria-hidden="true">&nbsp;</div>';
/** the frozen foot of one side, never scrolled: c/d (on the lighter side), the Total under its rule, the balance brought down under the double rule */
function bkTFootHTML(reply, split, side, currency) {
  var show = function (minor) { return window.CBLedgerT && window.CBLedgerT.on() ? window.CBLedgerT.money(minor, currency) : bkMoney(minor, currency); }, any = split.carriedDown.minor > 0;
  var carried = split.carriedDown.side === side && any ? bkTCarryHTML('tac-cd-' + side, reply.to, 'Balance c/d (closing balance)', show(split.carriedDown.minor), true) : any ? BK_T_BLANK : '';
  if (window.CBLedgerT && window.CBLedgerT.on()) return '<div class="tac-foot" data-testid="tac-foot-' + side + '">' + carried + '<div class="tac-tot" data-testid="tac-total-' + side + '"><span>' + esc(tx('Total')) + '</span><b class="num">' + esc(show(split.totals[side])) + '</b></div></div>'; /* no b/d line under the Total here: the opening is counted inside its side's total and is that side's first line (cb-accounting) */
  var under = split.closing.side === side && any ? bkTCarryHTML('tac-bd2-' + side, reply.to, 'Balance b/d (next period’s opening)', show(split.closing.minor), false) : any ? BK_T_BLANK : '';
  return '<div class="tac-foot" data-testid="tac-foot-' + side + '">' + carried + '<div class="tac-tot" data-testid="tac-total-' + side + '"><span>' + esc(tx('Total')) + '</span><b class="num">' + esc(show(split.totals[side])) + '</b></div>' + under + '</div>';
}
/** the words under the T when its figures do not agree: the two sides, or (every page read) the lines held against the read's own sums; '' when all agree */
function bkTNotesHTML(split, currency) {
  var show = function (minor) { return bkMoney(minor, currency); }, out = '';
  if (!split.balanced) out += '<div class="tac-bad pe-bad" data-testid="tac-mismatch">' + esc(txf('The two sides do not agree: debit {dr}, credit {cr}. The books are not changed; tell your accountant.', { dr: show(split.totals.debit), cr: show(split.totals.credit) })) + '</div>';
  if (!split.linesAgree) out += '<div class="tac-bad pe-bad" data-testid="tac-lines-differ">' + esc(tx('The lines shown do not add up to the totals. The books are not changed; tell your accountant.')) + '</div>';
  return out;
}
/** how much of the ledger is on the page: "200 of 1,000 entries. Scroll either side for more." until every page is read, then "All 1,000 entries" */
function bkTCountHTML(reply, split) {
  var seen = {}, count = function (n) { return window.CBLocale && CBLocale.number ? CBLocale.number(n) : String(n); };
  (reply.lines || []).forEach(function (line) { seen[line.entry_id || line.entry_no] = 1; });
  var read = Object.keys(seen).length, total = Math.max(Number(reply.total) || 0, read);
  return esc(split.whole ? txn('{count} entry', 'All {count} entries', read) : txf('{read} of {total} entries. Scroll either side for more.', { read: count(read), total: count(total) }));
}
/** the T for one split: the account's name over the two sides (rows that scroll, a foot that does not), then how much is read; a mismatch is said in words, never balanced with a made-up figure */
function bkTHTML(reply, split, currency, testId, mark) {
  var side = function (name, word) {
    return '<div class="tac-side"><div class="tac-cap">' + esc(tx(word)) + '</div><div class="tac-rows" tabindex="0" role="group" aria-label="' + esc(tx(word)) + '" data-side="' + name + '" data-testid="tac-rows-' + name + '">' + bkTRowsHTML(reply, split, name, currency, mark) + '</div>' + bkTFootHTML(reply, split, name, currency) + '</div>';
  };
  var account = reply.account || {}, moneyLedger = BK_CASHBANK.test(String(account.code || '')); /* ACC-555: "money in / money out" is true of a cash or bank ledger only */
  return '<div class="tac" data-testid="' + testId + '"><div class="tac-head"><span>' + esc(tx('Dr')) + '</span><b>' + esc((account.code || '') + ' ' + (account.name || '')) + '</b><span>' + esc(tx('Cr')) + '</span></div><div class="tac-sides">' + side('debit', moneyLedger ? 'Debit · money in' : 'Debit') + side('credit', moneyLedger ? 'Credit · money out' : 'Credit') + '</div>' +
    '<div class="tac-count" role="status" data-testid="tac-count">' + bkTCountHTML(reply, split) + '</div><div class="tac-notes">' + bkTNotesHTML(split, currency) + '</div></div>';
}
/** one page of the ledger for the T's pager: the lines (each keyed by its page and place), whether more follow and the cursor; the first answer keeps the account, the opening, the closing and the range's sums */
function bkTFetch(state, page, next) {
  return api('booksLedger', { params: { account: state.code }, query: Object.assign({ limit: BK_PAGE }, state.range, next ? { after: next } : {}, window.CBLedgerT ? window.CBLedgerT.query() : {}) }).then(function (reply) {
    var lines = reply.lines || [];
    lines.forEach(function (line, index) { line._tk = page + ':' + index; });
    if (!state.reply) state.reply = Object.assign({}, reply, { from: state.range.from, to: state.range.to, lines: [] });
    state.reply.next = reply.next || null;
    return { rows: lines, more: !!reply.next, next: reply.next || null };
  }, function (failure) { state.failure = failure; state.said = bkErr(failure); throw failure; }); /* the words of a refused read are made here; bkTPaint (first page) and bkTMore (a later page) put them on the screen */
}
/** put the pager's lines on the T: the first time the whole T, after that only the two row boxes (each keeps its scroll place), the count and the notes; the frozen foot is the first read's and does not move */
function bkTDraw(state) {
  var reply = state.reply, host = state.host;
  reply.lines = state.pager.rows();
  var split = bkTSplit(reply, reply.currency), boxes = host.querySelectorAll('.tac-rows');
  host.__tReply = reply;
  if (boxes.length !== 2) { host.innerHTML = bkTHTML(reply, split, reply.currency, state.testId, state.mark); bkTFit(state); bkTWatch(state); return; }
  Array.prototype.forEach.call(boxes, function (box) { CBPageMore.keepScroll(box, function () { box.innerHTML = bkTRowsHTML(reply, split, box.getAttribute('data-side'), reply.currency, state.mark); }); });
  host.querySelector('.tac-count').innerHTML = bkTCountHTML(reply, split);
  host.querySelector('.tac-notes').innerHTML = bkTNotesHTML(split, reply.currency);
}
var BK_T_MIN_ROWS = 160, BK_T_STACKED = '(max-width:620px)'; /* the least height of a side's rows, in pixels · the width under which the sides stack (the stylesheet's own break) */
/** size the two row boxes to the window, so the frozen foot of BOTH sides is on screen without scrolling the page (stacked sides keep the stylesheet's height) */
function bkTFit(state) {
  var host = state.host, boxes = host.querySelectorAll('.tac-rows'), foot = host.querySelector('.tac-foot'), count = host.querySelector('.tac-count');
  if (boxes.length !== 2 || !foot || !count || (window.matchMedia && window.matchMedia(BK_T_STACKED).matches)) return;
  var room = window.innerHeight - boxes[0].getBoundingClientRect().top - foot.offsetHeight - count.offsetHeight - 12; /* sum-ok: pixels of the window, not money */
  Array.prototype.forEach.call(boxes, function (box) { box.style.maxHeight = Math.max(BK_T_MIN_ROWS, Math.floor(room)) + 'px'; });
}
/** scrolling either side to within a screen of its end reads the next page (the pager's own rule, CBPageMore.nearEnd) */
function bkTWatch(state) {
  Array.prototype.forEach.call(state.host.querySelectorAll('.tac-rows'), function (box) {
    box.addEventListener('scroll', function () { if (CBPageMore.nearEnd(box)) bkTMore(state); }, { passive: true });
  });
}
/** the longer side has less than a screen of rows below the reader (so no scroll can ask for the next page yet) */
function bkTShort(state) {
  var room = 0, tall = 0;
  Array.prototype.forEach.call(state.host.querySelectorAll('.tac-rows'), function (box) { room = Math.max(room, box.scrollHeight - box.scrollTop - box.clientHeight); tall = Math.max(tall, box.clientHeight); }); /* sum-ok: pixels of a scroll box, not money */
  return room <= tall;
}
/** the next page onto the T; then, while the longer side still cannot be scrolled, one more (a ledger whose lines sit on one side fills that side, never the whole ledger) */
function bkTMore(state) {
  if (state.host.__t !== state || !state.pager.hasMore() || state.pager.loading()) return Promise.resolve();
  return state.pager.more().then(function (added) {
    if (state.host.__t !== state) return null;
    if (state.pager.failed()) { toast(bkWhy(state.failure)); return null; }
    bkTDraw(state);
    return added.length && bkTShort(state) ? bkTMore(state) : null;
  });
}
/* ── reading on until an entry is held, and opening it: the drill's entry in the Statement (ACC-497 / ACC-553) and the T's marked line ── */
/** the one "read on until it is held": a page at a time while there is one, at most BK_ALL_PAGES pages; says whether it is held */
async function bkReadUntilHeld(held, hasMore, more) {
  for (var pages = 1; !held() && hasMore() && pages < BK_ALL_PAGES; pages++) await more();
  return held();
}
/** open the ledger's line of the wanted entry ({ id, no }); past the lines held, read on; an entry that is nowhere in it is said, never silence */
function bkLgOpenEntry(want, lines) {
  var find = function (list) {
    return list.filter(function (item) { return (want.id && item.entry_id === want.id) || (want.no && item.entry_no === want.no); })[0];
  };
  var hit = find(lines);
  return hit ? bkLgOpenHit(hit) : bkLgSeekWanted(find);
}
/** open the found row; on the T-account view mark its line there (the T reads on to it itself) */
function bkLgOpenHit(hit) {
  if (BK.lt.api.mark) BK.lt.api.mark(String(hit._ix)); /* the grid draws 50 rows at a time: mark() draws up to this one and brings it into view */
  BK.lt.api.open(String(hit._ix), true);
  if (bkTView() === 'T' && !BK.lt.sel.party) bkTPaint(document.getElementById('lg_t1'), BK.lt.sel.code, hit.entry_id);
}
/** ACC-553: the wanted entry is past the first page: read the ledger on (bkLgMore) until it is held */
async function bkLgSeekWanted(find) {
  var answer = BK.lt.r, cursor = null, hit;
  await bkReadUntilHeld(
    function () { return !!(hit = find((answer && answer.lines) || [])); },
    function () { return !!answer && BK.lt.r === answer && !!answer.next && answer.next !== cursor; }, /* a failed page leaves the cursor where it was: stop, never spin */
    function () { cursor = answer.next; return bkLgMore(); });
  if (BK.lt.r !== answer) return;
  if (hit) return bkLgOpenHit(hit);
  if (typeof toast === 'function') toast(bkLgNotFoundWords());
}
/** the ONE sentence for a wanted entry that was read for and is not in the ledger (here and the drawn Ledgers) */
function bkLgNotFoundWords() {
  return tx('That entry is not found in this ledger for these dates.');
}
/** the marked entry (a contra shown from the other account) may sit on a later page: read on until it is held, at most BK_ALL_PAGES pages */
async function bkTSeek(state) {
  var held = function () { return state.pager.rows().some(function (line) { return line.entry_id === state.mark; }); };
  await bkReadUntilHeld(held, function () { return state.pager.hasMore() && !state.pager.failed(); }, function () { return state.pager.more(); });
}
/** read the first page of the ledger for the period and draw the T in the host (the frozen totals are whole at once); more pages follow the reader; a failed read says so in words */
async function bkTPaint(host, code, mark, testId) {
  var state = { host: host, code: code, mark: mark || null, testId: testId || 'tac', range: bkRange('lg'), reply: null, failure: null, said: '' };
  host.__t = state;
  host.innerHTML = '<span style="color:var(--grey)">' + esc(tx('Reading the entries…')) + '</span>';
  state.pager = CBPageMore.create({ keyOf: function (line) { return line._tk; }, pageSize: BK_PAGE, fetch: function (page, next) { return bkTFetch(state, page, next); } });
  await state.pager.more();
  if (state.mark && !state.pager.failed()) await bkTSeek(state);
  if (host.__t !== state) return;
  if (state.pager.failed() || !state.reply) { host.innerHTML = '<span class="pe-bad" data-testid="tac-failed">' + (state.said || bkErr(state.failure)) + '</span>'; return; } /* bkErr's words are already escaped */
  bkTDraw(state);
  bkTShowMarked(host);
  if (bkTShort(state)) await bkTMore(state);
}
/** bring the marked line of a T (the contra's entry) into view inside its side */
function bkTShowMarked(host) {
  var marked = host.querySelector('.tac-row.hit');
  if (marked && marked.scrollIntoView) marked.scrollIntoView({ block: 'nearest' });
}
/** bring the line of an entry number into view inside the T (its reversal, or the entry it reverses), or say it is not read yet */
function bkTGoto(no) {
  var host = document.getElementById('lg_t'), row = host && host.querySelector('.tac-row[data-no="' + String(no).replace(/"/g, '') + '"]'), first = document.getElementById('lg_t1'), state = first && first.__t;
  if (!row) { toast(tx(state && state.pager.hasMore() ? 'That entry is further down: scroll for more' : 'Not in these dates')); return; }
  Array.prototype.forEach.call(host.querySelectorAll('.tac-row.hit'), function (other) { other.classList.remove('hit'); });
  row.scrollIntoView({ block: 'nearest' });
  row.classList.add('hit');
}
/** the contra: the entry's other account opens beside (stacked on a phone) with one sentence in words */
function bkTPair(code, entryId) {
  var host = document.getElementById('lg_t');
  if (!host) return;
  var pair = document.getElementById('lg_t2') || host.appendChild(Object.assign(document.createElement('div'), { id: 'lg_t2', className: 'tac-pair' }));
  pair.innerHTML = '<p class="tac-say" data-testid="tac-say">' + esc(tx('Money left one of your accounts and arrived in the other: one entry, two lines. Each side of the entry is shown on its own account.')) + '</p><div id="lg_t2b"></div>';
  bkTPaint(document.getElementById('lg_t2b'), code, entryId, 'tac-other');
}
/** the Ledgers head's switch, '' on a party's statement (which has no T) */
function bkTSlotHTML() {
  return bkSwitchHTML(BK_LG_VIEWS, bkTView(), 'bkTShow', 'lg-view');
}
/** the one row-of-words switch (the bank hub's tab row look: .bht-tabs / .bht-tab in bank-hub.css); items [[key, words]], the press calls fnName(key) */
function bkSwitchHTML(items, current, fnName, testId) {
  return '<div class="bht-tabs vsw" role="tablist" data-testid="' + testId + '">' + items.map(function (one) {
    var on = current === one[0];
    return '<button data-cbsid="BKS014-B93" type="button" role="tab" aria-selected="' + on + '" class="bht-tab' + (on ? ' on' : '') + '" data-testid="' + testId + '-' + one[0] + '" data-key="' + esc(one[0]) + '" onclick="' + escJs(fnName) + '(this.dataset.key)">' + esc(tx(one[1])) + '</button>';
  }).join('') + '</div>';
}
var BK_LG_VIEWS = [['S', 'Statement'], ['T', 'T-account']];
/** the Ledgers view this person last chose (this device); with no choice made, the T-account (Athi, 29 Dec), the Statement where the two sides would stack (a phone) */
function bkTView() {
  const chosen = cbStoreRead(BK_T_KEY, '', { where: 't-account' });
  return chosen === 'T' || chosen === 'S' ? chosen : window.matchMedia && window.matchMedia(BK_T_STACKED).matches ? 'S' : 'T';
}
/** the Ledgers switch: the statement grid or the T; the T draws from the same read the statement makes */
function bkTShow(view) {
  try { window.localStorage.setItem(BK_T_KEY, view); } catch (failure) { if (window.cbQuiet) window.cbQuiet('t-account: the choice could not be saved', failure); }
  bkTApply();
  Array.prototype.forEach.call(document.querySelectorAll('[data-testid="lg-view"]'), function (row) { row.outerHTML = bkTSlotHTML(); });
}
/** show the host the view asks for (a party's statement never has a T) */
function bkTApply() {
  var grid = document.getElementById('lg_out'), pager = document.getElementById('lg_pager'), host = document.getElementById('lg_t'), selection = BK.lt.sel;
  if (!host || !selection || selection.party) return;
  var tview = bkTView() === 'T';
  if (grid) { grid.style.display = ''; grid.classList.toggle('lg-tview', tview); } /* the T keeps the Statement's own head (period, Opening · Closing, ‹ ›); the rest of the grid is hidden by the stylesheet */
  if (pager) pager.style.display = tview ? 'none' : '';
  host.hidden = !tview;
  if (!tview) return;
  document.getElementById('lg_t0').innerHTML = ''; /* the title is the grid head's, kept above the T */
  bkTPaint(document.getElementById('lg_t1'), selection.code);
}
