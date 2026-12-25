/**
 * books-grant-drill.js — ACC-176c, THE AUDITOR'S DRILL: from a figure to the account's ledger, from a ledger line to its journal entry. READ ONLY.
 *
 * OWNS      the two sheets an auditor opens from books-grant-view.js: an account's LEDGER (date · entry no · what · party · Dr · Cr · running balance, with the opening, the period's total Dr and Cr and the closing as the server carried them)
 *           and a journal ENTRY (who made it, when, each line's account · party · Dr · Cr); a line of an entry opens its account's ledger; a line of a ledger opens its entry
 * CALLED BY books-grant-view.js (a trial balance, profit and loss or balance sheet row · a Day book row)
 * FLOW      openLedger(ctx, account) → GET /api/books/ledger/:account?limit&after (+ the same page's entries from GET /api/books/daybook?entries= for the party names and the entry sheet) → mountList; openEntry(ctx, entry) → paints the entry the Day book or the ledger page carried
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 *
 * No write control: every read goes through CBBooksGrantApi.run with the headers of CBBooksActing (X-Books-For). It paints what the server answered; running balance, opening, closing and the period's totals are the server's own (a paged ledger carries them).
 * An entry's amount is the Dr side of its carried lines, set beside the Cr side: when the two differ the sheet says so, it never recomputes a third figure.
 *   CBBooksGrantDrill.openLedger · .openEntry
 */
