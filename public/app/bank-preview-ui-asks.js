/* bank-preview-ui-asks.js — the QUESTIONS a held-back statement line asks, for bank-preview-ui-parts.js: each landing on the one shared `ctx`.
 * OWNS      the pair-with-a-books-entry, tax invoice and tick questions · the card fee's tax and the GST basis question · the loan and interest questions · the returned-cheque receipt question · the tax kind and tax-office questions ·
 *           askedBox (the ONE question a line asks next, chosen by what it needs) · the two questions a payment to a party asks (which account, which open bill). It paints what the controller carries; it works out no money and no tax.
 * ACC-461   "Add as guessed": sureOf(item, result) is the ONE test of a SURE match (the engine's `sure` flag, set only at its open_item rule, plus the carried figures agreeing) · sureWords the books effect in words · sureBox the sentence and the one button BKS017-B52 (data-act guessadd, the host's cfg.guessAdd; none without it).
 * CALLED BY public/app/bank-preview-ui-parts.js (build(ctx) → CBBankPreviewUIAsks.build(ctx), at the place its own builders stood); loaded BEFORE it by public/accounts.html and public/bank-demo.html, after app/bank-preview.js
 * FLOW      build(ctx) → each add* function puts its painters on ctx (nearBox · invoiceQuestion · tickBox · feeTaxQuestion · interestBox · receiptBox · taxKindBox · liabilityBox · askedBox · whichAccountBox …)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS017
 * OWNER     cb-finance
 * RISK      money
 * CONTROLS  the BKS017 codes written in this file are the ones listed in bank-preview-ui.js's header: the elements did not change, only the file they are drawn in; W-116 adds BKS017-B44 an answer card · B45 "Something else…" · B46 Next · B47 Back · B48 add an account · B49 Change answer · B50 a line action (Ask the party · Add missing · Note) · B51 name it yourself · S14 the account list of step 2
 * W-116   the open line as a FLOW (addFlow): the objective once, step 1 the guess-first cards, step 2 one box, step 3 the books effect; the same data-act presses as the boxes it replaces
 * Split out of bank-preview-ui-parts.js (bank web 1130, filesize): behaviour unchanged, the same functions.
 */
