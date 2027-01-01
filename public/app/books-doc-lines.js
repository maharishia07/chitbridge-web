/* app/books-doc-lines.js — THE LINES AND THE SERVER'S ANSWER on the one invoice / bill form (books-doc.js): the typed lines as a small table, and under it what the server says they come to.
 * OWNS      CBDocLines: the rows (Item · Qty · Price · tax % · Amount), "Add a line" and remove, the typed lines as the api takes them, the preview round trip (POST /api/books/preview) and what it paints:
 *           each line's Amount, the total with tax, the journal, the server's warnings; and the one sentence of what is still missing
 * CALLED BY app/books-doc.js (bodyHTML · bodyOf · save) · loaded by app/books-start.js beside it
 * FLOW      a box changes → a short pause → everything answered? → booksPreview with the SAME body Save sends → paint; else "Still needed: ..."
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ THE PAGE ADDS AND MULTIPLIES NOTHING: every Amount, the total and the journal are the server's figures; a figure not yet answered for what is typed is not shown.
 */
'use strict';
var CBDocLines = (function () {
  var host = null; /* { held, value, bodyOf, kind } of the open form */
  var asked = 0, timer = null, queue = Promise.resolve();

  /** the ids of one line: the first line keeps the short form's own ids (bd_what · bd_amount · bd_tax) */
  function id(part, index) { return 'bd_' + part + (index ? '_' + index : ''); }
  /** a box of the open form, by its id */
  function node(nodeId) { return document.getElementById(nodeId); }
  /** one line: the item, how many, the price, its tax, the server's amount, and take it out */
  function rowHTML(held, index, start) {
    var kept = (held.kept || [])[index] || {};
    var pick = function (part, otherwise) { return kept[part] !== undefined ? kept[part] : otherwise; };
    var taxed = held.taxes.length
      ? ui.select({ mount: 'ACC002-U07', key: 'l' + index, id: id('tax', index), testid: id('tax', index), label: held.taxWords, bare: true, value: pick('tax', start.rate), options: held.taxes })
      : '<span></span>';
    return '<div class="bd-line' + (held.count > 1 ? '' : ' bd-only') + '" data-testid="doc-line-' + index + '">' +
      '<div class="bd-item">' + ui.field({ mount: 'ACC002-U09', key: 'l' + index, kind: 'text', id: id('what', index), label: 'Item', value: pick('what', index ? '' : start.name), placeholder: tx('Item') }) + '</div>' +
      '<div class="bd-qty">' + ui.field({ mount: 'ACC002-U21', key: 'l' + index, kind: 'number', id: id('qty', index), label: 'Qty', value: pick('qty', '1') }) + '</div>' +
      '<div class="bd-price"><span class="bd-cur" aria-hidden="true">' + esc(currencySign()) + '</span>' + ui.field({ mount: 'ACC002-U26', key: 'l' + index, kind: 'number', id: id('amount', index), testid: index ? 'doc-amount-' + index : 'doc-amount', label: 'Price', value: pick('amount', '') }) + '</div>' +
      '<div class="bd-tax"><label class="cbf-l bd-lab" aria-hidden="true">' + esc(held.taxes.length ? held.taxWords : '') + '</label>' + taxed + '</div>' +
      '<output class="bd-sum" id="' + id('sum', index) + '" data-label="' + esc(tx('Amount')) + '" data-testid="doc-sum-' + index + '"></output>' +
      '<div class="bd-x">' + (held.count > 1 ? ui.action('close', { mount: 'ACC002-U20', key: 'l' + index, testid: 'doc-line-del-' + index, onPress: function () { remove(index); } }) : '') + '</div>' +
      '</div>';
  }
  /** the ledger currency's sign as the money writer draws it: nil written, without its figures */
  function currencySign() { return String(bkMoney(0, bkCur())).replace(/[0-9.,\s]/g, ''); }
  /** every line, in the order typed */
  function rowsHTML(held, start) {
    var out = '';
    for (var index = 0; index < held.count; index++) out += rowHTML(held, index, start);
    return out;
  }
  /** the table: headings, the rows, Add a line */
  function html(held, start) {
    held.count = held.count || 1;
    held.start = start;
    return '<div class="bd-lines" data-testid="doc-lines"><div class="bd-line bd-heads" aria-hidden="true"><span>' + esc(tx('Item')) + '</span><span>' + esc(tx('Qty')) + '</span><span>' + esc(tx('Price')) +
      '</span><span>' + esc(held.taxes.length ? held.taxWords : '') + '</span><span class="bd-sum">' + esc(tx('Amount')) + '</span><span></span></div><div id="bd_rows">' + rowsHTML(held, start) + '</div>' +
      ui.action('command', { mount: 'ACC002-U19', label: 'Add a line', verb: 'ADD', effect: 'none', testid: 'doc-line-add', onPress: addLine }) + '</div>';
  }
  /** what is typed in the rows now, kept over a repaint */
  function typed(held, value) {
    var rows = [];
    for (var index = 0; index < (held.count || 0); index++) {
      var tax = node(id('tax', index));
      rows.push({ what: value(id('what', index)), qty: value(id('qty', index)), amount: value(id('amount', index)), tax: value(id('tax', index)), picked: !!(tax && tax.getAttribute && tax.getAttribute('data-picked') === '1') });
    }
    return rows;
  }
  /** a tax the person picked stays picked over a redraw, so a new supplier or number never moves it back */
  function marks(rows) {
    (rows || []).forEach(function (row, index) {
      var tax = row.picked && node(id('tax', index));
      if (tax && tax.setAttribute) tax.setAttribute('data-picked', '1');
    });
  }
  /** a quantity or a price as typed, to as many decimals as typed: '' when empty, NaN when it is no number */
  function numberOf(nodeId) {
    var got = ui.field.read(nodeId).value;
    return got === '' || got === undefined ? '' : Number(got);
  }
  function repaint(rows) {
    host.held.kept = rows;
    host.held.count = rows.length;
    node('bd_rows').innerHTML = rowsHTML(host.held, host.held.start);
    host.held.kept = null;
    marks(rows);
    changed();
  }
  /** one more empty line */
  function addLine() { repaint(typed(host.held, host.value).concat({ what: '', qty: '1', amount: '', tax: host.held.start.rate })); }
  function remove(index) {
    var rows = typed(host.held, host.value);
    rows.splice(index, 1);
    repaint(rows);
  }
  /** the lines as the api takes them (name · qty · unit_price · gst_rate); a quantity left empty is one */
  function linesOf(held, value, fallbackName) {
    var lines = [];
    for (var index = 0; index < (held.count || 1); index++) {
      var qty = numberOf(id('qty', index)), rate = value(id('tax', index));
      lines.push({ name: value(id('what', index)) || fallbackName, qty: qty === '' ? 1 : qty, unit_price: numberOf(id('amount', index)), gst_rate: rate === '' ? 0 : Number(rate) });
    }
    return lines;
  }
  /** the first line box still unanswered: [what it is, its id], else null. A tax left on "Pick one" is asked, never sent as none */
  function lineGap(held, value) {
    for (var index = 0; index < (held.count || 1); index++) {
      var price = numberOf(id('amount', index));
      if (price === '' || !isFinite(price)) return ['price', id('amount', index)]; /* nil and minus lines (free, a discount) are the server's to judge */
      if (!isFinite(Number(numberOf(id('qty', index))))) return ['quantity', id('qty', index)];
      if (held.taxes.length && value(id('tax', index)) === '') return ['tax', id('tax', index)];
    }
    return null;
  }

  /* ── the server's answer ── */
  /** where the server's answer is painted */
  function box() { return node('bd_pv'); }
  function sayWaiting(words_) { var at = box(); if (at) at.innerHTML = '<div class="pe-note" data-testid="doc-wait">' + esc(words_) + '</div>'; sums([]); }
  function sums(totals) {
    for (var index = 0; index < (host.held.count || 1); index++) {
      var at = node(id('sum', index));
      if (at) at.textContent = totals[index] === undefined || totals[index] === null ? '' : bkMoney(totals[index], bkCur());
    }
  }
  /** the server's warnings and refusals as sentences */
  function sentences(list) { return (list || []).map(function (item) { return typeof item === 'object' && item ? item.message : String(item); }); }
  /** the party's own line of the journal: its figure IS the document's total with tax (never added up here) */
  function totalOf(reply) {
    var line = (reply.lines || []).filter(function (item) { return item.party; })[0];
    return line ? line.dr_minor || line.cr_minor : null;
  }
  function journalHTML(reply) {
    var figure = function (minor) { return minor ? esc(bkMoney(minor, reply.currency || bkCur())) : ''; };
    return '<div class="bd-jl bd-jh"><span>' + esc(tx('What goes into the books')) + '</span><span>' + esc(tx('Debit')) + '</span><span>' + esc(tx('Credit')) + '</span></div>' +
      (reply.lines || []).map(function (line) { return '<div class="bd-jl" data-testid="doc-jline"><span>' + esc(line.ledger || line.name || line.code) + '</span><span>' + figure(line.dr_minor) + '</span><span>' + figure(line.cr_minor) + '</span></div>'; }).join('');
  }
  function paint(reply) {
    var at = box();
    if (!at) return;
    var total = totalOf(reply);
    at.innerHTML = (total === null ? '' : '<div class="bd-total" data-testid="doc-total">' + esc(txf('Total with {tax}', { tax: host.held.taxWord })) + ' <b>' + esc(bkMoney(total, reply.currency || bkCur())) + '</b></div>') +
      sentences(reply.refusals).map(function (text) { return '<div class="pe-bad" data-testid="doc-refused">' + esc(text) + '</div>'; }).join('') +
      sentences(reply.flags).map(function (text) { return '<div class="bd-warn" data-testid="doc-flag">' + esc(text) + '</div>'; }).join('') +
      ((reply.lines || []).length ? '<div class="bd-journal" data-testid="doc-journal">' + journalHTML(reply) + '</div>' : '');
    sums(reply.line_totals || []);
  }
  /** a failed call's sentence, marked as said through the shared refusal helper (the one place of this form) */
  function saidWhy(failure, words) {
    var said = bkWhy(failure, words);
    return typeof cbRefusalSaid === 'function' ? cbRefusalSaid(failure, said) : said;
  }
  /** the check could not be had: the words, and Try again */
  function sayFailed(failure) {
    var at = box();
    sayWaiting(saidWhy(failure, bkUncheckedWords()));
    if (at) at.innerHTML += ui.action('reload', { mount: 'ACC002-U29', testid: 'doc-retry', onPress: changed });
  }
  /** what is painted is the answer for `body` */
  function keep(reply, body) {
    host.held.pv = reply;
    host.held.pvOf = JSON.stringify(body);
    paint(reply);
  }
  /** Save stands on the server's answer to THIS body: the one on screen, else asked for now. Throws what the server threw */
  async function checked(body) {
    if (host.held.pv && !(host.held.pv.refusals || []).length && host.held.pvOf === JSON.stringify(body)) return host.held.pv; /* a refusal is asked again: its cause may be mended elsewhere */
    var ticket = ++asked;
    clearTimeout(timer);
    try {
      /* in turn with the typing's own asks: the api layer refuses a second post to one route while one is out */
      var inTurn = queue.then(function () { return api('booksPreview', { body: body }); });
      queue = inTurn.then(function () {}, function () {});
      var reply = await inTurn;
      if (ticket === asked) keep(reply, body);
      return reply;
    } catch (failure) {
      if (ticket === asked) sayFailed(failure);
      throw failure;
    }
  }
  /** one preview at a time, the newest wins */
  async function askServer(ticket, body) {
    try {
      var reply = await api('booksPreview', { body: body });
      if (ticket === asked && box()) keep(reply, body);
    } catch (failure) {
      if (ticket === asked) sayFailed(failure);
    }
  }
  /** something changed: the old answer goes, and the server is asked once everything it needs is there */
  function changed() {
    if (!host || !box()) return;
    var ticket = ++asked;
    host.held.pv = null;
    var gaps = host.gaps();
    if (gaps.length) return sayWaiting(txf('Still needed: {list}.', { list: gaps.map(function (word) { return tx(word); }).join(', ') }));
    sayWaiting(tx('Checking…'));
    clearTimeout(timer);
    timer = setTimeout(function () { if (ticket === asked) queue = queue.then(function () { return askServer(ticket, host.bodyOf()); }); }, 400);
  }
  /** after the dialog is drawn */
  function watch(given) {
    host = given;
    var at = node('bd_form');
    if (!at || !at.addEventListener) return;
    at.addEventListener('input', changed);
    at.addEventListener('change', changed);
    changed();
  }
  var STYLE =
    '.bd-head{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0 12px;align-items:start}.bd-head>*{min-width:0}.bd-head select,.bd-head .mi{width:100%;box-sizing:border-box}' +
    '.bd-lines{margin:6px 0 10px}.bd-line{display:grid;grid-template-columns:minmax(0,1.6fr) 72px minmax(0,1fr) minmax(0,1fr) minmax(90px,.8fr) 44px;gap:6px;align-items:center;margin-bottom:6px}' +
    '.bd-line .cbf{margin:0}.bd-line .cbf .cbf-in{margin:0;height:44px}.bd-line select{width:100%;box-sizing:border-box;height:44px}.bd-line .cbf-row{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.bd-lab{display:none}' +
    '.bd-line .cbf-h{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.bd-x button{width:44px;min-width:44px;height:44px;padding:0}.bd-tax>*,.bd-tax select{display:block;width:100%}.bd-line .bd-tax>label.bd-lab{display:none}' +
    '.bd-price{position:relative}.bd-cur{position:absolute;left:10px;bottom:0;line-height:44px;color:var(--grey-3,var(--dim,#5e594d));pointer-events:none}.bd-line .bd-price .cbf .cbf-in{padding-left:38px;text-align:right}.bd-line .bd-qty .cbf .cbf-in{text-align:right}' +
    '.bd-heads{font-size:12px;color:var(--grey-3,var(--dim,#5e594d));margin-bottom:2px}#bd_said:empty,#bd_taxhint:empty{display:none}' +
    '.bd-sum{text-align:right;font-variant-numeric:tabular-nums}.bd-total{display:flex;justify-content:flex-end;gap:10px;align-items:baseline;margin:6px 0;padding-right:50px}.bd-total b{font-size:20px}' +
    '.bd-journal{border:1px solid var(--line,#e3dac6);border-radius:10px;overflow:hidden;margin-top:8px}.bd-jl{display:grid;grid-template-columns:minmax(0,1fr) 110px 110px;gap:6px;padding:6px 49px 6px 10px;font-variant-numeric:tabular-nums}.bd-jl>*:not(:first-child){text-align:right}.bd-jh{font-weight:700;border-bottom:1px solid var(--line,#e3dac6)}' +
    '.bd-warn{margin:6px 0;padding:8px 10px;border:1px solid var(--gold-line,#e9c66f);background:var(--gold-soft,#fdf1d8);border-radius:8px}' +
    '@media(max-width:600px){.bd-head{grid-template-columns:repeat(2,minmax(0,1fr))}.bd-incl{grid-column:1/-1}.bd-heads{display:none}' +
    '.bd-line{grid-template-columns:56px minmax(0,1fr) minmax(0,1fr) 44px;align-items:end;padding-bottom:8px;border-bottom:1px solid var(--line,#e3dac6)}' +
    '.bd-line .cbf-row{position:static;width:auto;height:auto;overflow:visible;clip-path:none}.bd-line .bd-tax>label.bd-lab{display:block;margin:0 0 3px}' +
    '.bd-item{grid-area:1/1/2/4}.bd-only .bd-item{grid-area:1/1/2/5}.bd-x{grid-area:1/4/2/5}.bd-only .bd-x{display:none}.bd-qty{grid-area:2/1}.bd-price{grid-area:2/2}.bd-tax{grid-area:2/3/3/5}' +
    '.bd-sum{grid-area:3/1/4/5}.bd-sum:not(:empty)::before{content:attr(data-label) " ";font-size:12px;color:var(--grey-3,var(--dim,#5e594d))}' +
    '.bd-total{padding-right:0}.bd-jl{grid-template-columns:minmax(0,1fr) 78px 78px;padding:6px 10px}}';
  /** the form's own rules, once */
  function style() {
    if (!document.head || !document.createElement || node('bd_css')) return;
    var made = document.createElement('style');
    made.id = 'bd_css';
    made.textContent = STYLE;
    document.head.appendChild(made);
  }
  return { saidWhy: saidWhy, html: html, linesOf: linesOf, lineGap: lineGap, typed: typed, watch: watch, changed: changed, checked: checked, marks: marks, style: style, sentences: sentences };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = CBDocLines;
