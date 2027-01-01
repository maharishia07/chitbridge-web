/* app/bank-batch-page.js — BATCH UPLOAD, under Bank: every statement the server is working through, and how far it is (drawing ACCEPTED-batch-upload-1230.html).
 * ID        BKS056
 * OWNER     cb-finance
 * RISK      money (starting a batch adds to the books; the server does the adding)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNS      bbatView(body) (the view 'bankbatch') · bbatDraw · bbatNew (the + New upload sheet: drop area, what the file holds, the account found from it) · bbatAct (Pause, Go on)
 * CALLED BY accounts-page-views.js (BK.views.bankbatch)
 * FLOW      GET /bank/batches → figures that filter → one line a file; a line opens its five figures; while one runs the list is read again every 2 s
 * ⭐ THE PAGE ADDS NOTHING: a new upload keeps the file (the Statements box's own checks) and asks the server to start; closing the page stops nothing.
 */
'use strict';
const BBAT_PAGE = { body: null, data: null, tab: 'all', open: null, shown: 6, timer: null, seen: {}, away: false, find: '', busy: false, refused: null, list: null };

const BBAT_FIGS = [
  ['all', 'All', () => true, 'all'],
  ['open', 'Not finished', (row) => row.state === 'running' || row.state === 'paused', 'open'],
  ['wait', 'Wait for you', (row) => row.state === 'finished' && row.wait > 0, 'wait'],
  ['finished', 'Finished', (row) => row.state === 'stopped' || (row.state === 'finished' && !row.wait), 'finished']
];

const bbatCount = (n) => (window.CBLocale ? window.CBLocale.number(Number(n || 0)) : String(n || 0));
const bbatDone = (row) => row.total - row.todo; /* sum-ok: a count of lines */

/** when it was started: the time today, Yesterday, else the day */
function bbatWhen(iso) {
  const at = new Date(iso), now = new Date(), days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(at.getFullYear(), at.getMonth(), at.getDate())) / 86400000);
  if (!days) return CBLocale.time(iso);
  if (days === 1) return tx('Yesterday');
  return CBLocale.date(iso, at.getFullYear() === now.getFullYear() ?{ day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }); /* no-year-ok: the year is said when it is not this one */
}

/** what the line says now → { words, tone } */
function bbatNow(row) {
  if (row.state === 'running') return BBAT_PAGE.away ? { words: tx('No internet here'), tone: 'w' } : { words: tx('Running'), tone: '' };
  if (row.state === 'paused') return { words: tx('Paused'), tone: 'w' };
  if (row.state === 'stopped') return { words: txf('Stopped, {done} of {total} added', { done: bbatCount(row.added), total: bbatCount(row.total) }), tone: 'w' };
  if (row.wait > 0) return { words: txn('{count} line waits for you', '{count} lines wait for you', row.wait), tone: 'w' };
  return { words: tx('Finished'), tone: 'ok' };
}

/** one press to what was added: the Day book, where each entry stands with its Undo */
const bbatSee = (row) => (row.added > 0 ? '<button type="button" class="btn" data-cbsid="BKS056-B04" data-bbat="see" data-id="' + esc(row.id) + '" data-testid="bbat-see">' + esc(txn('See the {count} entry', 'See the {count} entries', row.added)) + '</button>' : '');

/** how long a finished upload took, start to finish */
function bbatTook(row) {
  if (!row.finished_at) return '';
  const seconds = Math.max(1, Math.round((new Date(row.finished_at) - new Date(row.created_at)) / 1000)); /* sum-ok: a time */
  return seconds < 90 ? txn('Took {count} second.', 'Took {count} seconds.', seconds) : txn('Took {count} minute.', 'Took {count} minutes.', Math.round(seconds / 60));
}

/** the one button of a line, only for a seat the server takes it from */
function bbatButton(row) {
  const may = !(typeof bkbReadOnly === 'function' && bkbReadOnly());
  const button = (press, words) => '<button type="button" class="btn" data-cbsid="BKS056-B01" data-bbat="' + press + '" data-id="' + esc(row.id) + '" data-testid="bbat-' + press + '">' + esc(words) + '</button>';
  if (row.state === 'stopped') return '';
  if (row.state === 'finished') return row.wait > 0 ? button('answer', tx('Answer them')) : bbatSee(row);
  if (!may || row.steer === false) return ''; /* a firm steers only its own uploads: the server says which */
  return row.state === 'running' ? button('pause', tx('Pause')) : button('go', tx('Go on'));
}

