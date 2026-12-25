/* cap-crm-dues.js — CB CRM: the money a party list SAYS, every figure the server sent and nothing added up here.
 * OWNS      the Dues cell (crmDueCell · crmDueListCell · crmNothingDueCell) · the sign-free figure (crmMoneyWord) · the Dues column's sort key (crmDuesSortKey) · the unbilled orders' sentence (crmUnbilledMoney · crmUnbilledSaid) · the list head's party count and the server's money head (crmGroupFig); lifted out of cap-crm.js (2026-12-01, size ratchet: one responsibility, the party money; behaviour unchanged)
 * CALLED BY crm.html (<script src>, right after cap-crm.js) · cap-crm.js (crmPartyCols, crmPartySorts, the list's group head) · cap-crm-record.js (crmUnbilledSaid)
 * FLOW      the server's party row (balance_minor · owes_us_minor · we_owe_minor · unbilled · heads) → these painters → bkMoney; the direction is a word, the figure is the server's
 * DEPENDS   one way: this file reads CRM, tx, esc, bkMoney, bkDate, crmPlural (cap-crm.js / the page); cap-crm.js reaches it only through these named functions at paint time
 * CARD      11-crm-and-marketing/parties-one-record-timeline-interactions
 * ID        CRM001
 * OWNER     cb-crm
 * RISK      money
 */