(function (root) {
  'use strict';
  var PAGE = 100; /* a ledger is read a page at a time (DISCIPLINES §2); "Show more" asks for the next, by the server's own cursor */
  var MONEY = 'money';

  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function $(id) {
    return root.document.getElementById(id);
  }
  function whenWords(iso) {
    if (!iso) return '';
    return root.shopStamp(iso);
  }
  function read(ctx, key, params, query) {
    return root.CBBooksGrantApi.run(ctx.call, key, { params: params, query: query, headers: root.CBBooksActing.headers() });
  }
  function show(ctx, html, deeper) {
    ctx.sheet('<div class="bd-wrap" data-testid="bd-wrap">' + (root.CBTrail ? root.CBTrail.html(deeper) : '') + html + '</div>');
    var node = $('nw_sheet');
    if (node) node.className = 'sheet wide';
  }
  function refusal(ctx, failure) {
    if (failure && failure.status === 401) throw failure;
    show(ctx, '<h2>' + esc(words('Not shown')) + '</h2><div class="nw-why" role="status" data-testid="bd-why">' + esc((failure && failure.message) || words("Couldn't open this. Nothing was changed.")) + '</div>');
  }
  function fact(label, text, tid) {
    return '<span class="tag" data-testid="bd-fact-' + tid + '">' + esc(label) + ': ' + esc(text) + '</span>';
  }

  /* ── an account's ledger ── */
  /** ctx = { call, sheet, mountList, day } · account = { code, name } */
  /** the ledger's title: the account, and the party when it is one party's ledger (NOPR9 R5#14) */
  function titleOf(account, party) {
    return account.code + ' ' + account.name + (party ? ' · ' + party.name : '');
  }
  function openLedger(ctx, account, party) {
    var state = { account: account, party: party || null /* NOPR9 R5#14: a party's own ledger ({ id, name }): the control account read for that one party */, lines: [], entries: {}, answer: null, next: null };
    show(ctx, '<h2>' + esc(titleOf(account, party)) + '</h2><p class="sub" data-testid="bd-loading">' + esc(words('Opening the ledger…')) + '</p>', [words('Ledger') + ' ' + account.code]);
    return page(ctx, state, null).then(function () { paintLedger(ctx, state); }, function (failure) { refusal(ctx, failure); });
  }
  /** one page of the ledger and, for the same entries, the Day book's lines (party names, who made it) */
  function page(ctx, state, after) {
    var query = { limit: PAGE, after: after };
    if (state.party) query.party = state.party.id;
    if (ctx.day) query.to = ctx.day;
    else if (ctx.period && ctx.period.from && ctx.period.to) { query.from = ctx.period.from; query.to = ctx.period.to; } /* D1 (A3C): the picked period travels; a ledger is never the server's default year-to-today under a 30 June trial balance */
    return read(ctx, 'readLedger', { account: state.account.code }, query).then(function (answer) {
      state.answer = answer;
      state.next = answer.next || null;
      var ids = (answer.lines || []).map(function (line) { return line.entry_id; }).filter(Boolean);
      state.lines = state.lines.concat(answer.lines || []);
      if (ctx.mk) ctx.mk.ingest(answer.lines, answer); /* ACC-358: each ledger line carries its entry's mark */
      if (!ids.length) return null;
      return read(ctx, 'readDaybook', {}, { entries: ids.join(','), limit: ids.length, from: answer.from, to: answer.to }).then(function (book) {
        (book.entries || []).forEach(function (entry) { state.entries[entry.entry_id] = entry; });
        if (ctx.mk) ctx.mk.ingest(book.entries, book);
        if (ctx.ev) ctx.ev.ingest(book.entries); /* CMP062: the ledger line's entry carries its evidence, the same chip as the Day book */
      });
    });
  }
  function partyOf(state, line) {
    var entry = state.entries[line.entry_id], hit = null;
    if (!entry) return '';
    (entry.lines || []).forEach(function (l) {
      if (!hit && l.code === state.account.code && Number(l.dr_minor) === Number(line.dr_minor) && Number(l.cr_minor) === Number(line.cr_minor)) hit = l; /* sum-ok: finds the entry line that IS this ledger line (same account, the same stored Dr and Cr figures): an identity match, nothing is added or compared across currencies */
    });
    return (hit && hit.party_name) || '';
  }
  function paintLedger(ctx, state) {
    var answer = state.answer, currency = answer.currency, totals = answer.totals || {};
    var head = '<h2 data-testid="bd-title">' + esc(titleOf(answer.account, state.party)) + '</h2><p class="sub">' + esc(root.shopDay(answer.from) + ' → ' + root.shopDay(answer.to)) + '</p>';
    var facts = '<div class="nw-acts" data-testid="bd-facts">' +
      fact('Opening', root.CBBooksActing.figure(answer.opening_minor, currency), 'opening') + (totals.dr_minor != null ? fact('Total debit', root.CBBooksActing.figure(totals.dr_minor, currency), 'dr') + fact('Total credit', root.CBBooksActing.figure(totals.cr_minor, currency), 'cr') : '') + fact('Closing', root.CBBooksActing.figure(answer.closing_minor, currency), 'closing') + '</div>';
    var more = state.next ? '<div class="nw-acts"><button data-cbsid="NET005-B05" type="button" class="act quiet" id="bd_more" data-testid="bd-more">' + esc(words('Show more')) + '</button><span class="sub">' + esc(state.lines.length + ' ' + words('of') + ' ' + answer.total) + '</span></div>' : '';
    show(ctx, head + facts + '<div class="nw-list bd-list" id="bd_list" data-testid="bd-list"></div>' + more, [words('Ledger') + ' ' + answer.account.code]);
    if ($('bd_more')) $('bd_more').onclick = function () {
      page(ctx, state, state.next).then(function () { paintLedger(ctx, state); }, function (failure) { refusal(ctx, failure); });
    };
    var rows = state.lines.map(function (line, n) { return Object.assign({ _n: n, party: partyOf(state, line) }, line); });
    var cols = [['date', 'Date'], ['entry_no', 'Entry'], ['what', 'What it was'], ['party', 'Party'], ['dr_minor', 'Debit', MONEY], ['cr_minor', 'Credit', MONEY], ['running_minor', 'Balance', MONEY]];
    if (ctx.mk && state.answer.mark_actions) cols.push(['mark', 'Mark', 'mark']); /* ACC-358: the marker chip (cap-mark.js); absent when marking is not switched on */
    if (ctx.ev) cols.splice(cols.length - (ctx.mk && state.answer.mark_actions ? 1 : 0), 0, ['evidence', 'Evidence', 'ev']); /* the same read-only chip as the Day book, before the mark */
    ctx.mountList($('bd_list'), {
      key: 'books-grant-ledger',
      csv: false,
      defaultCols: cols.map(function (c) { return c[0]; }),
      rows: function () { return rows; },
      id: function (row) { return row._n; },
      rowTid: function (row) { return 'bd-line-' + row._n; },
      columns: cols.map(function (c, i) {
        return {
          key: c[0], label: words(c[1]), prio: i < 2 || c[2] ? 1 : 2, keep: c[2] === 'mark', w: c[2] === 'mark' ? 190 : c[2] === 'ev' ? 170 : c[2] ? 120 : c[0] === 'what' ? 200 : 110, html: c[2] === 'mark' || c[2] === 'ev',
          cell: function (row) { return c[2] === 'mark' ? ctx.mk.chip(row.entry_id) : c[2] === 'ev' ? (state.entries[row.entry_id] ? ctx.ev.chip(state.entries[row.entry_id]) : '') : c[2] === MONEY ? root.CBBooksActing.figure(row[c[0]], currency) : c[0] === 'date' && row.date ? root.shopDay(row.date) : row[c[0]] == null || row[c[0]] === '' ? '—' : String(row[c[0]]); },
          value: function (row) { return row[c[0]] == null ? '' : String(row[c[0]]); }
        };
      }),
      search: function (row) { return [row.date, row.entry_no, row.what, row.party].join(' '); },
      onOpen: function (row) {
        var entry = state.entries[row.entry_id];
        if (entry) openEntry(ctx, entry, answer.currency, function () { paintLedger(ctx, state); });
      },
      empty: { title: words('Nothing to show here'), body: words('This account has no entries in this period.') }
    });
  }

  /** ACC-358: the entry's mark chip and the one way to ask a question about it, from the drill (not drawn when marking is not switched on) */
  function markLine(ctx, entry) {
    return root.CBEntryHistory ? root.CBEntryHistory.markLine(ctx.mk, { entry_id: entry.entry_id, _ix: 'entry' }) : '';
  }
  /** CMP062: the entry's evidence chip (the source document and its files), from the drill; nothing when the page has no evidence control */
  function evidenceLine(ctx, entry) {
    var chip = ctx.ev && ctx.ev.chip(entry);
    return chip ? '<div class="nw-acts" data-testid="bd-evidence">' + chip + '</div>' : '';
  }
  /** WHEN an entry was made, in words (R8-11: the ledger's recorded_at, else the chit's; the bill's own time). Who made it is NOT said here: V2-03, the one formatter CBBooksActing.madeByWords */
  function madeWhenWords(entry) {
    var src = entry.source || {}, recorded = src.recorded_at || entry.recorded_at;
    return [recorded ? words('recorded') + ' ' + whenWords(recorded) : '', src.doc_at ? words('bill') + ' ' + whenWords(src.doc_at) : ''].filter(Boolean).join(' · ');
  }
  /** R8-04: the statement line the entry names (the same words as the Day book, CBBooksActing.bankLineWords), read from the entry the list already holds: no second fetch */
  function bankLineLine(entry) {
    return entry.bank_line ? '<p class="sub" data-testid="bd-bank-line">' + esc(root.CBBooksActing.bankLineWords(entry.bank_line, root.shopDay)) + '</p>' : '';
  }
  /** R8-11 / V2-03: who made an entry and when, for the entry panel: the one 'made by' sentence (CBBooksActing.madeByWords, from posted_by), then the times (the ledger's for a typed entry, it has no chit) */
  function entryMadeBy(entry) {
    var source = entry.source || {};
    var timed = source.recorded_at ? source : Object.assign({}, source, { recorded_at: entry.recorded_at });
    return [root.CBBooksActing.madeByWords(entry), madeWhenWords({ source: timed })].filter(Boolean).join(' · ');
  }
  /* ── the source document of an entry (SEC-117, P1-3): read only; the server answers only for a chit that is the source of an entry of THIS client's books ── */
  /** the entry's source link: the same element code as the Day book's (CMP044-C02); nothing when the entry names no chit */
  function sourceLink(entry) {
    var source = entry.source || {};
    if (!source.chit_id) return '';
    var no = source.ref ? '<span class="mono">' + esc(source.ref) + '</span>' : esc(words('Open'));
    return '<p class="sub" data-testid="bd-source">' + esc(words('Source document')) + ': <a data-cbsid="CMP044-C02" href="#" id="bd_src" data-testid="db-src-' + esc(entry.entry_no) + '">' + no + '</a></p>';
  }
  /** the document's own day: the date it was issued (business_json.billed_at, else the entry's bill date), never the day the chit was opened or sent */
  function sourceDay(chit, source) {
    var text = (chit.header || {}).business_json || {};
    return whenWords(text.billed_at || source.doc_at || (chit.header || {}).sent_at);
  }
  /** the party of the document as issued: the customer it names, else the other side of it (not the client's own entity), else who sent it */
  function sourceParty(chit) {
    var head = chit.header || {}, customer = (head.business_json || {}).customer || {};
    return customer.name || otherSide(head) || head.sender_entity_display_name || '';
  }
  /** the name of the side of the document that is not the client (the one whose id the server left out) */
  function otherSide(head) {
    var sides = (head.all_recipients || []).filter(function (side) { return side.role !== 'sender' && !side.entity_id; });
    return sides.length ? sides[0].display_name : '';
  }
  /** who it is from, what it was and when, in words */
  function sourceSentBy(chit, source) {
    var head = chit.header || {};
    return [sourceDay(chit, source), sourceParty(chit), head.manual_subject || head.auto_subject || ''].filter(Boolean).join(' · ');
  }
  /** the names of the files on the document */
  function sourceFilesText(attachments) {
    return attachments.map(function (file) { return esc(file.filename || file.name || ''); }).filter(Boolean).join(', ');
  }
  /** the source link opens the document; `again` is how its Back returns to this entry */
  function wireSource(ctx, entry, again) {
    var link = $('bd_src');
    if (link) link.onclick = function (event) { event.preventDefault(); openSource(ctx, entry, again); };
  }
  /** a figure the server carried in whole units (the chit's own money), in the document's currency: shown, never worked out here */
  function wholeMoney(value, currency) {
    return value == null || value === '' ? '—' : root.fmtMoney(Number(value), currency, '');
  }
  /** the document's lines as the server carries them: what, how many, in which unit, at what price, for how much */
  function sourceLinesHtml(lines, currency) {
    if (!lines.length) return '<div class="nw-why" role="status">' + esc(words('This document has no lines.')) + '</div>';
    return '<div class="nw-list" data-testid="bd-src-lines">' + lines.map(function (line, n) {
      return '<div data-testid="bd-src-line-' + n + '">' + esc(sourceLineText(line, currency)) + '</div>';
    }).join('') + '</div>';
  }
  /** a part of a line in words, nothing when the document leaves it out */
  function present(part) {
    return part !== undefined && part !== null && part !== '';
  }
  /** one line in words: what, how many, which unit, the price and the line total the document carries */
  function sourceLineText(line, currency) {
    var what = [line.particulars || line.name, line.quantity, line.unit].filter(present).join(' ');
    var money = [line.price, line.total].filter(present).map(function (value) { return wholeMoney(value, currency); });
    return [what].concat(money).filter(present).join(' · ');
  }
  /** "Tax A$20.00" from a figure the document carries, nothing when it carries none */
  function labelled(word, value, currency) {
    return present(value) ? words(word) + ' ' + wholeMoney(value, currency) : '';
  }
  /** the tax, the total and the way it was paid, as the server froze them on the document (a missing one is left out) */
  function sourceTotalWords(chit) {
    var head = chit.header || {}, summary = head.summary_json || {}, currency = head.currency_code || summary.currency_code;
    return [labelled('Tax', (summary.money || {}).tax, currency), labelled('Total', (chit.bill_total || {}).total, currency), ((head.business_json || {}).payment || {}).mode].filter(present);
  }
  /** the document's tax and total, and how it was paid */
  function sourceTotalsHtml(chit) {
    var parts = sourceTotalWords(chit);
    return parts.length ? '<p class="sub" data-testid="bd-src-totals">' + esc(parts.join(' · ')) + '</p>' : '';
  }
  /** the ONE back button of the drill (its code NET005-B04 is written here only): the ledger, an entry and a source document all go back through it */
  function backButton(id, testid, label) {
    return '<button data-cbsid="NET005-B04" type="button" class="act quiet" id="' + id + '" data-testid="' + testid + '">← ' + esc(words(label)) + '</button>';
  }
  /** the document as issued: who and when, its lines, its tax and total, its files */
  function sourceBodyHtml(chit, source) {
    var sentBy = sourceSentBy(chit, source), files = sourceFilesText(chit.attachments || []), head = chit.header || {};
    return (sentBy ? '<p class="sub" data-testid="bd-src-who">' + esc(sentBy) + '</p>' : '') +
      sourceLinesHtml((chit.detail || {}).line_items || [], head.currency_code) + sourceTotalsHtml(chit) +
      (files ? '<p class="sub" data-testid="bd-src-files">' + esc(words('Files')) + ': ' + files + '</p>' : '');
  }
  /** one chit of the books under review, read only: who sent it, what it says, its lines and its files. The words and figures are the server's; nothing is computed here */
  function openSource(ctx, entry, back) {
    var source = entry.source || {};
    show(ctx, '' + backButton('bd_src_back', 'bd-src-back', words('Back to the entry')) + '<h2 data-testid="bd-src-title">' + esc(source.ref || words('Source document')) + '</h2><p class="sub" data-testid="bd-loading">' + esc(words('Opening the document…')) + '</p>');
    if ($('bd_src_back')) $('bd_src_back').onclick = back;
    return read(ctx, 'readChit', { id: source.chit_id }, {}).then(function (chit) {
      show(ctx, '' + backButton('bd_src_back', 'bd-src-back', words('Back to the entry')) + '<h2 data-testid="bd-src-title">' + esc(source.ref || words('Source document')) + '</h2>' + sourceBodyHtml(chit, source));
      if ($('bd_src_back')) $('bd_src_back').onclick = back;
    }, function (failure) { refusal(ctx, failure); });
  }
  /** an entry with more than ten lines keeps the list tools (search, view, columns); a short one is just its lines */
  function longEntry(entry) {
    return (entry.lines || []).length > 10;
  }
  /** a short entry's lines box takes the height of its lines (bd-fit), so History is not pushed below the sheet's edge */
  function linesBoxClass(entry) {
    return 'nw-list bd-list' + (longEntry(entry) ? '' : ' bd-fit');
  }
  /** the entry's one timeline (cap-entry-history.js), with the mark's own row when this seat reads marks */
  function historyBlock(ctx, entry) {
    return root.CBEntryHistory ? root.CBEntryHistory.html(entry, ctx.mk && ctx.mk.state().may ? ctx.mk.row(entry.entry_id) : null) : '';
  }
  /* ── a journal entry ── */
  /** entry = one Day book entry (lines carry code, name, party_name, dr_minor, cr_minor) · back = how to return to the ledger it was opened from (or null) */
  function openEntry(ctx, entry, currency, back) {
    var shown = currency || ctx.currency, total = root.dayBookTotal(entry), totalText = total == null ? '' : root.CBBooksActing.figure(total, shown), madeBy = entryMadeBy(entry);
    var reversal = entry.reversed_by ? '<div class="nw-why" role="status" data-testid="bd-reversed">' + esc(words('Reversed by') + ' ' + entry.reversed_by) + '</div>' : '';
    show(ctx,
      (back ? backButton('bd_back', 'bd-back', words('Back to the ledger')) : '') +
      '<h2 data-testid="bd-title">' + esc(entry.entry_no) + '</h2><p class="sub">' + esc(root.shopDay(entry.posting_date) + ' · ' + entry.narration) + '</p>' +
      (madeBy ? '<p class="sub" data-testid="bd-who">' + esc(madeBy) + '</p>' : '') + bankLineLine(entry) + reversal + sourceLink(entry) + evidenceLine(ctx, entry) + markLine(ctx, entry) +
      '<div class="nw-acts" data-testid="bd-facts">' + fact('Amount', totalText, 'amount') + fact('Total debit', totalText, 'dr') + fact('Total credit', totalText, 'cr') +
      (entry.balanced !== false ? '' : '<span class="tag" data-testid="bd-unbalanced">' + esc(words('Debit and credit differ')) + '</span>') + '</div>' +
      '<div class="' + linesBoxClass(entry) + '" id="bd_list" data-testid="bd-list"></div>' + historyBlock(ctx, entry), (back ? [words('Ledger')] : []).concat([words('Entry') + ' ' + entry.entry_no]));
    if ($('bd_back')) $('bd_back').onclick = back;
    wireSource(ctx, entry, function () { openEntry(ctx, entry, currency, back); });
    var rows = (entry.lines || []).map(function (line, n) { return Object.assign({ _n: n, account: line.code + ' ' + line.name + root.CBLineWords.lineWords(line).rate, party: root.CBLineWords.lineWords(line).party }, line); }); /* R6 P2-13: the owner's reading of a line, one function */
    var cols = [['account', 'Account'], ['party', 'Party'], ['dr_minor', 'Debit', MONEY], ['cr_minor', 'Credit', MONEY]];
    ctx.mountList($('bd_list'), {
      key: 'books-grant-entry',
      csv: false,
      fill: false /* the sheet fits its lines: no empty band before the history */,
      tools: { bar: longEntry(entry) } /* a short entry has no search, view or column tools */,
      defaultCols: cols.map(function (c) { return c[0]; }),
      rows: function () { return rows; },
      id: function (row) { return row._n; },
      rowTid: function (row) { return 'bd-jl-' + row._n; },
      columns: cols.map(function (c, i) {
        return {
          key: c[0], label: words(c[1]), prio: i === 0 || c[2] ? 1 : 2, w: c[2] ? 120 : 200,
          cell: function (row) { return c[2] === MONEY ? (Number(row[c[0]]) ? root.CBBooksActing.figure(row[c[0]], shown) : '') : row[c[0]] == null || row[c[0]] === '' ? '—' : String(row[c[0]]); },
          value: function (row) { return row[c[0]] == null ? '' : String(row[c[0]]); }
        };
      }),
      search: function (row) { return row.account + ' ' + row.party; },
      onOpen: function (row) { openLedger(ctx, { code: row.code, name: row.name }); },
      empty: { title: words('Nothing to show here'), body: words('This entry has no lines.') }
    });
  }
  root.CBBooksGrantDrill = { openLedger: openLedger, openEntry: openEntry };
})(typeof window !== 'undefined' ? window : globalThis);