const bbatBar = (row) => '<div class="bbat-pb' + ((row.state === 'running' && !BBAT_PAGE.away) || bbatDone(row) >= row.total ? '' : ' stop') + '"><i style="width:' + (row.total ? (100 * bbatDone(row)) / row.total : 0) + '%"></i></div>'; /* sum-ok: a width, not money */

/** about how long is left, from how fast the count moved since the last read; '' until two reads differ */
function bbatLeft(row) {
  const rate = (BBAT_PAGE.seen[row.id] || {}).rate;
  if (!rate || row.state !== 'running') return '';
  const seconds = row.todo / rate; /* sum-ok: a time left, from a count of lines */
  return seconds < 60 ? tx('Less than a minute left.') : txn('About {count} minute left.', 'About {count} minutes left.', Math.ceil(seconds / 60));
}
/** how fast each running upload goes, from what this page has seen */
function bbatPace(rows) {
  const now = Date.now();
  rows.forEach((row) => {
    const was = BBAT_PAGE.seen[row.id], done = bbatDone(row);
    const moved = !was || done !== was.done, running = row.state === 'running';
    /* the pace is measured from where this page first saw it running, so one slow read does not swing the time left */
    const start = !was || !running || done < was.from ? { from: done, since: now } : was;
    BBAT_PAGE.seen[row.id] = { done, at: moved ? now : was.at, from: start.from, since: start.since, rate: done > start.from && now > start.since ? ((done - start.from) * 1000) / (now - start.since) : 0 }; /* sum-ok: lines per second */
  });
}

/** the sentence under the five figures */
function bbatSays(row) {
  if (row.state === 'stopped') return tx('What was added stays in your books, each with its Undo. Load the same file again to add the rest.');
  if (row.state === 'paused') return row.why ? tx(row.why) : tx('Nothing is lost. Go on when you like.');
  if (row.state === 'finished') return [row.wait ? tx('The rest is in the books.') : tx('Every line of the file is accounted for.'), bbatTook(row)].filter(Boolean).join(' ');
  if (BBAT_PAGE.away) return tx('The file is with us, so the adding goes on. This count catches up when your internet is back.');
  if (Date.now() - ((BBAT_PAGE.seen[row.id] || {}).at || Date.now()) > 60000) return tx('Nothing has been added for more than a minute. If this goes on, press Pause and then Go on, or tell support.');
  return [tx('You can go on working or close this window.'), bbatLeft(row)].filter(Boolean).join(' ');
}

/** may this sign-in start an upload? The server says it for a firm (may_start); a person who only looks may not */
const bbatMayStart = () => !(typeof bkbReadOnly === 'function' && bkbReadOnly()) && BBAT_PAGE.data.may_start !== false;
/** is a count still moving: an upload runs, or a paused one finishes the line in hand */
const bbatMoving = () => !!BBAT_PAGE.data.running || BBAT_PAGE.data.rows.some((row) => row.busy);
/** "Stop this upload": for a paused one, or one with lines waiting (not in the accepted drawing) */
const bbatStop = (row) => ((row.state === 'paused' || (row.state === 'finished' && row.wait > 0)) && row.steer !== false && !(typeof bkbReadOnly === 'function' && bkbReadOnly()) ? '<button type="button" class="btn" data-cbsid="BKS056-B01" data-bbat="stop" data-id="' + esc(row.id) + '" data-testid="bbat-stop">' + esc(tx('Stop this upload')) + '</button>' : '');

/** why the waiting lines wait, in the server's own words */
const bbatReasons = (row) => (row.wait ? '<ul class="bbat-why" data-testid="bbat-why">' + (row.reasons || []).map((one) => '<li><b>' + esc(bbatCount(one.lines)) + '</b> ' + esc(tx(one.why)) + '</li>').join('') + '</ul>' : '');

