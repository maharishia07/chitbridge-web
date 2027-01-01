/* app/pay-spread.js — what a payment says about the bills it takes money to, ONE reading for the payment form and the Bank line.
 * ID        BKS014
 * OWNS      isHeld(row) · heldOf(rows, amounts) · holdSentence(one) · holdSaid · holdAnswers · holdBox · readBills(api, partyId, currency) · stopHeld(api, item, body) · holdLine(preview, proposal, key) · holdMethods(opts, preview, again)
 * ASKS      alreadyPaidBox: "Already paid?" under a Bank line (nothing was posted); its buttons are BKS017-B55 and B56, CMP005 (bank-preview-ui.js lists them)
 * CALLED BY bank-preview-ui-parts.js (alreadyPaidBox) · cap-books.js payHeldBills (the form) · cap-bank-post.js recordPayment (stopHeld) · bank-preview.js (holdLine, holdMethods) · cap-bank-sheet.js (readBills as the controller's `holds`)
 * FLOW      POST /payments/preview checks:true (the server's own open bills and their marks) → the held ones → the form asks, the Bank line waits for an answer. A hold is advisory on the server.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (a bill the auditor holds is never paid without a person saying so)
 */
'use strict';
(function (root) {
  /** is this proposal row on hold: the Day book's own mark, as the server sends it */
  function isHeld(row) {
    return !!(row && row.mark && (row.mark.class === 'hold' || row.mark.kind === 'on_hold'));
  }
  /** the held rows among the bills these amounts ([{ against_ref, amount_minor }]) go to */
  function heldOf(rows, amounts) {
    return (amounts || [])
      .filter((one) => one.amount_minor > 0) /* sum-ok: which bills take money at all; no figure is made */
      .map((one) => (rows || []).filter((row) => row.against_ref === one.against_ref)[0])
      .filter(isHeld);
  }
  /** one held bill in words: its number, who marked it, their reason ({ no, by, note }) */
  function holdSentence(one) {
    return root.txf('{no} is on hold', { no: one.no }) + (one.by ? ' ' + root.txf('(marked by {who})', { who: one.by }) : '') + (one.note ? ': ' + one.note : '') + '.';
  }
  /** what a held Bank line says, and the ways out of it: the same on both drawings of the Bank */
  function holdSaid(held, billNo) {
    return held.map((one) => holdSentence({ no: billNo(one), by: one.by, note: one.note })).join(' ') + ' ' + root.tx('Match this line to it, or choose something else.');
  }
  const holdAnswers = () => [['matchheld', root.tx('Match to this bill')], ['heldpark', root.tx('Put in Suspense')]];
  /** the older drawing's box of a held line: the same words and the same two answers */
  function holdBox(held, key, escape) {
    if (!held.length) return '';
    const buttons = holdAnswers().map((one) => '<button data-cbsid="CMP005" type="button" class="bd-btn" data-act="' + one[0] + '" data-testid="bd-' + one[0] + '" data-key="' + escape(key) + '">' + escape(one[1]) + '</button>');
    return '<span class="bd-ask" data-testid="bd-held-bill">' + escape(holdSaid(held, (one) => root.bkBillNo(one.bill_no, one.against_ref, one.date, false))) + '</span> ' + buttons.join(' ');
  }
  /** a held row as the Bank line keeps it */
  const heldInfo = (row) => ({ against_ref: row.against_ref, bill_no: row.bill_no || null, date: row.date || row.due_date || null, by: row.mark.by_name || '', note: row.mark.note || '' });
  /** a supplier's open bills with their marks (the preview writes nothing; the amount only shapes its proposal) */
  async function readBills(api, partyId, currency) {
    const reply = await api('booksPayPreview', { body: { party_id: partyId, direction: 'out', amount_minor: 1, currency, allocate: 'none', checks: true } });
    return (reply && reply.proposal) || [];
  }
  /** asked again at the press: null, or the refusal of a bank payment that would settle a held bill nobody has said yes to */
  async function stopHeld(api, item, body) {
    if (body.direction !== 'out' || !body.allocations) return null;
    const agreed = item.heldOk || [];
    const held = heldOf(await readBills(api, body.party_id, item.currency), body.allocations).filter((row) => agreed.indexOf(row.against_ref) < 0);
    return held.length ? { ok: false, needs: 'held_bill', held: held.map(heldInfo), why: 'This bill is on hold.' } : null;
  }
  /** the held bills a line would settle and nobody has agreed to */
  function waiting(preview, against, key) {
    const agreed = preview.heldOk[key] || [];
    return (against || []).filter((one) => preview.holds[one.against_ref] && agreed.indexOf(one.against_ref) < 0).map((one) => preview.holds[one.against_ref]);
  }
  /** a money-out line that would settle a held bill is not ready: the one `needs` code the engine already turns into a blocker */
  function holdLine(preview, proposal, key) {
    const paying = proposal && !proposal.needs && proposal.event && proposal.event.type === 'payment_made';
    return paying && waiting(preview, proposal.against, key).length ? Object.assign({}, proposal, { needs: 'held_bill' }) : proposal;
  }
  /** the supplier a money-out line pays, '' when it pays nobody the books know */
  function supplierOf(item) {
    if (!item.event || item.event.type !== 'payment_made') return '';
    return (item.party && item.party.id) || item.event.party || '';
  }
  /** read the marks of one supplier into the preview; a read that fails is read again next time */
  async function readInto(opts, preview, partyId) {
    preview.heldRead[partyId] = true;
    try {
      (await opts.holds(partyId)).filter(isHeld).forEach((row) => { preview.holds[row.against_ref] = heldInfo(row); });
    } catch (failure) {
      delete preview.heldRead[partyId];
      throw failure;
    }
  }
  /** readHolds() (true when something new was read) · heldFor(key) · matchHeld(key) */
  function holdMethods(opts, preview, again) {
    const itemOf = (key) => preview.items.filter((one) => one.key === key)[0];
    const heldFor = function (key) {
      const said = preview.results[key], item = itemOf(key);
      if (said && said.needs === 'held_bill') return said.held;
      return item && item.needs === 'held_bill' ? waiting(preview, item.against, key) : [];
    };
    return {
      heldFor,
      readHolds: async function () {
        if (!opts.holds) return false;
        const wanted = Array.from(new Set(preview.items.map(supplierOf).filter((id) => id && !preview.heldRead[id])));
        if (!wanted.length) return false;
        for (const partyId of wanted) await readInto(opts, preview, partyId);
        again(opts, preview);
        return true;
      },
      matchHeld: function (key) {
        const held = heldFor(key);
        if (!held.length) return { ok: false, why: 'This line is not asking about a held bill.' };
        preview.heldOk[key] = (preview.heldOk[key] || []).concat(held.map((one) => one.against_ref));
        delete preview.results[key];
        again(opts, preview);
        return { ok: true };
      }
    };
  }
  var NOT_BANK_WORDS = 'That receipt was not recorded to the bank, so this line stays open. If it was cash you then paid into the bank, record it as cash banked.';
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
  root.CBPaySpread = { isHeld, heldOf, holdSentence, holdSaid, holdAnswers, holdBox, readBills, stopHeld, holdLine, holdMethods, alreadyPaidBox };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBPaySpread;
})(typeof globalThis !== 'undefined' ? globalThis : this);
