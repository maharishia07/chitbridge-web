/* cap-books-paypattern.js — the PAYMENT PATTERN of customers (Journey 11 Receivables + 12 Customer; mock docs/walks/mocks/journey/11-receivables.html, walk W6-35, 10 Dec 2026).
 * ID        BKS005
 * OWNER     cb-reports
 * RISK      money
 * CARD      16-finance/receivables-and-payables
 * OWNS      the "Payment pattern" box on Receivables (one line per customer: owed now · usual days after due · a small line of days late per invoice, filled = paid, hollow = open · a tone chip) · the same line for one customer (bkPayPatternOne, the party page)
 * CALLED BY cap-books.js (bkDues asks /dues?pattern=1 on the Receivables side and calls bkPayPatternMount) · cap-books-party.js (the customer page asks /party/:id/bills?pattern=1)
 * FLOW      /dues?pattern=1 → each party's `pattern` { paid[], open[], usual_days, tone } → this file paints; nothing is worked out here
 * ⭐ THE SERVER JUDGES AND ADDS: days late per invoice, the usual days and the tone word (on_time · drifting · well_beyond · no_history) are the api's (lib/books-pay-pattern: billBands for open bills, dueOf for the due day); the page branches on the tone CODE only and paints a word and a colour it maps from it. A customer with no paid invoice says so; no pattern is invented.
 */