/** the opened line: its figures, what waits and why, and its buttons */
function bbatBox(row) {
  const fact = (n, words) => '<div><b>' + esc(bbatCount(n)) + '</b><span>' + esc(words) + '</span></div>';
  const money = '<div data-testid="bbat-amount"><b>' + esc(bkMoneyShown(row.amount_minor, row.currency)) + '</b><span>' + esc(tx('amount added')) + '</span></div>';
  return '<p class="bbat-full">' + esc(row.file_name) + '</p>' + bbatBar(row) + '<div class="bbat-facts" data-testid="bbat-facts">' + fact(row.total, tx('lines in the file')) + fact(row.added, tx('added to the books')) + money + fact(row.there, tx('already there, left out')) + (row.state === 'stopped' ? fact(row.wait + row.todo, tx('let go')) + fact(0, tx('still to come')) : fact(row.wait, tx('wait for your answer')) + fact(row.todo, tx('still to come'))) +
    '</div>' + (row.state === 'stopped' ? '' : bbatReasons(row)) + '<div class="bbat-acts">' + bbatButton(row) + (row.state === 'finished' && !row.wait ? '' : bbatSee(row)) + bbatStop(row) + bbatLine(row) + '</div>';
}

/** beside the buttons: why the last press was refused, in the server's own sentence, else what the upload is doing */
const bbatLine = (row) => (BBAT_PAGE.refused && BBAT_PAGE.refused.id === row.id
  ? '<span class="bbat-st w" role="alert" data-testid="bbat-refused">' + esc(BBAT_PAGE.refused.words) + '</span>'
  : '<span data-testid="bbat-says">' + esc(bbatSays(row)) + '</span>');

/** the File cell: one line, cut with … when the column is narrow */
const bbatFileCell = (row) => '<span class="bbat-name" title="' + esc(row.file_name) + '">' + esc(row.file_name) + '<small class="bbat-under">' + esc(row.account_name) + '</small></span>';
/** the Started cell: when, and by whom where there is room */
function bbatStartedCell(row) {
  const who = row.by_owner ? tx('Owner') : row.by_name || '';
  return '<span title="' + esc(who) + '">' + esc(bbatWhen(row.created_at)) + '<span class="bbat-by">' + esc(who ? ', ' + who : '') + '</span></span>';
}
/** the Lines done cell: the count and its bar (the opened line shows the bar in its box) */
const bbatDoneCell = (row) => '<span data-testid="bbat-done">' + esc(txf('{done} of {total}', { done: bbatCount(bbatDone(row)), total: bbatCount(row.total) })) + '</span><span class="bbat-head-only">' + bbatBar(row) + '</span>';
/** the Now cell, in its tone */
function bbatNowCell(row) {
  const now = bbatNow(row);
  return '<span class="bbat-st ' + now.tone + '" data-testid="bbat-now">' + esc(now.words) + '</span>';
}
/** the columns of the list, in the accepted order; File gives way first, the last three always stand */
const bbatColumns = () => [
  { key: 'file', label: tx('File'), sort: 'file', keep: true, stretch: true, w: 110, minw: 90, html: true, cell: bbatFileCell },
  { key: 'started', label: tx('Started'), sort: 'started', prio: 5, w: 90, minw: 80, html: true, cell: bbatStartedCell },
  { key: 'done', label: tx('Lines done'), keep: true, w: 100, minw: 90, html: true, cell: bbatDoneCell },
  { key: 'amount', label: tx('Amount added'), sort: 'amount', num: true, keep: true, w: 130, minw: 136 /* a money figure is never cut or left out */, html: true, cell: (row) => esc(bkMoneyShown(row.amount_minor, row.currency)) },
  { key: 'now', label: tx('Now'), keep: true, w: 140, minw: 172, html: true, cell: bbatNowCell },
  { key: 'press', label: '\u00a0' /* no heading; an empty label would show the key */, keep: true, w: 164, minw: 184 /* the longest button stands whole; the file name gives way */, html: true, cell: (row) => '<span class="bbat-head-only">' + bbatButton(row) + '</span>' }
];
const BBAT_SORTS = [
  { key: 'started', label: 'Started', cmp: (a, b) => String(a.created_at).localeCompare(String(b.created_at)) },
  { key: 'file', label: 'File', cmp: (a, b) => String(a.file_name).localeCompare(String(b.file_name)) },
  { key: 'amount', label: 'Amount added', cmp: (a, b) => Number(a.amount_minor) - Number(b.amount_minor) /* sum-ok: an order */ }
];

