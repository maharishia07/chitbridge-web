/* bank-preview-ui-parts.js — the BUILDERS behind bank-preview-ui.js: the words, questions, boxes and rows of a statement line, each landing on one shared `ctx`.
 * OWNS      the tax and entry words of a line, the questions a held-back line asks (pair · tax invoice · tick · fee tax · GST basis), the one question asked next and the note under a line,
 *           the party box, the account box and the "What is this?" choices, a table row and the box for the rows the file lost, and the statement check in words. It paints what the
 *           controller carries; it works out no money and no tax.
 * SPLIT     the questions a held-back line asks (pair · tax invoice · tick · fee tax · GST basis · loan · receipt · tax kind · which account · which bill) are app/bank-preview-ui-asks.js, loaded before this file (bank web 1130).
 * CALLED BY public/app/bank-preview-ui.js (painter → CBBankPreviewUIParts.build(ctx)); loaded BEFORE it by public/accounts.html and public/bank-demo.html, after app/bank-preview.js
 * FLOW      build(ctx) → each add* function puts its painters on ctx (taxWordOf · entryNote · askedBox · lineNote · partyBox · kindBox · lineRow · rowsHtml · skipBox · checkBox …)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * CONTROLS  the BKS017 codes written in this file are the ones listed in bank-preview-ui.js's header (BKS017-B03 … B22, S04 … S10, I02 · I03): the elements did not change, only the file they are drawn in
 * Split out of bank-preview-ui.js (shrink W2, 2026-11-17): behaviour unchanged.
 */
