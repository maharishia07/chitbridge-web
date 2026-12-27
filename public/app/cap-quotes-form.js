/* app/cap-quotes-form.js — QUOTES, the form: the buyer's counter and the seller's price, and the confirm before either goes out. Split out of cap-quotes.js (a file may not pass its size).
 * ID        SCR060
 * OWNER     cb-orders
 * RISK      money
 * OWNS      CBQuoteForm.html(view) · read(view) · badNumber(lines) · confirm(view)
 * CALLED BY app/cap-quotes.js (openForm, send) · loaded with it: app.html CAP_WITH.quotes, and crm.html and tasks.html (<script src>)
 * FLOW      a view of the rounds ──▶ html(view) ──▶ typed ──▶ read(view) ──▶ confirm(view) ──▶ cap-quotes sends it
 * CARD      01-rail-core-the-chit/chit-proposal
 */
(function (root) {
  'use strict';

  /** the form: the buyer's request (quantity + asked price per line, text) or the seller's price (a price per line) */
  function formHTML(view) {
    var translate = root.CBQuotes.kit.translate, fill = root.CBQuotes.kit.fill;
    var seller = view.chit.seller, noPrices = view.chit.noPrices; /* a login that is not shown prices asks by quantity only */
    var rows = (view.chit.lines || []).filter(function (line) { return !line.removed; }).map(function (line) {
      return '<div class="cq-line" style="display:grid;grid-template-columns:minmax(0,1fr) 84px' + (noPrices ? '' : ' 110px') + ';gap:6px;align-items:center;margin-top:5px">' +
        '<span>' + root.esc(line.name) + '</span>' +
        '<input data-cbsid="SCR060-I01" class="inp" type="text" inputmode="numeric" data-testid="quote-qty-' + line.index + '" data-line="' + line.index + '" data-f="quantity" value="' + root.esc(line.quantity != null ? line.quantity : '') + '" aria-label="' + root.esc(fill(translate('Quantity of {name}'), { name: line.name })) + '">' +
        (noPrices ? '' : '<input data-cbsid="SCR060-I02" class="inp" type="text" inputmode="text" data-testid="quote-price-' + line.index + '" data-line="' + line.index + '" data-f="' + (seller ? 'price' : 'requested_price') + '" value="' + (seller ? root.esc(line.price != null ? line.price : '') : '') + '" placeholder="' + root.esc(seller ? view.chit.currency || '' : translate('price you want')) + '" aria-label="' + root.esc(seller ? fill(translate('Price of {name}'), { name: line.name }) : fill(translate('Price you want for {name}'), { name: line.name })) + '">') + '</div>';
    }).join('');
    return '<div data-quote-form="1" data-testid="quote-form" class="itab" style="padding:9px;margin-top:8px"><div class="sec" style="margin:0">' + root.esc(seller ? translate('Your price') : translate('Your counter')) + '</div>' +
      '<div style="color:var(--grey);font-size:var(--fs-1)">' + root.esc(seller ? fill(translate('Prices in {cur}. Tax is added when you send.'), { cur: view.chit.currency || '' }) : translate(noPrices ? 'Say how many. {name} sets the price.' : 'Say how many and the price you want. {name} sets the price.').replace('{name}', view.chit.other)) + '</div>' +
      rows +
      '<textarea data-cbsid="SCR060-T01" class="inp" data-testid="quote-note" rows="2" style="width:100%;margin-top:7px" placeholder="' + root.esc(translate('A note (optional)')) + '"></textarea>' +
      '<div style="margin-top:7px;display:flex;gap:8px"><button data-cbsid="SCR060-B04" type="button" class="pri" data-testid="quote-send" data-action-state="idle" data-cid="' + root.esc(view.chit.id) + '" onclick="CBQuotes.send(this.dataset.cid,this)">' + root.esc(seller ? translate('Send price') : translate('Send counter')) + '</button>' +
      '<button type="button" data-testid="quote-cancel" data-cid="' + root.esc(view.chit.id) + '" onclick="CBQuotes.closeForm(this.dataset.cid)" data-cbsid="CMP003">' + root.esc(translate('Cancel')) + '</button></div>' +
      '<div data-testid="quote-out" role="status" style="margin-top:5px"></div>' + '</div>';
  }
  /** the form's lines, as typed: a text price is kept as typed (the buyer's is never computed on) */
  function readForm(view) {
    var byLine = {};
    view.host.querySelectorAll('[data-quote-form] input[data-line]').forEach(function (input) {
      var lineIndex = input.getAttribute('data-line'),
        field = input.getAttribute('data-f'),
        value = String(input.value || '').trim();
      byLine[lineIndex] = byLine[lineIndex] || { line_index: Number(lineIndex) };
      if (field === 'quantity' && value !== '') byLine[lineIndex].quantity = Number(value);
      else if (field === 'price' && value !== '') byLine[lineIndex].price = Number(value);
      else if (field === 'requested_price' && value !== '') byLine[lineIndex].requested_price = value;
    });
    var note = view.host.querySelector('[data-testid="quote-note"]');
    return { lines: Object.keys(byLine).map(function (key) { return byLine[key]; }), note: note ? String(note.value || '').trim() : '' };
  }
  /** a typed quantity or price that is not a number */
  function hasBadNumber(lines) {
    return lines.some(function (line) { return (line.quantity != null && !isFinite(line.quantity)) || (line.price != null && !isFinite(line.price)); });
  }
  /** the confirm before a price or a counter goes out (money promise): names who and what binds */
  function sendConfirm(view) {
    var translate = root.CBQuotes.kit.translate, fill = root.CBQuotes.kit.fill;
    var seller = view.chit.seller;
    return {
      title: seller ? fill(translate('Send your price to {name}?'), { name: view.chit.other }) : fill(translate('Send this counter to {name}?'), { name: view.chit.other }),
      body: '<div>' + root.esc(seller ? fill(translate('It is a quotation in {cur}. Nothing binds until {name} accepts it.'), { cur: view.chit.currency || '', name: view.chit.other }) : fill(translate('{name} sets the price. Nothing binds until you accept it.'), { name: view.chit.other })) + '</div>',
      yes: translate('Send'), danger: false
    };
  }

  root.CBQuoteForm = { html: formHTML, read: readForm, badNumber: hasBadNumber, confirm: sendConfirm };
})(typeof window !== 'undefined' ? window : globalThis);
