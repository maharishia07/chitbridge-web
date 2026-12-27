/* bank-preview.js — BANK STATEMENT → BOOKS, the ONE module: load → match → proposals → preview → confirm with reach → post.
 * OWNS      the flow of reading a statement on the device, putting each line against the books, showing the books AS THEY WILL READ once the ready lines are in
 *           (nothing saved), the confirm popup that says what the press will reach, and posting the confirmed lines ONE AT A TIME through an INJECTED post adapter.
 *           The demo page (public/bank-demo.html) and the app (public/app/cap-bank-post.js) differ ONLY in that adapter.
 * SPLIT     a line's words and its shape (STATE_WORDS · NEEDS_WORDS · moneyText · dateText · lineOf) are app/bank-preview-line.js, loaded before this file (shrink W2, 2026-11-17); what a press reaches and the popup words are app/bank-preview-reach.js, and how a press hands the ready lines to the post adapter (twins, runs of one call, the adapter's reply) is app/bank-preview-post.js, both also loaded before it.
 * CALLED BY public/app/bank-demo.js (the no-login showcase) · later the Bank view (cap-bank.js) through one call-in.
 * FLOW      create(opts) → load(text) → recon.parse · recon.match · recon.suggest → project.project() → view() → confirmText() → CBLabKit.confirm → postReady(onLine) → read again
 * CARD      16-finance/bank-reconciliation-and-bank-rail   (requirement: docs 16-finance/BANK-TO-BOOKS-REQUIREMENT.md, "Critic 14 Nov")
 *
 * ⭐ THE PAGE COMPUTES NO MONEY. Matching and proposals are CBBankRecon's (match · suggest), the books-after, the reconciliation, each line's state and its client_ref
 *   are CBBankProject.project()'s, the proposed entry is the one posting.post composed inside suggest(). This file only moves carried figures and paints them.
 *   The reach popup reads project().totals and counts; when the engine says nothing the popup says so (a sum here would be a second calculation).
 * ⭐ NEVER GUESSED. A line with no entry (no account, no party known) is "Needs you" and never posted; a blocker 'gst_basis' is asked as a question (cash or accrual,
 *   once), never defaulted. No new chart account in v1: an account comes from the existing chart.
 * ⭐ ONE LINE AT A TIME. Each ready line is one adapter call with its own client_ref (the engine's bank:<fingerprint>-<n>); a failure is shown on ITS line and the others
 *   go on. A line in a closed month is refused BEFORE the press, named, and counted in the popup. A NEW party (parties_to_create, with did_you_mean) is made by the
 *   adapter FIRST (app: the CRM party door; demo: the on-screen list); if that fails, that line fails with the reason.
 * ⭐ THE ENGINE CONTRACT (engines branch feat/bank-to-books-engine, src/bank-project.js; every read of it is in this file's lineOf_ and run):
 *   project(lines, proposals, { currency, opening_minor, ledger, statement: { currency, opening_minor, closing_minor }, account }) → { ok, currency, lines[], ledger[], brs, totals,
 *   counts, parties_to_create[] } | { ok: false, code, why }. Amounts are money values { amount_minor, currency }. line: { i, state, ready, blockers[], why, entry, party, ref }.
 */
