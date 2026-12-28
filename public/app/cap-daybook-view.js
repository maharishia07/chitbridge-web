/* cap-daybook-view.js — the DAY BOOK's "View as" switch and its ledger filter (ACC-464, BKS002; 5 Dec 2026 decision P-08: all four formats behind one remembered switch, one shared row design, a filter by classification with its total).
 * ID        BKS002
 * OWNER     cb-accounting
 * RISK      plain
 * CARD      14-accounting/books
 * OWNS      the Table as ONE ROW AN ENTRY behind the books switch part 'daybook' (options(), given to CBList.reform: the page's declared list is redrawn, never copied; BKS032) ·
 *           View as (A Table · B Words · C List · D Accounts) — the one gist line CBList draws under each entry, per mode, remembered per person on this device · the Classification filter (a CBList filter beside Kind, Tender, Counter, Person: the accounts present on the entries held) and its strip · the auditor's open question, said under the entry it is about, with Answer
 * CALLED BY cap-books.js (bkDvMount: gist · bkDaybook: mount); loaded by accounts-start.js
 * FLOW      pick a mode → localStorage → the list repaints (CBList refresh) · pick a classification (CBList's own filter; rows() marks the repaint, the filter's match says the pick, the page's watcher updates the strip) → rows narrow to the entries that touch it → ONE ledger read (booksLedger, limit 1) → the strip says the server's closing balance
 * ⭐ NO SECOND LIST: CBList stays the one renderer; this file only chooses the words of the gist line. ⭐ NOTHING IS ADDED HERE: the filter's figure is the ledger's own closing_minor over the range (the Ledgers page reads the same route); the entries' amounts come from bkDvGist, the page's one reader.
 *   D is today's line (every account with its amount). A is the account names only, the account the entry is counted as first; B says it in one sentence; C is the counted-as account alone.
 */
