/* app/books-doc.js — THE ONE FORM FOR A SALES INVOICE, A CUSTOMER CREDIT AND A SUPPLIER BILL (W-17; the owner 1 Jan 2027: one form from every door, the lines of the accepted drawing).
 * OWNS      CBBooksDoc.open(kind, tab, party): one dialog with the party, the number, the dates, the lines (app/books-doc-lines.js) and the server's answer; the rest behind "More"; ONE main action; the words of each kind (KINDS)
 * CALLED BY app/books-start.js docOpenSheet (the New sales invoice / New bill doors on Receivables, Payables, Collections and a customer's card) and, through routeEntry below, the + Entry tiles of the same three kinds
 * FLOW      open -> GET /api/books/events (the tax choices of the pack, the expense accounts) + the shop's whole party list (crmPartiesAll, ACC-493) + the dues -> ui.dialog -> Save -> POST /api/books/events { event: sale_invoice | supplier_bill, client_ref, lines[] } -> the list it was opened from reads again
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ THE PAGE HOLDS NO RULE AND ADDS NO MONEY: each typed price is read to minor units by the one money reader (bkMoneyRead); whether prices include the tax is ALWAYS sent, starting on "included"; the tax, the journal and every refusal are the api's
 *   (lib/books-manual-invoice.js through the one events door); a refusal is said in the server's own words under the button. A smart default sits inline: today's date, the party's own credit terms, the pack's one tax rate
 *   (a pack with several rates: the shop's own start, ACC-514), the shop's usual expense account. A customer on the rail is refused by the server (send the invoice instead).
 */
