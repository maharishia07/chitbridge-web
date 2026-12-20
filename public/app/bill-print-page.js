/* bill-print-page.js — THE BILL PRINT TEST PAGE'S OWN CODE: the sample bill, the paper width and bill kind, and the slip it draws to print.
 * ID        BPP001
 * OWNER     cb-counter
 * RISK      money
 * OWNS      the sample bill builder (sampleBill) · the slip drawing · the paper and kind controls
 * CALLED BY bill-print.html (<script src>, the page's last script, after the engines)
 * FLOW      load → pick paper width and kind → sampleBill (CBTax, CBMoney) → the slip → Print
 * CARD      09-counter/printers-bill-slip-bill-print
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
/* ── the bill, as data. The till will hand the same shape to this template. ─────────────────────────────────── */
var SHOP = {
  name: 'CHIT AND BRIDGE STORES',
  line1: '1 Sample Street',
  line2: CBSample.forCountry('').place /* a preview's message swaps in the shop's country (onPreviewMessage); until then the neutral line */,
  phone: '000 000 0000',
  gstin: '33AABCK1234F1Z6' /* used only on a tax invoice / bill of supply */,
  tax_id_word: 'GSTIN' /* the sample shop is Indian: its pack's word; a preview hands the shop's own (tax.id_word) */
};
var BILL = {
  currency: null /* the sample shop's money, told by the message — the slip writes it as the till does (fmtMoney · CBLocale.money); null = unknown, never rupees (CTRY-72) */,
  no: 'C1/26-27/0041',
  at: new Date(),
  till: 'Counter 1',
  by: 'Sample cashier',
  customer: { name: 'Walk-in', phone: '' },
  lines: [
    { name: 'Grapes', hsn: '0806', qty: 2, unit: 'kg', price: 200, rate: 0 },
    { name: 'Cooking oil 1L', hsn: '1512', qty: 1, unit: 'litre', price: 250, rate: 5 },
    { name: 'Vegetables (mixed)', hsn: '0709', qty: 1.5, unit: 'kg', price: 100, rate: 0 },
    { name: 'Dish wash bar', hsn: '3401', qty: 3, unit: 'piece', price: 30, rate: 5, off: 10, discount: 9 } /* off = the % printed; discount = that offer's amount, handed to the engine as the till hands it (10 % of 90.00 — tests/bill-print-sample.test.cjs pins the pair) · soap 5 % from 22-09-2025 */
  ],
  /* a split payment, which every counter takes and no slip should hide: 500.00 in cash, the balance on UPI (a card where the pack has no UPI — R47). Only the cash is data; the balance is taken in whole minor units by sampleBill */
  paid: [
    { how: 'Cash', amount: 500 },
    { how: 'UPI' }
  ]
};
BILL.lines.forEach(function (line) {
  line.sample_rate = line.rate;
}); /* the sample's own rate, kept so a pack's rate menu can be checked against it */
/** R47: the second tender in the pack's own words — UPI where the pack takes UPI (chart.paymentModes), a card everywhere else */
function tenderFor(country) {
  var pack = null;
  try {
    pack = country && window.CBRegulation ? CBRegulation.packFor(country) : null;
  } catch (failure) {
    pack = null;
    if (window.cbQuiet) window.cbQuiet('bill-print:tender', failure);
  }
  return !pack || (pack.chart && pack.chart.paymentModes && pack.chart.paymentModes.upi) ? 'UPI' : 'Card';
}

/* ── ⭐ SET-WALK1 · W27 (2026-10-15): THIS PAGE IS THE LIVE PREVIEW OF CB SETTINGS › PRINT SETUP. Opened as /bill-print.html?preview=1 in a frame,
   it takes ONE message { cb_preview, head:[{text,big,only_taxed,logo}], footer, paper, kind, currency, tax:{word,split,rate,id_word} } and paints
   the same slip with the shop's signature at its head — the one renderer, never a lookalike. Without a message it is the print test it always was. */
var PREVIEW = /[?&]preview=1/.test(location.search),
  signature = null;
