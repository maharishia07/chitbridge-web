/* app/bank-one-choices.js — what the open line of the one-screen Bank page can settle: open invoices, people and businesses, keep on account, the open bill the books ask about (lifted from the old Add sheet).
 * ID        BKS014
 * OWNS      bnoGroups(item) · bnoChosen(value) · bnoSettles(item) · bnoChoicePress(at) · bnoPress (every press on the page)
 * CALLED BY bank-one-line.js (the ledger dropdown, the lines under the box) · bank-one.js (the presses)
 * FLOW      a choice ──▶ the sheet's controller: editParty · resolveLine · pickBill · keepOnAccount · useBill ──▶ the line is worked out again ──▶ Post
 * ⭐ NOTHING IS WORKED OUT HERE: every amount is an open figure the engine or the books gave, every answer is the Add sheet's own.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (says which invoice or bill a line settles)
 */
'use strict';
const bnoPerson = (id) => bkbBookParties().filter((one) => String(one.id) === String(id))[0] || null;
/** one open invoice in words: who (when not said already), its number, when due, what is still open */
const bnoBillWords = (bill, who) => [who, bill.bill_no || bill.ref, bill.due_date ? txf('due {date}', { date: bnoDate(bill.due_date) }) : bill.date ? bnoDate(bill.date) : '', bnoMoney(bill.open_minor)].filter(Boolean).join(' · ');
/** one choice and one group of the one dropdown (CBTopRow): [value, words], a heading before its own */
const bnoOption = (value, words) => [value, words];
const bnoGroup = (label, options) => (options.length ? [{ group: label }].concat(options) : []);
/** the open line's one list: what already stands (open invoices and bills), then the costs or the income, own accounts, loan, tax office, owner, people, money back, and "not known yet" last. A ledger is number and name, by number, and stands once. Money in: the named customer's open invoices, then other customers'. Money out: the suppliers' open bills (by the door Dues pays through, with the line's date and account). One press names the person and the paper; then the people */
function bnoGroups(item, ledgers) {
  const moneyIn = !!item.line.credit_minor, named = item.party && item.party.status === 'existing' ? String(item.party.id) : '';
  let groups = [];
  const owing = (refs) => CBBankPreview.oldestDueFirst(bkbOpenItems().filter((one) => one.side === (moneyIn ? 'customer' : 'supplier') && refs.indexOf(one.ref) < 0 && (!one.currency || !item.currency || one.currency === item.currency) && bnoPerson(one.party)));
  if (!moneyIn) groups = bnoGroup(tx('Open bills'), owing([]).map((one) => bnoOption('inv:' + one.ref, bnoBillWords(one, bnoPerson(one.party).name))));
  else {
    const mine = CBBankPreview.oldestDueFirst(item.openBills || []), refs = mine.map((bill) => bill.ref);
    groups = bnoGroup(named ? txf('Open invoices of {name}', { name: item.party.name }) : tx('Open invoices'), mine.map((bill) => bnoOption('bill:' + bill.ref, bnoBillWords(bill))));
    groups = groups.concat(bnoGroup(tx('Open invoices'), owing(refs).map((one) => bnoOption('inv:' + one.ref, bnoBillWords(one, bnoPerson(one.party).name)))));
  }
  const people = bkbBookParties().filter((one) => one.id && one.name && one.kind !== (moneyIn ? 'supplier' : 'customer') && String(one.id) !== named);
  return groups.concat(bnoKindGroups(item, ledgers, bnoGroup(tx('People and businesses'), people.map((one) => bnoOption('party:' + one.id, one.name)))));
}
/** "what is this?": the engine's own closed list (own accounts, card, cash, loan, drawings, tax office, Suspense), the same one the old page asks with */
function bnoKindList(item) {
  const listed = CBBankEntry.whatIsThis({ country: bkbCountry(), own_accounts: bkshOwnAccounts(), statement_account: bkshStatementOwn(), refused: bkshRefusedOpt().refused }).items || [];
  return listed.filter((one) => one.side === 'both' || one.side === (item.line.credit_minor ? 'in' : 'out')).filter((one) => one.id !== 'sales_return' /* it asks the customer first: its own group */);
}
const bnoAccountId = (one) => one.role || one.code;
/** the ledger kinds in the order a person looks: costs or income, own accounts, loan, tax office, owner; `park` (not known yet) is drawn last */
const BNO_KIND_ORDER = ['expense', 'other_income', 'transfer', 'card_settlement', 'cash', 'loan_taken', 'loan_repaid', 'tax_payment', 'drawings', 'park'];
/** money in that is the business's own: a sale with no invoice and the owner's money, before the income ledgers, each with its ledger's number and name */
const BNO_FIRST = ['sale', 'owner_capital'];
const bnoFirstGroups = (listed) => BNO_FIRST.flatMap((id) => listed.filter((kind) => kind.id === id).flatMap((kind) => bnoGroup(kind.words, [bnoOption('kind:' + id, bflNamed(bnoAccountId(kind.accounts[0]), kind.accounts[0].name))])));
/** the dropdown's groups for one line: the usual kinds, the ledgers of the books and the people */
function bnoKindGroups(item, ledgers, people) {
  const listed = bnoKindList(item).slice().sort((x, y) => BNO_KIND_ORDER.indexOf(x.id) - BNO_KIND_ORDER.indexOf(y.id));
  const costs = item.line.debit_minor ? 'expense' : 'other_income';
  const costsKind = listed.filter((kind) => kind.id === costs)[0];
  /* the ledgers of the books, plain values: picked with the tax tick; the same ledger is not offered again as a kind */
  const idOf = (one) => one.role || one.code || one.id || '';
  const flat = ledgers.slice().sort(bkwByNumber).map((one) => bnoOption(idOf(one), bflNamed(idOf(one), one.name || one.words || idOf(one))));
  const shown = ledgers.map(idOf);
  const ownChoice = listed.filter((kind) => kind.fixed).flatMap((kind) => kind.accounts.map(bnoAccountId)); /* cash and the card takings have a choice of their own: not offered again under own accounts */
  const optionOf = (kind) => {
    const accounts = kind.accounts.filter((account) => shown.indexOf(bnoAccountId(account)) < 0 && !(kind.id === 'transfer' && ownChoice.indexOf(bnoAccountId(account)) >= 0)).sort(bkwByNumber);
    if (kind.ask === 'account' && !accounts.length) return [];
    const value = (account) => 'kind:' + kind.id + (kind.ask === 'account' ? ':' + bnoAccountId(account) : '');
    return bnoGroup(kind.words, accounts.length ? accounts.map((account) => bnoOption(value(account), bflNamed(bnoAccountId(account), account.name))) : [bnoOption('kind:' + kind.id, kind.words)]);
  };
  const refunds = item.line.debit_minor ? bkshNow().ctl.customers().map((who) => bnoOption('refund:' + who.id, who.name)) : [];
  return bnoFirstGroups(listed).concat(bnoGroup(costsKind ? costsKind.words : tx('Ledger'), flat), listed.filter((kind) => kind.id !== 'park' && BNO_FIRST.indexOf(kind.id) < 0).flatMap(optionOf),
    listed.some((kind) => kind.id === 'transfer') ? bnoGroup(tx('Own account not listed'), [bnoOption('addown:', tx('Add a savings account'))]) : [],
    people, bnoGroup(tx('Money back to a customer'), refunds), bnoGroup(tx('Something else'), [bnoOption('entry:', tx('Something else: add it as an entry'))]),
    listed.filter((kind) => kind.id === 'park').flatMap(optionOf));
}
/** the line goes to this person, the way the old page's "Use this party" does it */
function bnoName(key, person) {
  const said = bkshNow().ctl.editParty(key, { status: 'existing', id: person.id, name: person.name });
  return said && said.ok === false ? said : bkshNow().ctl.resolveLine(key);
}
/** a choice from the groups; true when the value was one of them */
function bnoChosen(value) {
  const at = value.indexOf(':'), what = value.slice(0, at), ref = value.slice(at + 1), key = BANK_ONE.open;
  if (at < 0 || (what !== 'addown' && !Object.prototype.hasOwnProperty.call(BNO_CHOICE, what))) return false;
  BANK_ONE.addown = what === 'addown' ? key : '';
  if (what === 'addown') return true;
  const said = BNO_CHOICE[what](key, ref);
  BANK_ONE.pick = null;
  BANK_ONE.refused = bnoRefusedWords(said);
  if (what === 'kind' && !BANK_ONE.refused) bnoSayLacking(key);
  return true;
}
/** the controller's refusal of a choice, '' when it took it */
function bnoRefusedWords(said) {
  return said && said.ok === false ? said.why || '' : '';
}
/** a choice that leaves the line unfinished says what it still lacks */
function bnoSayLacking(key) {
  const now = bkshNow().ctl.view().items.filter((one) => one.key === key)[0];
  if (now && !bnoCanPost(now)) BANK_ONE.refused = bnoWhyNot(now, tx('Tax'));
}
/** what each group of the dropdown does with its choice */
const BNO_CHOICE = {
  entry: (key) => bkshEntry(key), /* the old page's way for what a line cannot finish (money the owner puts in, equipment): the entry form, filled from this line */
  refund: (key, ref) => {
    BANK_ONE.refund = { key, id: ref };
    const said = bkshNow().ctl.refund(key, ref, '');
    Promise.resolve(bkshNow().ctl.loadSales(ref)).then(bnoAgain);
    return said;
  },
  kind: (key, ref) => {
    const [kind, account] = ref.split(':');
    const tax = kind === 'sale' && bnoRegistered() && bnoKinds().on ? { tax_kind: bnoKinds().on } : {}; /* shown ticked before Post; unticked it is a sale free of tax */
    return bkshNow().ctl.resolveLine(key, account ? { kind, account } : Object.assign({ kind }, tax));
  },
  party: (key, ref) => {
    const person = bnoPerson(ref);
    return person ? bnoName(key, person) : null;
  },
  bill: (key, ref) => bkshNow().ctl.pickBill(key, ref),
  inv: (key, ref) => {
    const open = bkbOpenItems().filter((one) => one.ref === ref)[0], person = open && bnoPerson(open.party);
    const said = person ? bnoName(key, person) : null;
    return said && said.ok !== false ? bkshNow().ctl.pickBill(key, ref, open) : said;
  }
};
/** what a press on Post will settle, and the answers that go with it */
function bnoSettles(item) {
  const event = item.event || {}, against = event.type === 'payment_received' || event.type === 'payment_made' ? item.against || [] : [];
  const foot = (inner) => '<div class="bno-foot">' + inner + '</div>', button = (at, words) => '<button type="button" data-cbsid="CMP005" class="btn" data-bno-choice="' + at + '" data-testid="bno-choice-' + at + '">' + bkbE(words) + '</button>';
  return bnoAgainstHtml(against, event, foot) + bnoStaysHtml(item, against, foot, button) + bnoAddPartyHtml(item, foot, button) + bnoAsks(item, foot, button) + bnoMore(item, foot, button) + bnoSameBillHtml(item, foot, button);
}
/** the invoices or bills a press on Post settles */
function bnoAgainstHtml(against, event, foot) {
  return against.map((one) => foot('<span class="grow" data-testid="bno-settles">' + bkbE(txf(event.type === 'payment_made' ? 'Settles bill {no}' : 'Settles invoice {no}', { no: one.bill_no || one.against_ref }) + ' · ' + bnoMoney(one.amount_minor) + (one.open_minor ? ' ' + txf('of {amount} open', { amount: bnoMoney(one.open_minor) }) : '')) + '</span>')).join('');
}
/** what stays on the person's account, or the question which invoice it is */
function bnoStaysHtml(item, against, foot, button) {
  const name = (item.party && item.party.name) || item.partyName || '';
  const rest = item.onAccount && against.length ? foot('<span class="grow">' + bkbE(txf("{amount} stays on {name}'s account.", { amount: bnoMoney(item.onAccount), name })) + '</span>') : '';
  if (item.kept) return rest + foot('<span class="grow" data-testid="bno-kept">' + bkbE(txf("{amount} stays on {name}'s account. Nothing is settled.", { amount: bnoMoney(item.line.credit_minor), name })) + '</span>');
  if (item.needs !== 'which_invoice') return rest;
  return rest + foot('<span class="grow">' + bkbE(CBBankWords.say('whichInvoice')) + '</span>' + button('keep', txf('Keep {amount} on account for {name}', { amount: bnoMoney(item.line.credit_minor), name })));
}
/** a name the statement gives that the books do not know yet */
function bnoAddPartyHtml(item, foot, button) {
  const party = item.party;
  if (!party || party.status !== 'new' || !party.named) return '';
  return foot(button('add', txf(party.kind === 'customer' ? 'Add {name} as a customer' : 'Add {name} as a supplier', { name: party.name })));
}
/** an open bill of the same amount, asked before the line is taken as a plain payment */
function bnoSameBillHtml(item, foot, button) {
  const asked = bkshNow().ctl.view().results[item.key];
  if (!asked || asked.needs !== 'which_bill' || !asked.bill) return '';
  return '<p class="bno-why" data-testid="bno-which-bill">' + bkbE(txf('Same amount as an open bill ({ref}, {amount}). Use it?', { ref: asked.bill.ref, amount: bnoMoney(asked.bill.open_minor) })) + '</p>' + foot(button('billyes', tx('Yes, settle that bill')) + ' ' + button('billno', tx('No, pick an account')));
}
/** the owner's money from a bank line: is it to stay, or a loan? */
const bnoStayHtml = (item, foot, button) => (item.event && item.event.capital ? '<p class="bno-why" data-testid="bno-stay">' + bkbE(tx('Is this money to stay in the business, or is it a loan? Press Post if it stays.')) + '</p>' + foot(button('asloan', tx('It is a loan'))) : '');
/** the old page's own questions: a new savings account's name, the loan and its interest, which tax a payment settles, tax on a card fee, and the engine's caution on drawings */
function bnoAsks(item, foot, button) {
  const what = item.what || {}, field = (name, words, extra) => '<input data-cbsid="CMP005" class="inp" type="text" data-bno-field="' + name + '" data-testid="bno-' + name + '" aria-label="' + bkbE(words) + '" placeholder="' + bkbE(words) + '"' + (extra || '') + '>';
  let html = '';
  const note = bnoKindList(item).filter((one) => one.id === what.kind && one.note)[0];
  if (note) html += '<p class="bno-why">' + bkbE(note.note) + '</p>';
  html += bnoStayHtml(item, foot, button);
  if (BANK_ONE.addown === item.key) html += foot(field('addown', CBBankWords.say('newSavings'), ' maxlength="60"') + button('addown', tx('Add it')));
  if (['interest', 'interest_too_big', 'which_loan'].indexOf(item.needs) >= 0) {
    const loans = bkshNow().ctl.loans(), picked = bkshNow().ctl.loanOf(item.key);
    html += foot((loans.length ? '<select data-cbsid="CMP005" class="inp" data-bno-field="loan" data-testid="bno-loan" aria-label="' + bkbE(tx('Which loan does this pay?')) + '"><option value="">' + bkbE(tx('Choose a loan')) + '</option>' + loans.map((one) => '<option value="' + bkbE(one.ref) + '"' + (picked === one.ref ? ' selected' : '') + '>' + bkbE((one.lender || one.ref) + ' · ' + one.ref + ' · ' + txf('owes {amount}', { amount: bnoMoney(one.outstanding_minor) })) + '</option>').join('') + '</select>' : '') +
      bnoMoneyBox('interest', tx("Interest in this payment, from the lender's statement")) + button('interest', tx('Use this interest')));
  }
  if (item.needs === 'which_liability') html += '<p class="bno-why">' + bkbE(CBBankWords.say('whichTaxSettled')) + '</p>' + foot((what.options || []).map((one) => button('tax:' + one.id, one.words)).join(' '));
  if (item.needs === 'fee_tax' && item.split) html += foot('<span class="grow">' + bkbE(txf('The card company kept {amount} as its fee. Is there tax on it?', { amount: bnoMoney(item.split.fee_minor) })) + '</span>' + button('fee:tax', tx('Yes, tax on the fee')) + button('fee:none', tx('No tax')));
  return html;
}
/** a sum a line asks for: the one money input in the shop's money, with what it is for said in the box */
const bnoMoneyBox = (name, words) => bkMoneyInput({ id: 'bno_' + name, tid: 'bno-' + name, cur: bkCur(), text: '', ph: words, w: '100%', extra: 'data-bno-field="' + name + '" aria-label="' + bkbE(words) + '"' });
/** the loan picked and the interest typed, to the controller: the money reader turns the figure to minor units; what is still missing is the controller's to say */
function bnoInterest(key) {
  const value = (name) => { const node = document.querySelector('[data-bno-field="' + name + '"]'); return node ? String(node.value).trim() : ''; };
  if (value('loan')) bkshNow().ctl.loan(key, value('loan'));
  const typed = value('interest'), currency = String(bkCur() || '').toUpperCase();
  if (!typed) return bkshNow().ctl.interest(key, '');
  const wrong = CBUiMoney.refusal(typed, currency), minor = wrong ? NaN : CBUiMoney.minor(typed, currency);
  return wrong || !(minor >= 0) ? { ok: false, why: wrong || CBBankWords.say('interestAsNumber') } : bkshNow().ctl.interest(key, minor);
}
/** which tax: only the pack's own head is posted from a bank line, the rest are added as an entry (the old page's rule and words) */
function bnoLiability(key, item, id) {
  const head = (bnoKindList(item).filter((one) => one.id === 'tax_payment')[0] || {}).head, named = ((item.what && item.what.options) || []).filter((one) => one.id === id)[0];
  return head && id === head ? bkshNow().ctl.resolveLine(key, { kind: 'tax_payment' }) : { ok: false, why: txf('{name} is not added from a bank line yet: add it as an entry in Books.', { name: named ? named.words : id }) };
}
async function bnoAddOwn(key) {
  const node = document.querySelector('[data-bno-field="addown"]'), name = node ? node.value.trim() : '';
  if (!name) return;
  const made = await bkshAddOwnAccount(name);
  BANK_ONE.refused = made.ok ? '' : made.why;
  if (made.ok) { BANK_ONE.addown = ''; bkshNow().ctl.resolveLine(key, { kind: 'transfer', account: made.code }); }
  bnoAgain();
}
/** refunds, a returned cheque, the same money twice, and pay staff: the old page's questions and presses */
function bnoMore(item, foot, button) {
  return bnoRefundHtml(item, foot, button) + bnoReceiptHtml(item, foot, button) + bnoSameAgainHtml(item, foot, button) + bnoHeldHtml(item, foot, button);
}
/** a bill on hold: the money has left the bank, so the line asks which it is, in the line (no dialog) */
function bnoHeldHtml(item, foot, button) {
  const held = bkshNow().ctl.heldFor(item.key);
  if (!held.length) return '';
  const said = CBPaySpread.holdSaid(held, (one) => bkBillNo(one.bill_no, one.against_ref, one.date, false));
  return '<p class="bno-why" data-testid="bno-held-bill">' + bkbE(said) + '</p>' + foot(CBPaySpread.holdAnswers().map((one) => button(one[0], one[1])).join(' '));
}
/** a small dropdown of the box: its first option says what is asked */
function bnoFieldSelect(name, first, options) {
  return '<select data-cbsid="CMP005" class="inp" data-bno-field="' + name + '" data-testid="bno-' + name + '" aria-label="' + bkbE(first) + '"><option value="">' + bkbE(first) + '</option>' + options.map((one) => '<option value="' + bkbE(one[0]) + '">' + bkbE(one[1]) + '</option>').join('') + '</select>';
}
/** a refund of a sale: which sale it takes back */
function bnoRefundHtml(item, foot, button) {
  if (!BANK_ONE.refund || BANK_ONE.refund.key !== item.key) return '';
  const sales = bkshNow().ctl.salesOf(BANK_ONE.refund.id);
  const said = '<p class="bno-why">' + bkbE(tx('A refund of a sale: the sale and its tax both go down, nothing is booked as a cost')) + '</p>';
  if (!sales.length) return said;
  const options = sales.map((one) => bnoOption(one.ref, [one.bill_no || one.ref, one.date ? bnoDate(one.date) : '', bnoMoney(one.amount_minor)].filter(Boolean).join(' · ')));
  return said + foot(bnoFieldSelect('sale', tx('Which sale? (not needed)'), options) + button('sale', tx('Use this sale')));
}
/** a payment the bank sent back: which receipt it was */
function bnoReceiptHtml(item, foot, button) {
  if (item.needs !== 'which_receipt') return '';
  const choices = bkshNow().ctl.receiptChoices(item.line || {});
  if (!choices.length) return '<p class="bno-why">' + bkbE(tx('No payment from a customer of this amount in your books. Ask the party, or record the payment first and load the statement again.')) + '</p>';
  const options = choices.map((one) => bnoOption(one.ref, [one.party_name || tx('Customer'), one.date ? bnoDate(one.date) : '', bnoMoney(one.amount_minor)].filter(Boolean).join(' · ')));
  return '<p class="bno-why">' + bkbE(CBBankWords.say('whichReceiptReturned')) + '</p>' + foot(bnoFieldSelect('receipt', tx('Choose a payment'), options) + button('receipt', tx('Use this payment')));
}
/** the same money seen twice: one payment or two */
function bnoSameAgainHtml(item, foot, button) {
  const asked = bkshNow().ctl.view().results[item.key];
  if (!asked || asked.needs !== 'same_again') return '';
  const already = (asked.warnings || []).map((one) => one.words || '').filter(Boolean).join(' ') || asked.why || '';
  const said = '<p class="bno-why" data-testid="bno-already">' + bkbE(already) + '</p>';
  if (asked.duplicated) return said + foot(button('second', tx('Pay anyway')) + ' ' + button('openbills', tx('Open the bills')));
  return said +
    (asked.onBank ? '' : '<p class="bno-why">' + bkbE(tx('That receipt was not recorded to the bank, so this line stays open. If it was cash you then paid into the bank, record it as cash banked.')) + '</p>') +
    foot((asked.onBank ? button('same', tx('Same money')) + ' ' : '') + button('second', tx('A second payment')));
}
/** what a choice in the dropdown does to the open line */
function bnoChoicePress(at) {
  const key = BANK_ONE.open, item = bkshNow().ctl.view().items.filter((one) => one.key === key)[0];
  if (!item) return;
  if (at === 'addown') return void bnoAddOwn(key);
  if (at === 'staff') return bnoStaffPress(key);
  const said = bnoPressSaid(at, key, item);
  if (at === 'add') bnoAddNamed(key, item);
  BANK_ONE.refused = bnoRefusedWords(said);
}
/** pay staff: the old page's own press on that row */
function bnoStaffPress(key) {
  const row = bkbLineRows().filter((one) => one.item && one.item.key === key)[0];
  if (row) bankPayStaff(row);
}
/** add the statement's name to the books and give it the line */
function bnoAddNamed(key, item) {
  bkshAddParty({ name: item.party.name, kind: item.party.kind === 'customer' ? 'customer' : 'supplier' }, (added) => { if (added && added.id) { bnoName(key, added); bnoAgain(); } });
}
/** what is typed or chosen in one of the box's own fields */
function bnoFieldValue(name) {
  const node = document.querySelector('[data-bno-field="' + name + '"]');
  return node ? node.value : '';
}
/** the answer of the controller to one of the box's presses; null for a press that answers nothing */
function bnoPressSaid(at, key, item) {
  const [what, value] = at.split(':');
  if (what === 'tax') return bnoLiability(key, item, value);
  if (what === 'fee') return bkshNow().ctl.feeTax(key, value);
  return Object.prototype.hasOwnProperty.call(BNO_PRESS_SAID, at) ? BNO_PRESS_SAID[at](key) : null;
}
/** the box's own presses, each with the controller's answer */
const BNO_PRESS_SAID = {
  keep: (key) => bkshNow().ctl.keepOnAccount(key),
  asloan: (key) => bkshNow().ctl.resolveLine(key, { kind: 'loan_taken' }),
  billyes: (key) => bkshNow().ctl.useBill(key, true),
  billno: (key) => bkshNow().ctl.useBill(key, false),
  interest: (key) => bnoInterest(key),
  sale: (key) => bkshNow().ctl.refund(key, BANK_ONE.refund.id, bnoFieldValue('sale')),
  receipt: (key) => (bnoFieldValue('receipt') ? bkshNow().ctl.receipt(key, bnoFieldValue('receipt')) : { ok: false, why: tx('Choose which receipt the bank sent back.') }),
  same: (key) => bkshNow().ctl.sameMoney(key),
  second: (key) => bkshNow().ctl.secondPayment(key),
  openbills: () => { bkTab('dues'); return { ok: true }; },
  matchheld: (key) => bkshNow().ctl.matchHeld(key),
  heldpark: (key) => bkshNow().ctl.resolveLine(key, { kind: 'park' })
};
/** a press: a list, a line, "show more", or one of the open row's buttons (bank-one-line.js) */
function bnoPress(event) {
  for (const [selector, act, draws] of BNO_PRESSES) {
    const node = event.target.closest(selector);
    if (!node) continue;
    act(node);
    if (draws) bnoAgain();
    return;
  }
  bnoLinePress(event);
}
/** every press on the page, the first that holds the pressed node wins: [what, its act, whether the page is drawn again after] */
const BNO_PRESSES = [
  ['[data-bno-back]', () => (window.CBUnsaved ? CBUnsaved.leave(bnoLeave) : bnoLeave())], /* a long run asks first */
  ['[data-bno-retry]', () => location.reload()],
  ['[data-bno-file]', (node) => bnoChoose(node.getAttribute('data-bno-file'))],
  ['[data-bno-left]', (node) => bnoGoLeft(node.getAttribute('data-bno-left'))],
  ['[data-bno-tick]', (node) => bnoMarkLines(node.getAttribute('data-bno-tick'), node.checked), true],
  ['[data-bno-tickpost]', () => bnoPostTicked()],
  ['[data-bno-all]', () => bnoPostKeys(bnoFilled().map((item) => item.key))],
  ['[data-bno-transfers]', () => show('banktransfers')],
  ['[data-bno-nogstin]', () => bnoSupplierNone()],
  ['[data-bno-rule]', (node) => bnoRuleOpen(node.getAttribute('data-bno-rule'))],
  ['[data-bno-suspense]', () => bkSuspenseOpen()],
  ['[data-bno-confirm]', (node) => bnoConfirm(node.getAttribute('data-bno-confirm'))],
  ['[data-bno-tab]', (node) => { bnoShut(''); BANK_ONE.tab = node.getAttribute('data-bno-tab'); }, true],
  ['[data-bno-more]', () => { BANK_ONE.show += 100; }, true],
  ['[data-bno-post]', () => bnoPost(BANK_ONE.open)],
  ['[data-bno-yes]', (node) => bnoNearYes(node.getAttribute('data-bno-yes'))],
  ['[data-bno-held]', () => bkshNow().ctl.invoice(BANK_ONE.open, 'held'), true],
  ['[data-bno-pair]', (node) => bnoMatch(node.getAttribute('data-bno-pair')), true],
  ['[data-bno-new]', () => bkshNow().ctl.notMatch(BANK_ONE.open), true],
  ['[data-bno-till]', (node) => bnoTill(Number(node.getAttribute('data-bno-till'))), true],
  ['[data-bno-asked]', (node) => bnoAskedPress(node.getAttribute('data-bno-asked')), true],
  ['[data-testid^="bank-opening"]', () => setTimeout(bnoAgain, 0), true],
  ['[data-bno-choice]', (node) => bnoChoicePress(node.getAttribute('data-bno-choice')), true],
  ['[data-bno-undo]', (node) => bnoUndo(node.getAttribute('data-bno-undo'))],
  ['[data-bno-undoall]', () => bnoUndoAll()],
  ['[data-bno-many]', () => bnoPostMany()]
];
/** open or shut a line, with nothing said or half chosen left over */
function bnoShut(key) {
  BANK_ONE.open = key;
  BANK_ONE.said = '';
  BANK_ONE.pick = null;
  BANK_ONE.refused = '';
}
/** a press on a line of the list that is not on its own box: open it, or shut it */
function bnoLinePress(event) {
  const line = event.target.closest('[data-bno-line]');
  if (!line || event.target.closest('[select]') || event.target.closest('[input]')) return;
  const key = line.getAttribute('data-bno-line');
  bnoShut(BANK_ONE.open === key ? '' : key);
  bnoAgain();
}
/** take back every line of the statement file; a refused dry run is written into the hidden older box, so it is said here too */
function bnoUndoAll() {
  BANK_ONE.postedKey = '';
  Promise.resolve(bankHubUndo(BANK_ONE.file)).then(() => {
    const said = document.getElementById('bks_out');
    if (!said || !said.textContent.trim()) return;
    BANK_ONE.said = said.textContent.trim();
    bnoAgain();
  });
}
/** post the open line with every other line of the same payee */
function bnoPostMany() {
  const open = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0];
  if (open) bnoPost(BANK_ONE.open, bnoSamePayee(open).map((one) => one.key));
}
