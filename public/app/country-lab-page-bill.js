/* app/country-lab-page-bill.js — Country Lab bill: the page's own code.
 * ID        CLB001
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the sample cart and the bill the tax engine writes for it under each pack: the cart rows, billUnder (the one calculation) and the two bill cards
 * CALLED BY country-lab.html (<script src>, same place the inline script sat; fifth of the page's own files)
 * FLOW      labState.lines → billUnder(pack) → CBTax.determine → the card of each side, the differing figures marked
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';

/* ── the cart, billed by the tax engine under each pack ─────────────────────────────────────────────────────── */
/** the supply-kind choices of a cart line: none, then each kind either pack names (the kind sets the rate in a pack that has them) */
function kindOptions(current) {
  var out = ['<option value=""' + (current ? '' : ' selected') + ">— none (the line's rate)</option>"];
  ['from', 'to'].forEach(function (side) {
    var pack = PACKS[side],
      kinds = pack && pack.tax && pack.tax.supplyKinds;
    if (!kinds) return;
    out.push(
      '<optgroup label="' + esc(pack.id + ' · ' + pack.tax.scheme) + '">' +
        Object.keys(kinds)
          .map(function (id) {
            return '<option value="' + esc(id) + '"' + (current === id ? ' selected' : '') + '>' + esc(kinds[id].name) + ' ' + esc(kinds[id].rate) + '%</option>';
          })
          .join('') +
        '</optgroup>'
    );
  });
  return out.join('');
}
/** one text or number cell of a cart line (the line's number and field ride in data attributes, the handler is constant) */
function cartInputHTML(code, label, field, input, index, value) {
  var number = input.type === 'number' ? ' data-num="1"' : '';
  return (
    '<td' + (field === 'name' ? '' : ' class="r"') + ' data-l="' + label + '"><input data-cbsid="' + code + '" type="' + input.type + '" aria-label="' + input.aria + '"' +
    input.limits + ' value="' + esc(value) + '" data-line="' + index + '" data-field="' + field + '"' + number +
    ' oninput="setVal(+this.dataset.line,this.dataset.field,this.value,!!this.dataset.num)"></td>'
  );
}
/** one row of the cart: item, qty, price, rate, the supply kind and the remove button */
function cartRowHTML(item, index) {
  /* data-l names the cell for the stacked (card) layout's labels — see .cart's container query */
  return (
    '<tr data-testid="cl-cart-line-' + index + '">' +
    cartInputHTML('CLB001-I05', 'item', 'name', { type: 'text', aria: 'item', limits: '' }, index, item.name) +
    cartInputHTML('CLB001-I06', 'qty', 'qty', { type: 'number', aria: 'qty', limits: ' min="0" step="1"' }, index, item.qty) +
    cartInputHTML('CLB001-I07', 'price', 'price', { type: 'number', aria: 'price', limits: ' min="0" step="0.01"' }, index, item.price) +
    cartInputHTML('CLB001-I08', 'rate', 'rate', { type: 'number', aria: 'rate %', limits: ' min="0" step="0.01"' }, index, item.rate) +
    '<td data-l="kind"><select data-cbsid="CLB001-S04" data-testid="cl-kind-' + index + '" aria-label="supply kind" data-line="' + index +
    '" data-field="kind" onchange="setVal(+this.dataset.line,this.dataset.field,this.value)">' + kindOptions(item.kind) + '</select></td>' +
    '<td data-l="x"><button data-cbsid="CLB001-B05" class="btn x" data-line="' + index + '" onclick="delLine(+this.dataset.line)" title="remove" aria-label="remove line">×</button></td></tr>'
  );
}
/** the cart's rows, painted from the lab's lines */
function paintCart() {
  document.getElementById('cart-body').innerHTML = labState.lines.map(cartRowHTML).join('');
}
/** the engine's cart line for one of ours: a kind goes only to a pack that knows it (India has had nil/exempt/non-GST since engines 1.105, AU's gst_free was refused there) */
function engineLine(item, index, pack) {
  var line = { id: index, name: item.name, qty: item.qty, unit_price: item.price };
  if (item.kind && pack.tax && pack.tax.supplyKinds && pack.tax.supplyKinds[item.kind]) line.supply_kind = item.kind;
  else line.rate = item.rate;
  return line;
}
/**
 * ⭐ ONE CALCULATION. The engine is handed the cart as the counter would hand it: the seller in the pack's country (with a state when
 * the pack splits by state — Tamil Nadu, 33), the buyer where the picker says, each line's kind, and the slab rate only where no kind is
 * named. A pack with supply kinds takes the kind's rate (the engine's rule); a pack without them reads the line's rate.
 */