/** the uploads of the chosen tab that match the search */
const bbatShown = () => {
  const mine = BBAT_FIGS.filter((one) => one[0] === BBAT_PAGE.tab)[0][2], want = BBAT_PAGE.find.trim().toLowerCase();
  return (BBAT_PAGE.data.rows || []).filter(mine).filter((row) => !want || (row.file_name + ' ' + row.account_name).toLowerCase().includes(want));
};
/** the list's own description: the one list control, its opened line in the one open box (CBOpenBox's look, class cbo-list) */
const bbatListSpec = () => ({
  key: 'bbat-list', t: tx, tools: { bar: false }, hl: false, wrapCut: false, oneOpen: true, bottom: 56,
  rows: bbatShown, id: (row) => String(row.id), rowTid: () => 'bbat-row',
  columns: bbatColumns, defaultCols: () => bbatColumns().map((column) => column.key), sorts: BBAT_SORTS, sortDefault: { key: 'started', dir: -1 },
  next: bbatBox,
  empty: () => ({ title: BBAT_PAGE.data.counts.all ? tx('Nothing here.') : !bbatMayStart() ? tx('No upload yet.') : tx('No upload yet. Press New upload and choose a bank statement file.') })
});
/** the list stands once in the page; a later read only repaints it, so what is open and where it is scrolled stay */
function bbatListPaint(host) {
  if (!host.querySelector('.bbat-list')) {
    if (BBAT_PAGE.list) BBAT_PAGE.list.destroy();
    host.innerHTML = '<p class="pe-note" data-testid="bbat-nostart" hidden>' + esc(tx('You can look at these uploads. Starting one is for the owner, or an accountant whose access posts bank lines and shows costs.')) + '</p><div class="bbat-list cbo-list" data-testid="bbat-list"></div><p class="pe-note bbat-older" hidden><button type="button" class="btn" data-cbsid="BKS056-B02" data-bbat="older" data-testid="bbat-older">' + esc(tx('Show older')) + '</button></p>';
    CBOpenBox.injectCss();
    BBAT_PAGE.list = CBList.mount(host.querySelector('.bbat-list'), bbatListSpec());
  } else BBAT_PAGE.list.refresh();
  host.querySelector('[data-testid="bbat-older"]').parentNode.hidden = !(BBAT_PAGE.data.counts.all > BBAT_PAGE.data.rows.length);
  host.querySelector('[data-testid="bbat-nostart"]').hidden = BBAT_PAGE.data.may_start !== false;
  if (BBAT_PAGE.open) BBAT_PAGE.list.open(BBAT_PAGE.open);
  BBAT_PAGE.open = null;
}

/** paints the page: the tabs, the search and the list */
function bbatDraw() {
  const body = BBAT_PAGE.body, data = BBAT_PAGE.data;
  const page = CBPageTop.draw(body, { id: 'bbat', find: { said: tx('Find a file or account'), value: BBAT_PAGE.find, typed: (value) => { BBAT_PAGE.find = value; bbatDraw(); } },
    add: { words: tx('+ New upload'), testid: 'bbat-new', hidden: !bbatMayStart(), press: () => bbatNew() } });
  CBPageTop.figures(page.figures, BBAT_FIGS.map(([key, words, , count]) => ({ key, n: data.counts[count], words: tx(words) })), BBAT_PAGE.tab, (key) => { BBAT_PAGE.tab = key; bbatDraw(); });
  if (!page.list.dataset.bbat) {
    page.list.dataset.bbat = '1';
    page.list.addEventListener('click', bbatClick);
  }
  bbatListPaint(page.list);
}

/** one press on a button of a line or of its box */
function bbatClick(event) {
  const button = event.target.closest('[data-bbat]');
  if (!button) return;
  event.stopPropagation(); /* the button is not the line: it does not open it */
  const press = button.getAttribute('data-bbat'), row = (BBAT_PAGE.data.rows || []).filter((one) => one.id === button.getAttribute('data-id'))[0];
  if (press === 'older') {
    BBAT_PAGE.shown += 20; /* sum-ok: rows asked for */
    return bbatRead();
  }
  if (!row) return;
  if (press === 'see') location.hash = '#daybook';
  else if (press === 'answer') bbatAnswer(row);
  else bbatAct(row, press);
}