(function (root) {
  'use strict';
  var preview = root.CBBankPreview;

  /** the questions a held-back line asks: pair with a books entry, the tax invoice, the tick; each function lands on the one shared `ctx` */
  function addQuestions(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, amountText = ctx.amountText, dataKey = ctx.dataKey, taxWordOf = ctx.taxWordOf;
    /** B5-02: books entries with this amount and side nearby: pair the line with the one it is, or say it is new */
    function nearBox(item) {
      var near = item.near || [], first = near[0];
      if (!first) return '';
      var said = root.CBBankWords.nearAsk(first.entry_no || preview.dateText(first.date), first.gap_days, near.length),
        pairButton = function (one, label, cls) { return '<button data-cbsid="BKS017-B12" type="button" class="' + cls + '" data-act="pair"' + dataKey(item) + ' data-id="' + escapeHtml(one.id) + '">' + escapeHtml(label) + '</button>'; },
        others = near.slice(1).map(function (one) { return pairButton(one, root.CBBankWords.nearOther(preview.dateText(one.date), one.narration, one.entry_no || '', one.gap_days), 'bd-btn'); }).join(' ');
      /* BNK-new-twin: ONE question, the likeliest answer first (the nearest entry; the engine sorts nearest day first), then "it is new"; other entries only when there are more. Never answered for the owner: a duplicate posts twice. */
      return '<span class="bd-ask" data-testid="bd-near-ask">' + escapeHtml(said) + '</span> ' + pairButton(first, root.CBBankWords.say('nearYes'), 'bd-btn bd-go') + ' <button data-cbsid="BKS017-B13" type="button" class="bd-btn" data-act="notmatch"' + dataKey(item) + '>' + escapeHtml(root.CBBankWords.say('nearNo')) + '</button>' + (others ? ' ' + others : '');
    }
    /** B5-03: a tax credit above the pack's threshold waits for the tax invoice */
    function invoiceQuestion(item) {
      return (
        '<span class="bd-ask">' + escapeHtml('This claims ' + amountText(item.tax.tax_minor) + ' ' + taxWordOf() + ' and needs a tax invoice. Do you hold it?') + '</span> ' +
        '<button data-cbsid="BKS017-B10" type="button" class="bd-btn" data-act="inv" data-v="held"' + dataKey(item) + '>Yes, I hold it</button> ' +
        '<button data-cbsid="BKS017-B11" type="button" class="bd-btn" data-act="inv" data-v="none"' + dataKey(item) + '>No: book it without the ' + taxWordOf() + ' credit</button>'
      );
    }
    /** B5-01: only the words on the bank line proposed this, no rule you taught and no party you know: it is added only when you say it is right */
    function tickBox(item) {
      if (item.ask && item.ask.answers && item.ask.answers.length === 2) return cardSalesAsk(ctx, item);
      var said = item.needs === 'balance_break' ? preview.sentenceOf('balance_break') : preview.looksLike(item);
      return stayNote(item) + (ctx.inPanel && said ? '' : '<span class="bd-ask">' + escapeHtml(said || 'Suggested from the words on the statement.') + '</span> ') + '<button data-cbsid="BKS017-B09" type="button" class="bd-btn" data-act="tick"' + dataKey(item) + '>' + (item.needs === 'balance_break' ? 'Yes, this line is genuine' : 'Yes, this is right') + '</button>';
    }
    /** an over-payment the engine proposed: the part that stays on the party's account, said BEFORE the tick (the tick is what lets the server accept it, cap-bank-post.js); the figure is carried, never worked out */
    function stayNote(item) {
      if (!(item.onAccount > 0)) return '';
      var who = item.event && item.event.type === 'payment_made' ? "supplier's" : "customer's";
      return '<span class="bd-ask" data-testid="bd-stays-on-account">' + escapeHtml(amountText(item.onAccount) + ' stays on the ' + who + ' account.') + '</span> ';
    }
    Object.assign(ctx, { nearBox, invoiceQuestion, tickBox });
  }
  /**
   * W-56: a card settlement with no card takings on the books to clear is proposed as SALES, and it ASKS first (the engine's own question, never answered for the owner): No = the proposal as it stands, posted as sales;
   * Yes = the existing "card takings paid to the bank" answer (Dr bank / Cr card clearing). The words and the answers are the engine's (item.ask); a wrong press is undone by reversing the entry the line made.
   */
  function cardSalesAsk(ctx, item) {
  var escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey;
    var ask = item.ask, no = ask.answers[0], yes = ask.answers[1];
    return '<span class="bd-ask" data-testid="bd-card-sales-ask">' + escapeHtml(ask.words) + '</span> ' +
      '<button data-cbsid="BKS017-B09" type="button" class="bd-btn" data-testid="bd-card-sales-no" data-act="tick"' + dataKey(item) + '>' + escapeHtml(no.words) + '</button> ' +
      '<button data-cbsid="BKS017-B19" type="button" class="bd-btn" data-testid="bd-card-sales-yes" data-act="kind"' + dataKey(item) + ' data-kind="' + escapeHtml(yes.kind) + '">' + escapeHtml(yes.words) + '</button>' +
      '<span class="bd-why" data-testid="bd-card-sales-help">' + escapeHtml('The settlement is after card fees. If you pick the wrong one, reverse the entry from the Day book.') + '</span>';
  }
  /** the card fee's tax question and the GST basis question; each function lands on the one shared `ctx` */
  function addFeeAndBasis(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, amountText = ctx.amountText, dataKey = ctx.dataKey, taxWordOf = ctx.taxWordOf;
    /** BB-04: a card settlement that arrived net of the acquirer's fee: is the tax on that fee claimable? Asked (RQ1), never defaulted */
    function feeTaxQuestion(item) {
      return (
        '<span class="bd-ask">' + escapeHtml('The card company kept ' + amountText(item.split.fee_minor) + ' as its fee. Is there ' + taxWordOf() + ' on it?') + '</span> ' +
        '<button data-cbsid="BKS017-B21" type="button" class="bd-btn" data-act="feetax" data-v="tax"' + dataKey(item) + '>Yes, ' + taxWordOf() + ' on the fee</button> ' +
        '<button data-cbsid="BKS017-B22" type="button" class="bd-btn" data-act="feetax" data-v="none"' + dataKey(item) + '>No ' + taxWordOf() + '</button>'
      );
    }
    function basisQuestion() {
      return (
        '<span class="bd-ask">' + escapeHtml('Is your ' + taxWordOf() + ' on a cash or an accrual basis?') + '</span> ' +
        '<button data-cbsid="BKS017-B04"' + (cfg.gstIds ? ' id="bd_gst_cash"' : '') + ' type="button" class="bd-btn" data-act="gst" data-v="cash">Cash</button> ' +
        '<button data-cbsid="BKS017-B05"' + (cfg.gstIds ? ' id="bd_gst_accrual"' : '') + ' type="button" class="bd-btn" data-act="gst" data-v="accrual">Accrual</button>'
      );
    }
    Object.assign(ctx, { feeTaxQuestion, basisQuestion });
  }
  /** the two questions of a loan repayment line: which loan it pays and the interest the owner types; lands on the one shared `ctx` */
  function addLoanAsks(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey;
    /** which loan a repayment line pays: the shop's own loans (GET /books/loans, through the controller) in the ONE select, each with what it still owes (the api's figure, never worked out here); nothing when the host lists none */
    function loanBox(item) {
      var loans = cfg.controller().loans();
      if (!loans.length) return '';
      var picked = cfg.controller().loanOf ? cfg.controller().loanOf(item.key) : '';
      return '<span class="bd-ask">Which loan does this pay?</span> <select data-cbsid="BKS017-S11" class="bd-inp" data-testid="bd-loan-pick" aria-label="Which loan" data-act="loanfield" data-key="' + escapeHtml(item.key) + '"><option value="">Choose a loan</option>' +
        loans.map(function (one) { return '<option value="' + escapeHtml(one.ref) + '"' + (picked === one.ref ? ' selected' : '') + '>' + escapeHtml((one.lender || one.ref) + ' · ' + one.ref + ' · owes ' + ctx.amountText({ amount_minor: one.outstanding_minor, currency: one.currency })) + '</option>'; }).join('') + '</select> ';
    }
    /** M-06: a loan repayment waits for the interest the OWNER types from the lender's statement (minor units are typed as the page shows money); never worked out, never remembered */
    function interestBox(item) {
      return loanBox(item) + '<span class="bd-ask">' + escapeHtml(preview.sentenceOf(item.needs) || "Type the interest from the lender's statement.") + '</span> ' +
        '<input data-cbsid="BKS017-I04" class="bd-inp" type="text" inputmode="decimal" aria-label="Interest in this payment" data-act="interestfield" data-key="' + escapeHtml(item.key) + '"> ' +
        '<button data-cbsid="BKS017-B15" type="button" class="bd-btn" data-act="interest"' + dataKey(item) + '>Use this interest</button>';
    }
    Object.assign(ctx, { interestBox });
  }
  /** BB-P1-1: a returned-cheque line asks which receipt the bank sent back: the books' cleared customer receipts of exactly this figure in the ONE select (the same pattern as the loan pick), the party named in each; none says so in words and the row's own Ask the party / Record it in Dues stay */
  function addReceiptAsks(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey;
    function receiptBox(item) {
      var choices = cfg.controller().receiptChoices ? cfg.controller().receiptChoices(item.line || {}) : [];
      if (!choices.length) return '<span class="bd-ask">No receipt of this amount in your books. Ask the party, or add the receipt first and load the statement again.</span>';
      var picked = cfg.controller().receiptOf(item.key);
      return '<span class="bd-ask">Which receipt did the bank send back?</span> <select data-cbsid="BKS017-S12" class="bd-inp" data-testid="bd-receipt-pick" aria-label="Which receipt" data-act="receiptfield" data-key="' + escapeHtml(item.key) + '"><option value="">Choose a receipt</option>' +
        choices.map(function (one) { return '<option value="' + escapeHtml(one.ref) + '"' + (picked === one.ref ? ' selected' : '') + '>' + escapeHtml((one.party_name || 'Customer') + ' · ' + (one.date || '') + ' · ' + ctx.amountText({ amount_minor: one.amount_minor, currency: (item.line && item.line.currency) || cfg.currency })) + '</option>'; }).join('') + '</select> ' +
        '<button data-cbsid="BKS017-B38" type="button" class="bd-btn" data-act="receipt"' + dataKey(item) + '>Use this receipt</button>';
    }
    ctx.receiptBox = receiptBox;
    /** BANK-PICK-PARTY-1: the way out that settles nothing: keep the receipt on the customer's account, said and pressed, or (once pressed) the sentence that says so */
    function keepAnswer(item) {
      var money = ctx.amountText({ amount_minor: item.line && item.line.credit_minor, currency: (item.line && item.line.currency) || cfg.currency });
      var partyName = item.partyName || (item.party && item.party.name) || 'this customer';
      if (item.kept) return '<span class="bd-ask" data-testid="bd-kept-on-account">' + escapeHtml(money + ' stays on ' + partyName + "'s account. Nothing is settled.") + '</span> ';
      return '<button data-cbsid="BKS017-B54" type="button" class="bd-btn" data-testid="bd-keep-on-account" data-act="invoicekeep"' + dataKey(item) + '>' + escapeHtml('Keep ' + money + ' on account for ' + partyName) + '</button> <span class="bd-why" data-testid="bd-keep-window">' + escapeHtml(typeof bkPayWindowWords === 'function' ? bkPayWindowWords() : '') + '</span>';
    }
    /** Which invoice did they pay? (laneBankAnswers): a customer receipt the engine could not pre-select (several open invoices) lists the named customer's open invoices, oldest due first, none picked; a pick changes the proposal only: nothing posts, the Add press and the tick still decide */
    /** the open bills in the line's own currency, and the word why for any in another (a bill is never offered against a line of a different currency) */
    function billsByCurrency(item) {
      var lineCur = (item.line && item.line.currency) || cfg.currency, all = item.openBills || [];
      var other = all.filter(function (one) { return one.currency && one.currency !== lineCur; });
      var words = other.map(function (one) { return (one.bill_no || one.ref) + ' is in ' + one.currency; }).join(', ') + ', the line is in ' + lineCur + ', so it is not offered.';
      return { bills: all.filter(function (one) { return !one.currency || one.currency === lineCur; }), note: other.length ? '<span class="bd-why" data-testid="bd-bill-other-currency">' + escapeHtml(words) + '</span> ' : '' };
    }
    function invoiceBox(item, asked) {
      if (item.needs === 'which_invoice' && !asked) return ''; /* the line asks it itself (askedElsewhereBox): drawn once, never twice */
      var picked = item.against && item.against[0] && item.against[0].against_ref, split = billsByCurrency(item), note = split.note;
      var bills = split.bills.slice().sort(function (left, right) { return String(left.due_date || left.date || '').localeCompare(String(right.due_date || right.date || '')); }); /* FW3-01 (b): oldest due first; nothing is picked for the owner (only the engine's own `against` is selected) */
      var who = item.partyName || (item.party && item.party.name) || '';
      var lead = who && bills.length ? '<span class="bd-why" data-testid="bd-invoice-of">' + escapeHtml(who + (bills.length === 1 ? ' has one open invoice: ' + (bills[0].bill_no || bills[0].ref) + '. Pick it if this paid it.' : ' has ' + bills.length + ' open invoices: pick the one this paid.')) + '</span> ' : '';
      if (!bills.length || !item.event || item.event.type !== 'payment_received' || item.against) return '';
      return note + lead + '<span class="bd-ask">' + CBBankWords.say('whichInvoice') + '</span> <select data-cbsid="BKS017-S13" class="bd-inp" data-testid="bd-invoice-pick" aria-label="' + CBBankWords.say('whichInvoice') + '" data-act="invoicefield" data-key="' + escapeHtml(item.key) + '"><option value="">Choose an invoice</option>' +
        bills.map(function (one) { return '<option value="' + escapeHtml(one.ref) + '"' + (picked === one.ref ? ' selected' : '') + '>' + escapeHtml((one.bill_no || one.ref) + ' · ' + (one.due_date ? 'due ' + preview.dateText(one.due_date) : preview.dateText(one.date)) + ' · ' + ctx.amountText({ amount_minor: one.open_minor, currency: one.currency || (item.line && item.line.currency) || cfg.currency }) + ' left') + '</option>'; }).join('') + '</select> ' +
        '<button data-cbsid="BKS017-B42" type="button" class="bd-btn" data-act="invoicepick"' + dataKey(item) + '>Use this invoice</button> ' + keepAnswer(item);
    }
    ctx.invoiceBox = invoiceBox;
  }
  /** the tax kind question and the question of a payment to the tax office; each function lands on the one shared `ctx` */
  function addAsks(ctx) {
    var escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey, taxWordOf = ctx.taxWordOf, chartOf = ctx.chartOf, optionsOf = ctx.optionsOf;
    /** FIN-116: a money-out line the bank's words proposed carries no tax until the owner says what tax it is: the pack's own kinds, chosen here, never a default; the answer goes through the controller (resolve: one taught rule, the one splitter) */
    function taxKindBox(item) {
      var kinds = chartOf().taxKinds;
      if (!kinds.length) return '<span class="bd-why">' + escapeHtml('No ' + taxWordOf() + ' kinds are set for this country, so nothing is claimed on this line.') + '</span>';
      var hint = ctx.suggestionOf ? ctx.suggestionOf(item) : null, hinted = hint && kinds.some(function (one) { return one.id === hint.kind; }) ? hint : null; /* W-18: the pack's suggestion, shown selected with its reason */
      return (
        '<span class="bd-ask">' + escapeHtml('Does this carry ' + taxWordOf() + '? Say what kind it is.') + '</span> ' +
        (hinted ? '<span class="bd-why" data-testid="bd-tax-suggest">' + escapeHtml('Suggested: ' + hinted.why + ' Check it, then press Use this.') + '</span> ' : '') +
        '<select data-cbsid="BKS017-S08" class="bd-inp" aria-label="' + escapeHtml(taxWordOf() + ' kind') + '" data-act="taxkind1" data-key="' + escapeHtml(item.key) + '">' + optionsOf(kinds, function (one) { return one.id; }, function (one) { return one.name; }, hinted && hinted.kind) + '</select> ' +
        '<button data-cbsid="BKS017-B15" type="button" class="bd-btn" data-act="taxuse"' + dataKey(item) + '>Use this</button>'
      );
    }
    /** BANK-new-15: a payment to the tax office that no lodged return explains asks WHICH tax it settles: the engine's own options (words from the pack), never a default; an answer goes through resolveLine, or says it is added as an entry */
    function liabilityBox(item) {
      var options = (item.what && item.what.options) || [];
      return (
        '<span class="bd-ask">' + escapeHtml(preview.sentenceOf('which_liability') || 'Which tax does this payment settle?') + '</span> ' +
        options.map(function (one) {
          return '<button data-cbsid="BKS017-B32" type="button" class="bd-btn" data-act="liability"' + dataKey(item) + ' data-id="' + escapeHtml(one.id) + '" data-words="' + escapeHtml(one.words) + '">' + escapeHtml(one.words) + '</button>';
        }).join(' ')
      );
    }
    Object.assign(ctx, { taxKindBox, liabilityBox });
  }
  /** W-11: a line held for the GST basis: answering one line alone has no box above, so the line asks the question itself; in the list the box IS above */
  function basisWait(ctx) {
    if ((ctx.cfg.only && ctx.cfg.only()) || !ctx.basisAbove) return ctx.basisQuestion(); /* a view that drew no box above (the Bank page's rows) asks it on the line: never "asked above" with nothing above */
    return '<span class="bd-why">Waiting for your ' + ctx.taxWordOf() + ' basis, asked above.</span>';
  }
  /**
   * FIN-new-1: a purchase line of a RATED pack (India) says WHICH supplier's number carries the credit: the number typed (the party's own, when the record holds one, is offered ready-filled and the person presses), or none: "no number, no credit", the whole figure is the expense.
   * The tax itself is split by the BOOKS once the number is given; nothing is worked out here. Lands supplierBox on the one shared `ctx`.
   */
  function addSupplierAsk(ctx) {
    var escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey, taxWordOf = ctx.taxWordOf;
    /** the number box and its two buttons (use the number · no number, no credit) */
    function supplierInputs(item, theirs) {
      return (
        '<input data-cbsid="BKS017-I05" class="bd-inp" type="text" autocomplete="off" aria-label="' + escapeHtml("Supplier's " + taxWordOf() + ' number') + '" data-act="supplierfield" data-key="' + escapeHtml(item.key) + '" value="' + escapeHtml(theirs) + '"> ' +
        '<button data-cbsid="BKS017-B39" type="button" class="bd-btn" data-act="supplier"' + dataKey(item) + '>Use this number</button> ' +
        '<button data-cbsid="BKS017-B40" type="button" class="bd-btn" data-act="nosupplier"' + dataKey(item) + '>No number: book it without the ' + taxWordOf() + ' credit</button>'
      );
    }
    /** the question a purchase line asks until the supplier's number (or none) is given; a split that did not add up says so first */
    function supplierBox(item) {
      var off = !!(item.tax && item.tax.heads_off),
        words = [ "Whose " + taxWordOf() + " number is on this bill? The credit needs the supplier's number.", "The books' split did not add up to the bank figure. Check the rate and the number, or book it with no credit." ][+off];
      return '<span class="' + ['bd-ask', 'bd-why'][+off] + '">' + escapeHtml(words) + '</span> ' + supplierInputs(item, (item.party && item.party.gstin) || '');
    }
    ctx.supplierBox = supplierBox;
  }
  /** the ONE question a held-back line asks next, chosen by what the line needs; each function lands on the one shared `ctx` */
  function addNextAsk(ctx) {
    var taxWordOf = ctx.taxWordOf, nearBox = ctx.nearBox, invoiceQuestion = ctx.invoiceQuestion, tickBox = ctx.tickBox;
    /** whether the question a held-back line asks is one of these needs */
    function needsAny(item, needs) { return needs.indexOf(item.needs) >= 0; }
    /** the tax questions of a held-back line: the tax invoice, which tax, which tax kind, and the state of a sale when the shop's own is not known (India money in); null when the line asks none of them */
    function taxAskedBox(item) {
      if (item.needs === 'tax_invoice') return invoiceQuestion(item);
      if (item.needs === 'which_liability') return ctx.liabilityBox(item);
      if (item.needs === 'tax_kind') return ctx.taxKindBox(item);
      return item.needs === 'place_of_supply' && root.CBBankPlace ? root.CBBankPlace.askHtml(item) : null;
    }
    /** the one question a held-back line asks next: the ones this file draws here, else the ones the other parts of the screen draw */
    function askedBox(item) {
      if (item.needs === 'may_be_in_books') return nearBox(item);
      if (item.needs === 'gst_basis' && item.tillAsked) return cardSalesAsk(ctx, item); /* W-58: the till question is drawn here, FIRST; the basis box follows only after No */
      if (item.needs === 'gst_basis') return basisWait(ctx); /* W-11 */
      var taxAsked = taxAskedBox(item);
      if (taxAsked !== null) return taxAsked;
      if (needsAny(item, ['needs_tick', 'balance_break'])) return tickBox(item);
      return askedElsewhereBox(item);
    }
    /** the questions drawn by the account, fee, interest and receipt parts of the screen (through the shared `ctx`) */
    function askedElsewhereBox(item) {
      if (needsAny(item, ['supplier_gstin', 'tax_heads'])) return ctx.supplierBox(item); /* FIN-new-1 */
      if (item.needs === 'fee_tax') return ctx.feeTaxQuestion(item);
      if (item.needs === 'which_account') return ctx.whichAccountBox(item);
      if (needsAny(item, ['interest', 'interest_too_big', 'which_loan'])) return ctx.interestBox(item);
      if (item.needs === 'which_receipt') return ctx.receiptBox(item);
      if (item.needs === 'which_invoice') return ctx.invoiceBox(item, true); /* BANK-PICK-PARTY-1: the party is known and has open bills: pick one, or keep the money on account */
      return '';
    }
    /** ONE test for "this line is held": the engine still asks it something, or proposes it as not ready; the row chip and step 3 both read it, so a row never says Needs you while step 3 says Ready */
    function lineHeld(item) {
      return !!item.needs || (item.state === 'proposed' && !item.ready);
    }
    ctx.askedBox = askedBox;
    ctx.lineHeld = lineHeld;
  }
  /** the two questions a payment to a party asks (which account, which open bill); each function lands on the one shared `ctx` */
  function addPartyAsks(ctx) {
    var escapeHtml = ctx.escapeHtml, amountText = ctx.amountText, dataKey = ctx.dataKey, chartOf = ctx.chartOf, optionsOf = ctx.optionsOf;
    /** BB-P1-3: a payment to a party that settles no bill asks which expense account it is for (the same account and tax-kind lists and button as a line nothing explained); the answer keeps the party */
    function whichAccountBox(item) {
      var chart = chartOf(), key = escapeHtml(item.key);
      return (
        '<span class="bd-ask">' + CBBankWords.say('whichAccount') + '</span> ' +
        '<select data-cbsid="BKS017-S05" class="bd-inp" aria-label="Account" data-act="acct" data-key="' + key + '">' + optionsOf(chart.expense, function (one) { return one.role; }, function (one) { return one.name; }) + '</select> ' +
        '<select data-cbsid="BKS017-S06" class="bd-inp" aria-label="Tax kind" data-act="taxkind" data-key="' + key + '">' + optionsOf(chart.taxKinds, function (one) { return one.id; }, function (one) { return one.name; }) + '</select> ' +
        '<button data-cbsid="BKS017-B08" type="button" class="bd-btn" data-act="useacct" data-key="' + key + '">Use this account</button>'
      );
    }
    /** BB-P1-3: the api found ONE open bill of this party for exactly this amount: it is shown and asked, never settled without a yes */
    function whichBillBox(item, result) {
      var bill = result.bill || {};
      return (
        '<span class="bd-ask">' + escapeHtml('Same amount as an open bill (' + bill.ref + ', ' + amountText({ amount_minor: bill.open_minor }) + '). Use it?') + '</span> ' +
        '<button data-cbsid="BKS017-B36" type="button" class="bd-btn" data-act="billuse"' + dataKey(item) + '>Yes, settle that bill</button> ' +
        '<button data-cbsid="BKS017-B37" type="button" class="bd-btn" data-act="billno"' + dataKey(item) + '>No, pick an account</button>'
      );
    }
    Object.assign(ctx, { whichAccountBox, whichBillBox });
  }
  /* ---- W-116 (5 Dec 2026, Athi: "make it as a flow"): the open Bank line asks ONE question at a time -------------------------------------------------------------------------------
   * Presentation and flow only: every answer is the same data-act press the boxes made before (kind · useacct · addown · addparty · meant · change), every choice and its words come from
   * CBBankEntry.whatIsThis (through ctx.kindList), the one entry sentence is entryNote, the meaning line of a choice is CBBankWords.meaning. The whole-statement Add stays the ONE write: no step adds a line. */
  var CARDS_SHOWN = 4; /* the guess and the next most likely answers; the rest wait under "Something else…" */
  var ELSE_SHOWN = 3; /* "Something else…" lists this many answers, ranked, park in Suspense always among them; the rest and the party and account boxes wait one more step ("Name it yourself…") */
  var STEP_NAMES = ['What was it', 'Details', 'Add'];
  /** what each answer of "What was it?" MEANS, one line under its words, keyed by the engine's own answer id (bank-entry.whatIsThis); e2e/bank-answer-flow.test.cjs fails when the engine lists an id this table lacks */
  var MEANS = {
    transfer: 'Not income or a cost: money moved between your own accounts',
    card_settlement: 'Card or EFTPOS sales paid into the bank',
    cash: 'Cash you took out, or paid in',
    tax_payment: 'Money paid to the tax office',
    park: 'Held in Suspense until you know; the month cannot be signed off with it',
    loan_taken: 'Money you borrowed and must pay back',
    loan_repaid: 'A payment on a loan you owe',
    drawings: 'Money you took out for yourself',
    owner_capital: 'Money you put into the business',
    equipment: 'Something you bought to keep and use',
    expense: 'A cost of running the business',
    other_income: 'Money in that is not a sale',
    sales_return: 'A refund of a sale: the sale and its tax both go down, nothing is booked as a cost'
  };
  /** what each action on the line DOES, one sentence, keyed by the host's action id (ask · add · note); the books effect is always said */
  var ACTION_MEANS = {
    ask: 'Asks them by chit (date, amount and reference only); nothing is booked until they answer',
    add: 'Opens the entry for you to check; nothing is booked until you press Add',
    note: 'Kept with the line; nothing is booked'
  };
  var ADD_BELOW = 'It is ready. Press the Add button below to put it in your books.';
  /** a sentence through tx() when the page has it (the English is the key) */
  function inWords(words) {
    return words && typeof root.tx === 'function' ? root.tx(words) : words || '';
  }
  /** the three steps, the one the line is at marked */
  function flowSteps(ctx, at) {
    return '<div class="bd-flow-steps">' + STEP_NAMES.map(function (name, index) {
      return '<span class="bd-flow-step' + (index + 1 === at ? ' bd-on' : index + 1 < at ? ' bd-did' : '') + '">' + (index + 1) + ' · ' + ctx.escapeHtml(name) + '</span>';
    }).join('') + '</div>';
  }
  /** the head of step 1 (mock 06): the amount large, then one small line: which way, the day, the bank's words; the question itself is just "What was it?" */
  function flowHead(ctx, item) {
    var line = item.line, out = line.debit_minor > 0;
    return '<div class="bd-flow-head"><b class="bd-bigamt" data-testid="bd-bigamt">' + ctx.escapeHtml(ctx.amountText(out ? line.debit_minor : line.credit_minor)) + '</b><small data-testid="bd-flow-line">' + ctx.escapeHtml((out ? 'went out' : 'came in') + ' · ' + preview.dateText(line.date) + ' · ' + (line.narration || 'the bank')) + '</small></div>';
  }
  /** an answer as a card: its words, what it means, and the engine's own caution when it has one; the guess carries its badge */
  function flowCard(ctx, choice, key, guess) {
    var escapeHtml = ctx.escapeHtml, meaning = inWords(MEANS[choice.id]);
    return '<button data-cbsid="BKS017-B44" type="button" class="bd-pick' + (guess ? ' bd-guess' : '') + '" data-testid="bd-pick-' + escapeHtml(choice.id) + '" data-act="' + (ctx.choiceNeedsPick(choice) ? 'flowpick' : 'kind') + '" data-key="' + key + '"' + ctx.kindAttrs(choice) + '>' +
      '<b>' + escapeHtml(choice.words) + '</b>' + (guess ? ' <em>our guess</em>' : '') + (meaning ? '<small>' + escapeHtml(meaning) + '</small>' : '') + (choice.note ? '<small>' + escapeHtml(choice.note) + '</small>' : '') + '</button>';
  }
  /** the answers of "What was it?" split: the cards of step 1 (the guess first, four at most; FW2-01a: five when the list holds the cost card) and the rest, park in Suspense last */
  function splitChoices(list) {
    var shown = [], rest = [], cards = CARDS_SHOWN + (list.some(function (choice) { return choice.id === 'expense'; }) ? 1 : 0);
    list.forEach(function (choice) { (shown.length < cards && choice.id !== 'park' ? shown : rest).push(choice); });
    return { shown: shown, rest: rest };
  }
  /** the answers behind "Something else…": the ranked few (park in Suspense always among them) and the ones left for "Name it yourself…" */
  function elseSplit(list) {
    var rest = splitChoices(list).rest, parked = rest.filter(function (choice) { return choice.id === 'park'; }), others = rest.filter(function (choice) { return choice.id !== 'park'; }), room = ELSE_SHOWN - parked.length;
    return { shown: others.slice(0, room).concat(parked), left: others.slice(room) };
  }
  /** step 1: the question, the cards (the guess first, four at most) and ONE "Something else…" (the line's other actions and the rare answers are the next step) */
  function flowStepOne(ctx, item, list, state) {
    var key = ctx.escapeHtml(item.key), said = ctx.guessKind(item);
    var cards = splitChoices(list).shown.map(function (choice) { return flowCard(ctx, choice, key, choice.id === said); }).join('');
    return '<div class="bd-flow" data-testid="bd-flow" data-step="1">' + flowSteps(ctx, 1) + flowHead(ctx, item) + '<p class="bd-flow-q">What was it?</p><p class="bd-flow-sub">' + ctx.escapeHtml((preview.looksLike(item) ? preview.looksLike(item) + ' ' : '') + (said ? 'Pick one. Our guess is first: your bank line says "' + item.what.word + '".' : (item.needs === 'which_invoice' && (item.partyName || (item.party && item.party.name)) ? 'Pick the invoice this paid, then what it was.' : 'Pick one. Nothing is chosen for you.'))) + '</p>' +
      (item.needs === 'which_invoice' ? '<div class="bd-flow-ask" data-testid="bd-flow-invoice">' + ctx.invoiceBox(item, true) + '</div>' : '') + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item) + '<div class="bd-picks">' + cards + '</div><div class="bd-flow-else">' +
      '<button data-cbsid="BKS017-B45" type="button" class="bd-btn bd-link" data-act="flowmore" data-key="' + key + '" aria-expanded="false">Something else…</button></div></div>';
  }
  /** one action of the line (Ask the party · Add missing · Note) as a card that says what it does to the books; the host runs it (cfg.lineAct), the same function its old row button ran */
  function flowAction(ctx, one, key) {
    var meaning = inWords(ACTION_MEANS[one.id]);
    return '<button data-cbsid="BKS017-B50" type="button" class="bd-pick" data-testid="' + ctx.escapeHtml(one.tid || 'bd-line-' + one.id) + '" data-act="lineact" data-id="' + ctx.escapeHtml(one.id) + '" data-key="' + key + '"' + (one.why ? ' disabled aria-disabled="true" title="' + ctx.escapeHtml(one.why) + '"' : '') + '>' +
      '<b>' + ctx.escapeHtml(one.label) + '</b>' + (meaning ? '<small>' + ctx.escapeHtml(meaning) + '</small>' : '') + (one.why ? '<small>' + ctx.escapeHtml(one.why) + '</small>' : '') + '</button>';
  }
  /** "Something else…": a short ranked list (three answers, park in Suspense always one of them), the line's own actions, and ONE link to name the party or account yourself */
  function flowStepElse(ctx, item, list, state) {
    var key = ctx.escapeHtml(item.key);
    var cards = elseSplit(list).shown.map(function (choice) { return flowCard(ctx, choice, key, false); }).join('');
    var actions = (ctx.cfg.lineActions ? ctx.cfg.lineActions(item.key) : []).map(function (one) { return flowAction(ctx, one, key); }).join('');
    return '<div class="bd-flow" data-testid="bd-flow" data-step="1" data-else="1">' + flowSteps(ctx, 1) + '<p class="bd-flow-q">Something else?</p><p class="bd-flow-sub">Pick the closest answer, or do something else with this line.</p>' + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item) +
      '<div class="bd-picks">' + cards + actions + '</div><div class="bd-flow-else">' +
      '<button data-cbsid="BKS017-B51" type="button" class="bd-btn bd-link" data-act="flowown" data-key="' + key + '">Name the party or account yourself…</button>' +
      '<button data-cbsid="BKS017-B47" type="button" class="bd-btn bd-link" data-act="flowmore" data-key="' + key + '">Back</button></div></div>';
  }
  /** the last resort, one more step behind "Something else…": the answers left over, the party box, the account box and the tax-invoice box the old open row stacked at once */
  function flowStepOwn(ctx, item, list) {
    var key = ctx.escapeHtml(item.key), left = elseSplit(list).left;
    return '<div class="bd-flow" data-testid="bd-flow" data-step="1" data-own="1">' + flowSteps(ctx, 1) + '<p class="bd-flow-q">Say who or what it was</p>' + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item) +
      (left.length ? '<div class="bd-picks">' + left.map(function (choice) { return flowCard(ctx, choice, key, false); }).join('') + '</div>' : '') + ctx.partyBox(item) + ctx.accountBox(item) + ctx.invoiceBox(item) +
      '<div class="bd-flow-else"><button data-cbsid="BKS017-B47" type="button" class="bd-btn bd-link" data-act="flowown" data-key="' + key + '">Back</button></div></div>';
  }
  /** step 2: ONE box, the account this answer names (only an answer with several accounts to choose from comes here); a transfer may add an own account */
  function flowStepTwo(ctx, item, choice, state) {
    if (choice.id === 'sales_return') return flowRefund(ctx, item, choice, state);
    var key = ctx.escapeHtml(item.key), id = ctx.escapeHtml(choice.id), more = state.more;
    var options = ctx.optionsOf(choice.accounts, function (entry) { return entry.role || entry.code; }, function (entry) { return entry.name; }).replace('>Choose<', '>Choose the account<');
    var kinds = ctx.chartOf().taxKinds, hint = ctx.suggestionOf ? ctx.suggestionOf(item) : null, hinted = hint && kinds.some(function (one) { return one.id === hint.kind; }) ? hint : null; /* FW3-01 (f): the pack's own suggestion (the one taxKindBox shows), pre-selected with its reason; what the owner already picked stays picked */
    var taxPick = state.tax || (hinted && hinted.kind) || '';
    var taxes = choice.id === 'expense' && kinds.length ? '<div class="bd-flow-field"><span class="bd-ask">' + ctx.escapeHtml(ctx.taxWordOf() + ' kind') + '</span> ' + (hinted && !state.tax ? '<span class="bd-why" data-testid="bd-tax-suggest">' + ctx.escapeHtml('Suggested: ' + hinted.why + ' Check it.') + '</span> ' : '') + '<select data-cbsid="BKS017-S06" class="bd-inp" aria-label="Tax kind" data-act="taxkind" data-key="' + key + '">' + ctx.optionsOf(kinds, function (one) { return one.id; }, function (one) { return one.name; }, taxPick) + '</select></div>' : ''; /* FW2-01a: a cost asks its tax kind beside the account, never assumed (the same select the account box draws) */
    var own = choice.id === 'transfer' && ctx.cfg.addOwn ? '<button data-cbsid="BKS017-B48" type="button" class="bd-btn bd-link" data-act="flowmore" data-key="' + key + '" aria-expanded="' + more + '">+ add an account</button>' + (more ? '<span class="bd-flow-own">' + ctx.addOwnBox(key) + '</span>' : '') : '';
    return '<div class="bd-flow" data-testid="bd-flow" data-step="2">' + flowSteps(ctx, 2) + '<p class="bd-flow-q">' + ctx.escapeHtml(choice.words) + ': which account?</p>' + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item) +
      '<div class="bd-flow-field"><span class="bd-ask">Account</span> <select data-cbsid="BKS017-S14" class="bd-inp" aria-label="' + ctx.escapeHtml('Account for: ' + choice.words) + '" data-act="kindacct-' + id + '" data-key="' + key + '">' + options + '</select>' + own + '</div>' + taxes +
      '<div class="bd-flow-go"><button data-cbsid="BKS017-B46" type="button" class="bd-btn bd-go" data-act="kind" data-key="' + key + '" data-kind="' + id + '" data-pick="1">Next</button> <button data-cbsid="BKS017-B47" type="button" class="bd-btn bd-link" data-act="flowback" data-key="' + key + '">Back</button></div></div>';
  }
  /** FIN-new-2: a refund asks which customer, then (one more box) which PAID sale it reverses; no sale is allowed, the books then say the sale was not checked. The tax is the books' and the engine's, never worked here. */
  function flowRefund(ctx, item, choice, state) {
    var key = ctx.escapeHtml(item.key), escaped = ctx.escapeHtml, controller = ctx.cfg.controller(), customers = controller.customers(), head = flowSteps(ctx, 2) + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item);
    var back = '<button data-cbsid="BKS017-B47" type="button" class="bd-btn bd-link" data-act="flowback" data-key="' + key + '">Back</button>';
    if (!state.refundCust) {
      var customerOptions = customers.map(function (one) { return '<option value="' + escaped(one.id) + '">' + escaped(one.name) + '</option>'; }).join('');
      return '<div class="bd-flow" data-testid="bd-flow" data-step="2">' + head + '<p class="bd-flow-q">Which customer was paid back?</p>' +
        '<div class="bd-flow-field"><select data-cbsid="BKS017-S14" class="bd-inp" aria-label="Customer paid back" data-act="refundcust" data-key="' + key + '"><option value="">Choose the customer</option>' + customerOptions + '</select></div>' +
        '<div class="bd-flow-go"><button data-cbsid="BKS017-B46" type="button" class="bd-btn bd-go" data-act="refundcust" data-key="' + key + '">Next</button> ' + back + '</div></div>';
    }
    var sales = controller.salesOf(state.refundCust).map(function (one) { return '<option value="' + escaped(one.ref) + '"' + (one.kind ? '' : ' disabled') + '>' + escaped((one.bill_no || 'Sale') + ' · ' + ctx.amountText(one.amount_minor) + (one.kind ? ' · up to ' + ctx.amountText(one.refundable_minor) + ' refundable' : ' · its tax cannot be read')) + '</option>'; }).join('');
    return '<div class="bd-flow" data-testid="bd-flow" data-step="2">' + head + '<p class="bd-flow-q">Which sale is this paid back for?</p><p class="bd-flow-sub">The books give back exactly the tax this sale collected, so the sale is needed.</p>' +
      '<div class="bd-flow-field"><select data-cbsid="BKS017-S14" class="bd-inp" aria-label="Sale paid back" data-act="refundsale" data-key="' + key + '"><option value="">Choose the sale</option>' + sales + '</select></div>' +
      '<div class="bd-flow-go"><button data-cbsid="BKS017-B46" type="button" class="bd-btn bd-go" data-act="refunduse" data-key="' + key + '">Next</button> ' + back + '</div></div>';
  }
  /** ACC-518: under a ready line, the one sentence: the host's blocker (cfg.addBlocker → { words, html }, the SAME words the Add button and the summary say) with its button, else the pointer to the Add button; a held Add is never called ready */
  function blockedOrBelow(ctx) {
    var held = ctx.cfg.addBlocker ? ctx.cfg.addBlocker() : null;
    if (!held) return '<p class="bd-flow-sub">' + ctx.escapeHtml((ctx.cfg.addBelow && ctx.cfg.addBelow()) || inWords(ADD_BELOW)) + '</p>'; /* ACC-447: the host says what its own Add does (a proposing adviser: it goes to the owner), else the one sentence */
    return '<p class="bd-flow-sub" data-testid="bd-flow-blocked">' + ctx.escapeHtml(held.words) + '</p>' + (held.html || '');
  }
  /** step 3: what the answer does to the books, in the entry's own sentence; the Add button is the sheet's (one write for the whole statement) */
  function flowStepThree(ctx, item) {
    var held = ctx.lineHeld(item), asked = item.needs ? ctx.askedBox(item) : ''; /* ONE state: a held line (a rated line's supplier number) shows its ask here and is never called ready */
    var below = asked ? '<div class="bd-flow-ask" data-testid="bd-flow-ask">' + asked + '</div>' : item.needs ? '<p class="bd-flow-sub" data-testid="bd-flow-needs">' + ctx.escapeHtml(((preview && preview.NEEDS_WORDS) || {})[item.needs] || 'One more answer is needed.') + '</p>' : blockedOrBelow(ctx);
    return '<div class="bd-flow" data-testid="bd-flow" data-step="3">' + flowSteps(ctx, 3) + '<p class="bd-flow-q">' + (held ? 'One more answer' : 'Ready to add') + '</p><p class="bd-flow-effect" data-testid="bd-flow-effect">' + ctx.entryNote(item) + '</p>' + ctx.placeNote(item) +
      below + ctx.sayBox(item) +
      '<button data-cbsid="BKS017-B49" type="button" class="bd-btn bd-link" data-act="change" data-testid="bd-change-answer" data-key="' + ctx.escapeHtml(item.key) + '">Change answer</button></div>';
  }
  /** the step before an answer is picked: step 1, "Something else…", or the last resort behind it */
  function flowStepBefore(ctx, item, list, state) {
    if (!state.more) return flowStepOne(ctx, item, list, state);
    return state.own ? flowStepOwn(ctx, item, list) : flowStepElse(ctx, item, list, state);
  }
  /** the flow of the open lines: where each line is (screen state only, never an answer), the step to draw, the objective, and which presses keep the line open */
  function addFlow(ctx) {
    var flow = (ctx.flow = {});
    function stateOf(key) { return flow[key] || (flow[key] = { kind: '', more: false, own: false, seen: false, done: false }); }
    function choicesOf(item, result) {
      var listed = result ? null : ctx.listedKinds(item), list = listed ? ctx.kindList(item, listed) : null;
      return list && list.length ? list : null;
    }
    /** the step the open line is at, or '' when the old boxes draw it (a line with a specific ask, a posted line) */
    function flowHtml(item, result) {
      var state = stateOf(item.key), list = choicesOf(item, result);
      if (!list) return state.seen && state.done && !result && item.entry ? flowStepThree(ctx, item) : '';
      state.seen = true;
      state.done = false;
      var picked = state.kind ? list.filter(function (choice) { return choice.id === state.kind; })[0] : null;
      if (!picked) state.kind = '';
      return picked ? flowStepTwo(ctx, item, picked, state) : flowStepBefore(ctx, item, list, state);
    }
    /** the objective, said once above the lines: what the person is doing and how far they are */
    function objectiveHtml(items, results) {
      var waiting = items.filter(function (item) { return ctx.needsAnswer(item, results); }).length;
      if (!waiting) return '';
      return '<div class="bd-objective" data-testid="bd-objective"><b>Tell us what each line was — ' + waiting + ' left</b><progress max="' + items.length + '" value="' + (items.length - waiting) + '"></progress><span>' + (items.length - waiting) + ' of ' + items.length + ' done</span></div>';
    }
    /** a press that answers a line the flow drew keeps that line open (step 3, or the refusal's words) instead of jumping to the next one */
    function flowKeeps(action, key, said) {
      var state = flow[key];
      if (!state || !state.seen || !/^(kind|useacct|change|refunduse)$/.test(action)) return false;
      if (action === 'change' || (said && said.ok === false)) Object.assign(state, action === 'change' ? { done: false, kind: '' } : {});
      else Object.assign(state, { done: true, kind: '', more: false, own: false });
      return true;
    }
    /** does the flow draw this open line? (the host then leaves Ask · Add missing · Note to the flow instead of drawing them as row buttons) */
    function flowDraws(item, result) {
      var state = stateOf(item.key);
      return !!choicesOf(item, result) || !!(state.seen && state.done && !result && item.entry);
    }
    Object.assign(ctx, { flowDraws: flowDraws, flowHtml: flowHtml, objectiveHtml: objectiveHtml, flowKeeps: flowKeeps, flowState: stateOf, flowHead: function (item) { return flowHead(ctx, item); } });
  }
  /** the line still sits as the engine proposed it: nothing added, asked, closed or moved, and the engine said it is sure */
  function standsAsProposed(item, result) {
    if (!item || result || item.sure !== true || item.state !== 'proposed' || !item.ready) return false;
    return !item.needs && !item.closed && !item.moveTo && !(item.blockers && item.blockers.length);
  }
  /** the engine matched the document to a party by id (ACC-483): a customer off the network has no party card, so the match is the key, not a name */
  function namesAParty(item) {
    return item.event.party !== undefined && item.event.party !== null;
  }
  /** the party's name for the sentence: the party card's, else the name the party list gave for the matched id, else '' (the words then say "your customer") */
  function partyLabel(item) {
    return (item.party && item.party.name) || item.partyName || '';
  }
  /** one payment, one open document, nothing left on account, a party matched: the carried shape of a settled-in-full line */
  function settlesOneDocument(item) {
    var type = item.event && item.event.type;
    if (type !== 'payment_received' && type !== 'payment_made') return false;
    return !!item.against && item.against.length === 1 && !item.onAccount && !item.split && namesAParty(item);
  }
  /** the sure match of a controller item, or null: only the engine's flag opens it, every other check keeps a stale or half-answered line out */
  function sureOf(item, result) {
    if (!standsAsProposed(item, result) || !settlesOneDocument(item)) return null;
    var moneyIn = item.event.type === 'payment_received',
      line = item.line || {},
      figure = moneyIn ? +line.credit_minor : +line.debit_minor,
      document = item.against[0];
    if (!(figure > 0) || document.amount_minor !== figure) return null;
    return { key: item.key, party: partyLabel(item), document: document.bill_no || document.against_ref, amount_minor: figure, money_in: moneyIn };
  }
  /** what pressing does to the books, before it is pressed: the figure, the party, the document it settles, and which two balances move */
  function sureWords(sure, amountText) {
    var amount = amountText(sure.amount_minor),
      who = sure.party || (sure.money_in ? 'your customer' : 'your supplier');
    return sure.money_in
      ? 'Adds ' + amount + ' received from ' + who + ', settling invoice ' + sure.document + '. Your bank goes up and what ' + who + ' owes you goes down.'
      : 'Adds ' + amount + ' paid to ' + who + ', settling bill ' + sure.document + '. Your bank goes down and what you owe ' + who + ' goes down.';
  }
  /** ACC-461: the sentence and the one button under a line whose guess is sure; '' for any other line, and on a page whose host has no quick add (cfg.guessAdd) */
  function addSure(ctx) {
    ctx.sureBox = function (item, result) {
      var sure = ctx.cfg.guessAdd ? sureOf(item, result) : null;
      if (!sure) return '';
      return '<span class="bd-ask" data-testid="bd-sure-words">' + ctx.escapeHtml(sureWords(sure, ctx.amountText)) + '</span> ' +
        '<button data-cbsid="BKS017-B52" type="button" class="bd-btn bd-go" data-act="guessadd" data-testid="bd-sure-add"' + ctx.dataKey(item) + '>Add as guessed</button> ';
    };
  }
  /** put every question painter on the one shared `ctx` (the order matters: each builder reads what the ones before it put there) */
  function build(ctx) {
    addQuestions(ctx);
    addFeeAndBasis(ctx);
    addLoanAsks(ctx);
    addReceiptAsks(ctx);
    addAsks(ctx);
    addSupplierAsk(ctx);
    addNextAsk(ctx);
    addPartyAsks(ctx);
    addFlow(ctx);
    addSure(ctx);
  }

  root.CBBankPreviewUIAsks = { build: build, MEANS: MEANS, sureOf: sureOf, sureWords: sureWords, addSure: addSure, addReceiptAsks: addReceiptAsks };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPreviewUIAsks;
})(typeof globalThis !== 'undefined' ? globalThis : this);
