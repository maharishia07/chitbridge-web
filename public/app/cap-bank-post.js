/* cap-bank-post.js — the IN-APP post adapter for public/app/bank-preview.js: one confirmed bank line becomes one POST /events (series MJ) or one POST /payments (a named party), after its NEW party, if any, is made.
 * OWNS      adapter(deps) → post(item): (1) a new party is made FIRST through the ONE party list door (supAdd / custAdd, POST /api/relationships/suppliers | customers,
 *           CRM's, { name }), (2) the entry is posted with client_ref = item.ref = bank:<fingerprint> (the same line twice answers the first entry, duplicate:true).
 *           A failure at either step is THAT line's reason and nothing more: bank-preview.js goes on with the others.
 * CALLED BY public/app/cap-bank-sheet.js (the in-app Bank sheet, FIN-117); loaded by public/accounts.html after bank-preview.js. The body it sends is the one POST /events reads (kind, never type; no key the closed EVENT_BODY lacks).
 * FLOW      bank-preview.postReady → post(item) → [party door] → api('booksEventPost') → { ok, duplicate?, entry_no? } | { ok:false, why }
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ⚠️ POST /events is the OWNER's, and an acting ADVISER's only when the grant posts (CBBooksActing.posts(); then no new party: the owner adds it first). Anyone else is told up front (ownerRefusal), not once per line. A closed month answers 409 PERIOD_LOCKED / YEAR_CLOSED; the
 *   server's own words are shown on the line. bank-preview.js pre-checks the months, so the popup already counted them.
 */
