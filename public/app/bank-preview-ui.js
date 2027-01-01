/* bank-preview-ui.js — the ONE painter of the Bank-to-books statement lines (shared by the no-login demo and the in-app Bank sheet).
 * OWNS      the statement-lines table of a CBBankPreview controller: each line's state tag, the entry it would make (account and tax in words), the ONE question it asks next
 *           (already in the books? · cash or accrual · tax invoice · is this right · what tax is this), the party box, the account box, the rows the file lost; and the clicks
 *           and changes on those controls. It paints what the controller carries and sends each answer back to the controller; it works out no money and no tax.
 * SPLIT     the builders of a line's words, questions, boxes and rows are app/bank-preview-ui-parts.js, loaded before this file (shrink W2, 2026-11-17).
 * CALLED BY public/app/bank-demo.js (the demo page) · public/app/cap-bank-sheet.js (the in-app Bank view)
 * FLOW      mount({ host, controller, currency, country, say, changed }) → paint(model, results) → a click or change on host → the controller's answer method → say(words) if refused → changed()
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * CONTROLS  BKS017-B03 use an existing party · BKS017-B04 GST on cash · BKS017-B05 GST on accrual · BKS017-B07 use this party · BKS017-B08 use this account (and use it for the similar lines, same words same direction, on press) · BKS017-B09 yes, this is right
 *           BKS017-B10/B11 tax invoice held / not held · BKS017-B12 same payment · BKS017-B13 it is new · BKS017-B15 use this tax · BKS017-B18 add a line the sheet cannot finish as its own entry · BKS017-B19 what this line is (one step) · BKS017-S10 which account that answer names · BKS017-I02 new party name · BKS017-S04 new party kind
 *           BKS017-S12 which receipt a returned cheque reverses (proposed, cb-ux-locale names it) · BKS017-B38 use this receipt (proposed) · BKS017-B36 yes, settle the bill the api found · BKS017-B37 no, pick an account · BKS017-S11 which loan a repayment pays · BKS017-S05 account · BKS017-S06 tax kind · BKS017-S08 the tax a line carries
 * ⭐ Written for pages with no inline script (the demo's CSP): everything is data-act on a button, one delegated listener on the host.
 */
