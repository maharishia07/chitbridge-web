/* ADOPTED BUNDLE from chitbridge-engines · bank-entry-rated v1.160.0 + bank-entry-takings v1.182.0 + bank-entry v1.182.0 — DO NOT EDIT HERE. Each part below is a release, unchanged. */
/* ADOPTED from chitbridge-engines v1.160.0 · bank-entry-rated · sha256 05f6b361d0d05d54b4c186870b0e647bbc7674aa68105cb37d106339aa237c29 — DO NOT EDIT HERE. Change it in chitbridge-engines, release a version, then run tools/adopt.cjs. */
/**
 * src/bank-entry-rated.js — the rated-purchase steps of a bank line's tax, for a pack with several tax heads (FIN-new-1)
 * OWNER cb-finance
 * RISK money
 * OWNS returnTax (a sales return: the refund's legs per head from the ORIGINAL sale's kind and supply, through the same splitter) · outputTax (money IN on a rated pack: the output tax per head, CGST + SGST or IGST by the supply, through the one splitter handed in; waits when the state is not known) · taxKinds (what a person may answer as the tax kind of a purchase line, in the pack's own words) · ratedPack (does this pack take its purchase tax by rate and supplier) · billTax (the books' own bill laid on the event: the heads, the tax, the amount left) · the dated rate menu, the pack's supply kinds and the heads the bill carries.
 * CALLED BY bank-entry.js (taxOf_ → billTax, outputTax, taxKindAsked_ → ratedPack, its export taxKinds) · nothing else reads it.
 * FLOW rate and supplier named → rateKindOf_ (the pack's own dated menu, never a rate it does not list) → emptyBillTax_ → layBill_ (the heads the books' preview split) → { event, tax }.
 * ONE calculation: no tax is worked here. The tax is the books' own answer (ctx.heads); this only lays it on the event, and a bill that does not add up to the bank's figure is not laid.
 * CARD 16-finance/bank-reconciliation-and-bank-rail.
 */
