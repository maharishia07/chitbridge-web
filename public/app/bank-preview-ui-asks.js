/* bank-preview-ui-asks.js — the QUESTIONS a held-back statement line asks, for bank-preview-ui-parts.js: each landing on the one shared `ctx`.
 * OWNS      the pair-with-a-books-entry, tax invoice and tick questions · the card fee's tax and the GST basis question · the loan and interest questions · the returned-cheque receipt question · the tax kind and tax-office questions ·
 *           askedBox (the ONE question a line asks next, chosen by what it needs) · the two questions a payment to a party asks (which account, which open bill). It paints what the controller carries; it works out no money and no tax.
 * CALLED BY public/app/bank-preview-ui-parts.js (build(ctx) → CBBankPreviewUIAsks.build(ctx), at the place its own builders stood); loaded BEFORE it by public/accounts.html and public/bank-demo.html, after app/bank-preview.js
 * FLOW      build(ctx) → each add* function puts its painters on ctx (nearBox · invoiceQuestion · tickBox · feeTaxQuestion · interestBox · receiptBox · taxKindBox · liabilityBox · askedBox · whichAccountBox …)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS017
 * OWNER     cb-finance
 * RISK      money
 * CONTROLS  the BKS017 codes written in this file are the ones listed in bank-preview-ui.js's header: the elements did not change, only the file they are drawn in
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
      var entries = (item.near || [])
        .map(function (one) {
          return '<button data-cbsid="BKS017-B12" type="button" class="bd-btn" data-act="pair"' + dataKey(item) + ' data-id="' + escapeHtml(one.id) + '">Same payment: ' + escapeHtml(preview.dateText(one.date)) + ' ' + escapeHtml(one.narration) + ' ' + escapeHtml(one.entry_no || '') + ' (' + one.gap_days + ' days apart)</button>';
        })
        .join(' ');
      return '<span class="bd-ask">May already be in your books. Is it one of these?</span> ' + entries + ' <button data-cbsid="BKS017-B13" type="button" class="bd-btn" data-act="notmatch"' + dataKey(item) + '>No, it is new</button>';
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
    /** Which invoice did they pay? (laneBankAnswers): a customer receipt the engine could not pre-select (several open invoices) lists the named customer's open invoices, oldest due first, none picked; a pick changes the proposal only: nothing posts, the Add press and the tick still decide */
    function invoiceBox(item) {
      var bills = item.openBills || [], picked = item.against && item.against[0] && item.against[0].against_ref;
      if (!bills.length || !item.event || item.event.type !== 'payment_received' || item.against) return '';
      return '<span class="bd-ask">' + CBBankWords.say('whichInvoice') + '</span> <select data-cbsid="BKS017-S13" class="bd-inp" data-testid="bd-invoice-pick" aria-label="' + CBBankWords.say('whichInvoice') + '" data-act="invoicefield" data-key="' + escapeHtml(item.key) + '"><option value="">Choose an invoice</option>' +
        bills.map(function (one) { return '<option value="' + escapeHtml(one.ref) + '"' + (picked === one.ref ? ' selected' : '') + '>' + escapeHtml((one.bill_no || one.ref) + ' · ' + (one.due_date || one.date || '') + ' · ' + ctx.amountText({ amount_minor: one.open_minor, currency: (item.line && item.line.currency) || cfg.currency }) + ' left') + '</option>'; }).join('') + '</select> ' +
        '<button data-cbsid="BKS017-B42" type="button" class="bd-btn" data-act="invoicepick"' + dataKey(item) + '>Use this invoice</button>';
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
    if (ctx.cfg.only && ctx.cfg.only()) return ctx.basisQuestion();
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
    /** the one question a held-back line asks next: the ones this file draws here, else the ones the other parts of the screen draw */
    function askedBox(item) {
      if (item.needs === 'may_be_in_books') return nearBox(item);
      if (item.needs === 'gst_basis' && item.tillAsked) return cardSalesAsk(ctx, item); /* W-58: the till question is drawn here, FIRST; the basis box follows only after No */
      if (item.needs === 'gst_basis') return basisWait(ctx); /* W-11 */
      if (item.needs === 'tax_invoice') return invoiceQuestion(item);
      if (item.needs === 'which_liability') return ctx.liabilityBox(item);
      if (needsAny(item, ['needs_tick', 'balance_break'])) return tickBox(item);
      if (item.needs === 'tax_kind') return ctx.taxKindBox(item);
      return askedElsewhereBox(item);
    }
    /** the questions drawn by the account, fee, interest and receipt parts of the screen (through the shared `ctx`) */
    function askedElsewhereBox(item) {
      if (needsAny(item, ['supplier_gstin', 'tax_heads'])) return ctx.supplierBox(item); /* FIN-new-1 */
      if (item.needs === 'fee_tax') return ctx.feeTaxQuestion(item);
      if (item.needs === 'which_account') return ctx.whichAccountBox(item);
      if (needsAny(item, ['interest', 'interest_too_big', 'which_loan'])) return ctx.interestBox(item);
      if (item.needs === 'which_receipt') return ctx.receiptBox(item);
      return '';
    }
    ctx.askedBox = askedBox;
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
  }

  root.CBBankPreviewUIAsks = { build: build };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPreviewUIAsks;
})(typeof globalThis !== 'undefined' ? globalThis : this);
