/* accounts-page-views.js — THE ACCOUNTS PAGE'S VIEWS: which view the address names, the page's chrome per view, the router table and the To do list.
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      money
 * OWNS      hashPageOf · chrome(view) · show(view) · BK.views (the view -> screen table) · BK.onTab · accessView · the To do view (accTodo · todoGo · paintTodoList) · cardLabels
 * CALLED BY accounts.html (<script src>, after accounts-page-chrome.js and before the inline rest: the states card and start())
 * FLOW      load → the router table and the tab hooks are set on BK → start() → show(view) → chrome(view) → the view's screen paints into #bk_body
 * CARD      16-finance/cb-accounts
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ── which view, and its chrome ── */
/** the PAGE the address names: the first segment of the # (`#bank/B-1100/2026-03` is the Bank page; the rest belongs to that page, cap-bank-home.js bankHomeRoute reads it) */
/* row 23: the return is known by its own name (#bas, #gst, #vat) as well as by the menu's key: one alias list, read by every reader of the address */
const HASH_ALIAS = { 'bank-one': 'bank', 'bank-old': 'bank', bas: 'gstclose', gst: 'gstclose', vat: 'gstclose' };
const hashPageOf = () => { const page = (location.hash || '').replace(/^#\/?/, '').split('/')[0]; return HASH_ALIAS[page] || page; };
let chromeSeen = false;
let FRESH_LEDGER = false; /* W-10: set by a successful Switch on — the next start() reads the server, not the avatar's cached ledger_on */
/** true once the Bank page's own deep address has been used, so the menu's page name may replace it; a ledger's address (#ledgers/<code>) is left for the Ledgers view to read (UX-282) */
function deepAddressSpent() {
  return typeof BKH !== 'undefined' && BKH.deepDone && !/^#\/?(ledgers|bank-one|bank-old)\//.test(location.hash);
}
/** the address follows the view, and the acting band names the screen (a failure here never stops the paint) */
function chromeAddress(viewRow) {
  if (viewRow[0] !== 'bank' && typeof bulkSummarySet === 'function') bulkSummarySet(null); /* ACC-556: a menu press moves by replaceState, which no hashchange tells: the bulk run's note goes with the Bank page */
  try {
    /* the page's own deep address (#bank/<account>/<month>) stays through the first paint, so a reload or a bookmark reopens it (cap-bank-home bankHomeDeepOnce); a press on the menu after that names the page alone */
    if (hashPageOf() !== viewRow[0] || deepAddressSpent()) {
      /* a screen change after the first paint is a real history entry, for everybody (way-back.js goes back over them); the first paint replaces */
      history[chromeSeen && hashPageOf() ? 'pushState' : 'replaceState'](null, '', '#' + viewRow[0]);
    }
    chromeSeen = true;
    if (window.CBBooksActing) CBBooksActing.setScreen(viewRow[1]);
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('accounts: the address was not kept', failure);
  }
}
/**
 * P2-3 (Fable walk AU R4): inside a client's books the client view's TAB ROW stays on every statement screen — Day book · Ledgers · Trial balance · Profit and loss · Balance sheet —
 * the same words as the menu (one vocabulary), so a seat never loses its place. Only a firm seat gets it, and only the tabs its menu still keeps; a press opens that view in place.
 */
const SEAT_TAB_IDS = ['daybook', 'ledgers', 'tb', 'pl', 'bs'];
/** HELD (batch auditor-1129b): the extra row pushes the first data row past the W19 space budget (22% of the viewport, Athi 16 Nov) on six measured owner screens (walk-books-heads W19o: 28%, 27%, 27% at 1366 and 45%, 45%, 41% at 390). Switch on when the one-shell decision (the left menu beside the row) is made and the row fits the budget. */
const SEAT_TABS_ON = false;
/** paints the seat tabs (held back while SEAT_TABS_ON is false) with the one `active` */
function seatTabsPaint(active) {
  const firm = !!window.CBBooksActing && CBBooksActing.isFirm();
  const band = document.getElementById('acting-band');
  let row = document.getElementById('seat_tabs');
  if (!SEAT_TABS_ON || !firm || !band) {
    if (row) row.remove();
    return;
  }
  if (!row) {
    row = document.createElement('div');
    row.id = 'seat_tabs';
    row.setAttribute('role', 'group');
    row.setAttribute('data-testid', 'acc-seat-tabs');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 8px;margin:0 0 6px';
    row.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-view]');
      if (b) show(b.dataset.view);
    });
    band.after(row);
  }
  row.setAttribute('aria-label', tx('Books'));
  row.innerHTML = SEAT_TAB_IDS.map((id) => MENU_VIEWS.find((item) => item[0] === id))
    .filter(Boolean)
    .map(([id, label]) => `<button data-cbsid="BKS001-B12" type="button" class="act${id === active ? '' : ' quiet'}" aria-pressed="${id === active}" data-testid="acc-seat-tab-${id}" data-view="${id}">${esc(tx(label))}</button>`)
    .join('');
}
let chromeView = null;
/** W-55: a sheet (the Add dialog) opened on one view never stays over another; false-to-true on the FIRST view is no change */
function closeSheetOnMove(next) {
  if (chromeView && chromeView !== next) closeModal();
  chromeView = next;
}
/** pages with their own address and no menu entry of their own: [view, title, the menu entry marked while it is on show] */
const OFF_MENU = [['bankmoves', 'Bank, money in and out', 'bank']];
/** the row of a view this page knows, from the menu or beside it; undefined for an address that is no page */
function pageRow(view) {
  return MENU_VIEWS.find((item) => item[0] === view) || OFF_MENU.find((item) => item[0] === view);
}
/** the pack loads late (engine/tax.js): once it is in, the menu takes the shop's tax word (GST, VAT). Asked once a page, and never starts the late scripts itself */
let taxWordAsked = false;
function taxWordWhenPacked() {
  if (taxWordAsked || window.CBRegulation || !window.CBLate || !window.CBLate.whenLoaded) return;
  taxWordAsked = true;
  window.CBLate.whenLoaded('tax').then((answer) => {
    const on = document.querySelector('#nav .nav-btn.active');
    if (!answer.failed.length && document.querySelector('#nav .nav-btn')) navPaint(on ? on.dataset.view : ''); /* only a menu that is there: a card (books off, another shop's work) has none and keeps none */
  });
}
/** which menu entry is marked for a view: a view off the menu names the entry it belongs under */
function viewMarked(activeNav) {
  return (OFF_MENU.indexOf(activeNav) >= 0 && activeNav[2]) || activeNav[0];
}
/** the Ledgers view's marks on the page, on or off with the view */
function chromeLedgers(on) {
  document.body.classList.toggle('lg-on', on);
  if (on) return lgNamesToggle(document.body.classList.contains('lg-names'));
  document.body.classList.remove('lg-names');
  document.body.classList.remove('lg-sel');
}
/** paint the page's chrome for a view: title, menu, address, and (W-55) close the sheet of the view it replaces */
function chrome(view) {
  const activeNav = pageRow(view) || MENU_VIEWS[0];
  closeSheetOnMove(activeNav[0]);
  if (window.CBScreenId) CBScreenId.here('accounts', activeNav[0]); /* SCREEN-ID: the view on show is the screen the chip names */
  const marked = viewMarked(activeNav);
  navPaint(marked);
  taxWordWhenPacked();
  if (window.CBTaxReg) window.CBTaxReg.read().then(() => window.CBTaxReg.known() === false && navPaint(marked)); /* the one reader's answer arrives after the first paint: a not-registered shop's menu loses the return entry then */
  chromeLedgers(activeNav[0] === 'ledgers');
  document.body.classList.remove('bk-on'); /* the Bank view sets it again while a statement's lines show (cap-bank.js bankLayout) */
  $('title').hidden = false;
  $('title_act').innerHTML = ''; /* a page that owns a title-row button draws it again after this */
  $('title').textContent = TITLES[activeNav[0]] || activeNav[1];
  $('summary').textContent = ''; $('bk_title_more').textContent = '';
  chromeAddress(activeNav);
  if (window.CBBack) CBBack.draw(); /* the one way back, after the address moved */
  seatTabsPaint(activeNav[0]);
  if (window.CBKural) CBKural.set(KURAL_OF[activeNav[0]] || 'accounts');
}
BK.onTab = (t) => chrome(t);
/* the Ledgers view: when a ledger is open the list's own title row is the view's heading and this page's title row steps aside (the frame stays — SHELL-ONE) */
BK.onLedger = (sel) => {
  document.body.classList.toggle('lg-sel', !!sel);
};
/* the To do notices (cap-books bkNoticeGo): each opens a real place here - never a tap that does nothing */
BK.noticeTarget = {
  accept: () => {
    ACCOUNTS_PAGE.billTab = 'B-2100';
    ACCOUNTS_PAGE.billPicked = true; /* the notice names the Received side */
    show('bills');
  } /* bills to accept: the Received bills, where they are accepted */,
  supplier: () => {
    location.href = CB_HOMES.suppliers;
  }
}; /* suppliers to add: the CRM supplier list, where Add party lives */
BK.views = {
  overview: (body) => ovView(body),
  bills: (body) => accBills(body),
  todo: (body) => accTodo(body),
  receivables: (b) => bkDues(b, 'rcv'),
  payables: (b) => bkDues(b, 'pay'),
  closingstock: (b) => peStockView(b),
  assets: (b) => peAssetsView(b),
  accruals: (b) => peAccrualsView(b),
  gstclose: (b) => peGstView(b),
  yearclose: (b) => peYearView(b),
  bank: (b) => (CBBooksActing.hides('bank') ? CBBooksActing.hiddenView(b) : bankView(b)),
  bankmoves: (b) => CBBankOver.paint(b) /* requirement 17: the bank's money by period (books-bank-over.js) */,
  bankrules: (b) => (CBBooksActing.hides('bankrules') ? CBBooksActing.hiddenView(b) : bkpView(b)),
  banksettings: (b) => (CBBooksActing.hides('banksettings') ? CBBooksActing.hiddenView(b) : bsetView(b)),
  banktransfers: (b) => (CBBooksActing.hides('banktransfers') ? CBBooksActing.hiddenView(b) : bxtView(b)),
  bankbatch: (b) => (CBBooksActing.hides('bankbatch') ? CBBooksActing.hiddenView(b) : bbatView(b)),
  opening: (b) => obView(b),
  movein: (b) => miView(b),
  compare: (b) => cmpView(b),
  rates: (b) => fxView(b),
  risk: (b) => rkView(b) /* cap-books-risk.js loads late: the row must stand here before the wait below wraps it */,
  delegate: (b) => CBEmployees.mountAccess(b, { token: SESS.token, base: CFG.API_BASE, onEnded: () => location.reload(), grants: () => CBBooksGrantApi.run(grantCall(), 'grantsList'), openAccess: () => show('access') }), /* ACC-383: people AND the firms that hold a books grant, one picker */
  access: (b) => accessView(b) /* ACC-384: the member's grants screen mounted here, in place (books-grant-member.js, the same component the Network page mounts) */
};
/* SPEED (batch 1128): the views whose code loads late (type="cb-late" tags above — period, bank, opening, move in, compare, rates, delegate, overview)
   wait for CBLate.ready() (the Bank views for the 'bank' group only: nothing they call is written after it) while their "Reading…" shows, then run exactly as before; a tap on another view meanwhile is not overwritten */
