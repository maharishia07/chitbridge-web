/* app/cap-bank-sheet-lock.js — the Bank view's LOCKED MONTH capability: the notice under the band for each locked month, Post in the next open month, Reopen with a reason. Split out of cap-bank-sheet.js, code moved verbatim; nothing is worked out here, the month rows and who may are the server's.
 * OWNS      bkshMonthRows · bkshReadMonths · bkshLockGroups · bkshLockNotice · bkshLockRepaint · bkshLockMove · bkshReopen · bkshReopenGo · (ACC-461) bkshNoteAdded · bkshAfterPost · bkshGuessAdd · bkshPostLine (the ONE single-line post) · bkshGuessPost
 * CALLED BY public/accounts.html (script tag, before cap-bank-sheet.js); cap-bank-sheet.js and cap-bank.js call it at run time (bkshLockNotice, bkshReadMonths, bkshAfterPost, bkshGuessAdd); its functions are global
 * FLOW      bankSheetOpen (cap-bank-sheet.js) → bkshReadMonths → bkshLockNotice (the band's notice) → bkshReopen / bkshLockMove → bkshLockRepaint
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS015
 * OWNER     cb-finance
 * RISK      money
 */
'use strict';
/* ── W15-85 · A LOCKED MONTH, SAID BEFORE ANY WORK ─────────────────────────────────────────────────────────────────────────────────
 * The month rows are the server's (GET /periods, kept by cap-books.js in BK.lk.info); bank-lock.js reads them for a day. The band says which months are locked and offers two ways on: reopen the month
 * (whoever the server says may: reopen.may, through the same unlock the Month lock page uses, with a reason) or post those lines in the next open month, noted. Nothing here is worked out twice. */
