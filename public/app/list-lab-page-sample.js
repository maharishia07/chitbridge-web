/* app/list-lab-page-sample.js — List Lab: the sample data and its two formatters, the page's own code (first of three files).
 * ID        LLB001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      the made-up day book entries, dues and stock rows of the List Lab, the sample period list, and the rupee and short-date formatters; published as window.ListLabSample
 * CALLED BY list-lab.html (<script src>, before app/list-lab-page-lists.js and app/list-lab-page.js, which read it)
 * FLOW      page loads → this file builds the samples once with a fixed seed → the lists file declares the three lists from them → the page file mounts one
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/list-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: it runs as one function and leaves only window.ListLabSample behind.
 */
(function () {
  'use strict';
  /* ═════ sample data (examples, not a real shop's figures) ═════ */
  /** a small seeded random generator: the same seed gives the same sample every time */
  function seededRandom(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }
  var nextRandom = seededRandom(42);
  var PARTIES = ['P-00002 · Sample Test Shop', 'P-00007 · Sample Spares', 'P-00011 · Sample Stores', 'P-00014 · Sample Traders', '—'];
  var KINDS = [
    ['Sales', 'sale'],
    ['Purchase', 'purchase'],
    ['Expense', 'expense'],
    ['Receipts', 'receipt'],
    ['Payment', 'payment']
  ];
  var TENDERS = ['Cash', 'UPI', 'Card', 'On credit'],
    PEOPLE = ['Athi', 'Priya', 'Sample Staff'];
  /** paise as rupees with the Indian grouping; the unit's lab runs with CBLocale and fmtMoney TRAPPED (e2e/list-unit.cjs), so its sample figures cannot borrow the formatter */
  function rupees(paise) {
    var negative = paise < 0;
    paise = Math.abs(paise);
    return (negative ? '−' : '') + '₹' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  /** a date as day and short month, or in the format the caller asks for */
  function shortDate(date, format) {
    return date.toLocaleDateString('en-IN', format || { day: '2-digit', month: 'short' }); /* zone-ok: a lab page with fixed sample data, no shop */
  }
  /** the ledger lines of a sale: the money comes in from the till or the debtor, and goes out as sales and the two taxes */
  function saleLines(party, parts) {
    var walkIn = party === '—';
    return [
      [walkIn ? '1400' : '1300', walkIn ? 'Cash' : 'Debtors' + (!walkIn ? ' · ' + party : ''), parts.amount, 0],
      ['4000', 'Sales', 0, parts.taxable],
      ['2201', 'Output CGST ' + parts.rate / 2 + '%', 0, parts.half],
      ['2202', 'Output SGST ' + parts.rate / 2 + '%', 0, parts.tax - parts.half]
    ];
  }
  /** the ledger lines of a purchase or an expense: the cost and the input taxes, owed to the supplier */
  function costLines(kind, party, parts) {
    return [
      [kind === 'purchase' ? '5000' : '6190', kind === 'purchase' ? 'Purchases' : 'Sundry expenses', parts.taxable, 0],
      ['2210', 'Input CGST', parts.half, 0],
      ['2211', 'Input SGST', parts.tax - parts.half, 0],
      ['2100', 'Suppliers (Sundry Creditors) · ' + party, 0, parts.amount]
    ];
  }
  /** the ledger lines of one entry by its kind: sale, purchase or expense, receipt, or payment */
  function linesOf(kind, party, parts) {
    if (kind === 'sale') return saleLines(party, parts);
    if (kind === 'purchase' || kind === 'expense') return costLines(kind, party, parts);
    if (kind === 'receipt') {
      return [
        ['1510', 'UPI collections', parts.amount, 0],
        ['1300', 'Debtors · ' + party, 0, parts.amount]
      ];
    }
    return [
      ['2100', 'Suppliers (Sundry Creditors) · ' + party, parts.amount, 0],
      ['1500', 'Bank', 0, parts.amount]
    ];
  }
  /** the bill number a kind carries: sales, purchases and expenses a bill, receipts a receipt, payments none */
  function billOf(kind, index) {
    if (kind === 'sale' || kind === 'purchase' || kind === 'expense') return 'C2/26-27/' + String(10 + index).padStart(4, '0');
    return kind === 'receipt' ? 'R/C2/' + String(index).padStart(4, '0') : '';
  }
  /** the party of an entry: some sales are walk-ins (no party), the rest take one of the four sample parties */
  function partyOf(kind) {
    return kind === 'sale' && nextRandom() < 0.4 ? '—' : PARTIES[Math.floor(nextRandom() * 4)];
  }
  /** how an entry was paid: purchases and expenses mostly on credit, the rest by any of the four tenders */
  function tenderOf(kind) {
    if (kind === 'purchase' || kind === 'expense') return nextRandom() < 0.7 ? 'On credit' : 'Cash';
    return TENDERS[Math.floor(nextRandom() * 4)];
  }
  /** the amount split into its taxable part and the tax at a sample rate (the tax halved for the two tax lines) */
  function taxParts(amount) {
    var rate = [5, 12, 18][Math.floor(nextRandom() * 3)],
      taxable = Math.round(amount / (1 + rate / 100)),
      tax = amount - taxable;
    return { amount: amount, rate: rate, taxable: taxable, tax: tax, half: Math.floor(tax / 2) };
  }
  /** the one-line summary of an entry: its first three ledger lines with their amounts */
  function gistOf(lines) {
    return lines
      .map(function (item) {
        return item[1].split(' · ')[0] + ' ' + rupees(item[2] || item[3]);
      })
      .slice(0, 3)
      .join(' · ');
  }
  /** one sample entry: the random draws come in a fixed order, so the same seed gives the same day book */
  function makeEntry(index, date, number) {
    var kind = KINDS[Math.floor(nextRandom() * KINDS.length)],
      amount = Math.round((200 + nextRandom() * 9000) * 100);
    var party = partyOf(kind[1]),
      tender = tenderOf(kind[1]),
      parts = taxParts(amount);
    var lines = linesOf(kind[1], party, parts);
    return {
      id: 'e' + index,
      date: new Date(date),
      entry: 'JV/2026-27/' + String(number).padStart(6, '0'),
      kind: kind[0],
      party: party,
      bill: billOf(kind[1], index),
      time: String(8 + Math.floor(nextRandom() * 12)).padStart(2, '0') + ':' + String(Math.floor(nextRandom() * 60)).padStart(2, '0'),
      tender: tender,
      counter: 'Counter ' + (nextRandom() < 0.6 ? 'C2' : 'C1'),
      person: PEOPLE[Math.floor(nextRandom() * 3)],
      amount: amount,
      lines: lines,
      gist: gistOf(lines)
    };
  }
  /** the 46 sample day book entries, one to three days apart from 1 July 2026 */
  function makeEntries() {
    var entries = [],
      date = new Date(2026, 6, 1),
      number = 1;
    for (var index = 0; index < 46; index++) {
      date = new Date(date.getTime() + Math.floor(nextRandom() * 3) * 864e5);
      entries.push(makeEntry(index, date, number++));
    }
    return entries;
  }
  /** the six sample parties that owe money, with their ageing buckets */
  function makeDues() {
    return [
      ['P-00007', 'Sample Spares', 1880000, 47, [520000, 0, 1360000, 0]],
      ['P-00011', 'Sample Stores', 612000, 12, [612000, 0, 0, 0]],
      ['P-00014', 'Sample Traders', 0, 0, [0, 0, 0, 0]],
      ['P-00002', 'Sample Test Shop', 372012, 3, [372012, 0, 0, 0]],
      ['P-00021', 'Sample Hardware', 955050, 96, [0, 105050, 300000, 550000]],
      ['P-00023', 'Sample Auto', 128000, 31, [0, 128000, 0, 0]]
    ].map(function (row) {
      return { id: row[0], party: row[0] + ' · ' + row[1], total: row[2], days: row[3], b: row[4] };
    });
  }
  /** the 600 sample stock rows of the long list */
  function makeStock() {
    var rows = [];
    for (var count = 0; count < 600; count++)
      rows.push({
        id: 'b' + count,
        no: 'SKU-' + String(1000 + count),
        name: ['Bolt M8', 'Washer', 'Brake pad', 'Oil filter', 'Chain', 'Spark plug'][count % 6] + ' #' + count,
        stock: (count * 7) % 90,
        price: 5000 + ((count * 137) % 90000)
      });
    return rows;
  }
  window.ListLabSample = {
    entries: makeEntries(),
    dues: makeDues(),
    stock: makeStock(),
    kinds: KINDS,
    tenders: TENDERS,
    people: PEOPLE,
    periods: [
      ['today', 'Today'],
      ['month', 'This month'],
      ['fy', 'This FY (Apr–Mar)'],
      ['custom', 'Custom']
    ],
    periodLabel: { today: '2 Oct 2026', month: '1 – 2 Oct 2026', fy: '1 Apr – 2 Oct 2026', custom: '1 Jul – 30 Sep 2026' },
    rupees: rupees,
    shortDate: shortDate
  };
})();