'use strict';
/** the unbilled orders' sum as said: the figure; "hidden" when every one was hidden; the figure and "some hidden" when only some were (RAIL-146h) */
function crmUnbilledMoney(unbilled, currency) {
  if (unbilled.cost_hidden && unbilled.minor == null) return tx('hidden'); // the server's own shape for a cost-blind reader: { n, minor: null, currency, cost_hidden: true }
  if (unbilled.hidden && !unbilled.minor) return tx('hidden');
  return bkMoney(unbilled.minor, unbilled.currency || currency || CRM.currency) + (unbilled.hidden ? ' · ' + tx('some hidden') : '');
}
/** "2 orders not billed yet ₹840" - the ONE sentence for the server's { n, minor, currency } (the record's chip says the same words); '' when nothing is waiting. minor is null across two currencies: the count alone. */
function crmUnbilledSaid(unbilled, currency) {
  if (!unbilled || !unbilled.n) return '';
  return (
    crmPlural(unbilled.n, 'order not billed yet', 'orders not billed yet') +
    (unbilled.minor == null && !unbilled.hidden && !unbilled.cost_hidden ? '' : ' ' + crmUnbilledMoney(unbilled, currency))
  );
}
/** CRM-2: the cell for a party owing nothing: a customer the server counts no bill for (customer.txn_count 0) who is not a supplier (a supplier's bills are not in that count) has nothing to settle, so "Nothing yet", else "Settled" */
function crmNothingDueCell(party, testAttr) {
  var never = party.customer && !party.supplier && Number(party.txn_count) === 0;
  return '<span class="due ' + (never ? 'sub' : 'settled') + '"' + testAttr + '>' + esc(tx(never ? 'Nothing yet' : 'Settled')) + '</span>';
}
/** a figure said without its sign (the words "you'll get / you'll give" carry the direction): a display of the server's number, never a new one */
function crmMoneyWord(minor) {
  return bkMoney(Math.abs(minor), CRM.currency);
}
/** the party row's money, mapped once from the API's nested dues { balance_minor · customer_oldest_due · customer_no_terms · owes_us_minor · we_owe_minor · net_label } (dues is null when the server sent none): every field is the server's own */
function crmDuesFrom(row, dues) {
  row.balance_minor = dues ? dues.balance_minor : null;
  row.oldest_due = dues ? dues.customer_oldest_due : null;
  row.no_terms = !!(dues && dues.customer_no_terms); /* what a CUSTOMER owes is late by the customer half's own due day */
  row.owes_us_minor = dues ? dues.owes_us_minor : null;
  row.we_owe_minor = dues ? dues.we_owe_minor : null;
  row.net_label = dues ? dues.net_label : null;
  crmDuesFactsFrom(row, dues);
}
/** DISP-G1 / P1-1b: the server's own facts, kept as sent: null or absent (an older api, or a cost-blind reader: R2 hides the money key, the date and the late word stay) paints nothing, never 0 */
function crmDuesFactsFrom(row, dues) {
  row.customer_disputed_minor = dues ? dues.customer_disputed_minor : null;
  row.supplier_oldest_due = dues ? dues.supplier_oldest_due : null;
  row.supplier_no_terms = !!(dues && dues.supplier_no_terms);
  row.supplier_overdue = !!(dues && dues.supplier_overdue);
}
/** the Dues column's sort key: the figure the column shows, as the server sent it, with no sign change: what we owe them when the party is only a supplier, else what they owe us (a both-sides party sorts by its customer half, never by 0) */
function crmDuesSortKey(party) {
  var supplierOnly = !(party.roles || []).includes('customer') && (party.roles || []).includes('supplier');
  return Number((supplierOnly ? party.we_owe_minor : party.owes_us_minor) || 0);
}
/** the oldest due day a due is said by: the customer half's, else (a supplier we owe) the supplier half's own */
function crmOldestDay(party, weOwe) {
  return party.oldest_due || (weOwe ? party.supplier_oldest_due : null);
}
/** " · oldest due <day>" for the title of a due; nothing when no day */
function crmOldestSaid(party, weOwe) {
  var dueDay = crmOldestDay(party, weOwe);
  return dueDay ? ' · ' + tx('oldest due') + ' ' + bkDate(dueDay) : '';
}
/** late by the server's own flag, or (a supplier we owe) by the supplier half's own flag */
function crmIsLate(party, weOwe) {
  return party.dues_overdue || (weOwe && party.supplier_overdue);
}
/** no terms on the half the due belongs to */
function crmHasNoTerms(party, weOwe) {
  return party.no_terms || (weOwe && party.supplier_no_terms);
}
/** the late / no-terms words beside a due: the server's own flag (dues.overdue) and its oldest due day; no terms = never late (Q3) */
function crmDueLate(party, balance) {
  var weOwe = balance < 0,
    dueDay = crmOldestDay(party, weOwe);
  return crmIsLate(party, weOwe)
    ? ' <span class="late red" data-testid="party-due-late-' +
        esc(party.party_id) +
        '">· ' +
        esc(tx(dueDay ? CB_SAID.overdueSince : CB_SAID.overdue)) +
        (dueDay ? ' ' + esc(bkDate(dueDay)) : '') +
        '</span>'
    : crmHasNoTerms(party, weOwe) && balance ? ' <span class="sub" data-testid="party-due-noterms-' + esc(party.party_id) + '">· ' + esc(tx('no terms set')) + '</span>' : '';
}
/** the two facts a due can carry besides its late word: the customer half's DISPUTED part (a money key: the server sends null to a reader who may not see it, so nothing is said), and, on a party we are owed by whose supplier half is late, that we are the late ones */
function crmDueFacts(party, balance) {
  return crmDisputedSaid(party) + crmLateUsSaid(party, balance);
}
/** "Disputed ₹250" - the customer half's disputed part through the one formatter; nothing when the server sent null (cost-blind) or no figure */
function crmDisputedSaid(party) {
  if (!Number(party.customer_disputed_minor)) return '';
  return [' <span class="sub" data-testid="party-due-disputed-', esc(party.party_id), '">· ', esc(tx(CB_SAID.dispute)), ' ', esc(bkMoney(party.customer_disputed_minor, CRM.currency)), '</span>'].join('');
}
/** a party we are owed by whose SUPPLIER half is late: we are the late ones (the server's supplier_overdue, never worked out here) */
function crmLateUsSaid(party, balance) {
  if (!(balance > 0 && party.supplier_overdue && !party.dues_overdue)) return '';
  return [' <span class="late red" data-testid="party-due-supplier-late-', esc(party.party_id), '">· ', esc(tx('You are late paying')), '</span>'].join('');
}
/** no balance on the row: "hidden" when the server says the reader may not see purchase money (cost_hidden), else a dash */
function crmDueHiddenCell(party) {
  return party.dues && party.dues.cost_hidden ? '<span class="sub" data-testid="party-due-hidden-' + esc(party.party_id) + '">' + esc(tx('hidden')) + '</span>' : '<span class="sub">—</span>';
}
/** ⭐ A DUE IS SAID THE WAY A SHOPKEEPER SAYS IT: "₹12,450 you'll get" (green) / "₹4,816 you'll give" (red) — a symbol AND a word AND a colour, never the colour alone.
 *  The figure is the server's stored balance (+ they owe you), painted by bkMoney; the sign only picks the word. */
