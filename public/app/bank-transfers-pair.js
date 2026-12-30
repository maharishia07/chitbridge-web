/* app/bank-transfers-pair.js — which statement lines of two of the business's own bank accounts are one move (requirement 5 step 1).
 * ID        BKS038
 * OWNS      bktpRows(given) → the rows of the Transfers page · bktpPair(row) → what POST /bank/transfers/accept takes for a row · bktpTickable(row) · bktpSendInParts(pairs, most, send) · bktpKept(marks) → the pairs a person said are not a transfer. Pure: no screen; the one call is handed in.
 * CALLED BY public/app/bank-transfers-page.js; e2e/bank-transfers-pair.test.cjs
 * FLOW      each account's statement lines + the moves already in the books + the lines already posted or waiting → rows: in the books · tie a line to a standing move · both sides (to accept) · waits for the owner · one side only
 * RULE      money out of one own account and the SAME amount into another, on the day it left or up to 14 days after (the server's rule, checked again there); each line once, nearest day first. A person ticks: nothing is posted unasked.
 * REFUSED   a person's "It is not a transfer" (given.refused: [[outRef, inRef]], one ref empty for a line alone): that pair is never proposed again and neither line is proposed by its words; a line refused alone is never proposed.
 * ⭐ NO GUESS: a smaller amount arriving is shown only when the line's own words say transfer and name the other account, and it says so: ticking it posts the move with that fee to bank charges, one entry.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-accounting
 * RISK      money (decides what is offered; never posts)
 */
