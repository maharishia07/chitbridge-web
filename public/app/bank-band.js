/* bank-band.js — THE BAND over a bank statement's lines: the ONE painter shared by the no-login demo, the owner's Bank page and the adviser's seat of the same page (W15-18 to W15-23, W15-27).
 * OWNS      the band's words and shape: the account named large, the statement period and the number of lines, the presentation currency said ONCE ("All amounts in Australian dollars (AUD)", IAS 1 para 51(d)-(e)),
 *           the "Right account?" line, three equal slim tiles (Statement · Your books · Difference), the "n lines to go" line under them and the "n of m in your books" progress bar.
 *           seatWords / watch: a read-only seat reads the owner's "your books" as "the books" (R8-14).
 * CALLED BY public/app/bank-demo.js · public/app/cap-bank.js (bankFinish). Loaded after lab-kit.js (the tiles are CBLabKit.figure CMP060, the bar its .lk-bar).
 * FLOW      a host gathers CARRIED facts (the parse, the statement check, the engine's figures) → rightAccount(facts) → html(band) → the host puts the string in its slot.
 * ⭐ NO MONEY IS COMPUTED HERE. Every figure arrives as text its host made with the ONE money formatter; every "agrees" is a comparison of two carried figures or the engine check's own item. A fact the file or the books
 *   do not carry is said as "not in this file" (never assumed, never defaulted): an unknown stays unknown.
 * ⭐ THE ENGINE'S CHECK IS THE SOURCE where it ran (CBBankStatementCheck: account, opening against the books and against the last closing, overlap, gap); this file only words its items. Without it the host passes the plain facts.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * CONTROLS  CMP065 the bank band: D01 the band · D02 the right-account line · D03 the lines-to-go line (CMP060 the tiles, CMP021 the bar)
 */
