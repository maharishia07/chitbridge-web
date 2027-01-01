/* app/bank-one.js — the bank on ONE screen, at its own address #bank-one/<account code>/<YYYY-MM> (28 Dec 2026; drawing shots/walk-1225/ACCEPTED-bank-one-screen-1228.html). Part 1: the figures and the lines.
 * ID        BKS014
 * OWNS      bnoAt(hash) · bnoDrawn(host) (the page) · bnoTopHtml (bank says · books say · difference · money to post) · bnoListHtml (To do, or In your books) · bnoSignHtml (the month's sign-off) · the keys Esc and Enter
 * CALLED BY bank-hub-tabs.js bankHubDrawn (before every other drawing of the Bank); the row under a line is bank-one-line.js; a press is bank-one-choices.js bnoPress
 * FLOW      the address ──▶ the month's kept statement, read by the page's ONE reader (bankStmtReadFile) ──▶ BANK_PAGE rows and the sheet's controller ──▶ drawn here; the older Bank drawing below is hidden
 * ⭐ NOTHING IS WORKED OUT HERE: figures = bankFigures, lines and their standing = bkbLineRows over the WHOLE file, money to post = bulkSums over every line still to do.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (shows what will be posted)
 */
'use strict';
const BANK_ONE = { tab: 'todo', open: '', find: '', asked: '', said: '', unread: '', keep: {}, refund: null, file: '', chosen: {}, addown: '', refused: '', progress: '', old: false, pick: null, host: null, show: 100, ticked: {} };
const BNO_TODO = ['need', 'lock', 'ready'];
/** the account and month the address names, or null when this is not the one-screen page */
function bnoAt(hash) {
  const found = /^#\/?bank-one\/([^/]+)\/(\d{4}-\d{2})$/.exec(String(hash == null ? location.hash : hash));
  return found ? { code: decodeURIComponent(found[1]), month: found[2] } : null;
}
/** the statement of the month on the page: the one the person chose; else the oldest with lines to post; else the newest. Kept while the address stands, so posting the last line does not change the page under the hand */
function bnoFile(account, month) {
  const files = bnoFiles(account, month), key = account.account_id + '/' + month;
  if (BANK_ONE.chosen.key !== key || !files.some((file) => file.id === BANK_ONE.chosen.id)) {
    const waits = files.filter((file) => file.open_lines > 0 || file.open_lines === null).pop();
    BANK_ONE.chosen = { key, id: ((files.length > 1 && waits) || files[0] || {}).id };
  }
  return files.filter((file) => file.id === BANK_ONE.chosen.id)[0] || null;
}
/** another statement of the month is read: what stood open on the first is left */
function bnoChoose(id) {
  if (id === BANK_ONE.chosen.id) return;
  Object.assign(BANK_ONE, { chosen: { key: BANK_ONE.chosen.key, id }, open: '', pick: null, refused: '', said: '', ticked: {}, tab: 'todo' });
  bnoAgain();
}
/** the month's kept statements of the account, the newest first */
function bnoFiles(account, month) {
  return bkhKept(bkstNow().data).filter((file) => file.account_id === account.account_id && String(file.period_from || '').slice(0, 7) <= month && String(file.period_to || '').slice(0, 7) >= month)
    .sort((a, b) => String(b.period_to).localeCompare(String(a.period_to)));
}
/** more than one statement in the month: a dropdown beside the month, each by its days and what it still has to post */
function bnoFilesHtml(account, month) {
  const files = bnoFiles(account, month);
  if (files.length < 2) return '';
  const days = (file) => (file.period_from === file.period_to ? bnoDay(file.period_to) : bnoDay(file.period_from) + ' – ' + bnoDay(file.period_to));
  const toPost = (file) => (file.open_lines > 0 ? txf('{n} to post', { n: file.open_lines }) : ''); /* the server's own count of one file, never added up here */
  const options = files.slice().reverse().map((file) => [file.id, [days(file), toPost(file)].filter(Boolean).join(' · ')]);
  return CBTopRow.html({ testid: 'bno-files', menus: [{ key: 'bno_file', label: tx('Statement'), value: BANK_ONE.chosen.id, options, testid: 'bno-file', plain: true, bare: true }] }) + bnoFilesSaid(files);
}
/** read the month's file once per address; the reader repaints the page when the lines are there */
function bnoRead(at, file) {
  const key = at.code + '/' + at.month + '/' + file.id;
  if (BANK_ONE.asked === key) return;
  BANK_ONE.asked = key;
  BANK_ONE.file = file.id;
  const gone = () => { if (!bnoRows(at) && bnoAt()) { BANK_ONE.unread = key; BANK_ONE.want = ''; bnoAgain(); } };
  Promise.resolve(bankStmtReadFile(file.id)).then(() => bankPageNow().primed).then(() => { if (BANK_ONE.chosen.id !== file.id) BANK_ONE.asked = ''; /* an earlier choice landed last: the chosen one is read again */ }).then(bnoAgain).then(() => setTimeout(gone, 3000)).catch((failure) => { bkQuiet('bank-one-read', failure); gone(); });
  setTimeout(gone, 40000); /* a read that never answers is said too */
}
/** draw the one-screen page into the Bank's host: true when the address asks for it (nothing else is then drawn) */
function bnoDrawn(host) {
  const at = bnoAt();
  if (!at || !bkstNow().data) return false;
  bnoStyle();
  const screen = bnoBox(host);
  const account = bkhAccountByCode(at.code), file = account && bnoFile(account, at.month);
  if (!file) {
    screen.innerHTML = '<div class="pe-warn" data-testid="bno-none">' + bkbE(account ? txf('No statement for {month}.', { month: bnoMonth(at.month) }) : tx('There is no bank account under this code.')) + '</div>';
    return true;
  }
  if (BANK_ONE.saidOn && BANK_ONE.saidOn !== file.id) BANK_ONE.said = ''; BANK_ONE.saidOn = file.id; /* what was said belongs to the statement it was said on */
  bnoRead(at, file);
  bnoReadPosted(at);
  if (bnoOpening(at)) return true;
  const oldList = screen.querySelector('.bno-list'), scrollAt = oldList ? oldList.scrollTop : 0;
  CBOpenBox.keep(screen, { head: '.bno-row.on', key: 'data-bno-line', fill: (body) => { body.innerHTML = bnoInside(); } }, () => { screen.innerHTML = bnoPageHtml(at, account); });
  bnoOpenBox(screen); /* a line opened by this paint; one that stood open already is open again */
  bnoFit(screen, scrollAt);
  bnoReadHolds();
  return true;
}
/** the auditor's holds on the suppliers of these lines, read once each; a read that fails is read again, and the press asks once more (cap-bank-post stopHeld) */
function bnoReadHolds() {
  const ctl = bkshNow().ctl;
  if (ctl && ctl.readHolds) ctl.readHolds().then((more) => { if (more) bnoAgain(); }, (failure) => cbQuiet('bank-one: the bills on hold could not be read', failure));
}
/** on a desk screen the page is the window's height: only the list scrolls, kept where it was, and the open line is brought to where its Post is seen. A phone scrolls as a page */
function bnoFit(frame, at) {
  const list = frame.querySelector('.bno-list');
  frame.style.height = '';
  if (!list || window.innerWidth <= 600) return void bnoSeen(frame);
  frame.style.height = Math.max(360, window.innerHeight - frame.getBoundingClientRect().top - window.scrollY - 12) + 'px';
  list.scrollTop = at;
  const open = list.querySelector('.cbo-row'), row = list.querySelector('.bno-row.on');
  if (!open) return;
  const head = list.querySelector('thead').offsetHeight, box = list.getBoundingClientRect(), below = open.getBoundingClientRect().bottom - box.bottom;
  if (below > 0) list.scrollTop += Math.min(below + 6, row.getBoundingClientRect().top - box.top - head);
}
window.addEventListener('resize', () => bnoAgain());
/** the page's own box beside the older Bank's: while the address is this page, only this box shows (the older parts may repaint as they like) */
function bnoBox(host) {
  const view = host.parentNode;
  view.classList.add('bno-on');
  document.body.classList.add('bno-page');
  let hostBox = view.querySelector(':scope > #bno_host');
  if (!hostBox) {
    hostBox = document.createElement('div');
    hostBox.id = 'bno_host';
    hostBox.onclick = bnoPress;
    hostBox.onchange = bnoLineChanged;
    hostBox.oninput = bnoTyped;
    CBTopRow.bind(hostBox, { pick: bnoLedgerPicked, remove: () => {} });
    view.appendChild(hostBox);
    if (window.CBUnsaved) CBUnsaved.form({ key: 'bno-line', dirty: () => !!BANK_ONE.pick && !!bnoAt() && hostBox.isConnected });
  }
  BANK_ONE.host = hostBox;
  return hostBox;
}
/* Esc closes the open line: from its head, from its box, or with nothing in particular in focus (a paint takes the focus); a dropdown or a dialog that is open keeps its own Esc */
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !bnoEscHere(event)) return;
  event.preventDefault();
  const key = BANK_ONE.open;
  BANK_ONE.open = '';
  BANK_ONE.pick = null;
  BANK_ONE.refused = '';
  bnoAgain();
  const line = Array.prototype.filter.call(BANK_ONE.host.querySelectorAll('[data-bno-line]'), (one) => one.getAttribute('data-bno-line') === key)[0];
  if (line) line.focus();
});
/** whether an Esc is this page's: a line is open, no dialog, and the focus is on that line or nowhere */
function bnoEscHere(event) {
  if (event.defaultPrevented || !BANK_ONE.open || !bnoAt() || !BANK_ONE.host || document.querySelector('dialog[open]')) return false;
  const on = event.target;
  return on === document.body || (BANK_ONE.host.contains(on) && !!on.closest('.cbo-head, .cbo-body') && !on.closest('.cbtr'));
}
/* Enter posts the open line when its Post is ready: never from a box one types or chooses in, nor on a button (which does its own) */
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.repeat || !BANK_ONE.open || !bnoAt() || !BANK_ONE.host) return;
  const post = !bnoTypingOn(event.target) && !document.querySelector('dialog[open]') && BANK_ONE.host.querySelector('[data-bno-post]:not([disabled])');
  if (post) { event.preventDefault(); post.click(); }
});
/** a box one types or chooses in, a button or a list tick: Enter there is its own */
function bnoTypingOn(on) {
  if (!on) return false;
  if (/^(SELECT|TEXTAREA|BUTTON|A)$/.test(on.tagName)) return true;
  return (on.tagName === 'INPUT' && on.type !== 'checkbox') || !!(on.hasAttribute && on.hasAttribute('data-bno-tick'));
}
/** leave the page for the list of accounts */
function bnoLeave() {
  if (!bnoAt()) return;
  history.pushState(null, '', '#bank');
  bnoTearDown();
  bnoHome();
}
/** the Bank's list of accounts, drawn */
function bnoHome() {
  if (typeof bankMenuHome === 'function') bankMenuHome();
  if (typeof bankStmtPaint === 'function') bankStmtPaint();
}
/** this page's box goes and the older Bank has its room back */
function bnoTearDown() {
  const section = document.getElementById('bno_host');
  if (!section) return;
  section.parentNode.classList.remove('bno-on');
  document.body.classList.remove('bno-page');
  section.remove();
  BANK_ONE.host = null;
  BANK_ONE.open = '';
  BANK_ONE.pick = null;
  BANK_ONE.keep = {};
}
/** the switch: off unless this site turns it on (config.js, window.CB_BANK_ONE) */
const bnoSwitchOn = () => window.CB_BANK_ONE === true;
/** every press of the Bank list that opens an account, with the switch on: this page for `month` when a statement ends in it, else for the month of the account's last statement; false leaves the press to the old flow (no statement, or the list opened at #bank-old) */
function bnoOpenFromList(code, month) {
  if (/^#\/?bank-old/.test(location.hash)) BANK_ONE.old = true; /* the older pages keep to themselves until the page is loaded again */
  if (!bnoSwitchOn() || BANK_ONE.old) return false;
  const account = bkhAccountByCode(code);
  const months = account ? bkhKept(bkstNow().data).filter((file) => file.account_id === account.account_id).map((file) => String(file.period_to || '').slice(0, 7)).sort() : [];
  if (!months.length) return false;
  location.hash = '#bank-one/' + encodeURIComponent(code) + '/' + (months.includes(month) ? month : months.pop());
  return true;
}
/* the address moves without the view being made again: draw when it becomes this page, give the older Bank its room back when it leaves */
window.addEventListener('hashchange', () => {
  const older = document.getElementById('bk_stmts'), own = document.getElementById('bno_host');
  if (bnoAt()) { if (older) bnoDrawn(older); return; }
  if (!own) return;
  bnoTearDown();
  if (/^#\/?bank$/.test(location.hash)) bnoHome(); /* the browser's Back lands on the list of accounts, not on the older page of the last one read */
});
/** what the server says was posted for this account and month, by the line's reference: read once per address, and again after a post */
function bnoReadPosted(at) {
  const key = at.code + '/' + at.month;
  if (BANK_ONE.postedKey === key) return;
  BANK_ONE.postedKey = key;
  BANK_ONE.posted = {};
  BANK_ONE.waits = {};
  const year = Number(at.month.slice(0, 4)), last = new Date(Date.UTC(year, Number(at.month.slice(5)), 0)).getUTCDate();
  bnoReadWaits(key, at.month + '-01', at.month + '-' + last);
  api('booksBankLog', { query: { account: at.code, from: at.month + '-01', to: at.month + '-' + last, detail: 1, marks_limit: 0 }, fresh: true }) /* only what was posted: with no marks asked the answer is not a first page */
    .then((log) => { ((log && log.posted) || []).forEach((entry) => { BANK_ONE.posted[entry.ref] = entry; }); bnoAgain(); })
    .catch((failure) => { BANK_ONE.postedKey = ''; BANK_ONE.said = cbRefusalSaid(failure, tx('What was posted could not be read.')); bkQuiet('bank-one-posted', failure); });
}
/** the month's purchases that wait for a tax invoice, by entry number: the server's own list (GET /attention, kind flag). A seat that may not read it sees no such list */
function bnoReadWaits(month, from, to) {
  api('booksAttention', { query: { from, to, kind: 'flag', page: 1, limit: 200 }, fresh: true })
    .then((answer) => { if (BANK_ONE.postedKey.slice(-month.length) !== month) return; ((answer && answer.entries) || []).forEach((entry) => { BANK_ONE.waits[entry.entry_no] = entry; }); bnoAgain(); })
    .catch((failure) => { if (failure.status !== 403) BANK_ONE.said = cbRefusalSaid(failure, tx('What was posted could not be read.')); bkQuiet('bank-one-waits', failure); }); /* 403: a seat without this list sees none */
}
/** the entry number a line stands in the books under; '' when none is known */
function bnoNumber(row) {
  const own = bankLineEntries(bankStatementLineOf(row))[0], posted = bnoPosted(row);
  return (own && own.entry_no) || (posted && posted.entry_no) || '';
}
/** was the line posted to Suspense: the posted entry names a ledger whose role is suspense */
function bnoParked(row) {
  const codes = (bankPageNow().accts || []).filter((acct) => acct.role === 'suspense').map((acct) => String(acct.code));
  return ((bnoPosted(row) || {}).ledgers || []).some((leg) => codes.indexOf(String(leg.code)) >= 0);
}
const bnoWaits = (row) => (BANK_ONE.waits || {})[bnoNumber(row)] || null;
/** the lines of the chosen list */
const bnoShown = (todo, done, early) => ({ todo, sus: done.filter(bnoParked), proof: done.filter(bnoWaits), before: early }[BANK_ONE.tab] || done);
/** what a posted line still owes, said after its ledger */
const bnoOwes = (row) => (bnoWaits(row) ? ' · ' + tx('waiting for proof') : '');
/** "Tax invoice held" for one entry, through the ONE confirm door the return page uses; the server decides who may say it, in words */
async function bnoConfirm(id) {
  if (!EP.booksTaxInvoiceConfirm) EP.booksTaxInvoiceConfirm = { m: 'POST', p: '/api/books/tax-invoice/confirm', ok: 'y' };
  try {
    const done = await api('booksTaxInvoiceConfirm', { body: { entry_ids: [id] } });
    BANK_ONE.said = (done && done.said) || '';
    BANK_ONE.postedKey = '';
    BANK_ONE.open = '';
  } catch (failure) {
    BANK_ONE.said = (failure && failure.message) || tx('Could not be confirmed');
    bkQuiet('bank-one-confirm', failure);
  }
  bnoAgain();
}
/** the posted entry of a line, or null */
function bnoPosted(row) {
  const ref = row.raw && bkshNow().refs ? bkshNow().refs[row.raw.i] : '';
  return (BANK_ONE.posted && (BANK_ONE.posted[ref] || (row.item && BANK_ONE.posted[row.item.key]))) || null;
}
/** a line's entry taken back, or its "same payment" mark: the old page's own press (the Day book's Reverse question, a reason asked); a posted list read before it is read again */
function bnoUndo(key) {
  const row = bkbLineRows().filter((one) => one.item && one.item.key === key)[0];
  if (!row || !bankMayUndo(row)) return;
  BANK_ONE.postedKey = '';
  bankUndo(row);
}
/** the ledger of a posted entry: the largest of its ledgers other than the statement account, and whether a rule or a person posted it */
function bnoPostedWords(entry, code) {
  const size = (leg) => leg.dr_minor || leg.cr_minor || 0;
  const names = (entry.ledgers || []).filter((leg) => String(leg.code) !== String(code)).sort((a, b) => size(b) - size(a)).map((leg) => bflNamed(leg.code, leg.name)).join(' + ');
  return names ? names + ' · ' + (entry.by === 'rule' ? tx('by rule') : tx('by hand')) : '';
}
/** the lines of the file as the page's own rows, or null while the file is being read */
function bnoRows(at) {
  if (bankPageNow().fileId && bankPageNow().fileId !== BANK_ONE.chosen.id) return null; /* the statement before the chosen one is still held: its lines are not the chosen one's */
  if (String(bankPageNow().acct) !== at.code || !bkshNow().ctl || bkshNow().key !== bkshKey() || !(bankPageNow().rows || []).length) return null;
  return bkbLineRows();
}
/** the whole page: the head, then the figures and the lines, or one line that says they are being read */
function bnoPageHtml(at, account) {
  if (bnoRows(at)) { bnoHeld(); bnoWanted(); }
  const rows = bnoRows(at), sign = rows ? bnoSignHtml() : { tools: '', said: '', why: '' };
  const head = '<div class="bno-bar">' + bnoTitleHtml(at, account) + sign.tools + '</div>';
  if (!rows) return head + bnoWaitHtml(at);
  const todo = rows.filter((row) => BNO_TODO.indexOf(row.status) >= 0 && row.item), early = rows.filter((row) => row.status === 'opening'), done = rows.filter((row) => BNO_TODO.indexOf(row.status) < 0 && row.status !== 'opening'); /* before the books start: not to post and not posted */
  const elsewhere = bnoElsewhere();
  bnoKeepCounts(todo, elsewhere);
  return head + bnoTopHtml(todo, elsewhere) + bnoAskedHtml(rows) /* what the statement asks, right under the figures it explains */ + bkshLockNotice() /* a locked month: its words and its two presses, the Add sheet's own */ + bnoSameHtml() +
    bnoTabsHtml(todo.concat(elsewhere), done, bnoTickedHtml() || bnoSaidHtml() + bnoAllSaid() + sign.why, early.length) + bnoAllHtml() +
    sign.said + bnoListHtml(BANK_ONE.tab === 'todo' ? bnoMerged(todo, elsewhere) : bnoShown(todo, done, early));
}
/** one button of this screen, drawn by the shared part; the one press handler reads its data-bno-* mark */
const bnoButton = (testid, words, data, more) => ui.action('command', Object.assign({ mount: 'BKS014-U09', key: testid, label: words, verb: 'OPEN', effect: 'none', size: 'compact', testid, data, surface: 'own', cls: 'btn' }, more));
/** the page's title: the way back, the account and the month, and its statement files */
function bnoTitleHtml(at, account) {
  return '<button type="button" data-cbsid="CMP005" class="btn" data-bno-back data-testid="bno-back" aria-label="' + bkbE(tx('Bank')) + '" title="' + bkbE(tx('Bank')) + '">←</button><h2 class="bno-h" data-testid="bno-head"><span>' + bkbE(account.name) + '</span><small>, ' + bkbE(bnoMonth(at.month)) + '</small></h2>' + bnoFilesHtml(account, at.month);
}
/** the words the app's notice line holds; '' when it holds none */
function bnoNotice() {
  const notice = document.getElementById('bk_out');
  return notice && notice.textContent ? notice.textContent : '';
}
/** what stands under the head while there are no rows: the statement could not be read, or is being read */
function bnoWaitHtml(at) {
  if (BANK_ONE.unread.indexOf(at.code + '/' + at.month + '/') === 0) return '<p class="pe-warn" data-testid="bno-unread" role="alert">' + bkbE(tx('The statement could not be read.')) + ' ' + bnoButton('bno-retry', tx('Try again'), { 'bno-retry': '' }, { verb: 'RELOAD' }) + '</p>';
  return '<p class="pe-note" data-testid="bno-reading" role="status">' + bkbE(tx('Reading the statement…')) + '</p>' + (bnoNotice() ? '<p class="pe-warn">' + bkbE(bnoNotice()) + '</p>' : '');
}
/** the app's notice and what this page last did, beside the lists' names */
function bnoSaidHtml() {
  const notice = bnoNotice().trim();
  return (notice ? '<span class="pe-note" data-testid="bno-notice">' + bkbE(notice) + '</span>' : '') +
    (BANK_ONE.said ? '<span class="pe-note" data-testid="bno-said" role="status">' + bkbE(BANK_ONE.said) + '</span>' : '');
}
/** the month's sign-off as the old page offers it: the same button with the same holds and words, the sign-off said once made */
function bnoSignHtml() {
  if (typeof bankStoreSignButton !== 'function') return { tools: '', said: '', why: '' };
  const made = document.createElement('div');
  made.innerHTML = bnoBare(bankStoreSignButton()); /* its own words under it name another statement that holds it, and a refusal */
  made.querySelectorAll('[data-testid="bank-signoff-other-read"]').forEach((button) => { button.removeAttribute('onclick'); button.setAttribute('data-bno-file', button.getAttribute('data-file')); }); /* read here, on this page */
  const press = made.querySelector('button');
  const pressed = press && press.parentNode === made ? press.outerHTML : '';
  const reason = pressed ? bnoSignReason(made, press) : '';
  if (pressed) press.remove();
  const tools = '<span class="bno-tools" data-testid="bno-sign">' + pressed + bnoSignMore() + '</span>';
  return { why: reason ? '<span class="pe-note" data-testid="bno-signoff-why">' + bkbE(reason) + '</span>' : '', tools, said: bnoSignSaid(made) };
}
/** why the sign-off button is shut, when the words under it do not already say it */
function bnoSignReason(made, press) {
  if (!press.disabled || made.querySelector('[data-testid="bank-signoff-why"]')) return '';
  const open = bankStoreOpenLines();
  if (open) press.title = txn('{n} line still to post', '{n} lines still to post', open, { n: open }); /* the To post button says the number; the shut button says why when pointed at */
  return open ? '' : press.title;
}
/** the month's More menu: add a statement, print, download */
function bnoSignMore() {
  const report = bankPageNow().brs && bankPageNow().brs.ok;
  const options = (typeof bkaMay === 'function' && bkaMay() ? [['add', tx('Add a statement')]] : []).concat(report ? [['print', tx('Print')], ['csv', tx('Download')]] : [], bnoNarrow() && bnoUndoAllMay() ? [['undoall', tx('Undo this statement')]] : [], bnoSignedOver() ? [['reopen', tx('Re-open sign-off')]] : []);
  return options.length ? CBTopRow.html({ testid: 'bno-month', menus: [{ key: 'bno_month', label: tx('More'), said: tx('More'), value: '', options, testid: 'bno-month-more', plain: true }] }) : '';
}
/** the signed month on the page, for a seat that may re-open it; the sign-offs are read once where the page has not yet */
function bnoSignedOver() {
  const at = bnoAt(), account = at && bkhAccountByCode(at.code);
  if (!account || typeof bkhMayReopen !== 'function' || !bkhMayReopen()) return null;
  if (!BANK_HOME.signed[account.account_id] && !BANK_ONE.signedAsked) { BANK_ONE.signedAsked = true; bankHomeSigned().then(() => { if (!BANK_HOME.known) setTimeout(() => { BANK_ONE.signedAsked = false; }, 30000); /* not read: asked again later */ bnoAgain(); }, (failure) => bkQuiet('bank-one-signed', failure)); }
  return bhuSignedOver(account.account_id, at.month);
}
/** More's press: the newest sign-off first, as the undo box's button does */
function bnoReopen() {
  const over = bnoSignedOver();
  if (!over) return;
  bhuReopen(over); /* the reason box names the month it opens, the newest one first */
}
/** may the whole statement's posting be taken back from here: on the Posted view, with something posted. A button beside the views; on a phone, a choice under More */
const bnoUndoAllMay = () => BANK_ONE.tab === 'books' && !!BANK_ONE.file && !bkbReadOnly() && bkbLineRows().some((row) => BNO_TODO.indexOf(row.status) < 0);
/** what is said under the head once signed, with what is in Suspense under it, as the reconciliation card says it */
function bnoSignSaid(made) {
  const parked = typeof bankStoreSignedWords === 'function' && bankStoreSignedWords() ? bankStoreCaveatHtml() : '';
  return made.innerHTML.trim() || parked ? '<div class="bno-signed" data-testid="bno-sign-said">' + made.innerHTML + parked + '</div>' : '';
}
/** Print: the Bank's own reconciliation card (bankBrsPaint) in a box that shows on paper only, then its own Print press (bankBrsPrint). First in the body, so the card's ids are this box's */
function bnoPrint() {
  const old = document.getElementById('bno_print');
  if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'bno_print';
  box.innerHTML = '<div id="bk_brs"></div>';
  document.body.insertBefore(box, document.body.firstChild);
  bankBrsPaint();
  window.addEventListener('afterprint', () => box.remove(), { once: true });
  bankBrsPrint();
}
/** to Add a statement, the Bank's own page; this page gives its room back first */
function bnoAdd() {
  bnoTearDown();
  bankAddOpen();
}
/** "04 Nov" for a line; "November 2026" for the page's month */
const bnoDay = (date) => (date ? CBShopTime.day(String(date).slice(0, 10), { day: '2-digit', month: 'short', year: undefined }) : ''); /* no-year-ok: the month list stands under a title that names the month and the year */
/** every other date on the page may lie in another year (a nearby entry, a sale, a receipt, a bill), so it says the year */
const bnoDate = (date) => CBShopTime.day(String(date).slice(0, 10), { day: '2-digit', month: 'short', year: 'numeric' });
const bnoMonth = (month) => CBShopTime.day(month, { month: 'long' });
/** a total as the drawing writes it: the figure and its sign; the currency is the account's own and is not repeated */
const bnoSigned = (minor) => (minor < 0 ? '-' : '') + bkbFig(Math.abs(minor), undefined).replace(/^[^0-9]+/, '');
/** a difference: exactly nil is green with a tick, anything else red without one; a figure not yet read is left plain. The word is for a screen reader */
function bnoAgree(testid, label, minor) {
  if (!Number.isSafeInteger(minor)) return bnoFigure(testid, label, '', '');
  const agrees = minor === 0; /* sum-ok: a test for nil, nothing is added */
  return '<div data-testid="bno-' + testid + '"><span>' + bkbE(label) + '</span><b class="' + (agrees ? 'bno-g' : 'bno-x') + '">' + bkbE(bnoSigned(minor)) + (agrees ? ' <span aria-hidden="true">✓</span>' : '') + '<span class="sr-only"> ' + bkbE(agrees ? tx('agrees') : tx('does not agree')) + '</span></b></div>';
}
/** one figure of the top row */
const bnoFigure = (testid, label, value, cls) => '<div data-testid="bno-' + testid + '"><span>' + bkbE(label) + '</span><b class="' + (cls || '') + '">' + bkbE(value) + '</b></div>';
/** bank says · books say · difference (the Bank's own figures), then money in and out still to post (every line to do, added by the Bank's one adder) */
function bnoTopHtml(todo, elsewhere) {
  const figures = bankFigures(), sums = bulkSums(todo.map((row) => row.item).concat(bnoFarItems(elsewhere))), money = (minor) => bnoSigned(minor || 0), brs = bankPageNow().brs;
  return '<div class="bno-top" data-testid="bno-top">' + (figures ? bnoFigure('bank', tx('Bank says'), money(brs.bank_balance_minor)) + bnoFigure('books', tx('Books say'), money(brs.book_balance_minor)) + bnoAgree('gap', tx('Difference'), brs.gap_minor) : '') +
    bnoFigure('in', tx('Money in, to post'), money(sums.in)) + bnoFigure('out', tx('Money out, to post'), money(sums.total)) +
    (figures ? bnoAgree('after', tx('Difference once posted'), brs.difference_minor) : '') + '</div>'; /* the books' own unexplained figure, always: what would be left once every open line of the account is posted */
}
/** the lists, each with its count (In Suspense and Waiting for proof only when the month has such a line), and the box that finds a line */
function bnoTabsHtml(todo, done, said, early) {
  const tab = (id, words, count, more) => '<button type="button" data-cbsid="CMP005" class="btn' + (BANK_ONE.tab === id ? ' pri' : '') + '" data-bno-tab="' + id + '" data-testid="bno-tab-' + id + '" aria-pressed="' + (BANK_ONE.tab === id) + '">' + bkbE(words) + ' ' + count + (more || '') + '</button>';
  const parked = done.filter(bnoParked).length, waiting = done.filter(bnoWaits).length; /* sum-ok: two counts of lines, shown on their list buttons */
  return '<div class="bno-nav">' + tab('todo', tx('To post'), todo.length) + tab('books', tx('Posted'), done.length, bnoByRules(done)) + (early || BANK_ONE.tab === 'before' ? tab('before', tx('Before your books'), early) : '') +
    (parked || BANK_ONE.tab === 'sus' ? tab('sus', tx('In Suspense'), parked) : '') + (waiting || BANK_ONE.tab === 'proof' ? tab('proof', tx('Waiting for proof'), waiting) : '') +
    (!bnoNarrow() && bnoUndoAllMay() ? bnoButton('bno-undo-all', tx('Undo this statement'), { 'bno-undoall': '' }, { verb: 'REMOVE', effect: 'commit', confirmedBy: 'page' }) : '') +
    '<div class="bno-said">' + said + '</div>' +
    '<input data-cbsid="CMP005" class="inp" id="bno_find" data-testid="bno-find" placeholder="' + bkbE(tx('Find a line')) + '" aria-label="' + bkbE(tx('Find a line')) + '" value="' + bkbE(BANK_ONE.find) + '"></div>';
}
/** what the find box leaves of a list */
function bnoFound(rows) {
  const wanted = BANK_ONE.find.toLowerCase();
  return wanted ? rows.filter((row) => (row.narration + ' ' + bnoNames(row)).toLowerCase().indexOf(wanted) >= 0) : rows;
}
/** the lines of the list, the open one with its entry row under it; long lists come in pages of 100 */
function bnoListHtml(rows) {
  const found = bnoFound(rows);
  const keys = bnoTickable().map((item) => item.key), lines = found.slice(0, BANK_ONE.show).map((row) => bnoRowHtml(row, keys)).join('');
  const none = '<tr><td colspan="5" class="pe-note">' + bkbE(BANK_ONE.tab === 'todo' && !BANK_ONE.find ? tx('Nothing left to post.') : tx('Nothing here.')) + '</td></tr>';
  return '<div class="bno-list"><table data-testid="bno-list"><thead><tr><th>' + bkbE(tx('Date')) + '</th><th>' + bnoTickAllHtml(keys) + bkbE(tx('Bank transaction')) + '</th><th class="r">' + bkbE(tx('Money in')) + '</th><th class="r">' + bkbE(tx('Money out')) + '</th><th>' + bkbE(tx('Ledger and narration')) + '</th></tr></thead><tbody>' + (lines || none) + '</tbody></table></div>' +
    (found.length > BANK_ONE.show ? bnoButton('bno-more', txf('Show more ({left} left)', { left: found.length - BANK_ONE.show }), { 'bno-more': '' }) : '');
}
/** the ledger column: what was posted on a line in the books, else the guess; "choose" only on a line still to do */
function bnoLedgerWords(row) {
  if (row.status === 'opening') return bkbE(tx('Before your books'));
  const todo = BNO_TODO.indexOf(row.status) >= 0, posted = todo ? null : bnoPosted(row);
  if (posted) return (bnoPostedWords(posted, String(bankPageNow().acct)) || bnoNames(row)) + bnoOwes(row);
  if (todo) return bnoTodoWords(row);
  if (row.item && row.item.state === 'in_books') return bnoNames(row) || tx('Already in your books');
  return bnoNames(row);
}
/** a line still to do: the entries it may already be, else the guess, else "choose" */
function bnoTodoWords(row) {
  const near = bnoNear(row.item);
  if (!near.length) return bnoNames(row) || tx('choose');
  return near.length === 1 ? tx('Already in your books') + ': ' + bnoEntryWords(near[0]) : txf('Already in your books? {n} entries could be this one', { n: near.length });
}
/** "choose" is drawn as the dropdown it opens; anything else as its words */
const bnoLedgerCell = (words) => (words === tx('choose') ? '<span class="bno-choose">' + bkbE(tx('Choose')) + ' ▾</span>' : bkbE(words));
/** the mark of the rule that suggested a line still to do; '' when the suggestion is no rule's. A press opens that rule on the Bank rules page */
function bnoRuleMark(row) {
  const rule = bnoRuleOf(row), name = rule ? bnoRuleName(rule) : '';
  return name ? '<div>' + bnoButton('bno-rule', txf('by the rule {name}', { name }), { 'bno-rule': rule.id }, { cls: 'bno-mark' }) + '</div>' : '';
}
/** the saved rule that suggested a line still to do: the rules page's own answer, written or taught */
function bnoRuleOf(row) {
  if (BNO_TODO.indexOf(row.status) < 0 || !row.item || row.item.rule !== 'learned' || !row.item.line) return null;
  const rule = bkpSpeaks(row.item.line).rule;
  return rule && !rule.from_books ? rule : null;
}
/** a rule's name on the line: its first words, else its conditions, else what it looks for */
function bnoRuleName(rule) {
  const first = (((rule.when || {}).text) || [])[0] || {};
  return first.value || (first.values || [])[0] || (rule.when ? bkwWhenWords(rule.when) : String(rule.has || '').toUpperCase());
}
/** to the Bank rules page: a written rule's form opens, a taught answer's row is brought into view and marked */
function bnoRuleOpen(id) {
  RULES_UI.open = id;
  show('bankrules');
}
/** one line of the list: date, the bank's words, the amount on its side, the ledger guessed or posted with the server's own reason under it */
function bnoRowHtml(row, keys) {
  if (row.there) return bnoThereHtml(row);
  const line = bnoLineOf(row), key = row.item ? row.item.key : '', open = !!key && BANK_ONE.open === key;
  const amount = (minor) => bkbE(bnoMoney(minor));
  return '<tr class="bno-row' + (open ? ' on' : '') + '" data-bno-line="' + bkbE(key) + '" data-testid="bno-row" tabindex="0"><td>' + bkbE(bnoDay(line.date || row.date)) + '</td><td>' + bnoTickHtml(key, keys) + bkbE(line.narration || row.narration || '') + '</td><td class="r" data-side="' + bkbE(tx('In')) + '">' + amount(line.credit_minor) + '</td><td class="r" data-side="' + bkbE(tx('Out')) + '">' + amount(line.debit_minor) + '</td><td>' +
    bnoLedgerCell(bnoLedgerWords(row)) + bnoRuleMark(row) + (open ? '' : bnoRowNotes(row)) + '</td></tr>';
}
/** what stands under a shut line: the rule that speaks for it and why it waits (under an open line the box says it, once) */
function bnoRowNotes(row) {
  const near = bnoNearNotes(row), why = bnoRuleWait(row) || bnoRowWhy(row);
  if (near) return bnoRuleBy(row) + near;
  return bnoRuleMatch(row) + bnoRuleBy(row) + (why ? '<div class="bno-why" data-testid="bno-why">' + bkbE(why) + '</div>' : '') + bnoAnswerPress(row, why);
}
/** a line that waits for a person carries its own press: the same press as the line itself (bnoLinePress opens it) */
const bnoAnswerPress = (row, why) => (row.status === 'need' || why ? '<div>' + bnoButton('bno-answer', tx('Answer')) + '</div>' : '');
/** the statement's own line of a row, as read now or as stored */
function bnoLineOf(row) {
  return (row.item && row.item.line) || row.raw || {};
}
/** the server's own reason on a row */
function bnoRowWhy(row) {
  return bnoPlain((row.result && row.result.why) || (row.item && row.item.resolveWhy) || '');
}
/** the open line in the open box (CBOpenBox: the one look of an opened entry): the entry row while it is to post, its entry once posted. A paint makes the rows new, so it is opened again after each */
function bnoOpenBox(own) {
  const head = own.querySelector('.bno-row.on'), inside = head && !CBOpenBox.isOpen(head) ? bnoInside() : '';
  if (inside) CBOpenBox.open(head, inside);
}
function bnoInside() {
  const row = BANK_ONE.open && bkbLineRows().filter((one) => one.item && one.item.key === BANK_ONE.open)[0];
  return row ? (BANK_ONE.tab === 'todo' ? bnoLineHtml(row) : bnoEntryHtml(row)) : '';
}
/** what is typed in the find box: the list follows, the cursor stays */
function bnoTyped(event) {
  if (event.target.hasAttribute('data-bno-gstin')) return void bnoSupplierTyped(event.target.value);
  if (event.target.id !== 'bno_find') return;
  BANK_ONE.find = event.target.value;
  bnoAgain();
  const box = document.getElementById('bno_find');
  if (box) { box.focus(); box.setSelectionRange(BANK_ONE.find.length, BANK_ONE.find.length); }
}
/** draw this page again from what is held */
function bnoAgain() {
  if (BANK_ONE.host && bnoAt()) bnoDrawn(BANK_ONE.host);
}
/** a phone's width: the same page, its rows laid in the box's width: date and words with the amount at their right; the entry as ledger, then tax; nothing runs off the side */
const BNO_PHONE_CSS = '@media(max-width:600px){.bno-bar{flex-wrap:wrap}.bno-bar h2{flex:1 1 calc(100% - 60px);white-space:normal;flex-wrap:wrap}.bno-bar h2>span{overflow:visible}.bno-tools{flex-basis:100%;margin:0;order:9;justify-content:flex-end}.bno-top{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}.bno-top b{font-size:18px}.bno-nav input.inp{margin-left:0;width:100%}.bno-list{overflow-x:hidden}' +
  '.bno-list>table,.bno-list>table>thead,.bno-list>table>thead>tr,.bno-list>table>tbody,.bno-list>table>tbody>tr,.bno-list>table>tbody>tr:not(.bno-row)>td{display:block}.bno-list>table>thead th{display:none}.bno-list>table>thead th:nth-child(2){display:block}' +
  '#bno_host .bno-list tr.bno-row{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto 1fr;border-top:1px solid var(--line,#eee8db)}#bno_host .bno-list tr.bno-row>td{height:auto;border:0;padding:3px 8px;white-space:normal;overflow-wrap:anywhere}#bno_host .bno-list tr.bno-row>td:nth-child(1){grid-area:1/1;font-size:13px}#bno_host .bno-list tr.bno-row>td:nth-child(2){grid-area:2/1}' +
  '#bno_host .bno-list tr.bno-row>td.r{grid-area:1/2/3/3;white-space:nowrap;align-content:center}#bno_host .bno-list tr.bno-row>td:empty{display:none}#bno_host .bno-list tr.bno-row>td:nth-child(5){grid-area:3/1/4/3}' +
  '#bno_host .bno-list tr.bno-row>td{border-radius:0!important}' +
  '#bno_host td[data-side]:not(:empty)::before{content:attr(data-side) " ";font-size:12px;font-weight:400;opacity:.75}' +
  '.bno-box{min-width:0;font-size:13px}.bno-box [data-testid=bno-legs],.bno-box [data-testid=bno-legs] tbody{display:block}.bno-box [data-testid=bno-legs] thead{display:none}.bno-box [data-testid=bno-legs] tr{display:grid;grid-template-columns:minmax(0,1fr) auto;border-top:1px solid var(--line,#eee8db)}#bno_host .bno-box [data-testid=bno-legs] td{display:block;border:0;padding:3px 4px;min-width:0;overflow-wrap:anywhere}' +
  '#bno_host .bno-box [data-testid=bno-legs] td:nth-child(1){grid-column:1/-1}#bno_host .bno-box [data-testid=bno-legs] td:nth-child(3){grid-column:1}#bno_host .bno-box [data-testid=bno-legs] td.r{grid-column:2;text-align:right}#bno_host .bno-box [data-testid=bno-legs] td:empty,#bno_host .bno-box [data-testid=bno-legs] td:nth-child(2):has(~td.r:not(:empty)){display:none}' +
  '.bno-supplier,.bno-box .bno-why{max-width:calc(100vw - 64px)}.bno-supplier input{max-width:100%}}';
/** the page's look, added once */
function bnoStyle() {
  if (document.getElementById('bno_css')) return;
  const style = document.createElement('style');
  style.id = 'bno_css';
  style.textContent = 'body.bno-page:has(#bno_host) .titlebar,body.bno-page:has(#bno_host .bno-list) #netbusy{display:none!important}.bno-bar{display:flex;align-items:center;gap:10px;margin-bottom:6px}.bno-bar h2{margin:0;display:flex;align-items:baseline;min-width:0;white-space:nowrap}.bno-bar h2>span{overflow:hidden;text-overflow:ellipsis}.bno-bar h2>small{flex:none}.bno-tools{display:flex;flex:none;align-items:center;gap:8px;margin-inline-start:auto;white-space:nowrap}#bno_host .bno-tools button[disabled]{background:var(--panel,#f3efe6)!important;color:var(--muted,#5e594d)!important;border-color:var(--line,#ddd5c5)!important;opacity:.7;cursor:not-allowed}.bno-signed{font-size:14px}' +
    '#bno_host .bno-list tr.bno-row>td{height:44px;padding-block:4px;vertical-align:middle}.bno-row>td:first-child{white-space:nowrap}#bno_host .bno-row.on .bno-choose{visibility:hidden}#bno_host .bno-box td{vertical-align:middle}.bno-choose{display:inline-block;border:1px solid var(--line,#ddd5c5);border-radius:9px;background:var(--card,#fff);padding:0 10px;line-height:26px}' +
    '.bno-supplier{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px}.bno-supplier input{width:200px}.bno-supplier p{margin:0;flex-basis:100%}' +
    '.bno-ledger{display:flex;gap:8px;align-items:center}.bno-ledger .bno-pick{flex:1;min-width:0}.bno-ledger .bno-pick .cbtr>span{flex:1;min-width:0}.bno-ledger .bno-pick .cbl-tbtn{width:100%;text-align:start}' +
    'body.bno-page #title_act [onclick^="bankTraverseAnswer"],body.bno-page #title_act [title^="Answer the"]{display:none!important}.bno-on>:not(#bno_host){display:none!important}.bno-h{font-size:20px;margin:0 0 8px}.bno-h small{font-size:14px;font-weight:400}.bno-top{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:10px}.bno-top div{display:grid}.bno-top span{font-size:14px}.bno-top b{font-size:22px;font-variant-numeric:tabular-nums}.bno-g{color:var(--green,#16693f)}.bno-x{color:var(--red,#c4562f)}.bno-why{color:var(--warn,#8f3a12)}' +
    '.bno-nav{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.bno-nav input.inp{margin-left:auto;width:220px}@media(min-width:601px){.bno-nav{flex-wrap:nowrap}.bno-nav>button{white-space:nowrap;flex:none}.bno-nav input.inp{flex:0 1 220px;min-width:110px}.bno-nav .bno-said{flex:1 1 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}.bno-said{flex:1 1 160px;min-width:0;align-self:center}.bno-said .pe-note{display:inline;margin:0;padding:0;border:0;background:none}.bno-said .pe-note+.pe-note::before{content:" · "}.bno-keep{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}#bno_host .bno-keep label{display:flex;flex-direction:row;gap:8px;align-items:center;margin:0}#bno_host :is(.bno-box,.bno-tk) input[type=checkbox]{width:auto;min-height:0;margin:0;accent-color:var(--accent,#1f5f5b)}#bno_host .bno-list>table{border-collapse:separate;border-spacing:0}/* joined borders would square the lower corners of the open box */.bno-list{overflow:auto;flex:1;min-height:0}#bno_host{display:flex;flex-direction:column}#bno_host>*{flex:none}#bno_host>button{align-self:flex-start}#bno_host>.bno-list{flex:1}.bno-list thead th{position:sticky;top:0;background:var(--paper,#faf8f4);z-index:1}.bno-list table{width:100%;border-collapse:collapse}.bno-list th{text-align:left;font-size:13px;padding:8px}.bno-list td{padding:8px;border-top:1px solid var(--line,#eee8db);vertical-align:top}.bno-list .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.bno-row{cursor:pointer}.bno-why{font-size:14px;font-weight:400}' +
    '.bno-tk{display:inline-block;width:24px}.bno-tk input{margin:0;vertical-align:middle}.bno-ticked{display:flex;gap:10px;align-items:center;font-weight:600;font-size:14px}.bno-ticked>span{min-width:0;overflow:hidden;text-overflow:ellipsis}.bno-ticked>button{flex:none}#bno_print{display:none}@media print{body.brs-printing #bno_print{display:block}}#bk_body #bno_host :is(td,div) button.bno-mark{min-height:0;height:auto;padding:0;border:0;background:none;color:var(--accent);font-size:12px;font-weight:600;text-decoration:underline;cursor:pointer}' +
    '.bno-box{width:100%;box-sizing:border-box}.bno-box table{width:100%}.bno-box th,.bno-box td{padding:4px 8px}.bno-box thead th{position:static}.bno-box select{max-width:100%}.bno-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}.bno-post{background:var(--ok,#17694a);border-color:var(--ok,#17694a);color:var(--bno-post-ink)}:root{--bno-post-ink:#fff;--bno-off:#c9c6bd;--bno-off-ink:#55524a}.bno-box .bno-post[disabled]{background:var(--bno-off)!important;border-color:var(--bno-off)!important;color:var(--bno-off-ink)!important;opacity:.65;cursor:not-allowed}' + BNO_PHONE_CSS;
  document.head.appendChild(style);
}
