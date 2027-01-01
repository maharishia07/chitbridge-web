/* app/accounts-bills.js — CB Accounts: the BILLS view (the two system folders as two tabs), split out of accounts.html's inline script (file-size ratchet, 30 Nov 2026), code moved verbatim.
 * OWNS      the Bills tabs: STEP_TONE · accBillOwed · accBillCols · accBillNext · billChitList and the folder read that draws them (GET /api/folders → B-2100 Received, B-1300 Issued)
 * CALLED BY accounts.html (script tag, after accounts-start.js); the page's bkTab('bills') and show() call these when they run, so load order is free
 * FLOW      bkTab('bills') → folder read → accBillCols / billChitList → rows (the owed amount is the server's, the page adds nothing)
 * CARD      14-accounting/books-ledger
 * ID        SCR045
 * OWNER     cb-accounting
 * RISK      plain
 */
'use strict';
/* ═══ BILLS — the two system folders (GET /api/folders → B-2100 Received, B-1300 Issued) as two tabs ═════════════ */
/* the step chip's colour by the step the SERVER names (bill.step); the words are the server's label — the page never decides a step */
const STEP_TONE = { received: '', goods_checked: 'blue', accepted: 'amber', disputed: 'red', issued: '', closed: 'green' };
/* REQ-UNPAID-BILLS: the amount of a bill row is what the BOOKS still owe on it (bill.owed_minor, the api's per-bill reader), "of <face>" beside it when the api says part_paid (bill.part_paid, decided server-side); the date is the BILL's date (bill.bill_date), never the day the chit was filed.
   A row with no books fact (no books, or an "In your books" row) keeps its own value. The page adds nothing. */