/** to the lines that wait: the Bank page on this account, on the first month that holds one, with this file chosen */
function bbatAnswer(row) {
  const month = row.wait_month;
  if (month && typeof BANK_ONE !== 'undefined') BANK_ONE.chosen = { key: row.account_id + '/' + month, id: row.file_id };
  location.hash = month ? '#bank-one/' + encodeURIComponent(row.account_code) + '/' + month : '#bank/' + encodeURIComponent(row.account_code);
}

/** pause, go on or stop one upload, on the server */
async function bbatAct(row, press) {
  if (BBAT_PAGE.busy) return;
  BBAT_PAGE.busy = true;
  BBAT_PAGE.refused = null;
  try {
    await api('booksBankBatchState', { params: { id: row.id }, body: { act: press } });
  } catch (failure) {
    BBAT_PAGE.refused = { id: row.id, words: cbRefusalSaid(failure, (failure.data && (failure.data.detail || failure.data.message)) || tx('Could not do that. Nothing was changed.')) }; /* said where the button was pressed (bbatLine) */
    bkQuiet('bank-batch-state', failure);
  } finally {
    BBAT_PAGE.busy = false;
  }
  await bbatRead();
}

/* ── the + New upload sheet: the drop area of "Add a statement", the file read before anything is kept, the account found from the file ── */
const BBAT_NEW = { accounts: [], file: null, read: null, code: '', said: '' };

