/* app/accounts-start.js — CB Accounts: small first-paint helpers split out of accounts.html's inline script (file-size ratchet, batch 1128), code moved verbatim.
 * OWNS      bankTodoRows (the server's bank rows of To do) · wordBankUnexplained (the bank-difference row's words) · todoNoneHtml (the empty To do line) · startTodoEarly (the To do read that leaves with the health call) · otherShopTraces · knownLedgerOn
 * CALLED BY accounts.html (script tag, after accounts-shell.js); accTodo and start() in the page's inline script call them when they run, so load order is free
 * FLOW      start() → otherShopTraces / knownLedgerOn → startTodoEarly → ACCOUNTS_PAGE.todoEarly; accTodo → bankTodoRows
 * CARD      14-accounting/books-ledger
 * ID        SCR045
 * OWNER     cb-accounting
 * RISK      plain
 */
'use strict';
/** bankTodoRows(list, repaint): the bank rows the SERVER sent (FIN-218: one count for Home, To do and the Bank page). A seat that has no Bank tab is not shown the open-lines row; the Bank code
 *  loads late (cb-late), and the unexplained row is worded by it, so the list is painted once more when it is ready (walk-bank-rec B8) */
function bankTodoRows(list, repaint) {
  const at = typeof CBBooksActing === 'object' && CBBooksActing.hides('bank') ? list.findIndex((row) => row.kind === 'bank_lines') : -1;
  if (at >= 0) list.splice(at, 1);
  if (typeof bkMoney !== 'function' && window.CBLate && !CBLate.isReady()) CBLate.ready('bank').then(repaint);
}
/** wordBankUnexplained(list) → RW1-04/23/24: the To do's bank-difference row says what the Bank page says, "A$354.32 unexplained" (one wording, one sign; the api row carries minor units + currency, the amount is drawn in the money unit, two currencies each name theirs) */
function wordBankUnexplained(list) {
  list.forEach((row) => {
    if (row.kind !== 'bank_unexplained' || !Array.isArray(row.items) || !row.items.length || typeof bkMoney !== 'function') return;
    if (row.items.some((line) => line.why === 'contradicted')) { const one = row.items.find((line) => line.why === 'contradicted'); row.words = CBBankTbLine.laterWords(txf, one.later_statement) + ' ' + tx('Open Bank and answer the lines, or sign off with the reason.'); return; } /* FABLE-1130C-01: no figure */
    const several = row.items.length > 1, said = row.items.map((line) => bkMoney(Math.abs(line.unexplained_minor), line.currency) + (several ? ' ' + line.currency : '')).join(' · ');
    row.words = (typeof txf === 'function' ? txf('{a} unexplained', { a: said }) : said + ' unexplained') + ' · ' + tx('Open Bank and answer the lines, or sign off with the reason.');
  });
}
/** startTodoEarly(known) → SPEED (batch 1128, speed2): when the Ledger is known on and To do is the first view, the To do read leaves with the health read */
function startTodoEarly(known) {
  if (known === true && (hashPageOf() === 'todo' || (!MENU_VIEWS.some((item) => item[0] === hashPageOf()) && CBBooksActing.firstTab() === 'todo'))) {
    ACCOUNTS_PAGE.todoEarly = api('booksTodo').then((r) => ({ r }), (e) => ({ e }));
  }
}
/** startHealthEarly() → on a client's books the health read leaves beside the grant check, when the address names the seat */
function startHealthEarly() {
  const acting = CBBooksActing.current();
  if (!acting || !acting.seatNamed) return;
  ACCOUNTS_PAGE.healthEarly = { of: JSON.stringify(CBBooksActing.headers()), read: api('booksHealth').then((r) => ({ r }), () => ({})) };
}
/** booksHealthRead() → the early answer, only when it was asked for the same store and seat; a failed or other one is read again, and that read's failure is painted */
async function booksHealthRead() {
  const early = ACCOUNTS_PAGE.healthEarly;
  ACCOUNTS_PAGE.healthEarly = null;
  if (early && early.of === JSON.stringify(CBBooksActing.headers())) {
    const got = await early.read;
    if (got.r) return got.r;
  }
  return api('booksHealth');
}
/** otherShopTraces() → the other shops' fingerprints this browser holds; none when the read fails */
async function otherShopTraces() {
  try {
    return await CBOnePerson.traces(MINE);
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('accounts: the other shops on this browser could not be read, none are shown', failure);
    return { others: [] };
  }
}
/** knownLedgerOn() → whether the avatar already read the Ledger switch for this page (true · false), or null when it has not */
function knownLedgerOn() {
  return window.CBAvatar && CBAvatar.ledgerOn ? CBAvatar.ledgerOn() : null;
}
/** W-33 · todoNoneHtml(booksOn) → the To do line when nothing is waiting: "up to date" only when the Ledger is ON; a shop whose books are not switched on has nothing up to date yet, so it says "Not started yet" and offers the switch (the avatar's /me answer false = off, a blank answer is not "off") */
/** the Day book's own boolean, asked once when the To do line says "up to date": the api's nothing_waiting (the same function the Day book and Home read). false = something still asks the owner (a missing tax invoice, an open query, a missed day close): the line says so and opens the Day book; a failed read leaves the line as it was */
function todoCheckWaiting() {
  api('booksDaybook', { query: { limit: 1, waiting: 1 } }).then((reply) => {
    const line = document.querySelector('[data-testid="todo-none"]');
    if (line && reply && reply.nothing_waiting === false) line.innerHTML = '⚑ ' + esc(tx('Needs you')) + ' · <a href="#daybook" data-testid="todo-open-daybook">' + esc(tx('Day book')) + '</a>';
  }, (failure) => { if (typeof cbQuiet === 'function') cbQuiet('accounts: the Day book could not say whether anything waits, the To do line stays as it was', failure); });
}
function todoNoneHtml(booksOn) {
  if (booksOn === false) return '<div class="todo-ok off" data-testid="todo-not-started">⏳ ' + esc(tx('Not started yet · switch on')) + ' <button data-cbsid="BKS001-B07" type="button" class="act" data-testid="todo-switch-on">' + esc(tx('Switch on')) + '</button></div>';
  if (typeof setTimeout === 'function' && typeof api === 'function') setTimeout(todoCheckWaiting, 0); /* a page with no timers or no api (a unit sandbox) just keeps the line */
  return '<div class="todo-ok" data-testid="todo-none">✓ ' + esc(tx('Books up to date')) + '</div>';
}
/** UX-221 (C3): a seat that /me says may not read the shop's money (Counter staff) is shown ONE sentence and the way back, never the owner's menu of pages that only refuse. The api still refuses every route by its own gate. true = said */
function moneyClosed() {
  const seat = window.CBEdition ? CBEdition.seat() : null;
  if (!seat || seat.money !== false || CBBooksActing.current()) return false;
  $('nav').innerHTML = '';
  card('<div id="seat_closed" data-testid="acc-money-closed"></div>', true);
  CBShell.readFailed($('seat_closed'), { what: '', status: 403, detail: tx('The books are for the owner, the shop’s accountant and people the owner gave access. Ask the owner.'), back: { href: '/', label: tx('Back to Home') } });
  return true;
}
/** loadFocusPopups() → the Focus popup half of the Books screens (ACC-472): cap-books-focus.js brings sheet-keys.js and focus-pop.js itself, and cap-books-lgchart.js is the Ledgers page's chart (ACC-470); loaded here so accounts.html needs no new tag */
function loadFocusPopups() {
  ['/app/cap-books-focus.js', '/app/cap-books-lgchart.js', '/app/cap-books-plcols.js', '/app/cap-books-where.js', '/app/cap-books-drill.js', '/app/cap-books-taccount.js', '/app/cap-books-paypattern.js', '/app/cap-daybook-view.js'].forEach((src) => {
    const node = document.createElement('script');
    node.src = src;
    document.head.appendChild(node);
  });
}
if (typeof document !== 'undefined') loadFocusPopups(); /* the guards that evaluate this file in a bare vm have no page to add a script to */