(function (root) {
  'use strict';
  var KEY = 'cb.db.viewas',
    MODES = [['A', 'Table'], ['J', 'Journal'], ['B', 'Words'], ['C', 'List'], ['D', 'Accounts']],
    state = { ledger: '', host: null, seen: '', painted: false, journalRows: [], journalApi: null };
  /** the remembered mode (this device); until a person picks one: A, the Table, on a wide screen, B, the Words, on a phone (Athi 10 Dec, daybook redesign) */
  function mode() {
    var saved = '';
    try { saved = root.localStorage.getItem(KEY) || ''; } catch (failure) { root.console.warn('day book view: the saved choice could not be read', failure); }
    return MODES.some(function (item) { return item[0] === saved; }) ? saved : (phone() ? 'B' : 'A');
  }
  function phone() { return !!(root.CBList && root.CBList.isPhone()); } /* DUP-8: the one phone width, CBList.isPhone */
  /** the list's own view for the mode: the Table is CBList's grid, the others read as lines under the gist row */
  function view() { return mode() === 'A' ? 'grid' : 'lines'; }
  function setMode(value) {
    try { root.localStorage.setItem(KEY, value); root.localStorage.removeItem('cblist.daybook'); root.localStorage.removeItem('cblist.daybook-rows'); } catch (failure) { root.console.warn('day book view: the choice could not be saved', failure); }
    if (root.bkTab) root.bkTab('daybook', true);
  }
  /** an amount without its currency symbol: the header says the one symbol, the figures are tabular and right-aligned */
  function plain(minor, currency) {
    var dec = root.bkDec(currency);
    return root.CBLocale.number(root.CBUiMoney.minorToMajor(minor, currency), { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  /** the reason for an entry, big: its word with the party and the document number (the one row label, day-book-kind dayBookRowWords), else the party, else the account it is counted as */
  function reason(entry) {
    return root.dayBookRowWords(entry) || root.bkDvParty(entry) || countedName(entry);
  }
  /** the name of the ledger the entry is counted as (day-book-kind.js dayBookCountedPart, the one answer); '' for an entry with no lines */
  function countedName(entry) {
    var part = root.dayBookCountedPart(entry, typeof root.packWord === 'function' ? root.packWord('taxName') : '');
    return part ? part.name : '';
  }
  /** escaped text with every entry number (series / year / serial) held on one line (a reversal's reason broke "MJ/2026-/27/000004" at its hyphen); a bank's UPI or NEFT string is not one and wraps */
  function keepNumbers(text) {
    return root.esc(text).replace(/\b[A-Z][A-Z0-9]{0,5}\/\d{2,4}(?:-\d{2})?\/\d{1,8}\b/g, '<span class="dbv-no">$&</span>');
  }
  /** the person chip, only when the maker is not the owner (ACC-501): the person in WORDS ("Alex Accountant (staff)", the one formatter madeByWho), the whole sentence on hover; the api's posted_by only (R8-11: initials alone said nothing to an auditor) */
  function madeBy(entry) {
    var words = root.bkPostedByText ? root.bkPostedByText(entry) : '', who = root.CBBooksActing && root.CBBooksActing.madeByWho ? root.CBBooksActing.madeByWho(entry) : '';
    if (!words) return '';
    return ' <span class="dbv-by" data-testid="db-made-by" title="' + root.esc(words) + '">' + root.esc(who || words) + '</span>';
  }
  /** one row an entry: is the maker the reader's own seat? (a firm then reads the short "Your firm"; empty already means the owner, ACC-501) */
  function ownName(entry) {
    var stamp = entry.posted_by, acting = root.CBBooksActing;
    return !!(stamp && acting && acting.isShopName && acting.isShopName(stamp.name || stamp.firm));
  }
  /** the chip of the reader's own firm: two words, the whole sentence on hover; nothing for a reader who is no firm */
  function yourFirm(entry) {
    var acting = root.CBBooksActing;
    return acting.isFirm && acting.isFirm() ? ' <span class="dbv-by" data-testid="db-made-by" title="' + root.esc(root.bkPostedByText ? root.bkPostedByText(entry) : '') + '">' + root.esc(root.CBRoles.ownFirm()) + '</span>' : '';
  }
  /** the classification, small, under the big reason: the account the entry is counted as (P-08: "the reason is the big text and the classification small beside it") */
  function classLine(entry) {
    var first = countedName(entry);
    var number = entry && entry.entry_no ? String(entry.entry_no) : ''; /* walk P2 row 35: a row that reads only "Sale" says WHICH sale: its entry number rides with the account */
    var words = first && number ? first + ' · ' + number : first || number;
    return words ? '<small class="dbv-cls" data-testid="db-class" style="color:var(--grey)">' + keepNumbers(words) + '</small>' : '';
  }
  /** the Table row's first line, across the whole row: the description (two lines at most, the whole of it on hover, on focus and in the opened row), who made it, the auditor's question */
  function headLine(entry, oneRow) {
    var what = reason(entry), said = oneRow ? what.replace(/^Bank statement [^:]{6,30}: /, '') : what; /* one row an entry: the date has its own column, the bank's own words come first; the whole on hover */
    return '<span class="dbv-d" title="' + root.esc(what) + '">' + keepNumbers(said) + '</span>' + (oneRow && ownName(entry) ? yourFirm(entry) : madeBy(entry)) + revLine(entry) + askLine(entry);
  }
  /** the start of the second line: the date (hidden by cap-daybook.css while the Date column stands), the account it is counted as and the entry number */
  function metaLine(entry) {
    var day = root.bkDvFmt ? root.bkDvFmt(String(entry.posting_date || '').slice(0, 10), { day: '2-digit', month: 'short' }) : '';
    return '<span class="dbv-date">' + root.esc(day) + '</span>' + classLine(entry);
  }
  /** booksfix2-1224: the entry's two-way reversal link ("Reversed by MJ/…" · "Reverses MJ/…"), the page's one renderer (cap-books.js bkDvRevChip), under the reason in EVERY view; '' for an entry that is neither */
  function revLine(entry) { return typeof root.bkDvRevChip === 'function' ? root.bkDvRevChip(entry) : ''; }
  /** FW4-07: the question waits on THIS seat and the seat answers (the seat that CHECKS is never asked to Answer: once the owner replied its chip says "Answered: check it") */
  function asksThisSeat(mk, id) { return mk.turn(id) === 'waiting' && !mk.mayCheck(id); }
  /** ACC-467b: what was asked LAST: the server's latest message of the other side on the open query, else the question itself */
  function lastAsked(row) { return row.latest_message || row.note; }
  /** the auditor's open question to THIS seat, said in words under the entry with Answer (P-04: it was hidden inside the entry until clicked); '' when no question waits on this seat. The mark is the api's, read by the one mark control (cap-mark.js turn / row). */
  function askLine(entry) {
    var mk = root.BK && root.BK.mk, id = entry && entry.entry_id, row = mk && id != null ? mk.row(id) : null;
    if (!row || !row.note || !asksThisSeat(mk, id)) return '';
    var who = row.by_firm || row.by_name || root.tx('Your auditor');
    return '<span class="dbv-ask" data-testid="db-ask-' + root.esc(entry.entry_no) + '"><b>' + root.esc(root.txf('{who} asks:', { who: who })) + '</b> <span>' + root.esc(lastAsked(row)) + '</span> <button type="button" class="btn sm" data-cbsid="CMP058-B02" data-dbv-answer="' + root.esc(id) + '" data-testid="db-answer-' + root.esc(entry.entry_no) + '">' + root.esc(root.tx('Answer')) + '</button></span>';
  }
  /** the Table's columns: Description, Debit, Credit added to the page's own; Date and the mark chips stay; Ref and Source are the page's Entry and Tender, left to the chooser */
  function tableCols(cols, currency) {
    if (mode() !== 'A') return cols.filter(function (c) { return c.key === 'date' || c.pin === 'end' || c.key === 'mark' || c.key === 'evidence' || c.key === 'flag'; }); /* Words, List and Accounts read the entry from the gist line: the flow keeps the date, the chips and the pinned amount */
    var amount = function (key, label) {
      return { key: key, label: label, prio: 1, num: true, keep: true, html: true, w: 130, sort: 'amount', cell: function (e) { var n = root.dayBookTotal(e); return '<span class="dbv-n dbv-' + key + '" data-testid="db-' + key + '-' + root.esc(e.entry_no) + '">' + (n == null ? '' : plain(n, currency)) + '</span>'; } /* an entry balances: Debit and Credit are the api's one total_minor */ };
    };
    var desc = { key: 'desc', label: root.tx('Description'), prio: 1, stretch: true, html: true, head: headLine, cell: metaLine }; /* CBList draws `head` as the row's first line; the cell and the money columns make the second */
    cols = cols.filter(function (c) { return c.key !== 'amount'; }).map(function (c) { return c.key === 'date' ? Object.assign({}, c, { w: 150 }) : c.key === 'mark' ? Object.assign({}, c, { w: 240, keep: true }) : c.key === 'bill' ? Object.assign({}, c, { label: root.tx('Source') }) : c; }); /* the Bill column is where the entry came from (a bill, a walk-in day, a bank line): the Table calls it Source (P-05); it stays in the chooser, not among the five that open */ /* Debit and Credit say the amount: no third copy, and the date keeps its room; Debit and Credit are `keep`: a narrow box squeezes the description, never leaves the amount out (walk run 15: they were dropped first, being last of the same priority) */
    var at = cols.map(function (c) { return c.key; }).indexOf('date') + 1;
    return cols.slice(0, at).concat([desc, amount('debit', root.tx('Debit')), amount('credit', root.tx('Credit'))], cols.slice(at));
  }
  /** the five columns the Table opens with: Date · Description · Debit · Credit · Mark (the mark, evidence and saved chips, whichever the seat has) */
  function defaultCols(cols) {
    var keep = { date: 1, desc: 1, debit: 1, credit: 1, mark: 1, evidence: 1, flag: 1 };
    return cols.filter(function (c) { return keep[c.key]; }).map(function (c) { return c.key; });
  }
  /** a day's heading: the date and ONE total (the server's Dr of the day); '' when the server sent none, so the page's own line stands */
  function dayFig(drcr, currency) { return drcr ? plain(drcr.dr, currency) : ''; }
  /** the Day book's own stylesheet (cap-daybook.css, tokens only), linked once, the way the page loads its other files */
  function sheet() {
    if (!root.document || root.document.getElementById('dbv-css')) return;
    var link = root.document.createElement('link');
    link.id = 'dbv-css'; link.rel = 'stylesheet'; link.href = '/app/cap-daybook.css';
    root.document.head.appendChild(link);
  }
  /** the gist line of one entry in the chosen mode; `base` is the page's own D line */
  function gist(entry, currency, base) {
    var chosen = mode(), parts = root.bkDvGist(entry);
    if (chosen === 'D' || chosen === 'A' || !parts.length) return base(entry, currency); /* A draws through html() (the row template); its text stays today's line */
    if (chosen === 'C') return countedName(entry);
    if (chosen === 'B') return root.dayBookCountedAs(entry, function (minor) { return root.bkMoney(minor, currency); }, typeof root.packWord === 'function' ? root.packWord('taxName') : '');
    return parts.map(function (item) { return item.name; }).join(' · ');
  }
  /** the gist line as trusted markup for CBList's gistHtml: A is the reason BIG, then small: A the account it is counted as, B the words (counted as, amount, side), C nothing, D today's line (P-08) */
  function html(entry, currency, base) {
    var chosen = mode();
    if (chosen === 'D') return root.esc(gist(entry, currency, base)) + revLine(entry) + askLine(entry);
    var what = reason(entry), small = function (testid, text) { return ' <small data-testid="' + testid + '" style="color:var(--grey)">' + root.esc(text) + '</small>'; };
    if (chosen === 'C') return '<b data-testid="db-reason" class="cbl-clamp2">' + keepNumbers(what) + '</b>' + revLine(entry) + askLine(entry);
    return '<b data-testid="db-reason" class="cbl-clamp2">' + keepNumbers(what) + '</b>' + (chosen === 'B' ? small('db-words', gist(entry, currency, base)) : small('db-class', countedName(entry))) + revLine(entry) + askLine(entry);
  }
  /** an entry touches this ledger when one of its lines carries the code */
  function touches(entry, code) {
    return (entry.lines || []).some(function (item) { return String(item.code) === String(code); });
  }
  /** the Classification filter, one of the list's own (beside Kind, Tender, Counter, Person): an entry matches when one of its lines carries the account; the options are the accounts present on the entries held */
  function filter(entries) {
    return { key: 'class', label: root.tx('Classification'), all: root.tx('Classification'), match: function (entry, code) { state.seen = code; return touches(entry, code); }, /* the list asks every row once per paint with the picked account: that is how the strip learns the pick (CBList's state() is not usable on a list that kept its default columns) */ options: ledgers(entries).map(function (item) { return { v: item[0], label: item[0] + ' ' + item[1] }; }) };
  }
  /** the rows the list draws: all of them, and a mark that a paint began (the filter, its chip's × and Clear all all repaint through here) */
  function rows(all) {
    state.seen = '';
    state.painted = true;
    return all;
  }
  /** after a paint the strip follows the account the filter was asked with (none asked: none picked) */
  function follow() {
    if (!state.painted) return;
    state.painted = false;
    if (state.seen === state.ledger) return;
    state.ledger = state.seen;
    strip(state.host);
  }
  /** the accounts present on the entries held, by code: [[code, name]] */
  function ledgers(entries) {
    var seen = {};
    (entries || []).forEach(function (entry) { (entry.lines || []).forEach(function (item) { seen[String(item.code)] = item.name; }); });
    return Object.keys(seen).sort().map(function (code) { return [code, seen[code]]; });
  }
  function select(id, code, label, options, chosen) {
    return '<select class="inp sm" id="' + id + '" data-cbsid="' + code + '"' + root.bkMountAttribute('CMP041') + ' data-testid="' + id.replace(/_/g, '-') + '" aria-label="' + root.esc(label) + '" style="max-width:min(22em,100%)">' +
      options.map(function (item) { return '<option value="' + root.esc(item[0]) + '"' + (item[0] === chosen ? ' selected' : '') + '>' + root.esc(item[1]) + '</option>'; }).join('') + '</select>';
  }
  /** the strip under the switch: the server's closing balance of the picked ledger over the range (one read), or nothing */
  async function strip(host) {
    var box = host && host.querySelector('[data-testid="db-ledger-strip"]');
    if (!box) return;
    if (!state.ledger) { box.textContent = ''; return; }
    var book = root.BK.dv, want = state.ledger;
    try {
      var reply = await root.api('booksLedger', { params: { account: want }, query: { from: book.range.from, to: book.range.to, limit: 1 } });
      if (state.ledger !== want) return;
      box.textContent = root.txf('{a}: balance at the end of this range: {m}', { a: (reply.account && reply.account.name) || want, m: root.bkDrCr(reply.closing_minor, reply.currency) });
    } catch (failure) {
      root.bkQuiet('daybook-ledger-strip', failure);
      box.textContent = '';
    }
  }
  /** a narration the phone's two-line clamp cut gets "more" under it (data-cut on its line; the list's own tap handler, list-ctl-click.js onClickMore, opens it whole). Rows are drawn by CBList, so the page watches its list and marks after each paint. */
  var watching = false;
  function markCut() {
    var more = root.tx('more');
    [].forEach.call(root.document.querySelectorAll('#bk_dvlist .cbl-clamp2'), function (line) {
      var cut = !line.classList.contains('open') && line.scrollHeight > line.clientHeight + 1, gist = line.parentNode; /* sum-ok: a one-pixel rounding slack on a measured height, not money */
      if (!gist || !gist.setAttribute) return;
      if (cut) { gist.setAttribute('data-cut', ''); gist.setAttribute('data-more', more); } else gist.removeAttribute('data-cut');
    });
  }
  /** a tap on a cut narration opens it whole, the next closes it; the row itself does not open (the capture listener ends the click before the list's own handler). A line that fits is not a target. */
  /** Answer on an entry's question line opens that question's own sheet (the one mark control); true when the tap was an Answer */
  function answerTap(event) {
    var button = event.target && event.target.closest ? event.target.closest('[data-dbv-answer]') : null;
    var id = button && button.getAttribute ? button.getAttribute('data-dbv-answer') : null;
    if (id == null) return false;
    event.stopPropagation();
    if (root.BK && root.BK.mk) root.BK.mk.sheet(id, {});
    return true;
  }
  function onTap(event) {
    if (answerTap(event)) return;
    var line = event.target && event.target.closest ? event.target.closest('#bk_dvlist .cbl-clamp2') : null;
    if (!line) return;
    var open = line.classList.contains('open');
    if (!open && line.scrollHeight <= line.clientHeight + 1) return; /* sum-ok: a one-pixel rounding slack on a measured height, not money */
    event.stopPropagation();
    line.classList.toggle('open', !open);
    markCut();
  }
  function watch() {
    if (watching || !root.MutationObserver || !root.document.body) return;
    watching = true;
    root.document.addEventListener('click', onTap, true);
    var queued = false, later = root.requestAnimationFrame || root.setTimeout;
    var run = function () { if (queued) return; queued = true; later(function () { queued = false; markCut(); follow(); journal(); }); };
    new root.MutationObserver(run).observe(root.document.body, { childList: true, subtree: true });
    root.addEventListener('resize', run);
  }
  /** the Journal view (23 Dec 2026): one list row per account line of every entry read, debit lines first then credit lines set in, the entry's reason on its first row; the day book's own entries, nothing added. CBList stays the one renderer */
  function journalRows(entries) {
    var out = [];
    entries.forEach(function (entry) {
      var lines = entry.lines || [], debits = lines.filter(function (item) { return Number(item.dr_minor) > 0; }); /* sum-ok: the sign of the line's own figure picks the side, nothing is added */
      var ordered = debits.concat(lines.filter(function (item) { return debits.indexOf(item) < 0; }));
      ordered.forEach(function (line, index) {
        out.push({ id: entry.entry_no + '#' + index, entry: entry, line: line, first: index === 0, credit: debits.indexOf(line) < 0 });
      });
    });
    return out;
  }
  /** the money cell of one side: the line's own figure, empty on the other side */
  function journalSide(minor, currency) { return minor ? root.esc(root.bkMoney(minor, currency)) : ''; }
  function journalColumns(currency) {
    var word = root.tx, num = { num: true, html: true, w: 130, keep: true }; /* C02 (rehearsal critic, 24 Dec): a journal without Debit and Credit is not a journal, so the two money columns are never folded away; 110 + 170 + 240 + 130 + 130 = 780 fits 1152 with the sidebar open */
    return [
      { key: 'date', label: word('Date'), w: 110, prio: 1, html: true, cell: function (row) { return row.first ? root.esc(root.bkDate(row.entry.posting_date || row.entry.date)) : ''; } },
      { key: 'entry', label: word('Entry'), w: 170, prio: 3, html: true, cell: function (row) { return row.first ? '<span class="mono">' + root.esc(row.entry.entry_no || '') + '</span>' + (reason(row.entry) ? '<br><small style="color:var(--grey)">' + root.esc(reason(row.entry)) + '</small>' : '') + revLine(row.entry) : ''; } },
      { key: 'account', label: word('Account'), w: 240, prio: 1, html: true, cell: function (row) { return '<span' + (row.credit ? ' style="padding-inline-start:24px"' : '') + '><span class="mono">' + root.esc(row.line.code) + '</span> ' + root.esc(row.line.name || '') + '</span>'; } },
      Object.assign({ key: 'debit', label: word('Debit'), prio: 1, cell: function (row) { return journalSide(row.line.dr_minor, currency); } }, num),
      Object.assign({ key: 'credit', label: word('Credit'), prio: 1, cell: function (row) { return journalSide(row.line.cr_minor, currency); } }, num)
    ];
  }
  /** the journal's own host, made once, standing right under the entries list */
  function journalHost(list) {
    var host = root.document.getElementById('bk_dvj');
    if (host) return host;
    host = root.document.createElement('div');
    host.id = 'bk_dvj';
    host.setAttribute('data-testid', 'db-journal');
    list.parentNode.insertBefore(host, list.nextSibling);
    return host;
  }
  /** what the entries read looks like now: how many, the last number, the currency; a change in it means the journal is drawn again */
  function entriesMark(data) {
    var entries = data.entries || [];
    return entries.length + '|' + (entries.length ? entries[entries.length - 1].entry_no : '') + '|' + data.currency;
  }
  /** the journal list: one CBList mount, made once and refreshed after */
  function journalPaint(host, data) {
    state.journalRows = journalRows(data.entries || []);
    if (state.journalApi) { state.journalApi.refresh(); return; }
    state.journalApi = root.CBList.mount(host, { key: 'daybook-journal', toprow: topRow() /* the list is hidden in this view: the dropdown that leads back stands in the journal's own line */, t: root.tx, view: 'grid', fill: false, rows: function () { return state.journalRows; }, id: function (row) { return row.id; }, rowTid: function (row) { return 'db-jrow-' + row.id; }, columns: function () { return journalColumns(data.currency); }, defaultCols: ['date', 'entry', 'account', 'debit', 'credit'] });
  }
  /** Journal mode: the list of entries is hidden and the journal list stands under the switch; any other mode shows the entries again. Called on every page change, it repaints only when the entries read changed */
  function journal() {
    var list = root.document && root.document.getElementById('bk_dvlist'), data = root.BK && root.BK.dv && root.BK.dv.r;
    if (!list || !data) return;
    var host = journalHost(list), on = mode() === 'J';
    list.style.display = on ? 'none' : '';
    host.style.display = on ? '' : 'none';
    if (!on || host.getAttribute('data-mark') === entriesMark(data)) return;
    host.setAttribute('data-mark', entriesMark(data));
    journalPaint(host, data);
  }
  /** the Day book's one line of controls: the switch part 'daybookrow', on a screen wider than a phone, with both row files loaded */
  function oneRow() {
    return typeof root.bookForm === 'function' && root.bookForm('daybookrow') && !phone() && !!root.CBTopRow && !!root.CBListTopRow;
  }
  /** "View as" as a dropdown of the top row, named by the chosen view */
  function viewMenu() {
    var choices = MODES.map(function (item) { return [item[0], root.tx(item[1])]; });
    return { key: 'viewas', label: root.tx('View as'), value: mode(), options: choices, testid: 'db-viewas', plain: true };
  }
  /** what the list is given for its top row; nothing when the page keeps its row of view words */
  function topRow() {
    return oneRow() ? { sortInFilters: true /* the heads sort, and Filters lists the orders */, menus: function () { return [viewMenu()]; }, pick: function (key, value) { setMode(value); } } : null;
  }
  /** the row of view words above the list; '' when the views are a dropdown in the list's own line */
  function switchHTML() {
    if (oneRow()) return '';
    return '<span class="dbv-lab">' + root.esc(root.tx('View as')) + '</span> ' +
      root.bkSwitchHTML(MODES.map(function (item) { return [item[0], item[1]]; }), mode(), 'bkDvSetMode', 'db-viewas'); /* the one row-of-words switch (cap-books-taccount.js): a press works the first time, no list to open */
  }
  /** the view switch and the strip, drawn once above the list */
  function mount(host) {
    if (!host || !root.BK || !root.BK.dv) return;
    sheet();
    watch();
    state.ledger = '';
    state.journalApi = null; /* the tab was drawn again: the old journal list went with its page */
    state.host = host;
    host.innerHTML = '<span class="mut" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' + switchHTML() + /* the one row-of-words switch (cap-books-taccount.js): a press works the first time, no list to open */
      '<span class="sub" data-testid="db-ledger-strip" style="font-size:var(--fs-1)"></span></span>';
    root.bkDvSetMode = setMode;
    journal();
  }
  /* ── ONE ROW AN ENTRY (the owner, 25 Dec 2026), behind the books switch part 'daybook': date · what · debit · credit · amount · evidence, month headings with their count.
   ⭐ Off (no switch, a phone, another view) leaves the declared list untouched. ⭐ Nothing is added up: the amount and a month's count are the server's. ⭐ Nothing is lost: the entry opens as before; Mark and Saved stand with the evidence. */
  /** is the one-row form drawn now: the switch part is on, the Table is the view, and the screen is not a phone */
  function on() {
    return typeof root.bookForm === 'function' && root.bookForm('daybook') && mode() === 'A' && !phone();
  }
  /** the account of one side of an entry: the first that is not tax (else the tax one), and how many more stand on that side */
  function side(entry, key) {
    var found = root.dayBookSideLines(entry.lines || [], key); /* day-book-kind.js: the one rule for which account names a side */
    if (!found.line) return { name: '', more: 0, others: '' };
    /* ACCOUNTS are counted, not lines: two lines on the main account are still that one account */
    var seen = {}, others = [];
    seen[found.line.code] = 1;
    (entry.lines || []).forEach(function (line) {
      if (!(line[key] > 0) || seen[line.code]) return; /* sum-ok: which side the line stands on */
      seen[line.code] = 1;
      others.push(String(line.name || ''));
    });
    return { name: String(found.line.name || ''), more: others.length, others: others.join(', ') };
  }
  /** "Motor vehicle expenses and 1 more", as markup, the whole of it on hover */
  function sideHTML(entry, key, testid) {
    var found = side(entry, key), rest = found.more ? root.txf('and {n} more', { n: found.more }) : '', words = rest ? found.name + ' ' + rest + ': ' + found.others : found.name;
    /* the count stands on its own line, never cut; the other account is named on hover and, unseen, for a screen reader */
    return '<span class="dbr-side" data-testid="' + testid + '-' + root.esc(entry.entry_no) + '" title="' + root.esc(words) + '"><span class="dbr-acct">' + root.esc(found.name) + '</span>' +
      (rest ? ' <span class="dbr-more">' + root.esc(rest) + '</span><span class="dbr-sr">: ' + root.esc(found.others) + '</span>' : '') + '</span>';
  }
  /** the three columns the form adds: both sides by name, then the one amount */
  function columns(currency) {
    var accountColumn = function (key, label, field, testid) {
      return { key: key, label: root.tx(label), prio: 1, keep: true, html: true, w: oneRow() ? 110 : 200, maxw: oneRow() ? 110 : 200, minw: oneRow() ? 90 : 120, cell: function (entry) { return sideHTML(entry, field, testid); }, value: function (entry) { return side(entry, field).name; } };
    };
    var amount = { key: 'amount', label: root.tx('Amount') + (oneRow() ? ' ' + currency : ''), /* the currency once, in the head */ prio: 1, num: true, keep: true, html: true, w: 92, sort: 'amount', cell: function (entry) { var total = root.dayBookTotal(entry); return '<span data-testid="db-amount-' + root.esc(entry.entry_no) + '">' + (total == null ? '' : plain(total, currency)) + '</span>'; } };
    return [accountColumn('dracc', 'Debit a/c', 'dr_minor', 'db-dracc'), accountColumn('cracc', 'Credit a/c', 'cr_minor', 'db-cracc'), amount];
  }
  /** the month's heading says how many entries it holds (the server's count); day and week keep their own figures */
  function group(declared) {
    var fig = function (rows, mode, key) {
      if (mode !== 'month') return declared.fig(rows, mode, key);
      var count = root.bkDvGroupEntries(mode, key);
      return count == null ? '' : root.txn('{count} entry', '{count} entries', count);
    };
    return Object.assign({}, declared, { default: 'month', fig: fig });
  }
  /** one column for what stands behind an entry: the evidence chip, then the Mark and Saved chips the page already draws, side by side */
  function proof(byKey) {
    var chips = ['evidence', 'mark', 'flag'].filter(function (key) { return byKey[key]; }).map(function (key) { return byKey[key]; });
    if (!chips.length) return [];
    var width = oneRow() ? 96 : 132; /* the "Reversal" chip's width; the account names get the rest of the room */
    return [Object.assign({}, chips[0], { prio: 1, keep: true, w: width, maxw: width, minw: width, html: true, cell: function (entry) { return '<span class="dbr-proof">' + chips.map(function (chip) { return chip.cell(entry); }).join('') + '</span>'; } })];
  }
  /** the bill's number in the opened entry, as the link that opens its sheet: a narrow list drops the Document column, so the number must not stand there only */
  function billLine(entry, label) {
    var source = entry.source || {}, tid = 'db-src-open-' + entry.entry_no, day = source.kind === 'day';
    if (day ? !(source.bills && source.bills.length) : !source.chit_id) return ''; /* nothing to open: no line */
    var link = day ? root.bkDayBillsLink(source, tid) : root.bkBillPart(source, tid);
    return link ? '<div class="sub" data-testid="db-open-doc">' + root.esc(label) + ' · ' + link + '</div>' : '';
  }
  /** the declared list, redrawn as one row an entry; its own saved columns and grouping (key 'daybook-rows'), so the old view's choices do not fold into it */
  function options(declared, currency) {
    var byKey = {}, what = { key: 'desc', label: root.tx('What'), prio: 1, stretch: true, minw: oneRow() ? 170 : 110, maxw: !oneRow() && root.innerWidth < 1300 ? 160 : 0 /* narrower windows: "What" is cut before the account names are */, html: true, cell: function (entry) { return '<span class="dbr-what" title="' + root.esc([reason(entry), entry.entry_no, root.bkPostedByText && root.bkPostedByText(entry)].filter(Boolean).join(' · ')) + '">' + headLine(entry, true) + '<span class="dbr-no">' + root.esc(entry.entry_no || '') + '</span></span>'; }, value: function (entry) { return reason(entry); } };
    declared.columns.forEach(function (column) { byKey[column.key] = column; });
    var date = Object.assign({}, byKey.date, { w: 136, maxw: 136, minw: 136 /* the cell holds the row arrow too: 104 put the date into WHAT */, keep: true });
    var shown = [date, what].concat(columns(currency), proof(byKey));
    var taken = { date: 1, desc: 1, debit: 1, credit: 1, amount: 1, evidence: 1, mark: 1, flag: 1 };
    var total = root.BK && root.BK.dv && root.BK.dv.r ? root.BK.dv.r.total : null;
    var rest = declared.columns.filter(function (column) { return !taken[column.key]; });
    var list = Object.assign({}, declared, { key: 'daybook-rows', view: 'grid', columns: shown.concat(rest), defaultCols: shown.map(function (column) { return column.key; }), group: group(declared.group), total: total, readAllFirst: true, formOf: declared.key });
    var opened = declared.next; /* what the row only says on hover stands in the opened row too (a keyboard or a finger has no hover); who made it is said there already (bkPostedByHTML) */
    if (opened) list.next = function (entry, ctx) { return '<div class="sub" data-testid="db-all-words">' + root.esc(reason(entry)) + '</div>' + billLine(entry, byKey.bill ? byKey.bill.label : '') + opened(entry, ctx); };
    delete list.gist;
    delete list.gistHtml;
    delete list.gistTid;
    return list;
  }
  root.CBDayRows = { on: on, side: side, options: options };
  /* the page declares its Day book once (cap-books.js bkDvMount); the one-row form is asked for at each mount of it */
  if (root.CBList && root.CBList.reform) root.CBList.reform('daybook', function (declared) { return on() ? options(declared, root.BK.dv.r.currency) : declared; });
  root.CBDayView = { topRow: topRow, journalRows: journalRows, mount: mount, gist: gist, html: html, filter: filter, rows: rows, follow: follow, askLine: askLine, classLine: classLine, mode: mode, view: view, markCut: markCut, onTap: onTap, tableCols: tableCols, defaultCols: defaultCols, dayFig: dayFig, reason: reason, plain: plain, modes: MODES, ledgers: ledgers, touches: touches };
})(typeof window !== 'undefined' ? window : globalThis);