(function (root) {
  'use strict';
  /** the tax-packs engine, from node or from the page's global (a hard need of this engine, declared in engines.json) */
  function taxPacks_() {
    var scope = typeof globalThis !== 'undefined' ? globalThis : root;
    if (scope.CBTaxPacks && typeof scope.CBTaxPacks === 'object' && Object.keys(scope.CBTaxPacks).length) return scope.CBTaxPacks;
    return typeof require === 'function' ? require('./tax-packs') : null;
  }
  /** the tax engine, from the page's global or from node (a hard need, declared in engines.json): a page has no require, so a node-only load would leave every taxed income line waiting for its state */
  function taxEngine_() {
    var scope = typeof globalThis !== 'undefined' ? globalThis : root;
    if (scope.CBTax && typeof scope.CBTax === 'object' && Object.keys(scope.CBTax).length) return scope.CBTax;
    return typeof require === 'function' ? require('./tax') : null;
  }
  /** the pack's dated rate menu on a day (read by tax-packs), or null when the pack has none */
  function datedMenu_(tax, day) {
    if (!Array.isArray(tax.rate_menu) || !tax.rate_menu.length) return null;
    var packs = taxPacks_();
    return packs && packs.menuAsOf ? packs.menuAsOf(tax, day) : null;
  }
  /** the rates a pack with several tax heads names on the line's day (its dated rate menu, read by tax-packs); [] when it has none */
  function menuRates_(pack, day) {
    var tax = pack && pack.tax;
    if (!tax) return [];
    var menu = datedMenu_(tax, day),
      rates = menu && Array.isArray(menu.rates) ? menu.rates : tax.rates || [];
    return rates.filter(function (rate) { return typeof rate === 'number'; });
  }
  /** the supply kinds a pack names ({} when it names none) */
  function supplyKindsOf_(pack) {
    return (pack && pack.tax && pack.tax.supplyKinds) || {};
  }
  /** a kind a pack names, as the line carries it: its id, rate and whether its tax is claimable */
  function namedKind_(id, kind) {
    return { id: id, rate: Number(kind.rate) || 0, credit: !!kind.credit };
  }
  /** FIN-new-1: a pack with SEVERAL tax heads (India) names no kind for a taxed purchase, the person names the RATE as 'gst_<rate>' from the pack's own dated menu; its zero kinds (nil, exempt, non_gst) are the pack's supplyKinds. → { id, rate, credit } | null (never a rate the pack does not list) */
  function rateKindOf_(pack, name, day) {
    var kinds = supplyKindsOf_(pack),
      hit = /^gst_(\d+(?:\.\d+)?)$/.exec(String(name)),
      rate = hit ? Number(hit[1]) : 0;
    if (kinds[name]) return namedKind_(name, kinds[name]);
    if (!(rate > 0) || menuRates_(pack, day).indexOf(rate) < 0) return null;
    return { id: name, rate: rate, credit: true };
  }
  /** whether a pack takes its purchase tax by the rate and the supplier (several tax heads), not by a kind of one head */
  function ratedPack_(pack) {
    return !!pack && Array.isArray(pack.taxHeads) && pack.taxHeads.length > 1 && !!(pack.tax && pack.tax.supplyKinds);
  }
  /**
   * taxKinds(pack, day) → [{ id, name, rate }]: what a person may answer as the tax kind of a purchase line, in the pack's own words. One head: its supply kinds. Several heads: its zero kinds, then one 'gst_<rate>' per rate of its dated menu above nothing.
   */
  function taxKinds(pack, day) {
    var kinds = supplyKindsOf_(pack),
      out = Object.keys(kinds).map(function (id) { return { id: id, name: kinds[id].name, rate: Number(kinds[id].rate) || 0 }; });
    if (!ratedPack_(pack)) return out;
    var scheme = pack.tax.scheme || ''; /* the pack's own name of its tax (India: GST), never typed here */
    return out.concat(menuRates_(pack, day).filter(function (rate) { return rate > 0; }).map(function (rate) { return { id: 'gst_' + rate, name: scheme + ' ' + rate + '%', rate: rate }; }));
  }
  /** the tax a rated purchase line carries before anything is asked: the rate, its claimability, and every answer still empty */
  function emptyBillTax_(kind, ctx) {
    return { kind: kind.id, rate: kind.rate, tax_minor: 0, credit: kind.credit, direction: 'input', basis: ctx.basis || null, invoice: null, invoice_answer: null, door: null, supplier_answer: null, supplier_gstin: null, heads: null, gross_minor: ctx.minor };
  }
  /** the bill's tax in minor units: CGST + SGST + IGST + cess, each as the books' preview split it */
  function headsTotalMinor_(bill, scale) {
    return Math.round(((Number(bill.cgst) || 0) + (Number(bill.sgst) || 0) + (Number(bill.igst) || 0) + (Number(bill.cess) || 0)) * scale);
  }
  /** the heads the books' bill carries (cgst, sgst, igst, cess, only the ones above zero) at the line's rate */
  function headsOf_(bill, rate) {
    var head = { rate: rate };
    ['cgst', 'sgst', 'igst', 'cess'].forEach(function (name) { if (Number(bill[name]) > 0) head[name] = Number(bill[name]); });
    return head;
  }
  /** the books' bill laid on the event: the tax and the heads, the amount left after the tax; nothing is laid when the bill does not add up to the bank's figure */
  function layBill_(posted, taxRow, ctx) {
    var bill = ctx.heads,
      scale = Math.pow(10, ctx.decimals);
    if (!bill) return { event: posted, tax: taxRow };
    var head = headsOf_(bill, taxRow.rate);
    taxRow.tax_minor = headsTotalMinor_(bill, scale);
    if (Math.round(Number(bill.taxable) * scale) + taxRow.tax_minor !== ctx.minor) return { event: posted, tax: Object.assign(taxRow, { heads_off: true, tax_minor: 0 }) }; /* the books' bill does not add up to the bank's figure: nothing is laid, the line says so */
    taxRow.heads = head;
    posted.amount = (ctx.minor - taxRow.tax_minor) / scale;
    posted.input_tax = head;
    return { event: posted, tax: taxRow };
  }
  /**
   * FIN-new-1: a purchase line of a RATED pack (India). The tax is the BOOKS' own answer, never worked here: the person names the rate and the supplier's tax number (or "no number, no credit"), the books' preview splits it by the two
   * states (CGST + SGST or IGST) and hands the heads back as ctx.heads ({ taxable, cgst, sgst, igst, cess, total }, the bill the preview built); this only lays them on the event. No number: asked (door 'bill', supplier_answer null).
   */
  function billTaxOf_(event, ctx, kindName) {
    var kind = rateKindOf_(ctx.pack, kindName, event.date);
    if (!kind) return { event: event, tax: null };
    var posted = Object.assign({}, event),
      taxRow = emptyBillTax_(kind, ctx);
    delete posted.tax_kind;
    if (!(kind.rate > 0)) return { event: posted, tax: taxRow };
    taxRow.door = 'bill';
    var said = ctx.supplier || null;
    if (said && said.none) return { event: posted, tax: Object.assign(taxRow, { credit: false, supplier_answer: 'none' }) };
    if (!said || !said.gstin) return { event: posted, tax: taxRow };
    Object.assign(taxRow, { supplier_answer: 'gstin', supplier_gstin: said.gstin });
    return layBill_(posted, taxRow, ctx);
  }
  /** the tax a rated INCOME line carries: the purchase row turned to the output direction, its door 'supply' (the state decides CGST + SGST or IGST) */
  function emptyOutputTax_(kind, ctx) {
    return Object.assign(emptyBillTax_(kind, ctx), { credit: false, direction: 'output', door: 'supply', supply: null, place_of_supply: null });
  }
  /** the supply of a money-in line, decided ONCE by tax.supplyType over the shop's state and the place of supply the caller settled (the caller fills a missing customer state with the shop's and tags it assumed: this engine parses no tax number); a plain ctx.supply still stands when no place is handed in → { supply, place } */
  function supplyOf_(ctx) {
    var place = ctx.place_of_supply && ctx.place_of_supply.state ? ctx.place_of_supply : null,
      engine = place ? taxEngine_() : null;
    if (!place || !engine) return { supply: ctx.supply, place: null };
    return { supply: engine.supplyType(ctx.shop_state, place.state), place: { state: String(place.state), source: place.source || 'given', assumed: place.assumed === true } };
  }
  /**
   * money IN on a rated pack (India): the line's output tax per head, through the ONE splitter handed in (bank-entry splitOf_). The supply (ctx.supply 'intra' | 'inter', decided by the caller from the shop's state and the place of supply) picks CGST + SGST or IGST;
   * any other answer lays NO tax and the line waits (billNeed 'place_of_supply'), never a taxed income line posted untaxed. A shop that may not collect (ctx.input_credit === false) is all income, no tax.
   */
  function outputTaxOf_(event, ctx, kindName, split) {
    var kind = rateKindOf_(ctx.pack, kindName, event.date);
    if (!kind) return { event: event, tax: null };
    var posted = Object.assign({}, event),
      taxRow = emptyOutputTax_(kind, ctx);
    delete posted.tax_kind;
    if (!(kind.rate > 0) || ctx.input_credit === false) return { event: posted, tax: Object.assign(taxRow, { door: null }) };
    var where = supplyOf_(ctx);
    if (where.supply !== 'intra' && where.supply !== 'inter') return { event: posted, tax: taxRow };
    ctx = Object.assign({}, ctx, { supply: where.supply });
    taxRow.place_of_supply = where.place;
    var scale = Math.pow(10, ctx.decimals),
      parts = split(ctx.minor / scale, kind.rate, ctx.currency, ctx.supply);
    if (!parts || !parts.heads) return { event: event, tax: null };
    var head = headsOf_({ cgst: parts.heads.cgst, sgst: parts.heads.sgst, igst: parts.heads.igst }, kind.rate);
    taxRow.tax_minor = Math.round(parts.tax * scale);
    taxRow.supply = ctx.supply;
    taxRow.heads = head;
    posted.amount = (ctx.minor - taxRow.tax_minor) / scale; /* amount + tax is exactly the bank's figure */
    posted.output_tax = head;
    return { event: posted, tax: taxRow };
  }
  /**
   * a SALES RETURN on a rated pack (India): the legs of the refund per head, from the kind of the ORIGINAL sale (ctx.sale_kind: gst_<rate> or a zero kind), through the ONE splitter handed in, the same one outputTax uses.
   * ctx.supply ('intra' | 'inter') is the original sale's own; any other answer lays no heads and the tax record waits (door 'supply', billNeed 'place_of_supply'). A zero kind, or a shop that collects no tax (ctx.collects === false), is all sales return, no tax legs.
   * returns { by_rate: [row], tax } or null (a kind the pack does not list, or a splitter that is not there): never a default kind.
   */
  function returnTaxOf_(ctx, split) {
    var kind = ctx.sale_kind ? rateKindOf_(ctx.pack, ctx.sale_kind, ctx.rate_day || ctx.date) : null;
    if (!kind) return null;
    var scale = Math.pow(10, ctx.decimals),
      taxRow = emptyOutputTax_(kind, ctx);
    if (ctx.collects === false) return { by_rate: [{ taxable: ctx.minor / scale }], tax: null };
    if (!(kind.rate > 0)) return { by_rate: [{ rate: 0, taxable: ctx.minor / scale }], tax: Object.assign(taxRow, { door: null }) };
    if (ctx.supply !== 'intra' && ctx.supply !== 'inter') return { by_rate: [{ rate: kind.rate, taxable: ctx.minor / scale }], tax: taxRow };
    var parts = split(ctx.minor / scale, kind.rate, ctx.currency, ctx.supply);
    if (!parts || !parts.heads) return null;
    taxRow.tax_minor = Math.round(parts.tax * scale);
    taxRow.supply = ctx.supply;
    taxRow.heads = headsOf_({ cgst: parts.heads.cgst, sgst: parts.heads.sgst, igst: parts.heads.igst }, kind.rate);
    return { by_rate: [Object.assign({ taxable: (ctx.minor - taxRow.tax_minor) / scale }, taxRow.heads)], tax: taxRow };
  }
  /**
   * FIN-175 slice 1: money IN from a named customer with no open invoice, taken as a SALE on a rated pack. The legs are returnTaxOf_'s (ONE rule, per head through the one splitter); the only difference is the door: no kind named by the owner = the line WAITS (door 'sale_kind', billNeed 'sale_tax_kind'), never a default rate and never silently untaxed.
   */
  function saleTaxOf_(ctx, split) {
    var scale = Math.pow(10, ctx.decimals);
    if (ctx.registration_unknown) return { by_rate: [{ taxable: ctx.minor / scale }], tax: { kind: null, rate: null, tax_minor: 0, credit: false, direction: 'output', door: 'registration', basis: ctx.basis || null, invoice: null, invoice_answer: null } }; /* critic 19 Dec: an unconfirmed registration lays no tax and WAITS, never taken as collecting */
    if (!ctx.sale_kind) return { by_rate: [{ taxable: ctx.minor / scale }], tax: { kind: null, rate: null, tax_minor: 0, credit: false, direction: 'output', door: 'sale_kind', basis: ctx.basis || null, invoice: null, invoice_answer: null } };
    var where = supplyOf_(ctx),
      legs = returnTaxOf_(Object.assign({}, ctx, { supply: where.supply }), split);
    if (legs && legs.tax && where.place) legs.tax.place_of_supply = where.place;
    return legs;
  }
  /** what a rated line still waits for, asked before anything else: a sale's place of supply; a purchase's supplier number (or 'no number, no credit'), then the tax split by the books; undefined when it waits for none */
  function billNeedOf_(tax) {
    if (tax.door === 'registration') return 'registration';
    if (tax.door === 'sale_kind') return 'sale_tax_kind'; /* a sale's tax kind, asked of the owner before the pack's default stands (bank-entry-takings) */
    if (tax.door === 'supply') return tax.supply ? undefined : 'place_of_supply';
    if (tax.door !== 'bill') return undefined;
    if (!tax.supplier_answer) return 'supplier_gstin';
    return tax.supplier_answer === 'gstin' && !tax.heads ? 'tax_heads' : undefined;
  }

  var EXPORTS = { taxKinds: taxKinds, ratedPack: ratedPack_, billTax: billTaxOf_, outputTax: outputTaxOf_, returnTax: returnTaxOf_, saleTax: saleTaxOf_, billNeed: billNeedOf_ };
  /* ⭐ ONE FILE, EVERY HOST: node takes module.exports; a page takes window.CBBankEntryRated. */
  if (typeof module !== 'undefined' && module.exports) module.exports = EXPORTS;
  if (root && typeof root.window !== 'undefined') root.window.CBBankEntryRated = EXPORTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* ADOPTED from chitbridge-engines v1.182.0 · bank-entry-takings · sha256 0f8a1d98152cd2fb3f4dcf6a3d6e55884bf6298178d59ab329f80edae37accfa — DO NOT EDIT HERE. Change it in chitbridge-engines, release a version, then run tools/adopt.cjs. */
/**
 * src/bank-entry-takings.js — A BANK FIGURE TAKEN AS SALES: card takings paid in (W-56) and a named customer's sale paid by bank (B2)
 * OWNER cb-finance
 * RISK money and tax
 * OWNS listed · ownMoneyIn (money in that is a sale with no invoice, or the owner's own) · takingsOf (the ONE rule: a bank figure as a sale at the rate of the kind the owner NAMED (ctx.sale_kind, a zero kind allowed), else the pack's one taxable rate shown as a proposal that waits when ctx.ask_kind; tax-inclusive) · cardSales (the walk-in sales entry for a card settlement with no takings to clear) · customerSale (the sale_bill entry for money in from a named, existing customer with no open invoice) · salesReturn (the return entry for a refund paid out to a customer, the legs of the ORIGINAL sale's kind)
 * CALLED BY bank-entry.js (cardSales, customerSale, handing in its own tax splitter) · bank-recon.js reaches them through bank-entry.
 * FLOW ctx { pack, currency, minor (the line, tax included), decimals, date, basis, collects, party? } → takingsOf → { by_rate: [row], tax } → the existing posting event (walkin_day, sale_bill) the caller composes through posting.post.
 * ONE calculation: no rate is written here and no tax is divided here. The rate is the pack's `taxable` supply kind and the sum is the tax engine's splitLineTax, handed in by bank-entry (split) so the one splitter stays one.
 * CARD 16-finance/bank-reconciliation-and-bank-rail.
 */
(function (root) {
  'use strict';
  /** a pack with exactly ONE tax head and supply kinds (AU, NZ, AE, JP) */
  function oneHeadPack_(pack) {
    return !!pack && typeof pack.supplyKindOf === 'function' && Array.isArray(pack.taxHeads) && pack.taxHeads.length === 1;
  }
  /** ctx.ask_kind: the sheet asks the kind before the pack's default is taken as said (opt-in until every caller sends sale_kind): the tax record's door says what it waits for */
  function askDoor_(chosen, ctx) {
    return !chosen.told && ctx.ask_kind ? 'sale_kind' : null;
  }
  /** the kind a sale is taken at: the one the owner NAMED (ctx.sale_kind; a zero kind is an answer: GST-free, exempt), else the pack's own default kind (taxable AU, NZ; standard AE, JP) shown as a proposal only; null when neither can be taken */
  function saleKindOf_(pack, ctx) {
    var told = ctx.sale_kind ? pack.supplyKindOf({ supply_kind: ctx.sale_kind }) : null,
      kind = told || (ctx.strict_kind ? null : pack.supplyKindOf({})); /* strict_kind: a return never falls back to the pack's default */
    return kind && (told || kind.rate > 0) ? { kind: kind, told: !!told } : null;
  }
  /** a sale the owner named a zero-rated kind for: the whole figure is sales, a tax record of rate 0 (no tax is given a sale that never charged it) */
  function zeroTakings_(kind, ctx) {
    return { by_rate: [{ rate: 0, taxable: ctx.minor / Math.pow(10, ctx.decimals) }], tax: { kind: kind.id, rate: 0, tax_minor: 0, credit: false, direction: 'output', basis: ctx.basis || null, invoice: null, invoice_answer: null } };
  }
  /**
   * takingsOf(ctx, split) → { by_rate: [row], tax } | null: a bank figure taken as a sale at the pack's ONE taxable rate, tax-inclusive through `split(gross, rate, currency)` (bank-entry's splitOf_); null when the pack has no single taxable head or no rate.
   * A shop that collects no tax (ctx.collects === false) is all sales: tax null.
   */
  function takingsOf(ctx, split) {
    var pack = ctx && ctx.pack;
    if (!oneHeadPack_(pack)) return null;
    var chosen = saleKindOf_(pack, ctx);
    if (!chosen) return null;
    var kind = chosen.kind,
      scale = Math.pow(10, ctx.decimals);
    if (ctx.collects === false) return { by_rate: [{ taxable: ctx.minor / scale }], tax: null };
    if (!(kind.rate > 0)) return zeroTakings_(kind, ctx);
    var parts = split(ctx.minor / scale, kind.rate, ctx.currency);
    if (!parts) return null;
    var taxMinor = Math.round(parts.tax * scale),
      row = { rate: kind.rate, taxable: (ctx.minor - taxMinor) / scale };
    row[pack.taxHeads[0]] = parts.tax;
    return { by_rate: [row], tax: { kind: kind.id, rate: kind.rate, tax_minor: taxMinor, credit: false, direction: 'output', basis: ctx.basis || null, invoice: null, invoice_answer: null, door: askDoor_(chosen, ctx) } };
  }
  /**
   * cardSales(ctx, split) → { event, tax } | null: W-56 (walk 3 Dec). A card / EFTPOS settlement paid into the bank when the books hold NO card takings to clear is the takings themselves: a walk-in sales entry (Dr bank the whole figure, Cr sales, Cr output tax), never Dr bank / Cr clearing.
   * null when the pack cannot say it: the caller keeps the clearing proposal.
   */
  function cardSales(ctx, split) {
    var takings = takingsOf(ctx, split);
    if (!takings) return null;
    return { event: { type: 'walkin_day', date: ctx.date, currency: ctx.currency, modes: { bank: ctx.minor / Math.pow(10, ctx.decimals) }, by_rate: takings.by_rate }, tax: takings.tax };
  }
  /**
   * customerSale(ctx, split, ratedSale) → { event, tax } | null: B2. Money in from a NAMED, EXISTING customer with no open invoice is a new sale paid by bank: the existing sale_bill event (Dr bank the whole figure, Cr sales, Cr output tax; the customer is on the entry and nets to nil). null when the pack cannot say it or no party is named.
   */
  function customerSale(ctx, split, ratedSale) {
    var takings = ctx.rated ? (ratedSale ? ratedSale(ctx, split) : null) : takingsOf(ctx, split); /* a pack with several tax heads (India) lays the sale per head: the rated engine, the same splitter */
    if (!takings || !ctx.party) return null;
    return { event: { type: 'sale_bill', party: ctx.party, date: ctx.date, currency: ctx.currency, by_rate: takings.by_rate, paid: { bank: ctx.minor / Math.pow(10, ctx.decimals) } }, tax: takings.tax };
  }
  /**
   * salesReturn(ctx, split, ratedReturn) → { event, tax } | null: FIN-new-2 (Athi 4 Dec 2026: a refund paid to a customer from a bank line is a SALES RETURN), 13 Dec 2026: of a NAMED sale. Money OUT to a customer is the existing `return` event with the bank as the refund (Dr sales returns · Dr output tax per head · Cr bank), so sales and the output tax both fall.
   * The tax kind is the ORIGINAL sale's (ctx.sale_kind), never the pack's default and never asked: a pack with several tax heads (India) is laid per head by `ratedReturn` (bank-entry-rated.returnTax, handed in by bank-entry), a one-head pack by takingsOf with the kind held strict.
   * null when no party or no sale kind is given, the kind is not the pack's, or the pack cannot say it (a rated pack with no rated engine: never one head).
   */
  function salesReturn(ctx, split, ratedReturn) {
    if (!ctx.party || !ctx.sale_kind) return null;
    var takings = ctx.rated ? (ratedReturn ? ratedReturn(ctx, split) : null) : takingsOf(Object.assign({}, ctx, { strict_kind: true }), split);
    if (!takings) return null;
    return { event: { type: 'return', party: ctx.party, date: ctx.date, currency: ctx.currency, by_rate: takings.by_rate, refund: { bank: ctx.minor / Math.pow(10, ctx.decimals) } }, tax: takings.tax };
  }
  /**
   * moneyInItems(pack) (inside listed) → the two answers of bank-entry.whatIsThis for money that is the shop's own: a sale with no invoice (the api's kind bank_sale) and the owner's money put in (kind capital).
   * Which of them a country offers is the pack's own bank.money_in; a pack without it offers nothing.
   */
  function moneyInItems(pack) {
    var offers = (pack && pack.bank && pack.bank.money_in) || [];
    var ledger = function (role) {
      return (pack.ledgers || []).filter(function (one) { return one.role === role; }).map(function (one) { return { role: one.role, code: one.code, name: one.name }; });
    };
    return [
      { id: 'sale', words: 'Sales', side: 'in', event: 'walkin_day', ask: null, accounts: ledger('sales'), fixed: 'sales', own: true },
      { id: 'owner_capital', words: "Owner's money put in", side: 'in', event: 'manual', ask: null, accounts: ledger('capital'), fixed: 'capital', own: true }
    ].filter(function (one) { return offers.indexOf(one.id) >= 0; });
  }
  /** the closed list with the two money-in answers after the income ones, less what the api refuses this person (handed in by the caller: the engine never decides a right) */
  function listed(items, pack, refused, notOffered) {
    return items.slice(0, 2).concat(moneyInItems(pack), items.slice(2)).filter(function (item) {
      var shut = (refused || []).indexOf(item.id) >= 0;
      if (shut) notOffered.push({ id: item.id, words: item.words, why: 'not offered to this person' });
      return !shut;
    });
  }
  /** a sale with no tax on it: the whole figure is sales; `kind` names the pack's zero kind the person picked (its own sales ledger), absent when the shop charged none */
  function untaxedSale_(ctx, gross, kind) {
    var row = { rate: 0, taxable: gross };
    if (kind) row.kind = kind;
    return { by_rate: [row], tax: kind ? { kind: kind, rate: 0, tax_minor: 0, credit: false, direction: 'output', basis: ctx.basis || null, invoice: null, invoice_answer: null } : null };
  }
  /** a shop that collects no tax, or money of a day before its registration began */
  function chargesNone_(ctx) {
    return ctx.collects === false || (!!ctx.registered_on && String(ctx.date) < String(ctx.registered_on));
  }
  /** whether the pack keeps a sales ledger for the zero kind named */
  function salesLedgerOf_(ctx) {
    return (ctx.pack.ledgers || []).some(function (one) { return one.role === 'sales_' + ctx.sale_kind; });
  }
  /** the sale's rows at the tax kind the person named, never an assumed one; a zero kind only where the pack keeps a sales ledger for it */
  function namedSale_(ctx, gross, split) {
    if (chargesNone_(ctx)) return untaxedSale_(ctx, gross, null);
    if (!ctx.sale_kind) return { why: "say the tax kind for this line, from the pack's own list; it is never assumed" };
    var takings = takingsOf(Object.assign({}, ctx, { collects: true, strict_kind: true, ask_kind: false }), split);
    var zero = !!takings && !(takings.tax.rate > 0);
    if (!takings || (zero && !salesLedgerOf_(ctx))) return { why: 'that tax kind is not one a sale can be taken at here' };
    return zero ? untaxedSale_(ctx, gross, ctx.sale_kind) : takings;
  }
  /**
   * ownMoneyIn(kind, ctx, split) → { event, tax } | { why }: the existing walkin_day event (a sale) or the owner's manual Receipt entry (Dr bank / Cr capital, no tax). ctx as takingsOf, plus registered_on: a day before it is a sale with no tax.
   */
  function ownMoneyIn(kind, ctx, split) {
    var gross = ctx.minor / Math.pow(10, ctx.decimals);
    if (kind === 'owner_capital') return { event: { type: 'manual', owner: true, capital: true, voucher_type: 'Receipt', date: ctx.date, currency: ctx.currency, lines: [{ account: 'bank', dr: gross, cr: 0 }, { account: 'capital', dr: 0, cr: gross }] }, tax: null };
    var sale = namedSale_(ctx, gross, split);
    if (sale.why) return sale;
    return { event: { type: 'walkin_day', date: ctx.date, currency: ctx.currency, modes: { bank: gross }, by_rate: sale.by_rate }, tax: sale.tax };
  }
  var EXPORTS = { takingsOf: takingsOf, cardSales: cardSales, customerSale: customerSale, salesReturn: salesReturn, listed: listed, ownMoneyIn: ownMoneyIn };
  /* ⭐ ONE FILE, EVERY HOST: node takes module.exports; a page takes window.CBBankEntryTakings. */
  if (typeof module !== 'undefined' && module.exports) module.exports = EXPORTS;
  if (root && typeof root.window !== 'undefined') root.window.CBBankEntryTakings = EXPORTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* ADOPTED from chitbridge-engines v1.182.0 · bank-entry · sha256 45067d4b8c6465dd37fd84ad0ec7bf097c1628351cf5887d1d163085e8b92b45 — DO NOT EDIT HERE. Change it in chitbridge-engines, release a version, then run tools/adopt.cjs. */
/**
 * bank-entry.js: WHAT A BANK-LINE PROPOSAL'S ENTRY CARRIES: the shape of the entry posting.post composed, and the tax inside a tax-inclusive expense.
 * OWNS cardSales and customerSale (their rule now lives in bank-entry-takings.js; this engine hands in its one tax splitter) · whatIsThis (the CLOSED list a person answers for a line with no payee: each answer is an EXISTING posting event) · withTax (a taxed expense: the amount worked back through tax.splitLineTax, the tax handed to posting.post as input_tax) · entryOf (the composed entry as a proposal shows it) · newParty (a payee who is no party yet: proposed, never created here) · notAParty (a narration that is an own-account transfer, a tax-office payment or a card settlement: no party, a whatIsThis answer instead).
 * CALLED BY bank-recon.js (base → withTax, finish_ → entryOf) · bank-project.js reads the entry these make and nothing else.
 * FLOW bank statement → books, step "suggest" (docs/16-finance/BANK-TO-BOOKS-REQUIREMENT.md, Critic 14 Nov, item 3). CARD 16-finance/bank-reconciliation-and-bank-rail.
 * ONE calculation: no rate is written here and no tax is divided here. The rate and the credit rule are the pack's supply kind (pack.supplyKindOf), the sum is tax.splitLineTax,
 * the tax-invoice threshold is the pack's taxInvoice row (read on the line's own day by tax-packs.rowAsOf). A pack with no supply kinds, or with more than one tax head, gets no split.
 * An UNKNOWN stays unknown: a line whose kind nothing names carries no tax (never guessed), and the cash-or-accrual basis is not in any pack, so a taxed proposal says `needs: 'gst_basis'`.
 */
(function (root) {
  'use strict';
  var DEPS_ = {},
    LOAD_FAILURES_ = {}; /* why a sibling engine did not load, by file: kept so the caller's null can be explained */
  /** a sibling engine, from node or from the page's global; null when it would not load (the callers then split nothing and say so) */
  function dep_(file, globalName) {
    if (DEPS_[file]) return DEPS_[file];
    var scope = typeof globalThis !== 'undefined' ? globalThis : root;
    if (scope[globalName] && typeof scope[globalName] === 'object' && Object.keys(scope[globalName]).length) return (DEPS_[file] = scope[globalName]);
    if (typeof require === 'function') {
      try {
        return (DEPS_[file] = require(file));
      } catch (loadFailure) {
        LOAD_FAILURES_[file] = String(loadFailure && loadFailure.message);
        return null;
      }
    }
    return null;
  }
  /** the supply kind a proposal is taxed as: ONLY the one the person taught with the rule (event.tax_kind, "the tax code on the rule"); a fee is not taxable or input-taxed by its name. null names none */
  function kindNameOf_(event) {
    return event.tax_kind ? String(event.tax_kind) : null;
  }
  /** the tax-invoice answer for a credit claimed on this amount, on the line's own day; null when the pack keeps no such rule */
  function invoiceNeed_(pack, grossMinor, day) {
    if (typeof pack.taxInvoice !== 'function') return null;
    var rows = pack.tax && pack.tax.taxInvoice && pack.tax.taxInvoice.rows,
      packs = Array.isArray(rows) ? dep_('./tax-packs', 'CBTaxPacks') : null;
    var opt = packs && packs.rowAsOf ? { dated: true, row: packs.rowAsOf(rows, day) } : {};
    var answer = pack.taxInvoice(grossMinor, opt);
    return { required: !!answer.required, cite: answer.cite || null };
  }
  /** the amount and the tax inside it for one tax-inclusive line, through the one splitter; null when the tax engine is not there */
  function splitOf_(grossMajor, rate, currency, supply) {
    var taxEngine = dep_('./tax', 'CBTax');
    if (!taxEngine || typeof taxEngine.splitLineTax !== 'function') return null;
    if (supply === 'intra' || supply === 'inter') return taxEngine.splitLineTax({ net: grossMajor, rate: rate, priceIncludesTax: true, currency: currency, supply: supply, split: true }); /* a pack with several tax heads: the same splitter, the state decides CGST + SGST or IGST (heads on the answer) */
    return taxEngine.splitLineTax({ net: grossMajor, rate: rate, priceIncludesTax: true, currency: currency, supply: 'domestic', split: false });
  }
  /**
   * withTax(event, ctx) → { event, tax }: the event as posting.post should compose it, and what was decided about its tax (null when nothing was). ctx { rule, pack, currency, minor (the amount on the statement, tax included), decimals, basis ('cash' | 'accrual' | undefined) } An `expense` is split as an INPUT tax; an `other_income` (money in coded to an income class) as an OUTPUT tax (B5-04). The event handed in is not touched.
   * tax = { kind, rate, tax_minor, credit, direction: 'input' | 'output', basis, invoice: { required, cite } | null, invoice_answer: 'held' | 'none' | null }. B5-03: ctx.invoice = 'held' (the person holds the tax invoice: the credit stands) | 'none' (no invoice: the whole figure is the expense, no credit) | undefined (asked: bank-recon says needs 'tax_invoice').
   */
  function withTax(event, ctx) {
    return withoutCredit_(taxOf_(amountsOf_(event, ctx), ctx), ctx);
  }
  /** FIN-116: a shop that may not claim input credit (not GST-registered; ctx.input_credit === false) claims none: the whole statement figure is the expense, no tax is split out, the same answer as no tax invoice */
  function withoutCredit_(res, ctx) {
    if (ctx.input_credit !== false || !res.tax || res.tax.direction !== 'input') return res;
    var posted = Object.assign({}, res.event);
    delete posted.input_tax;
    posted.amount = ctx.minor / Math.pow(10, ctx.decimals);
    return { event: posted, tax: Object.assign({}, res.tax, { credit: false, tax_minor: 0, invoice: null, invoice_answer: null, door: null, supplier_answer: null, heads: null }) };
  }
  /** the rated-purchase steps (a pack with several tax heads): their own engine, loaded beside this one */
  function rated_() {
    return dep_('./bank-entry-rated', 'CBBankEntryRated');
  }
  /** whether a pack takes its purchase tax by the rate and the supplier (several tax heads), not by a kind of one head; false when the rated engine is not there */
  function ratedPack_(pack) {
    var rated = rated_();
    return !!rated && rated.ratedPack(pack);
  }
  /** taxKinds(pack, day) → [{ id, name, rate }]: what a person may answer as the tax kind of a purchase line, in the pack's own words. One head: its supply kinds. Several heads: its zero kinds, then one 'gst_<rate>' per rate of its dated menu above nothing. */
  function taxKinds(pack, day) {
    return rated_().taxKinds(pack, day);
  }
  /** what a rated purchase still waits for before the cash-or-accrual word: the supplier's number, then the books' split of the tax; undefined when neither */
  function billNeed(tax) {
    var rated = rated_();
    return rated ? rated.billNeed(tax) : undefined;
  }
  /** the supply kind a person named for a purchase or income line, when the pack has exactly ONE tax head and knows the kind; null otherwise */
  function singleHeadKind_(pack, kindName) {
    if (!kindName || typeof pack.supplyKindOf !== 'function' || !Array.isArray(pack.taxHeads) || pack.taxHeads.length !== 1) return null;
    return pack.supplyKindOf({ supply_kind: kindName }) || null;
  }
  /** B5-03: the tax invoice step of a claimable purchase: the need the pack states, then the person's answer; true when "no invoice" ends the credit (the whole figure is the expense), false otherwise */
  function invoiceStep_(tax, pack, ctx, date) {
    if (tax.credit) tax.invoice = invoiceNeed_(pack, ctx.minor, date);
    var needed = !!tax.invoice && !!tax.invoice.required;
    if (needed && ctx.invoice === 'none') {
      Object.assign(tax, { credit: false, invoice_answer: 'none' });
      return true;
    }
    if (needed && ctx.invoice === 'held') tax.invoice_answer = 'held';
    return false;
  }
  /** the tax a one-head purchase or income line carries before any answer: the kind's rate, whether its tax is claimable (money out only) and the direction */
  function openTax_(kind, income, ctx) {
    return { kind: kind.id, rate: kind.rate, tax_minor: 0, credit: !income && !!kind.credit, direction: income ? 'output' : 'input', basis: ctx.basis || null, invoice: null, invoice_answer: null };
  }
  /** a rated pack's line: a purchase takes the books' bill (input tax), money in the output tax per head through the same splitter handed in */
  function ratedTaxOf_(event, ctx, kindName, income) {
    return income ? rated_().outputTax(event, ctx, kindName, splitOf_) : rated_().billTax(event, ctx, kindName);
  }
  function taxOf_(event, ctx) {
    var income = !!event && event.type === 'other_income',
      kindName = event && (event.type === 'expense' || income) ? kindNameOf_(event) : null,
      pack = ctx.pack;
    if (kindName && ratedPack_(pack)) return ratedTaxOf_(event, ctx, kindName, income);
    var kind = singleHeadKind_(pack, kindName);
    if (!kind) return { event: event, tax: null };
    var posted = Object.assign({}, event),
      taxRow = openTax_(kind, income, ctx);
    delete posted.tax_kind;
    if (!(kind.rate > 0)) return { event: posted, tax: taxRow };
    var scale = Math.pow(10, ctx.decimals);
    if (invoiceStep_(taxRow, pack, ctx, posted.date)) return { event: posted, tax: taxRow }; /* B5-03: no tax invoice, no credit: the whole figure is the expense */
    var split = splitOf_(ctx.minor / scale, kind.rate, ctx.currency);
    if (!split) return { event: event, tax: null };
    var head = {};
    head[pack.taxHeads[0]] = split.tax;
    taxRow.tax_minor = Math.round(split.tax * scale);
    posted.amount = (ctx.minor - taxRow.tax_minor) / scale; /* what is left of the statement figure, so amount + tax is always exactly the bank's figure */
    posted[income ? 'output_tax' : 'input_tax'] = Object.assign({ rate: kind.rate }, head); /* B5-04: money in carries the tax it collected through posting's output-tax path, the mirror of the expense's input tax */
    return { event: posted, tax: taxRow };
  }
  /** the entry posting.post composed, as the proposal shows it: its lines, whether Dr equals Cr, its totals and voucher type, in the owner-made series MJ */
  function entryOf(posted) {
    var debitTotal = 0,
      creditTotal = 0;
    posted.lines.forEach(function (item) {
      debitTotal += item.dr_minor;
      creditTotal += item.cr_minor;
    });
    return {
      lines: posted.lines.map(function (item) {
        return { code: item.code, account: item.account, party: item.party || null, dr_minor: item.dr_minor, cr_minor: item.cr_minor };
      }),
      balanced: debitTotal === creditTotal,
      dr_minor: debitTotal,
      cr_minor: creditTotal,
      voucher: posted.voucher,
      series: 'MJ'
    };
  }
  /** the words a statement puts after a payee's name (the document it paid): BILL and INVOICE always; INV only when a name is left. Dropped from the END only, never inside ("Bill's Plumbing" stays), never the last word left. ONE helper for the name shown (cleanName_) and the name compared (nameKey_) */
  function withoutTrailing_(words) {
    var list = words.slice();
    while (list.length > 1 && ['BILL', 'INVOICE', 'INV'].indexOf(String(list[list.length - 1]).toUpperCase()) >= 0) list.pop();
    return list;
  }
  var LEGAL_WORDS_ = ['PTY', 'LTD', 'LIMITED', 'INC', 'CO', 'COMPANY', 'THE', 'AND'];
  /** a party name as it is compared: upper case, letters and digits only, the legal-form words left out ("Smith Pty Ltd" and "SMITH" meet) */
  function nameKey_(name) {
    return withoutTrailing_(
      String(name || '')
        .toUpperCase()
        .replace(/&/g, ' AND ')
        .split(/[^A-Z0-9]+/)
        .filter(function (word) {
          return word && LEGAL_WORDS_.indexOf(word) < 0;
        })
    ).join(' ');
  }
  /** how alike two normalised names are, 0..1: the Dice coefficient on character pairs (the same measure web csv-preflight uses; the engine cannot import it) */
  function likeness_(left, right) {
    var pairs = function (text) {
      var flat = text.replace(/ /g, ''),
        out = [];
      for (var at = 0; at < flat.length - 1; at++) out.push(flat.slice(at, at + 2));
      return out;
    };
    if (left === right) return 1;
    var first = pairs(left),
      second = pairs(right),
      total = first.length + second.length,
      shared = 0;
    first.forEach(function (pair) {
      var found = second.indexOf(pair);
      if (found >= 0) {
        shared++;
        second.splice(found, 1);
      }
    });
    return total ? (2 * shared) / total : 0;
  }
  var NEAR_AT_ = 0.6;
  /** the parties whose name is near this one, best first (at most three): [{ id, name, kind, score }] */
  function didYouMean_(key, parties) {
    if (!key) return [];
    return (parties || [])
      .map(function (item) {
        return { id: item.id || item.name, name: item.name || item.id, kind: item.kind || null, score: likeness_(key, nameKey_(item.name || item.id)) };
      })
      .filter(function (item) {
        return item.score >= NEAR_AT_;
      })
      .sort(function (left, right) {
        return right.score - left.score;
      })
      .slice(0, 3);
  }
  /** the payee's name as the statement says it: its words that are neither the bank's own nor figures, in capitals-first form; null when nothing is left */
  function cleanName_(narration, ownWords) {
    var shown = /[a-z]/.test(String(narration || ''));
    var words = String(narration || '')
      .split(/[^A-Za-z0-9&]+/)
      .filter(function (word) {
        return word.length >= 2 && !/[0-9]/.test(word) && ownWords.indexOf(word.toUpperCase()) < 0;
      })
      .map(function (word) {
        return shown ? word : word.length <= 4 ? word : word.charAt(0) + word.slice(1).toLowerCase(); /* as the statement wrote it; an all-capitals statement keeps short words (ATO) and title-cases the rest */
      });
    words = withoutTrailing_(words); /* B3: "Electricity Retailer BILL" is the payer "Electricity Retailer" */
    return words.length ? words.join(' ') : null;
  }
  /**
   * newParty(line, { out, parties, ownWords }) → the party a line proposes, or null when the narration names nobody: { status: 'existing', id, name, kind } when the normalised name IS a party's (never proposed new, never in parties_to_create), else { status: 'new', name, kind: 'supplier' | 'customer', basis: 'direction', did_you_mean: [{ id, name, kind, score }] }
   * The kind is DERIVED from the side (money out = supplier, in = customer) and says so (basis), so a screen shows it editable. Near parties are listed FIRST (did_you_mean, cut at 0.6 on character pairs: a near miss like Smith / Smyth scores 0.5 and is NOT offered, a known limit) so the person picks one rather than makes a duplicate; nothing is created here: a new party is the person's confirm. A new ACCOUNT is out for v1.
   */
  function newParty(line, ctx) {
    var name = cleanName_(line && line.narration, ctx.ownWords || []);
    if (!name) return null;
    var same = (ctx.parties || []).filter(function (item) { return nameKey_(item.name || item.id) === nameKey_(name); })[0];
    if (same) return { status: 'existing', id: same.id || same.name, name: same.name || same.id, kind: same.kind || null, did_you_mean: [] };
    return { status: 'new', name: name, kind: ctx.out ? 'supplier' : 'customer', basis: 'direction', did_you_mean: didYouMean_(nameKey_(name), ctx.parties) };
  }
  /** the three things a narration can be before it is a payee, in the order tried: [the pack's keyword category, the whatIsThis id it proposes, the one side it is for (null = either)] */
  var NOT_A_PARTY_ = [
    ['own_transfer', 'transfer', null],
    ['tax_office', 'tax_payment', 'out'],
    ['card_settlement', 'card_settlement', 'in']
  ];
  /** notAParty(text, { rules, out, has }) → { kind, word, ask } or null: the narration names the shop's OWN account, the tax office or the card terminal's payout, so it is no supplier or customer. The WORDS are the pack's (pack.bank.keywords: own_transfer · tax_office · card_settlement, read through bank-recon's rules and its one whole-word test `has`); a pack with none gives null, so the engine stays neutral. kind is an id of whatIsThis(): the line is proposed as that answer (a transfer asks which own account), never as a new party. */
  function notAParty(text, ctx) {
    for (var at = 0; at < NOT_A_PARTY_.length; at++) {
      var row = NOT_A_PARTY_[at],
        word = row[2] && row[2] !== (ctx.out ? 'out' : 'in') ? null : ctx.has(text, (ctx.rules && ctx.rules[row[0]]) || []);
      if (word) return { kind: row[1], word: word, ask: row[1] === 'transfer' ? 'account' : null };
    }
    return null;
  }
  /** the pack the answers are read against: the one given, else the one the options name; null when neither */
  function packOf_(opts) {
    var regulation = dep_('./regulation', 'CBRegulation');
    return (opts && opts.pack) || (regulation && regulation.resolve ? regulation.resolve(opts || {}) : null);
  }
  /** the pack's own accounts of the groups given, as the person picks them: [{ role, code, name }] (no groups given = every row of that list) */
  function accountsIn_(pack, groups, key) {
    return (pack[key || 'ledgers'] || [])
      .filter(function (item) {
        return !groups || groups.indexOf(item.group) >= 0;
      })
      .map(function (item) {
        return { role: item.role, code: item.code, name: item.name };
      });
  }
  /** the owner's drawings from the bank: the existing manual event (owner, Dr Drawings / Cr the bank, no tax) with the statement figure on both lines; the same two lines the api's drawings kind composes (lib/books-manual.js drawings) */
  function drawnOf_(event, ctx) {
    var figure = ctx.minor / Math.pow(10, ctx.decimals);
    return Object.assign({}, event, { lines: [{ account: 'drawings', dr: figure, cr: 0 }, { account: 'bank', dr: 0, cr: figure }] });
  }
  /** the amount-shaped fields a statement line fills: the whole figure of a tax payment goes to its one head, of a loan repayment to the principal (the interest is a later split, never guessed) */
  function amountsOf_(event, ctx) {
    if (event && event.type === 'manual' && event.drawings) return drawnOf_(event, ctx);
    if (!event || (event.type !== 'tax_payment' && event.type !== 'loan_repaid')) return event;
    var figure = ctx.minor / Math.pow(10, ctx.decimals),
      posted = Object.assign({}, event);
    if (event.type === 'loan_repaid') return Object.assign(posted, { principal: figure, interest: 0 });
    posted.heads = {};
    Object.keys(event.heads || {}).forEach(function (head) {
      posted.heads[head] = figure;
    });
    return posted;
  }
  /** what a person cannot say yet, and why: shown by a screen as "later", never offered */
  var LATER_ = [
    { id: 'equipment', words: 'I bought equipment', why: 'an asset is added through the assets door (POST /assets), not a posting event; BKS-ACC-1' }
  ];
  /** the shop's OWN bank-group ledgers the pack does not know (a savings account it added): opts.own_accounts [{ code, name }] → [{ role: null, code, name }], the line's own account left out by the caller (so on the statement of a savings account the pack's role-bank ledger arrives here by its code and is offered for a transfer, BANK-TRANSFER-OTHER-SIDE-1). A transfer to one of them is a `contra` the engine composes through the pack that carries them (packWith_), never a new account. */
  function ownAccounts_(opts, pack, forList) {
    var known = {}, stmt = opts && opts.statement_account, bank = {};
    (pack.ledgers || []).forEach(function (item) { if (forList && stmt && item.role === 'bank') bank[String(item.code)] = true; else known[String(item.code)] = true; }); /* forList (the transfer list): a statement of ANOTHER bank ledger (opts.statement_account { code, name }) may name the pack's role-bank ledger; the pack copy (packWith_) takes the statement's own ledger instead and never repeats the bank */
    return ((opts && opts.own_accounts) || []).concat(!forList && stmt ? [stmt] : [])
      .filter(function (item) { return item && item.code && !item.kind && !known[String(item.code)]; })
      .map(function (item) { return { role: null, code: String(item.code), name: String(item.name || item.code), bank: bank[String(item.code)] || undefined }; });
  }
  /**
   * l2/bank-own-ledgers-1216 (rows 40): the shop's OWN expense or income ledgers (moved in, or added by the owner), offered beside the pack's classes: opts.own_accounts entries { code, name, kind: 'expense' | 'income' }. They are
   * answers of the SAME two items (a cost of the business, money that is not a sale), composed by the same posting event with the ledger's code as the class (posting accepts a shop-added ledger under an expense or income group).
   * An entry without a kind stays a bank-group ledger (a transfer's); one the pack already knows is not repeated.
   */
  function ownPl_(opts, pack, kind) {
    var known = {};
    (pack.ledgers || []).forEach(function (item) { known[String(item.code)] = true; });
    return ((opts && opts.own_accounts) || [])
      .filter(function (item) { return item && item.code && item.kind === kind && !known[String(item.code)]; })
      .map(function (item) { return { role: null, code: String(item.code), name: String(item.name || item.code) }; });
  }
  /** the pack with the shop's own bank-group ledgers added (a copy; the pack itself is not touched): what posting.post needs to compose a contra to one */
  function packWith_(pack, opts) {
    var more = ownAccounts_(opts, pack),
      costs = ownPl_(opts, pack, 'expense'),
      incomes = ownPl_(opts, pack, 'income');
    if (!more.length && !costs.length && !incomes.length) return pack;
    var kinds = (pack.chart && pack.chart.kinds) || {},
      row = function (group) { return function (item) { return { role: undefined, code: item.code, name: item.name, group: group }; }; };
    return Object.assign({}, pack, { ledgers: (pack.ledgers || []).concat(more.map(row(kinds.bank)), costs.map(row(kinds.indirectExpense)), incomes.map(row(kinds.indirectIncome))) });
  }
  /** why an answer is not offered in this country, in words; null when it is */
  function notOfferedWhy_(item, pack) {
    if (item.event === 'tax_payment' && (pack.payHeads || []).length !== 1) return 'this country has several tax heads, so which one is paid would have to be asked; not offered';
    if (item.ask === 'account' && !item.accounts.length) return 'the pack has no account to pick for it';
    return item.fixed && !item.accounts.length ? 'the pack has no ' + item.fixed + ' account' : null;
  }
  /**
   * whatIsThis(opts) → { ok, items, later, not_offered }: THE CLOSED LIST for a line that names no payee ("What is this?"). Nothing here is new: every answer is an EXISTING posting event, from the accounts the pack already has. opts { country | pack, own_accounts? }; item = { id, words, side: 'out' | 'in' | 'both', event: the posting event type, ask: 'account' | null, accounts: [{ role, code, name }] (what the account answer is picked from), fixed: the one account it is, or null } answers to resolve(): { kind: <an id here>, account: <a role or code from that item's accounts> }; an `account` with no kind is an expense (money out) or other income (money in), as before.
   * The tax payment is offered ONLY when the pack has ONE tax head (the whole figure is that head's); PAYG and super have no head, so they are not offered. A loan repayment is the whole figure as principal (the interest split is not asked). The same list is used by resolve(), so a screen and the engine cannot disagree on what may be said.
   */
  function whatIsThis(opts) {
    var pack = packOf_(opts || {});
    if (!pack || !pack.chart || !pack.chart.kinds) return { ok: false, why: 'the regulation pack names no chart, so no answers can be listed', items: [], later: LATER_, not_offered: [] };
    var kinds = pack.chart.kinds,
      money = accountsIn_(pack, [kinds.cash, kinds.bank]).filter(function (item) {
        return item.role !== 'bank';
      }),
      loans = accountsIn_(pack, kinds.loans),
      drawings = accountsIn_(pack, null).filter(function (item) {
        return item.role === 'drawings';
      }),
      shopOwnAccounts = ownAccounts_(opts, pack, true),
      only = function (role) {
        return money.filter(function (item) {
          return item.role === role;
        });
      },
      items = [
        { id: 'expense', words: 'A cost of the business', side: 'out', event: 'expense', ask: 'account', accounts: accountsIn_(pack, null, 'expense_classes').concat(ownPl_(opts, pack, 'expense')), fixed: null },
        { id: 'other_income', words: 'Money that is not a sale', side: 'in', event: 'other_income', ask: 'account', accounts: accountsIn_(pack, null, 'income_classes').concat(ownPl_(opts, pack, 'income')), fixed: null },
        { id: 'transfer', words: 'Moved between my own accounts', side: 'both', event: 'contra', ask: 'account', accounts: money.concat(shopOwnAccounts), fixed: null },
        { id: 'card_settlement', words: 'Card or EFTPOS takings paid to the bank', side: 'in', event: 'contra', ask: null, accounts: only('card'), fixed: 'card' },
        { id: 'cash', words: 'Cash taken out of or paid into the bank', side: 'both', event: 'contra', ask: null, accounts: only('cash'), fixed: 'cash' },
        { id: 'tax_payment', words: 'Tax paid to the tax office', side: 'out', event: 'tax_payment', ask: null, accounts: [], fixed: null, head: (pack.payHeads || [])[0] || null },
        { id: 'park', words: 'I do not know what it is yet (park it in Suspense)', side: 'both', event: 'contra', ask: 'account', accounts: accountsIn_(pack, ['suspense']), fixed: null },
        { id: 'loan_taken', words: 'A loan received', side: 'in', event: 'loan_taken', ask: 'account', accounts: loans, fixed: null },
        { id: 'loan_repaid', words: 'A loan repayment', side: 'out', event: 'loan_repaid', ask: 'account', accounts: loans, fixed: null },
        { id: 'drawings', words: 'I took money out for myself', side: 'out', event: 'manual', ask: null, accounts: drawings, fixed: 'drawings' },
        { id: 'sales_return', words: 'Money paid back to a customer (a sales return)', side: 'out', event: 'return', ask: null, accounts: [], fixed: null }
      ],
      notOffered = [];
    var offered = takings_().listed(items, pack, opts.refused, notOffered).filter(function (item) {
      var why = notOfferedWhy_(item, pack);
      if (why) notOffered.push({ id: item.id, words: item.words, why: why });
      return !why;
    });
    return { ok: true, items: offered, later: LATER_, not_offered: notOffered };
  }
  /** the two ends of a transfer: the statement's own end is 'bank' (the web stands its ledger in), or its CODE when the main bank is named from the statement of another bank ledger (both ends by code) */
  function contraEnds_(chosen, out, opts) {
    var mine = opts && opts.statement_account && chosen.bank ? String(opts.statement_account.code) : 'bank',
      other = chosen.role || chosen.code;
    return out ? { type: 'contra', from: mine, to: other } : { type: 'contra', from: other, to: mine };
  }
  /** the event an answer makes, by the item it names: { event } or { why } (never a guessed account) */
  function eventOfKind_(item, answers, out, opts) {
    var pick = item.fixed || (answers.account == null ? '' : String(answers.account)),
      chosen = item.accounts.filter(function (entry) {
        return entry.role === pick || entry.code === pick;
      })[0];
    if (item.event === 'tax_payment') {
      var heads = {};
      heads[item.head] = 0;
      return { event: { type: 'tax_payment', mode: 'bank', heads: heads } };
    }
    if (item.id === 'drawings' && chosen) return { event: { type: 'manual', owner: true, drawings: true, voucher_type: 'Payment', lines: [] } }; /* amounts are the statement's: drawnOf_ */
    if (item.event === 'return') return { why: 'a refund to a customer is composed from the customer and the line: ask resolve() with the customer' };
    if (!chosen) return { why: 'say which account it is, from the list for "' + item.words + '"' };
    if (item.event === 'expense') return { event: { type: 'expense', class: chosen.role || chosen.code, paid_from: 'bank', tax_kind: answers.tax_kind } };
    if (item.event === 'other_income') return { event: { type: 'other_income', class: chosen.role || chosen.code, into: 'bank', tax_kind: answers.tax_kind } }; /* B5-04: money in names its tax kind too */
    if (item.event === 'contra') return { event: contraEnds_(chosen, out, opts) };
    return { event: item.event === 'loan_taken' ? { type: 'loan_taken', loan: chosen.role, into: 'bank' } : { type: 'loan_repaid', loan: chosen.role, from: 'bank', principal: 0, interest: 0 } };
  }
  /** the event the owner's answers make of a line (9d: a wrong-side answer is refused in words that name the way out): { event } (null when no account or kind is said), or { why } when what is said is not on the closed list for this side or this pack */
  function eventOf_(answers, out, pack, opts) {
    var kind = answers.kind || (answers.account ? (out ? 'expense' : 'other_income') : null);
    if (!kind) return { event: null };
    var item = whatIsThis({ pack: pack, own_accounts: opts && opts.own_accounts, statement_account: opts && opts.statement_account, refused: opts && opts.refused }).items.filter(function (entry) { return entry.id === kind; })[0];
    if (!item) return { why: '"' + kind + '" is not on the list of answers for this country' };
    if (item.side !== 'both' && item.side !== (out ? 'out' : 'in')) return { why: out ? 'This is money out. Pick an expense account, or Something else.' : 'This is money in. Pick an income account, or Something else.' };
    return item.own ? { event: null, moneyIn: item.id } : eventOfKind_(item, answers, out, opts);
  }
  /** whether a pack asks the person for the tax kind of a purchase line: one tax head with supply kinds (B5-04), or several heads taking the rate and the supplier (FIN-new-1, money out only) */
  function taxKindAsked_(pack, event) {
    if (!pack) return false;
    if (typeof pack.supplyKindOf === 'function' && Array.isArray(pack.taxHeads) && pack.taxHeads.length === 1) return true;
    return ratedPack_(pack) && !!event && (event.type === 'expense' || event.type === 'other_income'); /* money in on a rated pack asks its tax kind too: never silently untaxed */
  }
  /** B5-04: a pack with ONE tax head and supply kinds gives no default tax kind to a coded line: it is asked from the pack's own supply kinds, never assumed; null when it is given or the pack asks nothing */
  function taxKindMissing_(answers, event, pack) {
    var asks = taxKindAsked_(pack, event); /* FIN-new-1: a rated pack asks the rate of a purchase */
    return event && (event.type === 'expense' || event.type === 'other_income') && asks && !answers.tax_kind ? "say the tax kind for this line, from the pack's own list; it is never assumed" : null;
  }
  /** a line with no word that names a payee ("Account fee") cannot teach a rule, but the answer is still the owner's: the entry is composed through suggest by a ONE-LINE rule made of the narration's own words, never kept; the result says learned: false and why */
  function composeOnce_(recon, line, event, why, opts) {
    var words = (String(line.narration || '').match(/[A-Za-z0-9]+/g) || []).join(' ');
    if (!words) return { ok: false, why: why };
    var once = { id: 'once', has: (recon.keyOf && recon.keyOf(line.narration, opts && opts.pack)) || words, /* the line's own KEY, the one learnedFor_ compares: a narration of the bank's own words only (TRANSFER FROM CHEQUE ACCOUNT) keys as ACCOUNT, never as the raw words */ side: null, party: null, party_name: null, label: null, event: JSON.parse(JSON.stringify(event)), source: null };
    var made = recon.suggest(line, Object.assign({}, opts, { learned: [once] }));
    if (made.event) made.why = 'your answer for this line, used once: nothing in its words names a payee to remember it by';
    return Object.assign({ taught: null, learned: false, learned_why: why }, made);
  }
  /** the answers bank-recon composes itself from the statement line, never a taught rule: a refund, and money in that is a sale or the owner's own */
  var APART_ = { sales_return: 'salesReturn', sale: 'ownMoneyIn', owner_capital: 'ownMoneyIn' };
  /**
   * resolve(line, answers, opts) → the proposal for a line the engine could not explain, once the owner has answered: answers { party?: id, party_name?, kind?: an id of whatIsThis(), account?: a class or account of the chart that item lists (never a new account), tax_kind?: the supply kind the owner codes it (with an account on money out) } opts    the same as suggest(): { country | pack, parties, learned, gst_basis, ... }
   * NO second calculation: the answers become ONE taught rule (bank-recon.learn) and the line goes through bank-recon.suggest, so the entry is composed by posting.post and its tax split by withTax exactly as every other proposal. The result is that proposal plus `taught` (the rule to keep on the device so the next line like it is explained), or { ok: false, why } when the answers name no party and no account. A narration with no word to teach by ("Account fee") with an account answered is composed the same way but teaches nothing: learned: false, learned_why.
   */
  function resolve(line, answers, opts) {
    var recon = dep_('./bank-recon', 'CBBankRecon'),
      given = answers || {};
    if (recon && APART_[given.kind]) return recon[APART_[given.kind]](line, given, opts);
    var out = (+line.debit_minor || 0) > 0,
      basePack = packOf_(opts),
      pack = basePack && packWith_(basePack, opts),
      made = basePack ? eventOf_(given, out, basePack, opts) : { event: null },
      event = made.event;
    if (pack && opts) opts = Object.assign({}, opts, { pack: pack });
    if (made.why) return { ok: false, why: made.why };
    if (!recon || (!event && !given.party)) return { ok: false, why: 'say which party it is, or which account it goes to' };
    var missing = taxKindMissing_(given, event, basePack);
    if (missing) return { ok: false, why: missing };
    if (event && event.drawings) return composeOnce_(recon, line, event, 'drawings are different every time, so nothing is remembered for the next line', opts); /* a taught manual rule would replay fixed lines */
    var taught = recon.learn(line, { party: given.party, party_name: given.party_name, event: event }, Object.assign({ at: (opts && opts.at) || null, by: (opts && opts.by) || null }, opts));
    if (!taught.ok) return given.party ? { ok: false, why: taught.why } : composeOnce_(recon, line, event, taught.why, opts);
    return Object.assign({ taught: taught.rule, learned: true }, recon.suggest(line, Object.assign({}, opts, { learned: [taught.rule].concat((opts && opts.learned) || []) })));
  }
  /** W-56: the question a card settlement asks when the books hold no card takings to clear: its id, its words and its two answers (the first is what the proposal already is; the second is the existing whatIsThis answer 'card_settlement') */
  var CARD_SALES_ASK_ = {
    id: 'card_sales_in_books',
    words: 'Are these sales already in your till or invoices?',
    answers: [
      { id: 'no', words: 'No, record them as sales', kind: null },
      { id: 'yes', words: 'Yes, they are already recorded', kind: 'card_settlement' }
    ]
  };
  function takings_() { return dep_('./bank-entry-takings', 'CBBankEntryTakings'); } /* a bank figure taken as sales (card takings, a customer's sale): their own engine, loaded beside this one; the tax splitter stays this engine's (splitOf_), handed in, never copied */
  function cardSales(ctx) { return takings_().cardSales(ctx, splitOf_); } /* cardSales(ctx) → { event, tax } | null (W-56): a card settlement with no takings on the books to clear is the sales; see bank-entry-takings */
  /** customerSale(ctx) → { event, tax } | null (B2): money in from a named, existing customer with no open invoice is a sale paid by bank; see bank-entry-takings */
  function customerSale(ctx) {
    return takings_().customerSale(Object.assign({}, ctx, { rated: !!ctx.rated_sale && ratedPack_(ctx.pack) }), splitOf_, ctx.rated_sale ? (rated_() || {}).saleTax : null); /* opt-in: ctx.rated_sale (the sheet names a kind or asks for it); a pack with several heads lays the sale per head */
  }
  function ownMoneyIn(kind, ctx) { return takings_().ownMoneyIn(kind, ctx, splitOf_); } /* ownMoneyIn(kind, ctx) → { event, tax } | { why }: money in that is a sale with no invoice, or the owner's own; see bank-entry-takings */
  /** salesReturn(ctx) → { event, tax } | null (FIN-new-2, Athi 4 Dec: a refund paid to a customer from a bank line is a SALES RETURN): the existing return event with the bank as the refund; its rule is bank-entry-takings (the one takingsOf), the tax splitter handed in */
  function salesReturn(ctx) {
    var rated = ratedPack_(ctx.pack) ? rated_() : null;
    return takings_().salesReturn(Object.assign({}, ctx, { rated: !!rated }), splitOf_, rated && rated.returnTax); /* a pack with several tax heads lays the legs per head: the rated engine, the same splitter */
  }
  /**
   * suggestTaxKind(pack, narration) → { id, kind, why, cite, status } | null: the pack's own SUGGESTION of the tax kind for a bank line, from the words of its narration (W-18; the pack's `bank.suggest` rows). A SUGGESTION only: the screen preselects it with the reason, the owner presses Use this; nothing is posted and no kind is defaulted (kindNameOf_ above still names only a taught rule's kind). A row matches when the narration holds one of its WHOLE phrases and none of its `not` words; the kind must be one the pack knows (tax.supplyKinds). A pack with no rows, or a line no row names → null (AE, NZ, IN: always null).
   */
  function suggestTaxKind(pack, narration) {
    var rows = pack && pack.bank && pack.bank.suggest;
    if (!Array.isArray(rows)) return null;
    var mentions = wordMatcher_(narration);
    var kinds = (pack.tax && pack.tax.supplyKinds) || {};
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!row || !kinds[row.kind] || (row.not || []).some(mentions)) continue;
      if ((row.phrases || []).some(mentions)) return { id: row.id, kind: row.kind, why: row.why, cite: row.cite || null, status: row.status || null };
    }
    return null;
  }
  /** the narration as padded lower-case words, and the whole-word matcher over it (the one reader of a phrase list: suggestTaxKind and chargeClass) */
  function wordMatcher_(narration) {
    var padded = ' ' + String(narration == null ? '' : narration).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    return function (word) { return padded.indexOf(' ' + String(word).toLowerCase() + ' ') >= 0; };
  }
  /**
   * ⭐ chargeClass(pack, narration) → { id, role, kind, word, why, cite, status } | null: THE ONE place a bank CHARGE line gets its account and supply kind (bank-fee split, 3 Dec 2026). The pack's `bank.charge_classes` rows are the data: the LONGEST phrase found in the narration wins, a row's `not` words veto it, a tie between two different kinds answers null (ask the person), a kind the pack does not know answers null. A SUGGESTION only: nothing is posted here. The caller posts to `role` (merchant fees stay on bank_charges 6090, taxable; account fees go to bank_account_fees 6095, input-taxed, no credit).
   */
  function chargeClass(pack, narration) {
    var rows = pack && pack.bank && pack.bank.charge_classes;
    if (!Array.isArray(rows)) return null;
    var mentions = wordMatcher_(narration), kinds = (pack.tax && pack.tax.supplyKinds) || {}, best = null, tied = false;
    rows.forEach(function (row) {
      if (!row || !kinds[row.kind] || (row.not || []).some(mentions)) return;
      (row.phrases || []).filter(mentions).forEach(function (phrase) {
        if (!best || phrase.length > best.word.length) { best = { row: row, word: phrase }; tied = false; }
        else if (phrase.length === best.word.length && best.row.kind !== row.kind) tied = true;
      });
    });
    if (!best || tied) return null;
    return { id: best.row.id, role: best.row.role, kind: best.row.kind, word: best.word, why: best.row.why, cite: best.row.cite || null, status: best.row.status || null };
  }
  var EXPORTS = { cardSales: cardSales, ownMoneyIn: ownMoneyIn, customerSale: customerSale, salesReturn: salesReturn, CARD_SALES_ASK: CARD_SALES_ASK_, suggestTaxKind: suggestTaxKind, chargeClass: chargeClass, withTax: withTax, taxKinds: taxKinds, billNeed: billNeed, entryOf: entryOf, newParty: newParty, notAParty: notAParty, eventOfAnswer: eventOf_, NOT_A_PARTY_CATEGORIES: NOT_A_PARTY_.map(function (row) { return row[0]; }), whatIsThis: whatIsThis, resolve: resolve, nameKey: nameKey_ };
  /* ⭐ ONE FILE, EVERY HOST: node takes module.exports; a page takes window.CBBankEntry. */
  if (typeof module !== 'undefined' && module.exports) module.exports = EXPORTS;
  if (root && typeof root.window !== 'undefined') root.window.CBBankEntry = EXPORTS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
