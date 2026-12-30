/* app/bank-one-tax.js — "how is this taxed" on an open line of the one-screen Bank page, where the pack has several tax rates: the rate, and the supplier's number.
 * ID        BKS015
 * OWNS      bnoTaxedKinds · bnoRowKind · bnoRateAsked (no kind said, or tax under a nil kind: nothing posts) · bnoRateMenu / bnoRatePicked · bnoSupplierHad / bnoSupplierAgain (given again after a new rate) · bnoUnheld / bnoPressHeld (the box and the line differ: nothing posts) · bnoSupplierHtml / bnoSupplierTyped / bnoSupplierNone / bnoSupplierKnown
 * CALLED BY bank-one-line.js · bank-one-press.js · bank-one-choices.js
 * FLOW      a rate picked ──▶ the sheet's controller (resolveLine) ──▶ it asks for the supplier ──▶ ctl.supplier: the BOOKS split the tax ──▶ the box shows their rows
 * ⭐ NO KIND IS EVER CHOSEN BY ITS PLACE IN THE LIST. It comes from the person, from the line's rule or from the ledger's usual rate, and the line says which.
 * ⭐ NOTHING IS WORKED OUT HERE: the split (CGST + SGST or IGST) is the books' answer.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which tax kind a line posts with, and whose number carries the credit)
 */