'use strict';
const PAYPAT_TONES = {
  on_time: { word: 'pays on time', colour: 'var(--green,#1a7f37)' },
  drifting: { word: 'drifting later', colour: 'var(--amber,#9a6700)' },
  well_beyond: { word: 'well beyond their own pattern', colour: 'var(--red,#cf222e)' },
  no_history: { word: 'no payment history yet', colour: 'var(--grey,#6b7280)' },
  too_few: { word: 'too few payments to say yet', colour: 'var(--grey,#6b7280)' }
};
/** FW3-04: a pattern is only a pattern from several payments (one early payment made "well beyond their own pattern · usually 15 days early"): below this many PAID invoices the page says "too few payments to say yet" and no usual days; the server's judgement is read only from here up */
const PAYPAT_MIN_PAID = 3;
/** the tone the page may say: the server's own from PAYPAT_MIN_PAID paid invoices up; below it, a customer with SOME payments says too_few (none at all stays no_history) */
function payPatternToneOf(pattern) {
  const paid = (pattern.paid || []).length; /* sum-ok: a count of paid invoices, not money */
  return paid > 0 && paid < PAYPAT_MIN_PAID ? 'too_few' : pattern.tone;
}
const PAYPAT_BOX = { w: 120, h: 26, pad: 4 };
/** the small line of days late per invoice, oldest first: filled dot = paid, hollow = still open; a table-less picture with its words in aria-label (the caption beside it is the text) */
function payPatternLine(pattern) {
  const dots = (pattern.paid || []).map((bill) => ({ days: bill.days_late, open: false })).concat((pattern.open || []).filter((bill) => bill.days_late != null).map((bill) => ({ days: bill.days_late, open: true })));
  if (!dots.length) return '';
  const lows = Math.min(0, ...dots.map((dot) => dot.days)), highs = Math.max(1, ...dots.map((dot) => dot.days)), span = highs - lows || 1;
  const x = (at) => PAYPAT_BOX.pad + (dots.length === 1 ? (PAYPAT_BOX.w - 2 * PAYPAT_BOX.pad) / 2 : (at * (PAYPAT_BOX.w - 2 * PAYPAT_BOX.pad)) / (dots.length - 1));
  const y = (days) => PAYPAT_BOX.h - PAYPAT_BOX.pad - ((days - lows) / span) * (PAYPAT_BOX.h - 2 * PAYPAT_BOX.pad);
  const path = dots.map((dot, at) => (at ? 'L' : 'M') + x(at).toFixed(1) + ' ' + y(dot.days).toFixed(1)).join(' ');
  const colour = (PAYPAT_TONES[payPatternToneOf(pattern)] || PAYPAT_TONES.no_history).colour;
  return '<svg width="' + PAYPAT_BOX.w + '" height="' + PAYPAT_BOX.h + '" viewBox="0 0 ' + PAYPAT_BOX.w + ' ' + PAYPAT_BOX.h + '" role="img" aria-label="' + esc(tx('Days late per invoice')) + '"><path d="' + path + '" fill="none" stroke="' + colour + '" stroke-width="1.5"/>' +
    dots.map((dot, at) => '<circle cx="' + x(at).toFixed(1) + '" cy="' + y(dot.days).toFixed(1) + '" r="3" fill="' + (dot.open ? 'var(--bg,#fff)' : colour) + '" stroke="' + colour + '"/>').join('') + '</svg>';
}
/** the words beside the line: the tone's word (never colour alone) and the usual days */
function payPatternWords(pattern) {
  const code = payPatternToneOf(pattern), tone = PAYPAT_TONES[code] || PAYPAT_TONES.no_history;
  const usual = pattern.usual_days == null || code === 'too_few' ? '' : ' · ' + (pattern.usual_days < 0 ? txn('usually {count} day early', 'usually {count} days early', -pattern.usual_days) : txf('usually {n} days after the due date', { n: pattern.usual_days })); /* paid before the due date comes as a minus: said as days early, never "-47 days after" */
  return '<span style="color:' + tone.colour + '" data-tone="' + esc(code || 'no_history') + '">● ' + esc(tx(tone.word)) + '</span>' + esc(usual);
}
/** the customers the box lists: every customer with something owed or a pattern, the one owing most first */
function payPatternRowsOf(parties) {
  return (parties || []).filter((row) => row.side !== 'supplier' && row.pattern && (Number(row.balance_minor) > 0 || (row.pattern.paid || []).length)).sort((first, second) => Math.abs(Number(second.balance_minor) || 0) - Math.abs(Number(first.balance_minor) || 0));
}
/** the list's columns (a CBList mount: the header, columns chooser and scroll are the list's own): name · owed now · the words · the line */
/** what the pattern list says when there is nothing to show: one home, the Dues page reads it too */
function payPatternEmpty() { return { title: tx('Nobody has a payment pattern yet') }; }
function payPatternCols(currency) {
  return [
    { key: 'party', label: tx('Customer'), prio: 1, w: 220, stretch: true, html: true, cell: (row) => '<button type="button" class="cbl-tbtn" data-cbsid="CMP033-B01" data-testid="pay-pattern-open" onclick="bkPayPatternOpen(\'' + escJs(row.party_id) + '\')">' + esc(bkPartyLabel(row.party_id, row.name)) + '</button>' },
    { key: 'owed', label: tx('Owed now'), prio: 2, num: true, w: 110, html: true, cell: (row) => esc(bkMoney(Math.abs(Number(row.balance_minor) || 0), currency)) },
    { key: 'tone', label: tx('Pattern'), prio: 3, w: 240, html: true, cell: (row) => payPatternWords(row.pattern) },
    { key: 'line', label: tx('Days late per invoice'), prio: 4, w: 140, html: true, cell: (row) => payPatternLine(row.pattern) }
  ];
}
/** the box under the Receivables list: the title and an empty host, the list is mounted into it */
function bkPayPatternHTML(parties) {
  if (!payPatternRowsOf(parties).length) return '';
  return '<details open class="bk-pay-pattern" data-testid="pay-pattern"><summary><b>' + esc(tx('Payment pattern')) + '</b> <span style="color:var(--grey)">' + esc(tx('How each customer pays: filled = paid, hollow = still open')) + '</span></summary><div id="bk_pay_pattern_list"></div></details>';
}
/** after the Receivables list is mounted: the box goes under it (Receivables side only; the payables side has no pattern) */
function bkPayPatternMount(body, reply) {
  if (!body || !reply) return;
  const old = body.querySelector('[data-testid=pay-pattern]');
  if (old) old.remove();
  body.insertAdjacentHTML('beforeend', bkPayPatternHTML(reply.parties));
  const host = document.getElementById('bk_pay_pattern_list');
  if (host && window.CBList) CBList.mount(host, { key: 'pay-pattern', t: tx, rows: () => payPatternRowsOf(reply.parties), id: (row) => row.party_id, rowTid: (row) => 'pay-pattern-row-' + row.party_id, defaultCols: payPatternCols(reply.currency).map(function (column) { return column.key; }), columns: payPatternCols(reply.currency), empty: payPatternEmpty() });
}
/** a name pressed: that party's page (the Ledgers tab), under the control account of its side ('rcv' when none is said, 'pay' for a supplier) */
function bkPayPatternOpen(partyId, side) {
  const control = Object.keys(BK_CTRL).filter((code) => BK_CTRL[code].side === (side || 'rcv'))[0];
  bkTab('ledgers');
  if (control) bkLtPickParty(partyId, control);
}
/** the customer page's line: this customer's pattern as one box (the api's /party/:id/bills?pattern=1 answer) */
function bkPayPatternOne(pattern) {
  if (!pattern) return '';
  return '<div class="bk-pay-pattern" data-testid="pay-pattern-one"><b>' + esc(tx('Payment pattern')) + '</b> ' + payPatternWords(pattern) + ' ' + payPatternLine(pattern) + '</div>';
}
