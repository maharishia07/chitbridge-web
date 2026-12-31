/**
 * books-practice-cells.js — l16/firm-dash part of books-practice.js: the cells of the client list.
 *
 * OWNS      one client's cells (status, bank agreement, queries, year end, checked, what changed) and the detail sheet that explains them in words
 * CALLED BY books-practice.js (through root.CBPracticeKit); loaded before it
 * FLOW      practiceKit.statusCell(row) … → the cell's html from the server's row; practiceKit.detailHTML(row, band) → the sheet's lines
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 *
 * Decides nothing and computes nothing: every state, date and reason is the server's.
 */
(function (root) {
  'use strict';
  var practiceKit = (root.CBPracticeKit = root.CBPracticeKit || {});
  practiceKit.statusCell = statusCell;
  practiceKit.statusWhy = statusWhy;
  practiceKit.trend = trend;
  practiceKit.basCell = basCell;
  practiceKit.queriesCell = queriesCell;
  practiceKit.checkedHeader = checkedHeader;
  practiceKit.checkedCardLabel = checkedCardLabel;
  practiceKit.yendCell = yendCell;
  practiceKit.yendSays = yendSays;
  practiceKit.bankWords = bankWords;
  practiceKit.checkedWords = checkedWords;
  practiceKit.checkedLeft = checkedLeft;
  practiceKit.checkedCell = checkedCell;
  practiceKit.figureOrWhy = figureOrWhy;
  practiceKit.sheetAddress = sheetAddress;
  practiceKit.landAddress = landAddress;
  practiceKit.sheetHTML = sheetHTML;
  practiceKit.detailHTML = detailHTML;
  practiceKit.whyBesideName = whyBesideName;
  practiceKit.bankCell = bankCell;
  practiceKit.changedCell = changedCell;
  practiceKit.readOnlyChip = readOnlyChip;
  /** the one way a status is said on the firm's pages: it is about the client's money, so it says so; "Not enough books yet" stays as it is */
  function moneyWords(status, word) { return status === 'none' ? practiceKit.translate(word) : practiceKit.translate('Money: {status}').replace('{status}', practiceKit.translate(word)); }
  practiceKit.moneyWords = moneyWords;
  function statusCell(r) {
    /* XC-1119: a client whose country has no pack: the server's one sentence, never "Not enough books yet" (that reads like a new empty shop) */
    if (r.pack_missing) return '<span class="tag warn" data-testid="practice-status-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(r.pack_missing) + '</span>';
    /* A3P rank 1: on Year end the Status is a chip only (the reasons move to the opened row), so Due fits at 1366 */
    var why = practiceKit.bandNow() !== 'pipeline' && r.health.reasons && r.health.reasons.length ? ' <span class="sub">· ' + practiceKit.escapeHtml(r.health.reasons.slice(0, 2).join(' · ')) + '</span>' : '';
    return '<span class="tag ' + (practiceKit.STATUS_CLASS[r.health.status] || '') + '" data-testid="practice-status-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(practiceKit.moneyWords(r.health.status, r.health.words)) + '</span>' + why;
  }
  /** FABLE-1130-9: on Year end the group heading says Needs help or Watch and the Status column is gone, so the server's own reasons (health.reasons, no new key) ride beside the client's name; other bands keep them in the Status column */
  function whyBesideName(r) {
    var status = r.health && r.health.status;
    if (r.pack_missing || practiceKit.practiceState.returns || practiceKit.bandNow() !== 'pipeline' || (status !== 'help' && status !== 'watch') || !r.health.reasons || !r.health.reasons.length) return '';
    return ' <span class="sub bp-why" data-testid="practice-why-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(r.health.reasons.slice(0, 2).join(' · ')) + '</span>';
  }
  /** the Status column once the list is grouped by health (the group heading says Needs help · Watch · Doing well, so the row never repeats it): only what the heading cannot say, the pack sentence or the reasons; blank otherwise */
  function statusWhy(r) {
    if (r.pack_missing) return '<span class="tag warn" data-testid="practice-status-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(r.pack_missing) + '</span>';
    return r.health.reasons && r.health.reasons.length ? '<span class="sub" data-testid="practice-status-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(r.health.reasons.slice(0, 2).join(' · ')) + '</span>' : '';
  }
  /** the server's grant.read_only: an auditor's seat can look, never write. The one library chip (.bp-chip), a code per place it stands; nothing is drawn when the grant is not read-only. */
  function readOnlyChip(r, code, testid) {
    if (!r.grant || r.grant.read_only !== true) return '';
    return ' <span class="bp-chip" data-cbsid="' + code + '" data-testid="' + testid + '-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(practiceKit.translate('Read only · auditor access')) + '</span>';
  }
  function trend(r) {
    var v = r.health.sales_trend_pct;
    return v == null ? '—' : (v > 0.5 ? '▲ ' : v < -0.5 ? '▼ ' : '► ') + (v > 0 ? '+' : '') + Math.round(v) + '%';
  }
  /** YE-F-07: the server's bas.overdue ({ n, form, label, due, days_late }) in words, the oldest named; '' when none */
  function basOverdueWords(r) {
    var o = r.bas && r.bas.overdue;
    if (!o) return '';
    return root.CBReturnWords.short(o.n, o);
  }
  function basCell(r) {
    var late = basOverdueWords(r);
    if (late) return '<span style="color:var(--red-i)" data-testid="bas-overdue-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(late) + '</span>';
    if (!r.bas.due_date) return r.bas.why ? practiceKit.escapeHtml(/^Not registered/.test(r.bas.why) ? practiceKit.translate('Not registered') : r.bas.why) : '—'; /* ACC-588: no date has a reason, in the server's words */
    return practiceKit.escapeHtml(r.bas.form || '') + ' ' + practiceKit.escapeHtml(practiceKit.dayWords(r.bas.due_date)) + (r.bas.due_in_days != null && r.bas.due_in_days <= 30 ? ' <span class="sub">(' + practiceKit.escapeHtml(r.bas.due_in_days) + ' ' + practiceKit.escapeHtml(practiceKit.translate('days')) + ')</span>' : '');
  }
  /** the opened client's "Return due": the date as the cell draws it, else the server's whole reason, else "No date" (an older api sends none) */
  function dueValue(client) {
    return client.bas.due_date ? basCell(client) : practiceKit.escapeHtml(client.bas.why || practiceKit.translate('No date'));
  }
  /** the queries of a client in words: "2 waiting on client" · "1 on us" (with its age once over 14 days) · "—" */
  function queriesCell(r) {
    var q = r.queries, parts = [];
    if (!q.open) return '—';
    if (q.on_client) parts.push(practiceKit.escapeHtml(q.on_client) + ' ' + practiceKit.escapeHtml(practiceKit.translate('waiting on client')));
    if (q.on_us) parts.push(practiceKit.escapeHtml(q.on_us) + ' ' + practiceKit.escapeHtml(practiceKit.translate('on us')) + (q.waiting_over_14 ? ' <span class="sub">(' + practiceKit.escapeHtml(q.oldest_days) + ' ' + practiceKit.escapeHtml(practiceKit.translate('days')) + ')</span>' : ''));
    return parts.join(' · ');
  }
  /** the period one row's count is of, from the server's own fields: the year end ('2025-26' → FY25-26), else the quarter in the pack's label (checked.period.label: "FY27 Q2 (Oct–Dec 2026)"); '' when the row counts nothing or names none */
  function periodOf(r) {
    var y = r.year_end;
    if (y && y.entries) return 'FY' + String(y.fy).replace(/^\d\d(\d\d)/, '$1');
    return (r.checked && r.checked.of > 0 && r.checked.period && r.checked.period.label) || '';
  }
  /** the periods the listed rows count, each once: one roof only when they agree (FW24-R09: the header said Q1 over a row counting Q2) */
  function countedPeriods() {
    var rows = (practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || [];
    return rows.map(periodOf).filter(function (label, at, all) { return label && all.indexOf(label) === at; });
  }
  /** the Checked column's header: the one period every row counts (said here once); 'Checked' when the rows differ (each row then names its own); 'this quarter' when the server named none */
  function checkedHeader() {
    var periods = countedPeriods();
    if (periods.length > 1) return 'Checked';
    return 'Checked ' + (periods[0] || practiceKit.translate('this quarter'));
  }
  /** a phone card's label where the server named no period: 'Checked' alone, since such a row counts its year end and names the year itself; '' keeps the header (it names a period, or says only 'Checked') */
  function checkedCardLabel() {
    return countedPeriods().length ? '' : practiceKit.translate('Checked');
  }
  /** the year-end cells: the same figures the Complete and Checked tiles count (the server's year_end), never the quarter */
  function yendCell(r) {
    var y = r.year_end;
    /* fix1117 F4: an older seed or a client with no year-end answer still reads: the stage when there is one, else the bank's own words (F2), never a bare dash */
    if (!y && !r.stage) return r.bank && r.bank.state === 'unexplained' ? practiceKit.escapeHtml(bankWords(r)) : '—';
    if (y && y.first_year) return practiceKit.escapeHtml(practiceKit.translate('First year'));
    if (!y) return blockerWords(r).replace(/^ · /, ''); /* no year end: no stage word under a "Year end" label (a phone card read it as the year end) */
    var figures = practiceKit.escapeHtml(y.locked) + '/' + practiceKit.escapeHtml(y.of) + ' ' + practiceKit.escapeHtml(practiceKit.translate('locked')) + ' · ' + (y.bank_to_end ? practiceKit.escapeHtml(practiceKit.translate('bank to')) + ' ' + practiceKit.escapeHtml(shortDay(y.end)) : practiceKit.escapeHtml(bankWords(r)));
    /* F4 (17 Nov): ONE line per client, the stage and the one blocker; the figures sit in the title and one press away on the sheet (no second statement of the blocker, so the row is not two lines) */
    return r.stage ? stageLine(r, figures.replace(/<[^>]*>/g, '')) : figures;
  }
  /** would the Year end column show this row anything: a first year, what stands in its way, or (on a phone card only) its stage word */
  function yendSays(r) {
    var y = r.year_end, narrow = !!(root.innerWidth && root.innerWidth <= 700);
    if (y && y.first_year) return true;
    if (r.stage) return narrow || !!blockerWords(r);
    if (y) return true;
    return !!blockerWords(r);
  }
  /** Athi 21 Nov (no repeats): the stage is a FILTER CHIP with its count (the band's tiles), so the row says only what stands in its way; the stage word stays in the row's title and its opened sheet. Blank when nothing does. */
  function stageLine(r, figures) {
    var word = practiceKit.escapeHtml(practiceKit.translate(practiceKit.stageWord(r.stage))), why = blockerWords(r).replace(/^ · /, '');
    return '<span class="bp-yend" data-cbsid="HOM001-P16" data-testid="practice-stage-' + practiceKit.escapeHtml(r.entity_id) + '" title="' + word + (figures ? ' · ' + practiceKit.escapeHtml(figures) : '') + '">' + '<b class="bp-stage" data-testid="practice-stage-word-' + practiceKit.escapeHtml(r.entity_id) + '">' + word + (why ? ' · ' : '') + '</b>' + why + '</span>'; /* YE-F-15: on a phone card the stage word shows (the filter chip is not on the card); a table row keeps its chip and shows only what stands in the way */
  }
  /** B1: what stands between the row and its next stage, in words, from the server's stage_blocker (never decided here): "· 3 months not locked" · "· no bank statement signed" · "· not checked" · "· 1 query open" */
  function blockerWords(r) {
    var blocker = r.stage_blocker;
    if (!blocker) return r.bank && r.bank.state === 'unexplained' ? ' · ' + practiceKit.escapeHtml(bankWords(r)) : ''; /* fix1117 F2: no blocker named, the bank's unexplained amount (the row's own field) still shows */
    if (blocker === 'months') return r.year_end ? monthsNotLocked(r.year_end) : '';
    if (blocker === 'bank') return ' · ' + practiceKit.escapeHtml(bankWords(r));
    if (blocker === 'checked') return ' · ' + practiceKit.escapeHtml(practiceKit.translate('not checked'));
    if (blocker === 'queries') return ' · ' + practiceKit.escapeHtml(r.queries.open) + ' ' + practiceKit.escapeHtml(practiceKit.translate(r.queries.open === 1 ? 'query open' : 'queries open'));
    return '';
  }
  /** the months of the year not yet locked, in words */
  function monthsNotLocked(yearEnd) {
    var left = yearEnd.of - yearEnd.locked;
    return ' · ' + practiceKit.escapeHtml(left) + ' ' + practiceKit.escapeHtml(practiceKit.translate(left === 1 ? 'month not locked' : 'months not locked'));
  }
  /** F1 (17 Nov): the bank's words from the one answer the Bank page reads (the client's newest sign-off, bank.state / unexplained_minor / reconciled_to): the same words the Bank page uses ('{a} unexplained' · 'Signed off to {d}'), never a second wording; 'bank not to year end' only when the answer carries no sign-off figure */
  /** bankfix2: the api's ONE status of a not-reconciled bank (b.why + b.words with {a}): the books moved since the sign-off is said so, never plain "unexplained"; '' when the api gave no why (an older answer) */
  function whyWords(b, amount) { return b && b.why && b.words ? practiceKit.translate(b.words).replace('{a}', amount).replace('{file}', (b.later_statement && b.later_statement.name) || '') : ''; }
  function bankWords(r) {
    var b = r.bank || {};
    if (b.state === 'none') return practiceKit.translate('no bank statement signed');
    if (b.state === 'no_run') return practiceKit.translate(b.words);
    if (b.state === 'unexplained') return whyWords(b, bankLeft(r)) || practiceKit.translate('{a} unexplained').replace('{a}', bankLeft(r));
    return b.reconciled_to ? practiceKit.translate('Signed off to {d}').replace('{d}', practiceKit.dayWords(b.reconciled_to)) : practiceKit.translate('bank not to year end');
  }
  function shortDay(iso) {
    try { return CBShopTime.day(String(iso).slice(0, 10), { year: undefined }); } catch (failure) { if (root.cbQuiet) root.cbQuiet('practice:shortday', failure); return practiceKit.dayWords(iso); }
  }
  /** W3 (Athi, 16 Nov): the Checked cell says the share WITH the counts, so a big book's 50% pending is not read like a small one's; the share rounds DOWN and is never 100% unless every entry is checked */
  function checkedWords(e) {
    if (!e) return '—';
    if (!(e.of > 0)) return practiceKit.translate('No entries');
    if (e.checked >= e.of) return practiceKit.translate('All') + ' ' + e.of + ' ' + practiceKit.translate('checked');
    return Math.min(99, Math.floor((e.checked * 100) / e.of)) + '% · ' + e.checked + ' ' + practiceKit.translate('of') + ' ' + e.of;
  }
  /** entries still to check: the cell's sort, largest first (a client with no figure sorts last) */
  function checkedLeft(r) {
    var e = r.year_end && r.year_end.entries;
    return e ? e.of - e.checked : -1;
  }
  /** what the row itself says of its period: a year-end count names its year; a quarter is named only when the header cannot (the rows differ) */
  function rowPeriod(r) {
    if (r.year_end && r.year_end.fy != null) return String(r.year_end.fy);
    return countedPeriods().length > 1 ? periodOf(r) : '';
  }
  /** "FY27 Q1 (Jul–Sept 2026)" broke the cell in two: the cell says "FY27 Q1", the title says the whole of it */
  function periodHTML(period) {
    var full = String(period), short = full.replace(/\s*\(.*\)\s*$/, '');
    return ' <span class="sub" data-testid="pr-checked-period"' + (short === full ? '' : ' title="' + practiceKit.escapeHtml(full) + '"') + '>' + practiceKit.escapeHtml(short) + '</span>';
  }
  function checkedCell(r) {
    var e = r.year_end && r.year_end.entries, period = rowPeriod(r);
    if (!e && r.checked && r.checked.of > 0) {
      e = { checked: r.checked.n, of: r.checked.of }; /* fix1117 F4: no year-end answer, the quarter's own count */
      /* L-F-14: the count names its period; the client's own day book counts every entry, so "0 of 4" beside five entries was two counts of different spans, said as one.
         The REPEAT RULE (Athi 21 Nov): a quarter every row shares is said ONCE, in the column header (checkedHeader); rows that differ name their own; a year-end count still names its year on its row */
    }
    return e ? practiceKit.escapeHtml(checkedWords(e)) + (period ? periodHTML(period) : '') + (e.capped ? ' <span class="sub">' + practiceKit.escapeHtml(practiceKit.translate('over 5000')) + '</span>' : '') : '—';
  }
  /** what a client row opens to: the health figures read from the client's own books, each with its words; a figure the server holds back says so */
  /** B7: why a figure is not there, from the server's health.withheld: costs the grant does not show → "costs not shared"; more than one currency → said so; null otherwise (then "—" is no data). Never 0. */
  function withheldWord(r, notCosts) {
    var w = (r.health && r.health.withheld) || {};
    return w.costs && !notCosts ? practiceKit.translate('costs not shared') : w.currencies ? practiceKit.translate('more than one currency') : '';
  }
  /** notCosts: a figure no cost gate hides (the cash in bank): only a mixed currency explains its absence */
  function figureOrWhy(r, value, shown, notCosts) {
    return value == null ? practiceKit.escapeHtml(withheldWord(r, notCosts) || '—') : shown;
  }
  /* A3P rank 2: the opened Year end row is the year-end sheet: five facts from the row's own year_end, queries and bas (the figures in the cells, never a second read), each a link into that client with the year picked.
     Addresses come from CBBooksActing (the one place that builds them): the client's screen (&view=, &fy=) and the auditor's Bank. No year_end (books not on): one sentence, no link. */
  var SHEET_LINK = 'HOM001-P15';
  /** W-RH1-P2-LAND: where a firm seat opens a client: the blocker's screen when there is one, else the Trial balance (acting only; the owner's landing is unchanged) */
  function landAddress(id, blockerAddress) {
    var rows = (practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || [], row = rows.filter(function (x) { return String(x.entity_id) === String(id); })[0] || {};
    return blockerAddress || root.CBBooksActing.auditAddressOf({ id: id }, root.CBBooksActing.opensOnBank && root.CBBooksActing.opensOnBank(row.role) ? 'bank' : 'tb', '', row.role); /* FIN-263 */
  }
  function sheetAddress(r, view) {
    var A = root.CBBooksActing, fy = r.year_end && r.year_end.fy;
    if (!A || !fy) return '';
    var carry = '&fy=' + encodeURIComponent(fy), store = { id: r.entity_id };
    return view === 'bank' ? A.auditAddressOf(store, 'bank', carry, r.role) : A.clientAddress(store, '&view=' + encodeURIComponent(view) + carry);
  }
  function sheetLine(r, key, label, value, view) {
    var href = sheetAddress(r, view), text = '<b>' + value + '</b>';
    return '<div class="bp-fig" data-testid="practice-sheet-' + key + '-' + practiceKit.escapeHtml(r.entity_id) + '"><span class="sub">' + practiceKit.escapeHtml(practiceKit.translate(label)) + '</span>' +
      (href ? '<a class="bp-link" href="' + practiceKit.escapeHtml(href) + '" data-cbsid="' + SHEET_LINK + '" data-testid="practice-sheet-go-' + key + '-' + practiceKit.escapeHtml(r.entity_id) + '">' + text + '</a>' : text) + '</div>';
  }
  function sheetHTML(client) {
    var y = client.year_end;
    if (!y) return '<p class="sub" data-testid="practice-sheet-none-' + practiceKit.escapeHtml(client.entity_id) + '">' + practiceKit.escapeHtml(practiceKit.translate(client.books_on ? 'No financial year has ended yet for this client.' : 'Books are not on for this client yet.')) + '</p>'; /* W4-05: the CLIENT's own switch (books_on), never the firm's: books on and no ended year is not "books not on" */
    var e = y.entries, queryInfo = client.queries, locked = practiceKit.escapeHtml(y.locked) + ' ' + practiceKit.escapeHtml(practiceKit.translate('of')) + ' ' + practiceKit.escapeHtml(y.of);
    return '<div class="bp-sheet" data-testid="practice-sheet-' + practiceKit.escapeHtml(client.entity_id) + '">' +
      sheetLine(client, 'months', 'Months locked', locked, 'periods') +
      sheetLine(client, 'bank', 'Bank to year end', y.bank_to_end ? practiceKit.escapeHtml(practiceKit.translate('Yes, to')) + ' ' + practiceKit.escapeHtml(shortDay(y.end)) : practiceKit.escapeHtml(practiceKit.translate('Not yet')), 'bank') +
      sheetLine(client, 'checked', 'Entries checked', e ? practiceKit.escapeHtml(e.checked) + ' ' + practiceKit.escapeHtml(practiceKit.translate('of')) + ' ' + practiceKit.escapeHtml(e.of) : '—', 'daybook') +
      sheetLine(client, 'queries', 'Queries', queryInfo.open ? queriesCell(client) : practiceKit.escapeHtml(practiceKit.translate('None')), 'daybook') +
      sheetLine(client, 'due', 'Return due', dueValue(client), 'periods') + '</div>';
  }
  function whyLine(r) {
    var h = r.health;
    return h.reasons && h.reasons.length ? '<p class="sub">' + practiceKit.escapeHtml(practiceKit.translate('Why')) + ': ' + practiceKit.escapeHtml(h.reasons.join(' · ')) + '</p>' : '';
  }
  /** A13: who holds this client, since when and the last hand-over note, from the practice answer's `holders` (name, and when it carries them since / note); nothing when the answer has no holders key (the firm's switch is off) */
  function holderLine(client) {
    if (!Array.isArray(client.holders)) return '';
    var say = practiceKit.escapeHtml, tell = practiceKit.translate;
    var text = client.holders.length ? client.holders.map(function (h) {
      var since = h.since || h.assigned_at, note = h.note || h.last_note;
      return say(h.name || '') + (since ? ' · ' + say(tell('since')) + ' ' + say(practiceKit.dayWords(since)) : '') + (note ? ' · “' + say(note) + '”' : '');
    }).join('<br>') : say(tell('Unassigned'));
    return '<div class="bp-fig" data-testid="practice-holder-' + say(client.entity_id) + '"><span class="sub">' + say(tell('Held by')) + '</span><b>' + text + '</b></div>';
  }
  /** the "Cash for those bills" figure: the withheld word when bills are not shown, "Covers them", or how many days the cash runs out in */
  function cashForBillsHTML(health, held) {
    if (health.bills_due_30_minor == null) return practiceKit.escapeHtml(held);
    if (health.cash_days == null) return practiceKit.escapeHtml(practiceKit.translate('Covers them'));
    return practiceKit.escapeHtml(practiceKit.translate('Runs out in')) + ' ' + practiceKit.escapeHtml(health.cash_days) + ' ' + practiceKit.escapeHtml(practiceKit.translate('days'));
  }
  /** the "Bank" figure in words: no statement · the api's own words for a broken run · reconciled to a date · else what is left unexplained */
  function bankStateHTML(client) {
    if (client.bank.state === 'none') return practiceKit.escapeHtml(practiceKit.translate('No statement'));
    if (client.bank.state === 'no_run') return practiceKit.escapeHtml(practiceKit.translate(client.bank.words));
    if (client.bank.state === 'reconciled') return practiceKit.escapeHtml(practiceKit.translate('Reconciled')) + ' ' + practiceKit.escapeHtml(practiceKit.translate('to')) + ' ' + practiceKit.escapeHtml(practiceKit.dayWords(client.bank.reconciled_to));
    if (whyWords(client.bank, bankLeft(client))) return practiceKit.escapeHtml(whyWords(client.bank, bankLeft(client)));
    return practiceKit.escapeHtml(bankLeft(client)) + ' ' + practiceKit.escapeHtml(practiceKit.translate('unexplained'));
  }
  /* HOM001 the opened row as cards (the owner, 25 Dec): only what the answer says, each once; nothing said is not drawn */
  function card(key, label, figure, under, tone) {
    return '<div class="bp-card' + (tone ? ' warn' : '') + '" data-testid="practice-card-' + key + '"><span>' + label + '</span><b>' + figure + '</b>' + (under ? '<small>' + under + '</small>' : '') + '</div>';
  }
  /** the server's reasons for a client that needs help or a watch: an amber mark beside the figure, the same words under it for a phone (a title cannot be pressed) */
  function reasonsOf(health) {
    if ((health.status !== 'help' && health.status !== 'watch') || !health.reasons || !health.reasons.length) return { mark: '', words: '' };
    var text = practiceKit.escapeHtml(health.reasons.join(' · '));
    return { mark: ' <span class="bp-mark" role="img" aria-label="' + text + '" title="' + text + '">&#9888;</span>', words: '<small class="bp-said">' + text + '</small>' };
  }
  /** the profit or loss of the quarter, its margin under it; the server's reasons are one amber mark beside it; a refusal stays said */
  function profitCard(client) {
    var health = client.health, minor = health.profit_quarter_minor, say = practiceKit.escapeHtml, tell = practiceKit.translate;
    var said = reasonsOf(health), reasons = said.mark, why = said.words;
    if (minor == null) return withheldWord(client) ? card('profit', say(tell('Profit this quarter')), say(withheldWord(client)) + reasons, why) : '';
    var margin = health.gross_margin_pct == null ? '' : say(tell('Margin this quarter')) + ' ' + say(health.gross_margin_pct) + '%';
    return card('profit', say(tell(minor < 0 ? 'Loss this quarter' : 'Profit this quarter')), say(practiceKit.money(Math.abs(minor), client.currency)) + reasons, (margin ? '<span class="bp-margin">' + margin + '</span>' : '') + why, minor < 0); /* sum-ok: the sign is said by the title "Loss", the figure is the server's */
  }
  /** sales this year to date; last year only when the server compared the two */
  function salesCard(client) {
    var health = client.health, say = practiceKit.escapeHtml, tell = practiceKit.translate;
    if (!health.sales_ytd_minor && !health.sales_prev_ytd_minor) return '';
    var last = health.sales_yoy_state === 'ok' ? say(practiceKit.money(health.sales_prev_ytd_minor, client.currency)) + ' ' + say(tell('last year')) : '';
    return card('sales', say(tell('Sales this year')), say(practiceKit.money(health.sales_ytd_minor, client.currency)), last);
  }
  /** the oldest late return, the same shape as the next one due: the day it was due, then the form, how late (the server's count) and the period */
  function lateCard(bas, late) {
    var say = practiceKit.escapeHtml, tell = practiceKit.translate, oldest = Object.assign({}, late, { form: late.form || bas.form || '' });
    return card('return', say(tell('Return late')), say(practiceKit.dayWords(late.due)), say(root.CBReturnWords.sentence(late.n, oldest)), true);
  }
  /** the return: the oldest late one in amber, else the next one due */
  function returnCard(client) {
    var bas = client.bas || {}, late = bas.overdue, say = practiceKit.escapeHtml, tell = practiceKit.translate;
    if (late) return lateCard(bas, late);
    if (!bas.due_date) return bas.why ? card('return', say(tell('Return')), /^Not registered/.test(bas.why) ? say(tell('Not registered')) : '—', say(bas.why)) : '';
    return card('return', say(tell('Return due')), say(practiceKit.dayWords(bas.due_date)), say(bas.form || '') + (bas.due_in_days != null ? ' · ' + say(bas.due_in_days) + ' ' + say(tell('days')) : ''));
  }
  /** entries checked of entries, the open queries under it */
  function checkedCard(client) {
    var entries = (client.year_end && client.year_end.entries) || (client.checked && client.checked.of > 0 ? { checked: client.checked.n, of: client.checked.of } : null);
    var queries = client.queries && client.queries.open ? queriesCell(client) : '';
    if (!entries || !entries.of) return queries ? card('queries', practiceKit.escapeHtml(practiceKit.translate('Queries')), queries, '') : '';
    return card('checked', practiceKit.escapeHtml(practiceKit.translate('Entries checked')), practiceKit.escapeHtml(entries.checked + ' ' + practiceKit.translate('of') + ' ' + entries.of), queries);
  }
  /** the two places the firm goes from here: the client's books, and the return when one is named */
  function openActions(client) {
    if (!root.CBBooksActing) return ''; /* the addresses are that file's; without it there is nowhere to send the firm */
    var say = practiceKit.escapeHtml, tell = practiceKit.translate, bas = client.bas || {};
    var link = function (key, href, label) { return '<a class="btn2 sm" data-cbsid="HOM001-P16" data-testid="practice-open-' + key + '-' + say(client.entity_id) + '" href="' + say(href) + '">' + say(tell(label)) + '</a>'; };
    return '<div class="bp-acts">' + link('books', landAddress(client.entity_id), 'Open the books') +
      (bas.overdue || bas.due_date ? link('return', root.CBBooksActing.auditAddressOf({ id: client.entity_id }, 'bas', '', client.role), 'Open the return') : '') + '</div>';
  }
  /** the row of cards, then the actions; rest = the cards after profit and sales (none twice: what the year-end sheet says is not a card) */
  function cardsHTML(client, rest) {
    var money = client.health ? profitCard(client) + salesCard(client) : '';
    return '<div class="bp-cards" data-testid="practice-cards-' + practiceKit.escapeHtml(client.entity_id) + '"><div class="bp-cardrow">' + money + rest + '</div>' + openActions(client) + '</div>';
  }
  /** the reasons stay said unless the profit card carries them as its mark */
  function whyUnmarked(client) {
    var health = client.health;
    if (!health) return '';
    return (health.status === 'help' || health.status === 'watch') && (health.profit_quarter_minor != null || withheldWord(client)) ? '' : whyLine(client);
  }
  /** who holds the client, said only when somebody does or the firm has begun to hand clients out */
  function holderWhenItSays(client) {
    var rows = (practiceKit.practiceState.data && practiceKit.practiceState.data.clients) || [];
    return rows.some(function (row) { return row.holders && row.holders.length; }) ? holderLine(client) : '';
  }
  /** the year-on-year pair only when the server compared the two years: a missing last year says nothing */
  function pairWhenCompared(client) {
    return client.health && client.health.sales_yoy_state === 'ok' ? practiceKit.pairHTML(client) : '';
  }
  /** the opened row on Year end: the cards, then the year-end sheet when a year has ended (it says the return and the checked count itself) */
  function yearEndParts(client) {
    var sheet = client.year_end ? sheetHTML(client) : '';
    return cardsHTML(client, sheet ? '' : returnCard(client) + checkedCard(client)) + holderWhenItSays(client) + sheet + practiceKit.stripHTML(client) + pairWhenCompared(client) + whyUnmarked(client);
  }
  /** what is due and what is owed to the client: a true zero says nothing, a figure the server withheld says so */
  function billLines(client, held, line) {
    var health = client.health;
    return (
      (health.bills_due_30_minor === 0 ? '' : line('Bills due in 30 days', health.bills_due_30_minor == null ? practiceKit.escapeHtml(held) : practiceKit.escapeHtml(practiceKit.money(health.bills_due_30_minor, client.currency)))) + /* sum-ok: the server answered zero, so there is nothing to say */
      (health.bills_due_30_minor === 0 ? '' : line('Cash for those bills', cashForBillsHTML(health, held))) + /* sum-ok: the server answered zero, so there is nothing to say */
      (health.receivables_over60_minor === 0 ? '' : line('Customers owe, over 60 days late', health.receivables_over60_minor == null ? practiceKit.escapeHtml(held) : practiceKit.escapeHtml(practiceKit.money(health.receivables_over60_minor, client.currency)) + (health.receivables_over60_share_pct == null ? '' : ' (' + practiceKit.escapeHtml(health.receivables_over60_share_pct) + '%)'))) /* sum-ok: the server answered zero, so there is nothing to say */
    );
  }
  function detailHTML(client, band) {
    var open = '<div class="bp-detail" data-testid="practice-detail-' + practiceKit.escapeHtml(client.entity_id) + '">';
    if (band === 'pipeline') return open + yearEndParts(client) + '</div>';
    var health = client.health, held = withheldWord(client) || practiceKit.translate('Not shown');
    var line = function (label, value) { return '<div class="bp-fig"><span class="sub">' + practiceKit.escapeHtml(practiceKit.translate(label)) + '</span><b>' + value + '</b></div>'; };
    var cash = card('cash', practiceKit.escapeHtml(practiceKit.translate('Cash and bank')), figureOrWhy(client, health.cash_minor, practiceKit.escapeHtml(practiceKit.money(health.cash_minor, client.currency)), true), bankStateHTML(client));
    return (
      open + cardsHTML(client, returnCard(client) + checkedCard(client) + cash) + holderWhenItSays(client) + practiceKit.stripHTML(client) + pairWhenCompared(client) +
      (health.sales_trend_pct == null ? '' : line('Sales vs 3-month average', practiceKit.escapeHtml(trend(client)))) +
      billLines(client, held, line) +
      (client.months_unlocked ? line('Months not locked', practiceKit.escapeHtml(client.months_unlocked)) : '') +
      line('Access ends', practiceKit.escapeHtml(practiceKit.dayWords(client.grant.expires_at)) + readOnlyChip(client, 'NET001-B10', 'practice-readonly-card')) +
      whyUnmarked(client) +
      '</div>'
    );
  }
  /** what is left unexplained, as the api carries it: one figure per currency (CUR-1), never two currencies added; an older answer's one figure in the client's currency */
  function bankLeft(r) {
    var b = r.bank, lines = b.by_currency || [];
    if (b.why === 'contradicted') return ''; /* FABLE-1130C-01: no figure beside a later statement; the words carry the file */
    return lines.length ? lines.map(function (l) { return practiceKit.money(Math.abs(l.unexplained_minor), l.currency); }).join(' · ') : practiceKit.money(Math.abs(b.unexplained_minor), b.currency || r.currency);
  }
  /** the bank as the client's signed statements carry it: reconciled to a date, or the amount left unexplained, or no statement signed */
  function bankCell(r) {
    var b = r.bank;
    if (b.state === 'none') return '<span class="sub">' + practiceKit.escapeHtml(practiceKit.translate('No statement')) + '</span>';
    if (b.state === 'no_run') return '<span data-testid="practice-bank-' + practiceKit.escapeHtml(r.entity_id) + '" class="sub">' + practiceKit.escapeHtml(practiceKit.translate(b.words)) + '</span>'; /* W4-02/W4-12: signed months, none in an unbroken run: the one sentence the Bank page and the trial balance use */
    var to = b.reconciled_to ? practiceKit.escapeHtml(practiceKit.translate('to')) + ' ' + practiceKit.escapeHtml(practiceKit.dayWords(b.reconciled_to)) : practiceKit.escapeHtml(practiceKit.translate(b.words || 'bank not to year end'));
    return b.state === 'unexplained' ? '<span data-testid="practice-bank-' + practiceKit.escapeHtml(r.entity_id) + '">' + (whyWords(b, bankLeft(r)) ? practiceKit.escapeHtml(whyWords(b, bankLeft(r))) : practiceKit.escapeHtml(bankLeft(r)) + ' ' + practiceKit.escapeHtml(practiceKit.translate('unexplained'))) + '</span><br><span class="sub">' + to + '</span>' : practiceKit.escapeHtml(practiceKit.translate('Reconciled')) + ' <span class="sub">' + to + '</span>';
  }
  /** rank 10: the quiet warning on a row, the server's own count (never added up here): 'N since my last check', or 'N not checked yet' before the first Mark as checked; a link to the changed entries (the Day book, newest first). Nothing shows when it is 0. */
  var CHANGED_LINK = 'HOM001-B05';
  function changedCell(r) {
    var c = r.changed, A = root.CBBooksActing;
    if (!c || !(c.n > 0)) return '';
    var words = c.n + ' ' + practiceKit.translate(c.never ? 'not checked yet' : 'since my last check'), title = practiceKit.translate('Books changed since your last check') + (c.since ? ' · ' + practiceKit.dayWords(c.since) : '');
    var href = A && A.clientAddress ? A.clientAddress({ id: r.entity_id }, '&view=daybook&since=mine') : '';
    return href ? '<a class="bp-link" href="' + practiceKit.escapeHtml(href) + '" title="' + practiceKit.escapeHtml(title) + '" data-cbsid="' + CHANGED_LINK + '" data-testid="practice-changed-' + practiceKit.escapeHtml(r.entity_id) + '">' + practiceKit.escapeHtml(words) + '</a>' : practiceKit.escapeHtml(words);
  }
})(typeof window !== 'undefined' ? window : globalThis);