/** the accounts a file can be for, by the Bank page's own rule (a settlement ledger nobody asked a statement for is not one); the server's list when that cannot be read */
async function bbatAccounts() {
  const server = BBAT_PAGE.data.accounts || [];
  try {
    await bkstReadFor((await api('booksAccounts')).accounts || []);
    const asked = bhdBanks().map((one) => one.code);
    return server.filter((one) => asked.indexOf(String(one.code)) >= 0);
  } catch (failure) {
    toast(cbRefusalSaid(failure, tx('Your bank accounts could not all be read. Close this and press New upload again.')));
    bkQuiet('bank-batch-accounts', failure);
    return server;
  }
}
/** opens New upload */
async function bbatNew() {
  /* unsaved-popup-in: public/accounts.html::modal (the accounts sheet is a native dialog[data-pop]; sheet-dialog.js asks on Esc, the dimmed area, Back and reload) */
  if (!(BBAT_PAGE.data.accounts || []).length) return toast(tx('These books have no bank account yet.'));
  Object.assign(BBAT_NEW, { accounts: [], file: null, read: null, code: '', said: '' });
  CBUnsaved.form({ key: 'bbat-new', dirty: () => !!BBAT_NEW.file && !!document.getElementById('bbat_form'), discard: () => Object.assign(BBAT_NEW, { file: null, read: null }) });
  modal('<h3 data-cbsid="BKS056-P01">' + esc(tx('New upload')) + '</h3><div class="bbat-form" id="bbat_form"><p class="pe-note"><span class="spin"></span> ' + esc(tx('Reading…')) + '</p></div>', false, { pop: 'POP239' });
  BBAT_NEW.accounts = await bbatAccounts();
  bbatSheetPaint();
}
/** what the chosen file holds, said before Start: its name, its lines, money out and money in (never added together) */
function bbatSeenHtml() {
  const { file, read } = BBAT_NEW;
  if (!read) return '';
  const lines = read.parsed.lines, currency = bkstCurrency(read.parsed, BBAT_NEW.code);
  const sum = (field) => bkMoneyShown(window.CBMoney.sumMinor(lines, currency, (line) => line[field] || 0), currency);
  const warned = bkaWarned(read.parsed, BBAT_NEW.code);
  return (warned.length ? '<p class="bka-q" data-testid="bbat-check">' + esc(tx('Please check this file.')) + '</p>' + bkaWarnRows(warned) : '') + '<div class="bbat-seen" data-testid="bbat-seen"><b>' + esc(file.name) + '</b><span>' + esc(txn('{count} line', '{count} lines', lines.length)) + '</span>' +
    (currency ? '<span>' + esc(txf('Money out {a}', { a: sum('debit_minor') })) + '</span><span>' + esc(txf('Money in {a}', { a: sum('credit_minor') })) + '</span>' : '') + '</div>';
}
/** the account: the one dropdown (CBTopRow); one account only is said, not asked */
function bbatAccountHtml() {
  const { accounts, code } = BBAT_NEW;
  if (!BBAT_NEW.read) return '';
  if (accounts.length === 1) return '<p class="pe-note" data-testid="bbat-acct-only">' + esc(tx('Bank account')) + ': <b>' + esc(accounts[0].name) + '</b></p>';
  return '<div class="bbat-acct">' + CBTopRow.html({ testid: 'bbat-acct-row', menus: [{ key: 'bbat_acct', label: tx('Bank account'), value: code, options: [['', tx('Choose an account')]].concat(accounts.map((one) => [String(one.code), one.name])), testid: 'bbat-acct', plain: true }] }) + '</div>';
}
/** paints the New upload sheet from what is chosen so far */
function bbatSheetPaint() {
  const form = document.getElementById('bbat_form');
  if (!form) return;
  form.innerHTML = '<label class="bka-drop" for="bbat_file" data-testid="bbat-drop"><b>' + esc(bkaDropWords()) + '</b><span class="pe-note">' + esc(tx('CSV, OFX or QIF from your bank.')) + '</span></label>' +
    '<input type="file" class="bka-input" data-cbsid="BKS056-I01" id="bbat_file" data-testid="bbat-file" aria-label="' + esc(tx('Statement file')) + '" accept=".csv,.json,.txt,.ofx,.qfx,.qif,.xml,.sta,.mt940">' +
    '<div class="bka-acts"><label for="bbat_file" class="bkp-pri bka-choose">' + esc(tx(BBAT_NEW.file ? 'Choose another file' : 'Choose a file')) + '</label></div>' +
    bbatSeenHtml() + bbatAccountHtml() + (BBAT_NEW.said && BBAT_NEW.accounts.length > 1 ? '<p class="pe-note" data-testid="bbat-found">' + esc(BBAT_NEW.said) + '</p>' : '') +
    '<p class="pe-bad" role="alert" id="bbat_say" data-testid="bbat-say" hidden></p>' +
    (BBAT_NEW.read ? '<p><button type="button" class="act" data-cbsid="BKS056-B03" id="bbat_go" data-testid="bbat-go">' + esc(tx('Start adding')) + '</button></p>' : '');
  bbatSheetBind(form);
}
/** the drop area, the file box, Start and the account dropdown answer · unsaved-covered-by: public/app/bank-batch-page.js::bbatNew */
function bbatSheetBind(form) {
  const drop = form.querySelector('.bka-drop'), input = form.querySelector('#bbat_file'), start = form.querySelector('#bbat_go');
  drop.ondragover = (event) => event.preventDefault();
  drop.ondrop = (event) => {
    event.preventDefault();
    bbatChoose(((event.dataTransfer || {}).files || [])[0]);
  };
  input.onchange = () => bbatChoose(input.files[0]);
  if (start) start.onclick = bbatStart;
  if (form.dataset.bound) return;
  form.dataset.bound = '1';
  CBTopRow.bind(form, { pick: (key, value) => { BBAT_NEW.code = value; BBAT_NEW.said = ''; bbatSheetPaint(); }, remove: () => {} });
}
/** a file chosen or dropped: read by the one reader, its account found as "Add a statement" finds it; nothing is kept yet · unsaved-covered-by: public/app/bank-batch-page.js::bbatNew */
async function bbatChoose(file) {
  if (!file) return;
  Object.assign(BBAT_NEW, { file, read: null, code: '', said: '' });
  const read = await bkaRead(file);
  if (typeof read === 'string') {
    bbatSheetPaint();
    return bbatSaySheet(read);
  }
  BBAT_NEW.read = read;
  if (BBAT_NEW.accounts.length === 1) BBAT_NEW.code = String(BBAT_NEW.accounts[0].code);
  const found = await bhdFind(read.parsed);
  const named = BBAT_NEW.accounts.filter((one) => String(one.code) === String(found.code || found.likely || ''))[0];
  if (named) {
    BBAT_NEW.code = String(named.code);
    if (found.code && found.how !== 'confirm') BBAT_NEW.said = bhdHowWords(found, named.name);
  }
  bbatSheetPaint();
}
/** says a refusal on the sheet, or clears it */
function bbatSaySheet(words) {
  const say = document.getElementById('bbat_say');
  if (!say) return toast(words);
  say.hidden = !words;
  say.textContent = words;
}
/** the file is kept (the box's own checks), or found already kept, → its id; '' when it was refused (the sheet says why) */
async function bbatKeep(code, file) {
  const text = await bkstFileText(file);
  if (text == null) return bbatSaySheet(tx('The file could not be read.')), '';
  const checked = await bkstChecked(text, code);
  if (!checked.ok) return bbatSaySheet(checked.why), '';
  try {
    const kept = await api('booksStmtAdd', { body: { account: code, period_from: checked.period.from, period_to: checked.period.to, currency: checked.currency, sha256: checked.hash, name: file.name, text,
      layout: blLayoutOf(blPresetFor(BANK_PAGE, bkstKeptData(), code), blMappingFor(BANK_PAGE, bkstKeptData(), code)) || undefined, closing_minor: Number.isSafeInteger(checked.closing) ? checked.closing : undefined, statement_account: checked.account } });
    return kept.file.id;
  } catch (failure) {
    if (bkstAlready(failure) && (failure.data || {}).existing_id) return failure.data.existing_id; /* the same file again: the lines already there are left out by the server */
    throw failure;
  }
}
/** keeps the chosen file and starts adding it */
async function bbatStart() {
  const code = BBAT_NEW.code, file = BBAT_NEW.file;
  const refusal = bkstAddRefusal(code, file);
  if (refusal) return bbatSaySheet(refusal);
  if (BBAT_PAGE.busy) return;
  BBAT_PAGE.busy = true;
  bbatSaySheet('');
  try {
    const fileId = await bbatKeep(code, file);
    if (!fileId) return;
    const made = await api('booksBankBatchStart', { body: { account: code, file_id: fileId } });
    BBAT_NEW.file = null; /* kept on the server: nothing left to lose */
    closeModal();
    BBAT_PAGE.tab = 'all';
    BBAT_PAGE.open = made.id;
    await bbatRead();
  } catch (failure) {
    bbatSaySheet(cbRefusalSaid(failure, tx('The upload could not be started. Nothing was added.')));
    bkQuiet('bank-batch-start', failure);
  } finally {
    BBAT_PAGE.busy = false;
  }
}

