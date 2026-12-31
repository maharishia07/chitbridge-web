/* app/cap-bank-transfer.js - "Same transfer, or another one?": the books ask before the other side of a move between two own accounts is entered (requirement 5 step 0; api 409 BANK_TRANSFER_STANDS)
 * ID        BKS014
 * OWNS      bktDoor(api, accountOf) (the post door with the statement's account stated, and the question asked and answered) · bktAsk(existing) (the two choices) · bktSides (from which account to which)
 *           · the same door's question for money in (a sale, the owner's money) that looks already in the books (409 BANK_MONEY_STANDS): Yes, another one, or No;
 *           money standing in takings or an open invoice: go there, or "No, this is other money" (bktWayHtml, bktTakeWay)
 *           · bktMovesRead / bktNearBox (the ONE question when the entry nearby is a move between own accounts: asked in the move's own words, and not asked a second time at Save)
 * CALLED BY cap-bank-sheet.js (the Bank page's post adapter)
 * FLOW      a move from a bank line → line_account stated → 409 with the entries it may be → asked → "same": sent again with same_entry (claims, posts nothing) · "another": with another_than (posts)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (a second entry for one movement of money)
 */
'use strict';
const BKT_CODE = 'BANK_TRANSFER_STANDS';
const BKT_MONEY = 'BANK_MONEY_STANDS';
const BANK_TRANSFER_ASK = { done: null, watch: 0, moves: {}, no: {}, unread: '' };
const bktBankMove = (body) => !!body && body.kind === 'contra' && /^bank:/.test(String(body.client_ref || ''));
/** the statement's own account said on a move from a bank line */
const bktStated = (body, accountOf) => (bktBankMove(body) && accountOf() ? Object.assign({}, body, { line_account: String(accountOf()) }) : body);
/** the entries a refusal or a batch row names, or null when it is not this question */
function bktExisting(said) {
  const data = Object(said).data || said || {};
  const code = data.code || (data.error && data.error.code);
  if ((code !== BKT_CODE && code !== BKT_MONEY) || !Array.isArray(data.existing) || !data.existing.length) return null;
  return code === BKT_MONEY ? data.existing.map((one) => Object.assign({ money: true }, one)) : data.existing;
}
/** an entry that holds the same money: its number, day and amount */
const bktMoneyLine = (one) => '<p data-testid="bkt-entry">' + bkbE(txf('{no}, {date}: {amount}', { no: one.entry_no, date: bkDate(one.posting_date), amount: bkMoney(one.amount_minor, one.currency) })) + '</p>';
/** where the money stands, other than the bank account: the heading, the button that goes there, and the answer the line then takes ('' = the person picks the invoice in the list) */
const BKT_WAYS = {
  clear_takings: { head: 'Takings of this amount are waiting to reach the bank. Is this deposit those takings?', go: 'Yes, clear them', kind: 'card_settlement' },
  part_of_takings: { head: 'Card takings of {amount} are not banked yet. Is this deposit part of them?', go: 'Yes, clear them', kind: 'card_settlement' },
  move_cash: { head: 'This amount of takings is still in cash in hand. Is this deposit that cash?', go: 'Yes, move it from cash in hand', kind: 'cash' },
  match_invoice: { head: 'There is an open invoice this money may pay. Is this that payment?', go: 'Match the invoice', kind: '' }
};
const bktWayHead = (one) => (one.way === 'part_of_takings' ? txf(BKT_WAYS[one.way].head, { amount: bkMoney(one.total_minor, one.currency) }) : tx(BKT_WAYS[one.way].head));
/** held for money standing elsewhere: go there, or say it is other money (kept with the person's name) */
const bktWayHtml = (existing) => '<div class="bkw" data-testid="bkt-ask"><h3>' + bkbE(bktWayHead(existing[0])) + '</h3>' + existing.map(bktMoneyLine).join('') +
  '<div class="mfoot"><button data-cbsid="CMP003" type="button" class="btn" data-testid="bkt-cancel" data-answer="" onclick="bktPick(this)">' + bkbE(tx('Cancel')) + '</button>' +
  bktButton('another', tx('No, this is other money'), false) + bktButton('way', tx(BKT_WAYS[existing[0].way].go), true) + '</div></div>';
