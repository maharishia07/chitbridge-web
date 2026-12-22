/* public/app/pay-words.js — payrollWords(country): the words of a country's own pay facts, by the pack's row key (PPL-53)
 * ID        PAY001
 * OWNER     cb-people
 * RISK      plain
 * OWNS      the ONE table of the labels of each country's pay facts (the keys the api's data/pay-pack-keys.json allows) and the one reader payrollWords(country)
 * FLOW      cap-pay-details.js ──▶ CBPayWords.payrollWords(country) ──▶ the labels of that country's facts ({} when the pack has none: neutral, never another country's)
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * CALLED BY public/employees.html (script tag, before app/cap-pay-details.js)
 * The row key is the page's one reader (helpers.js packRowKey over shopReg), the same as PACK_WORDS; PACK_WORDS itself is at its size cap, so the pay words sit here and nowhere else.
 * Labels only: which keys exist and how each is judged is the api's (the key list comes back in each person's `pack`); a new country adds a row here with its pack, never a guess.
 */
'use strict';
(function (root) {
  var FACT_WORDS = {
    AU: {
      tax_free_threshold: 'Claims the tax-free threshold',
      tfn_declaration_held: 'Tax file number declaration held',
      scale: 'Tax scale',
      student_loan: 'Study and training loan',
      whm: 'Working holiday maker',
      fund_abn: 'Fund ABN',
      fund_usi: 'Fund USI',
      offsets_claimed: 'Tax offsets claimed',
      medicare_adjustment: 'Medicare levy adjustment',
      foreign_resident: 'Foreign resident'
    }
  };
  /** the labels of the shop's country's pay facts, key → words; {} when its pack has none yet (no pack known = none) */
  function payrollWords(country) {
    var rowKey = root.packRowKey(root.shopReg(country), country);
    return FACT_WORDS[rowKey] || {};
  }
  root.CBPayWords = { payrollWords: payrollWords };
})(typeof window !== 'undefined' ? window : globalThis);