(function (root) {
  'use strict';
  var BankWords = root.CBBankWords || (typeof require === 'function' ? require('./bank-words.js') : null); /* loaded first: app/bank-words.js — the Bank page's repeated sentences */
  var Line = root.CBBankPreviewLine || (typeof require === 'function' ? require('./bank-preview-line.js') : null); /* loaded first: app/bank-preview-line.js — a line's words and its shape */
  var Reach = root.CBBankPreviewReach || (typeof require === 'function' ? require('./bank-preview-reach.js') : null); /* loaded first: app/bank-preview-reach.js — what a press reaches, the popup's words */
  var readyItems = Reach.readyItems, reachOf = Reach.reachOf, confirmWords = Reach.confirmWords;
  var Post = root.CBBankPreviewPost || (typeof require === 'function' ? require('./bank-preview-post.js') : null); /* loaded first: app/bank-preview-post.js — how a press hands the ready lines to the post adapter */
  var postOne = Post.postOne, markTwins_ = Post.markTwins, runFrom_ = Post.runFrom, postRun_ = Post.postRun;
  var STATE_WORDS = Line.STATE_WORDS,
    NEEDS_WORDS = Line.NEEDS_WORDS,
    minorOf = Line.minorOf,
    moneyText = Line.moneyText,
    dateText = Line.dateText,
    lineOf_ = Line.lineOf;
  var MAX_FILE_BYTES = 2 * 1024 * 1024, MATCH_WINDOW_DAYS = 3;
  /* ── the controller's steps, each on its own: they take the options and the one state object `preview`, so create() only joins them ── */
  /** the words for why the page cannot work yet (the engine did not load); null when it can */
  function engineRefusal(opts) {
    var parts = opts.engine || {};
    var loaded = parts.recon && parts.recon.parse && parts.recon.match && parts.recon.suggest && parts.project && parts.project.project;
    return loaded ? null : 'The books engine for this page has not loaded, so nothing can be checked here yet.';
  }
  /**
   * the books' answer for every statement line: { held, near }.
   *   held  the line numbers the books already hold: match() found them, or the person PAIRED the line with a books entry (preview.pairs, by the line's ref) — { index: true }
   *   near  B5-02: for every other line, the unmatched books entries with the same amount and side nearby (the engine's nearMatches, 45 days), { index: [entry] }. Such a line is "may already be in
   *         your books", never ready: a cheque that cleared late, or one of two equal amounts, would otherwise be proposed again and posted twice. A pair the person made takes its entry out of
   *         every other line's list; "it is new" (preview.notMatch) takes the line out of the question.
   */
  function booksPass(opts, preview, lines, refs, bookLines) {
    var recon = opts.engine.recon,
      pairing = opts.pairing ? opts.pairing(lines) : {},
      found = recon.match(lines, bookLines, { window_days: MATCH_WINDOW_DAYS, line_refs: pairing.line_refs, posted: pairing.posted }),
      held = {},
      taken = {};
    found.matched.forEach(function (pair) {
      pair.stmt.forEach(function (index) {
        held[index] = true;
      });
    });
    lines.forEach(function (line, index) {
      var entryId = preview.pairs[refs[index]];
      if (entryId == null || held[index]) return;
      held[index] = true;
      taken[entryId] = true;
    });
    var open = (found.unmatched_stmt || []).filter(function (line) {
        return !held[line.i] && !preview.notMatch[refs[line.i]];
      }),
      free = (found.unmatched_ledger || []).filter(function (entry) {
        return !taken[entry.id];
      });
    return { held: held, near: recon.nearMatches ? recon.nearMatches(open, free, {}) : {} };
  }
  /** the proposal for one line the books lack: what suggest() says, or, once the owner has answered the line, what CBBankEntry.resolve() composes from the answer (the same path, one taught rule) */
  function proposalFor(opts, preview, line, ref) {
    return Line.billsUsed(preview, opts, Line.cardUsed(preview, Line.lockHold(proposalCore_(opts, preview, line, ref), line, opts, preview), opts.currency));
  }
  function proposalCore_(opts, preview, line, ref) {
    /* the person's tick (B5-01) and word on the tax invoice (B5-03) for THIS line ride into the same engine call */
    var suggestOpts = Object.assign({}, opts.suggestOpts, preview.answers, { learned: Line.learnedWith(opts, preview.taught, ref), confirmed: !!preview.ticks[ref], tax_invoice: preview.invoice[ref], fee_tax: preview.feeTax[ref], interest_minor: preview.interest[ref], supplier: preview.supplier[ref], heads: preview.heads[ref], place_of_supply: Line.placeFor(opts, preview, ref) }), /* FIN-new-1: the supplier's number (or none) and the BOOKS' split of the tax, for a rated pack's purchase line */
      asked = preview.resolved[ref],
      entry = opts.engine.entry;
    suggestOpts.card_sales = Line.cardSalesLeft(suggestOpts.card_sales, preview.cardUsed, opts.currency); /* W-56: running open across the lines */
    if (preview.receipt[ref]) suggestOpts.receipts = (opts.suggestOpts.receipts || []).filter(function (one) { return one.ref === preview.receipt[ref]; }); /* BB-P1-1: the receipt the owner said the bank returned */
    var proposal = Line.withBillPick(Line.withRuleInvoice(opts.engine.recon.suggest(line, suggestOpts), opts.engine.recon, line, suggestOpts, preview.invoice[ref]), preview.billPick[ref], opts.currency);
    delete preview.taught[ref];
    if (!asked || !entry || !entry.resolve) return holdProposal_(proposal, opts, preview, ref, line);
    var answers = { party: asked.party && asked.party.id, party_name: asked.party && asked.party.name, kind: asked.kind, account: asked.account, tax_kind: asked.tax_kind, sale: asked.sale };
    var resolved = entry.resolve(line, answers, Object.assign({}, suggestOpts, { learned: [], at: new Date().toISOString() })); /* FIN-194: the answer is this line's ONLY rule (a kept, dated one beat it). The taught rule is kept by the host ONLY when Add posts the line */
    if (resolved.ok === false) {
      preview.resolveRefusal[ref] = resolved.why; /* the engine's side refusal already names the way out (engines 1.159.0, 9d) */
      return proposal;
    }
    delete preview.resolveRefusal[ref], resolved = Line.asAnswered(entry, answers, resolved, suggestOpts);
    Reach.teach(preview, ref, resolved.taught && Line.taughtWith(resolved.taught, preview.invoice[ref]));
    return holdProposal_(Line.withBillPick(resolved, preview.billPick[ref], opts.currency), opts, preview, ref, line);
  }
  /** the statement as the engine's project() reads it: its currency is what the FILE or the person said (B5-05), its balances and the rows the reader skipped */
  function statementOf_(opts, parsed) {
    var stated = (opts.statementCurrency && opts.statementCurrency()) || parsed.currency || null;
    return { currency: stated, opening_minor: parsed.opening_minor, closing_minor: parsed.closing_minor, skipped: parsed.skipped || [] };
  }
  /** match against the books, a proposal for each line the books lack (null for a line already there), then the engine's preview of it all */
  function projectNow(opts, preview) {
    preview.cardUsed = 0; preview.billUsed = {};
    var books = opts.ledger(),
      lines = preview.parsed.lines,
      account = opts.account,
      refs = opts.engine.project.refsOf(lines, account, lines),
      pass = booksPass(opts, preview, lines, refs, books.lines);
    /* the statement check runs BEFORE any line is worked: a refusal stops here, in the engine's words */
    var gate = checkGate_(opts, preview, pass);
    if (gate.stop) return { ok: false, why: gate.stop };
    if (gate.account && gate.account !== account) {
      account = gate.account; /* the statement carries no number: the account the check fingerprinted names the lines */
      refs = opts.engine.project.refsOf(lines, account, lines);
      pass = booksPass(opts, preview, lines, refs, books.lines);
    }
    preview.proposals = lines.map(function (line, index) {
      return pass.held[index] ? null : proposalFor(opts, preview, line, refs[index]);
    });
    /* B5-05: the statement's currency is what the FILE or the person said, never the account's: with none the engine refuses (statement_currency_missing), with another it refuses (currency_mismatch) */
    var statement = statementOf_(opts, preview.parsed);
    var projectLines = function (proposals) { return opts.engine.project.project(lines, proposals, { currency: opts.currency, opening_minor: books.opening_minor, ledger: books.lines, statement: statement, account: account, statement_account: opts.suggestOpts && opts.suggestOpts.statement_account, posted_refs: books.posted_refs || [], period_lines: lines, near: pass.near }); }; preview.totalsWithout = function (held) { return projectLines(preview.proposals.map(function (proposal, at) { return held(preview.items[at]) ? null : proposal; })).totals; }; /* FIN-190 */ return projectLines(preview.proposals);
  }
  /** the statement check of this load (null when the host does not ask): { stop, account } — stop is the words that end line work */
  function checkGate_(opts, preview, pass) {
    var Check = root.CBBankPreviewCheck;
    preview.check = null;
    if (!Check) return {};
    var made = Check.check(opts, preview, pass);
    preview.check = made.check;
    return { stop: made.refusal, account: made.check && made.check.fingerprint_account };
  }
  /** the owner's edit of a line's party (a new name or kind, or an existing party picked from did-you-mean) laid over what the engine said */
  function withPartyEdit(item, edit, asked) {
    if (edit && item.party) item.party = Object.assign({}, item.party, edit, { named: true }); /* named: the owner picked or named this party (FW-05) */
    if (asked && asked.party) item.party = Object.assign({}, asked.party); else if (asked && item.party && item.party.status === 'new' && !item.party.named) item.party = null; /* FW-05: answered by account, a payee only guessed from the bank's words makes no party */
    return item;
  }
  /**
   * what THIS host cannot post from a line, set on the PROPOSAL as the one `needs` code the engine already turns into a blocker, so the engine's own counts and totals (the confirm popup) leave the line out (opt-in: the demo passes neither option).
   *   opts.postable      the event types the host's post adapter can post; a line proposing another (a tax payment, a loan, a taxed receipt) says it is not added from here yet (not_here)
   *   opts.taxRegistered true when the shop SAID it is registered for tax (unknown is not true, SET-49): a money-out line the bank's words proposed carries no tax until the owner says what kind
   *                      it is, so it is asked (tax_kind), never defaulted and never posted without. A need the engine already set (the tick, the tax basis) comes first.
   */
  function holdProposal_(proposal, opts, preview, ref, line) {
    var type = proposal && proposal.event && (opts.typeOf ? opts.typeOf(proposal.event) : proposal.event.type); /* the host's own name for the event (the owner's drawings is the engine's flagged manual event) */
    if (type === 'cheque_dishonoured' && !(proposal.event.reverses && proposal.event.party)) return Object.assign({}, proposal, { needs: 'which_receipt' }); /* BB-P1-1: a returned cheque names the receipt it reverses before it is ever Ready */
    if (!type || proposal.needs) return proposal;
    var held = heldNeedOf_(proposal, type, opts, preview, ref, line);
    return held ? Object.assign({}, proposal, { needs: held }) : proposal;
  }
  /** BB-P1-1: what a loan instalment line still lacks, from the ONE loan test (cap-bank-post.js loanNeed): never Ready without a loan and the interest; null for any other line or a host without the test (the demo) */
  function loanHold_(type, opts, preview, ref, line) {
    if (type !== 'loan_repaid' || !opts.loanNeed) return null;
    return opts.loanNeed({ loanRef: preview.loan[ref], interestMinor: preview.interest[ref], line: line, currency: opts.currency }, opts.loans ? opts.loans() : []);
  }
  /** the one `needs` code a proposal that is not yet ready gets, in the order the rules ask: not_here, the loan's question, which_account, tax_kind; null when nothing holds it */
  function heldNeedOf_(proposal, type, opts, preview, ref, line) {
    if (cannotPostHere_(proposal, type, opts)) return 'not_here';
    var loan = loanHold_(type, opts, preview, ref, line);
    if (loan) return loan;
    if (type === 'payment_made' && !(proposal.against && proposal.against.length)) return 'which_account'; /* BB-P1-3: a party alone settles no bill, so it is not ready until the owner says which account the money was for (a payment against an open bill stays ready) */
    if (opts.taxRegistered === true && type === 'expense' && !proposal.tax) return 'tax_kind';
    return Line.invoiceHold(proposal, type, preview, ref);
  }
  /** the host cannot post this proposal: its kind is not on the host's list (a taxed receipt is posted since l16-bankmatch-fix: POST /events other_income carries output_tax_minor) */
  function cannotPostHere_(proposal, type, opts) {
    return !!opts.postable && opts.postable.indexOf(type) < 0;
  }
  /** what the statement check says of this line already being done (who, when), or null */
  function alreadyOf_(preview, index, opts, ref) {
    var said = (root.CBBankPreviewCheck && root.CBBankPreviewCheck.alreadyByLine(preview.check)[index]) || null,
      late = opts && opts.lateOf ? opts.lateOf(ref) : null; /* W15-85: a line posted in a later month because its own was locked says so, found by its own ref */
    return late ? (said ? said + ' · ' : '') + late : said;
  }
  /** the owner's answers to the statement check, as controller methods: tick a finding (confirmCheck) · pick the account (chooseAccount); each reads the statement again */
  function checkAnswers(opts, preview) {
    var again = function () {
      return preview.parsed ? projectAgain(opts, preview) : false;
    };
    return {
      confirmCheck: function (code) {
        preview.confirmed = (preview.confirmed || []).concat(code);
        return again();
      },
      chooseAccount: function (id) {
        preview.chosenAccount = id;
        return again();
      }
    };
  }
  /** read the books again and project again; false (with the engine's words in preview.refusal) when the engine refuses */
  function projectAgain(opts, preview) {
    var out = projectNow(opts, preview);
    if (!out.ok) {
      Object.assign(preview, { refusal: out.why, projection: null, items: [] });
      return false;
    }
    preview.projection = out;
    preview.refusal = null;
    preview.items = out.lines.map(function (projected, index) {
      var item = lineOf_(projected, preview.parsed.lines[index], preview.proposals[index], opts.lockedMonth, out.parties_to_create || [], preview.moved, preview.keep);
      item.why = Line.plainWhy(item.why, (item.party && item.party.name) || Line.partyNameOf(opts, item), item.event && item.event.party, item); /* the engine's reason names a party by its key: say its name */
      item.resolveWhy = Line.refusedWhy(preview, projected.ref, preview.proposals[index]);
      item.tillAsked = !!(item.ask && item.ask.answers && item.ask.answers.length === 2 && !preview.ticks[projected.ref]); /* W-58: the till question (card takings already in the till?) is still unanswered: it comes BEFORE the cash-or-accrual question */
      item.alreadyWhy = alreadyOf_(preview, index, opts, projected.ref);
      item.partyName = Line.partyNameOf(opts, item); /* ACC-483: a line the engine matched to a document names its party by id; the name comes from the one party list */
      return withPartyEdit(item, preview.partyEdits[projected.ref], preview.resolved[projected.ref]);
    });
    return true;
  }
  function projectUnless_(opts, preview, hold) { return hold || projectAgain(opts, preview); } /* the projection after a post, unless a part of a bulk run holds it for the run's one read */
  /** post every ready line in order, tell the page after each (onLine(item, result)), then read the books again so the preview is the truth */
  async function postReady(opts, preview, onLine, hold) { /* hold: a part of a bulk run leaves the whole-statement projection to the run's one read after the last part (measured 23 Dec: it took about 3 s a part on 2,000 lines) */
    var owed = root.CBBankPreviewCheck ? root.CBBankPreviewCheck.pendingCodes(preview.check) : [];
    if (owed.length) return { tried: 0, added: 0, failed: 0, blocked: 'Answer the questions about this statement first.' };
    var todo = markTwins_(readyItems(preview), preview), position = 0;
    var batch = !!(opts.post && typeof opts.post.many === 'function' && typeof opts.post.batchable === 'function'); /* the adapter can send plain-entry lines many to a call (POST /events/batch) */
    while (position < todo.length) {
      var batchRun = runFrom_(opts, todo, position, batch);
      if (batchRun.length > 1) {
        if (await postRun_(opts, preview, batchRun, onLine)) position += batchRun.length;
        else batch = false; /* the door said no (an owner-approval shop, an old server, a lost answer): one line at a time from here; a client_ref makes a repeat safe */
        continue;
      }
      await postOne(opts, preview, todo[position]);
      if (onLine) onLine(todo[position], preview.results[todo[position].key]);
      position++;
    }
    projectUnless_(opts, preview, hold);
    var failed = todo.filter(function (item) {
      return !preview.results[item.key].ok;
    });
    var held = todo.filter(function (item) { return preview.results[item.key].ok && preview.results[item.key].held; }).length; /* BB-P1-2: sent to the owner to approve, not in the books yet */
    var sum = Post.tally(preview, todo, failed, held);
    if (held) sum.held = held; /* the key appears only when something was held, so every earlier caller reads the same shape */
    return sum;
  }
  /** the words for why a statement text cannot be taken: engine not loaded, too big, or not a statement; null when it can */
  function textRefusal(opts, text) {
    var refusal = engineRefusal(opts);
    if (!refusal && typeof text === 'string' && text.length > MAX_FILE_BYTES) refusal = 'That file is too big for this page (2 MB at most).';
    return refusal;
  }
  /** the statement text parsed, or the words for why not: { parsed } | { refusal } */
  function readText(opts, text) {
    var refusal = textRefusal(opts, text);
    if (refusal) return { refusal: refusal };
    var parsed = opts.engine.recon.parse(text, opts.parseOpts || {});
    return parsed.ok ? { parsed: opts.afterParse ? opts.afterParse(parsed) : parsed } : { refusal: parsed.why || 'This file could not be read as a bank statement.' };
  }
  /** read the statement text; the state is filled and the first projection made, or the words for why not */
  function loadStatement(opts, preview, text, name) {
    Object.assign(preview, { results: {}, partyEdits: {}, resolved: {}, resolveRefusal: {}, taught: {}, quiet: {}, ticks: {}, invoice: {}, feeTax: {}, interest: {}, loan: {}, receipt: {}, pairs: {}, notMatch: {}, billPick: {}, keep: {}, dupAck: {}, paidSales: {}, notBill: {}, moved: {}, supplier: {}, heads: {}, place: {}, confirmed: [], chosenAccount: null, check: null });
    var read = readText(opts, text);
    if (!read.refusal) {
      Object.assign(preview, { parsed: read.parsed, name: name || '' });
      if (!projectAgain(opts, preview)) read.refusal = preview.refusal;
    }
    if (read.refusal) {
      preview.refusal = read.refusal;
      return { ok: false, why: read.refusal };
    }
    return { ok: true, count: read.parsed.lines.length, warnings: read.parsed.warnings || [] };
  }
  /** a new party needs a name; an existing party can be picked from the did-you-mean. The books are not touched. */
  function editParty(opts, preview, key, edit) {
    var picked = edit && edit.status === 'existing';
    var clean = picked ? { status: 'existing', id: edit.id, name: edit.name } : { status: 'new', name: String((edit && edit.name) || '').trim(), kind: edit && edit.kind };
    if (clean.status === 'new' && !clean.name) return { ok: false, why: 'Give the new party a name.' };
    preview.partyEdits[key] = clean;
    delete preview.resolveRefusal[key], delete preview.keep[key], delete preview.dupAck[key]; /* the owner changed this line: the old refusal and "keep on account" for the old party no longer stand */
    projectAgain(opts, preview);
    return { ok: true };
  }
  /** BB-P1-3: the party a money-out line already has stays with the account the owner picks for it (the entry then keeps both); a transfer or other "what is this" answer drops it */
  function partyKept_(item, key, given, payee) {
    if (given.party) return { party: given.party, sale: given.sale }; /* FIN-new-2: a refund names an existing customer and (BANK-REFUND-1) its sale, kept as given */
    var party = item.party || payee;
    if (!party || given.kind || !(item.line && item.line.debit_minor > 0) || party.kind === 'customer') return {};
    return party.status === 'existing' ? { party: party } : party.named ? { party: { status: 'new', name: party.name, kind: party.kind, id: 'new:' + key } } : {}; /* FW-05: a payee the bank's words guessed is a rule (payee memory), never a new party: only a named one is made */
  }
  /** the answers the owner gave for a line, as resolve() takes them: the party (new or existing), or an account from the chart (+ the tax kind on money out); or the words for what is missing */
  function answersOf(item, key, given, payee) {
    if (given && (given.kind || given.account)) return { answers: Object.assign({ kind: given.kind || undefined, account: given.account || undefined, tax_kind: given.tax_kind || undefined }, partyKept_(item, key, given, payee)) }; /* kind = an id of CBBankEntry.whatIsThis (transfer, card_settlement, tax_payment ...) */
    if (given) return { why: 'Pick an account from the list first.' };
    if (!item.party) return { why: 'Say who this is first.' };
    var party = item.party.status === 'existing' ? item.party : { status: 'new', name: item.party.name, kind: item.party.kind, id: 'new:' + key };
    return { answers: { party: party } };
  }
  /**
   * the owner has answered a "needs you" line (who it is, or which account and tax kind): the line is composed again through CBBankEntry.resolve, the one path.
   * A refusal (ours or the engine's) is kept against THAT line, in preview.resolveRefusal, until the owner changes the line: it survives every repaint.
   * A NEW party keeps its placeholder id until the adapter makes it. No new chart account: the account is one the chart already has.
   */
  function resolveLine(opts, preview, key, given, hold) { /* hold: bulk answers (resolveMany) lay every line first and project ONCE; each projectAgain walks the whole statement (measured: 24 of 300 lines took 4.6 s, 23 Dec 2026) */
    var again = hold ? Function.prototype : function () { projectAgain(opts, preview); }, item = preview.items.filter(function (one) {
      return one.key === key;
    })[0];
    var read = item ? answersOf(item, key, given, Line.payeeOf(opts, item)) : { why: 'This line is not on the statement.' };
    delete preview.resolveRefusal[key]; if (item && item.line.credit_minor > 0) delete preview.billPick[key], delete preview.keep[key]; /* a new answer for who it is: the invoice picked for the old answer goes */
    delete preview.dupAck[key]; delete preview.quiet[key]; /* a new answer: the second-payment choice was for the old one, and a single answer teaches as it always did */
    if (preview.results[key] && preview.results[key].needs) delete preview.results[key]; /* the api asked a question of this line (nothing was posted): the new answer lets it be tried again */
    if (read.answers) {
      delete preview.supplier[key]; /* a new answer (another rate or account) voids the number and the books' split laid for the old one */
      delete preview.heads[key];
      preview.resolved[key] = read.answers;
      again(); again(); /* re-guess: the rule this answer taught now reaches the lines before it too */
    } else preview.resolveRefusal[key] = read.why;
    var refusalWords = preview.resolveRefusal[key];
    if (refusalWords) { delete preview.resolved[key]; again(); }
    return refusalWords ? { ok: false, why: refusalWords } : { ok: true };
  }
  /** a person's answer on one line (tick · tax invoice · pair · "it is new"): it is laid in the state, the engine is asked again, and the line says what it is now; refused for a line that is not on the statement */
  function answerLine(opts, preview, key, lay) {
    var known = preview.items.some(function (one) {
      return one.key === key;
    });
    if (!known) return { ok: false, why: 'This line is not on the statement.' };
    lay();
    projectAgain(opts, preview);
    return { ok: true };
  }
  /** the person's tick, the word on the tax invoice and the tax on a card fee: answers that keep or settle a tax question (B5-01 · B5-03 · BB-04) */
  function answerTaxMethods(opts, preview) {
    return {
      /** the person's tick: "yes, this is right" for a line only the bank's words proposed (B5-01) */
      tick: function (key) { return answerLine(opts, preview, key, function () { preview.ticks[key] = true; }); },
      /** the person's word on the tax invoice for a line claiming a GST credit above the pack's threshold (B5-03): 'held' keeps the credit, 'none' books the whole amount to the expense */
      invoice: function (key, answer) { return answerLine(opts, preview, key, function () { preview.invoice[key] = answer === 'held' ? 'held' : 'none'; }); },
      place: function (key, code) { return answerLine(opts, preview, key, function () { preview.place[key] = code ? String(code) : undefined; }); } /* the state a person picked for a money-in line of a state-split pack: kept for THIS line, the engine is asked again */,
      /** FIN-new-1: the supplier's number (or none) of a purchase line in a rated pack; a promise of { ok, why? } */
      supplier: function (key, answer) { return Line.supplierAnswer(opts, preview, key, answer, answerLine); },
      /** BB-04: the person's word on the tax on a card settlement's fee (RQ1, never defaulted): 'tax' claims it, anything else books the whole fee as a cost with no tax */
      feeTax: function (key, answer) { return answerLine(opts, preview, key, function () { preview.feeTax[key] = answer === 'tax' ? 'tax' : 'none'; }); }
    };
  }
  /** the loan answers (M-06): the interest typed from the lender's statement, the loans the host lists, and the loan picked for an instalment line */
  function answerLoanMethods(opts, preview) {
    return {
      /** M-06: the interest part of a loan repayment, typed by the owner from the lender's statement, in minor units; never computed or remembered; blank or not a whole number clears it (the line asks again) */
      interest: function (key, minor) {
        return answerLine(opts, preview, key, function () {
          if (minor === '' || minor == null || !Number.isSafeInteger(+minor) || +minor < 0) delete preview.interest[key]; /* sum-ok: the typed interest must be a whole number of minor units, never negative: a validity check, no figure is made */
          else preview.interest[key] = +minor;
        });
      },
      /** the loans the host reads (GET /books/loans): [{ ref, lender, opening_minor, outstanding_minor, currency }]; none when the host has no read (the demo) */
      loans: function () { return (opts.loans && opts.loans()) || []; },
      loanOf: function (key) { return preview.loan[key] || ''; },
      /** the loan the owner picked for a loan instalment line, by its ref; a ref the host did not list, or blank, clears it (the line asks again) */
      loan: function (key, ref) {
        return answerLine(opts, preview, key, function () {
          var known = ((opts.loans && opts.loans()) || []).some(function (one) { return one.ref === ref; });
          if (ref && known) preview.loan[key] = ref; else delete preview.loan[key];
        });
      }
    };
  }
  /** BB-P1-1: the receipts a returned-cheque line can be for (the books' cleared customer receipts of exactly the line's figure, the host's list), and the one the owner picked */
  function answerReceiptMethods(opts, preview) {
    return {
      receiptChoices: function (line) {
        var figure = +line.debit_minor || +line.credit_minor || 0; /* the line's own one figure (a statement line has one side), never a difference */
        return ((opts.suggestOpts && opts.suggestOpts.receipts) || []).filter(function (one) { return +one.amount_minor === figure; }); /* sum-ok: a list filter, the line's figure against each receipt's own; the api should send the pre-matched list (area-queue/bank.md) */
      },
      receiptOf: function (key) { return preview.receipt[key] || ''; },
      receipt: function (key, ref) {
        return answerLine(opts, preview, key, function () {
          var known = ((opts.suggestOpts && opts.suggestOpts.receipts) || []).some(function (one) { return one.ref === ref; });
          if (ref && known) preview.receipt[key] = ref; else delete preview.receipt[key];
        });
      }
    };
  }
  /** the person's answers on one line, as controller methods: the tick (B5-01) · the word on the tax invoice (B5-03) · a pair with a books entry, or "it is new" (B5-02); each asks the engine again through answerLine */
  function answerMethods(opts, preview) {
    return Object.assign({}, answerTaxMethods(opts, preview), answerLoanMethods(opts, preview), answerReceiptMethods(opts, preview), {
      /** B5-02: pair this statement line with the books entry (by its id) it already is, or say it is new */
      pair: function (key, entryId) { return answerLine(opts, preview, key, function () { preview.pairs[key] = entryId; }); },
      notMatch: function (key) { return answerLine(opts, preview, key, function () { preview.notMatch[key] = true; }); }
    });
  }
  /** what the person made of the months and the pairs this session: the pairs the host's band counts, and the locked months posted in the next open month (W15-85) */
  function monthMethods(opts, preview) {
    return {
      /** the pairs the person made this session, { line ref → books entry id }: the host's page reads them so its band counts the same lines the sheet does */
      pairsMade: function () {
        return Object.assign({}, preview.pairs);
      },
      /** W15-85: post the lines of a locked month (its key 'YYYY-MM') in the next open month instead (on), or take that back (off); the lines are worked again either way */
      moveLocked: function (monthKey, on) {
        if (on) preview.moved[monthKey] = true;
        else delete preview.moved[monthKey];
        return preview.parsed ? projectAgain(opts, preview) : false;
      },
      /** the months the person chose to post in the next month, { 'YYYY-MM': true } */
      movedMonths: function () {
        return Object.assign({}, preview.moved);
      }
    };
  }
  /**
   * create(opts) → the preview controller.
   *   opts.engine   { recon: CBBankRecon, project: CBBankProject, entry: CBBankEntry }      opts.currency  the ACCOUNT's currency (from the shop, never the file)
   *   opts.account  the bank account's name (in every ref)               opts.ledger()  → { lines (each with its currency), opening_minor, posted_refs }, read again after posting
   *   opts.post(item) → Promise<{ ok, duplicate?, entry_no?, why? }>      opts.lockedMonth(date) → null | { month, words }
   *   opts.statementCurrency()  the currency the STATEMENT says it is in (the engine refuses a mismatch with the account); the file's own when it says, else NONE: it is never taken from the account (B5-05), the engine refuses with "say which currency"
   *   opts.suggestOpts / parseOpts   the pack, country, learned rules, parties — passed to the engine as given
   */
  function create(opts) {
    var preview = { heldOut: opts.heldOut, proposals: [], parsed: null, projection: null, items: [], results: {}, name: '', refusal: null, answers: {}, partyEdits: {}, resolved: {}, resolveRefusal: {}, taught: {}, quiet: {}, ticks: {}, invoice: {}, feeTax: {}, interest: {}, loan: {}, receipt: {}, pairs: {}, notMatch: {}, billPick: {}, keep: {}, dupAck: {}, paidSales: {}, notBill: {}, moved: {}, supplier: {}, heads: {} };
    return Object.assign(answerMethods(opts, preview), Line.refundMethods(opts, preview, resolveLine), monthMethods(opts, preview), checkAnswers(opts, preview), billMethods(opts, preview), Post.dupMethods(opts, preview, projectAgain), {
      load: function (text, name) {
        return loadStatement(opts, preview, text, name);
      },
      reach: function () {
        return reachOf(preview);
      },
      confirmText: function () {
        return confirmTextOf_(opts, preview);
      },
      postReady: function (onLine, hold) {
        return postReady(opts, preview, onLine, hold);
      },
      editParty: function (key, edit) {
        return editParty(opts, preview, key, edit);
      },
      forget: function (keys) { keys.forEach(function (key) { delete preview.taught[key]; }); }, /* a moved line teaches no rule */
      resolveMany: function (keys, given, quiet) { var said = keys.map(function (key) { var one = resolveLine(opts, preview, key, given, true); preview.quiet[key] = !!quiet; return one; }); projectAgain(opts, preview); projectAgain(opts, preview); return said; }, /* the same answer for many lines, projected twice in all; quiet: the answer teaches no rule (a PART of a payee was picked, the rest keep their standing) */ checkpoint: function () { var back = Reach.holdAnswers(preview); return function () { back(); projectAgain(opts, preview); projectAgain(opts, preview); }; }, /* the answers as they stand; the function returned puts them back (a confirm that was not said Yes to) */
      resolveLine: function (key, given) {
        return resolveLine(opts, preview, key, given);
      },
      carry: function () { return Reach.carryAnswers(preview); }, adopt: function (kept) { Reach.adoptAnswers(preview, kept); projectAgain(opts, preview); }, /* ACC-518: the answers by line ref survive a re-read of the statement (the opening recorded) */
      answered: function (key) { return !!preview.resolved[key]; } /* W-13: can the person's answer be taken back? */,
      changeAnswer: function (key) { Reach.takeAnswerBack(preview, key); projectAgain(opts, preview); return { ok: true }; }, /* W-13 */
      answer: function (name, value) {
        answerOne_(opts, preview, name, value);
      },
      /** answer ONE line only: its key (or '' for every line); what is ready, the press and its words then reach that line alone */
      only: function (key) {
        return onlyLine_(preview, key);
      },
      readyCount: function (whole) { return readyItems(preview, !!whole).length; } /* the lines a press would post; whole = every ready line, whatever line a dialog answers alone */,
      view: function () {
        return viewOf_(preview);
      }
    });
  }
  /** the three answers about which invoice a receipt settles (BB-P1-3: the api said one open bill is for exactly this amount; yes settles THAT bill on the next Add, never silently, no asks which account) · Which invoice did they pay? · keep it on the customer's account */
  function billMethods(opts, preview) {
    return {
      keepOnAccount: function (key) { preview.keep[key] = true; projectAgain(opts, preview); return { ok: true }; },
      pickBill: function (key, ref) { var said = Line.pickBill(preview, key, ref); if (said.ok) projectAgain(opts, preview); return said; },
      useBill: function (key, yes) { return useBill(opts, preview, key, yes); }
    };
  }
  /** the words of the confirm popup for what a press would reach; null when it reaches nothing */
  function confirmTextOf_(opts, preview) {
    var reach = reachOf(preview), pageCount = opts.needsYou ? opts.needsYou() : null;
    if (reach && !reach.single && pageCount != null) reach.needs_you = Math.max(0, pageCount - reach.closed); return reach ? confirmWords(reach, opts.amountText) : null; /* FIN-154: a host with its own count of lines to answer says that one */
  }
  /** keep one answer to a question the sheet asks, and work the lines out again when a statement is loaded */
  function answerOne_(opts, preview, name, value) {
    preview.answers[name] = value;
    if (preview.parsed) projectAgain(opts, preview);
  }
  /** the line the owner is answering alone ('' = every line); a given key sets it */
  function onlyLine_(preview, key) {
    if (key !== undefined) preview.only = key || '';
    return preview.only || '';
  }
  /** what the sheet draws from the preview: the statement, its projection, the lines, their results and what was taught */
  function viewOf_(preview) {
    return { name: preview.name, parsed: preview.parsed, projection: preview.projection, items: preview.items, results: preview.results, taught: preview.taught, refusal: preview.refusal, check: preview.check || null };
  }
  /** the owner said yes: the line settles THAT bill (the party alone when it was an expense with this supplier) and is worked out again */
  function billYes_(opts, preview, key, asked) {
    preview.billPick[key] = { against_ref: asked.bill.ref, amount_minor: asked.bill.open_minor };
    if (asked.via === 'event' && preview.resolved[key]) preview.resolved[key] = { party: preview.resolved[key].party }; /* the line was an expense with this supplier: it is now the payment of that bill, the party alone */
    delete preview.results[key];
    projectAgain(opts, preview);
  }
  /** BB-P1-3: the answer to the api's "one open bill of this party is for exactly this amount": yes settles THAT bill on the next Add, no is a new expense or asks which account (never silent) */
  function useBill(opts, preview, key, yes) {
    var asked = preview.results[key];
    if (!asked || asked.needs !== 'which_bill' || !asked.bill) return { ok: false, why: 'This line is not asking about a bill.' };
    if (yes) billYes_(opts, preview, key, asked);
    else Line.billNo(preview, key, asked);
    return { ok: true };
  }
  /**
   * l16-bank-rules (R69): what the PACK's words say a line is, in ONE sentence the owner's sheet and the demo both print: an own-account transfer, tax paid to the tax office, card takings paid in.
   * null when the words say nothing. It carries no figure and no account; the entry (when the engine composed one) is printed beside it by each page from the engine's own legs.
   */
  function looksLike(item) {
    var kind = item && item.what && item.what.kind,
      out = !!(item && item.line && item.line.debit_minor > 0);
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
  root.CBBankPreview = { create: create, looksLike: looksLike, standing: standing, asWritten: asWritten, moneyText: moneyText, minorOf: minorOf, dateText: dateText, oldestDueFirst: Line.oldestDueFirst, invoiceLead: Line.invoiceLead, stepOneWords: Line.stepOneWords, taxKindField: Line.taxKindField, STATE_WORDS: STATE_WORDS, NEEDS_WORDS: NEEDS_WORDS, sentenceOf: Line.sentenceOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankPreview;
})(typeof globalThis !== 'undefined' ? globalThis : this);