'use strict';
var CBBooksDoc = (function () {
  /* the words of each kind, in ONE table: what every box and button of this form is called (a field with no word fails e2e/books-doc-every-door.test.cjs) */
  var KINDS = {
    sale_invoice: { side: 'customer', title: 'New sales invoice', saveLabel: 'Save invoice', saved: 'Invoice saved.', party: 'Customer', add: 'New customer', date: 'Invoice date', number: 'Invoice number', item: 'Services', pick: 'Pick the customer first.' },
    supplier_bill: { side: 'supplier', title: 'New bill', saveLabel: 'Save bill', saved: 'Bill saved.', party: 'Supplier', add: 'New supplier', date: 'Bill date', number: "Supplier's bill number", item: 'Supplies', pick: 'Pick the supplier first.', account: 'What the bill is for' },
    sale_credit_note: { side: 'customer', title: 'Credit a customer', saveLabel: 'Save credit note', saved: 'Credit note saved.', party: 'Customer', add: 'New customer', date: 'Credit note date', against: 'Which invoice', amount: 'Amount credited, tax included', why: 'Why', pick: 'Pick the customer first.', credit: true }
  };
  var INCLUDED = [{ value: 'true', label: 'Prices include the tax', words: true }, { value: 'false', label: 'Tax is added to the prices', words: true }];
  var DUE_CHOICES = [
    { value: 'terms', label: 'By their terms', words: true },
    { value: 'receipt', label: 'On receipt', words: true },
    { value: '14', label: 'In 14 days', words: true },
    { value: '30', label: 'In 30 days', words: true },
    { value: 'date', label: 'On a date', words: true }
  ];
  var held = null;

  /** the pack's tax choices as the server lists them on the expense entry (the one list of rates: "10% GST included"); [] when the pack has none */
  function taxChoicesOf(reply) {
    var expense = ((reply && reply.events) || []).filter(function (item) { return item.kind === 'expense'; })[0];
    var field = expense && (expense.fields || []).filter(function (item) { return item.key === 'tax_rate'; })[0];
    /* the rate alone: whether it sits inside the price is the Prices choice above, never said twice */
    return ((field && field.options) || []).map(function (item) { return { value: String(item.v), label: String(item.l).replace(/\s+included$/i, '') }; });
  }
  /** ACC-514: the tax the SHOP starts a new form on, as the server lists it on the tax field (api default-tax-rate.shopDefaultOf, one reader): { value: percent as text, needsNumber } or null when the server names none. The page holds no rate. */
  function taxDefaultOf(reply) {
    var expense = ((reply && reply.events) || []).filter(function (item) { return item.kind === 'expense'; })[0];
    var field = expense && (expense.fields || []).filter(function (item) { return item.key === 'tax_rate'; })[0];
    return field && field.default !== undefined && field.default !== null ? { value: String(field.default), needsNumber: field.default_needs_supplier_number === true } : null;
  }
  /**
   * the smart default of the tax value. The server's start wins when it is one of the choices (the owner's setting, else the pack's; "0" = No tax for a shop that is not registered); a BILL whose pack says the start needs the
   * supplier's tax number starts on "0" (No tax credit) until that number is on file or typed. Without a server start (an older answer): the pack's one taxed rate when it has exactly one, else nothing (the person picks).
   */
  function defaultRate(choices, shopDefault, numberOnFile) {
    if (shopDefault && choices.some(function (item) { return item.value === shopDefault.value; })) {
      if (shopDefault.needsNumber && !numberOnFile) return choices.some(function (item) { return item.value === '0'; }) ? '0' : '';
      return shopDefault.value;
    }
    var taxed = choices.filter(function (item) { return Number(item.value) > 0; });
    return taxed.length === 1 ? taxed[0].value : '';
  }
  /** is the picked supplier's tax number on file (the party list row carries tax_ids) or typed in the form; an invoice never asks */
  function numberOnFile(kind, partyId, typed) {
    if (kind !== 'supplier_bill' || String(typed || '').trim()) return true;
    var row = ((held && held.everyone) || []).filter(function (item) { return item.party_id === partyId; })[0];
    return !!(row && ((row.tax_ids || []).length || row.gstn));
  }
  var NO_CREDIT_WORDS = "No tax credit is claimed until the supplier's tax number is on file.";
  /** the starting tax of a line for the party and number as they stand */
  function startRate(kind) { return defaultRate(held.taxes, held.taxDefault, numberOnFile(kind, value('bd_party') || held.chosenId, value('bd_taxno'))); }
  /** one line's tax takes the start, unless the person chose one for it */
  function startLine(lineId, start) {
    var box = document.getElementById(lineId);
    if (!box || box.getAttribute('data-picked') === '1') return;
    if (typeof ui.select.set === 'function') ui.select.set(lineId, start); else box.value = start;
  }
  /** the starting tax again after the supplier or the number changed, on every line the person has not chosen for: the values and the one hint line */
  function restart(kind) {
    if (!held.taxes.length) return;
    var on = numberOnFile(kind, value('bd_party'), value('bd_taxno'));
    var start = held.start.rate = defaultRate(held.taxes, held.taxDefault, on);
    for (var index = 0; index < (held.count || 1); index++) startLine('bd_tax' + (index ? '_' + index : ''), start);
    var hint = document.getElementById('bd_taxhint');
    if (hint) hint.textContent = held.taxDefault && held.taxDefault.needsNumber && !on ? tx(NO_CREDIT_WORDS) : '';
  }
  /** after the dialog is drawn: a pick of the tax is the person's (kept), a new supplier or number moves the start */
  function watchStart(kind) {
    var form = document.getElementById('bd_form');
    if (form && form.addEventListener) form.addEventListener('change', function (event) { var at = event.target; if (at && /^bd_tax(_\d+)?$/.test(at.id || '')) at.setAttribute('data-picked', '1'); });
    if (kind !== 'supplier_bill') return;
    ['bd_party', 'bd_taxno'].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) { node.addEventListener('change', function () { restart(kind); CBDocLines.changed(); }); node.addEventListener('input', function () { restart(kind); }); }
    });
    restart(kind);
  }
  /** the shop's usual account for a bill: the sundry expense when the pack has it, else the first */
  function defaultAccount(accounts) {
    var usual = accounts.filter(function (item) { return item.role === 'sundry_expense'; })[0] || accounts[0];
    return usual ? usual.role : '';
  }
  var NEW_PARTY = '+new'; /* the last choice of the picker: it opens the one add-a-party sheet (walk row 57) */
  /** the parties of this side from the one list the page already holds (BK.dues) */
  function partiesOf(side) {
    return Object.keys(BK.dues || {}).map(function (id) { return BK.dues[id]; }).filter(function (item) { return item.side === side; });
  }
  /** the customer the form was opened for (none from Receivables): who is listed and who is chosen */
  function presetOf(party) {
    return { party: party || null, chosenId: (party && party.id) || '' };
  }
  /** ACC-493: the shop's parties of this side from the ONE party list (CRM's reader, crmPartiesAll): a customer or supplier who owes nothing is still on file and still pickable; walk-ins are not parties to invoice */
  function onFileOf(side, everyone) {
    return (everyone || []).filter(function (item) { return item.roles && item.roles[side] && item.kind !== 'walk-in' && item.party_id; });
  }
  /** the pick-one list of parties: EVERY party of the side on file (so the first bill or invoice can be keyed), plus the dues list (the same parties, with what they owe) and the customer the form was opened for; named once each, in name order */
  function peopleOf(side, chosen, everyone) {
    var seen = {}, people = [];
    function add(id, name) { if (id && !seen[id]) { seen[id] = true; people.push({ value: id, label: bkPartyLabel(id, name) }); } }
    partiesOf(side).forEach(function (item) { add(item.party_id, item.name); });
    onFileOf(side, everyone).forEach(function (item) { add(item.party_id, item.name); });
    if (chosen) add(chosen.id, chosen.name);
    return people.sort(function (first, second) { return String(first.label).localeCompare(String(second.label)); });
  }
  /** the whole party list for the pick-one (one read through crmPartiesAll, every page); a failed read leaves the dues list alone, never an empty claim */
  async function everyoneRead() {
    if (typeof crmPartiesAll !== 'function') return [];
    try {
      var reply = await crmPartiesAll(api);
      return (reply && reply.parties) || [];
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('books-doc: the party list could not be read, the dues list is used', failure);
      return [];
    }
  }
  /** the due day for a choice: none (their terms decide), the bill day, or the bill day plus N days (a calendar move of a day, no money) */
  function dueDay(choice, billDay, typed) {
    if (choice === 'date') return typed || undefined;
    if (choice === 'terms' || !billDay) return undefined;
    if (choice === 'receipt') return billDay;
    var moved = new Date(billDay + 'T00:00:00Z');
    moved.setUTCDate(moved.getUTCDate() + Number(choice));
    return moved.toISOString().slice(0, 10);
  }
  function select(mount, id, label, value, options) {
    return ui.select({ mount: mount, id: id, label: label, value: value, options: options, testid: id });
  }
  /** "More": the detail that opens on demand: the note, and a bill's supplier number and the tax-invoice tick */
  function moreHTML(kind) {
    return (
      '<details data-testid="doc-more"><summary>' + esc(tx('More')) + '</summary>' +
      ui.field({ mount: 'ACC002-U22', kind: 'text', id: 'bd_note', label: 'Note' }) +
      (kind === 'supplier_bill' ? ui.field({ mount: 'ACC002-U12', kind: 'text', id: 'bd_taxno', label: "Supplier's tax number" }) : '') +
      (kind === 'supplier_bill' ? ui.field({ mount: 'ACC002-U16', kind: 'checkbox', id: 'bd_held', label: 'I hold their tax invoice', value: false }) : '') +
      '</details>'
    );
  }
  /** the party picker's choices: Pick one, every party on file, and last the one that adds a new party (walk row 57) */
  function partyChoices(info, people) {
    var add = { value: NEW_PARTY, label: '+ ' + tx(info.side === 'customer' ? 'New customer' : 'New supplier') };
    return [{ value: '', label: 'Pick one', words: true }].concat(people, [add]);
  }
  /** the party picker and, beside it, the button that adds a new one (the one add-a-party sheet) */
  function partyHTML(kind, info) {
    var people = peopleOf(info.side, held.party, held.everyone);
    return '<div>' + select('ACC002-U05', 'bd_party', info.party, held.chosenId, partyChoices(info, people)) +
      ui.action({ mount: 'ACC002-U18', name: 'command', label: '+ ' + tx(info.add), verb: 'ADD', effect: 'none', testid: 'doc-new-party', onPress: function () { addPartyHere(kind, info); } }) + '</div>';
  }
  /** the four (or two) values side by side: who, the number, the day, when it is due */
  function headHTML(kind, info) {
    return '<div class="bd-head">' + partyHTML(kind, info) +
      (info.credit ? ui.field({ mount: 'ACC002-U24', kind: 'text', id: 'bd_against', label: info.against }) : ui.field({ mount: 'ACC002-U11', kind: 'text', id: 'bd_no', label: info.number, hint: held.numberHint || undefined })) +
      ui.field({ mount: 'ACC002-U06', kind: 'date', id: 'bd_date', label: info.date, value: bkToday() }) +
      (info.credit ? ui.field({ mount: 'ACC002-U23', kind: 'text', id: 'bd_why', label: info.why }) : select('ACC002-U10', 'bd_due', 'Due', 'terms', DUE_CHOICES) +
        '<div id="bd_dueon_box" hidden>' + ui.field({ mount: 'ACC002-U30', kind: 'date', id: 'bd_dueon', label: 'Due date' }) + '</div>') + '</div>';
  }
  /** a credit is one amount; an invoice and a bill are lines */
  function moneyHTML(kind, info) {
    if (info.credit) return '<label for="bd_amount">' + esc(tx(info.amount)) + '</label>' + bkMoneyInput({ id: 'bd_amount', tid: 'doc-amount', cur: bkCur() });
    var accounts = (held.accounts || []).map(function (item) { return { value: item.role, label: item.name }; });
    held.start = { name: tx(info.item), rate: held.taxes.length ? defaultRate(held.taxes, held.taxDefault, numberOnFile(kind, held.chosenId, '')) : '' };
    return (info.account && accounts.length ? select('ACC002-U08', 'bd_account', info.account, defaultAccount(held.accounts || []), accounts) : '') +
      select('ACC002-U25', 'bd_incl', 'Prices', 'true', INCLUDED) + CBDocLines.html(held, held.start) + '<div id="bd_taxhint" class="pe-note" data-testid="doc-taxhint" aria-live="polite"></div>';
  }
  function bodyHTML(kind, info) {
    return '<div id="bd_form">' + headHTML(kind, info) + moneyHTML(kind, info) + moreHTML(kind) + stateAskHTML() + '</div><div id="bd_pv" data-testid="doc-preview" aria-live="polite"></div>' +
      '<div id="bd_said" class="pe-bad" role="alert" data-testid="doc-said"></div>';
  }
  /** the state picker, hidden until the server asks (ACC-524); only where the table is there */
  function stateAskHTML() {
    if (!(held.states || []).length) return '';
    return '<div id="bd_state_ask" data-testid="doc-state-ask" hidden>' + select('ACC002-U17', 'bd_state', "Customer's state", '', [{ value: '', label: 'Pick one', words: true }].concat(held.states)) + '</div>';
  }
  function value(id) {
    var node = document.getElementById(id);
    return node ? String(node.value || '').trim() : '';
  }
  /** what a bill adds: its account, the supplier's tax number when typed, and the owner's word that the tax invoice is held (UNTICKED by default: a keyed document may be a quote or a copy; the tick is the statement the credit-waits rule depends on) */
  function billExtras(body) {
    body.class = value('bd_account');
    if (value('bd_taxno')) body.supplier_gstin = value('bd_taxno');
    var held = document.getElementById('bd_held');
    if (held && held.checked) body.tax_invoice = 'held'; /* the owner's own word, kept as the mark that lets the GST credit count (api books-tax-invoice-mark) */
  }
  /** a credit: the invoice it is against, the amount with tax and why */
  function creditBody(body) {
    body.against_ref = value('bd_against');
    body.amount_minor = bkMoneyRead('bd_amount');
    if (value('bd_why')) body.reason = value('bd_why');
    return body;
  }
  /** the typed number and the due day, each only when there is one */
  function numberAndDue(body, billDay) {
    if (value('bd_no')) body.doc_no = value('bd_no');
    var dueOn = dueDay(value('bd_due'), billDay, value('bd_dueon'));
    if (dueOn) body.due_date = dueOn;
  }
  /** the body the api takes, the SAME for the preview and for Save: the party, the day, whether prices include the tax, the lines, and the number and due day when given */
  function bodyOf(kind) {
    var info = KINDS[kind], billDay = value('bd_date') || bkToday();
    var body = { event: kind, client_ref: held.ref, date: billDay };
    body[info.side] = value('bd_party');
    if (value('bd_note')) body.narration = value('bd_note');
    if (info.credit) return creditBody(body);
    body.price_includes_tax = value('bd_incl') === 'false' ? 'false' : 'true';
    body.lines = CBDocLines.linesOf(held, value, info.item);
    numberAndDue(body, billDay);
    if (kind === 'supplier_bill') billExtras(body);
    return body;
  }
  /** what a credit still lacks: the invoice and the amount */
  function creditGaps(info, list) {
    if (!value('bd_against')) list.push(info.against);
    if (!(bkMoneyRead('bd_amount') > 0)) list.push('the amount');
    return list;
  }
  /** "On a date" with no date yet */
  function dayMissing() { return value('bd_due') === 'date' && !value('bd_dueon'); }
  /** the words of what is still unanswered, for the line under the form */
  function gaps(kind) {
    var info = KINDS[kind], list = [];
    if (!value('bd_party')) list.push(info.party);
    if (info.credit) return creditGaps(info, list);
    if (dayMissing()) list.push('the due date');
    var still = CBDocLines.lineGap(held, value);
    return still ? list.concat(still[0]) : list;
  }
  /** loads the one state table (CBProfileMap) when the page has not, before the state picker is filled */
  async function loadStateTable() {
    if (typeof CBProfileMap === 'undefined' && typeof document.createElement === 'function') await new Promise(function (done) { var tag = document.createElement('script'); tag.src = '/engine/profilemap.js'; tag.onload = done; tag.onerror = done; document.head.appendChild(tag); });
  }
  /** the state question the server asked (PARTY_STATE_MISSING: no tax number, no saved state): the picker shows, the server's sentence stays under the button */
  function askStateOf(failure) {
    var body = failure && failure.data;
    return !!(body && body.code === 'PARTY_STATE_MISSING') && !!document.getElementById('bd_state_ask');
  }
  /** ACC-524 (Athi 11 Dec 2026: "default to the shop's state"): the picker opens on the shop's own state, read from the shop's profile (profileGet, invoice_party.state_code, the reader the invoices use); the owner still presses Save to confirm, and a shop whose state is unknown leaves the picker on "Pick one" */
  async function preselectShopState() {
    var code = '';
    try {
      code = await CBStatePick.shopCode(api);
    } catch (failure) {
      return sayAfterRefusal(bkWhy(failure, tx("The shop's own state could not be read. Pick the customer's state."))); /* the picker stays on Pick one */
    }
    var box = document.getElementById('bd_state');
    if (box && !box.value && CBStatePick.listed(held.states, code)) box.value = code;
  }
  /** a reason added after the refusal sentence already under the button (the sentence stays) */
  function sayAfterRefusal(words) {
    var node = document.getElementById('bd_said');
    sayInForm((node && node.textContent ? node.textContent + ' ' : '') + words);
  }
  /** the customer's row on the shop's party list (the list id the party door takes), from the list the form read */
  function listIdOf(partyId) {
    var row = (held.everyone || []).filter(function (item) { return item.party_id === partyId; })[0];
    return (row && row.customer && row.customer.list_id) || '';
  }
  /** the chosen state is written to the customer's list row by the one party door (it checks the state against the number), once; false with the reason said when it could not be */
  async function saveState() {
    var code = value('bd_state');
    if (!code) { sayInForm(tx("Choose the customer's state first."), 'bd_state'); return false; }
    var listId = listIdOf(value('bd_party'));
    if (!listId) { sayInForm(tx("This customer's state could not be saved. Open the customer and add the state there.")); return false; }
    try {
      await api('custGroup', { params: { id: listId }, body: { state_code: code } });
      held.askState = false;
      held.pv = null; /* the customer's row changed: the check is asked again */
      return true;
    } catch (failure) {
      sayInForm(bkWhy(failure, tx("Could not save the customer's state.")));
      return false;
    }
  }
  /** the form's one refusal line: in the dialog's foot where the shared sheet rules are loaded, the field it is about marked */
  function sayInForm(words, fieldId) {
    var node = document.getElementById('bd_said');
    if (!node) return;
    if (words && typeof CBSheetDialog !== 'undefined') CBSheetDialog.standInFoot(node, fieldId ? document.getElementById(fieldId) : null);
    node.textContent = words;
  }
  var GAP_WORDS = { price: 'Type the amount first.', quantity: 'Type the quantity first.', tax: 'Pick the tax first.' };
  /** the answers still missing, said before anything is sent (the server refuses the rest in its own words): [sentence, field], or null */
  function missing(kind) {
    var info = KINDS[kind];
    if (!value('bd_party')) return [tx(info.pick), 'bd_party'];
    if (info.credit) {
      if (!value('bd_against')) return [tx('Which invoice? Type its number first.'), 'bd_against'];
      return bkMoneyRead('bd_amount') > 0 ? null : [tx(GAP_WORDS.price), 'bd_amount'];
    }
    if (dayMissing()) return [tx('Pick the due date first.'), 'bd_dueon'];
    var still = CBDocLines.lineGap(held, value);
    return still ? [tx(GAP_WORDS[still[0]]), still[1]] : null;
  }
  /** go to where the first one is listed: asked first, because what is typed here is not kept. No = back on the form as typed */
  async function openFirst(kind) {
    var no = document.querySelector('[data-testid="confirm-cancel"]'); /* the question on screen: this file draws no box of its own */
    if (no) no.click();
    var leave = await CBAction.ask({ title: tx('Leave this one?'), body: esc(tx('What you typed here is not saved.')), yes: tx('Leave and look'), danger: false });
    if (leave !== true) return;
    closeModal();
    if (typeof bkTab === 'function') bkTab(kind === 'supplier_bill' ? 'dues' : 'receivables');
  }
  /** the question before a save when the server says the document seems duplicated. false = the person answered No, everything typed stays */
  async function agreed(reply) {
    var said = CBDocLines.sentences(reply && reply.flags).filter(function (text) { return /^Seems duplicated/.test(text); })[0];
    if (!said || typeof CBAction === 'undefined') return true;
    var kind = held.kind;
    /* a supplier's bill asks in the entry sheet's own words (enDoubledQuestion): one question, both doors */
    var question = kind === 'supplier_bill' && typeof enDoubledQuestion === 'function' ? enDoubledQuestion(said) : { title: tx('This seems duplicated.'), yes: tx('It is another one, save it'), danger: false };
    question.body = esc(said) + '<div style="margin-top:10px">' + ui.action({ mount: 'ACC002-U31', name: 'command', label: 'Open the first one', verb: 'OPEN', effect: 'none', testid: 'doc-dup-open', onPress: function () { openFirst(kind); } }) + '</div>';
    return (await CBAction.ask(question)) === true;
  }
  /** the server's check of exactly what Save will send; a refusal in it is thrown like the write's own, so one place says it */
  async function checkedReply(body) {
    var reply = await CBDocLines.checked(body);
    var first = CBDocLines.sentences(reply && reply.refusals)[0];
    if (first) throw Object.assign(new Error(first), { data: { needs: reply.needs, code: reply.code } });
    return reply || {};
  }
  /** the counts on the page's to-do list are read again; a failure is logged, the save stands */
  function countAgain() {
    if (typeof bkHealthLoad !== 'function') return;
    bkHealthLoad().catch(function (failure) { if (typeof cbQuiet === 'function') cbQuiet('books-doc: saved, the to-do count was not refreshed', failure); });
  }
  /** what is said after the server answered: held for the owner's OK (nothing is in the books yet), or saved with its entry number and what the server says about it */
  function tell(info, reply, after) {
    countAgain();
    if (reply.state === 'waiting_accept' && reply.action_id && !reply.entry_no) return toast(tx('Sent to the owner for OK'));
    toast(tx(info.saved) + (reply.entry_no ? ' ' + reply.entry_no : ''));
    if (typeof BK !== 'undefined' && BK.onEntrySaved) BK.onEntrySaved(reply);
    if (after) after(reply);
    if (reply.entry_id || reply.note) savedBox(info, reply, held.tab);
  }
  /** the saved entry, with the server's note and Reverse (the entry sheet's own question and reversal) */
  function savedBox(info, reply, tab) {
    var undo = reply.entry_id && typeof enReverse === 'function';
    var actions = undo ? [{ name: 'command', options: { mount: 'ACC002-U32', label: tx('Reverse this entry'), verb: 'CHANGE', effect: 'none', testid: 'doc-reverse', onPress: function () { closeModal(); enReverse(reply.entry_id, reply.entry_no || '', false, function () { listReread(tab); }); } } }] : [];
    ui.dialog({
      mount: 'ACC002-U33', pop: 'POP220', titleText: tx(info.saved), testid: 'books-doc-saved',
      body: '<div data-testid="doc-saved-no">' + esc(reply.entry_no || '') + '</div>' + (reply.note ? '<div class="pe-note" data-testid="doc-saved-note">' + esc(reply.note) + '</div>' : ''),
      actions: actions.concat({ name: 'done', options: { mount: 'ACC002-U34' } })
    });
  }
  /** after a save the list the form was opened from reads again: Collections and a customer's page have their own reader, the Receivables / Unpaid bills lists the tab reader */
  function listReread(tab) {
    if (tab === 'collections' && typeof finLoad === 'function') return finLoad(true);
    /* the card's due and Pay / Receive come from the party list: it is read again, then the record */
    if (tab === 'customer' && typeof crmLoad === 'function') return crmLoad(true).then(function () { if (CRM.route && CRM.route.view === 'party') crmRecordOpen(CRM.route); });
    if (typeof bkTab === 'function') bkTab(tab, true);
  }
  /** the field a refusal is a question about: the api answer's body names it (e.data.needs); the error itself never does (ACC-517) */
  function needsOf(failure) {
    var body = failure && failure.data;
    return (body && body.needs) || '';
  }
  /** what a refused press answers, so the press helper says nothing of its own over the refusal */
  function refused() { return typeof CBAction === 'undefined' ? undefined : CBAction.REFUSED; }
  /** Save: one press, one write (the client_ref is the press); a refusal is the server's sentence under the button, the form stays as typed */
  async function save() {
    var kind = held.kind;
    var wanted = missing(kind);
    if (wanted) { sayInForm(wanted[0], wanted[1]); return refused(); }
    if (held.saving) return;
    held.saving = true;
    sayInForm('');
    if (held.askState && !(await saveState())) { held.saving = false; return refused(); } /* the answer to the server's question goes to the customer's row first, then the same press posts again (same client_ref) */
    try {
      var body = bodyOf(kind); /* one body: what is checked is what is sent */
      if (!(await agreed(await checkedReply(body)))) { held.saving = false; return refused(); }
      var reply = await api('booksEventPost', { body: body });
      held.saving = false;
      closeModal();
      listReread(held.tab);
      tell(KINDS[kind], reply || {}, held.after);
    } catch (failure) {
      held.saving = false;
      sayRefusal(failure);
      return refused();
    }
  }
  /** a refusal under the button: the server's sentence; the field it names opens (ACC-517: More for the supplier's number), the state it asks for shows the picker (ACC-524) */
  function sayRefusal(failure) {
    var needs = needsOf(failure); /* ACC-517: the api answer's own body carries the field the question is about (e.data), never the error itself */
    if (needs === 'supplier_gstin') document.querySelector('[data-testid="doc-more"]').open = true;
    if (askStateOf(failure)) { held.askState = true; document.getElementById('bd_state_ask').hidden = false; preselectShopState(); } /* nothing was posted; pick the state (the shop's own is chosen first), press again */
    sayInForm(bkWhy(failure, tx('Could not save this.')), needs === 'supplier_gstin' ? 'bd_taxno' : held.askState ? 'bd_state' : '');
  }
  /** the country's own words the server sends with the tile: the tax column's heading, and what happens to an empty invoice number */
  function wordsOf(reply, kind) {
    var tile = ((reply && reply.events) || []).filter(function (item) { return item.kind === kind; })[0];
    var field = function (key) { return ((tile && tile.fields) || []).filter(function (item) { return item.key === key; })[0] || {}; };
    var column = (field('lines').columns || {}).gst_rate || 'Tax %';
    return { taxWords: column, taxWord: column.replace(/\s*%$/, ''), numberHint: field('doc_no').hint ? tx(field('doc_no').hint) : '' };
  }
  /** what the form holds while it is open: the press's client_ref, the pack's tax choices and the expense accounts the server listed */
  function heldOf(read, kind, listTab) {
    return Object.assign({ kind: kind, tab: listTab, ref: bkRef(), taxes: taxChoicesOf(read), taxDefault: taxDefaultOf(read), accounts: (read.picks || {}).expense_class || [], saving: false }, wordsOf(read, kind));
  }
  /** an accountant acting for a store writes journals only (the actions door takes no invoice or bill) */
  function acting() { return typeof CBBooksActing !== 'undefined' && CBBooksActing.isAdviser(); }
  /** the dialog: Cancel and the one main action */
  function showDialog(kind, info) {
    CBDocLines.style();
    ui.dialog({
      mount: 'ACC002-U13', pop: 'POP220', wide: true, titleText: tx(info.title), testid: 'books-doc', body: bodyHTML(kind, info),
      actions: [{ name: 'cancel', options: { mount: 'ACC002-U14' } }, { name: 'command', options: { mount: 'ACC002-U15', label: tx(info.saveLabel), verb: 'SAVE', tone: 'primary', effect: 'commit', confirmedBy: 'page', testid: 'doc-save', onPress: save } }]
    });
  }
  /** walk P2 row 57: "+ New customer" in the form - the ONE add-a-party sheet (CBPartyAdd, loaded with the Bank group), then the form opens again with the new party chosen, so a shop with no customers is never stuck on "Pick one" */
  async function addPartyHere(kind, info) {
    if (typeof CBLate !== 'undefined') await CBLate.ready('bank');
    if (typeof CBPartyAdd === 'undefined' && typeof CBLate !== 'undefined' && CBLate.file) await CBLate.file('cap-crm-add.js', 'CBPartyAdd');
    if (typeof CBPartyAdd === 'undefined') return toast(tx('Could not open the form.'));
    var tab = held.tab, typedSoFar = snapshot();
    closeModal();
    var opener = { after: held.after, ref: held.ref };
    var again = function (added) { open(kind, tab, partyOf(added), typedSoFar, opener); };
    CBPartyAdd.open({ role: info.side, roles: [info.side], found: false, onCancel: function () { closeModal(); open(kind, tab, null, typedSoFar, opener); }, onAdded: again, onPick: again });
  }
  /** the party the add sheet answered, as the form takes it (none when it answered no id) */
  function partyOf(added) {
    return added && added.id ? { id: added.id, name: added.name || '' } : null;
  }
  /** the picker's last choice opens the add-a-party sheet */
  function watchNewParty(kind, info) {
    var pick = document.getElementById('bd_party');
    if (pick) pick.addEventListener('change', function () { if (pick.value === NEW_PARTY) addPartyHere(kind, info); });
  }
  var KEPT = ['bd_date', 'bd_no', 'bd_note', 'bd_taxno', 'bd_against', 'bd_why', 'bd_due', 'bd_dueon', 'bd_incl', 'bd_account'];
  /** everything typed, kept while the add-a-party sheet stands in front */
  function snapshot() {
    var boxes = {};
    KEPT.concat(KINDS[held.kind].credit ? ['bd_amount'] : []).forEach(function (id) { var at = document.getElementById(id); if (at) boxes[id] = at.value; });
    var tick = document.getElementById('bd_held');
    return { boxes: boxes, held: !!(tick && tick.checked), rows: KINDS[held.kind].credit ? null : CBDocLines.typed(held, value) };
  }
  function putBack(kept) {
    Object.keys(kept.boxes).forEach(function (id) { var at = document.getElementById(id); if (at) at.value = kept.boxes[id]; });
    var tick = document.getElementById('bd_held');
    if (tick && kept.held) tick.checked = true;
  }
  /** why this seat gets no form, in the server's or the grant's words; '' when it does */
  function seatRefusal() {
    var said = typeof CBBooksActing !== 'undefined' && CBBooksActing.seatRefusal ? CBBooksActing.seatRefusal() : '';
    return said || (acting() ? tx('As the accountant you can write a journal here. An invoice or a bill is entered by the business.') : '');
  }
  /** the reads the form stands on, and what it holds while open */
  async function prepare(kind, listTab, party) {
    var read = await Promise.all([api('booksEvents'), typeof booksDuesLoad === 'function' ? booksDuesLoad(false) : null, everyoneRead()]);
    var post = read[0] && read[0].may && read[0].may.post;
    if (post && post.ok === false) return void toast(post.why || tx('This seat cannot post.'));
    held = heldOf(read[0], kind, listTab);
    held.everyone = read[2];
    await loadStateTable();
    held.states = CBStatePick.choices();
    Object.assign(held, presetOf(party)); /* FIN-172: a customer's own page opens the form with that customer in the pick-one list and chosen */
    return held;
  }
  /** draw it, put back what was typed before the add-a-party sheet, and start listening */
  function draw(kind, info, kept) {
    if (kept && kept.rows) { held.kept = kept.rows; held.count = kept.rows.length; }
    showDialog(kind, info);
    held.kept = null;
    if (kept) { putBack(kept); CBDocLines.marks(kept.rows); }
    watchDue();
    watchNewParty(kind, info);
    watchStart(kind);
    CBDocLines.watch({ held: held, value: value, gaps: function () { return gaps(kind); }, bodyOf: function () { return bodyOf(kind); } });
  }
  /** "On a date" shows the box for the day */
  function watchDue() {
    var pick = document.getElementById('bd_due'), at = document.getElementById('bd_dueon_box');
    if (!pick || !at || !pick.addEventListener) return;
    var show = function () { at.hidden = pick.value !== 'date'; };
    pick.addEventListener('change', show);
    show();
  }
  /** open the form; a seat that may not post is told why, in the server's words (the sheet's own rule) */
  async function open(kind, listTab, party, kept, opener) {
    if (typeof cbSelectReady === 'function') await cbSelectReady(); /* FIN-168: ui.select is there before the first pick-one list is drawn */
    var info = KINDS[kind], refused = info && seatRefusal();
    if (!info) return;
    if (refused) return toast(refused);
    try {
      if (!(await prepare(kind, listTab, party))) return;
      Object.assign(held, { after: opener && opener.after, ref: (opener && opener.ref) || held.ref });
      draw(kind, info, kept);
    } catch (failure) {
      toast(bkWhy(failure, tx('Could not open the form.')));
    }
  }
  /** does + Entry hand this kind to this form? A credit from the Day book brings its customer and invoice; any other caller with its own values keeps the sheet it asked for */
  function takes(kind, preset) { return !!KINDS[kind] && (!(preset && (preset.v || preset.ref)) || (kind === 'sale_credit_note' && !!preset.v)); }
  /** open this form for an opener of the entry sheet: its customer, its invoice, what it does after */
  function openFor(kind, tab, preset) {
    var given = (preset && preset.v) || {};
    var kept = given.against_ref ? { boxes: { bd_against: given.against_ref }, rows: null } : undefined;
    return open(kind, tab, given.customer ? { id: given.customer, name: '' } : null, kept, preset || {});
  }
  /** + Entry opens THIS form for an invoice, a credit and a bill: the entry sheet closes, never a second form for the same document */
  function routeEntry() {
    var openEntry = window.enOpen, pick = window.enPick;
    if (typeof openEntry !== 'function' || typeof pick !== 'function' || window.enPick.routed) return;
    var given = null;
    var tabNow = function () { return typeof BK !== 'undefined' && BK.tab ? BK.tab : 'daybook'; };
    window.enOpen = function (preset) {
      given = preset || null;
      return preset && takes(preset.kind, preset) ? openFor(preset.kind, tabNow(), preset) : openEntry(preset);
    };
    window.enPick = function (id) {
      if (!takes(id, given)) return pick(id);
      enClose();
      return openFor(id, tabNow(), given);
    };
    window.enPick.routed = true;
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', routeEntry); else routeEntry();
  }
  return { bodyKinds: KINDS, takes: takes, routeEntry: routeEntry, open: open, peopleOf: peopleOf, taxChoicesOf: taxChoicesOf, taxDefaultOf: taxDefaultOf, numberOnFile: numberOnFile, defaultRate: defaultRate, defaultAccount: defaultAccount, dueDay: dueDay };
})();
