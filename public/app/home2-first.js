/* home2-first.js — CBHome2First: the Start here steps of the one Home (split out of home2.js, which sits at its file-size ceiling).
 * ID        LIB010
 * OWNER     cb-ux-locale
 * OWNS      the first steps a new shop is offered and whether each is done (ACC-513, read through CBAvatar, the one /me reader); home2.js draws the card
 * CALLED BY home2.js (firstRunHTML, doFirst, the CBHome2 export); loaded before it by index.html, read at call time only
 * FLOW      home2.doFirst → states(home) → { rows, next } → home2.firstRunHTML draws it
 * CARD      26-reporting-mis-and-bi/home-facts
 * RISK      plain
 */
(function (root) {
  'use strict';
  if (root.CBHome2First) return;
  /* AW-06 (walk 3 Dec): a new shop was told "Add what you sell · Not ready yet". The first steps are the first three READY ones (the shell's readyAt over manifest `ready`) */
  var FIRST_STEPS = [['shop', 'Add your business'], ['catalogue', 'Add what you sell'], ['till', 'Make the first bill'], ['accounts', 'Switch on your books'], ['bank', 'Add a bank statement']];
  /* a new accounting or audit firm (/me is_practice): its first step is its first client, through the one door (books-practice-mine); its own books stay as a later step */
  var firm = false;
  if (root.document && root.document.addEventListener) root.document.addEventListener('cb:me', function (ev) { firm = !!(ev && ev.detail && ev.detail.is_practice === true); });
  var FIRM_STEPS = [['shop', 'Add your business'], ['accounts', 'Switch on your books']];
  function clientStep() {
    var kit = root.CBPracticeKit;
    return firm && kit && kit.mayAddClient && kit.mayAddClient() ? [{ id: 'client', words: 'Add your first client', entry: { id: 'client', route: kit.addClientRoute } }] : [];
  }
  /** the first three steps a new shop can take today: [{ id, words, entry }] (an entry missing, with no route or not ready is skipped) */
  function firstSteps(home) {
    var ready = home.shell.readyAt || function (entry) { return entry.ready !== false; }, entries = home.manifest.entries || [];
    var own = (firm ? FIRM_STEPS : FIRST_STEPS).map(function (step) { return { id: step[0], words: step[1], entry: entries.filter(function (candidate) { return candidate.id === step[0]; })[0] }; })
      .filter(function (step) { return step.entry && step.entry.route && ready(step.entry, { search: '' }); });
    return clientStep().concat(own).slice(0, 3);
  }
  /** ACC-513: whether a first step is done, read through the ONE reader of /me (CBAvatar: the shop's country, the Ledger switch) that Accounts and To do use; no second check. A step with no reader (the bank statement is read by Accounts itself) is never claimed done. */
  function stepDone(id) {
    var avatar = root.CBAvatar || {};
    if (id === 'shop') return !!(avatar.shopCountry && avatar.shopCountry());
    if (id === 'bank') return statementRead === true;
    if (id === 'client') return !!(root.CBBooksClientsDoor && root.CBBooksClientsDoor.count && root.CBBooksClientsDoor.count() > 0);
    return id === 'accounts' && !!(avatar.ledgerOn && avatar.ledgerOn() === true);
  }
  /** ACC-513: the bank step is done when the Bank card's own answer (GET /api/facts/bank, the ONE ask the card shares) carries a statement: signed (figures.statement), loaded and waiting (figures.unsigned) or months signed off (figures.signed_no_run). Bank entries posted from bills are NOT a statement read. null until the answer lands. */
  var statementRead = null, bankFailed = false, seenToken = null; /* per login: a second sign-in in the same page starts again (HOME-AFTER-SIGNIN-1: user 2 never inherits user 1's bank step) */
  function statementIn(reply) {
    var figures = (reply && reply.figures) || {};
    return !!(figures.statement || figures.unsigned || figures.signed_no_run);
  }
  /** the token of this page's login ('' when none): when it moves, what the page learned for the last login is forgotten */
  function login() {
    var now = '';
    try { now = (JSON.parse(root.localStorage.getItem('cb_sess') || 'null') || {}).token || ''; } catch (failure) { if (root.cbQuiet) root.cbQuiet('home2first:token', failure); }
    if (now !== seenToken) { seenToken = now; statementRead = null; bankFailed = false; learn.asked = false; learn.clients = false; }
    return now;
  }
  /** a firm's client count is asked once per login; Home is drawn again when it lands */
  function askClients(home, repaint) {
    var door = root.CBBooksClientsDoor;
    if (firm && door && door.counted && !learn.clients) { learn.clients = true; door.counted().then(function () { repaint(home); }); }
  }
  /** ask the bank step's facts once per login (the shell's cached ask) and repaint when they land; an answer of a login that is gone is dropped by the token of the ask; a failed ask is "could not be checked", never "not done" */
  function learn(home, repaint) {
    var asked = login();
    askClients(home, repaint);
    var step = firstSteps(home).filter(function (one) { return one.id === 'bank'; })[0];
    if (root.CBHome2Risk) root.CBHome2Risk.paint(home, asked); /* the Risk & Compliance line under Do first */
    if (statementRead !== null || !step || !step.entry.facts || !home.shell.facts || learn.asked) return;
    learn.asked = true;
    home.shell.facts(step.entry.facts).then(function (reply) { if (login() === asked) { statementRead = statementIn(reply); repaint(home); } }, function () { if (login() === asked) { bankFailed = true; repaint(home); } });
  }
  /** the reads a sentence of Home ticks from: 'pending' | 'failed' | 'ok'. The steps tick from /me (country, books) and the bank step; "Nothing needs you" claims about every card (data-read, set by the shell; a card the seat may not read is answered) */
  function stepReads(home) {
    var avatar = root.CBAvatar || {}, bank = firstSteps(home).some(function (step) { return step.id === 'bank'; });
    var me = avatar.shopCountry && avatar.shopCountry() ? 'ok' : avatar.meFailed && avatar.meFailed() ? 'failed' : 'pending';
    return { me: me, bank: !bank || statementRead !== null ? 'ok' : bankFailed ? 'failed' : 'pending' };
  }
  /** every card's read, for "Nothing needs you": 'pending' while this login may still be a firm whose own list has not answered (CBPractice.unsure), while the cards are not all asked yet (no data-facts-pass on the page) or a drawn card has not answered;
      a card with no spot AFTER the pass is not on Home. A firm: its own list is the claim, shop cards (read lazily, or hidden) are not waited for. 'failed' when any card failed. */
  function cardReads(home) {
    var practice = root.CBPractice || {}, el = pageOf(home);
    if (practice.unsure && practice.unsure()) return 'pending';
    var marks = spotMarks(home, el);
    if (marks.indexOf('failed') >= 0) return 'failed';
    if (practice.isFirm && practice.isFirm()) return 'ok';
    return allAsked(el) && marks.every(function (mark) { return mark === 'ok'; }) ? 'ok' : 'pending';
  }
  /** the shell has asked every card it draws (data-facts-pass, set at the end of the read pass on the shell's own element, found anywhere on the page) */
  function allAsked(el) { return !!el.querySelector('[data-facts-pass="1"]'); }
  /** where Home's cards are looked for: the page (home2 moves each card out of the shell's own element into its pillar row, so the shell's element does not hold them); a test without a page gives the shell's element */
  function pageOf(home) { return root.document && root.document.querySelector ? root.document : home.shell.el || { querySelector: function () { return null; } }; }
  /** each built card's data-read ('ok' | 'failed' | null while unanswered); a card with no spot on the page is 'ok' (the caller checks the pass) */
  function spotMarks(home, el) {
    return ((home.manifest && home.manifest.entries) || []).map(function (entry) {
      var spot = entry.facts && entry.state === 'built' && entry.ready !== false ? el.querySelector('[data-testid="shell-facts-' + entry.id + '"]') : null;
      return spot ? spot.getAttribute('data-read') : 'ok';
    });
  }
  /** the steps with their state; unknown: the step's own read failed (drawn "Could not be checked", never the Next button); next: the first step still to do and known (null when all are done, or /me failed: no steps);
      waiting: a read the steps tick from is still out; failed: any read at all failed for good */
  function states(home) {
    login();
    var reads = stepReads(home), cards = cardReads(home), meDown = reads.me === 'failed';
    var rows = meDown ? [] : firstSteps(home).map(function (step) {
      var unknown = (step.id === 'bank' && reads.bank === 'failed');
      return { step: step, done: !unknown && stepDone(step.id), unknown: unknown };
    });
    return { rows: rows, meDown: meDown, waiting: !meDown && (reads.me === 'pending' || reads.bank === 'pending'), failed: meDown || reads.bank === 'failed' || cards === 'failed', cards: cards,
      next: rows.filter(function (row) { return !row.done && !row.unknown; })[0] || null };
  }
  var RETRY_STYLE = 'font:inherit;font-weight:700;min-height:36px;padding:6px 16px;border:1px solid currentColor;border-radius:18px;background:var(--card,#fff);color:inherit;cursor:pointer';
  function sayText(label) { return typeof root.tx === 'function' ? root.tx(label) : label; }
  /** the Start here card of a shop with nothing started: a done step shows a tick, the one primary is the first step still to do (W-61), a step whose read failed says so without a tick */
  function firstRunHTML(home) {
    var all = states(home), next = all.next && all.next.step, esc = root.esc, href = function (step) { return esc(home.shell.route ? home.shell.route(step.entry) : step.entry.route); };
    var steps = all.rows.map(function (row, index) {
      var mark = row.done ? ' class="done" data-done="1"' : row.unknown ? ' class="unknown"' : row === all.next ? ' class="next"' : '';
      return '<a href="' + href(row.step) + '" data-cbsid="HOM001-B23" data-testid="ix2-step-' + row.step.id + '"' + mark + '><i>' + (row.done ? '✓' : row.unknown ? '?' : index + 1) + '</i>' + esc(sayText(row.step.words)) + (row.unknown ? ' · ' + esc(sayText('Could not be checked')) : '') + '</a>';
    });
    var nextHTML = next ? '<a class="df-next" href="' + href(next) + '" data-cbsid="HOM001-B23" data-testid="ix2-next">' + esc(typeof root.txf === 'function' ? root.txf('Next: {step}', { step: sayText(next.words) }) : 'Next: ' + sayText(next.words)) + '</a>' : '';
    return '<span class="df-t">' + esc(sayText('Start here')) + '</span><span class="df-i">' + steps.join('') + '</span>' + nextHTML;
  }
  /** Home's own words for a read that failed: a line and Try again (the page is read again; nothing was changed) */
  function failedHTML() {
    return '<span class="df-t q" data-testid="df-failed">' + root.esc(sayText('Some of Home could not be read. Nothing was changed.')) + '</span><button type="button" class="btn" style="' + RETRY_STYLE + '" data-cbsid="CMP009-B01" data-testid="df-retry">' + root.esc(sayText('Try again')) + '</button>';
  }
  if (root.document && root.document.addEventListener) root.document.addEventListener('click', function (ev) { if (ev.target && ev.target.closest && ev.target.closest('[data-testid="df-retry"]')) root.location.reload(); });
  /** the doors the cards' own facts raised, and when /me did not answer the failure line under them (no steps, no claim) */
  function doorsOver(home, doors, meDown, doorsHTML) {
    return (doors.length ? doorsHTML(home, doors) : '') + (meDown ? failedHTML() : '');
  }
  /** what Do first writes. Start here depends ONLY on the reads its steps tick from; "Nothing needs you" claims about every card; a failed read puts its line in the place of the claim, a pending one says Still loading, never an empty space:
      doors (any needs) → the doors; fresh (nothing started): the steps, the failure line above them; else the quiet line only when every card answered ok */
  function html(home, doors, fresh, doorsHTML) {
    var all = states(home), loading = '<span class="df-t q">' + root.esc(sayText('Still loading')) + '</span>';
    if (all.meDown || doors.length) return doorsOver(home, doors, all.meDown, doorsHTML);
    if (all.waiting || (fresh && all.cards === 'pending')) return loading; /* "nothing started" is read from the cards: until they answer, a shop in use must not be drawn as new */
    return afterReads(home, all, fresh, loading);
  }
  /** the reads are in: a new shop's steps (the failure line above them), else the failure line, else the claim */
  function afterReads(home, all, fresh, loading) {
    if (fresh && (all.next || all.rows.some(function (row) { return row.unknown; }))) return (all.failed ? failedHTML() : '') + firstRunHTML(home);
    if (all.failed) return failedHTML();
    return all.cards === 'pending' ? loading : '<span class="df-t q"><a href="/accounts.html">' + root.esc(sayText('See your To do')) + ' ›</a></span>'; /* FW-06: never claims zero: the To do (the ONE list) says what waits; Home's cheap card states cannot see every kind */
  }
  root.CBHome2First = { firstSteps: firstSteps, states: states, learn: learn, statementIn: statementIn, firstRunHTML: firstRunHTML, html: html };
})(window);
