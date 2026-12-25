/* app/books-bs-form.js — the Balance sheet's new form (the owner, 25 Dec 2026), drawn only when bookForm('bs') is on for this device
 * OWNS      the three figures on top · the table with real dates as column heads, one earlier day beside (a month ago, or a year ago) and Change and % shown at once · which earlier day is beside
 * CALLED BY accounts.html loads it after cap-books.js; it wraps bkBsChart, which bkBS calls after today's page is drawn (off or this file missing = today's page)
 * FLOW      the server's balance-sheet reply ──▶ its own figures; the change against last year is the server's, the change against a month ago goes through CBMoney ──▶ the cards and the table
 * Nothing is read, posted or kept. .bk-scroll stays where it was: a direct child of #bk_body.
 * CARD      14-accounting/books
 * ID        BKS033
 * OWNER     cb-accounting
 * RISK      ui (screen form only)
 */
'use strict';
(function (root) {
  var form = { beside: 'month', reply: null, body: null };

  /** the earlier day picked, when the server read it and the books had begun; null otherwise */
  function earlierDay(reply) {
    var picked = (reply.compare || {})[form.beside];
    return picked && !picked.before_books ? picked : null;
  }
  /** now − was through the money unit; null when either is not there */
  function changeMinor(now, was, currency) {
    return now == null || was == null ? null : root.CBMoney.diffMinor(now, was, currency);
  }
  /** the change as basis points of |was| (the server's own rule, books-report-period changeOf); null when there is nothing to divide by */
  function changeBp(minor, was, currency) {
    if (minor == null || !Number(was)) return null;
    return root.CBMoney.timesMoney({ amount_minor: minor, currency: currency }, 10000 / Math.abs(Number(was))).amount_minor;
  }
  /** the server's change and percent beside the chosen day, or null (an older answer carries only last year's) */
  function servedChange(served) {
    var head = form.beside === 'year' ? '' : 'month_';
    return served && served[head + 'change_minor'] != null ? { minor: served[head + 'change_minor'], bp: served[head + 'change_bp'] } : null;
  }
  /** the same ledger's row on another side of the sheet, or null */
  function twinOf(line, reply) {
    return ['assets', 'liabilities', 'equity'].filter(function (side) { return (reply[side] || []).indexOf(line) < 0; })
      .map(function (side) { var twin = (reply[side] || []).filter(function (other) { return line.code && other.code === line.code; })[0]; return twin ? { side: side, row: twin } : null; }).filter(Boolean)[0] || null;
  }
  /** "a month ago", "a year ago" or both, for the earlier days that hold a figure on the other side */
  function whenWords(days) {
    if (days.length > 1) return 'a month and a year ago';
    return days[0] === 'year' ? 'a year ago' : 'a month ago';
  }
  /** this row holds a figure today and the ledger stood on the other side on these days */
  function stoodThere(line, held, days) {
    var owed = held.side === 'liabilities', when = whenWords(days);
    if (line.role !== 'bank') return 'Under ' + held.side + ' ' + when;
    return owed ? 'Overdrawn ' + when + ', see liabilities' : 'In credit ' + when + ', see assets';
  }
  /** this row is nil today because the ledger stands on the other side now */
  function standsThere(line, held) {
    if (line.role !== 'bank') return 'Under ' + held.side + ' today';
    return held.side === 'liabilities' ? 'Overdrawn today, see liabilities' : 'In credit today, see assets';
  }
  /** the words for a ledger that stands on two sides of the sheet (ACC-562): the same name on both, and each row says where the other stands, naming the day or days of the columns shown that hold the figure; '' for every other ledger */
  function sideNote(line, reply, periods) {
    var held = twinOf(line, reply);
    if (!held) return '';
    var holds = function (row) { return periods.filter(function (period) { return row['prior_' + period + '_minor']; }); };
    var said = '';
    if (line.amount_minor && holds(held.row).length) said = stoodThere(line, held, holds(held.row));
    else if (!line.amount_minor && held.row.amount_minor && holds(line).length) said = standsThere(line, held);
    return said ? '<span class="bk-note" data-testid="st-otherside">' + root.esc(root.tx(said)) + '</span>' : '';
  }
  /** a row listed only for the other earlier day (nil today and nil in the column beside) has nothing to say here */
  function saysSomething(line, reply) {
    return !!line.amount_minor || !!wasOfLine(reply, line) || !(line.prior_month_minor || line.prior_year_minor) || !earlierDay(reply);
  }
  /** one row's four figure cells: this day, the earlier day, change, % (the server's change and percent where it sends them: a ledger or a total) */
  function figureCells(now, was, served, currency, testId) {
    var first = { v: root.bkFig(now, currency), tid: testId };
    if (was === undefined) return [first];
    var mine = servedChange(served);
    var minor = mine ? mine.minor : changeMinor(now, was, currency);
    var bp = mine ? mine.bp : changeBp(minor, was, currency);
    return [first, { v: root.bkFig(was, currency) }, { v: root.bkFig(minor, currency), wide: true }, { v: root.bkChangePct(bp, undefined, was, currency), wide: true }];
  }
  /** a ledger's figure on the earlier day beside (undefined: no earlier column) */
  function wasOfLine(reply, line) {
    if (!earlierDay(reply)) return undefined;
    return form.beside === 'year' ? line.prior_year_minor : line.prior_month_minor;
  }
  /** the line's name; the year's result is said Profit, Loss or Profit (loss) by the page's one helper, from the figures SHOWN. No dates: the column heads say the day */
  function nameOf(line, reply) {
    if (line.role !== 'profit_to_date') return line.name;
    var was = wasOfLine(reply, line);
    var said = [line.amount_minor].concat(was == null ? [] : [was]).map(function (minor) { return root.bkProfitWord(minor); });
    var word = said.every(function (one) { return one === said[0]; }) ? said[0] : root.tx('Profit (loss)');
    return String(line.name).replace(/^Profit(?= for )/, word);
  }
  /** one ledger's row: its drill, its net-of note, its figures */
  function lineRow(line, reply, currency) {
    var tx = root.tx, esc = root.esc;
    var pair = line.net_of && line.net_of.length === 2 ? line.net_of : null;
    var note = pair ? '<span class="bk-note" data-testid="st-netof">' + esc(tx('net of') + ' ' + pair[0].name + ' ' + tx('less') + ' ' + pair[1].name) + '</span>' : '';
    note += sideNote(line, reply, [form.beside]);
    var label = line.code ? root.bkDrillLink(line.code, line.name, 'bs', reply.fy_from, reply.asOf, 'bs', tx('Balance sheet'), pair) : esc(nameOf(line, reply));
    return root.bkStRow('', '<span class="bk-ind">' + label + note + '</span>', figureCells(line.amount_minor, wasOfLine(reply, line), line, currency));
  }
  /** a total row: the server's total on each day */
  function totalRow(label, reply, side, currency, testId) {
    var earlier = earlierDay(reply);
    var was = earlier ? earlier['total_' + side + '_minor'] : undefined, moved = earlier && earlier['total_' + side + '_change_minor'];
    var served = moved == null ? null : { change_minor: moved, change_bp: earlier['total_' + side + '_change_bp'], month_change_minor: moved, month_change_bp: earlier['total_' + side + '_change_bp'] };
    return root.bkStRow('bk-tot', root.esc(label), figureCells(reply['total_' + side + '_minor'], was, served, currency, testId));
  }
  /** a group's own total as the server carries it, on both days (today's subtotals stay) */
  function headTotalRow(head, reply, currency) {
    var was = wasOfLine(reply, head);
    return root.bkStRow('bk-sub', root.esc(root.tx('Total') + ' ' + head.name), figureCells(head.amount_minor, was === undefined ? undefined : was, null, currency));
  }
  /** one side: its heading, its ledgers under the server's heads (a head said once when it only repeats), their totals, its total */
  function sideRows(title, side, reply, currency) {
    var lines = (reply[side.list] || []).filter(function (line) { return saysSomething(line, reply); }), heads = (reply.groups || {})[side.list] || [], columns = earlierDay(reply) ? 5 : 2;
    var across = function (cls, text) { return '<tr class="' + cls + '"><td colspan="' + columns + '">' + root.esc(text) + '</td></tr>'; };
    var listed = heads.map(function (head) { return head.code; });
    var out = across('bk-sec', title);
    heads.forEach(function (head) {
      var mine = lines.filter(function (line) { return (line.group ? line.group.code : null) === head.code; });
      var same = !head.name || String(head.name).toLowerCase() === String(title).toLowerCase() || (mine.length === 1 && String(mine[0].code) === String(head.code));
      if (!same) out += across('bk-grp', head.name);
      out += mine.map(function (line) { return lineRow(line, reply, currency); }).join('');
      if (!same) out += headTotalRow(head, reply, currency);
    });
    out += lines.filter(function (line) { return listed.indexOf(line.group ? line.group.code : null) < 0; }).map(function (line) { return lineRow(line, reply, currency); }).join('');
    return out + totalRow(root.tx('Total') + ' ' + title.toLowerCase(), reply, side.total, currency, side.testId);
  }
  /** the column heads: real dates */
  function headRow(reply) {
    var esc = root.esc, tx = root.tx, earlier = earlierDay(reply);
    var number = function (text, wide) { return '<th class="num' + (wide ? ' bk-wide' : '') + '">' + esc(text) + '</th>'; };
    return '<thead><tr><th>' + esc(tx('Ledger')) + '</th>' + number(root.bkDate(root.bkBsShownDay(reply))) +
      (earlier ? number(root.bkDate(earlier.as_at)) + number(tx('Change'), true) + number('%', true) : '') + '</tr></thead>';
  }
  /** the table's inside: head, the three sides, total liabilities and equity */
  function tableHTML(reply) {
    var currency = reply.currency, tx = root.tx;
    return headRow(reply) + '<tbody>' +
      sideRows(tx('Assets'), { list: 'assets', total: 'assets', testId: 'bs-total-assets' }, reply, currency) +
      sideRows(tx('Liabilities'), { list: 'liabilities', total: 'liabilities', testId: 'bs-total-liabilities' }, reply, currency) +
      sideRows(tx('Equity'), { list: 'equity', total: 'equity', testId: 'bs-total-equity' }, reply, currency) +
      totalRow(tx('Total liabilities and equity'), reply, 'liab_equity', currency, 'bs-total-le') + '</tbody>';
  }
  /** "A$x less than a month ago" from the server's net assets on both days; '' when there is no earlier day */
  function movedWords(reply) {
    var earlier = earlierDay(reply), picked = (reply.compare || {})[form.beside];
    var ago = root.tx(form.beside === 'year' ? 'a year ago' : 'a month ago');
    if (!earlier) return ago + ': ' + root.tx(picked && picked.before_books ? 'before your books' : 'could not be read');
    var minor = changeMinor(reply.net_assets_minor, earlier.net_assets_minor, reply.currency);
    if (minor == null) return ago + ': ' + root.tx('could not be read');
    if (!minor) return root.tx('The same as') + ' ' + ago;
    return root.bkMoney(Math.abs(minor), reply.currency) + ' ' + root.tx(minor < 0 ? 'less than' : 'more than') + ' ' + ago;
  }
  /** the three figures on top, without colour */
  function cardsHTML(reply) {
    var esc = root.esc, tx = root.tx;
    var card = function (testId, label, minor, under) {
      return '<div class="bsf-card" data-testid="' + testId + '"><span>' + esc(label) + '</span><b>' + esc(root.bkMoney(minor, reply.currency)) + '</b>' + (under ? '<small>' + esc(under) + '</small>' : '') + '</div>';
    };
    var fault = !root.bkBsBalanced(reply) ? '⚠ does not balance' : reply.net_assets_ok === false ? '⚠ Net assets do not agree with equity' : '';
    return '<div class="bsf-cards" data-testid="bs-cards">' + card('bs-owns', tx('What the business owns'), reply.total_assets_minor) +
      card('bs-owes', tx('What it owes'), reply.total_liabilities_minor) + card('bsf-net', tx('Net assets'), reply.net_assets_minor, movedWords(reply)) +
      (fault ? '<p class="bsf-bad" data-testid="bsf-unbalanced">' + esc(tx(fault)) + '</p>' : '') + '</div>';
  }
  /** which earlier day is beside: the choice, in the place of "Compare dates" */
  function besideHTML() {
    var esc = root.esc, tx = root.tx;
    var option = function (value, label) { return '<option value="' + value + '"' + (form.beside === value ? ' selected' : '') + '>' + esc(tx(label)) + '</option>'; };
    return '<select data-cbsid="CMP041-S01"' + root.bkMountAttribute('CMP041') + ' class="inp sm" data-testid="bs-beside" aria-label="' + esc(tx('Beside')) + '">' +
      option('month', 'Beside: a month ago') + option('year', 'Beside: a year ago') + '</select>';
  }
  var STYLE = '.bsf-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:8px 0}.bsf-card{border:1px solid var(--line);border-radius:10px;padding:10px 14px;display:flex;flex-direction:column;gap:4px}' +
    '.bsf-card span,.bsf-card small{color:var(--grey)}.bsf-card b{font-size:1.3em}.bsf-bad{grid-column:1/-1;margin:0;color:var(--warn-2)}@media(max-width:620px){[data-testid=bs-table] .bk-wide{display:none}}';
  /** the cards and the table, from the reply kept; the choice box is not touched */
  function draw(body, reply) {
    var table = body.querySelector('[data-testid=bs-table]');
    if (!table) return;
    ['.bsf-cards', '.bsf-style'].forEach(function (selector) { var old = body.querySelector(selector); if (old) old.remove(); });
    table.closest('.bk-scroll').insertAdjacentHTML('beforebegin', '<style class="bsf-style">' + STYLE + '</style>' + cardsHTML(reply));
    table.className = 'bk-st';
    table.innerHTML = tableHTML(reply);
  }
  /** the choice box, built ONCE on the page's own draw (the common head may lift the bar, box and all, out of the body afterwards): a change redraws from the same reply */
  function mountChoice(body) {
    var old = body.querySelector('[data-testid=bs-compare]');
    if (old) old.outerHTML = besideHTML();
    else body.querySelector('.bsf-cards').insertAdjacentHTML('beforebegin', besideHTML()); /* today's page draws no choice here: ours stands above the cards */
    body.querySelector('[data-testid=bs-beside]').onchange = function () { form.beside = this.value === 'year' ? 'year' : 'month'; draw(form.body, form.reply); };
  }
  /** draws the form over today's Balance sheet, from the same reply */
  function paint(body, reply) {
    if (typeof root.bookForm !== 'function' || !root.bookForm('bs')) return;
    if (!body.querySelector('[data-testid=bs-table]')) return;
    form.reply = reply;
    form.body = body;
    var note = body.querySelector('[data-testid=bs-over-note]');
    if (note) note.remove();
    var amber = body.querySelector('[data-testid=bs-net]'); /* kept, not shown: the common head reads its figure */
    if (amber) amber.style.display = 'none';
    var said = body.querySelector('[data-testid=bs-range]'); /* the column heads say the days; the bar's own words for them are kept for the common head, not shown */
    if (said) said.style.display = 'none';
    draw(body, reply);
    mountChoice(body);
  }
  /* the seam: today's page calls bkBsChart(body, reply) once it is drawn; the form draws over it then. No edit to cap-books.js, and with the part off paint() does nothing */
  var chart = root.bkBsChart, drawn = null;
  if (chart) root.bkBsChart = function (body, reply) { drawn = reply; chart(body, reply); paint(body, reply); };
  /* the reply of the last draw, part bs on or off, for whoever needs its day and currency (the paper form). One client's reply is never handed to another's books */
  if (root.CBBooksActing) root.CBBooksActing.onClear(function () { drawn = null; });
  root.cbBsForm = { paint: paint, tableHTML: tableHTML, cardsHTML: cardsHTML, beside: function (which) { form.beside = which; }, lastReply: function () { return drawn; },
    /* the old form (cap-books bkBsSide) shows both earlier columns and says the same words as this one */
    sideNote: function (line, reply) { return sideNote(line, reply, ['month', 'year']); } };
})(typeof window !== 'undefined' ? window : globalThis);
