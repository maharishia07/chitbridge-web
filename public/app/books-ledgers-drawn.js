/* app/books-ledgers-drawn.js — the Ledgers page as drawn (29 Dec, look-next.html): a list at the left that closes and opens, the ledger's name as the one dropdown, its lines in five views,
 * a pencil per line. The page as it was is one pick away (View > Older view) and its code is not touched.
 * ID        BKS044
 * OWNER     cb-reports
 * RISK      money (display, and the doors of the pencil; every figure is the server's)
 * CARD      14-accounting/books
 * OWNS      the drawn page: what it reads, its head, which ledger stands, the period, the view, the list shut or open (kept per person on this device)
 * CALLED BY books-view-door.js (registered as the page 'ledgers')
 * FLOW      GET /accounts + balances (bkBalances) + dues ──▶ list ──▶ GET /ledger/:account (a page at a time) ──▶ the view; a line opens its entry in the open box (CBOpenBox)
 */
'use strict';
(function (root) {
  var VIEWS = [['T', 'T account'], ['S', 'Statement'], ['C', 'Columns'], ['L', 'Line'], ['B', 'Bars']];
  var LINES = '.lgd-ln, tr.lgd-sl';
  var page = null;

  function prefKey() {
    return root.bkLtPrefKey() + '.drawn';
  }

  function prefs() {
    return root.cbStoreRead(prefKey(), {}, { json: true, where: 'ledgers-drawn' }) || {};
  }

  function keep() {
    try {
      root.localStorage.setItem(prefKey(), JSON.stringify({ shut: page.shut, form: page.form, all: page.all }));
    } catch (failure) { root.cbQuiet('ledgers: the choice could not be kept', failure); }
  }

  function narrow() {
    return root.innerWidth <= 620;
  }

  function fresh(body, viewMenu) {
    var kept = prefs();
    return {
      body: body, viewMenu: viewMenu, q: '', sel: null, reply: null, sort: { by: 'date', dir: 1 }, form: kept.form || 'T', all: !!kept.all,
      shut: narrow() ? true : !!kept.shut, accounts: [], canRename: false, range: root.bkRange('lg'), token: 0
    };
  }

  function account(code) {
    return page.accounts.filter(function (one) { return String(one.code) === String(code); })[0] || {};
  }

  /** the name over the pane: "1500 · Business bank account", a party by its own label */
  function title() {
    var sel = page.sel;
    if (sel.party) {
      var dues = root.BK.dues && root.BK.dues[sel.party];
      return root.bkPartyLabel(sel.party, dues && dues.name);
    }
    var named = account(sel.code).name || (root.bkLtAcct(sel.code) || {}).name || '';
    return sel.code + ' · ' + named;
  }

  /* ── the row beside the page's title ── */
  /** the period's menu and its picks, the same on the drawn day book; `id` begins the names the tests find */
  function periodMenu(period, range, id) {
    var button = function (value, words) { return root.CBTopRow.pickButton({ key: 'period', value: value, words: words, chosen: period.preset === value, testid: id + '-period-' + value }); };
    var step = function (value, words, dir) { return root.CBTopRow.pickButton({ key: 'period', value: value, words: words, chosen: null, testid: id + '-period-' + value, off: !root.bkDbStep(period, dir) }); };
    var date = function (name, words) { return '<label>' + root.esc(root.tx(words)) + ' <input type="date" class="inp" data-cbdate data-cbsid="BKS044-I01" data-lgd-date="' + name + '" data-testid="' + id + '-' + name + '" value="' + root.esc(range[name]) + '"></label>'; };
    var panel = '<div class="lgd-period">' + button('today', root.tx('Today')) + button('month', root.tx('This month')) + button('fy', period.past ? root.tx('Last year with entries') : root.bkFyWord('This FY')) +
      step('back', root.tx('Earlier'), -1) + step('next', root.tx('Later'), 1) + date('from', 'From') + date('to', 'To') +
      root.CBTopRow.pickButton({ key: 'period', value: 'custom', words: root.tx('Show'), chosen: null, testid: id + '-period-show' }) + '</div>';
    return { key: 'period', label: root.bkDbPeriodLabel(range, period.preset), panel: panel, testid: id + '-period' };
  }

  /** the period a pick names; null when there is no such step or a date is missing */
  function periodPicked(value, period, range) {
    if (value === 'back' || value === 'next') return root.bkDbStep({ preset: period.preset, from: range.from, to: range.to, year: period.year }, value === 'back' ? -1 : 1) || null;
    if (value !== 'custom') return root.bkDbPeriod(value);
    var at = function (name) { return root.document.querySelector('[data-lgd-date=' + name + ']').value; };
    return at('from') && at('to') ? root.bkDbPeriod('custom', { from: at('from'), to: at('to') }) : null;
  }
  root.CBDrawnPeriod = { menu: periodMenu, picked: periodPicked };

  function viewMenu() {
    var options = VIEWS.map(function (one) { return [one[0], root.tx(one[1])]; }).concat([['older', root.tx('Older view')]]);
    return { key: 'view', label: root.tx('View'), value: page.form, said: root.tx(VIEWS.filter(function (one) { return one[0] === page.form; })[0][1]), options: options, testid: 'lgd-view', plain: true };
  }

  function downloadMenu() {
    var choices = [['print', root.tx('Print')], ['pdf', root.tx('Print or save as PDF')], ['csv', root.tx('CSV file (Excel opens it)')]];
    return { key: 'get', label: root.tx('Download'), value: '', said: root.tx('Download'), options: choices, testid: 'lgd-get', plain: true };
  }

  function setPeriod(value) {
    var next = periodPicked(value, root.BK.lgp, page.range);
    if (!next) return;
    root.BK.lgp = next;
    root.bkTab('ledgers');
  }

  function pickHead(key, value) {
    if (key === 'period') return setPeriod(value);
    if (key === 'get') return value === 'csv' ? root.bkLgDownload((page.reply && page.reply.lines) || []) : root.print();
    if (value === 'older') return root.CBViewDoor.pick('ledgers', 'older');
    page.form = value;
    keep();
    headRow();
    paintBody();
  }

  /** the row beside the title (CBPageTop): period and form left; Download, Enlarge and + Entry right */
  function headRow() {
    root.CBPageTop.head(root.bkTitleMore() || page.body.querySelector('[data-testid=lgd-headhere]'), page.body, {
      id: 'lgd', pick: pickHead, large: title,
      analytics: function () { return { area: 'ledger:' + page.sel.code, from: page.range.from, to: page.range.to }; },
      menus: [periodMenu(root.BK.lgp, page.range, 'lgd'), viewMenu()], menusRight: [downloadMenu()],
      add: root.bkReadOnlySeat() ? null : { words: root.tx('+ Entry'), testid: 'lgd-entry', press: function () { root.enOpen({ after: reload }); } }
    });
  }

  /* ── the two panes ── */
  function part(name) {
    return page.parts[name];
  }

  function shell() {
    page.body.innerHTML = root.bkStmtCss() + '<div class="lgd-headhere" data-testid="lgd-headhere"></div><div class="lgd" data-testid="lgd">' +
      '<nav class="lgd-nav" aria-label="' + root.esc(root.tx('All ledgers')) + '" data-testid="lgd-nav"></nav>' +
      '<section class="lgd-pane" data-testid="lgd-pane"><div class="lgd-lt"><button type="button" class="btn lgd-sq" data-cbsid="BKS044-B02" data-lgd="shut" data-testid="lgd-shut"></button><span class="lgd-namehost"></span><span class="lgd-rn"></span><span class="lgd-sp"></span><span class="lgd-big" data-testid="lgd-big"></span></div>' +
      '<div class="lgd-extra" data-testid="lgd-extra"></div><div class="lgd-body" data-testid="lgd-body" tabindex="0"></div></section></div>';
    var find = function (selector) { return page.body.querySelector(selector); };
    page.parts = { root: find('.lgd'), nav: find('.lgd-nav'), pane: find('.lgd-pane'), name: find('.lgd-namehost'), rename: find('.lgd-rn'), big: find('.lgd-big'), extra: find('.lgd-extra'), list: find('.lgd-body'), shut: find('[data-testid=lgd-shut]') };
    wire();
  }

  function paintList() {
    var list = part('nav').querySelector('.lgd-ls');
    var at = list ? list.scrollTop : 0;
    part('nav').innerHTML = root.CBLedgersList.html(page);
    part('nav').querySelector('.lgd-ls').scrollTop = at;
    if (root.CBAttention) root.CBAttention.mount(part('nav').querySelector('#lgd_attn'), page.range, null, { nodoc: root.tx('without a receipt') });
  }

  function paintShut() {
    var button = part('shut'), words = root.tx(page.shut ? 'Open the list' : 'Close the list');
    part('root').classList.toggle('shut', page.shut);
    button.textContent = page.shut ? '☰' : '‹';
    button.title = words;
    button.setAttribute('aria-label', words);
    button.setAttribute('aria-expanded', String(!page.shut));
  }

  function bigFigure() {
    var reply = page.reply;
    if (!reply) return '';
    if (page.sel.party) return '<b>' + root.esc(root.bkOwes((root.BK.dues[page.sel.party] || {}).balance_minor, reply.currency)) + '</b>';
    var closing = reply.closing_minor;
    if (closing === null || closing === undefined) return root.esc(root.tx('hidden'));
    var side = closing > 0 ? ' ' + root.tx('Dr') : closing < 0 ? ' ' + root.tx('Cr') : ''; /* sum-ok: only the sign picks the side */
    return '<b>' + root.esc(root.bkMoney(Math.abs(closing), reply.currency)) + '</b>' + root.esc(side);
  }

  function paintHead() {
    page.title = title();
    part('name').innerHTML = root.CBTopRow.html({ testid: 'lgd-name-row', menus: [root.CBLedgersList.menu(page)] });
    part('big').innerHTML = bigFigure();
    root.CBLedgersAdd.head(page, part('rename'), part('extra'));
  }

  function lineOf(head) {
    var key = head.getAttribute('data-key');
    return ((page.reply && page.reply.lines) || []).filter(function (line) { return root.CBLedgersViews.keyOf(line) === key; })[0];
  }

  /** what stands in a line's open box: its entry, read by its id */
  function fill(body, head) {
    var line = lineOf(head);
    if (!line) return;
    var none = '<p class="lgd-say">' + root.esc(root.bkNoJournalWords()) + '</p>';
    if (!line.entry_id) { body.innerHTML = none; return; }
    body.innerHTML = '<p class="lgd-say">' + root.esc(root.tx('Reading the entries…')) + '</p>';
    root.CBEntryBox.read(line.entry_id, line.date).then(function (entry) {
      body.innerHTML = entry ? root.CBEntryBox.html(entry, page.sel.party ? '' : page.sel.code, page.reply.lines, root.CBLedgersViews.name(line, page.reply.lines)) : none;
      root.CBOpenBox.reveal(head); /* the entry has arrived: the box is taller now */
    }, function (failure) {
      body.innerHTML = root.bkErr(failure);
    });
  }

  /** the one pencil, in the open line's head */
  function headPencil(head) {
    var line = lineOf(head);
    return line ? root.CBLedgersViews.pencil(line) : '';
  }

  function boxOptions() {
    return { head: LINES, fill: fill, single: true, act: headPencil };
  }

  function paintBody() {
    if (!page.reply) return;
    var list = part('list'), at = list.scrollTop;
    root.CBOpenBox.keep(list, boxOptions(), function () {
      list.innerHTML = root.CBLedgersViews.html(page);
    });
    list.scrollTop = at;
  }

  /* ── reading ── */
  function readLedger(after) {
    if (page.sel.party) return root.api('booksStatement', { params: { id: page.sel.party } });
    if (after) return root.bkLgPage(page.sel, after);
    return root.api('booksLedger', { params: { account: page.sel.code }, query: Object.assign({ limit: root.BK_PAGE }, page.range) });
  }

  /** the Suspense ledger's aged list (books-suspense-list.js, the one the older view shows) above the T account; with no reply it is taken away */
  function aged(reply) {
    if (!root.bkSuspenseAged) return;
    root.bkSuspenseAged(reply, reply ? page.sel : null).catch(function (failure) { root.cbQuiet('ledgers: the suspense list', failure); });
  }

  /** read the chosen ledger and paint it; only the latest read is shown */
  async function load() {
    var token = ++page.token;
    page.reply = null;
    aged(null);
    part('list').innerHTML = '<p class="lgd-say"><span class="spin"></span> ' + root.esc(root.tx('Reading the entries…')) + '</p>';
    paintHead();
    try {
      var reply = await readLedger();
      if (token !== page.token) return;
      (reply.lines || []).forEach(function (line, at) { line._ix = at; });
      page.reply = reply;
      root.BK.lt.r = reply;
      paintHead();
      paintBody();
      part('list').scrollTop = 0;
      aged(reply);
      await openWanted();
    } catch (failure) {
      if (token !== page.token) return;
      part('list').innerHTML = root.bkErr(failure);
    }
  }

  var reading = false;
  /** the next page of the period's lines; the frozen totals are the first read's */
  async function more() {
    var reply = page.reply, token = page.token;
    if (reading || !reply || !reply.next) return false;
    reading = true;
    try {
      var next = await readLedger(reply.next);
      if (token !== page.token) return false;
      root.bkLgJoinPage(reply, next);
      paintBody();
      return true;
    } catch (failure) {
      root.toast(root.bkWhy(failure));
      return false;
    } finally {
      reading = false;
    }
  }

  async function readAll() {
    for (var pages = 1; pages < root.BK_ALL_PAGES && await more(); pages++);
  }

  /** open another ledger (or one party of it), remember it and load it */
  function select(code, party) {
    var choice = party ? { code: code, party: party } : { code: code };
    page.sel = root.BK.lt.sel = choice;
    root.BK.lt.last = { code: code, party: party || null };
    root.BK.lgAcc = code;
    if (root.bkLtAskedCode()) root.history.replaceState(null, '', '#ledgers'); /* another ledger picked: the address no longer names the first */
    root.bkLtPrefsSave();
    page.sort = { by: 'date', dir: 1 };
    if (narrow()) page.shut = true;
    paintShut();
    paintList();
    return load();
  }

  function reload() {
    root.CBEntryBox.forget();
    root.bkTab('ledgers');
  }

  function headWith(key) {
    return Array.from(part('list').querySelectorAll(LINES)).filter(function (head) { return head.getAttribute('data-key') === key; })[0];
  }

  function openLine(key) {
    var head = headWith(key);
    if (!head) return false;
    if (!root.CBOpenBox.isOpen(head)) root.CBOpenBox.open(head, function (body) { fill(body, head); });
    head.scrollIntoView({ block: 'nearest' });
    return true;
  }

  /** an entry a report or a link named opens in its ledger */
  async function openWanted() {
    var want = root.BK.lt.wantEntry;
    root.BK.lt.wantEntry = null;
    if (!want) return;
    var find = function () {
      return (page.reply.lines || []).filter(function (line) { return (want.id && line.entry_id === want.id) || (want.no && line.entry_no === want.no); })[0];
    };
    for (var pages = 1; !find() && pages < root.BK_ALL_PAGES && await more(); pages++);
    var line = find();
    if (!line || !openLine(root.CBLedgersViews.keyOf(line))) root.toast(root.bkLgNotFoundWords());
  }

  /** the reversal link: the entry it names is opened, or said to be elsewhere */
  function goTo(no) {
    var line = ((page.reply && page.reply.lines) || []).filter(function (one) { return (one.entry_no || one.ref) === no; })[0];
    if (!line || !openLine(root.CBLedgersViews.keyOf(line))) root.toast(root.bkNotShownWords(page.reply && page.reply.next));
  }

  /* ── presses ── */
  function correct(head, entry) {
    var body = root.CBOpenBox.open(head, '');
    root.CBEntryFix.open(body, entry, page.accounts, function (cancelled) {
      if (cancelled) root.CBOpenBox.close(head);
      else reload();
    });
  }

  function pencil(button) {
    var head = button.closest(LINES), line = head && lineOf(head);
    if (!line) return;
    var amount = root.CBEntryBox.plain(line.dr_minor || line.cr_minor, page.reply.currency);
    root.CBEntryBox.pencil(button, {
      id: line.entry_id, day: line.date, who: root.CBLedgersViews.name(line, page.reply.lines), amount: amount, changed: reload,
      correct: function (entry) { correct(head, entry); }
    });
  }

  async function sort(by) {
    page.sort = { by: by, dir: page.sort.by === by ? -page.sort.dir : 1 }; /* sum-ok: a direction */
    if (page.sort.by !== 'date' || page.sort.dir < 0) await readAll();
    paintBody();
  }

  /** the presses inside the open ledger: the pencil, a sort, shutting the list */
  function onPaneClick(event) {
    var button = event.target.closest('[data-lgd]');
    if (!button) return;
    var what = button.getAttribute('data-lgd');
    if (what === 'pen') return pencil(button);
    if (what === 'sort') return sort(button.getAttribute('data-by'));
    if (what === 'shut') {
      page.shut = !page.shut;
      keep();
      paintShut();
    }
  }

  /** the new ledger's form in the pane: the head above stops showing the ledger that was open and its balance */
  function newLedger() {
    ['name', 'rename', 'big', 'extra'].forEach(function (name) { part(name).innerHTML = ''; });
    return root.CBLedgersAdd.form(page, part('list'), reload);
  }

  /** the presses in the list: pick a ledger, add one, show all or only those with entries */
  function onNavClick(event) {
    var button = event.target.closest('[data-lgd]');
    if (!button) return;
    var what = button.getAttribute('data-lgd');
    if (what === 'pick') return select(button.getAttribute('data-code'), button.getAttribute('data-party'));
    if (what === 'new') return newLedger();
    if (what === 'with' || what === 'every') {
      page.all = what === 'every';
      keep();
      paintList();
    }
  }

  function onFind(event) {
    if (event.target.getAttribute('data-testid') !== 'lgd-find') return;
    page.q = event.target.value;
    part('nav').querySelector('.lgd-ls').innerHTML = root.CBLedgersList.list(page);
  }

  function onScroll() {
    var list = part('list');
    if (root.CBPageMore.nearEnd(list)) more();
  }

  /** listen on the list, the pane, the entry boxes and the top row */
  function wire() {
    part('nav').addEventListener('click', onNavClick);
    part('nav').addEventListener('input', onFind);
    part('pane').addEventListener('click', onPaneClick);
    part('list').addEventListener('scroll', onScroll, { passive: true });
    root.CBOpenBox.bind(part('list'), boxOptions());
    root.CBTopRow.bind(part('name'), {
      pick: function (key, value) {
        var parts = value.split(':');
        if (parts[0] === 'P') return select(parts[2], parts[1]);
        return select(value);
      },
      remove: function () {}
    });
  }

  async function read() {
    var reads = await Promise.all([root.api('booksAccounts'), root.bkBalances(root.bkRange('lg')), root.booksDuesLoad(true)]);
    page.accounts = (reads[0] && reads[0].accounts) || [];
    page.canRename = !!(reads[0] && reads[0].can_rename === true);
    root.bkLtPrefsRead();
    root.BK.lt.model = root.bkLtModel(page.accounts);
    root.BK.lt.bal = reads[1];
  }

  /** the ledger to stand: the one asked for (a report's link), else the last one, else the shop's bank */
  function standing() {
    var chosen = root.bkLtAddressed(page.accounts) || root.BK.lt.sel || root.bkLtRestoreTarget(root.BK.lt.last);
    if (chosen) return chosen;
    var first = page.accounts.filter(function (one) { return !one.is_group; })[0];
    return { code: first ? first.code : '' };
  }

  /** the T's one split comes with a file the page's start adds by itself: a link straight to Ledgers waits for it */
  function ready() {
    return new Promise(function (done) {
      var tries = 0;
      (function look() {
        if (typeof root.bkTSplit === 'function' || ++tries > 100) return done();
        root.setTimeout(look, 50);
      })();
    });
  }

  /** draw the drawn Ledgers page and read what it needs */
  async function paint(body, menu) {
    if (root.BK.lt.api) {
      root.BK.lt.api.destroy();
      root.BK.lt.api = null;
    }
    root.CBEntryBox.closePencil();
    root.BK.lgp = root.BK.lgp || root.bkDbPeriod('fy');
    page = fresh(body, menu);
    var mine = page;
    try {
      await ready();
      await read();
      if (root.BK.tab !== 'ledgers' || page !== mine) return;
      var chosen = standing();
      page.sel = root.BK.lt.sel = chosen.party ? { code: chosen.code, party: chosen.party } : { code: chosen.code };
      root.BK.lt.go = false;
      root.document.body.classList.remove('lg-sel'); /* left by the older view on a phone: it hides the title row this page stands its choices in */
      root.CBEntryBox.onGoto(goTo); /* the reversal link's door belongs to the page on show */
      shell();
      headRow();
      paintShut();
      paintList();
      await load();
    } catch (failure) {
      body.innerHTML = root.bkErr(failure);
    }
  }

  root.CBViewDoor.register('ledgers', paint);
})(typeof window !== 'undefined' ? window : globalThis);
