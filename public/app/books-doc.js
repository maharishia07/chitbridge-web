/* app/books-doc.js — ONE SIMPLE FORM FOR A SALES INVOICE OR A SUPPLIER BILL (W-17, the owner 5 Dec 2026: "too much on one screen -> popups; option choices behind a popup with a smart default inline").
 * OWNS      CBBooksDoc.open(kind, tab): one dialog with the party, the day, what for, the amount and the tax, each a value that shows its current answer; the rest behind "More"; ONE main action (Save invoice / Save bill)
 * CALLED BY app/books-start.js docOpenSheet (the New sales invoice / New bill doors on Receivables, Payables and Unpaid bills)
 * FLOW      open -> GET /api/books/events (the tax choices of the pack, the expense accounts) + the shop's whole party list (crmPartiesAll, ACC-493) + the dues -> ui.dialog -> Save -> POST /api/books/events { event: sale_invoice | supplier_bill, client_ref, lines[] } -> the list it was opened from reads again
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 * ID        ACC002
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ THE PAGE HOLDS NO RULE AND ADDS NO MONEY: the typed amount is read to minor units by the one money reader (bkMoneyRead) and sent as the line's price, tax-inclusive; the tax, the journal and every refusal are the api's
 *   (lib/books-manual-invoice.js through the one events door); a refusal is said in the server's own words under the button. A smart default sits inline: today's date, the party's own credit terms, the pack's one tax rate
 *   (a pack with several rates: the shop's own start, ACC-514), the shop's usual expense account. A customer on the rail is refused by the server (send the invoice instead).
 */
