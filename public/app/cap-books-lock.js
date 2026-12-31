/* app/cap-books-lock.js — CB ACCOUNTS: the Month lock tab's rows and buttons (who locked, why a month waits, Lock · Reopen). Split out of cap-books.js (file-size ratchet, 20 Nov), code moved unchanged.
 * OWNS      the month-lock rows: bkLockWho · bkLockWhyWords · bkLockFactsHTML · bkLockView · bkLockRule · bkLockRowHTML · bkLockButtonsHTML · bkLockBarHTML · bkLockSoftCount · bkLockRowsPaint · bkLockWhy · bkLockReopen · bkLockReopenGo · bkLockRoute · bkLockStatusOf · bkLockSalesWord · bkLockOpenButton · bkLockSoftButtons · bkLockHardButton · bkLockConfirm · bkLockDo · bkReasonDialog · bkReasonGo
 * CALLED BY public/accounts.html, crm.html, finance.html, tasks.html (script tag, after cap-books.js) · app.html CAP_WITH books; its functions are global and cap-books.js calls them at run time
 * FLOW      the Month lock tab → bkLockView → bkLockRowsPaint (one row per month) → Lock / Reopen → bkLockDo (the server decides; the row repaints from its answer)
 * CARD      16-finance/cb-finance
 * ID        BKL001
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
/** W15-97: the words of a month's lock history and of the month a Lock waits for are lock-words.js' (the auditor's Months say the same) */
function bkLockWho(x, st) {
  return CBLockWords.whoOf(x, st);
}
function bkLockWhyWords(x, kind) {
  return CBLockWords.whyOf(x, kind, bkMonths().map(tx)) || (x && x[kind] && x[kind].why) || '';
}
/* the Month lock tab: the year picker and its twelve month rows */
async function bkLockView(body) {
  try {
    await bkPeriodsLoad();
  } catch (e) {
    body.innerHTML = bkErr(e);
    return;
  }
  var ownerSeat = bkIsOwner();
  const host = typeof bkTitleMore === 'function' ? bkTitleMore() : null; /* the year stands on the title's own line, as on the other accounts pages */
  const year = bkFyPicker('lk_fy', 'lk_fy', 'max-width:180px');
  if (host) host.innerHTML = '<div class="lgd-head" data-testid="lk-head">' + year + '</div>';
  body.innerHTML =
    '<div style="display:flex;flex-direction:column;gap:8px">' +
    (host ? '' : '<div>' + year + '</div>') +
    '<div id="lk_rows" data-testid="lk_rows"></div>' +
    '<div id="lk_fx"></div>' /* FX1 (cap-fx.js): the foreign balances of the month to lock next — revalue, then lock */ +
    '<div id="lk_foot" data-testid="lk_note" style="color:var(--grey);font-size:var(--fs-1)"></div>' +
    '<div id="lk_out" data-testid="lk_out" style="font-size:var(--fs-1)"></div></div>';
  bkLockRowsPaint();
}
/** what the server says about one month: may it be locked, may it open again, who did what, and the sentence when it may not */
function bkLockRule(info, state) {
  var mayLock = !info || !info.lock || info.lock.may,
    lockWhy = info && info.lock && info.lock.why ? bkLockWhyWords(info, 'lock') : '',
    openMay = !info || !info.reopen || info.reopen.may !== false;
  return {
    may: mayLock,
    openMay: openMay,
    byYear: bkLockByYear(info), /* YE-F-05: locked by the year close — it opens with the year, so no Reopen month */
    why: lockWhy,
    who: bkLockWho(info, state),
    blocked: bkLockBlocked(state, mayLock, openMay),
    blockWhy: state === 'open' ? lockWhy : bkLockWhyWords(info, 'reopen')
  };
}
/** was the month locked by the year close (the server's reopen.by_year) */
function bkLockByYear(info) {
  return !!(info && info.reopen && info.reopen.by_year);
}
/** is the month's button blocked: an open month by its lock rule, a soft-locked month by its reopen rule, any other state never */
function bkLockBlocked(state, mayLock, openMay) {
  if (state === 'open') return !mayLock;
  return state === 'soft_locked' && !openMay;
}
/** a month's profit cell (its heading says Profit, FW-05: it held the profit under the words Income, tax out): a seat that may not read figures gets a dash, never "No sales" (STAFF-BOOKS) */
function bkLockSalesWord(info) {
  var profit = CBLockWords.profitMinor(info); /* the ONE reader, shared with the firm's Months */
  return profit === null ? '—' : bkMoney(profit); /* C-F-01: the P&L's income less expenses before tax, a loss month reads its loss; none sent: a dash, never the sales */
}
/** one month's row of the lock table: its state with who did it, the entries and sales, and the button the SERVER says may be pressed (owner only) with the reason it may not */
/** the month as the shop writes a date (Jul 2026); the year is the month's own, and is left out until the server has said it */
function bkLockMonthSaid(item, info) {
  var start = info && info.start_date;
  return esc(tx(item) + (start ? ' ' + String(start).slice(0, 4) : ''));
}
/** one month of the lock table: its name, state, figures and the buttons this person may press */
function bkLockRowHTML(item, index, isOwner) {
  var lock = BK.lk,
    month = index + 1,
    state = lock.rows[lock.fy + '|' + month] || 'open',
    info = (lock.info || {})[lock.fy + '|' + month] || null,
    rule = bkLockRule(info, state);
  rule.crowded = bkLockSoftCount() > 3; /* more than three soft-locked months: Open again · Close for good only where the server lets one open, never a greyed pair on each */
  rule.lastHard = bkLastHardKey() === lock.fy + '|' + month; /* Reopen month only on the LAST hard-locked month */
  var buttons = bkLockButtonsHTML(isOwner, state, month, rule);
  return (
    '<tr data-testid="lk-row-' +
    month +
    '"><th scope="row">' +
    bkLockMonthSaid(item, info) +
    '</th><td data-testid="lk-state-' +
    month +
    '" data-state="' +
    esc(state) +
    '">' +
    (BK_PERIOD_SYM[state] || '') +
    ' ' +
    esc(CBLockWords.stateWord(state)) +
    bkLockWhoHTML(month, rule.who) +
    '</td><td data-testid="lk-figs-' +
    month +
    '" class="num lk-ent" data-words="' + esc(txf(Number((info && info.entries) || 0) === 1 ? '{n} entry' : '{n} entries', { n: (info && info.entries) || 0 })) + '">' +
    esc(String((info && info.entries) || 0)) +
    '</td><td class="num lk-sales">' +
    bkLockSalesWord(info) +
    '</td><td class="lk-act">' +
    buttons +
    (buttons ? bkLockWhyHTML(month, state, info, rule.blocked, rule.blockWhy) : '') +
    '</td></tr>'
  );
}
/** how many months of the year on screen are soft-locked */
function bkLockSoftCount() {
  var lock = BK.lk;
  return bkMonths().filter(function (item, index) { return lock.rows[lock.fy + '|' + (index + 1)] === 'soft_locked'; }).length;
}
/** the Lock button of an open month; a refused one is disabled with the server's sentence */
function bkLockOpenButton(month, rule, monthName) {
  var mayLock = rule.may,
    lockWhy = rule.why;
  return (
      '<button data-cbsid="CMP042-B07"' + bkMountAttribute('CMP042') + ' type="button"' + (mayLock ? ' class="supact-pri"' : '') + ' data-testid="lk-lock-' +
      month +
      '"' +
      (mayLock
        ? " onclick=\"bkLockDo('lock'," + month + ')" title="' + esc(tx('Stops entries · reopens with a reason')) + '"'
        : ' disabled style="opacity:.55;cursor:not-allowed" title="' + esc(tx(lockWhy)) + '"') +
      '>🔒 ' +
      tx('Lock') + (monthName ? ' ' + esc(monthName) + ' ' + esc(String((((BK.lk && BK.lk.info) || {})[((BK.lk || {}).fy) + '|' + month] || {}).start_date || '').slice(0, 4)) : '') +
      '</button>'
  );
}
/** Open again + Close month of a soft-locked month; Open again is disabled with the server's sentence when it may not */
function bkLockSoftButtons(month, rule) {
  var openMay = rule.openMay,
    blockWhy = rule.blockWhy;
  return (
      '<button data-cbsid="CMP042-B08"' + bkMountAttribute('CMP042') + ' type="button" data-testid="lk-unlock-' +
      month +
      '"' + (openMay ? ' onclick="bkLockReopen(' + month + ')"' : ' disabled style="opacity:.55;cursor:not-allowed" title="' + esc(tx(blockWhy)) + '"') + '>🔓 ' +
      tx('Open again') +
      '</button> <button data-cbsid="CMP042-B09"' + bkMountAttribute('CMP042') + ' type="button" data-testid="lk-hard-' +
      month +
      '" onclick="bkLockDo(\'hard\',' +
      month +
      ')">⛔ ' +
      tx('Close month') +
      '</button>'
  );
}
/** Reopen month of the last hard-locked month */
function bkLockHardButton(month) {
  return (
      '<button data-cbsid="CMP042-B28"' + bkMountAttribute('CMP042') + ' type="button" data-testid="lk-reopen-month-' + month + '" onclick="bkLockReopen(' + month + ', true)" title="' + esc(tx('Only the last closed month can be reopened, with a reason; it is logged.')) + '">🔓 ' + tx('Reopen month') + '</button>'
  );
}
/** is this month wholly before the day the books start (the server's before_books on GET /periods, the one flag day-book-kind.js and the BAS read) */
function bkLockBeforeBooks(lock, month) {
  var info = (lock.info || {})[lock.fy + '|' + month];
  return !!(info && info.before_books);
}
/**
 * GREY-AU (U-F-04 · U-F-10): the ONE Lock of the page, in a bar above the months — the month it acts on is the first open month the SERVER lets lock (oldest first), else the first open month with ITS sentence, greyed.
 * A seat that may not lock sees it greyed with the server's sentence for that seat (GET /periods answers lock.may for the asker); the server still refuses the write.
 * Open months that cannot be locked yet carry no button and no repeated sentence: the bar's one sentence is the reason (the later months wait on it).
 */