/** is Batch upload the page on show; the page's own word, as on Bank rules and Bank settings (an address may be written #bankbatch or #/bankbatch) */
const bbatHere = () => BK.tab === 'bankbatch';

/** read, draw, and come back in 2 s while something runs; a read that fails keeps the page and says "No internet here" */
async function bbatRead() {
  clearTimeout(BBAT_PAGE.timer);
  const body = BBAT_PAGE.body;
  try {
    const data = await api('booksBankBatches', { query: { limit: BBAT_PAGE.shown }, fresh: true });
    BBAT_PAGE.away = false;
    BBAT_PAGE.data = data;
    if (window.BBAT) window.BBAT.show(data);
  } catch (failure) {
    if (!BBAT_PAGE.data) {
      /* a seat the server refuses (look-only, or without the access) is told who can, not the server's short refusal */
      body.innerHTML = failure && failure.status === 403
        ? '<p class="pe-note" data-testid="bbat-refused">' + esc(tx('Batch upload is not open to this sign-in. The owner of these books, or an accountant whose access posts bank lines, can use it. Nothing was sent.')) + '</p>'
        : '<div class="pe-bad" data-testid="bbat-failed">' + bkErr(failure) + '</div>';
      return;
    }
    BBAT_PAGE.away = true;
  }
  if (!bbatHere() || !body.isConnected) return;
  if (!BBAT_PAGE.data.on) {
    body.innerHTML = '<p class="pe-note" data-testid="bbat-off">' + esc(tx('Batch upload is not switched on yet.')) + '</p>';
    return;
  }
  bbatPace(BBAT_PAGE.data.rows);
  bbatDraw();
  if (bbatMoving()) BBAT_PAGE.timer = setTimeout(() => { if (bbatHere() && body.isConnected) bbatRead(); }, 2000);
}

/* the line cut or back: said at once, not when the read in the air gives up */
window.addEventListener('offline', () => { if (BBAT_PAGE.data && bbatHere()) { BBAT_PAGE.away = true; bbatDraw(); } });
window.addEventListener('online', () => { if (BBAT_PAGE.data && bbatHere()) bbatRead(); });

/** the view 'bankbatch' */
async function bbatView(body) {
  Object.assign(BBAT_PAGE, { body, data: null, find: '', away: false });
  body.innerHTML = '<p class="pe-note"><span class="spin"></span> ' + esc(tx('Reading…')) + '</p>';
  await bbatRead();
}