(function (root) {
  'use strict';
  var Words = root.CBBankWords || (typeof require === 'function' ? require('./bank-words.js') : null); /* the one writer of the Bank page's repeated sentences */
  var Place = root.CBBankPlace || (typeof require === 'function' ? require('./bank-place.js') : null); /* where the money in was supplied (ratedOutputKeysOf) */
  function stampedFor(deps, body) { return deps.stampBody ? deps.stampBody(body) : body; } /* an entry from a KEPT statement names that file (api b942): the sheet's stampBody adds statement_file_id; no stamp, no change */
  var PARTY_DOORS = { supplier: 'supAdd', customer: 'custAdd' };
  function firmRefusal(who, type) { return who && who.posts && (type === 'walkin_day' || type === 'drawings' || type === 'capital') ? catalogueText('Only the owner can add this one.') : null; } /** a firm that posts adds expense, other income, a transfer and a tax payment (api BANK_EVENT_KINDS); takings as a sale and drawings are the owner's: said on the line, never sent */
  /** an adviser acting for a client: the grant's posting decides (it posts, or it proposes to the owner); null when it may */
  function adviserRefusal(who) {
    if (who.posts || who.proposes) return null;
    return Words.say('adviserCannotPost');
  }
  /** why this login may not post (the server decides; this only says it first, once); null when it may */
  function ownerRefusal(who) {
    if (who && who.role === 'adviser') return adviserRefusal(who); /* an adviser acting for a client: the grant's posting decides; the server stays the authority */
    return who && who.role && who.role !== 'owner' && who.role !== 'bookkeeper' ? catalogueText('Adding entries is for the owner. Ask the owner to confirm this statement.') : null;
  }
  function catalogueText(s) { return typeof root.tx === 'function' ? root.tx(s) : s; } /* one catalogue sentence: the page's tx() when it has one */
  /** BB-P1-2: an adviser whose grant PROPOSES (owner_approves) sends entries to the owner to approve; a receipt or payment with a named party, and a loan instalment, have no held form yet (the server refuses them), so they are said up front */
  function proposeRefusal(who, type) {
    var proposing = !!who && !who.posts && !!who.proposes, notMine = firmRefusal(who, type); if (notMine) return notMine; /* only an adviser grant carries posts or proposes (cap-bank-sheet.js seat object): no second role compare */
    var noHeldForm = !!PAYMENT_DIRECTION[type] || type === 'loan_repaid';
    return proposing && noHeldForm ? catalogueText('The owner records payments and loan instalments. Send the other lines to the owner to approve.') : null;
  }
  /** why this line cannot be added by this person from here (the seat, the kind, a proposing adviser's payment), in words; null when it can */
  function lineRefusal(who, type) { return ownerRefusal(who) || refusalOf(type) || proposeRefusal(who, type); }
  /** an adviser never makes a party (those doors are outside /api/books and refused): a line that needs a new one waits for the owner to add it */
  function newPartyRefusal(who, name) {
    return who && who.role === 'adviser' ? (typeof root.txf === 'function' ? root.txf('Ask the owner to add {name} to the party list first, then add this line.', { name: name || catalogueText('this party') }) : 'Ask the owner to add ' + (name || 'this party') + ' to the party list first, then add this line.') : null;
  }
  /** the id of the party a party door answered with, whichever shape that door uses; null when it sent none */
  function idOfParty(reply) {
    return (root.CBPartyId || require('./party-id.js')).of(reply); /* the one reading (party-id.js) */ /* a NEW customer answers customer_identity_id (BNK-new-4) */
  }
  /** make the new party, or say why not; ok with an id when it is made. "Already on your list" is not made twice: the server names it, the person picks it from did-you-mean. */
  async function makeParty(api, party) {
    var door = PARTY_DOORS[party.kind];
    if (!door) return { ok: false, why: 'Say whether ' + party.name + ' is a supplier or a customer.' };
    try {
      var reply = await api(door, { body: { name: party.name } });
      var id = idOfParty(reply);
      return id ? { ok: true, id: id } : { ok: false, why: party.name + ' was added, but the list did not say which one. Pick it from the list and try again.' };
    } catch (failure) {
      return { ok: false, why: 'Could not add ' + party.name + ': ' + ((failure && failure.message) || 'try again') };
    }
  }
  /** the keys of each entry kind POST /events reads beside the common ones (books-contract EVENT_BODY is CLOSED: a key it does not list is refused, so nothing else is sent) */
  var KIND_KEYS = { expense: ['class', 'paid_from'], other_income: ['class', 'into'], contra: ['from', 'to', 'fee'], tax_payment: [], drawings: ['paid_from'], capital: [], bank_expense_supplier: ['class', 'paid_from', 'supplier'], walkin_day: [] };
  /** BB-P1-3: a bank line paid to a named supplier is ONE entry, the expense and its payment (engines posting.js bank_expense_supplier): the party and the tax split are both kept; the supplier nets to nil */
  var SUPPLIER_EXPENSE = 'bank_expense_supplier';
  /** the kind POST /events gets for this line: an expense the owner gave a supplier is a supplier expense (never a customer, never without the party's id); every other kind is itself; FIN-new-2 (Athi 4 Dec: a refund paid to a customer is a SALES RETURN): the engine's `return` event with the bank as the refund posts as the api's bank_sales_return kind */
  var SALES_RETURN = 'bank_sales_return';
  /**
   * the body of that kind: the customer, the GROSS the bank paid (the engine's refund figure) and, when the owner named the paid sale, ONLY its ref (the api reads that sale's own rate and tax, so no rate is sent: a rate that
   * disagrees is refused); with no sale the rate is the one the engine's proposal split at, none when the proposal gave no tax back. Nothing is worked out here.
   */
  /** the paid sale the owner named for this refund (its ref), or undefined */
  function saleRefOf(item) {
    var sale = item.against && item.against[0];
    return sale && sale.against_ref;
  }
  /** the rate the engine's proposal split the refund at, as the api reads it; null when the proposal gave no tax back */
  function rateGivenBack(item, event) {
    var rated = (event.by_rate || [])[0];
    return rated && rated.rate > 0 && item.tax && item.tax.tax_minor > 0 ? String(rated.rate) : null;
  }
  function salesReturnBodyOf(item, event, modeOf) {
    var body = { kind: SALES_RETURN, party_id: event.party, amount: event.refund && event.refund.bank, date: event.date, narration: event.narration, client_ref: item.ref, paid_from: 'bank' }, /* FIN-222: the account the statement is, never always the main bank */
      saleRef = saleRefOf(item),
      rate = saleRef ? null : rateGivenBack(item, event);
    if (saleRef) body.against_ref = saleRef;
    if (rate) body.tax_rate = rate;
    if (item.moveTo) body.if_locked = 'next_open';
    return modeOf ? modeOf(body) : body;
  }
  /** the body POST /events takes for this line: the sales return's own, else the common one */
  function entryBodyOf(item, partyId, modeOf) {
    var event = item.event || {};
    return event.type === 'return' && event.refund ? salesReturnBodyOf(item, event, modeOf) : bodyOf(item, partyId, modeOf);
  }
  /** the kind an engine proposal posts as: the owner's drawings answer is the engine's manual event flagged drawings (bank-entry whatIsThis), posted as the api's drawings kind; every other event is its own type */
  function typeOf(event) { var owners = event && event.type === 'manual' && (event.drawings ? 'drawings' : event.capital && 'capital'); return owners || (event && event.type); }
  function kindOf(event, item, partyId) {
    if (billDoorOf(item)) return 'expense'; /* the bill door is the Books Pay-expense form's: a plain expense with the rate and the supplier's number (the api's bank-supplier kind takes no rate) */
    if (event.type === SUPPLIER_EXPENSE) return SUPPLIER_EXPENSE;
    return event.type === 'expense' && partyId && !(item.party && item.party.kind === 'customer') ? SUPPLIER_EXPENSE : typeOf(event);
  }
  /** money in from / out to a named party goes through the ONE payments door (POST /payments, what Dues records through), never POST /events: direction in | out */
  var PAYMENT_DIRECTION = { payment_received: 'in', payment_made: 'out' };
  /** the engine proposes these for a line with no payee (whatIsThis), but no api door takes them yet (BKS-ACC-4): refused in words here, never posted wrong */
  var NOT_YET = { loan_taken: 'A loan received' };
  /** the event types this adapter posts: through POST /events, and through POST /payments for a party */
  var CHEQUE_RETURN = 'cheque_dishonoured'; /* BB-P1-1: POST /entries/:id/reverse on the receipt it names (postChequeReturn) */
  var SALE_BILL = 'sale_bill'; /* B2: a credit from an existing customer with no open invoice, sent through the send door as a counter bill */
  var POSTABLE = Object.keys(KIND_KEYS).concat(Object.keys(PAYMENT_DIRECTION), ['loan_repaid', CHEQUE_RETURN, SALE_BILL, 'return']); /* loan_repaid: POST /loans/:ref/emi (postLoanEmi) */
  /** the output tax inside a bank figure, as POST /events takes it: other income the GST collected INSIDE the bank figure, the engine's own split: amount is the NET · W-56 card takings as sales: the GST INSIDE the bank figure and the rate it was worked at, the engine's own split; amount is the NET */
  function outputTaxKeysOf(event, taxRecord, item) {
    if (event.type === 'other_income' && taxRecord.door === 'supply') return Place.ratedOutputKeysOf(item); /* a pack whose output tax goes by head (the engine's record says so, never the country) */
    if (event.type === 'other_income') return { output_tax_minor: taxRecord.tax_minor };
    if (event.type === 'walkin_day') return { output_tax_minor: taxRecord.tax_minor, tax_rate: String(taxRecord.rate) };
    return {};
  }
  /** FIN-new-1: a purchase line of a RATED pack (India) the person gave the supplier's number for: it goes down the Books Pay-expense door (rate + supplier_gstin, the whole bank figure), and the BOOKS split the tax (CGST + SGST or IGST) as the preview showed */
  function billDoorOf(item) {
    var taxRecord = item && item.tax;
    return !!taxRecord && taxRecord.door === 'bill' && taxRecord.supplier_answer === 'gstin' && !!taxRecord.supplier_gstin && !!item.event && item.event.type === 'expense';
  }
  /**
   * the ONE function that names the door-B body keys (every country reads it; a line that is not a bill-door line gets {}, so AU, AE and NZ bodies are byte-identical): the whole bank figure as amount_minor, the rate the person picked and the supplier's number. The tax is NOT sent as a figure: the api's expenseBillOf splits it, the same split the Bank sheet showed from the preview.
   */
  function billDoorKeysOf(item) {
    if (!billDoorOf(item)) return {};
    return { amount_minor: item.tax.gross_minor, tax_rate: String(item.tax.rate), supplier_gstin: item.tax.supplier_gstin };
  }
  /** FIN-208: card takings with no tax on them SAY so (tax_rate "0"); every other line with no tax sends no key */
  function noTaxKeysOf(event, taxRecord) { return event.type === 'walkin_day' && taxRecord && taxRecord.rate === 0 && !((event.by_rate || [])[0] || {}).kind ? { tax_rate: '0' } : {}; }
  /** the tax the proposal carries, as the keys POST /events takes (the engine's own figures, nothing is worked out here): the input tax of an expense (with the person's word on the tax invoice), the output tax inside an other-income figure, the tax inside a card settlement's fee; {} when the line carries none */
  function taxKeysOf(event, item) {
    var taxRecord = item.tax;
    if (!taxRecord || !(taxRecord.tax_minor > 0) || taxRecord.door === 'bill') return noTaxKeysOf(event, taxRecord); /* a bill-door line sends no tax figure (billDoorKeysOf) */
    if (event.type === 'expense' || event.type === SUPPLIER_EXPENSE) { /* the person's word that they hold the tax invoice (the server needs it at the pack's threshold; 'none' sends no tax at all) */
      return Object.assign({ input_tax_minor: taxRecord.tax_minor }, { held: { tax_invoice: 'held' }, not_asked: { tax_invoice: 'not_asked' } }[taxRecord.invoice_answer]); /* FW5-02: a word taken from a remembered rule is 'not_asked': the api posts the credit with no held mark, it waits until the BAS check confirms it */
    }
    if (taxRecord.direction === 'output') return outputTaxKeysOf(event, taxRecord, item);
    if (event.type === 'contra' && event.fee != null) return { fee_tax_minor: taxRecord.tax_minor }; /* a card settlement net of its fee: the taxRecord inside the fee, the engine's own figure; fee is the NET of it */
    return {};
  }
  /** W-56: the engine's walk-in sales event (card takings paid in, nothing on the card clearing ledger) as the bank_sale kind: the NET is the first rate row's taxable, the money came in on the bank */
  function saleBodyOf(event) {
    var row = (event.by_rate || [])[0] || {};
    return Object.assign({ kind: 'bank_sale', amount: row.taxable, into: 'bank' }, row.kind ? { supply_kind: row.kind } : row.rate === 0 ? { tax_rate: '0' } : {}); /* a kind with no tax goes to its own sales ledger; rate 0 with no kind: before the registration began */
  }
  /** the keys one event type adds to the body: card takings as sales (bank_sale, the net as amount, in on the bank) · the tax payment (the whole figure, the statement account's mode; the api puts it on the pack's one tax head) */
  function kindBodyOf(event) {
    if (event.type === 'walkin_day') return saleBodyOf(event);
    if (event.type === 'tax_payment' || typeOf(event) === 'drawings') return { paid_from: 'bank' }; if (typeOf(event) === 'capital') return { into: 'bank' }; /* the owner's own money, out of or into the statement's bank, no tax */
    return {};
  }
  /**
   * the body POST /events takes, built from the proposal's own event (the one posting.post composed the entry from): `kind` (the server reads kind, not type), the common fields, the
   * kind's own keys, the one client_ref. A taxed expense sends the NET as amount and the tax inside the bank figure as input_tax_minor, both the engine's own figures (nothing is worked out here).
   */
  function bodyOf(item, partyId, modeOf) {
    var event = item.event || {},
      body = { kind: kindOf(event, item, partyId || namedPartyId(event)), date: event.date, amount: event.amount, narration: event.narration, client_ref: item.ref };
    (KIND_KEYS[typeOf(event)] || []).forEach(function (key) {
      if (event[key] != null) body[key] = event[key];
    });
    Object.assign(body, taxKeysOf(event, item), billDoorKeysOf(item));
    if (billDoorOf(item)) delete body.amount; /* the whole figure rides as amount_minor */
    if (body.kind === SUPPLIER_EXPENSE) {
      body.supplier = partyId || namedPartyId(event); /* the party's id, made first when new */
      if (item.notThisBill) body.not_this_bill = true; /* the owner said it is a new expense, not the open bill the api found */
    }
    Object.assign(body, kindBodyOf(event)); /* W-56: the walk-in sales entry the engine proposed for card takings with nothing to clear is the bank_sale kind of POST /events */
    if (item.moveTo) body.if_locked = 'next_open'; /* W15-85: the person chose to post this locked month's line in the next open month; the api adds the "<Month> locked" note (W15-85a, one wording) */
    return modeOf ? modeOf(body) : body;
  }
  /**
   * the body POST /payments takes for a line the bank shows as money in from / out to a party: the statement line's own figure (minor units, never worked out here), the statement
   * account's mode, the line's own client_ref (a replay answers the first payment). allocate 'none': the receipt waits on account and Dues settles it against bills; the owner decides, nothing is allocated here.
   * acknowledge same_again: a second identical line on the SAME statement whose running balance is printed on both (item.twin) is a real second payment the bank itself shows, so the server's "Already paid?" is answered; a tick answers nothing.
   */
  function moneyUnit() { return root.CBMoney || require('../engine/money.js'); }
  /** the statement line's own figure in minor units, whichever side it is on, read in the ACCOUNT's currency through the money door (CUR-1 D0): null when no currency is known or a figure is not whole, never the shop's currency and never thrown */
  function lineFigure(line, currency) {
    if (!currency) return null;
    try { return Math.abs(moneyUnit().diffMinor(+line.credit_minor || 0, +line.debit_minor || 0, currency)); } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('bank-post: a statement line that is not a whole figure in ' + currency + ' is not added', failure);
      return null;
    }
  }
  /** a payment or a sale needs the line's figure: with no account currency it is not comparable, so the line is refused in words before any door is called; null when the figure is readable */
  function figureRefusal(item) { return lineFigure(item.line || {}, item.currency) === null ? { ok: false, why: catalogueText(LOAN_WORDS.no_currency) } : null; }
  /** the payment mode of the statement's own account (cap-bank.js bkbModeOf via the host's modeOf), else what the proposal said */
  function statementMode(modeOf, event) { return (modeOf && modeOf({ paid_from: 'bank' }).paid_from) || event.mode || 'bank'; }
  /** the server's acknowledgements this line answers: "same_again" only for a real twin (two identical lines on THIS statement); the warnings the person SAW and chose to go on with (item.ack, { code, over_minor }); "excess" when the owner ticked a proposal that says A$X stays on the customer's account. A tick alone answers no question nobody asked */
  function acknowledgementsOf(item) {
    var said = (item.ack || []).map(function (one) { return one.over_minor === undefined ? one.code : { code: one.code, over_minor: one.over_minor }; });
    if (item.twin) said.push('same_again');
    if (item.ticked && item.onAccount > 0) said.push('excess');
    return said;
  }
  function paymentBodyOf(item, partyId, modeOf, settleOf) {
    var line = item.line || {}, event = item.event || {};
    var body = { party_id: partyId, direction: PAYMENT_DIRECTION[event.type], amount_minor: lineFigure(line, item.currency), mode: statementMode(modeOf, event), received_at: event.date || line.date, reference: item.ref, allocate: 'none', client_ref: item.ref };
    Object.assign(body, settleOf && settleOf()); /* the statement's own ledger (cap-bank.js bkbModeOf as 'payment'): its mode, and its own code when it has no role, so the books post to IT, never to the role-bank ledger */
    if (body.direction === 'out') body.bank_line = true; /* BB-P1-3: the api refuses a money-out bank line with no bill and no account (422 NEEDS_WHICH_*) instead of leaving it on account; money in is unchanged */
    if (item.against && item.against.length) {
      body.allocations = item.against.map(function (one) { return { against_ref: one.against_ref, amount_minor: one.amount_minor }; }); /* the engine found the open document this line IS: the receipt settles it, nothing is worked out here */
      delete body.allocate;
    }
    var said = acknowledgementsOf(item);
    if (said.length) body.acknowledge = said;
    if (item.moveTo) body.if_locked = 'next_open';
    return body;
  }
  /** the id of the party this line's entry names: an existing one as picked, a new one made FIRST (once per name and kind in this run); { ok, id } or the reason it could not be made */
  async function partyOf(deps, made, party) {
    if (!party) return { ok: true, id: null };
    var noNew = party.status === 'new' && newPartyRefusal(deps.who, party.name);
    if (noNew) return { ok: false, why: noNew };
    if (party.status !== 'new') return { ok: true, id: party.status === 'existing' ? party.id : null };
    var tag = String(party.name).toLowerCase() + '|' + party.kind;
    if (!made[tag]) {
      var step = await makeParty(deps.api, party);
      if (!step.ok) return step;
      made[tag] = step.id;
    }
    return { ok: true, id: made[tag] };
  }
  /**
   * FIN-new-1: the question "what tax does the books' split give this purchase?" (POST /preview, nothing written): the same body the Pay-expense form sends (the whole figure, the rate, the supplier's number) and the bill the books built from it
   * (taxable · cgst · sgst · igst · cess). → async (ask) → { ok: true, bill } | { ok: false, why }. The sheet lays these heads on the entry and works none out.
   */
  function taxHeadsFor(deps) {
    return async function (ask) {
      var body = { event: 'expense', class: ask.class, date: ask.date, amount_minor: ask.gross_minor, tax_rate: String(ask.rate), supplier_gstin: ask.gstin, client_ref: ask.ref, paid_from: 'bank' },
        reply;
      try {
        reply = await deps.api('booksPreview', { body: deps.modeOf ? deps.modeOf(body) : body });
      } catch (failure) {
        return { ok: false, why: (failure && failure.message) || 'The books could not split the tax.' };
      }
      return reply && reply.bill ? { ok: true, bill: reply.bill } : { ok: false, why: (reply && reply.refusals && reply.refusals[0]) || 'The books did not split the tax for this number.' };
    };
  }
  /** FIN-new-2: the customer's PAID sales (the books' own list, GET /party/:id/bills?state=paid; the api only lets a paid sale be refunded from the bank) → async (partyId) → [{ ref, bill_no, amount_minor }] */
  function paidSalesFor(deps) {
    return async function (partyId) {
      /* every page of the customer's paid sales, joined and CHECKED against the route's total (no repeated ref, as many as total: a list that moved is read again, a cut one refused LIST_MOVED), so an older sale can still be named for the refund. The route answers page + total and no cursor: the page after is named here from them until the api answers `next` itself. */
      var whole = await CBPageMore.readAllChecked(function (more) {
        return deps.api('booksPartyBills', { params: { id: partyId }, query: { side: 'customer', state: 'paid', refundable: '1', page: more.after || 1, limit: more.limit } }).then(function (reply) {
          var seen = reply && reply.page && reply.limit ? Number(reply.page) * Number(reply.limit) : 0;
          return reply && Object.assign({}, reply, { next: seen && seen < Number(reply.total) ? Number(reply.page) + 1 : null });
        });
      }, 'bills', { idKey: 'ref' });
      return ((whole && whole.bills) || []).map(function (bill) { return { ref: bill.ref, bill_no: bill.bill_no || null, amount_minor: bill.amount_minor, refundable_minor: bill.refundable_minor, kind: bill.kind || null, supply: bill.supply || null, gross_minor: bill.gross_minor || null, day: bill.day || null }; /* the books' published refund facts (FIELDS.md: refundable_minor, kind, supply, gross_minor, day); amount_minor is the face figure, gross_minor (net of credit notes) is what the engine caps on */ });
    };
  }
  /**
   * adapter({ api, who?, modeOf? }) → async post(item)
   *   api     the page's api(key, { body }) (core.js)            who  { role } of the signed-in person
   *   modeOf  (body) → body: put the statement's own ledger in paid_from / into (cap-bank.js bkbModeOf), never a fixed "bank"
   */
  function adapter(deps) {
    var made = {}; /* new party (name|kind) → id made in this run, so two lines naming one payee make it once */
    async function post(item) {
      var refused = lineRefusal(deps.who, typeOf(item.event));
      if (refused) return { ok: false, why: refused };
      try {
        return await postLine(deps, made, item);
      } catch (failure) {
        if (failure && failure.status === 401) throw failure; /* signed out: the whole run stops */ return { ok: false, why: (failure && failure.message) || 'Could not add this entry.' };
      }
    }
    post.paidSales = paidSalesFor(deps); /* FIN-new-2: the PAID sales of a customer a refund may name */
    post.taxHeads = taxHeadsFor(deps); /* FIN-new-1: the books' split of a purchase line's tax, asked of POST /preview */
    /** a plain entry for a party the books know (or none): the lines POST /events/batch takes; a new party, a payment and a loan instalment keep their own doors, one at a time */
    post.batchable = function (item) {
      var type = typeOf(item.event);
      return type !== SALE_BILL /* the send door, one at a time */ && !lineRefusal(deps.who, type) && type !== 'loan_repaid' && type !== 'return' && !PAYMENT_DIRECTION[type] && !billDoorOf(item) && !(item.party && item.party.status === 'new') && bodyOf(item, item.party && item.party.id, null).kind !== SUPPLIER_EXPENSE; /* a supplier expense keeps its own door, one entry at a time */
    };
    /** the plain-entry lines in ONE call: a reply per line in order (same shape as post), or null when the call cannot be used so the caller posts them one by one (an owner-approval shop answers 409; every line has its client_ref, so a repeat posts nothing twice) */
    post.many = async function (items) {
      var bodies = items.map(function (item) { return stampedFor(deps, bodyOf(item, item.party && item.party.status === 'existing' ? item.party.id : null, deps.modeOf)); });
      var out = await batchReply(deps, bodies), results = Array.isArray(out) ? out : out && out.results; /* the page's api() hands a list answer as the array itself (core.js collapses { results: [...] }, the other keys ride on it) */
      if (!Array.isArray(results) || results.length !== items.length) return null;
      if (out && out.note) root.bkPostNote = String(out.note); /* what the books did not keep of the owner's word, in their words */
      return results.map(rowOf);
    };
    return post;
  }
  /** the one call of many lines; null = it cannot be used (the caller posts them one by one). Signed out and busy stop the run instead */
  async function batchReply(deps, bodies) {
    try {
      return await deps.api('booksEventsBatch', { body: { events: bodies } });
    } catch (failure) {
      if (failure && (failure.status === 401 || (failure.status === 503 && failure.retryAfter > 0))) throw failure; /* signed out: the run stops; busy: the sender sends the same call again (FIN-210 B8) */
      if (typeof cbQuiet === 'function') cbQuiet('bank-post: the many-entries call could not be used, the lines go one at a time', failure);
      return null;
    }
  }
  function namedPartyId(event) { return (root.CBPartyId || require('./party-id.js')).named(event); } /* the one reading (party-id.js) */
  /** the kinds that post through a door of their own, each (deps, item, partyId) → result */
  var OWN_DOORS = { loan_repaid: postLoanEmi, cheque_dishonoured: postChequeReturn, sale_bill: postSaleBill };
  /** one line: its party first (made once), then its one door: POST /payments for money in from / out to a party, else POST /events */
  async function postLine(deps, made, item) {
    var party = await partyOf(deps, made, item.party);
    if (!party.ok) return party;
    var ownDoor = OWN_DOORS[item.event.type]; /* a kind with a door of its own (a loan instalment, a returned cheque, a customer sale) */
    if (ownDoor) return ownDoor(deps, item, party.id || namedPartyId(item.event));
    if (!PAYMENT_DIRECTION[item.event.type]) return postEntry(deps, item, party.id);
    var partyId = party.id || namedPartyId(item.event);
    if (partyId) return postPayment(deps, item, partyId);
    var needs = newPartyRefusal(deps.who, (item.party && item.party.name) || '');
    return { ok: false, why: needs || 'Pick who this payment is with, then try again.' };
  }
  /** why this kind of line is not added from here (in words); null when it is */
  function refusalOf(type) {
    if (NOT_YET[type]) return NOT_YET[type] + ' cannot be added from a bank line yet. Record it from Books, then load the statement again.';
    return POSTABLE.indexOf(type) < 0 ? 'This kind of line cannot be added from here yet.' : null;
  }
  /** the words of what a loan instalment line still lacks, by the need code the sheet shows (bank-preview-line.js NEEDS_WORDS carries the short labels) */
  var LOAN_WORDS = { no_currency: 'The statement currency is not known yet, so this line cannot be added. Pick the currency, then load the statement again.', no_loan: 'No loan in your books to pay. Add the loan in Books first, then load the statement again.', which_loan: 'Choose which loan this pays first.', interest: "Type the interest from the lender's statement first.", interest_too_big: 'The interest is more than the payment.' };
  /** THE one test of a loan instalment line (BB-P1-1: the sheet's Ready and the press both read it): the need code it still has (no loan listed, no loan picked, no interest typed, interest above the payment), or null when the api can take it */
  function loanNeed(item, loans) {
    if (!(loans || []).length) return 'no_loan';
    if (!item.loanRef) return 'which_loan';
    if (!Number.isInteger(item.interestMinor) || !(item.interestMinor >= 0)) return 'interest';
    return loanFigureNeed(item);
  }
  /** the money half of loanNeed: the line's figure in the account currency (no currency: not comparable) against the typed interest */
  function loanFigureNeed(item) {
    var figure = lineFigure(item.line || {}, item.currency);
    if (figure === null) return 'no_currency';
    return moneyUnit().compareMinor(figure, item.interestMinor, item.currency) < 0 ? 'interest_too_big' : null;
  }
  /** why a loan instalment line cannot be posted yet, in words, or null: the press asks the same loanNeed (a picked loan means the host listed some) */
  function loanEmiRefusal(item) { return LOAN_WORDS[loanNeed(item, [item.loanRef])] || null; }
  /** the body of POST /loans/:ref/emi: the bank's split as given, paid from the mode the till chose */
  function loanEmiBody(item, modeOf) {
    var body = { principal_minor: moneyUnit().diffMinor(lineFigure(item.line || {}, item.currency), item.interestMinor, item.currency), interest_minor: item.interestMinor, from: 'bank', date: (item.event && item.event.date) || (item.line || {}).date, client_ref: item.ref };
    return modeOf ? Object.assign(body, { from: modeOf({ paid_from: 'bank' }).paid_from }) : body;
  }
  /** M-06: a loan instalment through POST /loans/:ref/emi, the bank's split AS GIVEN: the interest the owner typed (never computed here) and the rest of the line as principal; the loan is the one the owner picked */
  async function postLoanEmi(deps, item) {
    var why = loanEmiRefusal(item);
    if (why) return { ok: false, why: why };
    var reply = await deps.api('booksLoanEmi', { params: { ref: item.loanRef }, body: loanEmiBody(item, deps.modeOf) });
    return { ok: true, duplicate: !!(reply && reply.duplicate), entry_no: (reply && (reply.entry_no || reply.no)) || null, posting_date: (reply && reply.posting_date) || null, place_of_supply: (reply && reply.place_of_supply) || null }; /* the state the api kept with the entry: the sheet says it from THIS answer */
  }
  /** BB-P1-2: a line the server HELD for the owner (a 202 under owner_approves: the held action, nothing posted) is ok and `held`, never an entry */
  function heldOf(reply) {
    var waiting = !!reply && (reply.state === 'waiting_review' || reply.state === 'waiting_accept');
    return !!reply && (reply.held === true || (waiting && !!reply.action_id && !reply.entry_no && !reply.entry));
  }
  /** one row of a batch answer as the preview keeps it: held for the owner, posted (or a duplicate), or refused with the server's words */
  function rowOf(one) {
    if (!one || one.ok !== true) return { ok: false, why: (one && one.detail) || 'Could not add this entry.' };
    return entryOrHeld(one);
  }
  /** one entry through POST /events; the api (BB-P1-3) asks, with nothing posted, when this supplier has ONE open bill of exactly this amount: the answer is the line's question, never a failure */
  async function postEntry(deps, item, partyId) {
    var reply;
    try {
      reply = await deps.api('booksEventPost', { body: stampedFor(deps, entryBodyOf(item, partyId, deps.modeOf)) });
    } catch (failure) {
      return eventQuestion(failure);
    }
    if (reply && /tax invoice/i.test(String(reply.note || ''))) root.bkPostNote = String(reply.note); return entryOrHeld(reply);
  }
  /** the answer of POST /events as the preview keeps it: held for the owner (a 202), or the entry made (a repeat says duplicate) */
  function entryOrHeld(reply) { return heldOf(reply) ? { ok: true, held: true, action_id: reply.action_id || null } : entryOf(reply); }
  /** the entry POST /events made, as the preview keeps it (a repeat says duplicate) */
  function entryOf(reply) {
    var one = reply || {}; if (one.reversed === true || (one.duplicate && /since been reversed/.test(String(one.note || '')))) return { ok: false, why: 'This line was added and then undone, and it cannot be added again yet. Record it in the Day book.' }; /* never "added" for an entry the books reversed (the api posts a fresh one once b947 has run) */
    return { ok: true, duplicate: !!one.duplicate, entry_no: one.entry_no || one.no || null, posting_date: one.posting_date || null };
  }
  /** the line's question when POST /events asked "which bill?" (nothing posted); any other failure is thrown again unchanged */
  function eventQuestion(failure) {
    var asked = needsOf(failure);
    if (!asked || asked.needs !== 'which_bill' || !asked.bill) throw failure;
    return { ok: false, why: 'Same amount as an open bill. Use it?', needs: 'which_bill', bill: asked.bill, via: 'event' };
  }
  /** how far back a returned cheque's receipt is looked for (the bank sends one back one to three weeks later, often in an earlier month) */
  var RECEIPT_LOOKBACK_DAYS = 90;
  /** the days of the books' bank ledger read for the receipts a returned cheque can reverse: from the lookback before the statement's first day to its last */
  function receiptWindow(first, last) {
    var start = Date.parse(String(first).slice(0, 10) + 'T00:00:00Z');
    return isNaN(start) ? null : { from: new Date(start - RECEIPT_LOOKBACK_DAYS * 86400000).toISOString().slice(0, 10), to: String(last || first).slice(0, 10) };
  }
  /** the cleared customer receipts a returned cheque can reverse: the BANK ledger's money-in lines of a payment received, not itself reversed and not a reversal (the bank line carries no party), each joined by its entry id to the DEBTORS ledger's line that names the party → the engine's options.receipts [{ ref (the entry id), party, party_name, amount_minor, cheque_no, date }] */
  function receiptsOf(lines, debtorLines) {
    var partyOf = {};
    (debtorLines || []).forEach(function (one) { if (one.party_id && one.entry_id && Number(one.cr_minor) > 0) partyOf[one.entry_id] = one.party_id; }); /* sum-ok: an id join, no figure added */
    return (lines || []).filter(function (one) { return Number(one.dr_minor) > 0 && partyOf[one.entry_id] && !one.reversed_by && !one.reverses_entry_id && one.event_type === 'payment_received'; }) /* sum-ok: a list filter by the api's own fields */.map(function (one) {
      return { ref: one.entry_id, party: partyOf[one.entry_id], party_name: one.party_name || '', amount_minor: Number(one.dr_minor), cheque_no: (one.source && one.source.how_ref) || null, date: one.date };
    });
  }
  /** the days apart of two ISO days, whole days, never negative; null when either is not a day */
  function daysApart(first, second) {
    var one = Date.parse(String(first || '').slice(0, 10) + 'T00:00:00Z'), two = Date.parse(String(second || '').slice(0, 10) + 'T00:00:00Z');
    return isNaN(one) || isNaN(two) ? null : Math.abs(Math.round((one - two) / 86400000));
  }
  /** the day the books say a receipt was already reversed, from the 409 answer (its data, or the answer itself); null when it names none */
  function returnedDay(failure) {
    var data = (failure && failure.data) || {};
    return data.posting_date || (failure && failure.posting_date) || null;
  }
  /** a second press on a receipt the books already reversed (409 ALREADY_REVERSED): done only when that reversal sits inside the statement match window of THIS line (then it matches it), else said plainly; never "Added" for nothing */
  function alreadyReturned(failure, line) {
    var day = returnedDay(failure),
      window = (root.CBBankPreviewLine && root.CBBankPreviewLine.MATCH_WINDOW_DAYS) || 0,
      apart = daysApart(day, line.date);
    if (apart != null && apart <= window) return { ok: true, duplicate: true, entry_no: (failure.data && failure.data.entry_no) || null, posting_date: day };
    return { ok: false, why: 'This receipt was already reversed' + (day ? ' on ' + day : '') + '. That entry will not match this line: check it in the Day book.' };
  }
  /**
   * B2: the body POST /chits/send takes for a customer sale raised from a bank line: a counter bill (purpose order) for the customer's id, ONE line 'Sale' at the figure the bank shows (tax included; the SERVER stamps the invoice, numbers it from the shop's series when bill_no is blank and posts the sale and the bank receipt),
   * business_json.bank_line = the line's ref so the books count the entry as posted from it, client_ref = the same ref so a second press answers the first. No invoice and no number are built here.
   */
  function saleBillBody(item, partyId, modeOf) {
    var line = item.line || {}, event = item.event || {}, figure = lineFigure(line, item.currency) / 100, rate = item.tax && item.tax.rate ? Number(item.tax.rate) : 0;
    var name = (item.party && item.party.name) || 'Customer', how = statementMode(modeOf, { mode: 'bank' });
    var row = { particulars: 'Sale', quantity: 1, unit: 'piece', price: figure, total: figure };
    if (rate > 0) row.gst_rate = rate;
    return { recipients: [{ self: true, name: 'self' }], purpose: 'order', subject: 'Sale ' + name, manual_subject: 'Sale ' + name, client_ref: item.ref,
      business_json: { customer: { party_id: partyId, name: name }, till: { id: 'BANK', name: 'Bank statement', host: 'browser' }, bank_line: item.ref, billed_at: (event.date || line.date) + 'T01:30:00.000Z', payment: { mode: how, paid: figure, change: 0, parts: [{ how: how, amount: figure }] } },
      line_items: [row] };
  }
  /** B2: one customer sale from a bank line: the customer is an existing party (the engine proposes it for no other), the send door does the rest; the reply says the chit was taken (a repeat says duplicate) */
  async function postSaleBill(deps, item, partyId) { return figureRefusal(item) || sendSaleBill(deps, item, partyId); }
  async function sendSaleBill(deps, item, partyId) {
    if (!partyId) return { ok: false, why: 'Pick the customer first, then add this line.' };
    if (!deps.sendChit) return { ok: false, why: 'The page could not send this sale. Reload it and try again.' };
    var said = '', reply = await deps.sendChit(Object.assign(saleBillBody(item, partyId, deps.modeOf), { onError: function (words) { said = words; } })); /* the app's ONE send (CBChitSend.send): freeze, the one createChit, the same body */
    if (!reply) return { ok: false, why: said || 'Could not add this entry.' }; /* sendChit says its error through onError and answers nothing: never read a missing reply as added */
    return { ok: true, duplicate: !!reply.duplicate, entry_no: null, posting_date: null };
  }
  /** a dishonoured cheque: the mirror of the receipt the proposal names (POST /entries/:id/reverse, the door that also reopens the bills it settled), dated the day the bank returned it; a held, refused or already-done answer is said in words and never counted as added */
  async function postChequeReturn(deps, item) {
    var event = item.event || {}, line = item.line || {};
    if (!event.reverses || !event.party) return { ok: false, why: 'Choose which receipt this cheque was for first.' };
    var body = { reason: 'Cheque returned by the bank: ' + String(event.narration || line.narration || '').slice(0, 200), date: event.date || line.date, bank_ref: item.ref }; /* FIN-236: the books hold the line it was returned on */
    var reply = await deps.api('booksReverse', { params: { id: event.reverses }, body: body }).catch(function (failure) { return { failed: failure }; });
    if (reply && reply.failed) return reversalRefused(reply.failed, line);
    return reversedAnswer(reply);
  }
  /** the api refused the reversal: a second press is the ALREADY_REVERSED answer (judged by its day), any other refusal goes on up to the line's own reason */
  function reversalRefused(failure, line) {
    if (failure && failure.code === 'ALREADY_REVERSED') return alreadyReturned(failure, line);
    throw failure;
  }
  /** the api's answer to a reversal as the line's result: a reversal held for the owner's OK is not added; else the mirror entry */
  function reversedAnswer(reply) {
    if (reply && reply.state === 'waiting_accept' && reply.action_id && !reply.entry_no) return { ok: false, why: 'Sent to the owner for OK. It is not added until the owner accepts.' };
    return { ok: true, duplicate: false, entry_no: (reply && (reply.entry_no || reply.no)) || null, posting_date: (reply && reply.posting_date) || null };
  }
  /** which question the api's 422 names, from the error code or the body's own key (never the sentence): 'which_bill', 'which_account' or null */
  function needsNameOf(failure, data) {
    var code = failure && failure.code;
    if (code === 'NEEDS_WHICH_BILL' || data.needs === 'which_bill') return 'which_bill';
    if (code === 'NEEDS_WHICH_ACCOUNT' || data.needs === 'which_account') return 'which_account';
    return null;
  }
  /** the question the api's 422 asks of a bank line (BB-P1-3): { needs: 'which_account' } or { needs: 'which_bill', bill: { ref, open_minor } }, read from the code and the body's own keys, never the sentence; null for any other refusal */
  function needsOf(failure) {
    var data = (failure && failure.data) || {};
    var needs = needsNameOf(failure, data);
    return needs ? { needs: needs, bill: needs === 'which_bill' && data.bill ? data.bill : null } : null;
  }
  /** the api's own "Already paid?" (409 ALREADY_PAID, nothing written): its warnings with their words, entry number and figure, read as they are sent; null for any other failure */
  function alreadyPaidOf(failure, deps) {
    var warnings = alreadyWarnings(failure);
    return warnings ? { ok: false, needs: 'same_again', duplicated: warnings.every(function (one) { return one.code === 'seems_duplicated'; }) /* a bill entered twice, not the same money */, warnings: warnings, onBank: onThisBank(warnings, deps), why: warnings[0].words || 'This may already be recorded.' } : null;
  }
  /** "the same money" only when the earlier receipt went to THIS statement's own ledger: the api names the ledger (account_code) and the mode; unknown is not the same money */
  function onThisBank(warnings, deps) {
    var mine = deps && typeof deps.statementCode === 'function' ? String(deps.statementCode() || '') : '';
    return !!mine && warnings.every(function (one) { return one.mode === 'bank' && one.account_code != null && String(one.account_code) === mine; });
  }
  /** the 409 ALREADY_PAID warnings of a failure (the code from the body or the error), or null when it is any other failure */
  function alreadyWarnings(failure) {
    var data = (failure && failure.data) || {};
    var named = (data.code || (failure && failure.code)) === 'ALREADY_PAID';
    return failure && failure.status === 409 && named && Array.isArray(data.warnings) && data.warnings.length ? data.warnings : null;
  }
  /** the line's question when POST /payments asked "which bill?", "which account?" or "already paid?" (nothing posted); any other failure is thrown again unchanged */
  function paymentQuestion(failure, deps) {
    var already = alreadyPaidOf(failure, deps);
    if (already) return already;
    var asked = needsOf(failure);
    if (!asked || (asked.needs === 'which_bill' && !asked.bill)) throw failure;
    return Object.assign({ ok: false, why: asked.needs === 'which_bill' ? 'Same amount as an open bill. Use it?' : CBBankWords.say('whichAccount') }, asked);
  }
  const heldStop = (api, item, body) => (root.CBPaySpread || require('./pay-spread.js')).stopHeld(api, item, body); const paymentSaid = (reply) => ({ ok: true, duplicate: !!(reply && reply.payment && reply.payment.duplicate), entry_no: (reply && reply.posted && reply.posted.entry_no) || null, posting_date: (reply && reply.posted && reply.posted.posting_date) || null });
  /** one receipt or payment through POST /payments, the door Dues records through; a bank line the api cannot place asks its question (nothing posted) and is never marked added */
  async function postPayment(deps, item, partyId) { return figureRefusal(item) || recordPayment(deps, item, partyId); }
  async function recordPayment(deps, item, partyId) {
    var reply, body = paymentBodyOf(item, partyId, deps.modeOf, deps.settleOf), held = await heldStop(deps.api, item, body); if (held) return held; try {
      reply = await deps.api('booksPayRecord', { body: body });
    } catch (failure) {
      return paymentQuestion(failure, deps);
    }
    return paymentSaid(reply);
  }
  root.CBBankPost = { stampedFor: stampedFor, saleBillBody: saleBillBody, typeOf: typeOf, POSTABLE: POSTABLE, receiptWindow: receiptWindow, receiptsOf: receiptsOf, loanNeed: loanNeed, loanEmiRefusal: loanEmiRefusal, adapter: adapter, ownerRefusal: ownerRefusal, firmRefusal: firmRefusal, idOfParty: idOfParty, makeParty: makeParty, bodyOf: entryBodyOf, paymentBodyOf: paymentBodyOf, needsOf: needsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPost;
})(typeof globalThis !== 'undefined' ? globalThis : this);