(function (root) {
  'use strict';
  var preview = root.CBBankPreview;
  var Asks = root.CBBankPreviewUIAsks || (typeof require === 'function' ? require('./bank-preview-ui-asks.js') : null); /* loaded first: app/bank-preview-ui-asks.js — the questions a held-back line asks */
  /** the choice that says a line is neither an income nor an expense (a tax payment, a loan, drawings, a transfer between own accounts): it has no account here, the owner adds it with + Entry */
  var NOT_INCOME_OR_EXPENSE = '__other__';
  /**
   * bank flow row 40: the shop's OWN expense or income ledgers (moved in or added) as answers, grouped under their own parent group; the value of one is its ledger code (the engine lists it: bank-entry own_accounts kind).
   * An engine older than bank-entry v1.154 does not list them (a posted answer would be refused), so none is offered until the adopted engine can.
   */
  function ownLedgersOf(cfg, kind) {
    var engine = root.CBBankEntry,
      probe = engine && typeof engine.whatIsThis === 'function' ? engine.whatIsThis({ country: cfg.country, own_accounts: [{ code: '__probe__', name: 'probe', kind: 'expense' }] }).items || [] : [],
      listsOwn = probe.some(function (item) { return item.id === 'expense' && item.accounts.some(function (one) { return one.code === '__probe__'; }); });
    if (!listsOwn) return [];
    return (cfg.ownAccounts ? cfg.ownAccounts() : []).filter(function (one) { return one.kind === kind; }).map(function (one) { return { role: one.code, code: one.code, name: one.name, group: one.group_name || 'Other' }; });
  }
  /** the options of a list: an item that names a group (the shop's own ledgers) is listed under "Your ledgers · <group>"; the pack's own classes and every other list stay flat, as before */
  function groupedOptions(list, option, escapeHtml) {
    var groups = [];
    list.forEach(function (one) { if (one.group && groups.indexOf(one.group) < 0) groups.push(one.group); });
    return list.filter(function (one) { return !one.group; }).map(option).join('') +
      groups.map(function (name) { return '<optgroup label="' + escapeHtml('Your ledgers · ' + name) + '">' + list.filter(function (one) { return one.group === name; }).map(option).join('') + '</optgroup>'; }).join('');
  }
  /** a line already in the books: who put it there and when, in the check's words; '' for any other line */
  var NOT_BANK_WORDS = 'That receipt was not recorded to the bank, so this line stays open. If it was cash you then paid into the bank, record it as cash banked.';
  function alreadyNote(item, escapeHtml) {
    return item.state === 'in_books' && item.alreadyWhy ? '<span class="bd-why">' + escapeHtml(String(item.alreadyWhy).replace(/\s*\((?:ref )?bank:[^)]*\)/g, '').replace(/\s*\(\s*\)/g, '')) + '</span>' : ''; /* the line's internal reference is not for the reader */
  }
  /** every other thing holding a line back besides its entry and its one question, as tags */
  function otherNeeds(item, tag, escapeHtml) {
    return (item.blockers || [])
      .filter(function (code) {
        return code !== 'no_entry' && code !== item.needs;
      })
      .map(function (code) {
        var why = code === 'balance_break' ? preview.sentenceOf(code) : ''; /* the engine's own sentence, shown beside its label; the tick above clears it */
        return tag('ask', preview.NEEDS_WORDS[code] || code) + (why ? ' <span class="bd-why">' + escapeHtml(why) + '</span>' : '');
      })
      .join(' ');
  }
  /** the pack's tax name and the tax a proposal carries, in words; lands on the one shared `ctx` */
  function addTaxWords(ctx) {
    var cfg = ctx.cfg, amountText = ctx.amountText;
    /** the pack's own word for its tax (CBCountries.meta(country).words.taxName), so no tax name is written here; plain "tax" when the pack says none */
    function taxWordOf() {
      var meta = root.CBCountries && root.CBCountries.meta && root.CBCountries.meta(cfg.country);
      return (meta && meta.words && meta.words.taxName) || 'tax';
    }
    /** FIN-new-1: a rated purchase (door 'bill') waits for the number of whoever charged the tax, then for the books' split; "no tax" is only said after "no number" ('' when the line is not waiting) */
    function billWaitWordsOf(taxRecord, taxWord) {
      if (taxRecord.door !== 'bill') return '';
      var rate = taxWord + (taxRecord.rate ? ' ' + taxRecord.rate + '%' : '');
      if (taxRecord.supplier_answer === 'none') return ' No ' + taxWord + ' credit: no number, so the whole figure is the expense.';
      if (taxRecord.tax_minor) return '';
      return taxRecord.supplier_answer ? (taxRecord.heads ? '' : ' ' + rate + ' is being split by the books.') : ' ' + rate + ' is worked out once you give the number of whoever charged it.';
    }
    /** a tax kind in the pack's own words (the engine's taxKinds list the add sheet offers), the id with spaces when the pack names none: the ONE label wherever a kind is said */
    function kindLabelOf(kindId) {
      var named = ctx.chartOf ? ctx.chartOf().taxKinds.filter(function (one) { return one.id === kindId; })[0] : null;
      return named ? named.name : String(kindId).replace(/_/g, ' ');
    }
    function heldWordsOf(rec) { return { held: ', you hold it', not_asked: ', tax invoice not asked: the credit waits until you confirm it' }[rec.invoice_answer] || ''; } /* FW5-02: "you hold it" only when the owner said it on this purchase */
    /** the tax a proposal carries, in words: tax collected or paid, the invoice it needs, or that no credit is claimed */
    function taxWordsOf(taxRecord) {
      if (!taxRecord) return '';
      var taxWord = taxWordOf();
      if (taxRecord.invoice_answer === 'none') return ' No ' + taxWord + ' credit: you hold no tax invoice.';
      var waiting = billWaitWordsOf(taxRecord, taxWord);
      if (waiting) return waiting;
      if (!taxRecord.tax_minor) return taxRecord.kind ? ' No ' + taxWord + ' (' + kindLabelOf(taxRecord.kind) + ').' : ''; /* W-13: a proposal with no tax still says its tax kind, so a wrong GST-free pick is visible */
      var invoice = taxRecord.invoice && taxRecord.invoice.required ? ', tax invoice required' + heldWordsOf(taxRecord) : '';
      return ' ' + (taxRecord.direction === 'output' ? taxWord + ' collected ' : taxWord + ' ') + amountText(taxRecord.tax_minor) + ' (' + kindLabelOf(taxRecord.kind) + ')' + invoice + '.';
    }
    Object.assign(ctx, { taxWordOf, taxWordsOf, kindLabelOf });
  }
  /** the entry a proposed line would make, in words, and the chart the owner picks from; lands on the one shared `ctx` */
  function transferLegName(cfg, leg, lines, plain) { /* a transfer from a savings ledger's statement: that leg is the statement's account, the 'bank' leg the main bank, each named as the chart names it; any other entry keeps `plain` */
    var own = cfg.statementOwn ? cfg.statementOwn() : null;
    if (!own || !lines.some(function (one) { return String(one.code) === own.code; })) return plain(leg);
    return String(leg.code) === own.code ? own.name : (cfg.accountName && cfg.accountName(leg.code)) || plain(leg);
  }
  function addEntryWords(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, amountText = ctx.amountText, taxWordsOf = ctx.taxWordsOf;
    /** the entry a proposed line would make, in words: each leg's account and amount, and the tax it carries (shown on the row, ready or not) */
    /** a leg's account in words: the pack's role (bank_charges → bank charges), or the name of the shop's own ledger the leg carries by code (a savings account the owner added) */
    function legName(leg) { return (leg.account === 'bank' && cfg.statementName && cfg.statementName()) || chartLegName(leg); /* FW5-03: the bank leg is the account the STATEMENT is for (a second account's saver), named as the chart names it */ }
    function chartLegName(leg) {
      var raw = leg.account != null ? leg.account : leg.code != null ? leg.code : leg.ledger,
        own = (cfg.ownAccounts ? cfg.ownAccounts() : []).filter(function (one) { return String(one.code) === String(raw); })[0];
      var named = !own && cfg.accountName ? cfg.accountName(raw) : '';
      var plain = String(raw == null ? 'account' : raw).replace(/_/g, ' ');
      return own ? own.name : named || root.CBBankWords.keyWords(plain); /* the chart's own name for the account as written; only when the chart has none, the key as words (CBBankWords.keyWords: tax names in capitals) */
    }
    function entryNote(item) {
      if (!item.entry) return '';
      if (item.needs === 'which_account') return '<span class="bd-why bd-entry" data-testid="bd-no-entry">Choose an account to see what goes into the books.</span> '; /* FIN-226: the proposal's own legs (Suppliers) would be refused without an account, so no leg is shown before the answer */
      var moneyIn = !!(item.line && item.line.credit_minor),
        legs = root.CBBankWords.legWords(item.entry.lines, moneyIn, function (leg) { return transferLegName(cfg, leg, item.entry.lines, legName); }).map(function (one) { return one.lead + one.name + ' ' + amountText(one.minor); }).join(' · '); /* FW2-01 (d): in words, the one helper CBBankWords.legWords */
      return '<span class="bd-why bd-entry">' + escapeHtml(legs + '.' + taxWordsOf(item.tax)) + '</span> ';
    }
    /** the chart the owner may pick from, read from the country pack (never a new account): expense and income classes, and the tax kinds */
    function chartOf() {
      var pack = root.CBRegulation && root.CBRegulation.resolve({ country: cfg.country });
      if (!pack) return { expense: [], income: [], taxKinds: [] };
      var entry = root.CBBankEntry, dayText = typeof bkToday === 'function' ? bkToday() : root.CBShopTime ? root.CBShopTime.today() : new Date().toISOString().slice(0, 10); /* utc-ok: only when the shop clock is not loaded */
      var listed = entry && typeof entry.taxKinds === 'function' ? entry.taxKinds(pack, dayText) : []; /* FIN-new-1 + W-67: the engine's ONE list (a rated pack adds its dated rates); an engine without it offers none (the sheet says so), never the pack's zero kinds alone: that list had no taxable kind for India */
      return { expense: (pack.expense_classes || []).concat(ownLedgersOf(cfg, 'expense')), income: (pack.income_classes || []).concat(ownLedgersOf(cfg, 'income')), taxKinds: listed.map(function (one) { return { id: one.id, name: one.name, rate: one.rate }; }) };
    }
    /** `picked` (optional): the value shown selected; the owner still presses the button, nothing is answered by it */
    function optionsOf(list, valueOf, nameOf, picked) {
      var option = function (one) { return '<option value="' + escapeHtml(valueOf(one)) + '"' + (picked && picked === valueOf(one) ? ' selected' : '') + '>' + escapeHtml(nameOf(one)) + '</option>'; };
      return '<option value="">Choose</option>' + groupedOptions(list, option, escapeHtml);
    }
    /** W-18: the pack's SUGGESTION of the tax kind for a line, from its words (the engine's one matcher, CBBankEntry.suggestTaxKind, over the pack's own bank.suggest rows); null when the engine or the pack has none. A suggestion only: it is shown selected with its reason, never answered for the owner. */
    function suggestionOf(item) {
      var pack = root.CBRegulation && root.CBRegulation.resolve({ country: cfg.country }), entry = root.CBBankEntry;
      return pack && entry && typeof entry.suggestTaxKind === 'function' ? entry.suggestTaxKind(pack, item && item.line ? item.line.narration : '') : null;
    }
    Object.assign(ctx, { entryNote, legName, chartOf, optionsOf, suggestionOf, placePosted: (result) => (root.CBBankPlace ? root.CBBankPlace.postedHtml(result.place_of_supply) : '') }); /* placePosted: the sale's state the api kept, from ITS answer after the post (an assumed one says so) */
  }
  /**
   * BANK-TICK-SAME-AGAIN-1: the api asked "Already paid?" (nothing was posted): its own words, then the person's answers. "Same money" is offered ONLY when the api says the earlier receipt went to the bank
   * (result.onBank); a cash, cheque or unknown receipt is never "already recorded": the line stays open and says why in one sentence, because the bank would stay short of the statement.
   */
  function alreadyPaidBox(ctx, item, result) {
    var words = (result.warnings || []).map(function (one) { return one.words || ''; }).filter(Boolean).join(' ');
    var key = ' data-key="' + ctx.escapeHtml(item.key) + '"';
    if (result.duplicated) return '<span class="bd-ask" data-testid="bd-already-paid">' + ctx.escapeHtml(words || result.why) + '</span> ' +
      '<button data-cbsid="BKS017-B56" type="button" class="bd-btn" data-testid="bd-second-payment" data-act="dupsecond"' + key + '>Pay anyway</button> ' +
      '<button data-cbsid="CMP005" type="button" class="bd-btn" data-testid="bd-open-bills" data-act="dupbills"' + key + '>Open the bills</button>';
    var same = result.onBank ? '<button data-cbsid="BKS017-B55" type="button" class="bd-btn" data-testid="bd-same-money" data-act="dupsame"' + key + '>Same money</button> ' : '<span class="bd-why" data-testid="bd-not-bank">' + ctx.escapeHtml(NOT_BANK_WORDS) + '</span> ';
    return (
      '<span class="bd-ask" data-testid="bd-already-paid">' + ctx.escapeHtml(words || result.why) + '</span> ' + same +
      '<button data-cbsid="BKS017-B56" type="button" class="bd-btn" data-testid="bd-second-payment" data-act="dupsecond"' + key + '>A second payment</button>'
    );
  }
  /** what a line says once the adapter answered it: the api's question (nothing was posted), or added, or why not */
  function resultNote(ctx, item, result) {
    if (result.needs === 'which_bill' && result.bill) return ctx.whichBillBox(item, result);
    if (result.needs === 'which_account') return ctx.whichAccountBox(item); if (result.needs === 'held_bill' && ctx.askedBox) return ctx.askedBox(Object.assign({}, item, { needs: 'held_bill' }));
    if (result.needs === 'same_again') return alreadyPaidBox(ctx, item, result);
    if (result.same) return ctx.tag('plain', result.why);
    if (result.ok) return result.held ? ctx.tag('ok', 'Sent to the owner to approve') : ''; /* W-57: the line's state tag already says "Added" (STATE_WORDS.posted): said once, never twice */
    return ctx.tag('bad', 'Not added: ' + result.why, result.code);
  }
  /** the note under a line: the message of a line the sheet cannot finish, the line's note and the engine's own sentence; each function lands on the one shared `ctx` */
  function addLineNote(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, tag = ctx.tag, entryNote = ctx.entryNote, askedBox = ctx.askedBox, dataKey = ctx.dataKey;
    /** what a line says under its state: the entry it would make, the ONE question it asks next, and every other thing holding it back (none is dropped) */
    /** the message of a line the sheet cannot finish (a tax payment, a loan, a transfer between own accounts, a card settlement with tax), ON THE LINE with its one step; the words are the controller's (item.say) or the refusal this line was given */
    function sayBox(item) {
      var words = item.say || ctx.says[item.key];
      if (!words) return '';
      return '<span class="bd-say" role="status" data-testid="bd-line-say" data-line-say="' + escapeHtml(item.key) + '">' + escapeHtml(words) + ' <button data-cbsid="BKS017-B18" type="button" class="bd-btn bd-go" data-act="entry"' + dataKey(item) + '>' + escapeHtml(cfg.entryWords || 'Add it as an entry') + '</button></span>';
    }
    /** after an account was chosen for a line: the same-words lines of the same direction still waiting, and the ONE press that gives them the same answer (never silent) */
    function similarBox(item) {
      var count = ctx.offers && ctx.offers[item.key] && ctx.similarFor ? ctx.similarFor(item.key).length : 0;
      if (!count) return '';
      return '<span class="bd-ask">' + count + (count === 1 ? ' other line says' : ' other lines say') + ' the same, the same way round.</span> <button data-cbsid="BKS017-B08" type="button" class="bd-btn" data-act="similar"' + dataKey(item) + '>Use this for ' + count + ' similar</button>';
    }
    function lineNote(item, result) {
      var moved = item.moveTo && !result && root.CBBankLock ? tag('plain', 'Posts ' + root.CBBankLock.dayText(item.moveTo.next.date, 'short') + ' · ' + item.moveTo.name + ' locked') : ''; /* W15-85 */
      return moved + lineNoteCore(item, result) + (result ? '' : similarBox(item));
    }
    /** the reason a line the rules could not place gives, when nothing else was asked of the person: the engine's words, or what to do */
    function reasonBox(item, asked) {
      if (item.state !== 'needs_you' || asked || item.what) return '';
      return '<span class="bd-why">' + escapeHtml(/^no rule matched$/i.test(item.why || '') ? 'Nothing here says who or what this is.' : item.why || 'Nothing here says who or what this is.') + '</span>';
    }
    /** what a line says once it is neither added nor closed: the entry it would make, the ONE question, every other thing holding it back, the reason and the say-box */
    function lineNoteCore(item, result) {
      if (result) return resultNote(ctx, item, result);
      if (item.state === 'closed') return tag('bad', item.why);
      var done = alreadyNote(item, escapeHtml);
      if (done) return done;
      var asked = askedBox(item),
        others = otherNeeds(item, tag, escapeHtml);
      var guess = guessHead(ctx, item, result);
      return guess + (guess || ctx.inPanel === 'against' ? '' : againstOrLegs(ctx, item)) + (guess || !ctx.guessChange ? '' : ctx.guessChange(item, result)) + placeNote(item) + ctx.sureBox(item, result) + asked + (others ? ' ' + others : '') + reasonBox(item, asked) + sayBox(item);
    }
    const placeNote = (item) => (root.CBBankPlace ? root.CBBankPlace.noteHtml(item) : ''); /* where a money-in line of a state-split pack is supplied, in words (an assumed own state says so); '' for any other line */
    Object.assign(ctx, { sayBox, lineNote, placeNote, sentenceOf: lineSentenceOf, againstSaid: (item) => againstWords(item, ctx.amountText) });
  }
  /** FW-02 (c): the invoice or bill a payment line is set against, when it names a party and a payment kind; null otherwise */
  function againstOf(item) {
    var kind = item.event && { payment_received: 'invoice', payment_made: 'bill' }[item.event.type], who = (item.party && item.party.name) || item.partyName; /* partyName: a party known only by the proposal's id */
    return kind && item.against && item.against[0] && who ? { kind: kind, one: item.against[0], received: kind === 'invoice', who: who } : null;
  }
  /** a payment set against an invoice or a bill, in the owner's words: who paid which and how much of it; '' when the line is not set against one (then the legs are shown as before) */
  function againstWords(item, amountText) {
    var found = againstOf(item), amount = found ? amountText(found.one.amount_minor) : '';
    if (!found) return '';
    var isPart = found.received && found.one.bill_no && +found.one.open_minor > +found.one.amount_minor && root.CBBankWords; /* FW2-01 (b): the engine's part-payment offer carries open_minor; sum-ok: a comparison of two figures the engine sent, nothing is added */
    if (isPart) return found.who + ' paid ' + root.CBBankWords.partOf(found.one.bill_no, amount, amountText(found.one.open_minor)) + '.';
    return (found.received ? found.who + ' paid ' : 'You paid ' + found.who + ' ') + (found.one.bill_no ? found.kind + ' ' + found.one.bill_no + ': ' + amount : amount + ' towards an open ' + found.kind) + '.';
  }
  /** what pressing Add does, in words: a payment against an invoice or bill by name (FW-02 c), else the legs */
  function againstOrLegs(ctx, item) {
    var named = againstWords(item, ctx.amountText);
    return named ? '<span class="bd-why bd-entry" data-testid="bd-against">' + ctx.escapeHtml(named) + '</span> ' : ctx.entryNote(item);
  }
  /** the one-line page of a guess (mock 06, fee proposal): the amount large with the day and the bank's words, the green guess card (the account named, "our guess", the reason without its date (the head has the day) and how many other lines of this file say the same: the Guessed tab's own group), then the effect in words; '' elsewhere */
  function guessHead(ctx, item, result) {
    if (result || item.state !== 'proposed' || item.needs || !item.entry || !ctx.flowHead || !(ctx.cfg.only && ctx.cfg.only())) return '';
    var escapeHtml = ctx.escapeHtml, likeCount = typeof root.bghLikeGroup === 'function' ? root.bghLikeGroup(item.key).keys.length - 1 : 0,
      reasonText = lineSentenceOf(item).replace(/ \([^)]*\d{4}\)/, '').replace(/^./, function (first) { return first.toUpperCase(); }).replace(/\.?$/, '.') + sameCountWords(likeCount),
      leg = accountLegOf(item), accountName = ctx.legName(leg);
    return ctx.flowHead(item) + '<div class="bd-guess-card" data-testid="bd-guess-why"><span class="bd-guess-tick" aria-hidden="true">&#10003;</span><span><b>' + escapeHtml(accountName) + '</b> <em>our guess</em><small>' + escapeHtml(reasonText) + '</small></span></div>' +
      '<p class="bd-effect" data-testid="bd-effect">' + escapeHtml(effectWords(ctx, item, leg, accountName)) + '</p>' + (ctx.guessChange ? ctx.guessChange(item, result) : '');
  }
  function sameCountWords(count) {
    return count > 0 ? ' ' + count + (count === 1 ? ' more line in this file says the same.' : ' more lines in this file say the same.') : '';
  }
  /** the leg that is not the bank's: money in credits the account, money out debits it */
  function accountLegOf(item) {
    var moneyIn = !!(item.line && item.line.credit_minor);
    return item.entry.lines.filter(function (leg) { return moneyIn ? !!leg.cr_minor : !!leg.dr_minor; })[0] || item.entry.lines[0];
  }
  /** "Bank charges A$10.00 · paid from the bank A$10.00 · No GST": what pressing the button does, with no Dr/Cr */
  function effectWords(ctx, item, leg, accountName) {
    var moneyIn = !!(item.line && item.line.credit_minor), taxText = ctx.taxWordsOf(item.tax).replace(/ \([^)]*\)/, '').replace(/^\s+|\.$/g, '');
    return accountName + ' ' + ctx.amountText(leg.dr_minor || leg.cr_minor) + ' · ' + (moneyIn ? 'paid into the bank ' : 'paid from the bank ') + ctx.amountText(item.line.credit_minor || item.line.debit_minor) + (taxText ? ' · ' + taxText : '');
  }
  /** the engine's own reason for a proposal as one sentence ("narration says \"X\" — card takings paid to the bank" is the engine's; a line it could not read says what to do) */
  function lineSentenceOf(item) {
    if (!item.what && /^no rule matched$/i.test(item.why || '')) return 'Nothing here says who or what this is.';
    return String(item.why || '').replace(/^narration says "[^"]*" — /i, 'Looks like ');
  }
  /** does a party's kind fit the direction of a line? money in does not come from a supplier, money out does not go to a customer; an unknown kind fits (the engine proposed it). The one reader of this rule (also the add sheet's wrongSide). */
  function sideFits(kind, line) {
    var moneyIn = !!(line && line.credit_minor);
    return !(moneyIn && kind === 'supplier') && !(!moneyIn && kind === 'customer');
  }
  /** walk row 47: a line in a locked month offers no party to add (the lock is said on the line): its party, if any, is only named */
  function closedPartyBox(item, escapeHtml) {
    return item.party ? '<span class="bd-why">Party: ' + escapeHtml(item.party.name) + '</span>' : '';
  }
  /** a new party, and the account a line nothing explained is given; each function lands on the one shared `ctx` */
  function addParties(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey, chartOf = ctx.chartOf, optionsOf = ctx.optionsOf, waits = (item) => (item.state === 'needs_you' && !item.entry) || !!(ctx.guessOpen && ctx.guessOpen(item)); /* waits for an answer: unanswered, or Change is open over its guess */
    /** BANK-KNOWN-PARTY-1: a party the engine already knows is the label, and (on a line still needing you) ONE button that gives the line to it: the `resolve` act = resolveLine(key), the call the add sheet ends with; nothing is posted by the press */
    function existingPartyBox(item, party) {
      var label = '<span class="bd-why">Party: ' + escapeHtml(party.name) + '</span>', controller = cfg.controller();
      if (!waits(item) || !sideFits(party.kind, item.line) || (controller.answered && controller.answered(item.key))) return label;
      return label + ' <button data-cbsid="BKS017-B57" type="button" class="bd-btn" data-act="resolve" data-testid="bd-use-party" data-key="' + escapeHtml(item.key) + '">Use this party</button>';
    }
    function partyBox(item) {
      var party = item.party;
      if (party && party.status === 'existing') return existingPartyBox(item, party);
      if (!party || party.status !== 'new') return party ? '<span class="bd-why">Party: ' + escapeHtml(party.name) + '</span>' : '';
      var meant = (item.didYouMean || [])
        .map(function (one) {
          return '<button data-cbsid="BKS017-B03" type="button" class="bd-btn bd-meant" data-act="meant" data-key="' + escapeHtml(item.key) + '" data-id="' + escapeHtml(one.id) + '" data-name="' + escapeHtml(one.name) + '">Use ' + escapeHtml(one.name) + '</button>';
        })
        .join(' ');
      return (
        '<span class="bd-party"><b>New party:</b> <button data-cbsid="BKS017-B07" type="button" class="bd-btn" data-act="addparty" data-testid="bd-add-party" data-key="' + escapeHtml(item.key) + '">+ Add as ' + (party.kind === 'customer' ? 'customer' : 'supplier') + '</button> ' + (meant ? '<span class="bd-why">Did you mean</span> ' + meant : '') + '</span>'
      );
    }
    /** B5-04: for a line nothing explained: money out goes to an expense class, money in to an income class, and BOTH name their tax kind (the pack's, never a default); the answer goes through resolve() */
    function accountBox(item, force) {
      if (!force && !waits(item)) return ''; /* force: a rule check's Change */
      var out = item.line.debit_minor > 0,
        chart = chartOf(),
        key = escapeHtml(item.key),
        none = '<option value="' + NOT_INCOME_OR_EXPENSE + '">' + (out ? 'Not an expense (tax, loan, drawings, transfer)' : 'Not income (loan, capital, transfer)') + '</option>';
      return (
        '<span class="bd-party"><b>Or an account:</b> ' + (chart.expense.concat(chart.income).some(function (one) { return one.group; }) ? '<input data-cbsid="BKS017-I04" class="bd-inp" type="search" aria-label="Search your ledgers" placeholder="Search your ledgers" data-act="acctfilter" data-testid="bd-acct-search" data-key="' + key + '"> ' : '') + '<label>Account <select data-cbsid="BKS017-S05" class="bd-inp" aria-label="Account" data-act="acct" data-key="' + key + '">' +
        optionsOf(out ? chart.expense : chart.income, function (one) { return one.role; }, function (one) { return one.name; }, (ctx.picks[item.key] || {}).account).replace('</option>', '</option>' + none) + '</select></label> ' + '<label>' + escapeHtml(ctx.taxWordOf()) + ' <select data-cbsid="BKS017-S06" class="bd-inp" aria-label="' + escapeHtml(ctx.taxWordOf()) + ' kind" data-act="taxkind" data-key="' + key + '">' + optionsOf(chart.taxKinds, function (one) { return one.id; }, function (one) { return one.name; }, (ctx.picks[item.key] || {}).tax_kind) + '</select></label> ' +
        '<button data-cbsid="BKS017-B08" type="button" class="bd-btn" data-act="useacct" data-key="' + key + '">Use this account</button></span>'
      );
    }
    Object.assign(ctx, { partyBox: (item) => (item.state === 'closed' ? closedPartyBox(item, escapeHtml) : partyBox(item)), accountBox });
  }
  /** one choice of "What is this?" (a step each from the engine's own closed list CBBankEntry.whatIsThis, the one resolve() uses; the screen lists nothing of its own, an answer goes to resolveLine) and the box that adds an own account; each function lands on the one shared `ctx` */
  function addChoices(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, dataKey = ctx.dataKey, chartOf = ctx.chartOf, optionsOf = ctx.optionsOf;
    /** the savings (or other own) account a transfer goes to does not exist yet: its name and one press make it, then the line is answered with it */
    function addOwnBox(key) {
      return '<input data-cbsid="BKS017-I03" class="bd-inp" type="text" maxlength="60" data-testid="bd-addown-name" aria-label="' + CBBankWords.say('newSavings') + '" placeholder="+ add a savings account: name" data-act="addownname" data-key="' + key + '"> <button data-cbsid="BKS017-B20" type="button" class="bd-btn" data-testid="bd-addown" data-act="addown" data-key="' + key + '">Add it</button> <button data-cbsid="BKS017-B47" type="button" class="bd-btn bd-link" data-testid="bd-addown-cancel" data-act="flowmore" data-key="' + key + '">Back</button> ';
    }
    /** a choice that asks WHICH of several accounts: its list sits right under it (the one rule, shared by the buttons and the flow's cards) */
    function choiceNeedsPick(choice) { return choice.id === 'sales_return' || (choice.ask === 'account' && choice.accounts.length > 1); } /* a refund asks which customer first */
    /** the attributes a choice's press carries: its kind, its one account (when it has only one), and that it must first be told which (when it has several) */
    function kindAttrs(choice) {
      var single = choice.ask === 'account' && !choiceNeedsPick(choice);
      return ' data-kind="' + escapeHtml(choice.id) + '"' + (choiceNeedsPick(choice) ? ' data-pick="1"' : '') + (single ? ' data-acct="' + escapeHtml(choice.accounts[0].role || choice.accounts[0].code) + '"' : '');
    }
    /** one choice of "What is this?": its button, and (a choice that needs an account) its list right UNDER the button, then the new-account box for a transfer */
    function choiceHtml(choice, key) {
      var pick = choiceNeedsPick(choice),
        button = '<button data-cbsid="BKS017-B19" type="button" class="bd-btn" data-act="kind" data-key="' + key + '"' + kindAttrs(choice) + '>' + escapeHtml(choice.words) + '</button>';
      var note = choice.note ? '<span class="bd-why" data-testid="bd-choice-note">' + escapeHtml(choice.note) + '</span>' : ''; /* the engine's own caution for this answer (drawings: a company may need a director loan or a dividend instead) */
      if (!pick) return '<span class="bd-choice">' + button + note + '</span>';
      var chosen = optionsOf(choice.accounts, function (entry) { return entry.role || entry.code; }, function (entry) { return entry.name; }).replace('>Choose<', '>Choose the account<'),
        list = '<select data-cbsid="BKS017-S10" class="bd-inp" aria-label="' + escapeHtml('Account for: ' + choice.words) + '" data-act="kindacct-' + escapeHtml(choice.id) + '" data-key="' + key + '">' + chosen + '</select>';
      return '<span class="bd-choice">' + button + list + (choice.id === 'transfer' && cfg.addOwn ? addOwnBox(key) : '') + '</span>';
    }
    Object.assign(ctx, { choiceHtml, choiceNeedsPick, kindAttrs, addOwnBox });
  }
  /** the "What is this?" question of a line nothing explained; each function lands on the one shared `ctx` */
  function addKinds(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, choiceHtml = ctx.choiceHtml;
    /** the answer to HIGHLIGHT as our guess: only when the engine names the words of the bank line it matched (what.word); a kind with no reason is not a guess (DESIGN-REVIEW 4.6) */
    function guessKind(item) { return item && item.what && item.what.word ? item.what.kind : null; }
    /** the "What is this?" choices the engine lists for this line, or null when the line is not one nothing explained */
    function listedKinds(item, changing) {
      var engine = root.CBBankEntry;
      if ((!changing && (item.state !== 'needs_you' || item.entry)) || !engine || !engine.whatIsThis) return null;
      return engine.whatIsThis({ country: cfg.country, own_accounts: cfg.ownAccounts ? cfg.ownAccounts() : [], statement_account: cfg.statementOwn ? cfg.statementOwn() : undefined }).items || [];
    }
    /** the choices as html, the one the pack's words already name leading and marked, so it is one press (l16-bank-rules) */
    function kindList(item, listed) {
      var out = item.line.debit_minor > 0,
        said = guessKind(item);
      return listed
        .filter(function (choice) {
          return choice.id !== 'other_income' && (choice.id !== 'expense' || out) && (choice.side === 'both' || choice.side === (out ? 'out' : 'in'));
        })
        .sort(function (left, right) { return (right.id === said) - (left.id === said); });
    }
    function kindChoices(item, listed, key) {
      var said = guessKind(item);
      return kindList(item, listed)
        .map(function (choice) { return (choice.id === said && !ctx.inPanel ? '<span class="bd-ask bd-looks" data-testid="bd-looks-' + escapeHtml(choice.id) + '">' + escapeHtml(preview.looksLike(item) || 'Looks like:') + '</span>' : '') + choiceHtml(choice, key); });
    }
    /** ONE short question, then the choices as buttons (the engine's own closed list, for this side of the line) */
    function kindBox(item) {
      var listed = listedKinds(item);
      if (!listed) return '';
      var key = escapeHtml(item.key),
        choices = kindChoices(item, listed, key);
      if (choices.length && !ctx.opened[item.key]) choices.push('<span class="bd-choice"><button data-cbsid="BKS017-B33" type="button" class="bd-btn" data-act="more" data-key="' + key + '">Someone or something else</button></span>');
      return choices.length ? '<span class="bd-party"><span class="bd-ask">What is this?</span><span class="bd-choices">' + choices.join('') + '</span></span>' : '';
    }
    Object.assign(ctx, { kindBox, listedKinds, kindList, guessKind });
  }
  /** which state a row is painted in and which row is open; each function lands on the one shared `ctx` */
  function addRowState(ctx) {
    var cfg = ctx.cfg;
    /** the state a row is painted in: what happened to it when added, else its state; a proposal something still holds back is never painted "Ready to add" */
    function stateKeyOf(item, result) {
      if (result) return result.same ? 'in_books' : result.ok ? 'posted' : result.needs === 'same_again' ? 'check' : 'failed'; /* "Same money": already in the books; the api's question: needs the person */
      return item.state === 'proposed' && ctx.lineHeld(item) ? 'check' : item.state;
    }
    /** a line still waiting for a person: no result yet, not in the books, and not a proposal ready to post */
    function needsAnswer(item, results) {
      return !results[item.key] && item.state !== 'in_books' && !(item.state === 'proposed' && item.ready);
    }
    /** the ONE row that is open: the person's own choice, else the first line that needs an answer (a line held only for the GST basis waits for that question, not for a row) */
    function openKeyOf(items, results) {
      var only = cfg.only ? cfg.only() : '';
      if (only) return only;
      if (ctx.shown && items.some(function (item) { return item.key === ctx.shown; })) return ctx.shown;
      var first = items.filter(function (item) { return needsAnswer(item, results) && item.needs !== 'gst_basis'; })[0];
      return first ? first.key : '';
    }
    Object.assign(ctx, { stateKeyOf, needsAnswer, openKeyOf });
  }
  /** the pieces of a table row: its button, hint, open boxes, note, payee and state tag; each function lands on the one shared `ctx` */
  function addRowPieces(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, amountText = ctx.amountText, tag = ctx.tag, partyBox = ctx.partyBox, accountBox = ctx.accountBox, kindBox = ctx.kindBox, lineNote = ctx.lineNote, stateKeyOf = ctx.stateKeyOf, needsAnswer = ctx.needsAnswer, openKeyOf = ctx.openKeyOf;
    /** the Answer / Details / Close button of a row; none while the host answers ONE line */
    function toggleHtml(item, open, waiting) {
      if (cfg.only && cfg.only()) return '';
      return ' <button data-cbsid="BKS017-B34" type="button" class="bd-btn bd-open" data-act="open" data-key="' + escapeHtml(item.key) + '" aria-expanded="' + open + '">' + (open ? 'Close' : waiting ? 'Answer' : 'Details') + '</button>';
    }
    /** the one-line hint under a closed row whose words the pack already read */
    function hintHtml(item, open, result) {
      return !open && !result && item.what && preview.looksLike(item) ? '<div class="bd-sub bd-hint" data-testid="bd-hint"><span class="bd-ask">' + escapeHtml(preview.looksLike(item)) + '</span> ' + ctx.entryNote(item) + '</div>' : '';
    }
    /** the boxes under an open row: the "What is this?" choices, the party and the account boxes once the person said it is something else, and why the last answer failed */
    function openBoxes(item) {
      if (item.needs === 'which_liability') return item.resolveWhy ? tag('bad', item.resolveWhy) : ''; /* the engine asked which tax: that question is the whole answer, no second "What is this?" beside it */
      var kind = kindBox(item);
      return kind + partyBox(item) + accountBox(item) + (ctx.invoiceBox ? ctx.invoiceBox(item) : '') + (item.resolveWhy ? tag('bad', item.resolveWhy) : ''); /* the receipt's "Which invoice did they pay?" is on the sheet's open row too, not only the panel (signed-in walk 5 Dec: Ready row, no picker) */
    }
    /** what sits under a row's state: the hint, else the open boxes and the line's note */
    function subHtml(item, result, open) {
      var hint = hintHtml(item, open, result);
      if (hint) return hint;
      if (!open && !result) return '';
      var flowed = open && item.needs !== 'which_liability' ? ctx.flowHtml(item, result) || (ctx.ruleFitHtml ? ctx.ruleFitHtml(item, result) : '') : ''; /* W-116: the open line asks one question at a time; the old boxes and notes are the flow's steps now. A rule that only part fits ends in Use it anyway · Change · Back on the sheet row too, never a lone Close (bank-show finding 3) */
      if (flowed) return '<div class="bd-sub">' + flowed + '</div>';
      return '<div class="bd-sub">' + (open ? openBoxes(item) : '') + lineNote(item, result) + '</div>';
    }
    /** the bank's words, with the party's name first once the party is known */
    function payeeCell(item, line) {
      return item.party && item.party.status === 'existing' && item.party.name ? '<b class="bd-payee">' + escapeHtml(item.party.name) + '</b> <span class="bd-bank">' + escapeHtml(line.narration) + '</span>' : escapeHtml(line.narration);
    }
    /** the state tag of a row */
    function stateTag(stateKey) {
      return tag(stateKey === 'posted' ? 'ok' : stateKey === 'proposed' ? 'go' : stateKey === 'in_books' ? 'plain' : 'ask', preview.STATE_WORDS[stateKey] || 'Needs you');
    }
    Object.assign(ctx, { toggleHtml, subHtml, payeeCell, stateTag });
  }
  /** one table row and the lines in the order a person works them; each function lands on the one shared `ctx` */
  function addRows(ctx) {
    var cfg = ctx.cfg, escapeHtml = ctx.escapeHtml, amountText = ctx.amountText, tag = ctx.tag;
    var stateKeyOf = ctx.stateKeyOf, needsAnswer = ctx.needsAnswer, openKeyOf = ctx.openKeyOf, toggleHtml = ctx.toggleHtml, subHtml = ctx.subHtml, payeeCell = ctx.payeeCell, stateTag = ctx.stateTag;
    /** a row: its figures and state on one line; the questions only while it is the open row */
    function lineRow(item, results, openKey) {
      var line = item.line,
        result = results[item.key],
        stateKey = stateKeyOf(item, result),
        open = item.key === openKey,
        waiting = needsAnswer(item, results);
      return (
        '<tr class="bd-row bd-s-' + escapeHtml(stateKey) + (open ? ' bd-is-open' : '') + '" data-line="' + escapeHtml(item.key) + '"><td class="bd-d">' + escapeHtml(preview.dateText(line.date, 'short')) + '</td><td class="bd-n">' + payeeCell(item, line) + '</td>' +
        '<td class="bd-m">' + (line.debit_minor ? escapeHtml(amountText(line.debit_minor)) : '') + '</td><td class="bd-m">' + (line.credit_minor ? escapeHtml(amountText(line.credit_minor)) : '') + '</td>' +
        '<td class="bd-st">' + stateTag(stateKey) + toggleHtml(item, open, waiting) + subHtml(item, result, open) + '</td></tr>'
      );
    }
    /** the lines in the order a person works them: waiting for an answer, then what just happened, then the ready ones and the ones already in the books, each of those two folded under one row */
    function rowsHtml(items, results) {
      var openKey = openKeyOf(items, results), only = cfg.only && cfg.only();
      var waiting = [], done = [], ready = [], booked = [];
      items.forEach(function (item) {
        (only || needsAnswer(item, results) ? waiting : results[item.key] ? done : item.state === 'in_books' ? booked : ready).push(item);
      });
      function fold(list, name, words) {
        if (!list.length) return '';
        var shown = ctx.groups[name] || list.some(function (item) { return item.key === openKey; });
        return '<tr class="bd-group"><td colspan="5"><button data-cbsid="BKS017-B35" type="button" class="bd-btn" data-act="group" data-g="' + name + '" aria-expanded="' + !!shown + '">' + escapeHtml(words + ' · ' + list.length + (list.length === 1 ? ' line' : ' lines')) + '</button></td></tr>' +
          (shown ? list.map(function (item) { return lineRow(item, results, openKey); }).join('') : '');
      }
      return [waiting, done].map(function (list) { return list.map(function (item) { return lineRow(item, results, openKey); }).join(''); }).join('') + fold(ready, 'ready', 'Ready to add') + fold(booked, 'booked', 'Already in your books');
    }
    Object.assign(ctx, { lineRow, rowsHtml });
  }
  /** the box for the rows the file lost; lands on the one shared `ctx` */
  function addSkipBox(ctx) {
    var escapeHtml = ctx.escapeHtml;
    /** B5-06: every row the file lost, by its row number, and every other warning the reader made; never hidden */
    function skipBox(model) {
      var parsed = model.parsed || {},
        skipped = parsed.skipped || [],
        other = (parsed.warnings || []).filter(function (words) {
          return !/ skipped$/.test(words);
        });
      if (!skipped.length && !other.length) return '';
      var rows = skipped.map(function (one) { return '<li class="bd-skip-row"><b>Row ' + one.row + ' was not read:</b> ' + escapeHtml(one.why) + '</li>'; }).concat(other.map(function (words) { return '<li>' + escapeHtml(words) + '</li>'; })).join('');
      return (
        '<div class="bd-skip" role="alert" data-testid="bd-skip"><p><b>' + (skipped.length ? skipped.length + (skipped.length === 1 ? ' row' : ' rows') + ' of your file ' + (skipped.length === 1 ? 'was' : 'were') + ' not read.' : 'The reader noted:') + '</b>' +
        (skipped.length ? ' Check them against the bank. The reconciliation cannot say tied while a row is missing.' : '') + '</p><ul>' + rows + '</ul></div>'
      );
    }
    ctx.skipBox = skipBox;
  }
  /** the statement check, in words: each finding's sentence, a tick on what the owner must confirm, "Use it anyway" on what the owner may override, the account to choose, and the all-done summary */
  function addCheck(ctx) {
    var escapeHtml = ctx.escapeHtml;
    function button(item, label) {
      return ' <button data-cbsid="BKS017-B16" type="button" class="bd-btn" data-act="chk" data-key="' + escapeHtml(item.code) + '">' + escapeHtml(label) + '</button>';
    }
    function pickOf(item) {
      var choices = (item.choose_from || []).map(function (one) { return '<option value="' + escapeHtml(one.id) + '">' + escapeHtml(one.name + (one.masked ? ' ' + one.masked : '')) + '</option>'; });
      return choices.length ? ' <select data-cbsid="BKS017-S09" class="bd-inp" aria-label="Which account" data-act="acctpick"><option value="">Choose</option>' + choices.join('') + '</select>' : '';
    }
    function findingBox(item) {
      var open = !item.confirmed && item.level === 'confirm' ? button(item, 'Yes, go on') : '';
      var anyway = !item.confirmed && item.level === 'refuse' && item.override ? button(item, 'Use it anyway') : '';
      return '<p class="bd-find bd-' + escapeHtml(item.level) + '" data-testid="bd-check-' + escapeHtml(item.code) + '">' + escapeHtml(item.why) + open + anyway + pickOf(item) + '</p>';
    }
    function checkBox(model) {
      var check = model.check;
      if (!check) return '';
      var all = check.already && check.already.all ? '<p class="bd-find bd-info" data-testid="bd-check-all">' + escapeHtml(check.already.summary) + '</p>' : '';
      return '<div class="bd-check" role="status">' + (check.items || []).filter(function (item) { return item.level !== 'info' || !item.confirmed; }).map(findingBox).join('') + all + '</div>';
    }
    ctx.checkBox = checkBox;
  }
  /** put every painter of a statement line on the one shared `ctx` (the order matters: each builder reads what the ones before it put there) */
  function build(ctx) {
    addTaxWords(ctx);
    addEntryWords(ctx);
    Asks.build(ctx);
    addLineNote(ctx);
    addParties(ctx);
    addChoices(ctx);
    addKinds(ctx);
    addRowState(ctx);
    addRowPieces(ctx);
    addRows(ctx);
    addSkipBox(ctx);
    addCheck(ctx);
  }
  root.CBBankPreviewUIParts = { build: build, againstWords: againstWords, sideFits: sideFits, NOT_INCOME_OR_EXPENSE: NOT_INCOME_OR_EXPENSE, alreadyPaidBox: alreadyPaidBox };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPreviewUIParts;
})(typeof globalThis !== 'undefined' ? globalThis : this);