(function (root) {
  'use strict';
  const BKTP_DAYS = 14;
  const gapDays = (first, second) => Math.round((Date.parse(second + 'T00:00:00Z') - Date.parse(first + 'T00:00:00Z')) / 86400000);
  const inWindow = (leftOn, arrivedOn) => gapDays(leftOn, arrivedOn) >= 0 && gapDays(leftOn, arrivedOn) <= BKTP_DAYS; /* sum-ok: days apart, no money */

  /** every line of every account, flat: { code, ref, date, amount_minor, out, words, used } */
  const linesOf = (accounts) => accounts.reduce((all, account) => all.concat((account.lines || []).map((line) => ({ code: account.code, ref: line.ref, date: line.date, amount_minor: line.amount_minor, out: line.out, words: line.words || '', used: false }))), []); /* sum-ok: the lines of every account put in one list, nothing added */
  /** the unused line nearest in days that passes the test, marked used */
  function take(lines, test, dayOf) {
    const found = lines.filter((line) => !line.used && test(line)).sort((a, b) => dayOf(a) - dayOf(b) || String(a.ref).localeCompare(String(b.ref)))[0] || null;
    if (found) found.used = true;
    return found;
  }
  const row = (state, more) => Object.assign({ state, from: '', to: '', out: null, in: null, date: '', arrived: '', amount_minor: 0, arrived_minor: 0, same_entry: null, entry_no: '' }, more);

  /** the line of one side when the books have not seen that side, else null */
  const unseen = (seen, line) => (!seen && line ? line : null);
  /** a move with a side to tie is 'join'; else the books' own word for it */
  const moveState = (move, fresh) => (fresh.out || fresh.in ? 'join' : move.state === 'other_side_not_seen' ? 'one' : 'books');
  /** a move already in the books: the lines that show it are taken off; a side the books have not seen, whose line is here now, can be tied to it */
  function moveRow(move, lines) {
    const sideOf = (isOut) => take(lines, (line) => line.out === isOut && line.code === (isOut ? move.from : move.to) && line.amount_minor === (isOut ? move.amount_minor : move.arrived_minor) && /* sum-ok: equal amounts, nothing added */
      (isOut ? line.date === move.posting_date : inWindow(move.posting_date, line.date)), (line) => Math.abs(gapDays(move.posting_date, line.date)));
    const out = sideOf(true), into = sideOf(false);
    const fresh = { out: unseen(move.out_seen, out), in: unseen(move.in_seen, into) };
    return row(moveState(move, fresh), { from: move.from, to: move.to, date: move.posting_date, arrived: into ? into.date : '', amount_minor: move.amount_minor, arrived_minor: into || move.in_seen ? move.arrived_minor : 0,
      out: fresh.out, in: fresh.in, same_entry: move.entry_id, entry_no: move.entry_no });
  }
  /** what a person refused: the pairs, the lines of a pair (not proposed by their words), the lines refused alone */
  function refusedOf(list) {
    const no = { pairs: new Set(), paired: new Set(), alone: new Set() };
    list.forEach(([out, into]) => {
      if (out && into) { no.pairs.add(out + '|' + into); no.paired.add(out).add(into); return; }
      no.alone.add(out || into);
    });
    return no;
  }
  /** one row for each refusal whose line is still open here, so that it can be taken back */
  function refusedRows(lines, list) {
    const at = (ref) => (ref ? lines.filter((line) => !line.used && line.ref === ref)[0] || null : null);
    return list.map((not) => {
      const out = at(not[0]), into = at(not[1]), one = out || into;
      return one && row('refused', { from: out ? out.code : '', to: into ? into.code : '', out, in: into, date: one.date, arrived: into ? into.date : '', amount_minor: one.amount_minor, arrived_minor: into ? into.amount_minor : 0, not });
    }).filter(Boolean);
  }
  /** the line of the money arriving for one that left: the same amount into another own account inside the window, never a pair a person refused */
  const arrivalOf = (lines, out, no) => take(lines, (line) => !line.out && line.code !== out.code && line.amount_minor === out.amount_minor && inWindow(out.date, line.date) && !no.pairs.has(out.ref + '|' + line.ref), (line) => gapDays(out.date, line.date)); /* sum-ok: equal amounts, nothing added */

  const pairRow = (state, out, into) => row(state, { from: out.code, to: into.code, out, in: into, date: out.date, arrived: into.date, amount_minor: out.amount_minor, arrived_minor: into.amount_minor, not: [out.ref, into.ref] });
  function bothRows(lines, no) {
    const rows = [];
    lines.filter((line) => line.out).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.ref).localeCompare(String(b.ref))).forEach((out) => {
      if (out.used) return;
      const into = arrivalOf(lines, out, no);
      if (!into) return;
      out.used = true;
      rows.push(pairRow('both', out, into));
    });
    return rows;
  }
  /** a line whose own words say a transfer to or from another own account, with no equal partner: less arrived (proposed fee) or the other side not seen */
  function wordRows(lines, namedIn, no) {
    const rows = [];
    lines.filter((line) => !line.used && !no.paired.has(line.ref)).forEach((line) => {
      if (line.used) return;
      const other = namedIn(line);
      if (!other) return;
      line.used = true;
      const short = line.out ? take(lines, (into) => !into.out && !no.paired.has(into.ref) && into.code === other && into.amount_minor < line.amount_minor && inWindow(line.date, into.date) && namedIn(into) === line.code, (into) => gapDays(line.date, into.date)) : null; /* sum-ok: which amount is smaller, nothing added */
      if (short) { rows.push(pairRow('fee', line, short)); return; }
      const sides = line.out ? { from: line.code, to: other, not: [line.ref, ''] } : { from: other, to: line.code, arrived: line.date, arrived_minor: line.amount_minor, not: ['', line.ref] };
      rows.push(row('one', Object.assign({ date: line.date, amount_minor: line.amount_minor }, sides)));
    });
    return rows;
  }
  /**
   * given: { accounts: [{ code, name, lines: [{ ref, date, amount_minor, out, words }] }], moves: GET /bank/transfers moves, posted: [ref], refused: [[outRef, inRef]], waiting(ref) → bool, namedIn(line) → the code of the other own account its words name, or '' }
   * → rows, newest day first, each with an id
   */
  function bktpRows(given) {
    const lines = linesOf(given.accounts || []), posted = new Set(given.posted || []);
    const books = (given.moves || []).map((move) => moveRow(move, lines));
    const spoken = lines.filter((line) => !line.used && posted.has(line.ref)).map((line) => Object.assign({}, line));
    lines.forEach((line) => { if (posted.has(line.ref)) line.used = true; });
    const no = refusedOf(given.refused || []), refused = refusedRows(lines, given.refused || []);
    const waits = [];
    const waiting = given.waiting || (() => false);
    lines.filter((line) => !line.used && waiting(line.ref)).forEach((line) => {
      if (line.used) return;
      line.used = true;
      const partner = line.out ? arrivalOf(lines, line, no) : null;
      waits.push(row('waits', line.out ? { from: line.code, to: partner ? partner.code : '', date: line.date, arrived: partner ? partner.date : '', amount_minor: line.amount_minor, arrived_minor: partner ? partner.amount_minor : 0 } : { to: line.code, date: line.date, arrived: line.date, amount_minor: line.amount_minor, arrived_minor: line.amount_minor }));
    });
    lines.forEach((line) => { if (no.alone.has(line.ref)) line.used = true; });
    const rows = books.concat(waits, refused, bothRows(lines, no), wordRows(lines, given.namedIn || (() => ''), no));
    rows.filter((one) => one.state === 'one').forEach((one) => elsewhereOf(one, spoken));
    return rows.sort((a, b) => String(b.date).localeCompare(String(a.date))).map((one, at) => Object.assign(one, { id: 't' + at, currency: given.currency }));
  }
  /** the account that shows no line of a move with one side */
  const bktpLacks = (one) => (one.arrived || one.arrived_minor ? one.from : one.to); /* sum-ok: has money arrived at all */
  /** the missing side's line may be there, already posted to another ledger: it is named, so that the move does not read as missing */
  function elsewhereOf(one, lines) {
    const code = bktpLacks(one), out = code === one.from, amount = (!out && one.arrived_minor) || one.amount_minor; /* sum-ok: which of two amounts */
    const found = lines.filter((line) => !line.taken && line.code === code && line.out === out && line.amount_minor === amount && /* sum-ok: equal amounts, nothing added */
      (out ? inWindow(line.date, one.date) : inWindow(one.date, line.date)))[0];
    if (!found) return;
    found.taken = true; /* one line answers one move */
    one.elsewhere = { ref: found.ref, date: found.date, amount_minor: found.amount_minor };
  }
  const bktpTickable = (one) => one.state === 'both' || one.state === 'join' || one.state === 'fee';
  const lineFacts = (line) => (line ? { ref: line.ref, date: line.date, amount_minor: line.amount_minor } : undefined);
  /** the pair the accept door takes */
  function bktpPair(one) {
    const pair = { from: one.from, to: one.to };
    if (one.out) pair.out = lineFacts(one.out);
    if (one.in) pair.in = lineFacts(one.in);
    if (one.state === 'fee') pair.fee_minor = CBUiMoney.wholeOp('diffWhole', one.amount_minor, one.arrived_minor, one.currency); /* said in figures: the server posts only what was ticked */
    if (one.state === 'join') pair.same_entry = one.same_entry;
    return pair;
  }
  /** the pairs sent in parts of at most `most` (send(part) → { done, held, refused }), the answers added up; a part that fails stops there, and what was already recorded stays counted */
  async function bktpSendInParts(pairs, most, send) {
    const total = { done: [], held: [], refused: [] };
    for (let at = 0; at < pairs.length; at += most) {
      try {
        const reply = await send(pairs.slice(at, at + most));
        Object.keys(total).forEach((key) => total[key].push(...(reply[key] || [])));
      } catch (failure) {
        total.refused.push({ why: String((failure && failure.message) || failure) });
        break;
      }
    }
    return total;
  }
  /** the bank log's "not a transfer" marks → [[outRef, inRef]]: the newest word on each pair stands */
  const BKTP_NOT = 'not-transfer:';
  function bktpKept(marks) {
    const said = new Map();
    (marks || []).filter((mark) => String(mark.line_key).indexOf(BKTP_NOT) === 0).sort((a, b) => Number(a.seq) - Number(b.seq)).forEach((mark) => said.set(mark.line_key, mark.how)); /* sum-ok: marks put in the order made, no money */
    return [...said].filter((one) => one[1] === 'not_transfer').map((one) => one[0].slice(BKTP_NOT.length).split('|'));
  }
  root.CBBankTransfersPair = { kept: bktpKept, key: (pair) => BKTP_NOT + pair.join('|'), rows: bktpRows, pair: bktpPair, tickable: bktpTickable, lacks: bktpLacks, sendInParts: bktpSendInParts, DAYS: BKTP_DAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankTransfersPair;
})(typeof globalThis !== 'undefined' ? globalThis : this);