['overview', 'risk', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose', 'bank', 'bankrules', 'banktransfers', 'bankbatch', 'banksettings', 'movein', 'compare', 'rates', 'delegate'].forEach((name) => {
  const paint = BK.views[name];
  /** the view, painted once its late files are in; a file that did not load is said in the view */
  BK.views[name] = (body) => {
    /* a late file that did not load makes the painter throw: the view says so with a Try again, never "Reading…" for ever */
    const failed = (failure) => {
      if (typeof cbQuiet === 'function') cbQuiet('accounts view "' + name + '" was not drawn', failure);
      if (BK.tab === name && body.isConnected) body.innerHTML = scrErr(failure, viewTitle(name), 'location.reload()');
    };
    const later = window.CBLate && !CBLate.isReady();
    /** paints the view; after a wait for the late files, only if the person is still on it */
    const paintIfStill = () => (!later || (BK.tab === name && body.isConnected) ? paint(body) : undefined);
    try {
      const drawn = later ? viewLate(name, body, failed).then(paintIfStill) : paintIfStill();
      return drawn && drawn.catch ? drawn.catch(failed) : drawn;
    } catch (failure) {
      failed(failure);
    }
  };
});
/** waits for the late files a view needs; never "Reading…" for good: after 30 s the Bank's card offers Try again */
function viewLate(name, body, failed) {
  if (name === 'bank') setTimeout(() => { if (BK.tab === name && body.isConnected && !CBLate.isReady()) failed(new Error('the bank files were not read')); }, 30000);
  return CBLate.ready(name === 'bank' || name === 'bankrules' || name === 'banktransfers' || name === 'bankbatch' || name === 'banksettings' ? 'bank' : undefined);
}
/** the words of a view as its menu entry says them */
function viewTitle(name) {
  const entry = (typeof MENU_VIEWS !== 'undefined' ? MENU_VIEWS : []).find((item) => item[0] === name);
  return entry ? tx(entry[1]) : '';
}
/** the one api call of the grant screens on this page: token + base, no acting header (the grants are the shop's own) */
function grantCall() {
  return CBBooksActing.grantCall(CFG.API_BASE, SESS.token);
}
/** Who can see my books, in place: the Network page's component in a host div; the sheet is this page's modal(); Give access offers the network parents the server names */
function accessView(host) {
  const listKeys = {};
  return CBBooksGrantMember.mount(host, {
    call: grantCall(),
    parents: () => [],
    ownStore: CBBooksActing.ownStore(SESS.token, tx('Your books')),
    sheet: (html) => modal(html, false, { pop: 'POP047' }),
    closeSheet: closeModal,
    /** mountList(node, cfg) → the shared list mounted on node; a list already on that key is destroyed first */
    mountList: (node, cfg) => {
      if (listKeys[cfg.key]) {
        try {
          listKeys[cfg.key].destroy();
        } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('accounts: a list already gone', failure); }
      }
      CBList.reset && CBList.reset(cfg.key);
      cfg.t = tx;
      listKeys[cfg.key] = CBList.mount(node, cfg);
    }
  });
} /* the Ledgers view is cap-books.js's own: the folder tree + the Task table */
function show(view) {
  if (!ON) {
    chrome(pageRow(view) ? view : 'todo');
    return;
  } /* the frame is up before the Ledger has answered: a tap on the menu is remembered (the hash) and opened when it does */
  $('content').innerHTML = '<div id="bk_body" data-testid="bk-body"></div>';
  bkTab(view, true);
}