(function (root) {
  'use strict';
  var preview = root.CBBankPreview;
  var parts = root.CBBankPreviewUIParts || (typeof require === 'function' ? require('./bank-preview-ui-parts.js') : null); /* loaded first: app/bank-preview-ui-parts.js */
  var NOT_INCOME_OR_EXPENSE = parts.NOT_INCOME_OR_EXPENSE;
  var ACTION_MEANS = {
    ask: 'Asks them by chit (date, amount and reference only); nothing is booked until they answer',
    add: 'Opens the entry for you to check; nothing is booked until you press Add',
    note: 'Kept with the line; nothing is booked'
  };
  /** one action of the line (Ask the party · Add missing · Note) as a card that says what it does to the books; the host runs it (cfg.lineAct), the same function its old row button ran */
  function flowAction(ctx, one, key) {
    var meaning = ctx.inWords(ACTION_MEANS[one.id]);
    return '<button data-cbsid="BKS017-B50" type="button" class="bd-pick" data-testid="' + ctx.escapeHtml(one.tid || 'bd-line-' + one.id) + '" data-act="lineact" data-id="' + ctx.escapeHtml(one.id) + '" data-key="' + key + '"' + (one.why ? ' disabled aria-disabled="true" title="' + ctx.escapeHtml(one.why) + '"' : '') + '>' +
      '<b>' + ctx.escapeHtml(one.label) + '</b>' + (meaning ? '<small>' + ctx.escapeHtml(meaning) + '</small>' : '') + (one.why ? '<small>' + ctx.escapeHtml(one.why) + '</small>' : '') + '</button>';
  }
  /** the painter for one mount: it reads its currency and country once, so no tax name or money unit is written here */
  function painter(cfg) {
    var ctx = { cfg: cfg, says: {}, offers: {}, picks: {}, opened: {}, groups: {}, shown: '', escapeHtml: root.esc /* helpers.js's ONE esc: every page that mounts this painter loads helpers.js first */ };
    ctx.amountText = cfg.amountText || function (value) { return preview.moneyText(value, cfg.currency); }; /* a host may draw money its own way (the in-app Bank sheet: the page's symbol form, as the band) */
    ctx.tag = function (kind, words, code) { return '<span class="bd-tag bd-' + kind + (code ? ' bd-wrap' : '') + '"' + (code ? ' data-cb-error-code="' + ctx.escapeHtml(code) + '"' : '') + '>' + ctx.escapeHtml(words) + '</span>'; }; /* a refusal that has a register code paints it */
    ctx.dataKey = function (item) { return ' data-key="' + ctx.escapeHtml(item.key) + '"'; };
    ctx.similarFor = function (key) { return sameAccountLines(cfg, key); };
    parts.build(ctx); ctx.flowAction = flowAction; /* a line's own action as a card: its press is handled here (lineact) */
    ctx.ruleFitHtml = function (item, result) { return ruleFitHtml(ctx, item, result); }; /* the sheet row asks for the same dialog the panel draws: one dialog */
    guessChange(ctx);
    return {
      says: ctx.says,
      opened: ctx.opened,
      state: ctx,
      skipBox: ctx.skipBox,
      /** the OPEN ROW of one line (W15-14), for any list that draws the line: what it looks like, the entry it would make (Dr and Cr), and the answer controls it asks (the same boxes the sheet's table rows use) */
      panelHtml: function (item, result) {
        var headline = headlineOf(ctx, preview, item, result), /* also marks the panel open: the sentence is its headline, the boxes under it do not say it again */
          key = ctx.escapeHtml(item.key),
          boxes = panelBoxesHtml(ctx, item, result);
        var note = ctx.lineNote(item, result), flowed = item.needs === 'which_liability' ? '' : ctx.flowHtml(item, result) || ruleFitHtml(ctx, item, result);
        ctx.inPanel = false;
        if (flowed) return '<div class="bd-openrow" data-line="' + key + '" data-testid="bd-panel"><div class="bd-sub">' + flowed + '</div></div>'; /* W-116: the flow carries its own question */
        return '<div class="bd-openrow" data-line="' + key + '" data-testid="bd-panel">' + (headline.said ? '<p class="bd-looks-line"><b>' + ctx.escapeHtml(headline.said) + '</b></p>' : '') + '<div class="bd-sub">' + boxes + note + '</div></div>';
      },
      chartOf: ctx.chartOf,
      taxWordOf: ctx.taxWordOf,
      /** the statement-lines table (or ONE line of it when the host answers a single line) with the boxes above it */
      linesHtml: function (model) {
        /* answering ONE line (cfg.only() = its key): that line alone, no statement-wide boxes */
        var only = cfg.only ? cfg.only() : '',
          items = only ? model.items.filter(function (item) { return item.key === only; }) : model.items;
        return (
          (only ? '' : ctx.checkBox(model) + ctx.skipBox(model) + ctx.objectiveHtml(items, model.results)) +
          (ctx.basisAbove = items.some(function (item) { return item.needs === 'gst_basis' && !item.tillAsked; }) ? '<p class="bd-find bd-confirm" data-testid="bd-gst-basis">' + ctx.basisQuestion() + '</p>' : '') +
          (only && cfg.stacked ? answerCard(ctx, items[0], model.results) : '<table class="bd-table"><thead><tr><th>Date</th><th>What the bank says</th><th>Out</th><th>In</th><th>In your books?</th></tr></thead><tbody>' +
          ctx.rowsHtml(items, model.results) + '</tbody></table>')
        );
      }
    };
  }
  /** FW5-04: the open line of ONE-line answering as a stacked card (the row above it already says the date, the bank's words and the amount): the state, then the question with its buttons, then the notes; the layout is CSS (bank-hub.css #bgr_host) */
  function answerCard(ctx, item, results) {
    if (!item) return '';
    var result = results[item.key];
    return '<div class="bd-ans" data-line="' + ctx.escapeHtml(item.key) + '" data-testid="bd-answer">' + (ctx.guessOpen && ctx.guessOpen(item, result) ? ctx.tag('ask', 'Choose the account') : ctx.stateTag(ctx.stateKeyOf(item, result))) + ctx.subHtml(item, result, true) + '</div>';
  }
  /** the value of the select a line carries for this action (data-act) and key; '' when it is not on the page */
  function boxIn(host, action, key) {
    return Array.prototype.filter.call(host.querySelectorAll('select[data-act="' + action + '"],input[data-act="' + action + '"]'), function (one) { return one.getAttribute('data-key') === key; })[0];
  }
  function chosenIn(host, action, key) {
    var found = boxIn(host, action, key);
    return found ? found.value : '';
  }
  /** step 2 shows a tax-kind box for this line and nothing is chosen in it */
  function kindMissing(chosenFor, target, key) {
    return !!target.getAttribute('data-pick') && chosenFor.has('taxkind', key) && !chosenFor('taxkind', key);
  }
  /** the one question for a missing tax kind, in the pack's word for the tax: asked before the engine is, so its own sentence is never what a person reads */
  function kindFirst(taxWordOf) { return 'Choose what kind of ' + taxWordOf() + ' this is first.'; }
  /** a line's words without figures or punctuation, so two lines that say the same thing compare equal */
  function narrationWords(item) {
    return String(item.line.narration || '').toUpperCase().replace(/[^A-Z]+/g, ' ').trim();
  }
  /** the other lines that say the same thing as the line `key` and pass `waiting` (the thing they must still be waiting for) */
  function similarLines(cfg, key, waiting) {
    var items = cfg.controller().view().items,
      mine = items.filter(function (item) { return item.key === key; })[0];
    return mine ? items.filter(function (item) { return item.key !== key && waiting(item) && narrationWords(item) === narrationWords(mine); }) : [];
  }
  /** the way money moves on a line: 'out' for a payment (debit), 'in' for a receipt */
  function sideOf(item) { return item.line && item.line.debit_minor > 0 ? 'out' : 'in'; }
  /** the other lines with the same words AND the same direction, still waiting for an account (a payment is never a look-alike of a receipt) */
  function sameAccountLines(cfg, key) {
    var mine = cfg.controller().view().items.filter(function (item) { return item.key === key; })[0];
    return similarLines(cfg, key, function (item) { return item.state === 'needs_you' && !item.entry && mine && sideOf(item) === sideOf(mine); });
  }
  /** BANK-new-15: the owner says which tax the payment settles. The one the engine books on its single tax head (whatIsThis tax_payment.head) is the engine's existing answer; any other is said plainly to be added as an entry, never posted on the wrong head */
  function useLiability(cfg, key, target) {
    var engine = root.CBBankEntry,
      listed = engine && engine.whatIsThis ? engine.whatIsThis({ country: cfg.country }).items || [] : [],
      head = (listed.filter(function (one) { return one.id === 'tax_payment'; })[0] || {}).head;
    if (head && target.getAttribute('data-id') === head) return cfg.controller().resolveLine(key, { kind: 'tax_payment' });
    return { ok: false, line: true, why: target.getAttribute('data-words') + ' is not added from a bank line yet: add it as an entry in Books.' };
  }
  /** M-06: the interest the owner typed, as written on the lender's statement ("250.00"), taken to minor units by the money unit (toMinor, the shop's currency); a blank or non-number clears it */
  function useInterest(cfg, chosenFor, key) {
    var loan = chosenFor('loanfield', key);
    if (loan) cfg.controller().loan(key, loan); /* what is still missing (no loan picked, no interest) is the ONE loanNeed the controller holds the line on (cap-bank-post.js), not a second copy of the rule here */
    var typed = String(chosenFor('interestfield', key) || '').trim();
    if (!typed) return cfg.controller().interest(key, '');
    var minor = interestMinor(typed, cfg.currency);
    if (minor.why) return { ok: false, line: true, why: minor.why };
    return cfg.controller().interest(key, minor.value);
  }
  /** the panel's headline: an offer set against a named invoice or bill says THAT, in CBBankWords words (FW2-01: the engine's own reason stays in the Why row, never twice); else what the words look like, else the engine's sentence */
  function headlineOf(ctx, preview, item, result) {
    var open = item.state === 'proposed' || item.state === 'needs_you',
      against = !result && open ? ctx.againstSaid(item) : '';
    ctx.inPanel = against ? 'against' : true; /* 'against': the body under the headline does not say the same offer again (bank-preview-ui-parts.js lineNoteCore) */
    return { against: against, said: against || preview.looksLike(item) || (open ? ctx.sentenceOf(item) : '') };
  }
  /** the interest as typed -> minor units through the ONE money reader (CBUiMoney, the shop's locale marks: "250,50" is 250.50 where the comma is the decimal mark). A page without the reader (the no-login demo, point-decimal) takes digits with one point, or thousands commas in their place, and refuses anything else, never a guess */
  function interestMinor(typed, currency) {
    var reader = root.CBUiMoney, sentence = root.CBBankWords.say('interestAsNumber');
    if (reader && reader.minor && reader.refusal) {
      var said = reader.refusal(typed, currency);
      var value = said ? NaN : reader.minor(typed, currency);
      return said || !(value >= 0) ? { why: said || sentence } : { value: value };
    }
    return plainInterestMinor(typed, currency, sentence);
  }
  /** the page without the money reader: digits with thousands commas and an optional decimal part, through CBMoney.toMinor */
  function plainInterestMinor(typed, currency, sentence) {
    if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(typed)) return { why: sentence };
    var unit = root.CBMoney, minor = unit && unit.toMinor ? unit.toMinor(+typed.replace(/,/g, ''), currency) : null;
    return minor === null ? { why: sentence } : { value: minor };
  }
  /** Change on a guess: a line that is proposed (memory, your rule, the bank's words, a pair) and not answered or added asks the same as an unanswered one. Nothing is taken back and nothing posted: until another answer is chosen the guess stands */
  function guessChange(ctx) {
    function may(item, result) {
      var ctl = ctx.cfg.controller && ctx.cfg.controller();
      return !result && item.state === 'proposed' && !!item.entry && (item.blockers || []).indexOf('rule_check') < 0 && !(ctl && ctl.answered && ctl.answered(item.key)); /* a part-fitting rule keeps its own dialog (ruleFitHtml) */
    }
    function press(act, id, words, item) { return '<button data-cbsid="' + (act === 'ruleback' ? 'BKS017-B58' : 'BKS017-B60') + '" type="button" class="bd-btn' + (act === 'ruleback' ? ' bd-link' : '') + '" data-testid="' + id + '" data-act="' + act + '" data-key="' + ctx.escapeHtml(item.key) + '">' + words + '</button>'; }
    ctx.guessOpen = function (item, result) { return !!ctx.opened[item.key] && may(item, result); };
    ctx.guessChange = function (item, result) { return may(item, result) && !ctx.opened[item.key] ? ' ' + press('rulechange', 'bd-guess-change', 'Change', item) : ''; };
    ctx.guessWrap = function (item, step, top) { return '<div class="bd-choosing" data-testid="bd-guess-choosing"><p class="bd-flow-sub" data-testid="bd-guess-was">Our guess, until you choose another: ' + ctx.entryNote(item) + '</p>' + step + (top ? press('ruleback', 'bd-guess-keep', 'Back', item) : '') + '</div>'; }; /* one Back at a time: a later step has its own */
  }
  /** W-13: the button that takes the person's answer back (only on a line they answered and that is not added yet); '' otherwise */
  function changeAnswerButton(ctx, item, result) {
    var ctl = ctx.cfg.controller && ctx.cfg.controller();
    if (result || !ctl || !ctl.answered || !ctl.answered(item.key)) return '';
    return '<button data-cbsid="BKS017-B41" type="button" class="bd-btn" data-act="change" data-testid="bd-change-answer" data-key="' + ctx.escapeHtml(item.key) + '">Change answer</button> ';
  }
  /** bank P1: a guess a taught rule only part-fits (blocker rule_check) is never a dead end: the engine's reason, then Use it anyway · Change · Back, in the flow's own step markup; '' for any other line */
  function ruleFitHtml(ctx, item, result) {
    if (result || !item.event || (item.blockers || []).indexOf('rule_check') < 0) return '';
    var key = ctx.escapeHtml(item.key), back = '<button data-cbsid="BKS017-B58" type="button" class="bd-btn bd-link" data-testid="bd-rule-back" data-act="ruleback" data-key="' + key + '">Back</button>';
    var changing = !!ctx.opened[item.key], head = '<div class="bd-flow" data-testid="bd-rule-check" data-step="1"' + (changing ? ' data-own="1"' : '') + '><p class="bd-flow-q">' + ctx.escapeHtml(preview.NEEDS_WORDS.rule_check) + '</p><p class="bd-flow-sub">' + ctx.escapeHtml(item.why || '') + '</p>' + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '');
    if (changing) return head + ctx.accountBox(item, true) + '<div class="bd-flow-else">' + back + '</div></div>';
    return head + ruleUseHtml(ctx, item, key) + '<button data-cbsid="BKS017-B60" type="button" class="bd-btn" data-testid="bd-rule-change" data-act="rulechange" data-key="' + key + '">Change</button> ' + back + '</div>';
  }
  /** "Use it anyway", or the tax kind box beside it when the rule carries no kind (a pack that lists kinds asks it, never a dead button) */
  function ruleUseHtml(ctx, item, key) {
    if (item.event.class && !item.event.tax_kind && ctx.chartOf().taxKinds.length) return '<p class="bd-flow-sub">' + ctx.taxKindBox(item) + '</p>';
    return '<button data-cbsid="BKS017-B59" type="button" class="bd-btn bd-go" data-testid="bd-rule-use" data-act="ruleuse" data-key="' + key + '">Use it anyway</button> ';
  }
  /** the answer boxes under an open row's sentence: the kind box, then the party and account boxes (W-08: always, in the same view; an expense paid from the bank is answered by its account without a detour), and why the line could not be resolved */
  function panelBoxesHtml(ctx, item, result) {
    var kind = result ? '' : ctx.kindBox(item);
    var again = changeAnswerButton(ctx, item, result);
    if (again) return again;
    return result || item.needs === 'which_liability' ? '' : kind + ctx.partyBox(item) + ctx.accountBox(item) + ctx.invoiceBox(item) + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '');
  }
  /** the explicit press "use this for N similar": the answer just given goes to the same-words lines of the same direction that still wait, and the count is said */
  function useSimilar(cfg, offers, key) {
    var answers = offers[key], others = answers ? sameAccountLines(cfg, key) : [];
    delete offers[key];
    others.forEach(function (other) { cfg.controller().resolveLine(other.key, answers); });
    return { ok: true, said: 'Applied to ' + others.length + ' similar ' + (others.length === 1 ? 'line' : 'lines') + '.' };
  }
  /** FIN-new-1: the supplier's number typed for a purchase line (or "no number, no credit"): the controller asks the books to split the tax (async), then the sheet repaints; the refusal is said ON the line */
  function useSupplier(cfg, chosenFor, says, key, none) {
    var typed = String(chosenFor('supplierfield', key) || '').trim();
    Promise.resolve(cfg.controller().supplier(key, none ? { none: true } : { gstin: typed })).then(function (said) {
      if (said && said.ok === false) says[key] = said.why; /* said ON the line, with its one step */
      else delete says[key];
      cfg.changed(key, said && said.ok === false ? 'asked' : 'answered');
    });
    return { ok: true };
  }
  /** W-67: a refusal of the account / tax-kind answer is said ON THE LINE with its one step (it was said at the top of the sheet, behind the Add popup, so the answer looked dropped) */
  function onLine(said) {
    return said && said.ok === false ? Object.assign({}, said, { line: true }) : said;
  }
  /** the owner picked an account and a tax kind for a line nothing explained; "not income or expense" is no account here (B5-04) */
  function useAccountAnswer(cfg, chosenFor, offers, picks, key) {
    var account = chosenFor('acct', key);
    if (account === NOT_INCOME_OR_EXPENSE) return { ok: false, line: true, why: 'A tax payment, a loan, drawings or a transfer between your own accounts is not an expense or income, so it is added as its own entry.' };
    var answers = { account: account, tax_kind: chosenFor('taxkind', key) };
    picks[key] = { account: account, tax_kind: answers.tax_kind }; /* W-13: what was chosen stays chosen when the press is refused, never wiped */
    if (!account || !answers.tax_kind) return { ok: false, line: true, why: account ? 'Choose the tax kind too.' : 'Choose the account too.' };
    var said = cfg.controller().resolveLine(key, answers);
    if (said && said.ok !== false) offers[key] = answers; /* only this line is answered; the look-alikes of the same direction are OFFERED, one press, with their count */
    return onLine(said);
  }
  /** bank P1: "Use it anyway" on a guess a taught rule only part-fits: the rule's own ledger and tax kind (else the kind chosen beside it) answer THIS line, through resolve(), which clears the rule check; nothing else changes */
  function useRule(cfg, chosenFor, key) {
    var item = cfg.controller().view().items.filter(function (one) { return one.key === key; })[0], event = (item && item.event) || {};
    if (!event.class) return item && item.what && item.what.kind ? onLine(cfg.controller().resolveLine(key, { kind: item.what.kind })) : { ok: false, line: true, why: 'This line has no account to use. Press Change and pick one.' }; /* row 21: a line the words named (card takings paid to the bank) has no ledger of its own and carries no tax: it is answered as what the words said */
    var kind = event.tax_kind || chosenFor('taxkind1', key);
    return onLine(cfg.controller().resolveLine(key, kind ? { account: event.class, tax_kind: kind } : { account: event.class }));
  }
  /** what the buttons that answer the controller do, by data-act (they give the controller's answer, or { ok, why } when it refuses) */
  function answerActions(cfg, chosenFor, taxWordOf, offers, picks) {

    /** FIN-116: the tax kind for a line the bank's words proposed: its own class (the proposal's, never a literal) with the chosen kind, through resolve() */
    function useTax(key) {
      var item = cfg.controller().view().items.filter(function (one) { return one.key === key; })[0],
        kind = chosenFor('taxkind1', key);
      if (!kind) return { ok: false, line: true, why: kindFirst(taxWordOf) };
      if (!item || !item.event || !item.event.class) return { ok: false, line: true, why: 'This line has no account to carry the tax on.' };
      return onLine(cfg.controller().resolveLine(key, { account: item.event.class, tax_kind: kind }));
    }
    return {
      gst: function (key, target) { return cfg.controller().answer('gst_basis', target.getAttribute('data-v')); },
      meant: function (key, target) { return cfg.controller().editParty(key, { status: 'existing', id: target.getAttribute('data-id'), name: target.getAttribute('data-name') }); },
      resolve: function (key) { return cfg.controller().resolveLine(key); },
      addparty: function (key) { return addPartyFor(cfg, key); },
      useacct: function (key) { return useAccountAnswer(cfg, chosenFor, offers, picks, key); },
      change: function (key) { return cfg.controller().changeAnswer(key); }, /* W-13: an answered line can be answered again */
      billuse: function (key) { return cfg.controller().useBill(key, true); },
      billno: function (key) { return cfg.controller().useBill(key, false); },
      dupsame: function (key) { return cfg.controller().sameMoney(key); },
      dupsecond: function (key) { return cfg.controller().secondPayment(key); }, dupbills: function () { if (typeof bkTab === 'function') bkTab('dues'); return { ok: true }; }, matchheld: function (key) { return cfg.controller().matchHeld(key); }, heldpark: function (key) { return cfg.controller().resolveLine(key, { kind: 'park' }); },
      similar: function (key) { return useSimilar(cfg, offers, key); },
      taxuse: useTax,
      ruleuse: function (key) { return useRule(cfg, chosenFor, key); },
      interest: function (key) { return useInterest(cfg, chosenFor, key); },
      invoicekeep: function (key) { return cfg.controller().keepOnAccount(key); },
      invoicepick: function (key) { var ref = chosenFor('invoicefield', key); return ref ? cfg.controller().pickBill(key, ref) : { ok: false, line: true, why: root.CBBankWords.say('pickInvoice') }; } /* the receipt settles the invoice picked */,
      receipt: function (key) { var ref = chosenFor('receiptfield', key); return ref ? cfg.controller().receipt(key, ref) : { ok: false, line: true, why: 'Choose which receipt the bank sent back.' }; } /* BB-P1-1: the returned cheque's receipt */,
      liability: function (key, target) { return useLiability(cfg, key, target); },
      tick: function (key) { return cfg.controller().tick(key); },
      guessadd: function (key) { return cfg.guessAdd ? cfg.guessAdd(key) : { ok: false, why: 'This starts after an update.' }; }, /* ACC-461: the host's one quick add of a SURE match (cap-bank-guess.js); it asks first and posts through the sheet's own call */
      feetax: function (key, target) { return cfg.controller().feeTax(key, target.getAttribute('data-v')); },
      placepick: function (key) { var code = chosenFor('placefield', key); return code ? cfg.controller().place(key, code) : { ok: false, line: true, why: 'Pick the state of the sale first.' }; }, /* the state of a money-in line: the person's pick is the one the api stores as given */
      inv: function (key, target) { return cfg.controller().invoice(key, target.getAttribute('data-v')); }, /* a tax invoice is per supply: the answer is this line's alone (DEC-267) */
      pair: function (key, target) { return cfg.controller().pair(key, target.getAttribute('data-id')); },
      notmatch: function (key) { return cfg.controller().notMatch(key); },
      entry: function (key) { return cfg.entry ? cfg.entry(key) : { ok: false, why: 'This starts after an update.' }; },
      chk: function (code) { return cfg.controller().confirmCheck(code) ? { ok: true } : { ok: false, why: 'Could not read this statement again.' }; }
    };
  }
  /** FIN-new-2: the refund's two presses: the customer (then its paid sales are read once and the box painted), then the sale and the answer */
  function refundActions(cfg, chosenFor, state) {
    return {
      refundcust: function (key) {
        var customer = chosenFor('refundcust', key), step = state.flowState(key);
        if (!customer) return cfg.controller().refund(key, '', ''); /* the controller's one refusal in words */
        step.refundCust = customer;
        Promise.resolve(cfg.controller().loadSales(customer)).then(function () { cfg.changed(); });
        return { ok: true };
      },
      refunduse: function (key) {
        var step = state.flowState(key), said = cfg.controller().refund(key, step.refundCust, chosenFor('refundsale', key) || '');
        if (said && said.ok !== false) step.refundCust = '';
        return said;
      }
    };
  }
  /** the answer a kind card gives the controller; a cost also carries the tax kind picked beside its account (FW2-01a), never assumed */
  function kindAnswers(id, account, taxKind) {
    return id === 'expense' && taxKind ? { kind: id, account: account || undefined, tax_kind: taxKind } : { kind: id, account: account || undefined };
  }
  /** what the buttons that only change the screen do, by data-act (open a row, fold a group, say it is something else, pick a kind, add an own account) */
  function screenActions(cfg, chosenFor, says, opened, state, taxWordOf) {
    return {
      open: function (key) { state.shown = state.shown === key ? '' : key; return { ok: true }; } /* one row is open at a time */,
      group: function (key, target) { var name = target.getAttribute('data-g'); state.groups[name] = !state.groups[name]; return { ok: true }; },
      flowpick: function (key, target) { var step = state.flowState(key); step.kind = target.getAttribute('data-kind'); step.more = false; step.own = false; return { ok: true }; } /* W-116: this card needs its account first: step 2 */,
      flowback: function (key) { var step = state.flowState(key); step.kind = ''; step.own = false; step.refundCust = ''; return { ok: true }; },

      flowmore: function (key) { var step = state.flowState(key); step.more = !step.more; step.own = false; return { ok: true }; },
      flowown: function (key) { var step = state.flowState(key); step.own = !step.own; return { ok: true }; } /* "Name the party or account yourself…" and its Back */,
      lineact: function (key, target) { if (cfg.lineAct) cfg.lineAct(key, target.getAttribute('data-id')); return { ok: true }; } /* Ask the party · Add missing · Note: the host's own functions */,
      rulechange: function (key) { opened[key] = true; return { ok: true }; } /* bank P1: Change on a rule check: the account and tax kind boxes open on that line */,
      ruleback: function (key) { var step = state.flowState(key); step.kind = ''; step.more = step.own = false; if (opened[key]) delete opened[key]; else state.shown = ''; return { ok: true }; } /* Back: out of Change, else the row folds and the line stays as it was */,
      more: function (key) { opened[key] = true; return { ok: true }; } /* the person said it is someone or something else: the party and account boxes open on that line */,
      kind: function (key, target) {
        var id = target.getAttribute('data-kind'),
          account = target.getAttribute('data-acct') || chosenFor('kindacct-' + id, key);
        if (target.getAttribute('data-pick') && !account) { state.flowState(key).tax = chosenFor('taxkind', key); return { ok: false, line: true, why: 'Choose the account in the list under the button.' }; } /* FW3-01 (f): the tax kind already picked is kept for the next paint, never reset */
        if (kindMissing(chosenFor, target, key)) { state.flowState(key).account = account; return { ok: false, line: true, why: kindFirst(taxWordOf), focus: 'taxkind' }; } /* FIN-228: the account chosen stays chosen, the kind is asked here and not by the engine */
        var said = cfg.controller().resolveLine(key, kindAnswers(id, account, chosenFor('taxkind', key)));
        return said && said.ok === false ? Object.assign({ line: true }, said) : said; /* a refusal is said on the line, in its words */
      },
      /* the name typed for a new own account: make it, then answer the line with it */
      addown: function (key, target) {
        var field = target.parentNode.querySelector('input[data-act="addownname"]'),
          name = field ? String(field.value || '').trim() : '';
        if (!name) return { ok: false, line: true, why: 'Type the name of the new account first.' };
        Promise.resolve(cfg.addOwn(name)).then(function (made) {
          var said = made && made.ok ? cfg.controller().resolveLine(key, { kind: 'transfer', account: made.code }) : made;
          if (said && said.ok === false) says[key] = said.why;
          cfg.changed();
        });
        return { ok: true };
      }
    };
  }
  /** FIN-new-1: the two buttons under a purchase line that asks the supplier's number (India): use the typed number · no number, no credit */
  function supplierActions(cfg, chosenFor, says) {
    return {
      supplier: function (key) { return useSupplier(cfg, chosenFor, says, key, false); },
      nosupplier: function (key) { return useSupplier(cfg, chosenFor, says, key, true); }
    };
  }
  /** what each button does, by its data-act (the answers the controller gives, or { ok, why } when it refuses) */
  function actionsOf(cfg, chosenFor, taxWordOf, says, opened, state) {
    return Object.assign(answerActions(cfg, chosenFor, taxWordOf, state.offers, state.picks), supplierActions(cfg, chosenFor, says), refundActions(cfg, chosenFor, state), screenActions(cfg, chosenFor, says, opened, state, taxWordOf));
  }
  /** the owner chose which of their accounts this statement is for */
  function pickAccount(cfg, field) {
    if (field.value) cfg.controller().chooseAccount(field.value);
    cfg.changed();
  }
  /** the message of an answer: ON THE LINE with its one step when the controller says so, at the top of the sheet otherwise, cleared when there was none */
  function sayReply(cfg, paintLines, key, said) {
    if (said && said.ok === false && said.line) {
      if (keptOnLine(cfg, key, said.why)) delete paintLines.says[key];
      else paintLines.says[key] = said.why; /* the message stays ON THE LINE with its one step, never at the top of the sheet */
      cfg.say('');
    } else if (said && said.ok === false) cfg.say(said.why);
    else cfg.say(said && said.said ? said.said : ''); /* a good answer may say one plain line (how many similar lines it reached) */
  }
  /** FIN-228: the controller keeps a refused answer's words on the line itself and the step prints them, so they are not said a second time under it */
  function keptOnLine(cfg, key, why) {
    return cfg.controller().view().items.some(function (one) { return one.key === key && one.resolveWhy === why; });
  }
  /** the cursor goes to the box the refusal asks for, after the repaint */
  function focusBox(host, said, key) {
    if (!said || !said.focus) return;
    setTimeout(function () { var box = boxIn(host, said.focus, key); if (box && box.focus) box.focus(); }, 0);
  }
  /** the click handler of the host: the button's action, then what to say and what to repaint */
  function clickHandler(cfg, paintLines, ACTIONS) {
    /* one delegated listener: the button under the press says what to do by its data-act */
    return function onClick(event) {
      var target = event.target.closest('[data-act]');
      if (!target) return;
      var handler = ACTIONS[target.getAttribute('data-act')];
      if (!handler) return;
      var key = target.getAttribute('data-key'),
        said = handler(key, target);
      var action = target.getAttribute('data-act'), answered = !/^(open|group|more|addparty|flowpick|flowback|flowmore|flowown|lineact|refundcust|guessadd|rulechange|ruleback)$/.test(action);
      var kept = answered && paintLines.state.flowKeeps(action, key, said); /* a line the flow drew stays open on its step 3 (the host does not jump to the next line) */
      if (answered) paintLines.state.shown = kept ? key : ''; /* an answer was given: the next line that needs one opens */
      sayReply(cfg, paintLines, key, said);
      cfg.changed(key, answered && !kept && !(said && said.ok === false) ? 'answered' : 'asked');
      focusBox(cfg.host, said, key);
    };
  }
  /**
   * W-26: a new party is added through the CRM's own sheet (cfg.addParty → CBPartyAdd), prefilled with the line's words and kind; the sheet saves into the one party list and answers the new party's id,
   * which then matches the line (the same edit as "Did you mean"). A page with no party list (the no-login demo) has no sheet: the party the line proposes is used as it stands.
   */
  /** a party that already exists but is the wrong side for the line (a supplier for money in, a customer for money out): one sentence, nothing is changed on the line */
  function wrongSide(found, added) {
    var moneyIn = !!(found.line && found.line.credit_minor);
    if (parts.sideFits(added.role, found.line)) return '';
    if (moneyIn) return added.name + ' is a supplier, and this line is money coming in. Pick a customer, or make ' + added.name + ' a customer as well.';
    return added.name + ' is a customer, and this line is money going out. Pick a supplier, or make ' + added.name + ' a supplier as well.';
  }
  function addPartyFor(cfg, key) {
    var found = cfg.controller().view().items.filter(function (one) { return one.key === key; })[0],
      party = found && found.party;
    if (!party) return { ok: false, why: 'That line is gone.' };
    if (!cfg.addParty) return cfg.controller().resolveLine(key);
    cfg.addParty({ name: preview.asWritten(found) || party.name, kind: party.kind === 'customer' ? 'customer' : 'supplier' }, function (added) {
      var wrong = added.picked && wrongSide(found, added);
      var said = wrong ? { ok: false, why: wrong } : added.id ? cfg.controller().editParty(key, { status: 'existing', id: added.id, name: added.name }) : { ok: false, why: added.name + ' was added, but the list did not say which one. Pick it from the list and try again.' };
      if (said.ok && added.picked) said = cfg.controller().resolveLine(key); /* BANK-PICK-PARTY-1: a party that already exists is the whole answer (the engine proposes the receipt or payment with that party, and the open bills); a new party still waits for its account */
      if (!said.ok) cfg.say(said.why);
      cfg.changed(key, 'answered');
    });
    return { ok: true };
  }
  /** the button the person would press next once the selects hold everything the answer needs: 'useacct' (account and tax kind), 'taxuse' (the tax kind alone), else '' */
  function readyAnswer(chosenFor, action, key) {
    var both = (action === 'acct' || action === 'taxkind') && chosenFor('acct', key) && chosenFor('taxkind', key);
    if (both) return 'useacct';
    return action === 'taxkind1' && chosenFor('taxkind1', key) ? 'taxuse' : '';
  }
  /** the account search: hides the options (and groups) of the list beside the box that do not contain the typed words; nothing is chosen or answered by typing */
  function filterAccounts(event) {
    var field = event.target;
    if (!field.getAttribute || field.getAttribute('data-act') !== 'acctfilter') return;
    var words = String(field.value || '').toLowerCase().trim(),
      select = field.parentNode && field.parentNode.querySelector('select[data-act="acct"]');
    if (!select) return;
    Array.prototype.forEach.call(select.querySelectorAll('option'), function (option) {
      if (!option.value) return;
      var show = !words || option.textContent.toLowerCase().indexOf(words) >= 0 || (option.parentNode.label || '').toLowerCase().indexOf(words) >= 0;
      option.hidden = !show;
      option.disabled = !show;
    });
    Array.prototype.forEach.call(select.querySelectorAll('optgroup'), function (group) { group.hidden = !Array.prototype.some.call(group.querySelectorAll('option'), function (option) { return !option.hidden; }); });
  }
  /** the change handler of the host: an account pick, or the account + tax kind answer once both are chosen */
  function changeHandler(cfg, chosenFor, pressing) {
    /* one delegated listener for the selects and inputs: an account pick, or a ready answer */
    return function onChange(event) {
      var field = event.target,
        action = field.getAttribute && field.getAttribute('data-act'),
        key = field.getAttribute && field.getAttribute('data-key');
      if (action === 'acctpick') return pickAccount(cfg, field);
      var ready = readyAnswer(chosenFor, action, key);
      if (ready) return pressing(ready, key); /* everything the answer needs is chosen: no third press */
    };
  }
  /** a box that narrows a list is not work to keep */
  function notWork(field) { return field.type === 'search' || field.getAttribute('data-act') === 'acctfilter'; }
  /** ACC-462: the flow's "+ add an account" / "Something else…" boxes get the one way out (CBSheetKeys.exit): Escape closes the open one and the focus goes back to its opener; the page without the helper keeps its Cancel/Back buttons */
  function wayOut(host, state, pressing) {
    if (!root.CBSheetKeys || !root.CBSheetKeys.exit) return;
    var openKey = function () { return Object.keys(state.flow || {}).filter(function (key) { return state.flow[key].more; })[0]; };
    var opener = function () { return host.querySelector('[data-act="flowmore"][aria-expanded]'); };
    /* closing the box paints the lines again, so an account chosen or words typed and not yet used would be gone: Escape asks first, Stay or Discard */
    var shut = function () { pressing('flowmore', openKey()); };
    root.CBSheetKeys.exit(host, {
      open: function () { return !!openKey(); },
      close: function () { return root.CBUnsaved && root.CBUnsaved.domDirty(host, notWork) ? root.CBUnsaved.askDiscard(shut) : shut(); },
      opener: opener
    });
    /* FIN-170: the box's own Back button (a click) ends the same way the Escape does: the focus goes back to the opener, not the page body */
    host.addEventListener('click', function (event) {
      var back = event.target.closest && event.target.closest('[data-testid="bd-addown-cancel"]');
      if (back) setTimeout(function () { var node = opener(); if (node && node.isConnected && node.focus) node.focus(); }, 0);
    });
  }
  /**
   * mount(cfg) → { paint(), chosenFor }
   *   cfg.host        the element the lines are painted into (clicks and changes are listened for on it)
   *   cfg.controller  () → the CBBankPreview controller now in use
   *   cfg.currency · cfg.country · cfg.addedWords (what an added line says)
   *   cfg.amountText(money)  optional: the host's own money text; the default is moneyText ("AUD 2,200.00")
 *   cfg.entry(key)  the one step of a line the sheet cannot finish: opens its entry (the host's business); cfg.entryWords its button's words
 *   cfg.lineActions(key) → [{ id, label, tid, why }] · cfg.lineAct(key, id)  the host's actions on one line (Ask the party · Add missing · Note), drawn by the flow under "Something else…"
 *   cfg.addBlocker() → { words, html } | null  optional (ACC-518): what holds the host's Add, said under a ready line instead of "Press the Add button"
 *   cfg.addBelow() → words  optional (ACC-447): what the host's Add does, said under a ready line when nothing holds it (a proposing adviser: it goes to the owner to approve)
 *   cfg.say(words)  where a refusal is shown                      cfg.changed(key, 'answered'|'asked')  called after every answer, so the host paints its other panes
   */
  function mount(cfg) {
    var paintLines = painter(cfg);
    var host = cfg.host;
    var chosenFor = function (action, key) { return chosenIn(host, action, key); };
    chosenFor.has = function (action, key) { return !!boxIn(host, action, key); };
    var ACTIONS = actionsOf(cfg, chosenFor, paintLines.taxWordOf, paintLines.says, paintLines.opened, paintLines.state);
    var onClick = clickHandler(cfg, paintLines, ACTIONS);
    /** the press a person would make, made for them */
    function pressing(action, key) {
      onClick({ target: { closest: function () { return { getAttribute: function (name) { return name === 'data-act' ? action : name === 'data-key' ? key : null; } }; } } });
    }
    host.addEventListener('click', onClick);
    host.addEventListener('change', changeHandler(cfg, chosenFor, pressing));
    host.addEventListener('input', filterAccounts); /* bank flow row 40: the search box narrows the account list under it as the person types */
    wayOut(host, paintLines.state, pressing);
    /* UNSAVED-LEAVE-2: words typed in a line's boxes (a new party, an own account, a note) or an account chosen but not yet answered ask before the side menu, Back, reload or a client switch drop them; the account search narrows a list and is not work */
    if (root.CBUnsaved && root.CBUnsaved.watch) root.CBUnsaved.watch(host, { skip: notWork }); host.addEventListener('change', function (event) { if (event.isTrusted && event.target.tagName === 'SELECT') event.target._cbPicked = true; }, true); if (root.CBUnsaved && root.CBUnsaved.form) root.CBUnsaved.form({ key: 'bank-picks:' + (host.id || 'host'), dirty: function () { return Array.prototype.some.call(host.querySelectorAll('select[data-act="acct"],select[data-act="taxkind"],select[data-act="taxkind1"]'), function (box) { return box._cbPicked && !!box.value; }); } }); /* UNS-REAL-3: an account or tax kind CHOSEN on a line (not yet answered with Use this account) is work, even when the page repaints the box */
    return {
      paint: function (model) {
        host.innerHTML = paintLines.linesHtml(model);
      },
      skipBox: paintLines.skipBox,
      chartOf: paintLines.chartOf,
      /** the open row's html for one controller item (the host's list draws the row; this is what opens under it) */
      panel: paintLines.panelHtml,
      flowDraws: function (item, result) { return paintLines.state.flowDraws(item, result); },
      chosenFor: chosenFor
    };
  }

  root.CBBankPreviewUI = { mount: mount, NOT_INCOME_OR_EXPENSE: NOT_INCOME_OR_EXPENSE };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPreviewUI;
})(typeof globalThis !== 'undefined' ? globalThis : this);