(function (root) {
  'use strict';
  var NO_PLURAL = { yen: 1, yuan: 1, won: 1, baht: 1, renminbi: 1 };
  function sayText(text) {
    return typeof root.tx === 'function' ? root.tx(text) : text;
  }
  function many(count, one, other) {
    return count + ' ' + sayText(count === 1 ? one : other);
  }
  /** '2026-10-02' → the house day: '02 Oct 2026' in a sentence, 'short' '02 Oct 26' in a list */
  function dayText(iso, form) {
    var day = /^\d{4}-\d{2}-\d{2}/.exec(String(iso || ''));
    if (!day) return String(iso || '');
    return typeof root.shopDay === 'function' ? root.shopDay(day[0], form || 'full') : day[0];
  }
  /** the period as a person says it: "02 Oct to 31 Oct 2026" (the year once when both ends share it) */
  function periodText(from, to) {
    if (!from || !to) return '';
    var a = dayText(from),
      b = dayText(to);
    return a.slice(-4) === b.slice(-4) ? a.slice(0, -5) + ' ' + sayText('to') + ' ' + b : a + ' ' + sayText('to') + ' ' + b;
  }
  /** the language the SCREEN is drawn in (CBLocale.lang, the same one the string catalogue follows) — never the shop's number-format locale, which can be Arabic on an English screen (CW3-01 re-check) */
  function screenLanguage() {
    return (root.CBLocale && typeof root.CBLocale.lang === 'function' && String(root.CBLocale.lang() || '')) || 'en';
  }
  /** is the screen's language English? (the plural "s" below is English grammar: another language's name is said as its own locale gives it) */
  function englishReader() {
    return /^en(-|$)/i.test(screenLanguage());
  }
  /** ⭐ THE ONE READER OF A CURRENCY'S WORDS ('AUD' → "Australian dollars", 'AED' → "United Arab Emirates dirhams"): Intl's currency name in the SCREEN's language.
   *  English: the last word in lower case and plural. Any other language: the name as that language spells it, never an English "s" glued on (CW3-01: "درهم إماراتيs"). Every "amounts in …" line says it through here. */
  function currencyWords(code) {
    var name = code;
    try {
      name = new Intl.DisplayNames([screenLanguage()], { type: 'currency' }).of(code) || code;
    } catch (unavailable) {
      name = code;
    }
    if (name === code || !englishReader()) return name;
    return String(name).replace(/(\S+)$/, function (last) {
      var low = last.toLowerCase();
      return NO_PLURAL[low] || /s$/.test(low) ? low : low + 's';
    });
  }
  /** the one currency line of the band: "All amounts in Australian dollars (AUD)" */
  function currencyLine(code) {
    return sayText('All amounts in') + ' ' + currencyWords(code) + ' (' + code + ')';
  }
  /* ── "Right account?": each fact as { id, state: 'ok' | 'bad' | 'none', text } ── */
  function item(id, state, text) {
    return { id: id, state: state, text: text };
  }
  /** the engine check's item of a code, or null */
  function checkItem(check, code) {
    return ((check && check.items) || []).filter(function (one) { return one.code === code; })[0] || null;
  }
  /** the line breaks the reader named while it checked the running balance */
  function balanceBreaks(parsed) {
    if (parsed && typeof parsed.balance_breaks === 'number') return parsed.balance_breaks; /* the reader's own count, when it carries one (an engines ask: the English match below is the fallback) */
    return ((parsed && parsed.warnings) || []).filter(function (words) { return /does not follow from the line before/.test(words); }).length;
  }
  /** control c (bank flow v2): WHERE the running balance first breaks, from the reader's own warning ('line 14 (row 15) 2026-11-03: the balance ... does not follow'): { line, date } or null. Read, never recomputed. */
  function firstBreak(parsed) {
    var found = null;
    ((parsed && parsed.warnings) || []).some(function (words) {
      var hit = /^line (\d+)(?: \(row \d+\))? (\S+): the balance .*does not follow from the line before/.exec(words);
      if (hit) found = { line: +hit[1], date: hit[2] };
      return !!hit;
    });
    return found;
  }
  /** AU4-01: an OFX file states no opening; it works out to the closing in the file less the lines. Said so, and set against the books like a stated one */
  function workedOpeningFact(fact, parsed, check, books) {
    var said = sayText('Opening works out to') + ' ' + fact.fmt(parsed.opening_worked_minor);
    var differs = checkItem(check, 'opening_not_books') || (!check && differsFrom(fact, books, parsed.opening_worked_minor));
    if (differs) return item('opening', 'bad', said + ' ' + sayText('differs from your books') + (books != null ? ' (' + fact.fmt(books) + ')' : ''));
    if (books == null) return item('opening', 'none', said + ' ' + sayText('(not compared with your books)'));
    return item('opening', 'ok', said + ' ' + sayText('agrees with your books'));
  }
  /** the money value type: the page's CBMoney, or in node the same engine file */
  function moneyUnit() { return root.CBMoney || require('../engine/money.js'); }
  /** true when the opening figure and the books figure differ, compared in the statement's currency; a books figure with no currency to read it in is NOT compared (null), never read as the shop's */
  function differsFrom(fact, books, figure) {
    return books != null && !!fact.currency && moneyUnit().compareMinor(Number(books), Number(figure), fact.currency) !== 0;
  }
  /** 1 · the opening against the books */
  function openingFact(fact, parsed, check, books) {
    if (!fact.currency) books = null; /* CUR-1 D0: no currency, no comparison with the books */
    if (parsed.opening_minor == null && parsed.opening_worked_minor != null) return workedOpeningFact(fact, parsed, check, books);
    if (parsed.opening_minor == null) return item('opening', 'none', sayText('The file does not state its opening balance'));
    var differs = checkItem(check, 'opening_not_books') || (!check && differsFrom(fact, books, parsed.opening_minor));
    if (differs) return item('opening', 'bad', sayText('Opening') + ' ' + fact.fmt(parsed.opening_minor) + ' ' + sayText('differs from your books') + (books != null ? ' (' + fact.fmt(books) + ')' : ''));
    if (books == null) return item('opening', 'none', sayText('Opening') + ' ' + fact.fmt(parsed.opening_minor) + ' ' + sayText('(not compared with your books)')); /* nothing to compare with is not agreement */
    return item('opening', 'ok', sayText('Opening') + ' ' + fact.fmt(parsed.opening_minor) + ' ' + sayText('agrees with your books'));
  }
  /** 2 · the running balance adds up line by line: the reader's own break warnings against the lines that carry a balance */
  function runningFact(parsed) {
    var carry = (parsed.lines || []).filter(function (line) { return line.balance_minor != null; }).length,
      breaks = balanceBreaks(parsed);
    if (!carry) return item('running', 'none', sayText('The file has no running balance to check'));
    if (breaks) return item('running', 'bad', sayText('Balance breaks on') + ' ' + many(breaks, 'line', 'lines') + ' ' + sayText('of') + ' ' + carry + (firstBreak(parsed) ? ', ' + sayText('first at line') + ' ' + firstBreak(parsed).line + ' (' + firstBreak(parsed).date + ')' : '') + ' (' + sayText('a line may be missing') + ')');
    return item('running', 'ok', sayText('Balance adds up on') + ' ' + carry + ' ' + sayText('of') + ' ' + carry + ' ' + sayText('lines'));
  }
  /** 3 · the currency */
  function currencyFact(fact, parsed) {
    var said = fact.statementCurrency || parsed.currency || '';
    if (said && fact.currency && said !== fact.currency) return item('currency', 'bad', sayText('The file is in') + ' ' + said + ', ' + sayText('the account in') + ' ' + fact.currency);
    if (!(fact.currency || said)) return item('currency', 'none', sayText('The currency is not stated'));
    return item('currency', 'ok', sayText('Currency') + ' ' + (fact.currency || said));
  }
  /** 4 · the account number: the file's tail against the one the account holds */
  function numberFact(fact, check) {
    var account = check && check.account,
      mismatch = checkItem(check, 'account_mismatch') || checkItem(check, 'account_unknown'),
      masked = (account && account.masked) || '';
    if (mismatch) return item('number', 'bad', mismatch.why);
    if (masked && fact.accountNumber) return item('number', 'ok', sayText('Account number') + ' ' + masked + ' ' + sayText('matches the account'));
    if (masked) return item('number', 'none', sayText('Account number') + ' ' + masked + ' ' + sayText('is in the file; the account holds none to compare'));
    if (fact.accountNumber) return item('number', 'none', sayText('Account no.') + ' ' + fact.accountNumber + ' ' + sayText('held; the file carries none'));
    return item('number', 'none', sayText('Account no.') + ': ' + sayText('not in this file'));
  }
  /** 5 · the earlier statement: continuity */
  function previousFact(fact, check) {
    var gap = checkItem(check, 'period_gap'),
      overlap = checkItem(check, 'period_overlap') || checkItem(check, 'period_repeat'),
      lastClose = checkItem(check, 'opening_not_last_closing');
    var broken = overlap || lastClose || (gap && gap.level !== 'info' ? gap : null); /* an info gap (no lines in it) is not a break */
    if (broken) return item('previous', 'bad', broken.why);
    if (fact.previous && fact.previous.to) return item('previous', 'ok', sayText('Follows the statement to') + ' ' + dayText(fact.previous.to) + (fact.previous.by ? ', ' + sayText('signed off by') + ' ' + fact.previous.by : ''));
    return item('previous', 'none', sayText('No earlier statement'));
  }
  /**
   * rightAccount(f) → [item]
   *   f.parsed {opening_minor, from, to, lines[], warnings[]} · f.check the engine's statement check (or null) · f.fmt(minor) the host's money text
   *   f.booksOpening_minor the books' balance the day before the statement starts, as carried (null when not read) · f.currency · f.statementCurrency
   *   f.accountNumber what the account HOLDS, masked ('****1234') or '' · f.previous { to, closing_minor, by } the last statement loaded before this one, or null
   */
  function rightAccount(fact) {
    var parsed = fact.parsed || {},
      rest = [runningFact(parsed), currencyFact(fact, parsed), numberFact(fact, fact.check), previousFact(fact, fact.check)];
    if (fact.transferHints && fact.transferHints.length) rest.push(item('transfer', 'none', fact.transferHints.length + ' ' + sayText(fact.transferHints.length === 1 ? 'line looks like a transfer with' : 'lines look like transfers with') + ' ' + fact.transferHints[0].account + ': ' + sayText('answer a transfer once, the other statement then matches it'))); /* control b */
    if (parsed.overlap_dropped) rest.push(item('overlap', 'ok', parsed.overlap_dropped + ' ' + sayText(parsed.overlap_dropped === 1 ? 'line is already in an earlier statement and is not listed again' : 'lines are already in an earlier statement and are not listed again'))); /* bank flow v2: overlap keeps only the new lines */
    /* W-50: when the page asks "is it the right account?" about the opening in ITS one question card (f.skipOpening), the facts here do not say the opening again */
    return fact.skipOpening ? rest : [openingFact(fact, parsed, fact.check, fact.booksOpening_minor)].concat(rest);
  }
  /** the ONE count of the facts: how many agree, differ, or could not be compared (the toggle and the open list both read this) */
  function factCounts(items) {
    var out = { ok: 0, bad: 0, none: 0 };
    (items || []).forEach(function (one) { if (out[one.state] != null) out[one.state]++; });
    return out;
  }
  var MARK = { ok: '✓', bad: '✕', none: '○' };
  /** R6-11 one count, one roof: each mark in the chip is the number of that mark in the list under it (✓ agree, ✕ differ, ○ not compared), read from factCounts, never a sum of two states.
   the one small button that opens the "Right account?" facts (Fiori: the header stays one line; the detail is a press away). Open at once when any fact differs. */
  function toggleHtml(items, tid, asMenuItem) {
    if (!items || !items.length) return '';
    var bad = items.some(function (one) { return one.state === 'bad'; }),
      counts = factCounts(items),
      agree = counts.ok;
    /* ACC-509 (P-02): asMenuItem is the same press as an item of the page's More menu (the head keeps one line); the one click handler below opens the facts either way */
    return '<button type="button" data-cbsid="CMP065-B01"' + (asMenuItem ? ' role="menuitem" onclick="bankMoreToggle(false)"' : '') + ' class="' + (asMenuItem ? 'bk-mi ' : '') + 'bb-rtoggle' + (bad ? ' bb-bad' : '') + '" data-bb-toggle aria-expanded="' + (bad && !asMenuItem) + '" data-testid="' + root.esc(tid) + '-toggle">' + root.esc(sayText('Right account?')) + ' ' + MARK.ok + ' ' + agree + (counts.bad ? ' · ' + MARK.bad + ' ' + counts.bad : '') + (counts.none ? ' · ' + MARK.none + ' ' + counts.none : '') + ' <span aria-hidden="true">▾</span></button>';
  }
  function rightHtml(items, testId, extraHtml, folded) {
    var hide = folded || !items.some(function (one) { return one.state === 'bad'; }), /* ACC-509b: a compact band never opens the facts by itself: they sit behind "Right account?" in More, so the rows come first */
      counts = factCounts(items),
      agree = counts.ok,
      open = counts.none;
    return (
      '<div class="bb-right' + (items.some(function (one) { return one.state === 'bad'; }) ? ' bb-has-bad' : '') + '"' + (hide ? ' hidden' : '') + ' data-cbsid="CMP065-D02" data-testid="' + root.esc(testId) + '" role="group" aria-label="' + root.esc(sayText('Right account?')) + '"><b>' + root.esc(sayText('Right account?')) + '</b>' +
      (agree ? '<span class="bb-sum bb-ok" data-testid="' + root.esc(testId) + '-agree">' + MARK.ok + ' ' + agree + ' ' + root.esc(sayText('agree')) + '</span>' : '') +
      (open ? '<span class="bb-sum bb-none" data-testid="' + root.esc(testId) + '-open">' + MARK.none + ' ' + open + ' ' + root.esc(sayText('not in the file')) + '</span>' : '') +
      items.map(function (one) {
        return '<span class="bb-chk bb-' + one.state + '" data-check="' + root.esc(one.id) + '" data-state="' + one.state + '"><span aria-hidden="true">' + MARK[one.state] + '</span> ' + root.esc(one.text) + '</span>';
      }).join('') + (extraHtml || '') + '</div>'
    );
  }
  /** the three figures of the band (Statement · Your books · Difference), or '' when the host gave no statement closing */
  function tilesHtml(fact, prefix, tied) {
    var label = fact.labelKit || root.CBLabKit;
    if (fact.statement == null || !label || !label.figure) return '';
    return (
      '<div class="bb-tiles" data-testid="' + root.esc(prefix) + '-tiles">' +
      label.figure({ label: sayText('Statement'), value: fact.statement, line: true }) +
      label.figure({ label: sayText('Your books'), value: fact.books, line: true }) +
      label.figure({ label: sayText('Difference'), value: fact.difference, line: true, loud: !fact.beforeWords, good: tied }) /* ACC-510b: lines before the books start are no gap to chase: the chip is not amber, the sentence beside it says why */ +
      '</div>'
    );
  }
  /** the direction of the gap in words, ONE helper for the real band and the demo: the amount stays unsigned, the word says who shows more. bankMinusBooks = the two carried closing figures subtracted; '' when they agree or are unknown */
  function differenceWords(bankMinusBooks, amountText) {
    if (typeof bankMinusBooks !== 'number' || !isFinite(bankMinusBooks) || bankMinusBooks === 0 || !amountText) return '';
    return sayText(bankMinusBooks > 0 ? 'The bank shows' : 'Your books show') + ' ' + amountText + ' ' + sayText('more');
  }
  /** D-1 (walk round 4): the demo's Difference, ONE helper for the band and the report: { amount: the unsigned gap as written, words: who shows more } from a reconciliation's three carried figures (closing_statement, closing_books_before, difference_before); minorOf reads a carried figure, amountText writes one */
  function reconDifference(recon, minorOf, amountText) {
    var amount = amountText(recon.difference_before).replace(/^-/, '');
    return { amount: amount, words: differenceWords(minorOf(recon.closing_statement) - minorOf(recon.closing_books_before), amount) };
  }
  /** the bar of lines already in the books, or '' when the statement has no lines */
  function progressHtml(fact, prefix) {
    return fact.total
      ? '<div class="bb-progress"><div class="lk-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + fact.total + '" aria-valuenow="' + (fact.inBooks || 0) + '" aria-label="' + root.esc((fact.inBooks || 0) + ' ' + sayText('of') + ' ' + fact.total + ' ' + sayText('in your books')) + '"><i style="width:' + Math.round(((fact.inBooks || 0) / fact.total) * 100) + '%"></i></div><span class="bb-pnote" data-testid="' + root.esc(prefix) + '-progress">' + root.esc((fact.inBooks || 0) + ' ' + sayText('of') + ' ' + fact.total + ' ' + sayText('in your books')) + '</span></div>'
      : '';
  }
  /** ACC-510: the one sentence of what is left: the host's words when every line is before the books start, else "N of M lines to answer." (no total: the old "n lines to go") */
  function goWords(fact) {
    if (fact.beforeWords) return fact.beforeWords;
    if (!fact.total) return many(fact.toGo || 0, 'line to go', 'lines to go');
    var said = (fact.toGo || 0) + ' ' + sayText('of') + ' ' + fact.total + ' ' + sayText(fact.total === 1 ? 'line to answer.' : 'lines to answer.');
    return fact.ready ? said + ' ' + many(fact.ready, 'line ready to add.', 'lines ready to add.') : said; /* FIN-143: the sign-off counts both, so both are said */
  }
  /** ACC-510b: the one door beside the sentence about lines before the books start: the host's own (cap-bank-opening.js bankBeforeDoorHtml, the existing Opening balances page); the public demo has none */
  function doorHtml(prefix) {
    return typeof root.bankBeforeDoorHtml === 'function' ? root.bankBeforeDoorHtml(prefix + '-before-door') : '';
  }
  /** the sentence of what is left (and what is unexplained), then ACC-510b: the one door beside a sentence about lines before the books start */
  function goSentenceHtml(fact, prefix, go) {
    var tail = fact.unexplained && !fact.difference ? ' · ' + root.esc(sayText('Unexplained')) + ' ' + root.esc(fact.unexplained) : ''; /* ACC-510: with a Difference tile, "Unexplained" says the same thing twice */
    return '<span class="bb-go' + (fact.beforeWords ? ' bb-go-note' : '') + '" data-cbsid="CMP065-D03" data-testid="' + root.esc(prefix) + '-togo" aria-live="polite">' + root.esc(go) + tail + '</span>' + (fact.beforeWords ? doorHtml(prefix) : '');
  }
  /** the go row: the lines to go (or "Nothing left to add"), what is unexplained, the progress bar and the currency line */
  function goRowHtml(fact, prefix, tied, curHtml) {
    var go = tied ? sayText('Nothing left to add') : goWords(fact),
      dir = fact.differenceWords && !fact.compact ? '<span class="bb-dir" data-testid="' + root.esc(prefix) + '-dir">' + root.esc(fact.differenceWords) + '</span>' : '';
    return '<div class="bb-gorow">' + dir + goSentenceHtml(fact, prefix, go) + (fact.compact ? '' : progressHtml(fact, prefix)) + '</div>' + (fact.compact ? '' : curHtml) + '</div>';
  }
  /** W-50: what the compact band keeps out of the way (the bar of lines in the books · the currency said once · who shows more): the page's More menu carries it, said once */
  function detailsHtml(fact, prefix) {
    prefix = prefix || fact.tid || 'bank-band';
    var parts = [];
    if (fact.currency) parts.push('<div class="bk-note" data-testid="' + root.esc(prefix) + '-currency">' + root.esc(currencyLine(fact.currency)) + '</div>');
    if (fact.total) parts.push('<div class="bk-note" data-testid="' + root.esc(prefix) + '-progress">' + root.esc((fact.inBooks || 0) + ' ' + sayText('of') + ' ' + fact.total + ' ' + sayText('in your books')) + '</div>');
    if (fact.differenceWords) parts.push('<div class="bk-note" data-testid="' + root.esc(prefix) + '-dir">' + root.esc(fact.differenceWords) + '</div>');
    return parts.join('');
  }
  /** ACC-509 (P-02): a COMPACT band keeps "Right account?" out of its head: the host's More menu holds a place for it (RIGHT_SLOT, written into the menu's details) and the band fills that place with the same press, from its own facts (one list, one count) */
  var RIGHT_SLOT = '<!--bb-right-->';
  function actionsHtml(fact, prefix) {
    return String(fact.actions).replace(RIGHT_SLOT, function () { return fact.compact && fact.right && fact.right.length ? toggleHtml(fact.right, prefix, true) : ''; });
  }
  /** the head of the band: the account, its period and lines, the way back, the toggle, the currency (when no tiles) and the actions */
  function headHtml(fact, prefix, hasTiles, curHtml) {
    return (
      '<div class="bb-head"><h2 class="bb-name" data-testid="' + root.esc(prefix) + '-account">' + root.esc(fact.account || '') + '</h2>' +
      '<span class="bb-period" data-testid="' + root.esc(prefix) + '-period">' + root.esc(periodText(fact.from, fact.to)) + (fact.count != null ? ' · ' + root.esc(many(fact.count, 'line', 'lines')) : '') + (fact.booksOnly ? ' + ' + root.esc(many(fact.booksOnly, 'entry', 'entries') + ' ' + sayText('in your books, not on the statement')) : '') + '</span>' + /* walk row 32: the list's extra rows are told in words, not by an icon */
      (fact.totalsLine ? '<span class="bb-totals" data-testid="' + root.esc(prefix) + '-totals">' + root.esc(fact.totalsLine) + '</span>' : '') +
      (fact.change || '') + (fact.compact ? '' : toggleHtml(fact.right, prefix)) +
      (hasTiles ? '' : curHtml) +
      (fact.actions ? '<span class="bb-acts">' + actionsHtml(fact, prefix) + '</span>' : '') + '</div>'
    );
  }
  /**
   * html(f) → the band
   *   f.account name · f.from · f.to · f.count lines · f.currency · f.change (html of the way back, "Wrong account? Change") · f.actions (html at the right of the figures: Add, Sign off, More)
   *   f.right [item] (rightAccount; a compact band shows its press in the host's More menu, at RIGHT_SLOT in f.actions) · f.statement · f.books · f.difference (the host's money text, or '' when the statement's closing was not given) · f.differenceWords (differenceWords(): who shows more)
   *   f.totalsLine (the statement's money in and out, said once, from the host's one reader) · f.toGo · f.inBooks · f.total lines · f.unexplained (text shown only when it is not nil) · f.nil · f.tid (prefix of the testids)
   */
  function html(fact) {
    var prefix = fact.tid || 'bank-band',
      tied = !!fact.nil,
      tiles = tilesHtml(fact, prefix, tied),
      curHtml = '<span class="bb-cur" data-testid="' + root.esc(prefix) + '-currency">' + root.esc(currencyLine(fact.currency || '')) + '</span>';
    return (
      '<section class="bb' + (tied ? ' bb-nil' : '') + '" data-cbsid="CMP065-D01" data-testid="' + root.esc(prefix) + '" data-tied="' + tied + '" aria-label="' + root.esc(sayText('Bank statement')) + '">' +
      headHtml(fact, prefix, !!tiles, curHtml) +
      (fact.right && fact.right.length ? rightHtml(fact.right, prefix + '-right', fact.rightAct, fact.compact) : '') +
      (tiles ? '<div class="bb-row2">' : '') + tiles +
      (tiles ? goRowHtml(fact, prefix, tied, curHtml) : '') +
      '</section>'
    );
  }
  if (root.document && !root.CBBankBand) root.document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-bb-toggle]');
    if (!button) return;
    var panel = button.closest('.bb').querySelector('.bb-right'),
      open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  });
  /* ⭐ SEAT WORDS (R8-14, P-I): the screen is written to the owner ("your books", "answer the lines that need you"). A read-only seat (the auditor) reads the SAME screen in the books' words. ONE table, ONE sweep: seatWords(text) says a string, watch(el) says every text and label under el now and after each repaint (the list control redraws its rows). Nothing else rewrites owner words, so a new owner sentence on the Bank page is covered without being listed. */
  var SEAT_RULES = [
    [/,? or add it in your books/gi, ''],
    [/\s*Add it in your books instead\./gi, ''],
    [/:?\s*answer the lines that need you first/gi, ''],
    [/\byour books\b/gi, function (hit) { return hit.charAt(0) === 'Y' ? 'The books' : 'the books'; }]
  ];
  function seatWords(text) {
    var out = String(text == null ? '' : text);
    if (!/your books|that need you/i.test(out)) return out;
    SEAT_RULES.forEach(function (rule) { out = out.replace(rule[0], rule[1]); });
    return out;
  }
  function sweepSeat(el) {
    if (!el || !root.document) return;
    var walker = root.document.createTreeWalker(el, 4), node, nodes = [];
    while ((node = walker.nextNode())) if (/your books|that need you/i.test(node.nodeValue)) nodes.push(node);
    nodes.forEach(function (n) { n.nodeValue = seatWords(n.nodeValue); });
    Array.prototype.forEach.call(el.querySelectorAll('[aria-label],[title]'), function (e) {
      ['aria-label', 'title'].forEach(function (a) { var v = e.getAttribute(a); if (v && /your books|that need you/i.test(v)) e.setAttribute(a, seatWords(v)); });
    });
  }
  /** watch(el): say el in seat words now and after every change under it (idempotent; one observer per element) */
  function watch(el) {
    if (!el || el.__cbSeatWatch || !root.MutationObserver) return;
    var busy = false, sweepNow = function () {
      if (busy) return;
      busy = true;
      try { sweepSeat(el); } finally { busy = false; }
    };
    var observer = new root.MutationObserver(function () { observer.disconnect(); sweepNow(); observer.observe(el, { childList: true, subtree: true }); });
    el.__cbSeatWatch = true;
    sweepNow();
    observer.observe(el, { childList: true, subtree: true });
  }
  /** FIG-r02/r03 (P-O): the statement's own money in (its credits) and out (its debits), carried from the parsed lines' minor amounts and said by the host's one money reader `fmt`; '' for no lines. */
  function totalsLine(parsed, fmt, say, currency) {
    var lines = (parsed && parsed.lines) || [];
    if (!lines.length) return '';
    if (typeof parsed.credit_total_minor === 'number' && typeof parsed.debit_total_minor === 'number') return totalsFromReader(parsed, fmt, say);
    if (!currency) return ''; /* CUR-1 D0: the statement's currency is not known, so its lines are not added (nothing is read as the shop's) */
    var sum = function (field) { var total = 0; lines.forEach(function (line) { total = moneyUnit().addMinor(total, Number(line[field]) || 0, currency); }); return total; };
    return say('Money in') + ' ' + fmt(sum('credit_minor')) + ' · ' + say('Money out') + ' ' + fmt(sum('debit_minor'));
  }
  /** MSC-007: the reader's own money in and out (credit_total_minor, debit_total_minor), never complete while totals_missing names a line with no amount: those rows are named and, where a balance moved beside the empty row, said as a question for a person to answer: nothing is filled in */
  function totalsFromReader(parsed, fmt, say) {
    var line = say('Money in') + ' ' + fmt(parsed.credit_total_minor) + ' · ' + say('Money out') + ' ' + fmt(parsed.debit_total_minor),
      missing = parsed.totals_missing || [],
      moved = missing.filter(function (item) { return item.balance_moved_minor != null; })[0];
    if (!missing.length) return line;
    line += ' · ' + say('Not complete: no amount on row') + ' ' + missing.map(function (item) { return item.row; }).join(', ');
    return moved ? line + ' · ' + say('the balance moved by') + ' ' + fmt(Math.abs(moved.balance_moved_minor)) + ' ' + say(moved.balance_moved_minor < 0 ? 'out' : 'in') + ' ' + say('on row') + ' ' + moved.row + ': ' + say('is that the amount?') : line; /* sum-ok: only the direction word (in or out) of a figure the engine gave, nothing is worked out */
  }
  /** S1-sheet390 (P-J): the More menu hangs from its button's end; at 390 the button sits near the start and the menu ran off the left edge, under the nav. It is slid back inside the page's own box (#bk_body), at any width. */
  function keepInside(pop) {
    pop.style.transform = '';
    var box = (pop.closest('#bk_body') || root.document.body).getBoundingClientRect(),
      rect = pop.getBoundingClientRect(),
      left = Math.max(box.left, 0) + 8,
      right = Math.min(box.right, root.innerWidth) - 8,
      shift = rect.left < left ? left - rect.left : rect.right > right ? right - rect.right : 0;
    if (shift) pop.style.transform = 'translateX(' + Math.round(shift) + 'px)';
  }
  root.CBBankBand = { RIGHT_SLOT: RIGHT_SLOT, html: html, totalsLine: totalsLine, keepInside: keepInside, seatWords: seatWords, watch: watch, differenceWords: differenceWords, reconDifference: reconDifference, goWords: goWords, progressHtml: progressHtml, rightAccount: rightAccount, firstBreak: firstBreak, factCounts: factCounts, detailsHtml: detailsHtml, periodText: periodText, currencyLine: currencyLine, currencyWords: currencyWords, dayText: dayText, toggleHtml: toggleHtml };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankBand;
})(typeof globalThis !== 'undefined' ? globalThis : this);