/** the month rows the controller reads: the server's rows of every year it holds, [] before they are read */
const bkshMonthRows = () => Object.keys((typeof BK !== 'undefined' && BK.lk && BK.lk.info) || {}).map((key) => BK.lk.info[key]);
async function bkshReadMonths() {
  try {
    if (typeof bkPeriodsLoad === 'function') await bkPeriodsLoad();
  } catch (failure) {
    bkFailedRead('bank-months', failure, tx('Could not read the locked months, so a locked month is told on its line.'), {}); /* the page still works: a locked month is then the server's answer on the line, as before */
  }
}
/** the locked months with lines in them, as the band words them: [{ key, label, name, by, at, may, next, count, moved, fy, period }] */
const bkshLockGroups = () => CBBankLock.groupsOf(BKSH.ctl && BKSH.ctl.view().items, BKSH.ctl && BKSH.ctl.movedMonths && BKSH.ctl.movedMonths());
/** the notice under the band for each locked month. Reopen is the owner's act. Posting in the next open month is the owner's, and the accountant's where the grant lets her post (the accountant does the books for the owner; the entry carries the firm's name) */
function bkshLockNotice() {
  const signedIn = bkshSignedIn(),
    owner = signedIn.role === 'owner',
    mayPost = typeof CBBankPost !== 'undefined' ? !CBBankPost.ownerRefusal(signedIn) : owner; /* P-E: who may post is decided ONCE, by the adapter's ownerRefusal (owner, the Bookkeeper, an adviser whose grant posts), never re-worked here */
  return bkshLockGroups()
    .map((group, at) => {
      const reopen = owner && group.may ? '<button data-cbsid="BKS014-B60" type="button" class="act" data-testid="bank-lock-reopen-' + at + '" data-gk="' + bkbE(group.key) + '" onclick="bkshReopen(this.dataset.gk)">' + bkbE(txf('Open {month} again', { month: group.name })) + '</button>' : '',
        move = mayPost && group.next && !group.moved ? '<button data-cbsid="BKS014-B61" type="button" class="act" data-testid="bank-lock-move-' + at + '" data-gk="' + bkbE(group.key) + '" onclick="bkshLockMove(this.dataset.gk, true)">' + bkbE(txf('Post in {month} instead', { month: group.next.name })) + '</button>' : '',
        back = mayPost && group.moved ? '<button data-cbsid="BKS014-B62" type="button" class="act" data-testid="bank-lock-undo-' + at + '" data-gk="' + bkbE(group.key) + '" onclick="bkshLockMove(this.dataset.gk, false)">' + bkbE(tx('Keep them out')) + '</button>' : '';
      return '<div class="bk-lock" role="status" data-testid="bank-lock-' + at + '"><span class="bk-lock-w">' + bkbE(group.moved ? CBBankLock.movedWords(group) : CBBankLock.noticeWords(group)) + '</span>' + reopen + move + back + '</div>';
    })
    .join('');
}
/** the page's band and lines follow a choice about a locked month */
function bkshLockRepaint() {
  const slot = bkbEl('bk_bandslot');
  if (slot) slot.innerHTML = bankFinish();
  if (typeof bkshTodo === 'function') bkshTodo();
  if (BANK_PAGE.lines) BANK_PAGE.lines.refresh();
  if (BKSH.ui && bkshEl('bks_lines')) bkshPaint();
  if (typeof bnoAgain === 'function') bnoAgain();
}
/** "Post in October instead" (on) or take it back (off) */
function bkshLockMove(key, on) {
  if (!BKSH.ctl) return;
  BKSH.ctl.moveLocked(key, !!on);
  bkshLockRepaint();
}
/** "Reopen September": the reason is asked first and kept (the Month lock page's own unlock); the month rows and the lines are read again */
function bkshReopen(key) {
  const group = bkshLockGroups().filter((one) => one.key === key)[0];
  if (!group) return;
  ui.dialog({
    mount: 'BKS014-U05', pop: 'POP092', titleText: txf('Open {month} again?', { month: group.label }),
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: peField('bk_lkwhy', 'Reason', peInput('bk_lkwhy', '', CBLockWords.reasonWords('hint'), 'text', ' maxlength="200" autocomplete="off"')) + '<div id="bk_lkout" class="pe-slot" role="alert"></div>',
    footerHtml: '<button data-cbsid="BKS014-B63" type="button" onclick="closeModal()">' + bkbE(tx('Cancel')) + '</button><button data-cbsid="BKS014-B64" type="button" class="pri" data-testid="bank-lock-reopen-go" data-gk="' + bkbE(key) + '" onclick="bkshReopenGo(this.dataset.gk)">' + bkbE(tx('Open again')) + '</button>'
  });
}
/** the Reopen press: the reason typed, the month opened again through the api, the sheet read again */
async function bkshReopenGo(key) {
  const group = bkshLockGroups().filter((one) => one.key === key)[0],
    reason = String(peVal('bk_lkwhy') || '').trim(),
    out = bkbEl('bk_lkout');
  if (!group) return closeModal();
  if (!reason) return void (out && (out.textContent = CBLockWords.reasonWords('missing')));
  try {
    await api('booksUnlock', { params: { fy: group.fy, p: group.period }, body: { reason, hard: false } });
  } catch (failure) {
    return void (out && (out.textContent = bkWhy(failure, tx('Could not change it'))));
  }
  closeModal();
  await bkshReadMonths();
  if (BKSH.ctl) BKSH.ctl.answer('ledger_read', Date.now());
  bkshLockRepaint();
  toast(txf('{month} is open again.', { month: group.label }));
}
/* ── ACC-461 · ADD AS GUESSED: the sheet's follow-ups after a post, and the one press that adds a SURE match ───────────────────────────────────────────────────────────────────────
 * The quick add builds no post and no body: it asks first (the native confirm: Cancel and Escape are the way out, nothing is sent), then calls the sheet's own only(key) + postReady, the call the Add button makes.
 * An added line is a normal books entry: it is taken back the way any added line is; no undo of its own. BKSH.posting is the one double-press guard (the Add button's own). The sentence and the button are drawn by bank-preview-ui-asks.js (sureBox). */
/**
 * BNK-new-10: the lines the owner just added from the sheet were CONFIRMED by the owner (the press named what it reached), so each is accepted as it comes back matched: the accept mark names the entry
 * it made, and the bank log no longer lists it as posted-not-accepted. The refs added in this sheet session are remembered here; nothing is accepted that the sheet did not post.
 */
