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
  /** for a group's subtotal, which the server sends no change for: basis points of |was| (books-report-period changeOf); null from nil, and across nil (a profit that became a loss) */
  function changeBp(minor, now, was, currency) {
    if (minor == null || !Number(was) || Math.sign(now) * Math.sign(was) < 0) return null;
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
  /* one word list for both directions: what a bank is on the side its other row stands, and the section's own name */
  var BANK_ON = { assets: 'In credit', liabilities: 'Overdrawn' };
  var SECTION = { assets: 'Assets', liabilities: 'Liabilities', equity: 'Equity' };
  /** a bank by its role on either row: bank, or bank_od where it is overdrawn (a second bank has no role until it is) */
  function isBank(line, held) {
    return [line.role, held.row.role].some(function (role) { return role === 'bank' || role === 'bank_od'; }) && !!BANK_ON[held.side];
  }
  /** this row holds a figure today and the ledger stood on the other side on these days */
  function stoodThere(line, held, days) {
    var when = whenWords(days);
    return isBank(line, held) ? BANK_ON[held.side] + ' ' + when + ', see ' + SECTION[held.side] : 'Under ' + SECTION[held.side] + ' ' + when;
  }
  /** this row is nil today because the ledger stands on the other side now (its opened entries end with that balance) */
  function standsThere(line, held) {
    return isBank(line, held) ? BANK_ON[held.side] + ' now, see ' + SECTION[held.side] : 'Now under ' + SECTION[held.side];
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
  /** a row or a head that is nil in every column SHOWN is left out: today, and the day beside when there is one */
  function saysSomething(line, reply) {
    return !!line.amount_minor || !!wasOfLine(reply, line);
  }
  /** today's page (cap-books bkBsSide) has three day columns, which the width and "This date only" hide: a row carries which of its days are nil, the style leaves it out */
  function nilEverywhere(line) {
    return !line.amount_minor && !line.prior_month_minor && !line.prior_year_minor;
  }
  /** the row's classes: its side of the sheet (the same ledger may stand on two) and its nil days */
  function rowClass(line, side) {
    return ['bk-side-' + side, line.amount_minor ? '' : 'bk-nil-now', line.prior_month_minor ? '' : 'bk-nil-month', line.prior_year_minor ? '' : 'bk-nil-year'].filter(Boolean).join(' ');
  }
  /** today's page: a side's ledgers and heads without what is nil on all three days, and each row's classes (totals do not move) */
  function dayRows(items, heads, testId) {
    var side = String(testId).replace('bs-total-', '');
    var shown = (items || []).filter(function (line) { return !nilEverywhere(line); });
    var listed = (heads || []).filter(function (head) {
      return !nilEverywhere(head) || shown.some(function (line) { return (line.group ? line.group.code : null) === head.code; });
    });
    return { items: shown, heads: listed, cls: function (line, change, extra) { return [change && line.change_over ? 'bk-over' : '', extra || '', rowClass(line, side)].join(' ').trim(); } };
  }
  var NIL_STYLE = '.bk-st.bk-cmp-off tr.bk-nil-now{display:none}@media(max-width:620px){.bk-st:not(.bk-cmp-on) tr.bk-nil-now.bk-nil-year{display:none}}';
  /* today's page redraws its own body: the rule that hides its nil rows stands in the head, put there once */
  if (root.document && root.document.head) root.document.head.insertAdjacentHTML('beforeend', '<style data-testid="bs-nil-style">' + NIL_STYLE + '</style>');
  /** one row's four figure cells: this day, the earlier day, change, % (the server's change and percent where it sends them: a ledger or a total) */
  function figureCells(now, was, served, currency, testId, over) {
    var first = { v: root.bkFig(now, currency), tid: testId };
    if (was === undefined) return [first];
    var mine = servedChange(served);
    var minor = mine ? mine.minor : changeMinor(now, was, currency);
    var bp = mine ? mine.bp : changeBp(minor, now, was, currency);
    return [first, { v: root.bkFig(was, currency) }, { v: root.bkChange(minor, over, currency), wide: true }, { v: root.bkChangePct(bp, true, was, currency), wide: true }]; /* the profit and loss's own change cells: a rise says +, the dot beside an over */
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
    var name = String(line.name).replace(/^Profit(?= for )/, word);
    return / for /.test(name) ? name : name + ' · ' + periodOfProfit(reply); /* "Net profit" alone does not say the profit of when */
  }
  /** from where the year's profit starts (the year, or the books' first day when later); a column of an earlier year beside it makes that "year to date" */
  function periodOfProfit(reply) {
    var books = root.bkBooksStart(), from = books && books > reply.fy_from ? books : reply.fy_from, earlier = earlierDay(reply);
    return from && !(earlier && earlier.as_at < from) ? root.tx('from') + ' ' + root.bkDate(from) : root.tx('year to date');
  }
  /** one ledger's row: its drill, its net-of note, its figures */
  function lineRow(line, reply, currency, side) {
    var tx = root.tx, esc = root.esc;
    var pair = line.net_of && line.net_of.length === 2 ? line.net_of : null;
    var note = pair ? '<span class="bk-note" data-testid="st-netof">' + esc(tx('net of') + ' ' + pair[0].name + ' ' + tx('less') + ' ' + pair[1].name) + '</span>' : '';
    note += sideNote(line, reply, [form.beside]);
    var label = line.code ? root.bkDrillLink(line.code, line.name, 'bs', reply.fy_from, reply.asOf, 'bs', tx('Balance sheet'), pair, false, line.amount_minor) : esc(nameOf(line, reply));
    var over = earlierDay(reply) && line[form.beside === 'year' ? 'change_over' : 'month_change_over'] ? ' bk-over' : '';
    return root.bkStRow('bk-side-' + side + over, '<span class="bk-ind">' + label + note + '</span>', figureCells(line.amount_minor, wasOfLine(reply, line), line, currency, undefined, !!over));
  }
  /** a total row: the server's total on each day */
  function totalRow(label, reply, side, currency, testId) {
    var earlier = earlierDay(reply);
    var was = earlier ? earlier['total_' + side + '_minor'] : undefined, moved = earlier && earlier['total_' + side + '_change_minor'];
    var served = moved == null ? null : { change_minor: moved, change_bp: earlier['total_' + side + '_change_bp'], month_change_minor: moved, month_change_bp: earlier['total_' + side + '_change_bp'] };
    return root.bkStRow('bk-tot', root.esc(label), figureCells(reply['total_' + side + '_minor'], was, served, currency, testId));
  }
  /** a group's own total as the server carries it, on both days; no percent where one of its ledgers stands on two sides (the balance moved across) */
  function headTotalRow(head, reply, currency, crossed) {
    var was = wasOfLine(reply, head);
    var none = crossed && was !== undefined ? { minor: changeMinor(head.amount_minor, was, currency), bp: null } : null;
    var served = none ? { change_minor: none.minor, change_bp: null, month_change_minor: none.minor, month_change_bp: null } : null;
    return root.bkStRow('bk-sub', root.esc(root.tx('Total') + ' ' + head.name), figureCells(head.amount_minor, was, served, currency));
  }
  /** one side: its heading, its ledgers under the server's heads (a head said once when it only repeats), their totals, its total */
  function sideRows(title, side, reply, currency) {
    var lines = (reply[side.list] || []).filter(function (line) { return saysSomething(line, reply); }), heads = (reply.groups || {})[side.list] || [], columns = earlierDay(reply) ? 5 : 2;
    var across = function (cls, text) { return '<tr class="' + cls + ' bk-side-' + side.list + '"><td colspan="' + columns + '">' + root.esc(text) + '</td></tr>'; };
    var listed = heads.map(function (head) { return head.code; });
    var out = across('bk-sec', title);
    heads.forEach(function (head) {
      var mine = lines.filter(function (line) { return (line.group ? line.group.code : null) === head.code; });
      if (!mine.length && !saysSomething(head, reply)) return;
      var same = !head.name || String(head.name).toLowerCase() === String(title).toLowerCase() || (mine.length === 1 && String(mine[0].code) === String(head.code));
      if (!same) out += across('bk-grp', head.name);
      out += mine.map(function (line) { return lineRow(line, reply, currency, side.list); }).join('');
      if (!same) out += headTotalRow(head, reply, currency, mine.some(function (line) { return !!twinOf(line, reply); })).replace('class="bk-sub', 'class="bk-sub bk-side-' + side.list);
    });
    out += lines.filter(function (line) { return listed.indexOf(line.group ? line.group.code : null) < 0; }).map(function (line) { return lineRow(line, reply, currency, side.list); }).join('');
    return out + totalRow(root.tx('Total') + ' ' + title.toLowerCase(), reply, side.total, currency, side.testId).replace('class="bk-tot', 'class="bk-tot bk-side-' + side.list);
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
  /** the change in net assets: the server's own, else worked from its two net asset figures */
  function movedMinor(reply, earlier) {
    return earlier.net_assets_change_minor != null ? earlier.net_assets_change_minor : changeMinor(reply.net_assets_minor, earlier.net_assets_minor, reply.currency);
  }
  /** "A$x less than a month ago" from the server's net assets on both days; '' when there is no earlier day */
  function movedWords(reply) {
    var earlier = earlierDay(reply), picked = (reply.compare || {})[form.beside];
    var ago = root.tx(form.beside === 'year' ? 'a year ago' : 'a month ago');
    if (form.beside === 'none') return ''; /* no comparison chosen: nothing to say under Net assets */
    if (!earlier) return ago + ': ' + root.tx(picked && picked.before_books ? 'before your books' : 'could not be read');
    var minor = movedMinor(reply, earlier);
    if (minor == null) return ago + ': ' + root.tx('could not be read');
    if (!minor) return root.tx('The same as') + ' ' + ago;
    return root.bkMoney(Math.abs(minor), reply.currency) + ' ' + root.tx(minor < 0 ? 'less than' : 'more than') + ' ' + ago;
  }
  /** the three figures on top, without colour */
  function cardsHTML(reply) {
    var esc = root.esc, tx = root.tx;
    var earlier = earlierDay(reply), compared = !!earlier && form.beside !== 'none' && movedMinor(reply, earlier) != null; /* a real comparison, not words about a failed or missing day */
    var card = function (testId, label, minor, under) {
      return '<div class="bsf-card" data-testid="' + testId + '"><span>' + esc(label) + '</span><b>' + esc(root.bkMoney(minor, reply.currency)) + '</b>' + (under ? '<small' + (compared ? ' class="bsf-was"' : '') + '>' + esc(under) + '</small>' : '') + '</div>';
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
    if (note && !root.CBBsPage) note.remove(); /* the one-row page keeps the sentence that says what the highlight means */
    var amber = body.querySelector('[data-testid=bs-net]'); /* kept, not shown: the common head reads its figure */
    if (amber) amber.style.display = 'none';
    var said = body.querySelector('[data-testid=bs-range]'); /* the column heads say the days; the bar's own words for them are kept for the common head, not shown */
    if (said) said.style.display = 'none';
    draw(body, reply);
    mountChoice(body);
    if (root.CBBsPage) root.CBBsPage.draw(body, reply); /* books-bs-page.js: the one row, the months, the chart */
  }
  /* the seam: today's page calls bkBsChart(body, reply) once it is drawn; the form draws over it then. No edit to cap-books.js, and with the part off paint() does nothing */
  var chart = root.bkBsChart, drawn = null;
  if (chart) root.bkBsChart = function (body, reply) { drawn = reply; chart(body, reply); paint(body, reply); };
  /* the reply of the last draw, part bs on or off, for whoever needs its day and currency (the paper form). One client's reply is never handed to another's books */
  if (root.CBBooksActing) root.CBBooksActing.onClear(function () { drawn = null; });
  root.cbBsForm = { dayRows: dayRows, nilEverywhere: nilEverywhere, rowClass: rowClass, paint: paint, tableHTML: tableHTML, cardsHTML: cardsHTML, beside: function (which) { form.beside = which; }, besideNow: function () { return form.beside; }, lastReply: function () { return drawn; },
    /* the old form (cap-books bkBsSide) shows both earlier columns and says the same words as this one */
    sideNote: function (line, reply) { return sideNote(line, reply, ['month', 'year']); } };
})(typeof window !== 'undefined' ? window : globalThis);