/** the line leaves "a sale" (or the owner's money) and takes the answer that says where the money stood */
function bktTakeWay(ref, way) {
  const ctl = bkshNow().ctl, item = ctl.view().items.filter((one) => one.ref === ref)[0];
  if (!item) return;
  ctl.changeAnswer(item.key);
  if (BKT_WAYS[way].kind) ctl.resolveLine(item.key, { kind: BKT_WAYS[way].kind });
  BANK_ONE.open = item.key;
  bnoAgain();
}
/** the money question: Yes posts it as another one, No leaves the line as it is */
function bktMoneyHtml(existing) {
  if (BKT_WAYS[existing[0].way]) return bktWayHtml(existing);
  return '<div class="bkw" data-testid="bkt-ask"><h3>' + bkbE(tx('The same money is already in the books. Is this another one?')) + '</h3>' + existing.map(bktMoneyLine).join('') +
    '<div class="mfoot"><button data-cbsid="CMP003" type="button" class="btn" data-testid="bkt-cancel" data-answer="" onclick="bktPick(this)">' + bkbE(tx('No')) + '</button>' + bktButton('another', tx('Yes'), false) + '</div></div>';
}
function bktAnswerWith(answer) {
  clearInterval(BANK_TRANSFER_ASK.watch);
  const done = BANK_TRANSFER_ASK.done;
  BANK_TRANSFER_ASK.done = null;
  bktRowGone();
  if (typeof closeModal === 'function') closeModal();
  if (done) done(answer);
}
/** a press on one of the choices */
function bktPick(button) {
  bktAnswerWith(button.getAttribute('data-answer'));
}
const bktButton = (answer, words, strong) => '<button data-cbsid="CMP005" type="button" class="btn' + (strong ? ' pri' : '') + '" data-testid="bkt-' + answer + '" data-answer="' + answer + '" onclick="bktPick(this)">' + bkbE(words) + '</button>';
/** the account's own name for a code, from the page's chart; the code where there is none */
const bktName = (code) => ((((typeof BANK_PAGE !== 'undefined' && BANK_PAGE.accts) || []).filter((one) => String(one.code) === String(code))[0]) || {}).name || String(code);
/** an entry in words: from which account to which, the day, the amount; its number small beside them */
const bktLine = (one) => '<p data-testid="bkt-entry">' + bkbE(txf('From {from} to {to} on {date}: {amount}', { from: bktName(one.from), to: bktName(one.to), date: bkDate(one.posting_date), amount: bkMoney(one.amount_minor, one.currency) })) + ' <small>' + bkbE(one.entry_no) + '</small></p>';
/** the moves between own accounts around the statement's days, by entry number; a failure leaves the older question */
async function bktMovesRead(api, period) {
  const shiftedDay = (iso, by) => new Date(Date.parse(iso + 'T00:00:00Z') + by * 86400000).toISOString().slice(0, 10);
  BANK_TRANSFER_ASK.moves = {};
  BANK_TRANSFER_ASK.no = {};
  BANK_TRANSFER_ASK.unread = '';
  try {
    const reply = await api('booksBankTransfers', { query: { from: shiftedDay(period.from, -14), to: shiftedDay(period.to, 14) }, fresh: true });
    ((reply && reply.moves) || []).forEach((move) => { BANK_TRANSFER_ASK.moves[move.entry_no] = move; });
  } catch (failure) {
    BANK_TRANSFER_ASK.unread = cbRefusalSaid(failure, bankNearUnreadWords());
    if (typeof bkQuiet === 'function') bkQuiet('bank-moves', failure);
  }
}
/** the one question for a nearby entry that is a move between own accounts, or '' when it is not one */
function bktNearBox(item, first, dataKey) {
  const move = first && BANK_TRANSFER_ASK.moves[first.entry_no];
  if (!move) return '';
  const button = (act, words, cls, more) => '<button data-cbsid="BKS017-B12" type="button" class="' + cls + '" data-act="' + act + '"' + dataKey(item) + (more || '') + ' data-testid="bkt-near-' + act + '">' + bkbE(words) + '</button>';
  return '<span class="bd-ask" data-testid="bd-near-ask">' + bkbE(tx('Is this move already in your books?')) + '</span>' + bktLine(Object.assign({ currency: move.currency }, move)) +
    button('pair', tx('Same transfer'), 'bd-btn bd-go', ' data-id="' + bkbE(first.id) + '"') + ' ' + button('notmatch', tx('Another transfer'), 'bd-btn', ' data-bkt-no="' + bkbE(move.entry_id) + '" data-bkt-line="' + bkbE(item.ref || '') + '"');
}
/** "Another transfer" pressed: remembered for that line, so Save does not ask it again */
function bktSaidNo(line, entryId) {
  (BANK_TRANSFER_ASK.no[line] || (BANK_TRANSFER_ASK.no[line] = [])).push(entryId);
}
const bktAlreadyNo = (line, existing) => existing.every((one) => (BANK_TRANSFER_ASK.no[line] || []).includes(one.entry_id));
if (typeof document !== 'undefined') {
  document.addEventListener('click', (press) => {
    const button = press.target && press.target.closest ? press.target.closest('[data-bkt-no]') : null;
    if (button) bktSaidNo(button.getAttribute('data-bkt-line'), button.getAttribute('data-bkt-no'));
  }, true);
}
/** the window: the entries, then the choices; "same" only while one of them may still be this line */
function bktHtml(existing) {
  const same = existing.some((one) => one.may_be_same !== false);
  return '<div class="bkw" data-testid="bkt-ask"><h3>' + bkbE(tx('Is this move already in your books?')) + '</h3>' + existing.map(bktLine).join('') +
    '<div class="mfoot"><button data-cbsid="CMP003" type="button" class="btn" data-testid="bkt-cancel" data-answer="" onclick="bktPick(this)">' + bkbE(tx('Cancel')) + '</button>' +
    bktButton('another', tx('Another transfer'), !same) + (same ? bktButton('same', tx('Same transfer'), true) : '') + '</div></div>';
}
/** the question under its own line: the one-screen Bank page's, else the Transfers page's; false when neither shows that line */
const bktOnRow = (ref, html) => (typeof bnoAskRow === 'function' && bnoAskRow(ref, html)) || (typeof bxtAskRow === 'function' && bxtAskRow(ref, html));
/** answered: the question leaves whichever page it stood on */
function bktRowGone() {
  if (typeof bnoAskGone === 'function') bnoAskGone();
  if (typeof bxtAskGone === 'function') bxtAskGone();
}
/** → 'same' | 'another' | '' (left: the question went from the page any other way). On the one-screen Bank page it stands under the line; elsewhere in a window */
function bktAsk(existing, ref) {
  return new Promise((done) => {
    BANK_TRANSFER_ASK.done = done;
    const html = existing[0].money ? bktMoneyHtml(existing) : bktHtml(existing);
    if (!bktOnRow(ref, html)) modal(html, false);
    BANK_TRANSFER_ASK.watch = setInterval(() => {
      if (!document.querySelector('[data-testid="bkt-ask"]')) bktAnswerWith('');
    }, 400);
  });
}
/** the body that answers the question. "Same transfer" on a line answered as something else (income, an expense) is sent as that move, so the line is claimed and nothing is posted */
function bktReply(body, answer, existing, account) {
  if (answer !== 'same') return Object.assign({}, body, { another_than: (body.another_than || []).concat(existing.map((one) => one.entry_id)) }); /* every "other money" said so far goes with it */
  const one = existing.filter((entry) => entry.may_be_same !== false)[0];
  if ((body.kind || body.event) === 'contra') return Object.assign({}, body, { same_entry: one.entry_id });
  return Object.assign({ kind: 'contra', client_ref: body.client_ref, from: one.from, to: one.to, amount_minor: one.amount_minor, date: body.date, same_entry: one.entry_id }, account ? { line_account: String(account) } : {});
}
/** one move: sent, asked about when the books say so, answered; left unanswered, the refusal stands */
async function bktOne(api, body, accountOf) {
  try {
    return await api('booksEventPost', { body });
  } catch (failure) {
    const existing = bktExisting(failure);
    const answer = existing ? (bktAlreadyNo(body.client_ref, existing) ? 'another' : await bktAsk(existing, body.client_ref)) : '';
    if (answer === 'way') setTimeout(() => bktTakeWay(body.client_ref, existing[0].way), 0); /* after the refusal is on the line */
    if (!answer || answer === 'way') throw failure;
    return bktOne(api, bktReply(body, answer, existing, accountOf && accountOf()), accountOf); /* another place may hold the same money: that is asked too */
  }
}
/** a batch: each row the books ask about is put to the person, one after another, and its row replaced by the answer */
async function bktMany(api, options, accountOf) {
  const events = options.body.events;
  const reply = await api('booksEventsBatch', Object.assign({}, options, { body: Object.assign({}, options.body, { events }) }));
  const results = (reply && reply.results) || [];
  for (let at = 0; at < results.length; at++) {
    const existing = bktExisting(results[at]);
    const answer = existing ? (bktAlreadyNo(events[at].client_ref, existing) ? 'another' : await bktAsk(existing, events[at].client_ref)) : '';
    if (answer === 'way') setTimeout(() => bktTakeWay(events[at].client_ref, existing[0].way), 0);
    else if (answer) results[at] = Object.assign({ index: at, ok: true }, await bktOne(api, bktReply(events[at], answer, existing, accountOf && accountOf()), accountOf));
  }
  return reply;
}
/** the pair again, with the person's answer on it */
function bktPairReply(pair, answer, existing) {
  if (answer !== 'same') return Object.assign({}, pair, { another_than: existing.map((one) => one.entry_id) });
  return Object.assign({}, pair, { same_entry: existing.filter((one) => one.may_be_same !== false)[0].entry_id });
}
/** transfers accepted in one call: each pair the books ask about is put on its own row, one after another, and sent again with the answer; left unanswered, its refusal stands */
async function bktPairs(send, pairs, refOf) {
  const reply = await send(pairs), total = { done: reply.done || [], held: reply.held || [], refused: [] };
  for (const one of reply.refused || []) {
    const pair = pairs[one.index], existing = bktExisting(one);
    const answer = existing ? await bktAsk(existing, refOf(pair)) : '';
    const again = answer ? await send([bktPairReply(pair, answer, existing)]) : { refused: [one] };
    Object.keys(total).forEach((key) => total[key].push(...(again[key] || [])));
  }
  return total;
}
/** step 2 of "a transfer": the statement's own side is said, the box picks the other one. Money out leaves this account, money in arrives in it. null for any other answer */
function bktSides(item, choice, name) {
  if (choice.id !== 'transfer' || !name) return null;
  const out = item.line.debit_minor > 0; /* sum-ok: a zero test: did the money go out */
  return { label: bkbE(tx(out ? 'To' : 'From')), fixed: '<p class="bd-flow-side" data-testid="bd-flow-side"><span class="bd-ask">' + bkbE(tx(out ? 'From' : 'To')) + '</span> ' + bkbE(name) + '</p>' };
}
/** money in as a sale or the owner's own carries the bank's words, so the books can know the payer of an open invoice */
function bktWorded(body) {
  if (body.narration || (body.kind !== 'bank_sale' && body.kind !== 'capital') || typeof bkshNow !== 'function') return body;
  const item = bkshNow().ctl.view().items.filter((one) => one.ref === body.client_ref)[0];
  return item && item.line.narration ? Object.assign({}, body, { narration: String(item.line.narration).slice(0, 200) }) : body;
}
/** the api as the post adapter calls it; accountOf() → the code of the account whose statement is on the page */
function bktDoor(api, accountOf) {
  return (name, options) => {
    if (name === 'booksEventPost') return bktOne(api, bktWorded(bktStated(options.body, accountOf)), accountOf);
    if (name === 'booksEventsBatch') return bktMany(api, Object.assign({}, options, { body: Object.assign({}, options.body, { events: options.body.events.map((body) => bktWorded(bktStated(body, accountOf))) }) }), accountOf);
    return api(name, options);
  };
}
if (typeof module !== 'undefined') module.exports = { bktDoor, bktExisting, bktReply, bktStated, bktSides, bktNearBox, bktMovesRead, bktSaidNo };
