/* app/bill-print-rows.js — the two rows the printed bill reads from the PACK and the ENGINE (AU document gallery, gaps 1 and 2; split out of bill-print.html to keep it under 500 lines)
 * OWNS      the Buyer row of a tax invoice (asked of pack.taxInvoice, never a threshold written here) and the GST-free mark on a 0% line (the pack's word for the kind the engine put on the line)
 * CALLED BY public/bill-print.html (render, sampleInvoice); the bill is handed in; globals it reads at call time: signature, esc, CBMoney, CBRegulation; tests/print-no-threshold.test.cjs scans this file too
 * FLOW      bill-print.html render ──▶ buyerRowHTML (→ buyerLineOf → packAsksBuyer → pack.taxInvoice) · per line freeMarkHTML (→ freeWordOf → the engine's invoice._cb.kinds) · sampleInvoice ──▶ kindOfFreeLine
 * CARD      15-tax-and-country-packs/tax-compute-rate-invoice-tax
 * ID        SET009
 * OWNER     cb-accounting
 * RISK      money
 */
/** the shop's regulation pack (CBRegulation, in tax.js), or null before a preview has told the page its country */
function shopPackOf() {
  return window.CBRegulation && signature && signature.country ? CBRegulation.packFor(signature.country) : null;
}
/** the pack's own table of supply kinds (AU: taxable · gst_free · input_taxed), or null when the pack names none (India) — the same table the till's packKinds() reads */
function packKinds() {
  var pack = shopPackOf(),
    table = pack && pack.tax ? pack.tax.supplyKinds : null;
  return table && typeof table === 'object' ? table : null;
}
/** a 0% sample line's kind: the line's own (data), else GST-free when the pack names that kind; undefined = none, so a pack with no kinds hands the engine nothing new */
function kindOfFreeLine(line, taxed) {
  var table = taxed && !line.rate ? packKinds() : null,
    kind = line.supply_kind || 'gst_free';
  return table && Object.prototype.hasOwnProperty.call(table, kind) ? kind : undefined;
}
/** GAP 2 (AU document gallery, taxable_extent): the word a 0% line of a tax invoice prints — the pack's short word for the kind the ENGINE put on that line (invoice._cb.kinds[line]), never a rate worked out here */
function freeWordOf(sample, index) {
  var kinds = sample.invoice._cb.kinds || [],
    table = packKinds() || {},
    hit = kinds.filter(function (entry) {
      return entry.line === index;
    })[0],
    row = hit ? table[hit.kind] : null;
  return row ? row.short || row.name : '';
}
/** the Buyer row of a tax invoice (with its closing rule), or '' */
function buyerRowHTML(kind, sample, bill) {
  var line = kind === 'tax' ? buyerLineOf(sample, bill) : '';
  return line ? '<div class="small" data-testid="slip-buyer">Buyer ' + esc(line) + '</div><div class="rule"></div>' : '';
}
/** the mark after a 0% line's quantity row on a tax invoice, or '' */
function freeMarkHTML(kind, item, sample) {
  var word = kind === 'tax' && !item.rate ? freeWordOf(sample, item.index) : '';
  return word ? '   <span data-testid="slip-free">' + esc(word) + '</span>' : '';
}
/** does THE PACK'S OWN tax-invoice rule (taxInvoice — the call the till's invoiceRule makes) ask for the buyer's identity at this total? The amount is never written here. */
function packAsksBuyer(sample, hasTaxId, currency) {
  var pack = shopPackOf();
  if (!pack || typeof pack.taxInvoice !== 'function') return false;
  var totalMinor = Math.round(sample.money.total * Math.pow(10, CBMoney.decimals(currency)));
  return !!pack.taxInvoice(totalMinor, { buyer_registered: hasTaxId }).buyer_identity;
}
/** the sample buyer as the page holds it: the name unless it is the walk-in (who names nobody), the tax id upper-cased and trimmed; '' for each that is absent */
function buyerFacts(bill) {
  var buyer = (bill && bill.customer) || {},
    name = String(buyer.name || '').trim();
  return { name: name === 'Walk-in' ? '' : name, taxId: String(buyer.tax_id || '').trim().toUpperCase() };
}
/** GAP 1 (AU document gallery, buyer_identity): the buyer's line — name and the pack's tax-id word, joined as the engine's invoice.build words.buyer_line joins them — when the pack asks for it and the buyer is named; '' otherwise */
function buyerLineOf(sample, bill) {
  var buyer = buyerFacts(bill),
    idPart = buyer.taxId ? signature.tax.id_word + ' ' + buyer.taxId : '';
  return (buyer.name || idPart) && packAsksBuyer(sample, !!buyer.taxId, bill.currency) ? [buyer.name, idPart].filter(Boolean).join(' · ') : '';
}