function billUnder(pack) {
  if (!pack) return null;
  var split = pack.tax && pack.tax.supply === 'state';
  var seller = { Country: pack.id, LglNm: 'The shop' },
    buyer = { Country: labState.buyer === 'abroad' ? 'XX' : pack.id };
  if (split) {
    seller.State = '33';
    buyer.Pos = labState.buyer === 'other_state' ? '29' : '33';
  }
  var lines = labState.lines.map(function (item, index) {
    return engineLine(item, index, pack);
  });
  try {
    var invoice = CBTax.determine({ seller: seller, buyer: buyer, lines: lines, priceIncludesTax: labState.incl });
    return { inv: invoice, money: CBTax.moneyOf(invoice, pack.currency) };
  } catch (failure) {
    return { refused: String((failure && failure.message) || failure) };
  }
}
/** the card of a side that has no pack (never billed under another country's) or whose bill the engine refused */
function billCardWithoutBill(side, pack, bill) {
  if (!pack)
    return (
      '<div class="card nopack" data-testid="cl-bill-' + side + '"><b>' + esc(countryName(labState[side])) + '</b> — not billed. ' + esc(STATUS[side].why) +
      fold('why', '<div>The engine would read this cart under the default pack; that silent switch is the one thing this lab never shows as an answer.</div>') +
      '</div>'
    );
  return '<div class="card nopack" data-testid="cl-bill-' + side + '"><b>' + esc(pack.name) + '</b> — the engine refused: ' + esc(bill.refused) + '</div>';
}
/** the tax lines of a bill: each head, its rate, base and amount; a head the other bill does not have in the same figures is marked */
function billHeadsHTML(pack, money, otherMoney) {
  return (money.heads || []).map(function (head) {
    var differs =
      otherMoney &&
      !(otherMoney.heads || []).some(function (item) {
        return item.name === head.name && item.rate === head.rate && item.amount === head.amount;
      });
    return (
      '<span' + (differs ? ' class="diff"' : '') + '>' + esc(head.name) + ' ' + esc(head.rate) + '% on ' + moneyText(head.base, pack.currency) +
      ' = <b>' + moneyText(head.amount, pack.currency) + '</b></span>'
    );
  });
}
/** the per-line words of a bill: the line, its rate and base, its tax, and the kind the engine named for it */
function billLinesHTML(pack, bill) {
  var kinds = (bill.inv._cb || {}).kinds || [];
  return (bill.inv.ItemList || []).map(function (item, index) {
    var kind = kinds.filter(function (entry) {
      return entry.line === index;
    })[0];
    var tax = (item.CgstAmt || 0) + (item.SgstAmt || 0) + (item.IgstAmt || 0) + (item.TaxAmt || 0);
    var chip = kind ? ' <span class="chip">' + esc(kind.kind) + (kind.bas ? ' · ' + esc(kind.bas) : '') + (kind.box ? ' · Box ' + esc(kind.box) : '') + '</span>' : '';
    return esc(item.PrdDesc || 'line ' + (index + 1)) + ' · ' + esc(item.GstRt) + '% on ' + moneyText(item.AssAmt, pack.currency) + ' → tax ' + moneyText(tax, pack.currency) + chip;
  });
}
/** a list of already-escaped items as list items inside the given opening tag (the engine's words, one per item) */
function billListHTML(openTag, items) {
  return (
    openTag +
    items
      .map(function (item) {
        return '<li>' + item + '</li>';
      })
      .join('') +
    '</ul>'
  );
}
/** the bill's top: the pack's name, its scheme and supply, whether an accountant of that country verified it */
function billTitleHTML(pack, notes) {
  var verified = pack.verified ? '<span class="chip ok">verified</span>' : '<span class="chip warn">not yet verified by an accountant</span>';
  return '<div><b>' + esc(pack.name) + '</b> <span class="chip">' + esc(notes.scheme) + ' · ' + esc(notes.supply) + '</span> ' + verified + '</div>';
}
/** the bill's figures: total, goods, tax and round-off, a figure marked when the other bill's differs */
function billFiguresHTML(side, pack, money, otherMoney) {
  var differs = function (key, value) {
    return otherMoney && JSON.stringify(otherMoney[key]) !== JSON.stringify(value) ? ' class="diff"' : '';
  };
  return (
    '<div class="big"' + differs('total', money.total) + ' data-testid="cl-total-' + side + '">' + moneyText(money.total, pack.currency) + '</div>' +
    '<div class="kv"><span>goods</span><span>' + moneyText(money.net, pack.currency) + '</span></div>' +
    '<div class="kv"><span>tax</span><span' + differs('tax', money.tax) + ' data-testid="cl-tax-' + side + '">' + moneyText(money.tax, pack.currency) + '</span></div>' +
    (money.round_off ? '<div class="kv"><span>round off</span><span>' + moneyText(money.round_off, pack.currency) + '</span></div>' : '')
  );
}
/** the card of one side: the engine's bill under that side's pack, figures that differ from the other side marked */
function billHTML(side, bill, other) {
  var pack = PACKS[side];
  if (!pack || bill.refused) return billCardWithoutBill(side, pack, bill);
  var money = bill.money,
    heads = billHeadsHTML(pack, money, other && other.money),
    notes = ((bill.inv._cb || {}).notes || []).map(esc);
  var headsHTML = heads.length ? billListHTML('<ul data-testid="cl-heads-' + side + '">', heads) : '<span class="hint">no tax head carries an amount</span>';
  var notesHTML = notes.length ? billListHTML('<ul data-testid="cl-notes-' + side + '">', notes) : '<span class="hint" data-testid="cl-notes-' + side + '">the engine added no note</span>';
  return (
    '<div class="card" data-testid="cl-bill-' + side + '">' + billTitleHTML(pack, bill.inv._cb || {}) +
    billFiguresHTML(side, pack, money, other && other.money) +
    '<div class="sec" style="margin:8px 0 2px">Tax lines</div>' + headsHTML +
    '<div class="sec" style="margin:8px 0 2px">Per line</div>' + billListHTML('<ul>', billLinesHTML(pack, bill)) +
    '<div class="sec" style="margin:8px 0 2px">The invoice notes</div>' + notesHTML + '</div>'
  );
}
/** each side's bill, kept for the walk to read */
var BILLS = { from: null, to: null };
/** bill both countries' packs and paint the two cards */
function paintBill() {
  BILLS.from = billUnder(PACKS.from);
  BILLS.to = billUnder(PACKS.to);
  document.getElementById('bill').innerHTML = billHTML('from', BILLS.from, BILLS.to) + billHTML('to', BILLS.to, BILLS.from);
}