function bkLockBarHTML(isOwner) {
  var lock = BK.lk,
    pick = null,
    waiting = '';
  bkMonths().forEach(function (item, index) {
    var month = index + 1,
      state = lock.rows[lock.fy + '|' + month] || 'open',
      rule = bkLockRule((lock.info || {})[lock.fy + '|' + month] || null, state);
    if (state !== 'open') return;
    if (bkLockBeforeBooks(lock, month)) return; /* FW2-06: a month before the books start is not offered ("Lock Jul" when the books begin in October); the server's own before_books flag says so */
    if (!pick || (!pick.rule.may && rule.may)) pick = { month: month, name: item, rule: rule };
  });
  bkMonths().forEach(function (item, index) {
    var month = index + 1,
      rule = bkLockRule((lock.info || {})[lock.fy + '|' + month] || null, lock.rows[lock.fy + '|' + month] || 'open');
    if ((lock.rows[lock.fy + '|' + month] || 'open') === 'soft_locked' && !rule.openMay && !waiting) waiting = rule.blockWhy;
  });
  if (!pick) return waiting ? '<div class="lk-lockbar" data-testid="lk-bar" style="margin-bottom:6px"><span class="lk-bar-why" data-testid="lk-bar-why" style="color:var(--grey);font-size:var(--fs-1)">' + esc(tx(waiting)) + '</span></div>' : '';
  var mayLockNow = pick.rule.may && isOwner,
    lockWords = pick.rule.may && !isOwner ? (typeof CBRoles !== 'undefined' ? CBRoles.refusal('owner') : '') : tx(pick.rule.why || '');
  return (
    '<div class="lk-lockbar" data-testid="lk-bar" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px">' +
    bkLockOpenButton(pick.month, { may: mayLockNow, why: lockWords }, tx(pick.name)) +
    (mayLockNow ? '' : '<span class="lk-bar-why" data-testid="lk-bar-why" style="color:var(--grey);font-size:var(--fs-1)">' + esc(lockWords) + '</span>') +
    '</div>'
  );
}
/** the Lock button of an open month, or Open again + Close month of a soft-locked one (owner only), or Reopen month of the last closed one */
function bkLockButtonsHTML(isOwner, state, month, rule) {
  if (!isOwner) return '';
  /* GREY-AU (U-F-10): an open month carries no Lock of its own — twelve identical buttons and eight identical sentences were one action repeated: the ONE Lock is in the bar above the table (bkLockBarHTML) */
  if (state === 'soft_locked') return rule.openMay || !rule.crowded ? bkLockSoftButtons(month, rule) : '';
  if (state === 'hard_locked' && rule.lastHard !== false && !rule.byYear) return bkLockHardButton(month);
  return '';
}
/** who locked or opened the month, and its history (the first row's line, the notes and the full list on a fold) */
function bkLockWhoHTML(p, who) {
  return (
    (who.line || who.note ? '<div class="lk-who" data-testid="lk-who-' + p + '">' + esc([who.line, who.note].filter(Boolean).join('. ')) + '</div>' : '') +
    (who.all.length > 1 ? '<details class="lk-hist" data-testid="lk-hist-' + p + '"><summary>' + esc(txf('History ({n})', { n: who.all.length })) + '</summary><ul>' + who.all.map(function (words) { return '<li>' + esc(words) + '</li>'; }).join('') + '</ul></details>' : '')
  );
}
/** the line under a refused button: why it is blocked, shortened, with the return still to close when that is the reason */
function bkLockWhyHTML(p, st, x, blocked, blockWhy) {
  return (
    (!blocked ? '' : '<button data-cbsid="SCR013-B02" type="button" class="lk-why" aria-expanded="false" data-testid="lk-why-' + p + '" data-short="' + esc(tx(blockWhy)) + '" data-full="' + esc(tx(blockWhy) + (st === 'open' && x && x.return && !x.return.closed ? ' ' + txf('{form} {label} not closed yet', { form: x.return.form, label: x.return.label }) : '')) + '" title="' + esc(tx(blockWhy)) + '" onclick="bkLockWhy(this)">' + esc(tx(blockWhy)) + '</button>')
  );
}
/**
 * The foreign-balances offer (cap-fx.js) is a later script (late group "people"): the months wait for it, so no month can be locked before the revaluation was offered
 * (walk-fx F5: on a slow line the line was silently missing for good). → true while waiting. A page with no late loader paints at once, as before.
 */
