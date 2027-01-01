/* accounts-page-chrome.js — THE ACCOUNTS PAGE'S CHROME: the menu, the sidebar and rail, the header, the sheet.
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      money
 * OWNS      MENU_VIEWS · KURAL_OF · NAV_GROUPS · navPaint · navItems · railFit · whoPaint · navTo · openChit · modal · closeModal · the sheet's own listeners
 * CALLED BY accounts.html (<script src>, in the order globals · chrome · the inline rest, until the rest moves too)
 * FLOW      load → the menu rows and the nav paint helpers declared → the side menu and rail wired → the sheet host listens (close · cancel · click)
 * CARD      16-finance/cb-accounts
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level let/const/function are the page's shared globals, exactly as when they sat inline.
 */
'use strict';
/* ═══ CB ACCOUNTS — the page. It paints; the numbers are the server's (SYSTEM rule 12). ═══════════════════════════ */

/* the sidebar: the designer's NAV_ITEMS (data.js), with Bills after Dues. [id = the app's tab id, label, icon path] */
const MENU_VIEWS = [
  ['todo', 'To do', 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9'],
  ['bank', 'Bank', 'M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18M9 14h6'],
  ['bankrules', 'Bank rules', 'M4 6h10M4 12h10M4 18h7M17 11l2 2 3-4'] /* every rule of this client, one page (app/cap-bank-rules-page.js) */,
  ['banktransfers', 'Transfers', 'M7 4v16l-3-3M17 20V4l3 3'],
  ['bankbatch', 'Batch upload', 'M12 16V4M7 9l5-5 5 5M4 20h16'] /* app/bank-batch-page.js; drawn only where the server says it is switched on */,
  ['banksettings', 'Bank settings', 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6'] /* shown once the server says the part is on (app/cap-bank-settings.js) */,
  ['daybook', 'Day book', 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5'],
  ['ledgers', 'Ledgers', 'M5 3h14v18H5zM9 7h6M9 11h6M9 15h4'],
  ['tb', 'Trial balance', 'M12 3v18M5 21h14M4 8h16M7 8l-3 7h6zM17 8l-3 7h6z'],
  ['pl', 'Profit and loss', 'M4 20V4M4 20h16M8 15l4-4 3 3 5-6'],
  ['bs', 'Balance sheet', 'M4 4h16v16H4zM12 4v16M7 8h2M7 12h2M15 8h2M15 12h2'],
  [
    'compare',
    'Parallel run',
    'M4 6h7v12H4zM13 6h7v12h-7zM6 10h3M15 10h3M6 14h3M15 14h3'
  ] /* PR1: their Tally / Xero period beside ours, line by line (the auditor edition's entry) */,
  ['receivables', 'Receivables', 'M12 4v12M7 11l5 5 5-5M5 20h14'],
  ['payables', 'Payables', 'M12 20V8M7 13l5-5 5 5M5 4h14'],
  [
    'dues',
    'Dues',
    'M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9'
  ] /* both sides together: To do opens it, and the Outstandings group holds its button (ACC-175) */,
  ['bills', 'Invoices and bills', 'M6 3h9l3 3v15H6zM9 9h6M9 13h6M9 17h4'],
  ['cheques', 'Cheques', 'M3 6h18v12H3zM7 14h5M15 10h2'],
  ['lock', 'Month lock', 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4'],
  ['closingstock', 'Closing stock', 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M8 14l2 2 4-4'],
  ['assets', 'Assets & depreciation', 'M3 21h18M5 21V9l7-5 7 5v12M9 21v-6h6v6'],
  ['accruals', 'Accruals & recurring', 'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5M12 8v4l3 2'],
  ['gstclose', 'Tax close & pay', 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6'],
  ['yearclose', 'Year close', 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4'],
  ['packs', 'Packs', 'M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4'],
  ['opening', 'Opening balances', 'M12 3v12M7 10l5 5 5-5M4 21h16'],
  ['accounts', 'Shop ledgers', 'M3 6h6l2 2h10v11H3z'],
  ['movein', 'Move in', 'M4 12h12M12 8l4 4-4 4M20 4v16'] /* IM1: move in from Xero / QuickBooks — the five exports, each file → columns → preview → import */,
  ['access', 'Who can see my books', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 .01'] /* the second door: the owner gives, changes or ends an adviser's view (in place, books-grant-member.js; ACC-384) */,
  ['delegate', 'Delegate work', 'M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c0-4 4-6 8-6s8 2 8 6'] /* the People access panel mounted where the work is given (DECISIONS 19 Nov) */, ['rates', 'Rates', 'M4 7h13l-3-3M20 17H7l3 3'] /* FX1: exchange rates — a foreign bill posts at its day's rate (cap-fx.js) */,
  ['overview', 'How we are doing', 'M4 20V10M10 20V4M16 20v-7M22 20H2'] /* REP-26: the owner's overview, one read (app/cap-books-overview.js) */,
  ['risk', 'Risk & Compliance', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4'] /* REQ-RISK-COMPLIANCE: five kinds, one read, the owner and the accountant (app/cap-books-risk.js) */,
];
/* the kural of each view (docs/design/kural-kit/kurals.json routes): one per screen. The open LEDGER picks its own (cap-books.js bkKuralFor); the API does not send `ledger.kural` yet */
const KURAL_OF = {
  overview: 'reports',
  todo: 'accounts',
  daybook: 'daybook',
  ledgers: 'accounts',
  tb: 'accounts',
  pl: 'reports',
  bs: 'reports',
  dues: 'sales',
  bills: 'accounts',
  cheques: 'daybook',
  receivables: 'sales',
  payables: 'sales',
  bank: 'suspense',
  lock: 'month-lock',
  closingstock: 'period-close',
  assets: 'period-close',
  accruals: 'period-close',
  gstclose: 'gst',
  yearclose: 'period-close',
  packs: 'accounts',
  opening: 'accounts',
  accounts: 'accounts',
  movein: 'accounts',
  rates: 'accounts',
  access: 'accounts',
  compare: 'reports'
};
const TITLES = { ledgers: 'Ledgers', todo: 'To do' }; /* the Ledgers view keeps the designer's heading; the rest are named as the menu names them */

/* the Ledgers' grouping (bands → groups → ledgers, decided by CODE) lives in app/cap-books.js — one copy, drawn as the folder tree */
const $ = (id) => document.getElementById(id);
/* SHELL-ONE: the shop · Home · avatar are the frame's (CBShell in #shell) — never moved into a list's title row any more; the frame stays on every view */
let FRAME = null;
const ACCOUNTS_PAGE = { billTab: 'B-2100', billPicked: false, gen: 0 }; const accountsPageState = () => ACCOUNTS_PAGE; /* for the scripts that are not this page's own parts */
let SESS = null,
  MINE = null,
  ON = false;

function session() {
  try {
    const parsed = JSON.parse(localStorage.getItem('cb_sess') || 'null');
    return window.CBOnePerson && CBOnePerson.who(parsed) ? parsed : null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('accounts: an optional step failed, the default applies', failure); return null;
  }
}
/** is the signed-in person the shop's own owner (not a co-assist) */
const isOwner = () => SESSION.role === 'entity'; /* the shop's own session is its owner (routes/books.js isOwner); a co-assist is not */

/* ── the chrome: sidebar, header, avatar menu ── */
/* the menu's groups, as the frozen drawing of 29 Dec 2026 has them: To do alone; Bank and Accounts apart; the two pages about the business without a heading; Setup, and Utilities last. A folded group is remembered on this device. */
const NAV_GROUPS = [
  ['', ['todo']],
  /* Waiting is retired from the menu (DECISIONS 2026-10, line 397): no button, no badge. The failed-posting list (Try again) stays reachable ONLY from To do's "waiting to be recorded" row. */
  ['Bank', ['bank', 'banktransfers', 'bankrules', 'bankbatch', 'banksettings']],
  ['Accounts', ['daybook', 'ledgers', 'tb', 'pl', 'bs']],
  /* Athi, 2026-10-03 (T20/T21): Outstandings > Receivables · Payables · Bills · Cheques; Dues is the two sides together and has its button, lit while open (ACC-175) */
  ['Outstandings', ['dues', 'receivables', 'payables', 'bills', 'cheques']],
  ['Period end', ['lock', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose']],
  ['', ['overview', 'risk']],
  ['Setup', ['accounts', 'delegate', 'access']],
  ['Utilities', ['movein', 'opening', 'compare', 'rates', 'packs']]
];
const navFolded = () => {
  try {
    return JSON.parse(localStorage.getItem('cb_acc_navfold') || '{}') || {};
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('accounts: an optional step failed, the default applies', failure); return {};
  }
};
/** the period-end item says the shop's own tax (its pack's words, else the scheme): "GST close & pay" in India, "Consumption tax close & pay" in Japan */
/** the return's own name when one is known: the server's answer (PE_RET.word), else the pack's word */
function returnWordNow() {
  return (typeof PE_RET !== 'undefined' && PE_RET.word) || (typeof packWord === 'function' && packWord('returnName')) || '';
}
/** the pack's own word for its tax (its tax name, else its scheme); '' when the pack says none */
function packTaxWord(pack) {
  return (pack && ((pack.words && pack.words.taxName) || (pack.tax && pack.tax.scheme))) || '';
}
function taxCloseWord() {
  const word = packTaxWord(typeof shopReg === 'function' ? shopReg() : null);
  /* the return's own name wins once the server has answered one (BAS, VAT return — cap-period.js peReturnWord): the specific over the general,
     or this repaint would put "GST close & pay" back over an Australian shop's BAS */
  const returnWord = returnWordNow(); /* the pack's word (BAS) from the first paint, not only once the page has opened */
  const item = MENU_VIEWS.find((entry) => entry[0] === 'gstclose');
  if (item && (returnWord || word)) item[1] = returnWord || word + ' close & pay';
}
/**
 * AU4-06: the return's menu entry is for a shop that files one. A shop that SAID it is not registered owes no return, so the entry is not drawn;
 * unknown stays drawn (an unanswered setup is not "not registered"), and the open view keeps its button. The answer is the ONE reader's (app/tax-registration.js CBTaxReg), never a second test.
 */
function taxNavHid(active) {
  return active !== 'gstclose' && !!window.CBTaxReg && window.CBTaxReg.known() === false;
}
/** is a menu group folded: not the open view's group, and the device's own choice, else (F-54: no choice made yet + a short window) only the open view's group is open so the whole menu fits 1366×768 */
function navGroupShut(text, ids, active, fold) {
  if (!text || ids.indexOf(active) >= 0) return false;
  const atTop = text === 'Bank' && !NAV_GROUPS.some(([name, own]) => name && own.indexOf(active) >= 0);
  return text in fold ? !!fold[text] : !atTop && window.innerHeight < 820 && window.innerWidth > 760; /* a short window opens one group: the open view's; from a page in none, Bank, which must show (Athi, 2026-12-27) */
}
/** the menu ids of one group that are drawn: Dues is left out when the Outstandings twin shows it (UX-211), the return entry when the shop owes no return (AU4-06) */
function navIdsShown(ids, active, duesHidden) {
  return ids.filter((id) => !(id === 'dues' && duesHidden) && !(id === 'gstclose' && taxNavHid(active)) && !(id === 'risk' && window.CBBooksActing && CBBooksActing.current()) && !(id !== active && typeof placeHides === 'function' && placeHides(id))).filter((id) => !globalThis.bbatNavHides?.(id)); /* risk: the shop's own page, never a firm's · placeHides: books-places.js, the short menu */
}
/** paints the top menu row for the page on show (`active`), or clears it when the page is a card */
function navPaint(active) {
  taxCloseWord(); const duesNavHid = typeof window.cbDuesNavSync === 'function' && window.cbDuesNavSync(active); /* UX-211: cap-books-needs.js */ /* the menu names the shop's own tax: GST · VAT · Consumption tax close & pay ("Tax close & pay" when no pack is known) */
  const byId = Object.fromEntries(MENU_VIEWS.map((item) => [item[0], item])),
    fold = navFolded();
  $('nav').innerHTML = NAV_GROUPS.map(([text, ids]) => {
    const shut = navGroupShut(text, ids, active, fold);
    const head = text
      ? `<button data-cbsid="BKS001-B02" type="button" class="nav-grp" data-grp="${esc(text)}" data-testid="acc-grp-${esc(text.toLowerCase().replace(/ /g, '-'))}" aria-label="${esc(tx(text))}" aria-expanded="${!shut}"><span class="label">${esc(tx(text))}</span><svg class="nav-gchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`
      : '';
    return '<div class="nav-sec' + (shut ? ' shut' : '') + '">' + head + navItems(navIdsShown(ids, active, duesNavHid).filter((id) => id !== 'banksettings' || (typeof bsetOn === 'function' && bsetOn())).map((id) => byId[id]).filter(Boolean), active) + '</div>';
  }).join('');
}
/* M-F-08 (WALK M): a view-only login is refused the ledger's money (api: the books money gate) and the owner's two doors; those entries are GREYED with the reason (one readiness state: grey, say why), never drawn as if they opened */
const VIEW_ONLY_SHUT = { risk: 'owner', overview: 'money', daybook: 'money', ledgers: 'money', tb: 'money', pl: 'money', bs: 'money', receivables: 'money', payables: 'money', dues: 'money', bills: 'money', cheques: 'money', gstclose: 'money', delegate: 'owner', access: 'owner' };
const viewOnlySeat = () => {
  if (window.CBBooksActing && CBBooksActing.current()) return false; /* a firm seat is decided by its grant, not the login's level */
  return viewOnlyLogin(); /* helpers.js: the one reading of the login's level */
};
const shutWhy = (id) => (!viewOnlySeat() || !VIEW_ONLY_SHUT[id] ? '' : VIEW_ONLY_SHUT[id] === 'owner' ? tx('Only the owner can open this.') : viewOnlyMoneyWhy());
function navItems(items, active) {
  return items
    .map(
      ([id, label, d]) =>
        `<button data-cbsid="BKS001-B03" type="button" class="nav-btn${id === active ? ' active' : ''}${shutWhy(id) ? ' nav-grey' : ''}"${shutWhy(id) ? ` aria-disabled="true" data-ready="no" title="${esc(shutWhy(id))}" style="opacity:.55;cursor:not-allowed"` : ''} data-testid="acc-nav-${id}" data-view="${id}" aria-label="${esc(tx(label))}"${shutWhy(id) ? '' : ` title="${esc(tx(label))}"`}${id === active ? ' aria-current="page"' : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span class="label">${esc(tx(label))}</span>${globalThis.bbatNavCount?.(id) ?? ''}</button>`
    )
    .join('');
}
$('nav').addEventListener('click', (event) => {
  const node = event.target.closest('.nav-grp');
  if (node) {
    const folded = navFolded(),
      on = document.querySelector('#nav .nav-btn.active');
    folded[node.dataset.grp] = node.getAttribute('aria-expanded') === 'true'; /* open now → shut it; shut now → open it (a default-shut group has no stored choice yet) */
    try {
      localStorage.setItem('cb_acc_navfold', JSON.stringify(folded));
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('accounts: the folded-menu choice was not kept', failure);
    }
    navPaint(on ? on.dataset.view : '');
    return;
  }
  const navButton = event.target.closest('.nav-btn');
  if (navButton && navButton.getAttribute('aria-disabled') === 'true') return; /* M-F-08: greyed, the reason is on the entry */
  if (navButton) CBUnsaved.leave(() => { if (navButton.dataset.view === 'bank' && typeof bankMenuHome === 'function') bankMenuHome(); if (navButton.dataset.view === 'bank' && typeof bnoLeave === 'function') bnoLeave(); show(navButton.dataset.view); if (window.CBBack) CBBack.top(); }); /* UNSAVED-LEAVE-2: typed words in a registered form ask first (Save · Discard), as app.html navTo does */
});
$('toggleNav').addEventListener('click', () => {
  if (document.body.classList.contains('lg-on') && window.matchMedia('(min-width:761px)').matches) return lgNamesToggle(); /* ACC-511: on Ledgers the toggle opens the folded menu with its words */
  const open = $('side').classList.toggle('collapsed') === false;
  $('toggleNav').setAttribute('aria-expanded', String(open));
  $('toggleNav').setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
});
/** ACC-511: Ledgers folds the menu to the rail; the visible toggle shows its words again (body.lg-names) and folds it back */
function lgNamesToggle(force) {
  const names = typeof force === 'boolean' ? (document.body.classList.toggle('lg-names', force), force) : document.body.classList.toggle('lg-names');
  $('toggleNav').setAttribute('aria-expanded', String(names));
  $('toggleNav').setAttribute('aria-label', names ? 'Collapse sidebar' : 'Expand sidebar');
  $('toggleNav').title = names ? 'Collapse sidebar' : 'Expand sidebar';
}
/* ONE frame at every width (Round U): between 761 and 1100 px the sidebar is the icon rail, so the list's tool row has the room it needs and fits one line; the toggle still opens it */
const railMq = window.matchMedia('(min-width:761px) and (max-width:1100px)');
function railFit() {
  const node = $('side'),
    t = $('toggleNav');
  node.classList.toggle('collapsed', railMq.matches);
  const open = !node.classList.contains('collapsed');
  t.setAttribute('aria-expanded', String(open));
  t.setAttribute('aria-label', open ? 'Collapse sidebar' : 'Expand sidebar');
}
if (railMq.addEventListener) railMq.addEventListener('change', railFit);
railFit();
/* the frame: mounted once per session change (the shell mounts the bell and the avatar itself); signed out, the avatar's door scrolls to the sign-in card */
function whoPaint() {
  const sessionToken = SESS ? SESS.token : null;
  if (FRAME && FRAME.token === sessionToken && (FRAME.session ? FRAME.session.token : null) === sessionToken) return;
  FRAME = CBFrame.mount({
    app: 'accounts',
    deepLink: true, /* T3: an ended session shows the plain sign-in window, no register door */
    host: $('shell'),
    signin: false,
    signinAlone: true, /* signed out: the card below is the whole page */
    avatar: {
      onSignIn: () => {
        const signinHost = $('signin-host');
        if (signinHost && signinHost.scrollIntoView) signinHost.scrollIntoView({ block: 'center' });
      }
    }
  });
  if (window.CBScreenId && !CBScreenId.current()) CBScreenId.here('accounts');
}
/* the SMALL APP a screen key hands over to (CB_HOMES, accounts-shell.js) — never the workshop (IX0); no home yet → said, not a dead door */
function navTo(k) {
  var h = CB_HOMES[k];
  if (h) location.href = h;
  else toast(tx('Not built outside the workshop yet.'));
}
function openChitPage(id) {
  location.href = chitPageHref(id);
} /* the sheet's "Open page": the chit page in CB CRM (CRM2), the same tab - Back returns (NAV-MAP 13) */
function openChit(id) {
  openChitSheet(id);
} /* every other chit link opens the sheet here: Messages and files are on it (R10) */

/* the page's own confirm — the same <dialog> the index tile uses (accounts-shell.js); cap-books.js asks through this name */
const confirmAsk = CBConfirm;
/* a sheet: the app's modal(html) / closeModal() signature on a native <dialog> (as crm.html), so cap-books.js's Pay and Remind open here unchanged */
function modal(html, wide, options) {
  const node = document.getElementById('acc_sheet'); CBSheetPop.set(node, options); /* the {pop} option names the popup (POP217 and the rest), the sheet's own code otherwise */
  node.classList.toggle('wide', !!wide); /* ui.dialog({ wide }): a sheet that takes the screen (the Bank view's Add to your books) */
  node.innerHTML = '<button data-cbsid="CMP005" class="mx" style="position:absolute;right:6px;top:6px" onclick="closeModal()" aria-label="Close" title="Close">✕</button>' + html;
  if (!node.open) {
    try {
      node.showModal();
    } catch (notModal) {
      node.setAttribute('open', '');
    }
  }
}
/** a refusal while a window is open is said inside it, above its buttons (a message on the page lies under a window opened with showModal), and the cursor goes to the box it is about until that box changes; '' takes it away; with no window it is said on the page */
function saySheet(words, at) {
  const open = document.querySelectorAll('dialog[open]:not([id^="trouble"])'), sheet = open[open.length - 1];
  if (!sheet) return void (words && toast(words));
  const line = sheet.querySelector('[data-testid="open-say"]') || (words ? sayLineIn(sheet) : null);
  if (!line) return;
  line.className = words ? 'pe-bad' : ''; /* the Add sheet's own say-line look */
  line.textContent = words || '';
  if (words && at) sayPointAt(at);
}
/** the say-line of an open window, made above its buttons */
function sayLineIn(sheet) {
  const line = document.createElement('div');
  line.setAttribute('role', 'alert');
  line.setAttribute('data-testid', 'open-say');
  const foot = sheet.querySelector('.mfoot');
  if (foot) foot.before(line);
  else sheet.appendChild(line);
  return line;
}
/** the box a refusal is about: marked and given the cursor until it changes */
function sayPointAt(at) {
  const box = document.getElementById(at);
  if (!box) return;
  box.setAttribute('aria-invalid', 'true');
  box.focus();
  box.addEventListener('change', () => { saySheet(''); box.removeAttribute('aria-invalid'); }, { once: true });
}
function closeModal() {
  const node = document.getElementById('acc_sheet');
  try {
    node.close();
  } catch (_) {
    node.removeAttribute('open');
  }
  node.innerHTML = '';
}
document.getElementById('acc_sheet').addEventListener('close', () => { const node = document.getElementById('acc_sheet'); if (!node.open) node.innerHTML = ''; }); /* W-55: however the dialog closed (Close, Escape, the backdrop, a route change) it holds nothing. The event comes late: a window opened meanwhile is left alone */
document.getElementById('acc_sheet').addEventListener('cancel', (e) => {
  e.preventDefault();
  closeModal();
});
document.getElementById('acc_sheet').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});

