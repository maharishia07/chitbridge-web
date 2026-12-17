/* app/bank-layout.js — the file layout an account's statements are read with, remembered per account (bank flow v2, 17 Dec 2026)
 * OWNS      blLayoutOf (the preset or column map the page used → the small record the Statements record keeps) · blStoredFor (the account's own layout from the box list) · blPresetFor / blMappingFor (what the next file of the account is read with)
 * CALLED BY cap-bank-statements-add.js (bkstKeep sends it; bkstChecked reads with it) and cap-bank.js bankTake; tests e2e/bank-layout.test.cjs
 * FLOW      the owner picks a bank or maps columns once ──▶ the keep sends { preset?, columns? } ──▶ api bank_statement_file.layout (b943) ──▶ GET /bank/statement-files lists it per account ──▶ the next file of that account is read the same way. A choice made on the page NOW always wins over the remembered one.
 * ⭐ NO SECOND READER: only the engine's own `preset` name and `mapping` object are kept; nothing is parsed here.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      reads (a wrong layout only shows a file read oddly; nothing posts)
 */
'use strict';
const BL_FIELDS = ['date', 'value_date', 'narration', 'ref', 'cheque_no', 'debit', 'credit', 'amount', 'drcr', 'balance'];
/** the record to keep: the preset name and/or the column map in the engine's own fields; null when the page used neither */
function blLayoutOf(preset, mapping) {
  const out = {};
  if (preset && /^[A-Za-z0-9 _.-]{1,40}$/.test(String(preset))) out.preset = String(preset);
  const columns = {};
  Object.keys(mapping || {}).forEach((key) => {
    const value = mapping[key];
    if (BL_FIELDS.includes(key) && ((Number.isInteger(value) && value >= 0 && value < 100) || (typeof value === 'string' && value && value.length <= 40))) columns[key] = value;
  });
  if (Object.keys(columns).length) out.columns = columns;
  return out.preset || out.columns ? out : null;
}
/** the layout the box list holds for the account with this code, or null */
function blStoredFor(data, code) {
  const account = ((data && data.accounts) || []).filter((item) => String(item.code) === String(code))[0];
  return (account && account.layout) || null;
}
/** the preset to read with: the page's own choice, else the account's remembered one, else undefined */
const blPresetFor = (page, data, code) => (page && page.preset) || (blStoredFor(data, code) || {}).preset || undefined;
/** the column map to read with: the page's own, else the account's remembered one (only when the page named no preset) */
function blMappingFor(page, data, code) {
  if (page && page.mapping) return page.mapping;
  if (page && page.mapUsed && page.mapUsedFor === String(code)) return page.mapUsed; /* the map named for this account's file a moment ago */
  if (page && page.preset) return undefined;
  return (blStoredFor(data, code) || {}).columns || undefined;
}
/** the preset / column map the Bank page reads THIS account's file with (the page's own choice, else the remembered one) */
const bankLayoutPreset = () => blPresetFor(BANK_PAGE, typeof BKST !== 'undefined' ? BKST.data : null, BANK_PAGE.acct);
const bankLayoutMapping = () => blMappingFor(BANK_PAGE, typeof BKST !== 'undefined' ? BKST.data : null, BANK_PAGE.acct);
if (typeof module !== 'undefined') module.exports = { blLayoutOf, blStoredFor, blPresetFor, blMappingFor };