function bkshNoteAdded() {
  const results = (BKSH.ctl && BKSH.ctl.view().results) || {},
    items = (BKSH.ctl && BKSH.ctl.view().items) || [];
  BKSH.added = BKSH.added || {};
  BKSH.movedAdded = BKSH.movedAdded || {};
  items.forEach((item) => {
    if (item.moveTo && results[item.key] && results[item.key].ok && results[item.key].entry_no) BKSH.movedAdded[item.key] = results[item.key].entry_no; /* posted in the next open month: its own accept mark names it below */
  });
  bkshBook().postedLocal = bkshBook().postedLocal || {};
  bkshKeepTaught(items, results);
  Object.keys(results).forEach((ref) => {
    if (results[ref] && results[ref].ok && !results[ref].held) {
      BKSH.added[ref] = true;
      if (results[ref].entry_no) bkshBook().postedLocal[ref] = results[ref].entry_no;
    }
  });
}
/** after lines were posted (the Add press and the quick add of a sure match, ONE function): note them, read the books and the rail again so the Bank view repaints, accept the owner's own adds, project again */
async function bkshAfterPost() {
  bkshNoteAdded();
  await bankRun();
  bkshAcceptAdded(); /* the owner's own adds read as accepted at once, whichever way the sheet is closed later */
  /* the Bank view reads the books and the rail again and repaints: its band and its counts follow what was posted (B4) */
  BKSH.ctl.answer('ledger_read', Date.now()); /* projects again over the books just read */
}
/** the ONE sentence for an add that broke part-way (the Add press and the quick add say it alike) */
const bkshSayAddFailed = () => bkshSay(CBBankWords.say('addBroke'), false);
/** SPD-1223: the controller's items by key, made once per items array (the controller makes a new array when it projects again, so the index is never stale): 2,000 lines asked a 2,000-long scan each (1.1 s self, 2.2 s with its callers); the first item of a key wins, as the scan did */
const BKSH_BY_KEY = new WeakMap();
function bkshItemByKey(items) {
  let index = BKSH_BY_KEY.get(items);
  if (!index) {
    index = new Map();
    items.forEach((one) => { const key = one.key; if (!index.has(key)) index.set(key, one); });
    BKSH_BY_KEY.set(items, index);
  }
  return index;
}
/** the item of a key on the sheet's controller, with its result */
function bkshGuessItem(key) {
  const model = BKSH.ctl ? BKSH.ctl.view() : { items: [], results: {} };
  return { item: bkshItemByKey(model.items || []).get(key) || null, result: (model.results || {})[key] }; /* SPD-1223: one index per items array, not a scan per key (10,000 lines: 9 s a filter) */
}
/** FW3-01 A: the post, with the owner's answers copied FIRST: the controller drops a line's taught rule when it projects again after the post, so bkshKeepTaught reads this copy */
function bkshPostReady(hold) {
  BKSH.taughtBefore = Object.assign({}, (BKSH.ctl.view() || {}).taught || {});
  return BKSH.ctl.postReady(() => {}, hold);
}
/** ONE line posted through the sheet's own postReady (the Add button's call): only this key, no follow-ups; the previous single-line setting comes back. The caller holds the BKSH.posting guard. Returns postReady's answer. Every add (Add as guessed, a group Yes) goes through this and nowhere else */
async function bkshPostLine(key, hold) {
  const before = BKSH.ctl.only();
  BKSH.ctl.only(key);
  try {
    return await bkshPostReady(hold);
  } finally {
    BKSH.ctl.only(before);
  }
}
/** the one add, after the owner said yes: only this line, the sheet's own postReady, the sheet's own follow-ups */
async function bkshGuessPost(key) {
  const found = bkshGuessItem(key);
  if (BKSH.posting || !CBBankPreviewUIAsks.sureOf(found.item, found.result)) return;
  BKSH.posting = true;
  bkshPaint();
  try {
    const done = await bkshPostLine(key);
    if (bkshNothingSent(done)) return;
    await bkshAfterPost();
    bkshSay(bkshAddedWords(done), !done.failed);
  } catch (failure) {
    bkQuiet('bank-sheet-guess-add', failure);
    bkshSayAddFailed();
  }
  BKSH.posting = false;
  bkshPaint();
}
/** the press on "Add as guessed": the sure match is checked again, then the owner is asked with the books effect in words */
function bkshGuessAdd(key) {
  const found = bkshGuessItem(key),
    sure = CBBankPreviewUIAsks.sureOf(found.item, found.result);
  if (!sure) return { ok: false, line: true, why: tx('This line has changed, so it is not a sure match any more. Use the answers under it.') };
  if (typeof confirmAsk !== 'function') return { ok: false, line: true, why: tx('This starts after an update.') };
  confirmAsk(tx('Add this line as guessed?'), '<p>' + bkbE(CBBankPreviewUIAsks.sureWords(sure, (minor) => fmtMoney({ amount_minor: minor, currency: bkCur() }))) + '</p>', tx('Add as guessed'), () => bkshGuessPost(key));
  return { ok: true };
}
