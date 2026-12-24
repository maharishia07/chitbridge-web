/**
 * e2e/lib/circle-countries.cjs — the per-country ANSWERS TABLE of the circle walk (hand figures, setup picks, bank fee tax kind).
 * OWNS     one row per country: the walk reads the live setup form and answers it from `picks` (label regexes), never hard-coded clicks.
 * CALLED BY e2e/walk-circle-fresh.cjs. A new question in a country's setup form = a new row in `picks`; the walk's drift guard names the unanswered select.
 * Hand figures are written BEFORE a run and never edited to match a result.
 */
'use strict';
const CTRY = {
  AU: { name: 'Australia', cur: 'AUD', tz: 'Australia/Sydney', loc: 'en-AU', fyMonth: 7, fyIso: '2026-07-01', fyText: '1 Jul 2026', biz: 'Harbour Walk Cafe Pty Ltd - demo', cust: 'Example Customer Pty Ltd', sup: 'Example Supplies Pty Ltd',
    taxNo: '00000000019', supNums: ['12 345 679 016', '98765432122'], supGstin: '12345679016', idWord: 'ABN', taxWord: 'GST', retWord: 'BAS', retMenu: 'GST / BAS', rate: 10, scheme: 'regular', basis: 'cash', period: 'quarterly',
    picks: [['GST', /^(yes|registered)/i], ['BAS', /quarter/i], ['basis', /^cash/i]], narr: 'DEPOSIT-OSKO PAYMENT', acct: '032-000 123456', fee: 22, inv: 330, bill: 220, taxAcc: ['2210'], taxAccWord: 'GST paid (2210)' },
  IN: { name: 'India', cur: 'INR', tz: 'Asia/Kolkata', loc: 'en-IN', fyMonth: 4, fyIso: '2026-04-01', fyText: '1 Apr 2026', biz: 'Harbour Walk Cafe Pvt Ltd - demo', cust: 'Example Customer Pvt Ltd', sup: 'Example Supplies Pvt Ltd',
    taxNo: '27AAPFU0939F1ZV', supNums: ['27AABCK1234F1ZZ'], supGstin: '27AABCK1234F1ZZ', idWord: 'GSTIN', taxWord: 'GST', retWord: 'GSTR-3B', retMenu: 'GST return', rate: 18, scheme: 'regular', basis: null, period: 'monthly',
    picks: [['GST', /^(yes|registered)/i], ['return period', /month/i]], narr: 'DEPOSIT-TRANSFER', acct: '000-123456', fee: 59, inv: 590, bill: 354, taxAcc: ['2210', '2211'], halves: true, taxAccWord: 'Input CGST 2210 + Input SGST 2211' },
  AE: { name: 'United Arab Emirates', cur: 'AED', tz: 'Asia/Dubai', loc: 'en-AE', fyMonth: 1, fyIso: '2026-01-01', fyText: '1 Jan 2026', biz: 'Harbour Walk Cafe LLC - demo', cust: 'Example Customer LLC', sup: 'Example Supplies LLC',
    taxNo: '100123456700003', supNums: ['100234567800003'], supGstin: '100234567800003', idWord: 'TRN', taxWord: 'VAT', retWord: 'VAT return', retMenu: 'VAT return', rate: 5, scheme: 'regular', basis: null, period: 'quarterly',
    picks: [['VAT', /^(yes|registered)/i], ['emirate', /^dubai$/i], ['return period', /^every month$/i], ['zone', /^no, mainland/i], ['legal form', /^limited liability/i]], narr: 'DEPOSIT-TRANSFER', acct: '000-123456', fee: 21, feeKind: /^standard/i, inv: 315, bill: 210, taxAcc: ['2210'], taxAccWord: 'Input VAT (2210)' },
  NZ: { name: 'New Zealand', cur: 'NZD', tz: 'Pacific/Auckland', loc: 'en-NZ', fyMonth: 4, fyIso: '2026-04-01', fyText: '1 Apr 2026', biz: 'Harbour Walk Cafe Ltd - demo', cust: 'Example Customer Ltd', sup: 'Example Supplies Ltd',
    taxNo: '49091850', supNums: ['49-091-850'], supGstin: '49091850', idWord: 'IRD', taxWord: 'GST', retWord: 'GST return', retMenu: 'GST return', rate: 15, scheme: 'regular', basis: null, period: null,
    picks: [['GST', /^(yes|registered)/i], ['return period', /^every two months \(periods end Jan/i], ['legal form', /^company$/i], ['how GST is reported', /^invoice basis/i]], narr: 'DEPOSIT-TRANSFER', acct: '12-3456-1234567-00', fee: 23, feeKind: /^taxable/i, inv: 345, bill: 230, taxAcc: ['2210'], taxAccWord: 'Input GST (2210)' }
};
module.exports = CTRY;
