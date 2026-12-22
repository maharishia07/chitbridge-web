/* public/app/pay-words.js — payrollWords(country): the words of a country's own pay facts, by the pack's row key (PPL-53)
 * ID        PAY001
 * OWNER     cb-people
 * RISK      plain
 * OWNS      the one reader payrollWords(country) of the labels of a country's pay facts (the keys the api's data/pay-pack-keys.json allows); the labels are the pack's
 * FLOW      cap-pay-details.js ──▶ CBPayWords.payrollWords(country) ──▶ the labels of that country's facts ({} when the pack has none: neutral, never another country's)
 * CARD      17-people-employees-hr-and-payroll/payroll-wage-advances-payslip-pay
 * CALLED BY public/employees.html (script tag, before app/cap-pay-details.js)
 * The labels are the pack's (engines AU 1.0.17 payrollWords.facts, read through helpers.js shopReg); this file holds no country word.
 * Labels only: which keys exist and how each is judged is the api's (the key list comes back in each person's `pack`) ; a new country adds its words to its pack, never here.
 */
'use strict';
(function (root) {
  /** the labels of the shop's country's pay facts, key → words, from the country pack (payrollWords.facts); {} when its pack has none (no pack known = none, never another country's) */
  function payrollWords(country) {
    var pack = root.shopReg(country);
    return (pack && pack.payrollWords && pack.payrollWords.facts) || {};
  }
  root.CBPayWords = { payrollWords: payrollWords };
})(typeof window !== 'undefined' ? window : globalThis);
