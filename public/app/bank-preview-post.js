/* bank-preview-post.js — BANK STATEMENT → BOOKS: how a press hands the ready lines to the host's post adapter, for public/app/bank-preview.js.
 * OWNS      itemForPost (the line as the adapter takes it) · resultOf / askedOf (the adapter's reply as the preview keeps it) · postOne (one line, one call) · markTwins / partySignOf (a repeat of an earlier ready line is marked twin) · runFrom / postRun (a run of plain-entry lines in ONE call) · BATCH_MAX
 * CALLED BY public/app/bank-preview.js (postReady, the one controller; node: required when the global is absent). Loaded BEFORE bank-preview.js by public/accounts.html and public/bank-demo.html.
 * FLOW      todo (the ready lines) → markTwins → runFrom → postRun (adapter.many) or postOne (adapter) → resultOf → preview.results[key]; nothing is worked out here and no figure is made: the adapter's own answer is kept
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money
 * Split out of bank-preview.js (bank web 1130, filesize): behaviour unchanged, the same functions.
 */
(function (root) {
  'use strict';
  var BATCH_MAX = 100; /* BATCH_MAX: lines per POST /events/batch (the server's own ceiling) */
  /** the line as the adapter takes it: the item with what the owner ticked, typed and picked for it */
  function itemForPost_(opts, preview, item) {
    var billed = Object.assign(preview.billPick[item.key] && !(item.event && item.event.type === 'payment_received') ? { against: [preview.billPick[item.key]] } : {}, preview.notBill[item.key] ? { notThisBill: true } : {}); /* BB-P1-3: the open bill the owner said yes to (money out; a receipt carries its capped, de-duplicated allocation in item.against already) */
    return Object.assign({}, item, billed, { heldOk: (preview.heldOk || {})[item.key], ack: preview.dupAck[item.key], ticked: !!preview.ticks[item.key], interestMinor: preview.interest[item.key], loanRef: preview.loan[item.key], currency: opts.currency }); /* the ACCOUNT's currency: the post adapter reads the line's figure in it (CUR-1 D0) */
  }
  /** the adapter's reply as the preview keeps it */
  function resultOf_(reply) {
    if (reply && reply.ok) return { ok: true, held: reply.held === true, duplicate: !!reply.duplicate, entry_no: reply.entry_no || null, posting_date: reply.posting_date || null, place_of_supply: reply.place_of_supply || null };
    return Object.assign({ ok: false, why: (reply && reply.why) || 'Not added.', code: (reply && reply.code) || undefined }, askedOf_(reply));
  }
  /** the api's own question carried by a refused reply (which_account | which_bill), not a failure to report; nothing when the reply asks none */
  function askedOf_(reply) {
    return reply && reply.needs ? { needs: reply.needs, bill: reply.bill || null, via: reply.via || null, warnings: reply.warnings || null, onBank: reply.onBank === true, held: reply.held } : {};
  }
  /** one adapter call, one line; a throw or a refusal is that line's reason, never the end of the others */
  async function postOne(opts, preview, item) {
    try {
      var reply = await opts.post(itemForPost_(opts, preview, item));
      preview.results[item.key] = resultOf_(reply);
    } catch (failure) {
      if (failure && failure.status === 401) throw failure; /* signed out: no further line is sent */
      preview.results[item.key] = { ok: false, why: (failure && failure.message) || 'Not added.' };
    }
  }
  /** who a line is with, as one string: a party the books know by its id, a NEW party (its id is made per line) by kind and name; '' when the line has none */
  function partySignOf_(item) {
    var party = item.party || {};
    return party.status === 'new' ? 'new:' + party.kind + ':' + String(party.name).toLowerCase() : party.id || (item.event && item.event.party) || '';
  }
  /** how far the bank's own balance moved on a line: credit in, debit out (the statement's printed figures, never a figure of ours) */
  function stepOf_(line) {
    return (line.credit_minor || 0) - (line.debit_minor || 0); /* sum-ok: the statement's own signed step, read to prove a repeat against its printed balance */
  }
  /** true when every line of from..to follows the one before by its own step, the statement running oldest first (down) or newest first (up) */
  function chainAdds_(lines, from, to, down) {
    for (var at = from + 1; at <= to; at++) {
      var older = down ? lines[at - 1] : lines[at], newer = down ? lines[at] : lines[at - 1];
      if (older.balance_minor == null || newer.balance_minor == null) return false;
      if (newer.balance_minor !== older.balance_minor + stepOf_(newer)) return false; /* sum-ok: the bank's printed balance against the printed amount */
    }
    return true;
  }
  /**
   * BANK-TICK-SAME-AGAIN-1: two identical lines are a real second payment only when the statement's printed balances prove it: every line between them (and both) carries a balance that follows
   * from the one before by its own amount, in either sort order. A balance that is merely present proves nothing (a pasted copy prints the same one); a step of nothing proves nothing.
   */
  function provenTwin_(lines, from, to) {
    if (!lines || from == null || to == null || !stepOf_(lines[to])) return false;
    return chainAdds_(lines, from, to, true) || chainAdds_(lines, from, to, false);
  }
  /** a ready line that repeats an earlier ready line of THIS statement (same party, same side, same figure, same day) AND is proven by the statement's balances is marked twin: the bank itself shows two payments, so the host may answer the server's "already paid?"; an unproven repeat is asked */
  function markTwins_(todo, preview) {
    var seen = {}, lines = ((preview || {}).parsed || {}).lines;
    return todo.map(function (item) {
      var line = item.line || {}, party = partySignOf_(item);
      var sign = [party, line.date, line.credit_minor, line.debit_minor].join('|');
      var twin = !!party && seen[sign] != null && provenTwin_(lines, seen[sign], item.i);
      if (seen[sign] == null) seen[sign] = item.i;
      return twin ? Object.assign({}, item, { twin: true }) : item;
    });
  }
  /**
   * the answers to the api's "Already paid?" (BANK-TICK-SAME-AGAIN-1): "Same money" posts nothing and says which entry already holds it; "A second payment" keeps the warnings the person saw, for THIS line only,
   * and the line is ready again, so the next Add sends them. A new answer for the line forgets the choice: both editParty and resolveLine delete it (bank-preview.js).
   */
  function dupMethods(opts, preview, projectAgain) {
    var asked = function (key) { var one = preview.results[key]; return one && one.needs === 'same_again' ? one : null; };
    return {
      sameMoney: function (key) {
        var one = asked(key);
        if (!one) return { ok: false, why: 'This line is not asking about money already recorded.' };
        if (!one.onBank) return { ok: false, why: 'That receipt was not recorded to the bank: it is not the same money.' };
        var entry = one.warnings.map(function (w) { return w.entry_no; }).filter(Boolean)[0];
        preview.results[key] = { ok: false, same: true, why: 'Already recorded' + (entry ? ' as ' + entry : '') + '. Nothing is added.' }; /* sum-ok: words, not money */
        return { ok: true };
      },
      secondPayment: function (key) {
        var one = asked(key);
        if (!one) return { ok: false, why: 'This line is not asking about money already recorded.' };
        preview.dupAck[key] = one.warnings.map(function (w) { return { code: w.code, over_minor: w.over_minor }; });
        delete preview.results[key];
        projectAgain(opts, preview);
        return { ok: true };
      }
    };
  }
  /** what a press did: lines tried, added, failed, and (BANK-TICK-SAME-AGAIN-1) the ones the api asked "Already paid?" about, which are asking and not failed; `asking` and `held` appear only when there are some */
  function tally_(preview, todo, failed, held) {
    /* sum-ok: counts of lines, not money */
    var asking = failed.filter(function (item) { return preview.results[item.key].needs === 'same_again'; }).length;
    /* sum-ok: counts of lines, not money */
    var sum = { tried: todo.length, added: todo.filter(function (item) { return preview.results[item.key].ok; }).length, failed: failed.length };
    sum.added = Math.max(0, sum.added - held); /* sum-ok: a count of held lines, not money */
    sum.failed = Math.max(0, sum.failed - asking); /* sum-ok: a count of lines, not money */
    if (asking) sum.asking = asking;
    var repeated = todo.filter(function (item) { return preview.results[item.key].ok && preview.results[item.key].duplicate; }).length; /* sum-ok: a count of lines the server said it already had */
    if (repeated) sum.repeated = repeated;
    return sum;
  }
  var BUSY_TRIES = 5, BUSY_WAIT_MAX_S = 30; /* FIN-210 B8 */
  /** a busy server names the seconds to wait; any other failure has none */
  var busy_ = function (failure) { return !!failure && failure.status === 503 && failure.retryAfter > 0; };
  var waitFor_ = function (ms) { return new Promise(function (go) { root.setTimeout(go, ms); }); };
  /**
   * one call for a run of plain-entry lines: the adapter's replies in order, or null when the call could not be used (the caller then goes line by line).
   * A busy server is waited for and the SAME call sent again, never one call per line; still busy after BUSY_TRIES: the lines stay, each with the server's own words.
   */
  async function postMany_(opts, preview, batchLines) {
    for (var attempt = 1; ; attempt++) {
      try {
        var replies = await opts.post.many(batchLines.map(function (item) { return itemForPost_(opts, preview, item); }));
        return Array.isArray(replies) && replies.length === batchLines.length ? replies : null;
      } catch (failure) {
        if (failure && failure.status === 401) throw failure; /* signed out: never line by line after this */
        if (!busy_(failure)) return unused_(failure);
        if (attempt >= BUSY_TRIES) return batchLines.map(function () { return { ok: false, why: failure.message }; });
        await (opts.wait || waitFor_)(Math.min(failure.retryAfter, BUSY_WAIT_MAX_S) * 1000);
      }
    }
  }
  /** the many-lines call could not be used: said once, and the caller goes line by line */
  function unused_(failure) {
    if (typeof root.cbQuiet === 'function') root.cbQuiet('bank-preview: the many-lines call could not be used, the lines go one at a time', failure);
    return null;
  }
  /** the run of plain-entry lines from this position that one call may carry (empty when the adapter cannot batch) */
  function runFrom_(opts, todo, position, batch) {
    var batchRun = [];
    while (batch && position + batchRun.length < todo.length && batchRun.length < BATCH_MAX && opts.post.batchable(todo[position + batchRun.length])) batchRun.push(todo[position + batchRun.length]);
    return batchRun;
  }
  /** post a run in one call and tell the page after each line; false when the door could not take the run (the caller then goes line by line) */
  async function postRun_(opts, preview, batchRun, onLine) {
    var replies = await postMany_(opts, preview, batchRun);
    if (!replies) return false;
    batchRun.forEach(function (item, at) {
      preview.results[item.key] = resultOf_(replies[at]);
      if (onLine) onLine(item, preview.results[item.key]);
    });
    return true;
  }

  var postKit = { BATCH_MAX: BATCH_MAX, itemForPost: itemForPost_, resultOf: resultOf_, postOne: postOne, markTwins: markTwins_, dupMethods: dupMethods, tally: tally_, runFrom: runFrom_, postRun: postRun_ };
  root.CBBankPreviewPost = postKit;
  if (typeof module !== 'undefined' && module.exports) module.exports = postKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
