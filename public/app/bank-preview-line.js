/* bank-preview-line.js — BANK STATEMENT → BOOKS: the words and the shape of ONE statement line for public/app/bank-preview.js.
 * OWNS      the state and blocker words a line shows (STATE_WORDS · NEEDS_WORDS · ASKED), the amount and date as text (moneyText · dateText · minorOf) and lineOf — the statement line joined to
 *           what the engine said about it (its entry, its state, the blocker a person answers next, the month lock), ready to paint and to post · supplierAnswer (FIN-new-1: a purchase line's supplier number answered, the books split the tax). It computes no money: every figure is carried.
 * CALLED BY public/app/bank-preview.js (the one controller; node: required when the global is absent) · e2e/bank-preview.test.cjs through it. Loaded BEFORE bank-preview.js by public/accounts.html and public/bank-demo.html.
 * FLOW      the engine's projected line + the parsed statement line + the proposal → lineOf → one item the page paints (bank-preview-ui.js) and posts (the injected adapter)
 * FIN-new-2 (5 Dec 2026): refundMethods — money paid back to a customer (a sales return): the customers it may name, their PAID sales (read once), the answer, and the sale kept in billPick for the post (against_ref)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * Split out of bank-preview.js (shrink W2, 2026-11-17): behaviour unchanged, the same functions.
 */
