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
  function itemForPost_(preview, item) {
    var billed = Object.assign(preview.billPick[item.key] && !(item.event && item.event.type === 'payment_received') ? { against: [preview.billPick[item.key]] } : {}, preview.notBill[item.key] ? { notThisBill: true } : {}); /* BB-P1-3: the open bill the owner said yes to (money out; a receipt carries its capped, de-duplicated allocation in item.against already) */
    return Object.assign({}, item, billed, { ticked: !!preview.ticks[item.key], interestMinor: preview.interest[item.key], loanRef: preview.loan[item.key] });
  }
  /** the adapter's reply as the preview keeps it */
  function resultOf_(reply) {
    if (reply && reply.ok) return { ok: true, held: reply.held === true, duplicate: !!reply.duplicate, entry_no: reply.entry_no || null, posting_date: reply.posting_date || null, place_of_supply: reply.place_of_supply || null };
    return Object.assign({ ok: false, why: (reply && reply.why) || 'Not added.' }, askedOf_(reply));
  }
  /** the api's own question carried by a refused reply (which_account | which_bill), not a failure to report; nothing when the reply asks none */
  function askedOf_(reply) {
    return reply && reply.needs ? { needs: reply.needs, bill: reply.bill || null, via: reply.via || null } : {};
  }
  /** one adapter call, one line; a throw or a refusal is that line's reason, never the end of the others */
  async function postOne(opts, preview, item) {
    try {
      var reply = await opts.post(itemForPost_(preview, item));
      preview.results[item.key] = resultOf_(reply);
    } catch (failure) {
      preview.results[item.key] = { ok: false, why: (failure && failure.message) || 'Not added.' };
    }
  }
  /** who a line is with, as one string: a party the books know by its id, a NEW party (its id is made per line) by kind and name; '' when the line has none */
  function partySignOf_(item) {
    var party = item.party || {};
    return party.status === 'new' ? 'new:' + party.kind + ':' + String(party.name).toLowerCase() : party.id || (item.event && item.event.party) || '';
  }
  /** a ready line that repeats an earlier ready line of THIS statement (same party, same side, same figure, same day) is marked twin: the bank itself shows two payments, so the host may answer the server's "already paid?" for it */
  function markTwins_(todo) {
    var seen = {};
    return todo.map(function (item) {
      var line = item.line || {}, party = partySignOf_(item);
      var sign = [party, line.date, line.credit_minor, line.debit_minor].join('|');
      var twin = !!party && !!seen[sign];
      seen[sign] = true;
      return twin ? Object.assign({}, item, { twin: true }) : item;
    });
  }
  /** one call for a run of plain-entry lines: the adapter's replies in order, or null when the call could not be used (the caller then goes line by line) */
  async function postMany_(opts, preview, run) {
    try {
      var replies = await opts.post.many(run.map(function (item) { return itemForPost_(preview, item); }));
      return Array.isArray(replies) && replies.length === run.length ? replies : null;
    } catch (failure) {
      if (typeof root.cbQuiet === 'function') root.cbQuiet('bank-preview: the many-lines call could not be used, the lines go one at a time', failure);
      return null;
    }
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

  var postKit = { BATCH_MAX: BATCH_MAX, itemForPost: itemForPost_, resultOf: resultOf_, postOne: postOne, markTwins: markTwins_, runFrom: runFrom_, postRun: postRun_ };
  root.CBBankPreviewPost = postKit;
  if (typeof module !== 'undefined' && module.exports) module.exports = postKit;
})(typeof globalThis !== 'undefined' ? globalThis : this);