'use strict';
var CBBooksDoc = (function () {
  var KINDS = {
    sale_invoice: { side: 'customer', title: 'New sales invoice', saveLabel: 'Save invoice', party: 'Customer' },
    supplier_bill: { side: 'supplier', title: 'New bill', saveLabel: 'Save bill', party: 'Supplier' }
  };
  var DUE_CHOICES = [
    { value: 'terms', label: 'By their terms', words: true },
    { value: 'receipt', label: 'On receipt', words: true },
    { value: '14', label: 'In 14 days', words: true },
    { value: '30', label: 'In 30 days', words: true }
  ];
  var held = null;

  /** the pack's tax choices as the server lists them on the expense entry (the one list of rates: "10% GST included"); [] when the pack has none */
  function taxChoicesOf(reply) {
    var expense = ((reply && reply.events) || []).filter(function (item) { return item.kind === 'expense'; })[0];
    var field = expense && (expense.fields || []).filter(function (item) { return item.key === 'tax_rate'; })[0];
    return ((field && field.options) || []).map(function (item) { return { value: String(item.v), label: item.l }; });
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
  /** the starting tax again after the supplier or the number changed, unless the person already chose one: the value and the one hint line */
  function restart(kind) {
    var box = document.getElementById('bd_tax');
    if (!box || box.getAttribute('data-picked') === '1' || !held.taxes.length) return;
    var on = numberOnFile(kind, value('bd_party'), value('bd_taxno'));
    var start = defaultRate(held.taxes, held.taxDefault, on);
    if (typeof ui.select.set === 'function') ui.select.set('bd_tax', start); else box.value = start;
    var hint = document.getElementById('bd_taxhint');
    if (hint) hint.textContent = held.taxDefault && held.taxDefault.needsNumber && !on ? tx(NO_CREDIT_WORDS) : '';
  }
  /** after the dialog is drawn: a pick of the tax is the person's (kept), a new supplier or number moves the start */
  function watchStart(kind) {
    var box = document.getElementById('bd_tax');
    if (!box || kind !== 'supplier_bill') return;
    box.addEventListener('change', function () { box.setAttribute('data-picked', '1'); });
    ['bd_party', 'bd_taxno'].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) { node.addEventListener('change', function () { restart(kind); }); node.addEventListener('input', function () { restart(kind); }); }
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
  function dueDay(choice, billDay) {
    if (choice === 'terms' || !billDay) return undefined;
    if (choice === 'receipt') return billDay;
    var moved = new Date(billDay + 'T00:00:00Z');
    moved.setUTCDate(moved.getUTCDate() + Number(choice));
    return moved.toISOString().slice(0, 10);
  }
  function select(mount, id, label, value, options) {
    return ui.select({ mount: mount, id: id, label: label, value: value, options: options, testid: id });
  }
  /** "More": the detail that opens on demand: what for, the due terms, the number, and a bill's supplier number */
  function moreHTML(kind) {
    return (
      '<details data-testid="doc-more"><summary>' + esc(tx('More')) + '</summary>' +
      ui.field({ mount: 'ACC002-U09', kind: 'text', id: 'bd_what', label: 'What for', value: tx(kind === 'sale_invoice' ? 'Services' : 'Supplies') }) +
      select('ACC002-U10', 'bd_due', 'Due', 'terms', DUE_CHOICES) +
      ui.field({ mount: 'ACC002-U11', kind: 'text', id: 'bd_no', label: kind === 'sale_invoice' ? 'Invoice number' : 'Bill number' }) +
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
  /** the dialog body: five values and "More"; the tax value only where the pack lists rates, the account only for a bill */
  function bodyHTML(kind, info) {
    var accounts = (held.accounts || []).map(function (item) { return { value: item.role, label: item.name }; });
    var people = peopleOf(info.side, held.party, held.everyone);
    return (
      select('ACC002-U05', 'bd_party', info.party, held.chosenId, partyChoices(info, people)) +
      ui.field({ mount: 'ACC002-U06', kind: 'date', id: 'bd_date', label: 'Date', value: bkToday() }) +
      '<label for="bd_amount">' + esc(tx('Amount')) + '</label>' + bkMoneyInput({ id: 'bd_amount', tid: 'doc-amount', cur: bkCur() }) +
      (held.taxes.length ? select('ACC002-U07', 'bd_tax', 'Tax', defaultRate(held.taxes, held.taxDefault, numberOnFile(kind, held.chosenId, '')), held.taxes) + '<div id="bd_taxhint" class="pe-note" data-testid="doc-taxhint" aria-live="polite"></div>' : '') +
      (kind === 'supplier_bill' && accounts.length ? select('ACC002-U08', 'bd_account', 'Account', defaultAccount(held.accounts || []), accounts) : '') +
      moreHTML(kind) +
      stateAskHTML() +
      '<div id="bd_said" class="pe-bad" role="alert" data-testid="doc-said"></div>'
    );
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
  /** the one line at the typed price (tax-inclusive) with the chosen tax rate; nothing is added up here */
  function lineOf(kind, amountMinor) {
    var rate = value('bd_tax');
    var name = value('bd_what') || (kind === 'sale_invoice' ? 'Services' : 'Supplies');
    return { name: name, qty: 1, unit_price: Number(CBUiMoney.minorText(amountMinor, bkCur())), gst_rate: rate === '' ? 0 : Number(rate) };
  }
  /** what a bill adds: its account, the supplier's tax number when typed, and the owner's word that the tax invoice is held (UNTICKED by default: a keyed document may be a quote or a copy; the tick is the statement the credit-waits rule depends on) */
  function billExtras(body) {
    body.class = value('bd_account');
    if (value('bd_taxno')) body.supplier_gstin = value('bd_taxno');
    var held = document.getElementById('bd_held');
    if (held && held.checked) body.tax_invoice = 'held'; /* the owner's own word, kept as the mark that lets the GST credit count (api books-tax-invoice-mark) */
  }
  /** the body the api takes for the press: the party, the day, the one line, the number and due day when given */
  function bodyOf(kind, amountMinor) {
    var billDay = value('bd_date') || bkToday();
    var body = { event: kind, client_ref: held.ref, date: billDay, price_includes_tax: 'true', lines: [lineOf(kind, amountMinor)] };
    body[KINDS[kind].side] = value('bd_party');
    if (value('bd_no')) body.doc_no = value('bd_no');
    var dueOn = dueDay(value('bd_due'), billDay);
    if (dueOn) body.due_date = dueOn;
    if (kind === 'supplier_bill') billExtras(body);
    return body;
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
  /** the answers still missing, said before anything is sent (the server refuses the rest in its own words): [sentence, field], or null */
  function missing(kind, amountMinor) {
    if (!value('bd_party')) return [tx(kind === 'sale_invoice' ? 'Pick the customer first.' : 'Pick the supplier first.'), 'bd_party'];
    if (!(amountMinor > 0)) return [tx('Type the amount first.'), 'bd_amount'];
    if (held.taxes.length && value('bd_tax') === '') return [tx('Pick the tax first.'), 'bd_tax'];
    return null;
  }
  /** after a save the list the form was opened from reads again: Collections and a customer's page have their own reader, the Receivables / Unpaid bills lists the tab reader */
  function listReread(tab) {
    if (tab === 'collections' && typeof finLoad === 'function') return finLoad(true);
    if (tab === 'customer' && typeof crmRecordOpen === 'function' && typeof CRM !== 'undefined' && CRM.route) return crmRecordOpen(CRM.route);
    if (typeof bkTab === 'function') bkTab(tab, true);
  }
  /** the field a refusal is a question about: the api answer's body names it (e.data.needs); the error itself never does (ACC-517) */
  function needsOf(failure) {
    var body = failure && failure.data;
    return (body && body.needs) || '';
  }
  /** a supplier's number seen before is asked first, from the server's own look (POST /preview); false = the person said No. It warns and never blocks: a look that fails leaves the save to answer */
  async function saveAgreed(body) {
    if (body.event !== 'supplier_bill' || !body.doc_no || typeof enDoubledQuestion !== 'function' || typeof CBAction === 'undefined') return true;
    var said = [];
    try {
      var seen = await api('booksPreview', { body: body });
      said = (seen.flags || []).filter(function (words) { return /^Seems duplicated/.test(words); });
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('new bill: the look for a second copy failed; the save itself answers', failure);
    }
    return !said.length || (await CBAction.ask(enDoubledQuestion(said[0]))) === true;
  }
  /** Save: one press, one write (the client_ref is the press); a refusal is the server's sentence under the button, the form stays as typed */
  async function save() {
    var kind = held.kind;
    var amountMinor = bkMoneyRead('bd_amount');
    var wanted = missing(kind, amountMinor);
    if (wanted) return sayInForm(wanted[0], wanted[1]);
    if (held.saving) return;
    held.saving = true;
    sayInForm('');
    if (held.askState && !(await saveState())) { held.saving = false; return; } /* the answer to the server's question goes to the customer's row first, then the same press posts again (same client_ref) */
    var body = bodyOf(kind, amountMinor);
    if (!(await saveAgreed(body))) { held.saving = false; return; }
    try {
      var reply = await api('booksEventPost', { body: body });
      held.saving = false;
      closeModal();
      toast(tx(kind === 'supplier_bill' ? 'Bill saved.' : 'Invoice saved.') + (reply && reply.entry_no ? ' ' + reply.entry_no : ''));
      listReread(held.tab);
    } catch (failure) {
      held.saving = false;
      sayRefusal(failure);
    }
  }
  /** a refusal under the button: the server's sentence; the field it names opens (ACC-517: More for the supplier's number), the state it asks for shows the picker (ACC-524) */
  function sayRefusal(failure) {
    var needs = needsOf(failure); /* ACC-517: the api answer's own body carries the field the question is about (e.data), never the error itself */
    if (needs === 'supplier_gstin') document.querySelector('[data-testid="doc-more"]').open = true;
    if (askStateOf(failure)) { held.askState = true; document.getElementById('bd_state_ask').hidden = false; preselectShopState(); } /* nothing was posted; pick the state (the shop's own is chosen first), press again */
    sayInForm(bkWhy(failure, tx('Could not save this.')), needs === 'supplier_gstin' ? 'bd_taxno' : held.askState ? 'bd_state' : '');
  }
  /** what the form holds while it is open: the press's client_ref, the pack's tax choices and the expense accounts the server listed */
  function heldOf(read, kind, listTab) {
    return { kind: kind, tab: listTab, ref: bkRef(), taxes: taxChoicesOf(read), taxDefault: taxDefaultOf(read), accounts: (read.picks || {}).expense_class || [], saving: false };
  }
  /** the dialog: Cancel and the one main action */
  function showDialog(kind, info) {
    ui.dialog({
      mount: 'ACC002-U13', pop: 'POP220', titleText: tx(info.title), testid: 'books-doc', body: bodyHTML(kind, info),
      actions: [{ name: 'cancel', options: { mount: 'ACC002-U14' } }, { name: 'command', options: { mount: 'ACC002-U15', label: tx(info.saveLabel), verb: 'SAVE', tone: 'primary', effect: 'commit', confirmedBy: 'page', testid: 'doc-save', onPress: save } }]
    });
  }
  /** walk P2 row 57: "+ New customer" in the form - the ONE add-a-party sheet (CBPartyAdd, loaded with the Bank group), then the form opens again with the new party chosen, so a shop with no customers is never stuck on "Pick one" */
  async function addPartyHere(kind, info) {
    if (typeof CBLate !== 'undefined') await CBLate.ready('bank');
    if (typeof CBPartyAdd === 'undefined') return toast(tx('Could not open the form.'));
    var tab = held.tab;
    closeModal();
    var again = function (added) { open(kind, tab, partyOf(added)); };
    CBPartyAdd.open({ role: info.side, roles: [info.side], found: false, onCancel: function () { closeModal(); open(kind, tab, null); }, onAdded: again, onPick: again });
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
  /** open the form; a seat that may not post is told why, in the server's words (the sheet's own rule) */
  async function open(kind, listTab, party) {
    if (typeof cbSelectReady === 'function') await cbSelectReady(); /* FIN-168: ui.select is there before the first pick-one list is drawn */
    var info = KINDS[kind];
    if (!info) return;
    try {
      var read = await Promise.all([api('booksEvents'), typeof booksDuesLoad === 'function' ? booksDuesLoad(false) : null, everyoneRead()]);
      var post = read[0] && read[0].may && read[0].may.post;
      if (post && post.ok === false) return toast(post.why || tx('This seat cannot post.'));
      held = heldOf(read[0], kind, listTab);
      held.everyone = read[2];
      await loadStateTable();
      held.states = CBStatePick.choices();
      Object.assign(held, presetOf(party)); /* FIN-172: a customer's own page opens the form with that customer in the pick-one list and chosen */
      showDialog(kind, info);
      watchNewParty(kind, info);
      watchStart(kind);
    } catch (failure) {
      toast(bkWhy(failure, tx('Could not open the form.')));
    }
  }
  return { open: open, peopleOf: peopleOf, taxChoicesOf: taxChoicesOf, taxDefaultOf: taxDefaultOf, numberOnFile: numberOnFile, defaultRate: defaultRate, defaultAccount: defaultAccount, dueDay: dueDay };
})();