function crmDueCell(party) {
  if (!CRM.ledger) return '<span class="sub">—</span>';
  if (party.balance_minor == null) return crmDueHiddenCell(party);
  var balance = Number(party.balance_minor || 0),
    weOwe = balance < 0,
    late = [crmDueLate(party, balance), crmDueFacts(party, balance)].join('');
  var testAttr = ' data-testid="party-due-' + esc(party.party_id) + '"', oldest = crmOldestSaid(party, weOwe);
  if (!balance) return crmNothingDueCell(party, testAttr);
  return balance > 0
    ? '<span class="due get"' +
        testAttr +
        ' title="' +
        esc(tx('They owe you') + oldest) +
        '"><span aria-hidden="true">↓</span> ' +
        esc(bkMoney(balance, CRM.currency)) +
        ' <span class="w">' +
        esc(tx("you'll get")) +
        '</span>' +
        late +
        '</span>'
    : '<span class="due give"' +
        testAttr +
        ' title="' +
        esc(tx('You owe them') + oldest) +
        '"><span aria-hidden="true">↑</span> ' +
        esc(crmMoneyWord(balance)) +
        ' <span class="w">' +
        esc(tx("you'll give")) +
        '</span>' +
        late +
        '</span>';
}
/** CRM-32: the Dues column. An order that is unpaid but NOT BILLED YET is not "Settled" (walk W41): the server's per-party figure (`p.unbilled`, the Tasks Billed tag's own test) is said instead of Settled, or beside what is owed. */
function crmDueListCell(party) {
  var said = crmUnbilledSaid(party.unbilled, CRM.currency);
  if (!said) return crmDueCell(party);
  var tag = '<span class="tag amber" data-testid="crm-unbilled-' + esc(party.party_id) + '">' + esc(said) + '</span>';
  if (!CRM.ledger || party.balance_minor == null) return tag;
  if (!Number(party.balance_minor || 0)) return '<span class="due" data-testid="party-due-' + esc(party.party_id) + '">' + tag + '</span>';
  return crmDueCell(party) + ' ' + tag;
}
/** the people-lists' group head: "5 parties · ₹12,450 you'll get · ₹4,816 you'll give". The money part is the SERVER's head over the whole list (`heads`, the books' own sum), shown only on the head that IS the whole
 *  list; a smaller group (by role, connection, segment) says its count and no money, because no figure is made here (DESIGN-CRM-PARTY-MONEY section 4). `partial` says the list was cut at the server's cap. */
function crmGroupFig(rows) {
  var out = [crmPlural(rows.length, 'party', 'parties')];
  return (rows.length === CRM.rows.length ? out.concat(crmHeadsParts(CRM.heads)) : out).join(' · ');
}
/** the money parts of the whole list's head: what you'll get and give, partial, or why the totals are missing (the api refused them: country setup unfinished) */
function crmHeadsParts(heads) {
  var out = [];
  if (CRM.ledger && heads) {
    if (heads.owes_us_minor) out.push(bkMoney(heads.owes_us_minor, CRM.currency) + ' ' + tx("you'll get"));
    if (heads.we_owe_minor) out.push(bkMoney(heads.we_owe_minor, CRM.currency) + ' ' + tx("you'll give"));
    if (heads.partial) out.push(tx('partial'));
  }
  if (CRM.headsRefused) out.push(cbRefusalSaid(CRM.headsWhy, failWords(CRM.headsWhy, tx('totals show once setup is finished')))); /* the api's own sentence, carrying its code (data-cb-error-code); the old words only when it sent none */
  return out;
}