(function (root) {
  'use strict';
  var BankWords = root.CBBankWords || (typeof require === 'function' ? require('./bank-words.js') : null); /* loaded first: app/bank-words.js — the Bank page's repeated sentences */
  var STATE_WORDS = { in_books: 'In your books', proposed: 'Ready to add', check: 'Needs you', needs_you: 'Needs you', posted: 'Added', failed: 'Not added', closed: 'Month closed' };
  /** why a proposed line is held back, in the words the line shows (B5-01/02/03: a held-back line says so ON the line, never a silent "Ready") */
  var NEEDS_WORDS = {
    gst_basis: 'Tax basis needed',
    held_bill: 'On hold',
    tax_invoice: 'Tax invoice needed',
    fee_tax: 'Tax on the fee needed',
    needs_tick: 'Needs your tick',
    rule_check: 'Your rule does not fully fit this line',
    may_be_in_books: 'May already be in your books',
    unbalanced: 'Entry does not balance',
    refused: 'The books refused this entry',
    bank_leg_mismatch: "Entry does not match the bank line's amount",
    tax_kind: 'Tax needed',
    supplier_gstin: "Supplier's tax number needed",
    tax_heads: 'Waiting for the books to split the tax',
    closed_month: 'Month closed',
    not_here: 'Not added from a bank line yet: record it in Books, then load the statement again',
    balance_break: 'Balance does not follow',
    which_liability: 'Which tax is this?',
    which_account: BankWords.say('whichAccount'),
    interest: 'Interest needed',
    which_loan: 'Which loan?',
    no_loan: 'No loan in your books to pay: add the loan in Books first, then load the statement again',
    which_receipt: BankWords.say('whichReceiptReturned'),
    place_of_supply: 'Which state is the sale in?',
    which_invoice: BankWords.say('whichInvoice'),
    interest_too_big: 'Interest is more than the payment',
    no_currency: 'Statement currency not known',
    no_entry: 'Needs you'
  };
  /** the blockers a person answers on the line, in the order they are asked (is it new at all? then the tax, then the tick); every other blocker is only shown */
  var ASKED_ = ['held_bill', 'may_be_in_books', 'tax_kind', 'place_of_supply', 'supplier_gstin', 'tax_heads', 'gst_basis', 'fee_tax', 'tax_invoice', 'which_liability', 'which_account', 'which_receipt', 'which_invoice', 'which_loan', 'interest', 'needs_tick', 'balance_break'];
  /** the plain sentence the ENGINE gives a blocker (bank-project BLOCKER_WORDS, the one register); '' when this engine copy has none, so the short label shows alone and no sentence is written here */
  function sentenceOf(code) {
    var words = root.CBBankProject && root.CBBankProject.BLOCKER_WORDS;
    return (words && words[code]) || '';
  }
  /** the one money unit: the page's CBMoney, or in node the same file the page loads (never a second copy) */
  function moneyUnit() { return root.CBMoney || require('../engine/money.js'); }
  var MAX_FILE_BYTES = 2 * 1024 * 1024;
  var MATCH_WINDOW_DAYS = 3;

  /** the minor amount of a money value { amount_minor } (or of a bare minor number); 0 when there is none */
  function minorOf(money) {
    if (money && typeof money === 'object') return +money.amount_minor || 0;
    return +money || 0;
  }
  /** the page's CBUiMoney, or in node the same file the page loads (never a second copy) */
  function uiMoney() { return root.CBUiMoney || require('./ui-money.js'); }
  /** a carried amount as text in its own currency: "AUD 2,200.00"; the digits and the grouping come from CBUiMoney.groupedText, never a fixed 2 */
  function moneyText(money, currency) {
    var minor = minorOf(money), code = (money && money.currency) || currency;
    return (code ? code + ' ' : '') + uiMoney().groupedText(minor, code);
  }
  /** the house day from 'YYYY-MM-DD': 05 Nov 2026 in a sentence, 'short' 05 Nov 26 in a list; '' when there is no date. Anything but 'short' is the sentence form (String.replace hands a number here) */
  function dateText(iso, form) {
    var day = /^\d{4}-\d{2}-\d{2}/.exec(iso || '');
    if (!day) return '';
    return typeof root.shopDay === 'function' ? root.shopDay(day[0], form === 'short' ? 'short' : 'full') : day[0];
  }

  /** a line's standing: its state, the words for it and whether it may be posted; a locked month holds a line the books do not have yet (never one already in them) */
  function standingOf_(projected, closed) {
    if (closed) return { state: 'closed', why: closed.words, ready: false };
    return { state: projected.state, why: projected.why || '', ready: !!projected.ready };
  }
  /** the new-party proposal (with its did-you-mean) that names this statement line, or null */
  function partyProposalFor_(toCreate, lineIndex) {
    return (
      toCreate.filter(function (proposal) {
        return proposal.lines.indexOf(lineIndex) >= 0;
      })[0] || null
    );
  }
  /** the one blocker the person answers next, by the order they are asked; null when none of them is held */
  function askedNeedOf_(blockers) {
    return (
      ASKED_.filter(function (code) {
        return blockers.indexOf(code) >= 0;
      })[0] || null
    );
  }
  /** a line in a closed month is held on the PROPOSAL (the one `needs` code the engine already turns into a blocker), so the engine's own totals, counts and closing balance leave it out: the popup's money is what will post, never the lines the lock refuses (unless the owner chose the next open month for it) */
  function lockHold(proposal, line, opts, preview) {
    var locked = proposal && opts.lockedMonth ? opts.lockedMonth(line.date) : null;
    if (!locked || (locked.next && preview.moved && preview.moved[locked.key])) return proposal;
    return Object.assign({}, proposal, { needs: 'closed_month' });
  }
  /** BB-P1-3: the bill the owner said yes to ("same amount as an open bill, use it?") is the bill this payment settles */
  function withBillPick(proposal, pick, currency) {
    var type = pick && proposal && proposal.event && proposal.event.type;
    if (type === 'payment_made') return Object.assign({}, proposal, { against: [pick] });
    if (type !== 'payment_received') return proposal;
    var paid = Math.min(+pick.amount_minor || 0, +proposal.amount_minor || 0); /* a receipt settles the invoice up to what is open; the rest stays on the customer's account (the existing excess acknowledge), never auto-split */
    return Object.assign({}, proposal, { against: [{ against_ref: pick.against_ref, bill_no: pick.bill_no || null, amount_minor: paid }], on_account_minor: Math.max(0, moneyUnit().diffMinor(+proposal.amount_minor || 0, paid, currency)) });
  }
  /** bank P1: a guess made from a past answer carries that answer's word on the tax invoice (rule.tax_invoice): when the line waits only for that word and the owner has not said it, the same line is read again with the rule's word, so the rule's whole answer (ledger, tax kind, invoice) lands once; the engine stays the one calculation */
  function withRuleInvoice(proposal, recon, line, suggestOpts, said) {
    if (said || !proposal || proposal.needs !== 'tax_invoice' || !proposal.learned_id) return proposal;
    var rule = (suggestOpts.learned || []).filter(function (one) { return one.id === proposal.learned_id; })[0];
    return rule && rule.tax_invoice ? rememberedInvoice(recon.suggest(line, Object.assign({}, suggestOpts, { tax_invoice: rule.tax_invoice }))) : proposal;
  }
  /** 'waits' = ticked with no invoice to hand (the flow's bar): the entry keeps its tax and posts it as not asked, so the return holds the credit until it is confirmed; 'none' would end the credit for good */
  function engineInvoice(said) { return said === 'waits' ? 'held' : said; }
  function waitingInvoice(proposal, said) { return said === 'waits' ? rememberedInvoice(proposal) : proposal; }
  /** FW5-02: the word came from a remembered or guessed rule, not from the owner on THIS purchase: the tax invoice belongs to each purchase, so the line says so and posts it as not asked (cap-bank-post taxKeysOf); the ledger and the tax kind are still the rule's */
  function rememberedInvoice(proposal) {
    return proposal && proposal.tax && proposal.tax.invoice_answer === 'held' ? Object.assign({}, proposal, { tax: Object.assign({}, proposal.tax, { invoice_answer: 'not_asked' }) }) : proposal;
  }
  /** FW3-01: the owner's word on the tax invoice ('held' or 'none') is part of the rule the answer teaches, so the next line of this payee is not asked it again */
  function taughtWith(rule, word) {
    return word && word !== 'waits' ? Object.assign({}, rule, { tax_invoice: word }) : rule; /* 'waits' is about this line only: nothing is taught */
  }
  /** the event types an expense or income answer composes: the only ones whose account and tax kind the answer itself names */
  var BOOKED_BY_ACCOUNT = ['expense', 'other_income'];
  var NOT_AS_ANSWERED = 'Not added: the entry came out with another account or tax kind than you chose. Choose it again.';
  /** the chart's own name (role, else code) of the account an answer said by role or code; what was said when the list does not hold it */
  function namedAccount(items, said) {
    var chosen = items.filter(function (item) { return BOOKED_BY_ACCOUNT.indexOf(item.event) >= 0; })
      .flatMap(function (item) { return item.accounts; })
      .filter(function (one) { return one.role === said || one.code === said; })[0];
    return chosen ? chosen.role || chosen.code : said;
  }
  /** whether an answer names its own account and tax kind: an account on an expense or income answer (a transfer, loan, drawings, tax payment, party or card answer does not) */
  function namesBooking(items, answers) {
    var kind = items.filter(function (item) { return item.id === answers.kind; })[0];
    return !!answers.account && !(kind && BOOKED_BY_ACCOUNT.indexOf(kind.event) < 0);
  }
  /** whether the composed line carries the tax kind the person said (the engine carries it on the tax answer, not on the event) */
  function sameTaxKind(said, made) {
    var composed = (made.tax && made.tax.kind) || (made.event && made.event.tax_kind);
    return !said || !composed || composed === said;
  }
  /** whether the composed line carries the account and tax kind of the answer (the account by role or code) */
  function matchesAnswer(items, answers, made) {
    if (!namesBooking(items, answers)) return true;
    var event = made.event || {};
    if (BOOKED_BY_ACCOUNT.indexOf(event.type) < 0 || (event.class && event.class !== namedAccount(items, answers.account))) return false;
    return sameTaxKind(answers.tax_kind, made);
  }
  /** the refusal words a line shows: the engine's refusal of the answer, else why what it composed is not what was chosen */
  function refusedWhy(preview, ref, proposal) {
    return preview.resolveRefusal[ref] || (proposal && proposal.answer_refused) || null;
  }
  /** FIN-194: what resolve() composed, or the same proposal held with the reason (never ready, nothing taught) when it names another account or tax kind than the person chose */
  function asAnswered(entry, answers, made, suggestOpts) {
    var list = entry.whatIsThis ? entry.whatIsThis(suggestOpts).items : []; /* a host with no list of answers: the account is compared as it was said */
    if (matchesAnswer(list, answers, made)) return made;
    return Object.assign({}, made, { needs: 'which_account', taught: null, answer_refused: NOT_AS_ANSWERED });
  }
  /** BANK-PICK-PARTY-1: money in from a named customer who has open bills settles none of them until the owner says which, or says to keep it on account (never silent, never spread by a guess) */
  function invoiceHold(proposal, type, preview, ref) {
    var asking = type === 'payment_received' && proposal.open_bills && proposal.open_bills.length && !(proposal.against && proposal.against.length);
    return asking && !(preview.keep && preview.keep[ref]) ? 'which_invoice' : null;
  }
  /** the owner said no: an expense is posted as a new one (not_this_bill, noted by the api); a payment asks which account instead */
  function billNo(preview, key, asked) {
    if (asked.via !== 'event') {
      preview.results[key] = { ok: false, why: BankWords.say('whichAccount'), needs: 'which_account', bill: null };
      return;
    }
    preview.notBill[key] = true; /* "no, it is a new expense": the next Add sends not_this_bill and the api posts it, noting it */
    delete preview.results[key];
  }
  /** the owner picked an open invoice for a customer receipt (Which invoice did they pay?): { ok } and the pick kept by line (the row's open figure; the allocation is capped when the proposal is built), or { ok: false, why } */
  /** the bill picked: the line's own list first, else (money out) the books' open row */
  function openBillOf(item, ref, fromBooks) {
    var own = (item.openBills || []).filter(function (bill) { return bill.ref === ref; })[0];
    return own || (fromBooks && fromBooks.ref === ref ? fromBooks : null);
  }
  function pickBill(preview, key, ref, fromBooks) {
    var item = preview.items.filter(function (one) { return one.key === key; })[0],
      out = item && item.line && +item.line.debit_minor, /* money out: the engine carries no bill list for a supplier, so the host gives the books' own open row, and only what the line pays is applied (Dues' rule: part of a bill) */
      row = item && openBillOf(item, ref, out ? fromBooks : null);
    if (!row) return { ok: false, line: true, why: BankWords.say('pickInvoice') };
    preview.billPick[key] = { against_ref: row.ref, bill_no: row.bill_no || null, amount_minor: out ? Math.min(+row.open_minor, out) : row.open_minor };
    return { ok: true };
  }
  /**
   * ONE invoice is settled once across the lines of a statement (the running open, like the card takings): a receipt's allocation that the lines before it already used up is dropped (the receipt stays on account, never a refusal at Add), and the invoices a line still offers are the open figure less what earlier lines used.
   * Money in only; the proposal is returned (a copy when it changes).
   */
  function billsUsed(preview, opts, proposal) {
    if (!proposal || !proposal.event || proposal.event.type !== 'payment_received') return proposal;
    var used = preview.billUsed || (preview.billUsed = {}), open = (opts.suggestOpts && opts.suggestOpts.open_items) || [], out = proposal, acctCurrency = opts.currency;
    (proposal.against || []).forEach(function (one) {
      var row = open.filter(function (item) { return item && item.ref === one.against_ref; })[0];
      if (row && moneyUnit().compareMinor(moneyUnit().addMinor(used[one.against_ref] || 0, one.amount_minor, acctCurrency), row.open_minor, acctCurrency) > 0) out = Object.assign({}, proposal, { against: null, on_account_minor: 0 });
      else used[one.against_ref] = moneyUnit().addMinor(used[one.against_ref] || 0, one.amount_minor, acctCurrency);
    });
    if (!out.open_bills) return out;
    return Object.assign({}, out, { open_bills: out.open_bills.map(function (bill) { return Object.assign({}, bill, { open_minor: moneyUnit().diffMinor(bill.open_minor, used[bill.ref] || 0, acctCurrency) }); }).filter(function (bill) { return bill.open_minor > 0; }) });
  }
  /** W-56: the card takings the books hold are cleared ONCE: a settlement of this statement that the engine settles against the card ledger (a contra from it to the bank) uses its amount; returns the proposal */
  function cardUsed(preview, proposal, currency) {
    var event = proposal && proposal.event;
    if (event && event.type === 'contra' && event.to === 'bank' && proposal.amount_minor > 0 && proposal.what && proposal.what.kind === 'card_settlement') preview.cardUsed = moneyUnit().addMinor(preview.cardUsed || 0, proposal.amount_minor, currency);
    return proposal;
  }
  /** the place of supply the host settles for one line of a state-split pack (opts.place: the person's pick, else the shop's own state tagged assumed); undefined when the host settles none */
  function placeFor(opts, preview, ref) {
    return opts.place ? opts.place(preview.place[ref]) : undefined;
  }
  /** the card takings still open for THIS line: the books' open takings less what the lines before it settled (one entry summing the rest; the engine reads only the sum) */
  function cardSalesLeft(shown, used, currency) {
    if (!Array.isArray(shown) || !used) return shown;
    var open = moneyUnit().sumMinor(shown, currency, function (one) { return Math.max(0, +(one && one.open_minor) || 0); });
    return [{ code: (shown[0] && shown[0].code) || null, open_minor: Math.max(0, moneyUnit().diffMinor(open, used, currency)) }];
  }
  /** what the engine carried about a line besides its entry: the tax record, what made the proposal, the books entries it may already be */
  function carriedOf_(projected) {
    var what = projected.what || null;
    if (what && what.kind === 'transfer' && refusedTransfer_(projected.ref)) what = null; /* a person said this line is not a transfer: its words are not read as one again */
    return { tax: projected.tax || null, basis: projected.basis || null, near: projected.near || [], what: what, ask: projected.ask || null };
  }
  /** did a person answer "It is not a transfer" for this line (bank log, read by cap-bank-store.js) */
  function refusedTransfer_(ref) {
    var kept = (typeof bankStoreState !== 'undefined' && bankStoreState.notTransfer) || [];
    return !!ref && kept.some(function (pair) { return pair.indexOf(ref) >= 0; });
  }

  /** the month lock of one line: a locked month holds a line the books do not have yet (never one already in them). W15-85: the person chose "Post in <next month> instead" for this month:
   *  the line is worked as any other and posts on the first day of the next open month, its own date kept → { moveTo, closed } */
  function lockOf_(projected, statementLine, lockedMonth, moved) {
    var locked = lockedMonth && projected.state !== 'in_books' ? lockedMonth(statementLine.date) : null,
      moveTo = locked && locked.next && moved && moved[locked.key] ? locked : null;
    return { moveTo: moveTo, closed: moveTo ? null : locked };
  }
  /** one carried field of the engine's proposal for the line, null when the line has no proposal or the field is empty */
  function proposalField_(proposal, key) {
    return (proposal && proposal[key]) || null;
  }
  /** what the engine's proposal says about a line: the open invoice or bill it is (bank-recon open_item), a card settlement net of its fee (BB-04: gross · fee · net), the party's open bills
   *  to pick from when no ONE set adds up to the payment (BB-10), the allocation refusal, and the event POST /events takes (the one posting.post composed the entry from) */
  function proposalOf_(proposal) {
    return {
      against: proposalField_(proposal, 'against'),
      split: proposalField_(proposal, 'split'),
      openBills: proposalField_(proposal, 'open_bills'),
      allocateRefusal: proposalField_(proposal, 'allocate_refusal'),
      onAccount: +proposalField_(proposal, 'on_account_minor') || 0,
      sure: !!(proposal && proposal.sure === true), /* ACC-461: the engine's one sure match (open_item); a pick the owner made later never sets it */
      currency: proposalField_(proposal, 'currency') /* the currency the engine worked the line in: the post adapter turns the tax heads to its minor units */,
      event: proposalField_(proposal, 'event'),
      rule: proposalField_(proposal, 'rule') /* FW3-01 (d): the engine's own rule name (open_amount, open_item, a taught rule…): the key a reason's wording is chosen by, never its sentence */,
      source: proposalField_(proposal, 'source') /* the rule's own source (a taught or books-history rule): the reason a Likely line shows */,
      learned_id: proposalField_(proposal, 'learned_id') /* which taught rule filled the line: the bank record names it as posted by that rule */
    };
  }
  /** the statement line (index i) joined to what the engine said about it, ready to paint and to post */
  function lineOf_(projected, statementLine, proposal, lockedMonth, toCreate, moved, keep) {
    var blockers = projected.blockers || [],
      lock = lockOf_(projected, statementLine, lockedMonth, moved),
      named = partyProposalFor_(toCreate, projected.i);
    var item = {
      key: projected.ref,
      ref: projected.ref,
      i: projected.i,
      line: statementLine,
      entry: projected.entry || null,
      needs: askedNeedOf_(blockers),
      blockers: blockers,
      closed: lock.closed,
      moveTo: lock.moveTo,
      party: projected.party ? Object.assign({}, projected.party) : null,
      didYouMean: (named && named.did_you_mean) || [],
      kept: !!(keep && keep[projected.ref]) /* the owner chose to keep this receipt on the customer's account */
    };
    Object.assign(item, proposalOf_(proposal), carriedOf_(projected), standingOf_(projected, lock.closed));
    return item;
  }
  /** FW3-01 (d): an open_amount guess already NAMES the party it proposes (the engine's one open invoice or bill of exactly this amount), so the reason says that and only admits the bank line does not carry the name; '' for any other line */
  function openAmountWhy_(item, partyName) {
    if (!item || item.rule !== 'open_amount' || !partyName) return '';
    var note = ' The bank line does not carry their name, so check it.';
    if (!item.against) return partyName + ' is the likely payer, from an open amount that matches.' + note; /* the invoice is already used by an earlier line of this statement */
    return openPickWords_(item, partyName) + (openPickWords_(item, partyName) ? note : '');
  }
  /** "Harbour Cafe has one open invoice INV-7 for exactly this amount." for the one document the engine picked; '' when it picked none or several */
  function openPickWords_(item, partyName) {
    var pick = item.against.length === 1 ? item.against[0] : null, kind = item.event && item.event.type === 'payment_made' ? 'bill ' : 'invoice ';
    return pick && pick.bill_no ? partyName + ' has one open ' + kind + pick.bill_no + ' for exactly this amount.' : '';
  }
  /** the name a line's party goes by on the screen: the proposal's own, else the one held on the line; '' when none */
  function partyWordOf(item) {
    return (item && (item.partyName || (item.party && item.party.name))) || '';
  }
  /** FW3-01 (b): what step 1 says under its question when no answer is guessed: a line with an invoice to pick says so, any other says nothing is chosen */
  function stepOneWords(item) {
    return item.needs === 'which_invoice' && partyWordOf(item) ? 'Pick the invoice this paid, then what it was.' : 'Pick one. Nothing is chosen for you.';
  }
  /** FW3-01 (b): a customer's open invoices, oldest due first (a copy) */
  function oldestDueFirst(bills) {
    var day = function (one) { return String(one.due_date || one.date || ''); };
    return (bills || []).slice().sort(function (left, right) { return day(left).localeCompare(day(right)); });
  }
  /** FW3-01 (b): the sentence that names the customer whose open invoices are offered; '' when no customer is named or none is open */
  function invoiceLead(item, bills) {
    var who = partyWordOf(item);
    if (!who || !bills.length) return '';
    return who + (bills.length === 1 ? ' has one open invoice: ' + (bills[0].bill_no || bills[0].ref) + '. Pick it if this paid it.' : ' has ' + bills.length + ' open invoices: pick the one this paid.');
  }
  /** FW3-01 (f): a cost's tax kind beside its account, labelled; the pack's own suggestion (the one taxKindBox shows) is pre-selected with its reason, and a kind the owner already picked stays picked */
  function taxKindField(ctx, item, key, state) {
    var kinds = ctx.chartOf().taxKinds, hint = ctx.suggestionOf ? ctx.suggestionOf(item) : null;
    var hinted = hint && kinds.some(function (one) { return one.id === hint.kind; }) ? hint : null;
    if (!kinds.length) return '';
    var why = hinted && !state.tax ? '<span class="bd-why" data-testid="bd-tax-suggest">' + ctx.escapeHtml('Suggested: ' + hinted.why + ' Check it.') + '</span> ' : '';
    return '<div class="bd-flow-field"><span class="bd-ask">' + ctx.escapeHtml(ctx.taxWordOf() + ' kind') + '</span> ' + why + '<select data-cbsid="BKS017-S06" class="bd-inp" aria-label="Tax kind" data-act="taxkind" data-key="' + key + '">' + ctx.optionsOf(kinds, function (one) { return one.id; }, function (one) { return one.name; }, state.tax || (hinted && hinted.kind) || '') + '</select></div>';
  }
  var UUID_ = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  /** the engine's reason as the owner reads it: a party it names by key is named by its name, a day written YYYY-MM-DD is written the way every label writes it, the sentence starts with a capital */
  function plainWhy(why, partyName, partyId, item) {
    var text = openAmountWhy_(item, partyName) || String(why || '');
    if (partyId && String(partyId).length > 2) text = text.split(String(partyId)).join(partyName || 'this party'); /* the party's own key, whatever its shape (a uuid, P-00003) */
    text = text.replace(UUID_, partyName || 'this party').replace(/\b\d{4}-\d{2}-\d{2}\b/g, dateText);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /**
   * FIN-new-1: the person's answer on the supplier of a purchase line in a RATED pack (a pack that takes the purchase tax by rate): { gstin } (their number: the BOOKS split the tax by the two states, asked through the adapter's taxHeads, never here) or { none: true } ("no number, no credit": the whole figure is the expense).
   * Async because the books answer; refused in words (kept on the line) when the books refuse the number. The number may default from the party's own record (item.party.gstin), the screen offers it, the person presses.
   */
  function supplierAnswer(opts, preview, key, answer, answerLine) {
    var item = preview.items.filter(function (one) { return one.key === key; })[0],
      asked = supplierAsk_(opts, item, answer);
    if (asked.why) return Promise.resolve({ ok: false, line: true, why: asked.why });
    if (asked.none) return Promise.resolve(answerLine(opts, preview, key, function () { preview.supplier[key] = { none: true }; delete preview.heads[key]; }));
    return Promise.resolve(opts.post.taxHeads({ class: item.event && item.event.class, date: item.event && item.event.date, gross_minor: item.tax.gross_minor, rate: item.tax.rate, gstin: asked.gstin, ref: key })).then(function (reply) {
      if (!reply || !reply.ok) return { ok: false, line: true, why: (reply && reply.why) || 'The books could not take this number.' };
      return answerLine(opts, preview, key, function () { preview.supplier[key] = { gstin: asked.gstin }; preview.heads[key] = reply.bill; });
    });
  }
  /** what a supplier answer says before the books are asked: { none } (no number, no credit) · { gstin } (the number, trimmed and upper case) · or { why } when the line cannot take it */
  function supplierAsk_(opts, item, answer) {
    if (!item) return { why: 'That line is not on this statement.' };
    if (answer && answer.none) return { none: true };
    var gstin = String((answer && answer.gstin) || '').trim().toUpperCase();
    return gstin ? supplierTaken_(opts, item, gstin) : { why: "Type the supplier's tax number, or say there is none." };
  }
  /** a typed number is taken only by a purchase line that asks one (door 'bill') in a host that can ask the books */
  function supplierTaken_(opts, item, gstin) {
    var asks = !!item.tax && item.tax.door === 'bill' && !!(opts.post && opts.post.taxHeads);
    return asks ? { gstin: gstin } : { why: 'This line takes no supplier number.' };
  }
  /** FIN-new-2: what the sheet asks of the controller for money paid back to a customer: the customers it may name, their paid sales (loaded once), and the answer itself */
  function refundMethods(opts, preview, resolveLine) {
    return {
      customers: function () { return ((opts.suggestOpts && opts.suggestOpts.parties) || []).filter(function (one) { return one.kind === 'customer' && one.id; }); },
      salesOf: function (partyId) { return preview.paidSales[partyId] || []; },
      loadSales: function (partyId) { return loadPaidSales(opts, preview, partyId); },
      refund: function (key, partyId, saleRef) { return refundLine(opts, preview, resolveLine, key, partyId, saleRef); }
    };
  }
  /** the paid sales of one customer from the host (opts.paidSales), kept by customer; a failure leaves the list empty and the sale optional */
  function loadPaidSales(opts, preview, partyId) {
    var load = opts.paidSales || (opts.post && opts.post.paidSales);
    if (!load || preview.paidSales[partyId]) return Promise.resolve(preview.paidSales[partyId] || []);
    return Promise.resolve(load(partyId)).then(function (rows) { preview.paidSales[partyId] = rows || []; return preview.paidSales[partyId]; }, function () { return []; });
  }
  /** the refund answer: the customer (as the party list names them) and the sale it reverses, kept in billPick so the post names it (against_ref) */
  function refundLine(opts, preview, resolveLine, key, partyId, saleRef) {
    var customer = customerOf_(opts, partyId);
    if (!customer) return { ok: false, line: true, why: 'Choose which customer was paid back.' };
    var sale = keepSale_(preview, key, partyId, saleRef);
    var said = resolveLine(opts, preview, key, { kind: 'sales_return', party: { status: 'existing', id: customer.id, name: customer.name }, sale: sale ? saleOf_(sale) : undefined });
    return said && said.ok === false ? Object.assign({ line: true }, said) : said;
  }
  /** the shop's customer with this id (the party list the engine reads), or undefined */
  function customerOf_(opts, partyId) {
    return ((opts.suggestOpts && opts.suggestOpts.parties) || []).filter(function (one) { return one.id === partyId && one.kind === 'customer'; })[0];
  }
  /** keep the paid sale the owner named (its ref rides to the post as against); none named clears it; answers the sale row, or undefined */
  function keepSale_(preview, key, partyId, saleRef) {
    var sale = saleRef && (preview.paidSales[partyId] || []).filter(function (row) { return row.ref === saleRef; })[0];
    if (sale) preview.billPick[key] = { against_ref: sale.ref, bill_no: sale.bill_no || null, amount_minor: sale.amount_minor };
    else delete preview.billPick[key];
    return sale || undefined;
  }
  /** BANK-REFUND-1: the sale as the engine's refund asks it (bank-recon.salesReturn, 13 Dec: answers.sale = { ref, kind, supply, gross_minor, day }) from the books' paid-sale row (refundable=1): its own tax kind and supply, its gross net of credit notes; nothing is worked out here */
  function saleOf_(row) {
    return { ref: row.ref, kind: row.kind || undefined, supply: row.supply || undefined, gross_minor: row.gross_minor || undefined, day: row.day || undefined };
  }
  /** the name of the party an event names, read from the ONE party list the engine was given (opts.suggestOpts.parties: every customer and supplier of the shop, on the network or not); '' when the list has none by that id */
  function partyNameOf(opts, item) {
    var hit = partyOfEvent_(opts, item);
    return hit ? String(hit.name || hit.id) : '';
  }
  /** the row of that list the line's event names by its key, or undefined */
  function partyOfEvent_(opts, item) {
    var id = item && item.event && item.event.party,
      list = (opts && opts.suggestOpts && opts.suggestOpts.parties) || [];
    if (id === undefined || id === null) return undefined;
    return list.filter(function (one) { return String(one.id || one.name) === String(id); })[0];
  }
  /** the supplier a money-out line's proposal names (the engine found the party in the bank's words, or a rule taught it, and puts it only on event.party, never on the line): it stays with the account the owner then picks */
  function payeeOf(opts, item) {
    var hit = item && item.event && (item.event.type === 'payment_made' || item.event.type === 'expense') ? partyOfEvent_(opts, item) : null;
    return hit && hit.id && hit.kind !== 'customer' ? { status: 'existing', id: hit.id, name: hit.name, kind: hit.kind || 'supplier' } : null;
  }
  /** re-guess (bank-redesign-1218): the rules the owner's answers taught on OTHER lines of this statement join the learned rules handed to the engine's suggest(), so a line of the same payee is proposed at once; the line's own rule is left out */
  function learnedWith(opts, taught, ref, line) {
    var base = opts && opts.suggestOpts && opts.suggestOpts.learned;
    var more = Object.keys(taught || {}).filter(function (key) { return key !== ref && taught[key]; }).map(function (key) { return taught[key]; }), all = more.length ? (base || []).concat(more) : base;
    return root.CBBankNear ? root.CBBankNear.learned(line, all, opts.suggestOpts.bank_account) : all; /* over a rule's "up to": filled in by that rule, never ready */
  }
  /**
   * l16-bank-rules (R69): what the PACK's words say a line is, in ONE sentence the owner's sheet and the demo both print: an own-account transfer, tax paid to the tax office, card takings paid in.
   * null when the words say nothing. It carries no figure and no account; the entry (when the engine composed one) is printed beside it by each page from the engine's own legs.
   */
  function looksLike(item) {
    var kind = item && item.what && item.what.kind,
      out = !!(item && item.line && item.line.debit_minor > 0); /* sum-ok: a zero test: is the line money out */
    if (kind === 'transfer') return 'Looks like a transfer ' + (out ? 'to' : 'from') + ' your own account. Which one?';
    if (kind === 'tax_payment') return 'Looks like tax paid to the tax office.';
    if (kind === 'card_settlement') return 'Looks like your card takings paid into the bank.';
    return null;
  }
  /**
   * ONE standing per statement line (l16-bank-10): 'in' (in the books) · 'ready' · 'wait' (only the GST basis holds it) · 'need' (a person answers) · 'posted' · 'failed' · 'closed'.
   * The demo's chips and bar, the owner's page rows and the sheet's counts all read THIS, from the controller's own items, so one file never shows two splits.
   */
  function standing(item, result) {
    if (result) return result.same ? 'in' : result.ok ? 'posted' : result.needs === 'same_again' ? 'need' : 'failed';
    if (item.state === 'closed') return 'closed';
    if (item.state === 'in_books') return 'in';
    if (item.state === 'proposed') return item.ready ? 'ready' : item.needs === 'gst_basis' ? 'wait' : 'need';
    return 'need';
  }
  /** a new party's name in the statement's own letters (never re-cased): the slice of the bank words the engine's name was made from; the engine's name when the words do not hold it */
  function asWritten(item) {
    var name = (item && item.party && item.party.name) || '',
      words = String((item && item.line && item.line.narration) || ''),
      at = name ? words.toLowerCase().indexOf(name.toLowerCase()) : -1;
    if (at >= 0) return words.slice(at, at + name.length);
    /* the engine left a number out of the name ("EFTPOS BUNNINGS 0450 SYDNEY"): the words it kept, still in the statement's letters */
    var kept = words.split(/\s+/).filter(function (word) { return name.toLowerCase().split(/\s+/).indexOf(word.toLowerCase()) >= 0; }).join(' ');
    return kept.toLowerCase() === name.toLowerCase() ? kept : name;
  }
  var lineKit = {
    looksLike: looksLike, standing: standing, asWritten: asWritten,
    learnedWith: learnedWith,
    partyNameOf: partyNameOf,
    payeeOf: payeeOf,
    STATE_WORDS: STATE_WORDS,
    NEEDS_WORDS: NEEDS_WORDS,
    ASKED: ASKED_,
    sentenceOf: sentenceOf,
    minorOf: minorOf,
    moneyText: moneyText,
    dateText: dateText,
    lineOf: lineOf_,
    MATCH_WINDOW_DAYS: MATCH_WINDOW_DAYS,
    lockHold: lockHold,
    withBillPick: withBillPick,
    withRuleInvoice: withRuleInvoice,
    taughtWith: taughtWith, waitingInvoice: waitingInvoice, engineInvoice: engineInvoice,
    asAnswered: asAnswered,
    refusedWhy: refusedWhy,
    invoiceHold: invoiceHold,
    plainWhy: plainWhy,
    oldestDueFirst: oldestDueFirst,
    stepOneWords: stepOneWords,
    taxKindField: taxKindField,
    invoiceLead: invoiceLead,
    billNo: billNo,
    pickBill: pickBill,
    refundMethods: refundMethods,
    billsUsed: billsUsed,
    cardUsed: cardUsed,
    cardSalesLeft: cardSalesLeft,
    supplierAnswer: supplierAnswer,
    placeFor: placeFor
  };
  root.CBBankPreviewLine = lineKit;
  if (typeof module !== 'undefined' && module.exports) module.exports = lineKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