function bkLockWaitsForFx(rows) {
  if (typeof fxLockLine === 'function') {
    fxLockLine();
    return false;
  }
  if (!globalThis.CBLate) return false;
  rows.textContent = tx('Reading…');
  globalThis.CBLate.ready('people').then(function () {
    if (!rows.isConnected) return;
    if (typeof fxLockLine === 'function') bkLockRowsPaint();
    else rows.textContent = tx('Foreign balances did not load. Reload the page before you lock a month.');
  });
  return true;
}
/**
 * the twelve months, April to March: state as a word and a symbol, its entries and sales, and the actions the SERVER says it may do (owner only).
 * M157: ONE rule, read from GET /periods - Lock for a finished month, oldest first (else greyed with the server's sentence); the Reason box and the foot
 * follow reopen.may, so the page never promises what the server will refuse.
 */
function bkLockRowsPaint() {
  var el = document.getElementById('lk_rows'),
    isOwner = bkIsOwner();
  if (!el || bkLockWaitsForFx(el)) return;
  var foot = document.getElementById('lk_foot');
  var toLock = BK.lk && BK.lk.toLock; /* W4-13: the server's one count of months to lock, the same the year box and the practice list say */
  if (foot) foot.textContent = (toLock == null ? '' : txn('{count} month to lock', '{count} months to lock', toLock) + '. ') + (!isOwner ? '' : tx('A locked month opens again with a reason, asked when you press Open again. A closed month opens again only if it is the newest closed month: the owner gives a reason and it is logged.'));
  var rows = bkMonths()
    .map(function (item, index) {
      return bkLockRowHTML(item, index, isOwner);
    })
    .join('');
  el.innerHTML =
    bkLockBarHTML(isOwner) +
    '<style>@media(max-width:620px){.lk-t thead{display:none}.lk-t,.lk-t tbody{display:block}.lk-t tr{display:grid;grid-template-columns:auto 1fr auto auto;gap:2px 10px;align-items:center;padding:6px 4px;border-bottom:1px solid var(--line)}.lk-t td,.lk-t th{padding:0!important}.lk-t .lk-ent{font-size:0;text-align:right}.lk-t .lk-ent::after{content:attr(data-words);font-size:13px;color:var(--grey)}.lk-t .lk-act{grid-column:1 / -1}.lk-t .lk-sales{text-align:right}}.lk-t button.lk-why{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;min-height:0!important;font:inherit!important;font-size:var(--fs-1)!important;font-weight:400!important;color:var(--grey)!important;text-align:left;cursor:pointer;display:inline-block;vertical-align:middle;margin-left:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:70%}@media(max-width:620px){.lk-t button.lk-why{display:block;margin:2px 0 0;max-width:100%}}.lk-t button.lk-why[aria-expanded=true]{white-space:normal;max-width:100%}.lk-who{color:var(--grey);font-size:var(--fs-1);font-weight:400}.lk-hist{font-size:var(--fs-1);color:var(--grey)}.lk-hist summary{cursor:pointer;display:inline-block}.lk-hist ul{margin:2px 0 0;padding-left:16px}.lk-box{max-height:calc(100vh - 405px);min-height:160px;overflow:auto}body:has(#acting-band) .lk-box{max-height:calc(100vh - 465px)}@media(max-width:620px){.lk-box{max-height:calc(100vh - 480px)}}.lk-t th{position:sticky;top:0;background:var(--surface,#fff);z-index:1}.lk-t td,.lk-t th{padding:3px 8px;text-align:left;vertical-align:middle}.lk-t .num{text-align:right;white-space:nowrap}.lk-t button{padding:3px 10px;min-height:0}</style>' +
    '<div class="lk-box" data-testid="lk-box"><table class="tbl lk-t" data-testid="lk-table" style="width:100%;border-collapse:collapse;font-size:var(--fs-1)"><thead><tr><th>' +
    tx('Month') +
    '</th><th>' +
    tx('State') +
    '</th><th class="num">' +
    tx('Entries') +
    '</th><th class="num">' +
    tx('Profit (loss)') +
    '</th><th></th></tr></thead><tbody>' +
    rows +
    '</tbody></table></div>';
}
/** the reason line opens in place to the full sentence (tap or Enter), shut again on the next press */
function bkLockWhy(node) {
  var open = node.getAttribute('aria-expanded') !== 'true';
  node.setAttribute('aria-expanded', open ? 'true' : 'false');
  node.textContent = node.getAttribute(open ? 'data-full' : 'data-short');
}
/**
 * W15-97 · OPEN AGAIN asks its reason in its own popup, beside the button that sends it (the box used to sit under the twelve rows, apart from the action). The reason is kept in the trail with the name and the day; Cancel sends nothing.
 */