function accBillOwed(chit) {
  const bill = chit.bill || {};
  return bill.owed_minor != null ? { owed: CBUiMoney.minorToMajor(bill.owed_minor, chit.currency || bkCur()), of: bill.part_paid === true && bill.of_minor != null ? CBUiMoney.minorToMajor(bill.of_minor, chit.currency || bkCur()) : null } : null;
}
/* a bill is a CBList row (list-ctl.js): Supplier / Customer · Bill no · Amount · Date · Step — the step chip is the server's word. Its click opens the sheet; its next level says who took it and when. */
function accBillCols() {
  const dash = '<span style="color:var(--muted)">—</span>',
    received = ACCOUNTS_PAGE.billTab === 'B-2100';
  return [
    {
      key: 'who',
      label: received ? 'Supplier' : 'Customer',
      prio: 1,
      sort: 'who',
      w: 300,
      html: true,
      cell: (chit) => esc(chit.counterparty_name || chit.manual_subject || chit.auto_subject || '') || dash
    },
    ...accBillNumberCols(dash),
    ...accBillDateCols(dash)
  ];
}
/** the Bill no and Amount columns of the Bills list (the amount is the server's owed figure when it sent one) */
function accBillNumberCols(dash) {
  return [
    {
      key: 'no',
      label: 'Bill no',
      prio: 4,
      sort: 'no',
      w: 170,
      html: true,
      cell: (chit) => (chit.bill_no ? '<span class="mono">' + esc(chit.bill_no) + '</span>' : dash)
    },
    {
      key: 'amount',
      label: 'Amount',
      prio: 3,
      sort: 'amount',
      num: true,
      w: 150,
      html: true,
      cell: (c) => {
        const o = accBillOwed(c);
        if (o) return esc(CBLocale.money(o.owed, c.currency || bkCur())) + (o.of != null ? ' <span style="color:var(--muted)" data-testid="bill-of-' + esc(c.chit_id) + '">' + esc(tx('of') + ' ' + CBLocale.money(o.of, c.currency || bkCur())) + '</span>' : '') + bkFromAccountHTML((c.bill || {}).from_account_minor, c.currency || bkCur());
        return c.value != null && c.value !== '' ? esc(CBLocale.money(Number(c.value), c.currency || bkCur())) : dash;
      }
    }
  ];
}
/** the Date and Step columns of the Bills list (the step chip is the server's word) */
function accBillDateCols(dash) {
  return [
    {
      key: 'date',
      label: 'Date',
      prio: 5,
      sort: 'date',
      w: 130,
      html: true,
      cell: (c) => {
        const d = (c.bill || {}).bill_date || c.created_at || (c.bill || {}).at;
        return d ? esc(shopDay(d, 'short')) : dash;
      }
    },
    {
      key: 'step',
      label: 'Step',
      prio: 2,
      sort: 'step',
      w: 240,
      html: true,
      cell: (c) => {
        const b = c.bill || {};
        return b.label
          ? `<span class="step ${STEP_TONE[b.step] || ''}" data-testid="bill-step-${esc(c.chit_id)}" data-step="${esc(b.step || '')}">${esc(b.label)}</span>`
          : dash;
      }
    }
  ];
}
/** who accepted a bill: the person's NAME (the field the other rows show), never their user id — the id is the last resort */
function accBillBy(chit, bill) {
  return (
    bill.by_name ||
    bill.by_display_name ||
    ((chit.all_recipients || []).find((x) => x && [x.user_id, x.handle, x.entity_handle, x.bridge_id].indexOf(bill.by) >= 0 && x.display_name) || {}).display_name ||
    bill.by
  );
}
/** accBillNext(chit) → the next step of one bill row: who accepted it and what is left to do */
function accBillNext(chit) {
  const bill = chit.bill || {};
  const by = accBillBy(chit, bill);
  const rows = [
    chit.manual_subject || chit.auto_subject ? [tx('Subject'), esc(chit.manual_subject || chit.auto_subject)] : null,
    by ? [tx('By'), esc(by)] : null,
    (chit.bill_nos || []).length > 1 ? [tx('Bill no'), esc(chit.bill_nos.join(', '))] : null,
    bill.at ? [tx('Step on'), esc(bkDate(bill.at))] : null
  ].filter(Boolean);
  return (
    '<div data-testid="bill-next-' +
    esc(chit.chit_id) +
    '">' +
    (rows.length
      ? rows.map((item) => CBList.nextRow(['<span style="color:var(--muted)">' + item[0] + '</span> ' + item[1]], [])).join('')
      : '<div style="color:var(--muted);font-size:var(--fs-1)">' + esc(tx('Nothing more is recorded')) + '</div>') +
    '</div>'
  );
}
/** the open bill chits of a folder read (api() may collapse {chits:[…]} to the array) */
function billChitList(rows) {
  return Array.isArray(rows) ? rows : (rows && (rows.chits || rows.rows || rows.data)) || [];
}
/** the numbers of a books row: the party's open bills as the api says them (bill_nos), less those a chit row of the same party already shows; one reads as it is, several as "CB-120 and 2 more" (the opened row lists them all) */
function accBillBookNumbers(party, list) {
  const name = String(party.name || '').trim().toLowerCase(),
    mine = (chit) => ((chit.bill || {}).party_id ? String(chit.bill.party_id) === String(party.party_id) : String(chit.counterparty_name || '').trim().toLowerCase() === name),
    shown = new Set(list.filter(mine).map((chit) => chit.bill_no)),
    numbers = (party.bill_nos || []).filter((number) => !shown.has(number));
  return { bill_nos: numbers, bill_no: numbers.length > 1 ? numbers[0] + ' ' + txf('and {n} more', { n: numbers.length - 1 }) : numbers[0] || '' };
}
/** accBillsFromBooks(folder, list) → E19: the books' own dues beside the chit rows, so the Bills list shows both sides - a party the books owe (or are owed) that holds no open chit is a row of its own ("In your books"); nothing is added up from chits */
async function accBillsFromBooks(folder, list) {
  const supplierSide = folder.code === 'B-2100',
    owed = await bkDuesPages((more) => api('booksDues', { query: Object.assign({ side: supplierSide ? 'supplier' : 'customer', bill_nos: '1' }, more) })).catch((failure) => {
      if (typeof cbQuiet === 'function') cbQuiet('accounts: the books dues were not read, the chit rows stand alone', failure);
      return null;
    }),
    dueParties = ((owed && owed.parties) || []).filter((p) => Number(p.balance_minor) !== 0),
    /* U11 (critic): a party's "In your books" row was hidden by ANY chit of the same name, so a party the books owe vanished behind a paid or unrelated chit. The api now says, per chit, which party holds it
       (bill.party_id) and what the books owe that party beyond its open chits (bill.party_uncovered_minor, decided server-side, REQ-UNPAID-BILLS): the page matches by party id and SHOWS that figure, it adds and compares nothing. A chit with no party fact (no books) keeps the old name rule. */
    uncovered = new Map(),
    haveChit = new Set(),
    _fold = list.forEach((c) => {
      const bill = c.bill || {};
      haveChit.add(String(c.counterparty_name || '').trim().toLowerCase());
      if (bill.party_id) uncovered.set(String(bill.party_id), Number(bill.party_uncovered_minor || 0));
    }),
    bookRows = dueParties
      .filter((p) => (uncovered.has(String(p.party_id)) ? uncovered.get(String(p.party_id)) > 0 : !haveChit.has(String(p.name || '').trim().toLowerCase())))
      .map((p) => Object.assign(accBillBookNumbers(p, list), { chit_id: 'books-' + p.party_id, books: true, counterparty_name: p.name, currency: owed.currency, value: CBUiMoney.minorToMajor(uncovered.has(String(p.party_id)) ? uncovered.get(String(p.party_id)) : Math.abs(Number(p.balance_minor)), owed.currency), created_at: p.oldest_due, bill: { label: supplierSide && Number(p.balance_minor) > 0 ? tx('Supplier credit in your books') : !supplierSide && Number(p.balance_minor) < 0 ? tx('Customer credit in your books') : tx('In your books') } })),
    rowsAll = list.concat(bookRows),
    /* BF-F-01: the sentence is the api's total_minor read by its sign (bkDuesWords, the one wording Payables shares) - never abs() */
    booksWords = dueParties.length ? bkDuesWords(supplierSide ? 'supplier' : 'customer', owed.total_minor, owed.currency) : '',
    booksSide = !list.length && booksWords ? { n: dueParties.length, words: booksWords, supplier: supplierSide, credit: supplierSide ? Number(owed.total_minor) > 0 : Number(owed.total_minor) < 0 } : null,
    booksLine = booksWords ? '<p data-testid="bills-books-total" style="margin:8px 0;color:var(--muted)">' + esc(booksWords + ' (' + dueParties.length + ')') + '</p>' : '';
  return { rowsAll, booksSide, booksLine };
}
/** the Received / Issued tabs of Unpaid bills, each with how many rows it holds (the rows are the server's: the page counts none of its own) */
function accBillTabsHTML(systemFolders, sides) {
  const word = (folder) => tx(folder.code === 'B-2100' ? 'Received, unpaid' : 'Issued, unpaid'); /* FW2-06: the count is the OPEN ones (3 issued, 2 unpaid read "Issued 2"): the tab says unpaid */
  const tab = (item) =>
    `<button data-cbsid="BKS001-B04" type="button" class="tab" data-testid="bills-tab-${esc(item.code)}" data-code="${esc(item.code)}" aria-pressed="${item.code === ACCOUNTS_PAGE.billTab}">${word(item)}<span class="n">${sides[item.code].rowsAll.length}</span></button>`;
  return '<div class="tabs" role="group">' + systemFolders.map(tab).join('') + '</div>';
}
/** the sort choices of the Bills list (by date, name, bill no, amount, step) */
function accBillSorts() {
  const by = (f, num) => (a, b) => (num ? f(a) - f(b) : String(f(a)).localeCompare(String(f(b)), undefined, { numeric: true }));
  return [
    { key: 'date', label: tx('Newest first'), cmp: (a, b) => String((b.bill || {}).bill_date || b.created_at || '').localeCompare(String((a.bill || {}).bill_date || a.created_at || '')) },
    { key: 'who', label: tx('Name'), cmp: by((c) => c.counterparty_name || '') },
    { key: 'no', label: tx('Bill no'), cmp: by((c) => c.bill_no || '') },
    { key: 'amount', label: tx('Amount'), cmp: by((c) => (accBillOwed(c) ? accBillOwed(c).owed : Number(c.value) || 0), true) },
    { key: 'step', label: tx('Step'), cmp: by((c) => (c.bill || {}).label || '') }
  ];
}
/** reads one side's open bill chits and the books' dues beside them (rows, totals, and how many received bills still wait) */
async function accBillLoadSide(folder) {
  const rows = await apiEveryPage('folderChits', 'chits', { params: { id: folder.folder_id }, query: { state: 'open' } }); /* ⚠️ api() collapses {chits:[…]} to the array (see loadFolderChits) */
  /* E19 (decided by practice: Xero's Bills to pay reads the payables ledger): the figure and the rows come from the BOOKS, the one GET /dues Dues paints (nothing is added up from chits).
     A party with an open bill CHIT keeps its chit rows (pay, open the chit); a party the books owe or are owed that holds no open chit is a row of its own ("In your books"), so a loader's or a move-in's bills show here as they do in Dues. */
  const built = await accBillsFromBooks(folder, billChitList(rows));
  built.waiting = Number((rows && rows.counts && rows.counts.waiting) || 0); /* the api's count of received bills the books do not hold yet (api() keeps the envelope's counts on the array) */
  return built;
}
/** the tab to show: the picked one, or (until the owner picks) the other side when the first has nothing open */
function accBillShown(systemFolders, sides) {
  let shownFolder = systemFolders.find((item) => item.code === ACCOUNTS_PAGE.billTab);
  let side = sides[shownFolder.code];
  /* BD-F-02: the screen opened on Received (nothing open) beside an Issued tab and a Dues screen that owe 116.00. Until the owner picks a tab, open on the side that has something open. */
  const other = systemFolders.find((item) => item.code !== shownFolder.code);
  if (!ACCOUNTS_PAGE.billPicked && !side.rowsAll.length && other && sides[other.code].rowsAll.length) {
    shownFolder = other;
    side = sides[other.code];
    ACCOUNTS_PAGE.billTab = other.code;
  }
  return { shownFolder, side };
}
/** the "nothing open" text of the Bills list, pointing at the books' dues when they hold some */
function accBillEmpty(booksSide) {
  return booksSide
    ? { title: tx('No bill chits are open'), sub: ' ' + booksSide.words + ' (' + booksSide.n + '). ' + tx('See') + ' ' + tx(booksSide.supplier ? 'Payables' : 'Receivables') + '.' }
    : { title: tx('Nothing open') };
}
/** the line that points at received bills not accepted yet (they are not owed, so not on this list): where to find them (To do) */
function accBillWaitingLine(waiting) {
  return waiting ? '<p data-testid="bills-waiting-pointer" style="margin:8px 0;color:var(--muted)">' + esc(tx(waiting === 1 ? '1 bill waits to be accepted: see To do' : waiting + ' bills wait to be accepted: see To do')) + '</p>' : '';
}
/** the add button: a new sales invoice on the Issued tab, a new bill on the Received one (when the books-start widget is loaded) */
function accBillAdd(shownFolder) {
  if (typeof CBBooksStart === 'undefined') return null;
  const sale = shownFolder.code === 'B-1300', kind = sale ? 'sale_invoice' : 'supplier_bill';
  return { words: '+ ' + tx(sale ? 'New sales invoice' : 'New bill'), testid: 'en-door-' + kind, press: () => CBBooksStart.docOpen(kind, 'bills') };
}
/** the one top (CBPageTop): Find, Download, Enlarge and the add button; Find and Download work on the list below (answers where the line stands) */
function accBillTop(body, shownFolder, list, find) {
  const place = bkTitleMore() || body.querySelector('[data-testid="bills-here"]');
  CBPageTop.head(place, body, {
    id: 'bills', large: tx('Unpaid bills'), add: accBillAdd(shownFolder),
    find: { said: tx('Find a name, bill, amount'), words: tx('Find'), value: find.words, typed: (words) => { find.words = words; list().search(words); } },
    menusRight: [{ key: 'get', label: tx('Download'), value: '', said: tx('Download'), options: [['csv', tx('CSV file (Excel opens it)')], ['print', tx('Print')]], testid: 'bills-get', plain: true }],
    pick: (key, value) => (value === 'csv' ? list().save() : window.print())
  });
}
/** the one list of a tab, under the tabs */
function accBillList(rowsAll, booksSide) {
  return CBList.mount($('bkl_bills'), {
    key: 'bills',
    t: tx,
    tools: { search: false, csv: false } /* the top line holds them */,
    sortMark: CBPageTop.sortMark,
    rows: () => rowsAll,
    id: (c) => c.chit_id,
    columns: accBillCols(),
    rowTid: (c) => 'bill-' + c.chit_id,
    /* WX-O2C (2026-10-13): all five by default — the top-3-by-prio default hid the Bill no and the Date at 1366 beside empty space,
       and the number is what a shopkeeper reads a bill by. Narrower containers still drop to cards (CBList). */
    defaultCols: ['who', 'no', 'amount', 'date', 'step'],
    /* a bill's row opens its sheet; its caret opens who took it and when */
    onOpen: (c) => (c.books ? undefined : openChitSheet(c.chit_id)),
    search: (c) => [c.counterparty_name, c.bill_no, ...(c.bill_nos || []), c.manual_subject, c.auto_subject, (c.bill || {}).label, c.value].join(' '),
    sorts: accBillSorts(),
    next: accBillNext,
    empty: accBillEmpty(booksSide)
  });
}
/** paints the Unpaid bills screen: a Received and an Issued tab, the one list under the shown tab */
async function accBills(body) {
  try {
    /* the folder list arrives through cap-folders.js's own splitter (_foldersFrom → UI.sysFolders), as the app reads it */
    _foldersFrom(await apiEveryPage('foldersList', 'folders'));
    const systemFolders = (UI.sysFolders || [])
      .filter((item) => item.code === 'B-2100' || item.code === 'B-1300')
      .sort((first, second) => (first.code === 'B-2100' ? -1 : 1) - (second.code === 'B-2100' ? -1 : 1));
    if (!systemFolders.length) {
      body.innerHTML = emptyState('🧾', tx('No bills folders'), '');
      return;
    }
    if (!systemFolders.some((item) => item.code === ACCOUNTS_PAGE.billTab)) ACCOUNTS_PAGE.billTab = systemFolders[0].code;
    /* RW2-10: a tab counts the rows of ITS list (the one the rows below are drawn from), never the folder's own count: both sides load together */
    const sides = {};
    await Promise.all(systemFolders.map(async (item) => { sides[item.code] = await accBillLoadSide(item); }));
    const { shownFolder, side } = accBillShown(systemFolders, sides);
    const { rowsAll, booksSide, booksLine, waiting } = side;
    if (!ACCOUNTS_PAGE.billFind || ACCOUNTS_PAGE.billFind.tab !== shownFolder.code) ACCOUNTS_PAGE.billFind = { tab: shownFolder.code, words: '' };
    let list = null;
    const find = ACCOUNTS_PAGE.billFind;
    body.innerHTML = '<div data-testid="bills-here"></div>' + accBillTabsHTML(systemFolders, sides) + booksLine + accBillWaitingLine(waiting) + '<div id="bkl_bills" data-testid="bills-list"></div>';
    CBList.reset('bills'); /* the Received and the Issued tab are two lists: a search or an open row does not carry across */
    list = accBillList(rowsAll, booksSide);
    accBillTop(body, shownFolder, () => list, find);
    if (find.words) list.search(find.words);
  } catch (failure) {
    body.innerHTML = bkErr(failure);
  }
}