$('content').addEventListener('click', (e) => {
  const node = e.target.closest('.tab');
  if (node) {
    ACCOUNTS_PAGE.billTab = node.dataset.code;
    ACCOUNTS_PAGE.billPicked = true; /* an owner's own pick is kept, even an empty side */
    bkTab('bills', true);
  }
});

/* ═══ TO DO — what the owner has to do next. GET /api/books/todo lists the checks (docs/design/cb-accounts-ia §1): a row is a symbol · a count · the server's sentence · ONE button.
   The page decides nothing: it draws what the API sends, and opens the page the row's action names. ═══ */
/* the API's `action.screen` → the tab that opens it. A screen with no page yet is not in here: its button says it starts after an update. */
const TODO_SCREEN = {
  waiting: 'waiting',
  ledgers: 'ledgers',
  periods: 'lock',
  daybook: 'daybook',
  dues: 'receivables',
  cheques: 'cheques',
  bills: 'bills',
  packs: 'packs',
  opening: 'opening',
  'closing-stock': 'closingstock',
  gst: 'gstclose',
  recurring: 'accruals',
  accruals: 'accruals',
  'year-close': 'yearclose',
  assets: 'assets',
  bank: 'bank'
};
/* the API's screens that live in another small app: the counter is the till page, the catalogue answers its own kinds (supply kind: the 0% slabs and products that wait for their kind, one tap each) */
const TODO_HOME = { catalogue: 'catalogue', till: 'counter' };
/* a row whose button the api sends to the typed opening balances but whose job is a past year coming in: Bring the figures in opens Move in (walk 16 Dec row 25) */
const TODO_KIND_SCREEN = { books_start_outside: 'movein' };
/** todoTab(screen) → the tab a To do row opens: a listed one, else any screen the api names that is already a tab here (gstclose, todo), so a new tab needs no second list; null = no page yet */
function todoTab(screen) {
  /* a paper to renew has no page in a small app yet (TRD1): Risk & Compliance shows the same paper and its dates, when that part is on. Never the workshop from a To do row */
  if (screen === 'readiness') return typeof bookForm === 'function' && bookForm('risk-compliance') ? 'risk' : null;
  return TODO_SCREEN[screen] || (MENU_VIEWS.some((entry) => entry[0] === screen) ? screen : null);
}
/* an item the server could not check (503 · not migrated yet) is not a task: it says so, and its button waits */
const todoOff = (item) => item && (item.status === 503 || item.not_migrated === true || item.migrated === false || item.available === false);
/** a To do screen with no page yet: say "This starts after an update" (the one sentence lives in bank-words.js, a late file: wait for it, then say it) */
function saySoonAfterUpdate() {
  const say = () => toast(CBBankWords.say('afterUpdate'));
  if (window.CBLate && !CBLate.isReady()) CBLate.ready('bank').then(say);
  else say();
}
/** todoGo(i) → opens the screen the i-th To do row names; a row with no known screen says it starts after an update */
function todoGo(i) {
  const todoItem = ACCOUNTS_PAGE.todo && ACCOUNTS_PAGE.todo[i];
  if (!todoItem || (todoItem.kind === 'entries_to_ok' && CBBooksHeldOk.showFirst())) return; /* walk P2 row 24: the button lands ON the waiting entry (focus on its Accept), not on the whole Day book */
  if (todoItem.kind === 'suspense') return bkSuspenseOpen(); /* the Suspense ledger's own list */
  const screen = TODO_KIND_SCREEN[todoItem.kind] || (todoItem.action || {}).screen;
  if (TODO_HOME[screen]) {
    navTo(TODO_HOME[screen]);
    return;
  }
  const targetTab = todoTab(screen);
  if (targetTab) show(targetTab);
  else saySoonAfterUpdate();
}
/** a row whose job has no page here says its words and no more: no button, no link */
const todoHasNoPage = (action) => action.screen === 'readiness' && !todoTab('readiness');
/* the row's one button — only when the server named an action; a row with none (bills not in the books) is a count and a sentence, no dead button */
function todoButton(item, index, notChecked) {
  const action = item.action || {};
  if ((!action.screen && !action.label) || todoHasNoPage(action)) return '';
  return `<button data-cbsid="BKS001-B05" type="button" class="act todo-go" data-testid="todo-go-${esc(item.kind)}" data-i="${index}"${notChecked ? ' disabled' : ''}>${esc(action.label || tx('Open'))}</button>`;
}
/* one To do row: symbol · count · sentence · the button when there is one (W-14: the return due next is calm, 🗓, never ⚠; the api lists rows late → due soon → tidy) */
function todoRow(item, index) {
  const notChecked = todoOff(item);
  return `<div class="todo-row${notChecked ? ' off' : ''}" data-testid="todo-row-${esc(item.kind)}" data-kind="${esc(item.kind)}">
    <span class="todo-sym" aria-hidden="true">${notChecked ? '⏳' : item.kind === 'return_due' ? '🗓' : '⚠'}</span>
    <span class="todo-n mono" data-testid="todo-n-${esc(item.kind)}">${notChecked ? '' : Number(item.count) || 0}</span>
    <span class="todo-words" data-testid="todo-words-${esc(item.kind)}">${esc(notChecked ? tx('Starts after an update') : item.words)}</span>
    ${todoButton(item, index, notChecked)}
  </div>`;
}
/** the To do read failed: 503 = the ledger update is pending; any other refusal is the ONE error card (data-cb-error-code, W-48) with Try again */
function todoFailed(body, e) {
  ACCOUNTS_PAGE.todoHost = body;
  body.innerHTML = e && e.status === 503 ? '<div class="todo-ok off" data-testid="todo-503">⏳ ' + esc(tx('Starts after an update')) + '</div>' : scrErr(e, tx('the To do list'), 'accTodoAgain()');
}
function accTodoAgain() { accTodo(ACCOUNTS_PAGE.todoHost); } /* the error card's Try again */
/** accTodo(body) → paints the To do list from the books' todo read, or the failure card with Try again */
/** the To do read: the one that left with the health read (start) is used once; Try again reads fresh → the rows */
async function todoRowsRead() {
  const early = ACCOUNTS_PAGE.todoEarly; ACCOUNTS_PAGE.todoEarly = null;
  const earlyRead = early ? await early : null;
  if (earlyRead && earlyRead.e) throw earlyRead.e;
  const reply = earlyRead ? earlyRead.r : await api('booksTodo');
  return { reply };
}
/** the rows of a todo answer, an array or { items | todo } */
function todoRowsOf(reply) {
  return (Array.isArray(reply) ? reply : (reply && (reply.items || reply.todo)) || []).slice();
}
/** draws the rows (or the none card) and wires their buttons */
function paintTodoList(body, list) {
  ACCOUNTS_PAGE.todo = list;
  body.innerHTML = list.length
    ? '<div class="todo" data-testid="todo-list">' + list.map(todoRow).join('') + '</div>'
    : todoNoneHtml(ON); /* W-33: "up to date" only for books that are on */
  const switchOn = body.querySelector('[data-testid="todo-switch-on"]');
  if (switchOn) switchOn.onclick = () => offCardChecked(undefined, true); /* ask the country setup FIRST: a shop with setup still to do sees the checklist, never a confirm that then refuses */
  body.querySelectorAll('.todo-go').forEach((item) => { item.onclick = () => todoGo(+item.getAttribute('data-i')); });
  if (typeof CBBooksHeldOk !== 'undefined') CBBooksHeldOk.paintUnder(body, list, isOwner(), { api, tx, esc, money: bkMoney, modal, closeModal, reload: () => accTodo(body) });
}
/** the Needs attention strip for the view on show: reads the to-do rows once, drops the answer when the view changed meanwhile (ACCOUNTS_PAGE.gen), and paints the strip */
async function accTodo(body) {
  const generation = ACCOUNTS_PAGE.gen;
  try {
    const read = await todoRowsRead();
    if (generation !== ACCOUNTS_PAGE.gen) return;
    const list = todoRowsOf(read.reply);
    bankTodoRows(list, () => { if (generation === ACCOUNTS_PAGE.gen && body.isConnected) { wordBankUnexplained(list); paintTodoList(body, list); } });
    wordBankUnexplained(list);
    paintTodoList(body, list);
  } catch (e) {
    todoFailed(body, e);
  }
}

/* a column head's words for a card: a second part set on its own line in the head ("Lodged 21 Oct 2025") keeps its own line */
const headWords = (head) => Array.from(head.childNodes || [head]).map((part) => (part.nodeName === 'DIV' ? '\n' : '') + part.textContent).join('').trim();
/* a table becomes one card per row on a phone: each cell is named by its column head (SYSTEM rule 8) */
function cardLabels(root) {
  root.querySelectorAll('table.bktab').forEach((item) => {
    const heads = Array.from(item.querySelectorAll('thead th')).map(headWords);
    item.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
      let col = 0;
      Array.from(tr.children).forEach((td) => {
        if (!td.hasAttribute('data-l') && heads[col]) td.setAttribute('data-l', heads[col]);
        col += td.colSpan || 1;
      });
    });
  });
}
new MutationObserver(() => cardLabels($('content'))).observe($('content'), { childList: true, subtree: true });

