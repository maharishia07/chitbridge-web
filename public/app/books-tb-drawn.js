/* books-tb-drawn.js — the trial balance as drawn (29 Dec, ACCEPTED-look-1229): the day, Compare and Download; Debit and Credit large;
 * one line per ledger with its number in front. With periods side by side the Debit and Credit columns are left out: the newest period says
 * the same with Dr and Cr, and the large figures stay above. The page as it was is one pick away (View > Older view).
 * ID        BKS039
 * OWNER     cb-reports
 * RISK      money (display only: GET /trial-balance's own figures; nothing is added up here)
 * CARD      14-accounting/books
 * OWNS      the drawn trial balance: what it asks, its columns, its lines
 * CALLED BY books-view-door.js (registered as the page 'tb')
 * FLOW      the day or CBCompare.query → GET /trial-balance → CBDrawn.paint → each bank account's sign-off note on its own line
 */
(function (root) {
  'use strict';

  function comparing() {
    return !!(root.CBCompare && root.CBCompare.on() && root.CBCompare.active('tb'));
  }

  /** the day's box: today and each month end */
  function dayMenu(asOf) {
    return { key: 'day', label: root.bkTbDayWords(asOf), value: asOf, bare: true, plain: true, testid: 'tbd-day', options: root.bkTbDays(asOf).map(function (day) { return [day, root.bkTbDayWords(day)]; }) };
  }

  function menus(page, viewMenu) {
    var row = page.compared ? [] : [dayMenu(page.asOf)];
    if (root.CBCompare && root.CBCompare.on()) row = row.concat(root.CBCompare.menus('tb'));
    return row.concat([viewMenu, root.CBDrawn.downloadMenu()]);
  }

  function pick(key, value) {
    if (key === 'view-door') return root.CBViewDoor.pick('tb', value);
    if (key === 'get') return root.CBDrawn.download('tb', value);
    if (key === 'day') return root.bkTbSet('day', value);
    if (root.CBCompare.choose('tb', key, value)) root.bkTab('tb');
  }

  /** a balance on its side, in a row */
  function side(minor, currency) {
    if (minor === null || minor === undefined) return '—';
    var words = minor > 0 ? ' Dr' : minor < 0 ? ' Cr' : ''; /* sum-ok: only the sign of the server's figure picks the side */
    return root.CBDrawn.figure(Math.abs(minor), currency) + words;
  }

  /** a change stands only against a period on screen, and never on the period still running */
  function changed(day, shown) {
    return shown > 0 && !day.partial;
  }

  /** the periods in the order picked, each with its change beside it */
  function ordered(page, cell) {
    return root.CBCompare.arrange(page.series.map(cell)).join('');
  }

  function headHTML(page) {
    var num = function (words) { return '<th class="num">' + root.esc(words) + '</th>'; };
    var columns = !page.compared ? num(root.tx('Debit')) + num(root.tx('Credit')) : ordered(page, function (day, shown) {
      return num(root.bkTbPeriodHead(day)) + (changed(day, shown) ? root.CBCompare.changeHead() : '');
    });
    return '<thead><tr><th>' + root.esc(root.tx('Ledger')) + '</th>' + columns + '</tr></thead>';
  }

  function periodCells(page, row) {
    var months = row.months_minor || [];
    return ordered(page, function (day, shown) {
      var at = page.from + shown;
      var cell = '<td class="num">' + side(months[at], page.currency) + '</td>';
      if (!changed(day, shown)) return cell;
      var change = root.CBTbChange.column(row, at), good = (row.columns_rise_good || [])[at];
      return cell + root.CBCompare.changeCell(change.change_minor, change.change_bp, page.currency, good ? good < 0 : null, day.change_why, change.side, months[at], true); /* sum-ok: only the sign says whether a rise costs */
    });
  }

  function dayCells(page, row) {
    var one = function (minor) { return '<td class="num">' + (minor ? root.CBDrawn.figure(minor, page.currency) : '') + '</td>'; };
    return one(row.dr_minor) + one(row.cr_minor);
  }

  function rowHTML(page, row) {
    var from = page.reply.fy_from || root.bkFyFrom();
    var name = root.bkDrillLink(row.code, row.name, 'tb', from, page.asOf, 'tb', root.tx('Trial balance'), null, false, row.dr_minor);
    return '<tr><td data-code="' + root.esc(row.code) + '">' + name + '<span class="bkd-note"></span></td>' + (page.compared ? periodCells(page, row) : dayCells(page, row)) + '</tr>';
  }

  /** the server's two totals under the day's columns; periods side by side have no totals from the server, the large figures say today's */
  function totalHTML(page) {
    if (page.compared) return '';
    var cell = function (testid, minor) { return '<td class="num" data-testid="' + testid + '">' + root.CBDrawn.figure(minor, page.currency) + '</td>'; };
    return '<tr class="bk-tot"><td>' + root.esc(root.tx('Total')) + '</td>' + cell('tb-dr', page.reply.total_dr_minor) + cell('tb-cr', page.reply.total_cr_minor) + '</tr>';
  }

  function figuresHTML(page) {
    var shownOf = function (minor) { return root.bkMoney(minor, page.currency); };
    var agrees = !!page.reply.balanced; /* the server's own verdict */
    return root.CBDrawn.figures([
      { key: 'debit', words: root.tx('Debit'), shown: shownOf(page.reply.total_dr_minor) },
      { key: 'credit', words: root.tx('Credit'), shown: shownOf(page.reply.total_cr_minor) },
      { key: 'balanced', words: root.tx(agrees ? 'debit = credit' : 'difference'), shown: root.tx(agrees ? '✓ balances' : '⚠ does not balance'), tone: '' }
    ], root.txf('As at {d}', { d: root.bkDate(root.bkShownAsAt(page.reply) || page.asOf) }));
  }

  /** signed off and no difference to show: nothing for the person to do */
  function quietlySigned(line) {
    if (line.state === 'earlier') return line.status !== 'not_reconciled' && !line.moved_minor;
    return line.state === 'reconciled' && !line.apart_minor && !line.moved_minor && !(line.open_lines > 0) && !line.evidence_words;
  }
  /** one quiet line under the account, itself the press: to the trial balance at the signed day, else to the account's bank page */
  function signedLine(line, options) {
    var earlier = line.state === 'earlier';
    var press = earlier ? 'data-testid="bv-tb-bank-at-' + root.esc(line.account_id) + '" data-day="' + root.esc(line.period_to) + '"'
      : 'data-testid="bv-tb-bank-open-' + root.esc(line.account_id) + '" data-account="' + root.esc(line.account_id) + '"';
    return '<span data-testid="bv-tb-bank-' + root.esc(line.account_id) + '" data-state="' + root.esc(line.state) + '"><button data-cbsid="' + root.esc(earlier ? options.codes.at : options.codes.open) + '" type="button" class="bkd-signed" ' + press + '>' + root.esc(root.txf('Signed off to {d}', { d: options.day(line.signed_to || line.period_to) })) + '</button></span>';
  }

  /** an account never signed off gets the short tag (a press goes to the bank's sign-off); signed with nothing to show, the quiet line; any other state is the one helper's note */
  function bankTag(line, options) {
    if (quietlySigned(line)) return signedLine(line, options);
    if (line.state !== 'never' || !options.canSign) return root.CBBankTbLine.html([line], options);
    return ' <button type="button" class="bkd-tag" data-cbsid="BKS004-B02" data-testid="bv-tb-bank-open-' + root.esc(line.account_id) + '" data-account="' + root.esc(line.account_id) + '">' + root.esc(root.tx('Not signed off yet')) + '</button>';
  }

  function placeBank(body, page) {
    if (!root.CBBankTbLine || !page.reply.bank) return;
    var options = root.bkTbBankOptions(page.reply, page.asOf), lines = page.reply.bank.filter(Boolean);
    lines.forEach(function (line) {
      var cell = body.querySelector('td[data-code="' + line.code + '"] .bkd-note');
      if (cell) cell.insertAdjacentHTML('beforeend', bankTag(line, options));
    });
    root.CBBankTbLine.wire(body, page.reply.bank, options);
  }

  function draw(body, page, viewMenu) {
    root.CBDrawn.paint(body, {
      testid: 'tbd', area: 'bank', title: root.tx('Trial balance'), menus: menus(page, viewMenu), pick: pick, figures: figuresHTML(page),
      table: headHTML(page) + '<tbody>' + (page.reply.rows || []).map(function (row) { return rowHTML(page, row); }).join('') + totalHTML(page) + '</tbody>',
      after: page.compared ? root.bkTbPeriodNotes(page.reply, page.reply.compare) : ''
    });
    placeBank(body, page);
  }

  /** what the read asks and what the page holds once it has answered */
  /** what the trial balance is asked for: the day, and the comparison when one is chosen (it takes the day as asOf) */
  function tbAsked(compared) {
    var asOf = compared ? root.CBCompare.query('tb').last || root.bkToday() : root.bkTbDay();
    var asked = compared ? root.CBCompare.query('tb') : { compare: 'none' };
    delete asked.last;
    return { asOf: asOf, query: Object.assign({ asOf: asOf }, asked) };
  }
  /** the compared periods that have books, and the pager told what was seen */
  function tbColumns(all) {
    var from = root.CBCompare.leading(all);
    root.CBCompare.seen('tb', all.map(function (day) { return { from: day.from, to: day.as_at, before_books: day.before_books }; }), root.CBCompare.by('tb'));
    return { from: from, series: all.slice(from) };
  }
  async function read() {
    var compared = comparing();
    var day = tbAsked(compared);
    var reply = await root.api('booksTB', { query: day.query });
    var periods = compared && reply.compare && reply.compare.how === 'periods';
    var columns = periods ? tbColumns(reply.series || []) : { from: 0, series: [] };
    return { reply: reply, asOf: day.asOf, currency: reply.currency, compared: periods, from: columns.from, series: columns.series };
  }

  async function paint(body, viewMenu) {
    try {
      await root.bkTbLineLoaded(); /* the CSV and the period words live in the trial balance line's file */
      var page = await read();
      if (root.BK.tab !== 'tb') return;
      root.BK.tbLast = page.reply;
      root.BK.tbDayShown = page.asOf;
      draw(body, page, viewMenu);
    } catch (failure) {
      body.innerHTML = root.bkRefused(failure, 'Trial balance');
    }
  }

  root.CBViewDoor.register('tb', paint);
})(typeof window !== 'undefined' ? window : globalThis);