if (PREVIEW) document.documentElement.setAttribute('data-preview', '1');
/** the settings page's one message: keep the signature, then repaint the same slip with it (currency, the pack's rate, the kind, the paper) */
/** the sample bill's number — composed by the ONE composer the till uses (CBDoc.compose), by the shop's country: India's Apr–Mar year (26-27); a country
 *  whose rule has no year part (the UAE · Australia today) prints none. A preview that has not been told a country paints no slip (CTRY-72). */
function billNo() {
  try {
    if (window.CBDoc && typeof CBDoc.compose === 'function')
      return CBDoc.compose({ country: signature ? signature.country : '', prefix: 'C1', seq: 41, at: BILL.at });
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('bill-print:billNo', failure);
  }
  return BILL.no;
}
/** R47: a taxed sample line keeps its own rate when the pack's menu has it (India's 5 %), else takes the pack's standard rate (AU 10 %, AE 5 %) */
function applyPreviewRates(message) {
  var menu = message.tax && message.tax.rates ? message.tax.rates.map(Number) : null;
  if (message.tax && message.tax.rate)
    BILL.lines.forEach(function (line) {
      if (!line.sample_rate) return;
      line.rate = menu && menu.indexOf(line.sample_rate) >= 0 ? line.sample_rate : Number(message.tax.rate) || line.sample_rate;
    });
}
/** puts the preview's bill kind and paper width into the two boxes, when the page has them and the message names them */
function applyPreviewBoxes(message) {
  var kindBox = document.getElementById('kind');
  if (kindBox && message.kind) kindBox.value = message.kind;
  var paperBox = document.getElementById('w');
  if (paperBox && message.paper) paperBox.value = message.paper;
}
/** the settings page's message: keeps the signature, then repaints the slip with its country, currency, rates, kind and paper */
function onPreviewMessage(event) {
  var message = event.data;
  if (!message || !message.cb_preview) return;
  signature = message;
  SHOP.line2 = CBSample.forCountry(message.country).place; /* the sample address by the shop's country: India's own line only for an India shop */
  BILL.currency = message.currency || null; /* CTRY-72: a message with tax but no money leaves the money unknown, never the rupee */
  applyPreviewRates(message);
  BILL.paid[1].how = tenderFor(message.country);
  applyPreviewBoxes(message);
  setW(message.paper || '80');
}
window.addEventListener('message', onPreviewMessage);
/** one signature head line as the slip draws it: the shop's logo, a big line or a small one (a tax-id-only line is dropped on an untaxed bill) */
function headLineHTML(line, showTaxId) {
  if (line.only_taxed && !showTaxId) return '';
  if (line.logo) return '<div class="c"><img src="' + esc(line.logo) + '" alt="" style="max-width:60%;max-height:18mm" data-testid="slip-logo"></div>';
  return '<div class="c ' + (line.big ? 'b big' : 'small') + '" data-testid="slip-head-' + esc(line.tag || '') + '">' + esc(line.text) + '</div>';
}
/** the paper's head: the signature's lines in the shop's order (a preview), else the sample shop's five lines */
function headHTML(showTaxId) {
  if (!signature || !signature.head)
    return (
      '<div class="c b big">' +
      esc(SHOP.name) +
      '</div>' +
      '<div class="c small">' +
      esc(SHOP.line1) +
      '</div>' +
      '<div class="c small">' +
      esc(SHOP.line2) +
      '</div>' +
      '<div class="c small">Ph ' +
      esc(SHOP.phone) +
      '</div>' +
      (showTaxId ? '<div class="c small">' + esc(SHOP.tax_id_word) + ' ' + esc(SHOP.gstin) + '</div>' : '')
    );
  return signature.head
    .map(function (line) {
      return headLineHTML(line, showTaxId);
    })
    .join('');
}
/** R25: India's tax invoice names the supplier's state — "Maharashtra (27)" from the GSTIN's first two digits (CBProfileMap's table); '' elsewhere */
function stateLine() {
  if (!taxWords().split || !window.CBProfileMap) return '';
  var id = signature ? signature.tax_id : SHOP.gstin,
    code = CBProfileMap.stateOfGstin(id),
    name = code && CBProfileMap.STATE_NAMES[code];
  return name ? '<div class="c small" data-testid="slip-state">State: ' + esc(name) + ' (' + esc(code) + ')</div>' : '';
}
/** the tax words: the pack's (a preview says GST · VAT, split by state or one line, the id's word); null when the shop has no country or pack (CTRY-72: never India's GST 18 %) */
function taxWords() {
  return (signature && signature.tax) || null;
}
/** CTRY-72: where the slip would have been, the words and the way to the fix - no number is worked out. A preview not yet told anything paints nothing. */
function refusalHTML(said) {
  var refusalWords = said || (signature && signature.refusal) || (signature ? 'No money is set for this shop.' : 'Open Print setup to see the sample bill.'); /* no message = the page was opened on its own: the print test is gone, the sample needs a shop */
  return (
    '<div class="c" data-testid="slip-no-country" style="padding:6mm 2mm"><div class="b">' +
    esc(refusalWords) +
    '</div><div class="small"><a href="/settings.html#/country" target="_top" data-testid="slip-country-link">Country setup</a></div></div>'
  );
}
/* ── the slip ──────────────────────────────────────────────────────────────────────────────────────────────── */
function when(date) {
  var pad = function (part) {
    return (part < 10 ? '0' : '') + part;
  };
  return pad(date.getDate()) + '/' + pad(date.getMonth() + 1) + '/' + date.getFullYear() + '  ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}
function paintRefusal(words) {
  document.getElementById('slip').innerHTML = PREVIEW && !signature ? '' : refusalHTML(words);
}
/** the one door every repaint goes through: the slip when the shop has tax words, else the refusal (render() itself needs them) */
function show() {
  return taxWords() && BILL.currency ? render() : paintRefusal();
}
/** the top of the slip: the shop's head lines, the bill's title, number, till and customer, and the buyer row */
function slipHead(kind, sample) {
  var title = kind === 'tax' ? 'TAX INVOICE' : kind === 'supply' ? 'BILL OF SUPPLY' : 'CASH MEMO';
  return (
    headHTML(kind !== 'cash') +
    '<div class="solid"></div>' +
    '<div class="c b">' +
    title +
    '</div>' +
    (kind === 'tax' ? stateLine() : '') +
    '<div class="rule"></div>' +
    '<div class="row small"><span class="l">No ' +
    esc(billNo()) +
    '</span><span class="v">' +
    esc(when(BILL.at)) +
    '</span></div>' +
    '<div class="row small"><span class="l">' +
    esc(BILL.till) +
    ' · ' +
    esc(BILL.by) +
    '</span><span class="v">' +
    esc(BILL.customer.name) +
    '</span></div>' +
    '<div class="rule"></div>' +
    buyerRowHTML(kind, sample, BILL)
  );
}
/** the slip's item rows: name and line total, then quantity x price with any discount, the tax rate and the GST-free mark */
function slipItems(kind, sample) {
  return sample.rows
    .map(function (item) {
      return (
        '<div class="item">' +
        '<div class="row"><span class="l">' +
        esc(item.name) +
        '</span><span class="v">' +
        fmtMoney(item.fig.total, BILL.currency) +
        '</span></div>' +
        '<div class="row small qty"><span class="l">' +
        item.qty +
        ' ' +
        esc(item.unit) +
        ' x ' +
        fmtMoney(item.price, BILL.currency) +
        (item.off ? '   (-' + item.off + '%)' : '') +
        (kind === 'tax' && item.rate ? '   ' + esc(taxWords().word) + ' ' + item.rate + '%' : '') +
        freeMarkHTML(kind, item, sample) +
        '</span><span class="v"></span></div>' +
        '</div>'
      );
    })
    .join('');
}
/** paints the whole slip for the chosen bill kind, or the refusal when the sample bill cannot be built */
function render() {
  var kind = document.getElementById('kind').value;
  var sample = sampleBill(kind);
  if (sample.refusal) return paintRefusal(sample.refusal);
  var foot =
    '<div class="rule"></div>' +
    (kind === 'supply' ? '<div class="c small">Composition taxable person.<br>Not eligible to collect tax on supplies.</div><div class="rule"></div>' : '') +
    footerHTML() +
    '<div class="c small">Billed on ChitBridge</div>' +
    '<div style="height:10mm"></div>'; /* the cutter takes the last line otherwise */
  document.getElementById('slip').innerHTML = slipHead(kind, sample) + slipItems(kind, sample) + totalsHTML(kind, sample) + hsnHTML(kind, sample) + foot;
}
/** R25: the footer — the shop's ticked line, nothing when it is unticked (a preview); the sample's own on the print test */
function footerHTML() {
  var words = signature ? signature.footer || '' : 'Thank you · visit again';
  return words ? '<div class="c small" data-testid="slip-footer">' + esc(words) + '</div>' : '';
}
/** the paper: the slip's width and the one @page rule (a roll is its width × whatever the bill needs; A4 is A4) */
function setW(paperWidth) {
  document.body.setAttribute('data-w', paperWidth);
  var page = paperWidth === 'a4' ? '@page { size: A4; margin: 12mm; }' : '@page { size: ' + (paperWidth === '58' ? '48mm' : '72mm') + ' auto; margin: 0; }';
  var node =
    document.getElementById('pagesize') ||
    (function () {
      var styleNode = document.createElement('style');
      styleNode.id = 'pagesize';
      document.head.appendChild(styleNode);
      return styleNode;
    })();
  node.textContent = page;
  show();
}
setW('80');

/** the totals block of the slip: every figure is moneyOf's (sample.money), printed as it stands */
function totalsHTML(kind, sample) {
  var money = sample.money,
    currencyCode = BILL.currency,
    out =
    '<div class="rule"></div>' +
    (money.savings > 0
      ? '<div class="row"><span class="l">Items</span><span class="v" data-testid="slip-items">' +
        fmtMoney(money.gross, currencyCode) +
        '</span></div>' +
        '<div class="row"><span class="l">You saved</span><span class="v" data-testid="slip-saved">-' +
        fmtMoney(money.savings, currencyCode) +
        '</span></div>'
      : '') +
    (kind === 'tax'
      ? '<div class="row"><span class="l">Taxable</span><span class="v" data-testid="slip-taxable">' +
        fmtMoney(money.taxable, currencyCode) +
        '</span></div>' +
        money.heads
          .map(function (head) {
            return '<div class="row small"><span class="l">' + esc(head.name) + ' ' + head.rate + '% </span><span class="v">' + fmtMoney(head.amount, currencyCode) + '</span></div>';
          })
          .join('') /* the engine's heads in its order: CGST + SGST at half the rate each, or the pack's one head (AU · AE) */ +
        '<div class="row"><span class="l">Total ' +
        esc(taxWords().word) +
        '</span><span class="v" data-testid="slip-tax">' +
        fmtMoney(money.tax, currencyCode) +
        '</span></div>'
      : '') +
    '<div class="solid"></div>' +
    '<div class="row big"><span class="l">TOTAL</span><span class="v" data-testid="slip-total">' +
    fmtMoney(money.total, currencyCode) +
    '</span></div>' +
    '<div class="solid"></div>' +
    sample.paid
      .map(function (item) {
        return '<div class="row small"><span class="l">' + esc(item.how) + '</span><span class="v">' + fmtMoney(item.amount, currencyCode) + '</span></div>';
      })
      .join('');
  return out;}
/** India's HSN table: each taxed sample line with its own ItemList figures (sample.rows[].fig) */
function hsnHTML(kind, sample) {
  var out =
    kind === 'tax' && taxWords().split
      ? '<div class="rule"></div><table class="hsn"><tr><th>HSN</th><th>Taxable</th><th>Rate</th><th>Tax</th></tr>' +
        sample.rows
          .filter(function (item) {
            return item.rate;
          })
          .map(function (item) {
            return (
              '<tr><td>' +
              esc(item.hsn) +
              '</td><td>' +
              fmtMoney(item.fig.taxable, BILL.currency) +
              '</td><td>' +
              item.rate +
              '%</td><td>' +
              fmtMoney(item.fig.tax, BILL.currency) +
              '</td></tr>'
            );
          })
          .join('') +
        '</table>'
      : '';
  return out;}

/* ── THE SAMPLE BUILDER (PRINT-1 S1b) ─ INTERIM, WEB-LOCAL: this path exists only until PRINT-1 S2 moves it into chitbridge-engines (a sample builder beside the
   billslip module), when this page reads it from there. It is the ONLY place the sample bill's money is made, and it makes it ONCE: the till's own pair —
   CBTax.determine (the invoice) then CBTax.moneyOf (its read-out) — and render() only READS the answer. Nothing on this page adds, multiplies, halves or
   rounds a price or a tax: the gross / "You saved" rows are moneyOf's gross and savings (the engine's sums of the invoice's TotAmt and Discount); the tax
   rows are moneyOf's heads, taxable and tax; each line's figures are its ItemList row. The page never re-runs this for a saved bill (S3 reads the carried invoice).
   Pinned by tests/bill-print-sample.test.cjs (hand values, the break test) and e2e/print-s1b-same-total.cjs (preview total = the till's carried total). */
/** CUR-1: a line in another currency than the bill's is refused with the money engine's own words (an amount is labelled, never converted); '' = one currency */
function currencyRefusal(currency) {
  try {
    BILL.lines.forEach(function (line) {
      CBMoney.assertSameCurrency({ amount: 0, currency: line.currency || currency }, { amount: 0, currency: currency }, 'This sample bill');
    });
  } catch (failure) {
    return failure.message;
  }
  return '';
}
/** the sample's payments: the data's cash first, the balance on the second way to pay, in whole minor units (an integer subtracts exactly; no change is ever dueMinor) */
function sampleTenders(total, currency) {
  var unit = Math.pow(10, CBMoney.decimals(currency)),
    dueMinor = Math.round(total * unit),
    cash = Math.min(Math.round(BILL.paid[0].amount * unit), dueMinor);
  return [
    { how: BILL.paid[0].how, amount: cash / unit },
    { how: BILL.paid[1].how, amount: (dueMinor - cash) / unit }
  ].filter(function (part) {
    return part.amount > 0;
  });
}
/** one invoice from the sample's lines, by the engine, in the sample shop's own state (India: both parties in it, so CGST + SGST) or country (AU · AE: the one head) */
function sampleInvoice(taxed) {
  var split = !!taxWords().split,
    state = split && window.CBProfileMap ? CBProfileMap.stateOfGstin((signature && signature.tax_id) || SHOP.gstin) || CBProfileMap.stateOfGstin(SHOP.gstin) : '',
    country = (signature && signature.country) || '',
    party = split ? { Country: country, State: state } : { Country: country };
  return CBTax.determine({
    seller: Object.assign({ LglNm: SHOP.name, RegType: 'regular' }, party),
    buyer: Object.assign({ LglNm: BILL.customer.name, RegType: 'unregistered' }, party, split ? { Pos: state } : {}),
    lines: BILL.lines.map(function (line) {
      return { name: line.name, unit: line.unit, hsn: line.hsn, qty: line.qty, unit_price: line.price, list_price: line.price, discount: line.discount || 0, gst_rate: taxed ? line.rate || 0 : 0, cess_rate: 0, supply_kind: kindOfFreeLine(line, taxed) };
    }),
    priceIncludesTax: taxed,
    zeroRated: !taxed,
    asOf: BILL.at.toISOString().slice(0, 10)
  });
}
/** { refusal } in words, or { money: moneyOf's read-out, rows: each sample line with its own figures (fig), paid: the tenders } — everything render() prints */
function sampleBill(kind) {
  var mixed = currencyRefusal(BILL.currency);
  if (mixed) return { refusal: mixed };
  var invoice = sampleInvoice(kind === 'tax'),
    money = CBTax.moneyOf(invoice, BILL.currency);
  if (!money.lines.length || money.tax === null || (money.bridge && money.bridge.ok === false))
    return { refusal: (money.bridge && money.bridge.words) || 'The tax engine could not work this sample out. Check the shop country in Country setup.' };
  return {
    money: money,
    invoice: invoice,
    rows: BILL.lines.map(function (line, index) {
      return Object.assign({}, line, { fig: money.lines[index], index: index });
    }),
    paid: sampleTenders(money.total, BILL.currency)
  };
}