'use strict';
/** the pack's kinds that carry a rate */
const bnoTaxedKinds = () => bnoChart().taxKinds.filter((one) => one.rate > 0);
/** several rates and a registered business: the line carries a rate menu, not a tick */
const bnoSeveralRates = () => bnoRegistered() && bnoTaxedKinds().length > 1;
/** is this a kind of the pack that bears no tax? asked by its own key */
const bnoBearsNoTax = (id) => bnoChart().taxKinds.some((one) => one.id === id && !(one.rate > 0));
/** the kind the line carries: a rated pack's engine moves it from the event to its tax row */
const bnoRowKind = (item) => (item.tax && item.tax.kind) || (item.event && item.event.tax_kind) || '';
/** the entry kinds that can carry tax */
const BNO_TAXABLE = /expense|income|sale|purchase|return|walkin/;
/** asked its kind, or a ledger picked here that made no entry */
const bnoWantsRate = (item) => bnoHolds(item, 'tax_kind') || (bnoHolds(item, 'no_entry') && !!BANK_ONE.pick && BANK_ONE.pick.key === item.key);
/** tax carried under a kind that bears none: the row contradicts itself, so it is never posted as it stands */
const bnoTaxAtNoRate = (item) => !!(item && item.tax && item.tax.tax_minor) && bnoBearsNoTax(bnoRowKind(item));
/** several rates and no kind said for a line that bears tax, or may, or tax under a kind that bears none: nothing of it posts from any press */
function bnoRateAsked(item) {
  if (bnoTaxAtNoRate(item)) return true;
  if (!bnoSeveralRates() || bnoRowKind(item)) return false;
  return bnoWantsRate(item) || (!!item.event && BNO_TAXABLE.test(item.event.type));
}
/** the usual rate of a ledger, where the pack's own charge words give it one and only one */
function bnoLedgerKind(account) {
  const pack = typeof bgbPack === 'function' ? bgbPack() : null;
  return pack && bnoSeveralRates() ? bgpKindOfAccount(pack, account) : '';
}
/** where a rate the person did not choose here comes from, in words; '' for one they chose */
function bnoRateFrom(item, kind) {
  if (!kind || (BANK_ONE.pick && BANK_ONE.pick.key === item.key && BANK_ONE.pick.tax)) return '';
  const rule = bnoRuleOf({ item, status: BNO_TODO[0] });
  if (rule) return txf('Rate from the rule {name}.', { name: bnoRuleName(rule) });
  return kind === bnoLedgerKind(item.event && item.event.class) ? tx('Rate from the usual rate of this ledger.') : '';
}
/** the rate menu in the tax column: the one dropdown, over the kinds the rules form offers, nothing chosen until something says so */
function bnoRateMenu(item, kind, taxWord) {
  const none = txf('{tax} rate', { tax: taxWord });
  const options = [['', none]].concat(bkwTaxKinds(bkToday()).map((one) => [one.id, bkwTaxWords(one)]));
  return CBTopRow.html({ testid: 'bno-rate-row', menus: [{ key: 'bno_tax', label: none, value: kind, options, testid: 'bno-rate', plain: true, bare: true }] });
}
/** the menu and the words under it */
function bnoRateCell(item, picked, taxWord) {
  const kind = (picked.pick && picked.pick.tax) || bnoRowKind(item);
  return bnoRateMenu(item, kind, taxWord) + '<small data-testid="bno-rate-from">' + bkbE(bnoRateFrom(item, kind)) + '</small>';
}
/** a phone's width */
const bnoNarrow = () => window.innerWidth <= 600;
/** on a phone Post and More stand after the rate and the number, not beside the ledger */
const bnoPhoneActsHtml = (item, ready) => (bnoNarrow() ? '<div class="bno-foot">' + bnoPostHtml(ready) + bnoMoreHtml(item) + '</div>' : '');
/** on a phone the tick says its amount beside it: the tax rows stand under it, out of sight of the thumb */
const bnoPhoneTaxHtml = (item) => (bnoNarrow() && item.tax && item.tax.tax_minor ? ' <b data-testid="bno-tax-amount">' + bnoMoney(item.tax.tax_minor) + '</b>' : '');
/** on a phone the same menu under the table, where it can be reached */
function bnoPhoneRateHtml(item, picked) {
  if (!bnoNarrow() || !bnoSeveralRates() || !picked.account || BNO_NO_TAX.test(picked.event.type || '')) return '';
  return '<div class="bno-supplier">' + bnoRateCell(item, picked, packWord('taxName')) + '</div>';
}
/** a rate picked in that menu: kept with the line's pick and sent to the controller, which works the line again */
function bnoRatePicked(kind) {
  if (!BANK_ONE.open || !kind) return;
  if (!BANK_ONE.pick || BANK_ONE.pick.key !== BANK_ONE.open) BANK_ONE.pick = { key: BANK_ONE.open, account: '', tax: '' };
  BANK_ONE.pick.tax = kind;
  BANK_ONE.refused = '';
  bnoResolvePick();
  if (BANK_ONE.refused && BANK_ONE.pick) Object.assign(BANK_ONE.pick, { tax: '', said: null }); /* the menu goes back to the rate the line holds */
  bnoAgain();
}
/** does this open line ask whose number is on the bill? only a purchase at a rate above nil */
const bnoAsksSupplier = (item) => bnoSeveralRates() && !!item.tax && item.tax.door === 'bill' && item.tax.rate > 0;
/** what a line that asks for the number still lacks, said under it; '' once answered */
const bnoSupplierWait = (item) => (bnoAsksSupplier(item) && !item.tax.supplier_answer ? tx('Give the supplier\'s number below, or say there is none.') : '');
/** what the box holds: what is being typed, else the number already given, else their record's */
function bnoGstinValue(item, theirs) {
  const typed = BANK_ONE.gstin;
  if (typed && typed.key === item.key) return typed.value;
  return item.tax.supplier_gstin || (item.tax.supplier_answer ? '' : theirs);
}
/** beside the box: the way to say there is no number, or what that came to once said */
function bnoNoGstinHtml(item) {
  if (item.tax.supplier_answer === 'none') return '<span data-testid="bno-nocredit">' + bkbE(txf('No number: no {tax} credit, the whole amount is the expense.', { tax: packWord('taxName') })) + '</span>';
  return '<button type="button" data-cbsid="CMP005" class="bno-mark" data-bno-nogstin data-testid="bno-nogstin">' + bkbE(tx('No number: book it without the credit')) + '</button>';
}
/** the supplier row under the box: the number (their record's, when it holds one, and it says so), or none */
function bnoSupplierHtml(item) {
  if (!bnoAsksSupplier(item)) return '';
  const theirs = (item.party && item.party.gstin) || '', value = bnoGstinValue(item, theirs);
  const from = theirs && value === theirs ? '<span data-testid="bno-gstin-from">' + bkbE(txf('From the record of {name}.', { name: item.party.name })) + '</span>' : '';
  return '<div class="bno-supplier" data-testid="bno-supplier"><label>' + bkbE(txf('Supplier\'s {id}', { id: taxIdWord() })) + ' <input type="text" class="inp" autocomplete="off" maxlength="15" data-cbsid="CMP005" data-bno-gstin data-testid="bno-gstin" value="' + bkbE(value) + '"></label> ' + from + ' ' + bnoNoGstinHtml(item) + bnoGstinWhy(item.key) + '</div>';
}
/** what is wrong with the number at this box, under it */
function bnoGstinWhy(key) {
  const held = BANK_ONE.gstin;
  return held && held.key === key && held.why ? '<p class="bno-why" role="alert" data-testid="bno-gstin-why">' + bkbE(held.why) + '</p>' : '';
}
/** what stands on screen is what posts, or nothing posts: '' when the box holds the number that is on the line, else what to do first */
function bnoUnheld(item) {
  const box = BANK_ONE.gstin;
  if (!box || !item || box.key !== item.key || !bnoAsksSupplier(item) || box.value === (item.tax.supplier_gstin || '')) return '';
  return item.tax.supplier_answer === 'none' ? tx('Finish the supplier\'s number, or empty the box.') : tx('Finish the supplier\'s number, or press No number.');
}
/** the same, asked at the press with the rate: a number typed short of its length does not redraw Post, and Enter asks no button */
function bnoPressHeld(key) {
  const item = bkshNow().ctl.view().items.filter((one) => one.key === key)[0];
  return !!item && (bnoRateAsked(item) || !!bnoUnheld(item));
}
/** what the box shows, else what the line holds: read before a new rate or ledger, which voids it in the books */
function bnoSupplierHad(item) {
  if (!item) return { number: '' };
  const box = BANK_ONE.gstin, typed = box && box.key === item.key, tax = item.tax || {}; /* a ledger with no tax has no tax row: the box still holds */
  return { number: typed ? box.value : tax.supplier_gstin || '', none: tax.supplier_answer === 'none' };
}
/** given again, so the person does not type it twice; one not whole stays in the box and holds the line */
function bnoSupplierAgain(key, before) {
  const now = bkshNow().ctl.view().items.filter((one) => one.key === key)[0];
  const asks = !!now && bnoAsksSupplier(now);
  if (before.number) BANK_ONE.gstin = { key, value: before.number, why: '' }; /* kept through a rate that asks none */
  if (!asks) return;
  if (before.number) bnoSupplierTyped(before.number);
  else if (before.none) bnoSupplierSend(key, { none: true });
}
/** typing in that box: once it is a whole number it is checked by the one tax-number check and given to the books */
function bnoSupplierTyped(value) {
  const key = BANK_ONE.open, number = String(value).trim().toUpperCase();
  BANK_ONE.gstin = { key, value: number, why: '' };
  const stale = document.querySelector('[data-testid="bno-gstin-why"]');
  if (stale) stale.remove(); /* what was said of the number before this one */
  if (number.length !== 15) return;
  BANK_ONE.gstin.why = csuGstinWhy(number);
  if (BANK_ONE.gstin.why) return void bnoAgain();
  bnoSupplierSend(key, { gstin: number });
}
/** the person says there is no number */
function bnoSupplierNone() {
  BANK_ONE.gstin = null;
  bnoSupplierSend(BANK_ONE.open, { none: true });
}
/** a record that holds the supplier's number fills it once when the line is opened; the box says where it came from */
function bnoSupplierKnown(item) {
  const theirs = item.party && item.party.gstin;
  if (!theirs || !bnoAsksSupplier(item) || item.tax.supplier_answer || item.state === 'closed') return;
  if (BANK_ONE.gstinTried === item.key) return;
  BANK_ONE.gstinTried = item.key;
  setTimeout(() => bnoSupplierSend(item.key, { gstin: theirs }), 0);
}
/** the answer goes to the books through the sheet's controller; a refusal of theirs is said at the box */
async function bnoSupplierSend(key, answer) {
  const sheet = bkshNow().ctl;
  try {
    const said = await sheet.supplier(key, answer);
    if (said && !said.ok) BANK_ONE.gstin = { key, value: answer.gstin || '', why: bnoPlain(said.why) };
  } catch (failure) {
    bkQuiet('bank-one-supplier', failure);
    BANK_ONE.gstin = { key, value: answer.gstin || '', why: cbRefusalSaid(failure, tx('The books could not take this number.')) };
  }
  bnoAgain();
}