function bkLockReopen(period, hard, amend) {
  var monthName = tx(bkMonths()[period - 1] || String(period));
  bkReasonDialog({
    title: txf('Open {m} again?', { m: monthName + ' ' + String((((BK.lk.info || {})[BK.lk.fy + '|' + period]) || {}).start_date || BK.lk.fy).slice(0, 4) }),
    yes: amend ? 'Amend this return' : undefined,
    go: function (reason) { return bkLockDo(hard ? 'reopen' : 'unlock', period, reason, amend); }
  });
}
/** ⭐ THE ONE "why are you opening it again?" dialog (POP092): a month's Open again, a hard-locked month's Reopen month and a closed year's Reopen year all ask the reason here, then Confirm sends it (the reason is required, kept in the change log) */
function bkReasonDialog(options) {
  BK.reasonGo = options.go;
  /* where-used: out-of-scope the mount is bkDialogMount(6): the host screen's own code plus -U26, so it cannot be one literal */
  ui.dialog({
    mount: bkDialogMount(6),
    pop: 'POP092',
    titleText: options.title,
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body:
      (options.caution ? '<div class="pe-note" data-testid="lk-caution" role="note">' + esc(options.caution) + '</div>' : '') + '<label>' + tx(options.ask || 'Why are you opening it again?') + '<input class="inp" data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' id="lk_why" data-testid="lk_why" maxlength="200" autocomplete="off" placeholder="' + esc((options.hint ? tx(options.hint) : CBLockWords.reasonWords('hint'))) + '"></label>' +
      '<div id="lk_whyout" data-testid="lk-whyout" role="alert" style="color:var(--warn-2)"></div>',
    footerHtml:
      '<button type="button" data-cbsid="CMP003-B01"' + bkMountAttribute('CMP003') + ' onclick="closeModal()">' + tx('Cancel') + '</button>' +
      '<button type="button" class="supact-pri" data-cbsid="CMP042-B08"' + bkMountAttribute('CMP042') + ' data-testid="lk-reopen-go" onclick="bkReasonGo()">' + tx(options.yes || 'Open again') + '</button>'
  });
}
function bkReasonGo() {
  var reason = String((document.getElementById('lk_why') || {}).value || '').trim(),
    out = document.getElementById('lk_whyout');
  if (!reason) {
    if (out) out.textContent = CBLockWords.reasonWords('missing');
    return;
  }
  closeModal();
  return BK.reasonGo ? BK.reasonGo(reason) : undefined;
}
/** the question a Lock or Close month asks first (Cancel sends nothing) */
/** B4: the facts a Lock rests on, as a tick list with each figure beside it: whether the earlier months are locked (the server's own may; the words it gives when not are bkLockWhyWords'), the entries in the month and its profit (carried, nothing added); the server still decides the Lock itself */
function bkLockFactsHTML(info) {
  var earlierLocked = !info || !info.lock || info.lock.may,
    profit = CBLockWords.profitMinor(info),
    rows = [
      [earlierLocked, earlierLocked ? tx('Earlier months are locked') : bkLockWhyWords(info, 'lock') || tx('An earlier month is not locked'), ''],
      [true, tx('Entries in the month'), String((info && info.entries) || 0)],
      [true, tx('Profit for the month'), profit === null ? '—' : bkMoney(profit)]
    ];
  return '<ul data-testid="lk-facts" style="list-style:none;margin:0 0 8px;padding:0">' + rows.map(function (row, at) {
    return '<li data-testid="lk-fact-' + at + '" style="display:flex;gap:8px;justify-content:space-between;padding:3px 0"><span>' + (row[0] ? '✓' : '✗') + ' ' + esc(row[1]) + '</span><span class="num">' + esc(row[2]) + '</span></li>';
  }).join('') + '</ul>';
}
function bkLockConfirm(what, monthName, yearName, info) {
  return what === 'hard'
    ? { title: tx('Close month?'), body: esc(txf('{m} {fy} will be closed. Only the owner can open the newest closed month again, with a reason, and it is logged.', { m: monthName, fy: yearName })), yes: tx('Close month') }
    : { title: txf('Lock {m} {fy}?', { m: monthName, fy: yearName }), body: (info ? bkLockFactsHTML(info) : '') + esc(tx('No entries can be added to it. It opens again with a reason.')), yes: tx('Lock'), danger: false }; /* E12: Lock is a commit, so it asks first in the library's confirm */
}
/** the api route a Lock · Close month · Open again · Reopen month press calls */
function bkLockRoute(what) {
  if (what === 'reopen') return 'booksReopenMonth';
  return what === 'unlock' ? 'booksUnlock' : 'booksLock';
}
/** the month's status as the server's answer says it ('' when it says none) */
function bkLockStatusOf(what, answer) {
  var named = answer && answer.period && answer.period.status;
  if (named) return named;
  if (what !== 'reopen') return '';
  return (answer && answer.status) || 'open';
}
/** the refusal's own words are the server's; a closed-tax-period refusal also offers the amendment (the owner gives the reason, we send amend_tax:true) */
function bkLockRefused(what, period, words, failure) {
  var out = document.getElementById('lk_out');
  if (!out) return;
  out.textContent = words;
  out.setAttribute('data-tone', 'error');
  var taxClosed = what === 'unlock' && failure && failure.status >= 400 && failure.status < 500 && /closed tax period/i.test(String(failure.message || ''));
  if (!taxClosed) return;
  var amendButton = document.createElement('button');
  amendButton.type = 'button';
  amendButton.className = 'supact-pri';
  amendButton.setAttribute('data-cbsid', 'CMP042-B08'); /* the one Open again action, asked again as an amendment */
  amendButton.setAttribute('data-testid', 'lk-amend-' + period);
  amendButton.textContent = tx('Amend this return');
  amendButton.onclick = function () { bkLockReopen(period, false, true); };
  out.appendChild(document.createTextNode(' '));
  out.appendChild(amendButton);
}
/** does this action open a month again (unlock or reopen): it carries a reason and asks no Lock question */
function bkLockIsOpening(what) {
  return what === 'unlock' || what === 'reopen';
}
/** the body of the lock call: the reason, hard or not, and an amendment's tax flag */
function bkLockBody(what, reason, amend) {
  return amend && what === 'unlock' ? { reason: reason, hard: false, amend_tax: true } : { reason: reason, hard: what === 'hard' };
}
/* lock or unlock one month, asking the server and flipping only that row */
async function bkLockDo(what, period, reason, amend) {
  var lockState = BK.lk,
    fiscalYear = lockState.fy,
    node = reason || '',
    out = document.getElementById('lk_out');
  var monthName = tx(bkMonths()[period - 1] || String(period)),
    calendarYear = String(((lockState.info || {})[fiscalYear + '|' + period] || {}).start_date || fiscalYear).slice(0, 4); /* C-F-02: the month's own year (Jul 2026), never the financial-year key (2026-27) */
  if (bkLockIsOpening(what) && !node.trim()) return; /* the reason is asked in bkLockReopen, beside the button that sends it */
  /* ⭐ M64: through CBAction — ONE write per month at a time (whichever of its buttons), Close month asks first in the
     page's own dialog (Cancel sends nothing), and the outcome is said in lk_out beside the months */
  var btn = document.querySelector('[data-testid="lk-' + what + '-' + period + '"]');
  return CBAction.run(
    btn,
    function () {
      return api(bkLockRoute(what), { params: { fy: fiscalYear, p: period }, body: bkLockBody(what, node, amend) });
    },
    {
      key: 'lk-' + fiscalYear + '-' + period,
      out: 'lk_out',
      failed: tx('Could not change it'),
      confirm: bkLockIsOpening(what) ? undefined : bkLockConfirm(what, monthName, calendarYear, (lockState.info || {})[fiscalYear + '|' + period]), /* opening a month again asks for its REASON in its own popup (bkLockReopen): the Lock question ("Lock Nov 2026?") was being put to the person opening it */
      onFail: function (words, failure) { bkLockRefused(what, period, words, failure); },
      /* after the server answers: flip the one month row, then reload the periods */
      outcome: function (answer) {
        var status = bkLockStatusOf(what, answer);
        if (status) lockState.rows[fiscalYear + '|' + period] = status; /* flip the ROW, never the whole list */
        if (lockState.fy === fiscalYear) bkLockRowsPaint();
        bkPeriodsLoad()
          .then(function () {
            if (BK.lk.fy === fiscalYear) bkLockRowsPaint();
          })
          .catch(function (failure) {
            bkFailedRead('periods-reload', failure, tx('Could not read the months again after that.'), {});
          }); /* M157: the server's may/why moves with the lock (the next month opens up, the reason box follows) */
        var element = document.getElementById('lk_out');
        if (element) element.textContent = txf('{m} {fy} · {s}', { m: monthName, fy: calendarYear, s: status ? CBLockWords.stateWord(status) : tx('Done') });
      }
    }
  );
}
