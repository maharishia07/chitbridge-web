/* bank-tb-line.js — RANK 9: the bank agreement under the trial balance, drawn by ONE function for all three seats (the auditor's and adviser's books view, the owner's Trial balance tab).
 * OWNS      CBBankTbLine.html(bank, o) → the note: one line per bank account of the api's `bank` block of GET /trial-balance
 * CALLED BY books-grant-view.js (auditor, adviser) · cap-books.js bkTB (owner)
 * FLOW      the answer's `bank` lines (api lib/bank-rec-log tbBankOf: the Bank page's own newest-sign-off rule) ──▶ words here ──▶ a note + one button per line. NOTHING is chosen, summed or recomputed here.
 * WORDS     "Signed off to <date> · Statement A$X · nothing unexplained" | "… · unexplained A$Y" (the Bank page's own words; unexplained is the remainder after the timing items, NOT statement minus books)
 *           · earlier than the day: the date and the statement as signed, NO difference across dates · none by the day · never · not shared (a cost-blind reader).
 * o         { money(minor, currency), day(iso), tx(english), txf(english, vars), codes: { note, open, at }, href(line) → the Bank page address, ids: prefix }
 * CARD      14-accounting/README (auditor rank 9) */
(function (root) {
  'use strict';
  /** the words for an account with no sign-off to show (not shared · never · no unbroken run · none by the date); null when it has one */
  function unsignedWords(line, translate) {
    if (line.state === 'not_shared') return translate('Bank agreement is not shared with you');
    if (line.state === 'never') return translate('not yet signed off against the bank statement.'); /* LW25-30: said after the account's name */
    if (line.state === 'no_run') return translate('Months are signed off, none in an unbroken run from the first bank entry'); /* RW2-03: the api's NO_RUN_WORDS, the Home card says the same */
    if (line.state === 'none_by_date') return translate('No sign-off on or before this date');
    return null;
  }
  /** the statement's closing figure in words; BLANK when the api sent none (a statement with no closing figure is null, never 0.00) */
  function statementFigure(line, options, currency) { return line.statement_minor == null ? '' : options.money(line.statement_minor, currency); }
  /** the day a sign-off covers: its own signed_to, else the period end */
  function signedDayOf(line) { return line.signed_to || line.period_to; }
  /** NOPR9 R5#16: the statement's own period end, said when the sign-off day is another day; '' otherwise */
  function statementEnd(line, options) {
    var apart = line.signed_to && line.period_to && line.signed_to !== line.period_to;
    return apart ? ' · ' + options.txf('statement to {d}', { d: options.day(line.period_to) }) : '';
  }
  /** bankfix2: the api's ONE status (why): the books moved after the sign-off is said as booked since it, an untied earlier month as such, never "nothing unexplained"; null for the older reasons */
  function whyWords(line, options, currency) {
    if (line.state !== 'unexplained') return null;
    if (line.why === 'contradicted') return laterWords(options.txf, line.later_statement);
    if (line.why === 'books_moved') return options.txf('books now {b}, {a} booked since the sign-off', { b: options.money(line.books_now_minor, currency), a: options.money(line.moved_minor, currency) });
    return line.why === 'earlier_untied' ? options.txf('an earlier month is signed with {a} unexplained', { a: options.money(line.earlier_untied_minor, currency) }) : null;
  }
  /**
   * V2-02 (re-walk 3 Dec, DECISIONS "Re-walk decisions" 3): a sign-off that left anything out never says the difference is nil. It says "signed off with exclusions" and what was left out: the lines still open
   * (the count, or that they were not counted) and the statement's last day not recorded. No excluded AMOUNT is stored on a sign-off, so the line says so rather than print one. '' when nothing was left out.
   */
  function exclusionWords(line, translate, fill) {
    var open = line.open_lines, parts = [];
    if (open > 0) parts.push(fill('{n} lines still open', { n: open }));
    else if (open == null && line.evidence_words) parts.push(translate('lines still open were not counted'));
    if (line.evidence_words && /last day of the statement was not recorded/.test(line.evidence_words)) parts.push(translate('the last day of the statement was not recorded'));
    if (!parts.length) return '';
    return (open > 0 ? translate('signed off with exclusions') : translate('signed off, what was left out is not known')) + ' · ' + parts.join(' · ') + ' · ' + translate('amount left out not recorded'); /* critic: "with exclusions" only when the count is KNOWN above 0; an unrecorded fact is not a proven exclusion */
  }
  /** what a signed account says after its sign-off day: the difference it was signed with, or the books figure when apart, or that nothing is unexplained */
  function restWords(line, options, currency) {
    var fill = options.txf, translate = options.tx;
    var said = whyWords(line, options, currency);
    if (said) return said;
    return line.state === 'unexplained' ? (line.legacy_difference_minor ? fill('Signed with a difference of {a} (before the rule)', { a: options.money(line.legacy_difference_minor, currency) }) /* made before rule 4: said in words, never hidden */ : fill('unexplained {a}', { a: options.money(line.unexplained_minor, currency) }))
      : line.apart_minor ? fill('books {b} when signed, {a} apart', { b: options.money(line.books_signed_minor, currency), a: options.money(line.apart_minor, currency) }) : exclusionWords(line, translate, fill) || translate('nothing unexplained');
  }
  /** bankfix2: an earlier sign-off day under a later trial balance: the statement and the BOOKS AS AT THE SIGNED DAY (never a later day's balance), what was booked since, or the earlier month still untied; never "no difference" */
  function earlierMovedWords(line, options, currency) {
    var fill = options.txf, day = options.day(signedDayOf(line));
    if (line.why === 'contradicted') return fill('Signed off to {d}', { d: day }) + ' · ' + laterWords(fill, line.later_statement);
    var head = fill('Signed off to {d}', { d: day }) + ' · ' + fill('Statement at {d}', { d: day }) + ' ' + statementFigure(line, options, currency) + ' · ' + fill('books at {d} now {b}', { d: day, b: options.money(line.books_now_minor, currency) });
    return head + (line.moved_minor ? ', ' + fill('{a} booked since the sign-off', { a: options.money(line.moved_minor, currency) }) : ' · ' + fill('an earlier month is signed with {a} unexplained', { a: options.money(line.earlier_untied_minor, currency) }));
  }
  /** the ONE sentence for an account the books cannot be compared with (another currency); the Bank home status reads it here too */
  /** FABLE-1130C-01: a sign-off a later kept statement was worked after: the later file is named and NO figure is said (the server has the entries, not that file's difference; its own page has the open items). The api's one status says when (why contradicted). */
  function laterWords(txf, later) { return txf('A later statement ({file}) was worked after this sign-off. Open it, then sign off again.', { file: later && later.name ? later.name : '' }); }
  function notComparableWords(translate) { return translate('The books could not be compared with the statement (another currency)'); }
  /** bank4 (FABLE-1130-3 / bankgrid1 P3): the status WORD of one sign-off row of GET /bank/log (statements[]), from the api's ONE status (status/why/apart_now_minor), never the as-signed difference alone: "Tied" only for status reconciled; a row from an older api (no status) says what it carried. Returns { tied, words } */
  var ROW_WHY_WORDS = { books_moved: 'Books changed since the sign-off: {a} apart from the statement', earlier_untied: 'An earlier month is signed with {a} unexplained', unexplained: '{a} unexplained' };
  /** BNK-new-4: the items a sign-off listed as explained, from the answer's own timing_items and timing_minor (the api's, never added here); '' when none were recorded */
  function itemsWords(row, options) {
    var items = row && row.timing_items;
    if (!items || !items.length || row.timing_minor == null) return '';
    return options.txf(items.length === 1 ? '{n} item explained {amount}' : '{n} items explained {amount}', { n: items.length, amount: options.money(Math.abs(Number(row.timing_minor)), row.currency) });
  }
  /** the status word of one sign-off row, then what its listed items explained */
  function rowWords(row, options) {
    var status = rowStatusWords(row, options), items = itemsWords(row, options);
    return items ? { tied: status.tied, words: status.words + ' · ' + items } : status;
  }
  function rowStatusWords(row, options) {
    var minor = Math.abs(Number(row.difference_minor || 0)), apart = Math.abs(Number(row.apart_now_minor || 0)) || minor;
    if (row.status === undefined || row.status === null) return row.tied ? { tied: true, words: options.tx('Tied') } : { tied: false, words: options.tx('Difference') + ' ' + options.money(minor, row.currency) };
    if (row.status === 'reconciled') return { tied: true, words: options.tx('Tied') };
    if (row.status === 'not_comparable') return { tied: false, words: notComparableWords(options.tx) };
    return unexplainedRow(row, options, apart);
  }
  /** FABLE-1130C-01: an untied row says why in words; a contradicted one names the later file and carries NO figure */
  function unexplainedRow(row, options, apart) {
    if (row.why === 'contradicted') return { tied: false, words: laterWords(options.txf, row.later_statement) };
    return { tied: false, words: options.txf(ROW_WHY_WORDS[row.why] || ROW_WHY_WORDS.unexplained, { a: options.money(apart, row.currency) }) };
  }
  /** the lines that are not the plain "signed off to" sentence: another currency, an earlier sign-off day (the books as at that day when they moved, else the old words); null for the plain ones */
  function apartWords(line, options, currency) {
    if (line.state === 'not_comparable') return notComparableWords(options.tx);
    if (line.state !== 'earlier') return null;
    if (line.status === 'not_reconciled' || line.moved_minor) return earlierMovedWords(line, options, currency);
    return options.txf('Signed off to {d}', { d: options.day(signedDayOf(line)) }) + ' · ' + options.txf('Statement at {d}', { d: options.day(signedDayOf(line)) }) + ' ' + statementFigure(line, options, currency) + ' · ' + options.tx('no difference shown for this date'); /* the line says ITS OWN day twice, so the statement amount is never read against the day the figures below are at */
  }
  /** the words of one account's line (plain text, escaped by the caller) */
  function wordsOf(line, options) {
    var translate = options.tx, fill = options.txf, currency = line.currency;
    var apart = unsignedWords(line, translate) || apartWords(line, options, currency);
    if (apart) return apart;
    var sign = fill('Signed off to {d}', { d: options.day(signedDayOf(line)) }) + statementEnd(line, options) + ' · ' + translate('Statement') + ' ' + statementFigure(line, options, currency);
    /* BD-F-03: a sign-off saved before BA-F-07 can say "tied" over figures that do not meet; the api's apart_minor is named in words, never "nothing unexplained" over it */
    /* only the api's own 'reconciled' may read clean: a state this file does not know says so, never "nothing unexplained" */
    if (line.state !== 'unexplained' && line.state !== 'reconciled') return translate('Bank agreement is not known for this account');
    var rest = restWords(line, options, currency);
    /* walk AU-R5: a row that cannot prove its statement end or its open lines says so, never a clean claim past its evidence */
    return sign + ' · ' + rest + (line.evidence_words ? ' · ' + String(line.evidence_words).split(' · ').map(translate).join(' · ') : '')
      + (line.moved_minor && line.why !== 'books_moved' ? ' · ' + fill('books now differ from the figure signed by {a}', { a: options.money(line.moved_minor, currency) }) : '');
  }
  /**
   * SUSPENSE: what sat in Suspense (2900) from this bank account, in the api's own words (caveat.words), and "A$75.00 brought forward from October" for the months before the one shown: the api's caveat.brought_forward [{ month, amount_minor, side }], drawn as sent (the page never adds the items; null or absent = nothing drawn).
   * One drawing for the sign-off, the reconciliation and the trial balance; nothing is worked out here (the api's caveat reader read the ledger). '' when nothing is parked.
   * o { money(minor, currency), tx, txf, esc, currency, monthName(ym), code }
   */
  function caveatHtml(caveat, o) {
    if (!caveat || !caveat.words) return '';
    var fill = o.txf || o.tx, esc = o.esc || function (s) { return String(s); };
    var forward = (Array.isArray(caveat.brought_forward) ? caveat.brought_forward : []).map(function (m) { return fill('{amount} brought forward from {month}', { amount: o.money(m.amount_minor, o.currency), month: (o.monthName || monthNameOf)(m.month) }); });
    return '<div class="pe-note bk-caveat" data-cbsid="' + esc(o.code) + '" data-testid="' + esc(o.testid || 'bank-signoff-caveat') + '"><b>' + esc(o.tx('Reconciled with exceptions')) + '</b> · ' + esc(caveat.words) + (forward.length ? '<br><span data-testid="bank-caveat-forward">' + esc(forward.join(' · ')) + '</span>' : '') + '</div>';
  }
  /** the month's own name in the reader's language, from the one date reader (CBShopTime.month): '2026-10' → October; the bare 'YYYY-MM' when that is not loaded */
  function monthNameOf(ym) { var shopTime = root.CBShopTime; return shopTime && shopTime.month ? shopTime.month(Number(String(ym).slice(5, 7)) - 1, 'long') : String(ym); }
  function html(bank, options) {
    var lines = (bank || []).filter(Boolean);
    if (!lines.length) return '';
    /* LW25-30: a never-signed account is a thing to do for a seat that may sign off; a reading seat is only told (icon and word, never colour alone) */
    var toDo = function (line) { return line.state === 'never' && !!options.canSign; };
    return '<div class="pe-note bv-bankline" data-cbsid="' + esc(options.codes.note) + '" data-testid="bv-tb-bank">' + lines.map(function (line) {
      var id = esc(options.ids + String(line.account_id)), act = '';
      if (line.state === 'earlier') act = '<button type="button" class="act quiet" id="' + id + '_at" data-cbsid="' + esc(options.codes.at) + '" data-testid="bv-tb-bank-at-' + esc(line.account_id) + '" data-day="' + esc(line.period_to) + '">' + esc(options.txf('See the trial balance at {d}', { d: options.day(line.period_to) })) + '</button>';
      else if (line.state !== 'not_shared') act = '<button type="button" class="act quiet" id="' + id + '_open" data-cbsid="' + esc(options.codes.open) + '" data-testid="bv-tb-bank-open-' + esc(line.account_id) + '" data-account="' + esc(line.account_id) + '">' + esc(options.tx(toDo(line) ? 'Sign off in Bank' : 'Open Bank')) + '</button>';
      return '<div data-testid="bv-tb-bank-' + esc(line.account_id) + '" data-state="' + esc(line.state) + '">' + '' + (toDo(line) ? '<span class="pe-warn" data-testid="bv-tb-bank-todo" style="display:inline-flex;padding:0 8px;margin-inline-end:8px">⚑ ' + esc(options.tx('To do')) + '</span>' : '') + '<b>' + esc(line.name || line.code) + '</b>' + (line.state === 'never' ? ': ' : ' · ') /* NOPR9 R5#16: every line names its bank account, one account or many (before, a single account's caption named none) */ + esc(wordsOf(line, options)) + ' ' + act + caveatHtml(line.suspense_caveat, Object.assign({ esc: typeof esc === 'function' ? esc : undefined, currency: line.currency, code: options.codes.caveat || 'BKS004-P02', testid: 'bv-tb-bank-caveat-' + line.account_id, monthName: monthNameOf }, options)) + '</div>';
    }).join('') + '</div>';
  }
  /** wire the buttons of a painted note: onOpen(line) and onDay(day); the lines are looked up by account id from the same `bank` */
  function wire(host, bank, o) {
    Array.prototype.forEach.call(host.querySelectorAll('[data-account]'), function (button) {
      button.onclick = function () { var line = (bank || []).filter(function (l) { return String(l.account_id) === button.getAttribute('data-account'); })[0]; if (line && o.onOpen) o.onOpen(line); };
    });
    Array.prototype.forEach.call(host.querySelectorAll('[data-day]'), function (button) {
      button.onclick = function () { if (o.onDay) o.onDay(button.getAttribute('data-day')); };
    });
  }
  root.CBBankTbLine = { html: html, wire: wire, wordsOf: wordsOf, exclusionWords: exclusionWords, rowWords: rowWords, itemsWords: itemsWords, notComparableWords: notComparableWords, laterWords: laterWords, caveatHtml: caveatHtml };
})(typeof window !== 'undefined' ? window : globalThis);
