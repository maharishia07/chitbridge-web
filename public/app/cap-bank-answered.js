/* app/cap-bank-answered.js — "Yes, same payment" is kept: the answer is an accept mark of the bank log, and every read of the statement uses it again (FIN-195)
 * OWNS      bankAnsweredOf (which lines of this file are answered, which entries are taken) · bankAnsweredKeys · bankNearRows (the entries just outside the period, for the near question only)
 *           bankNearRead · bankAnsweredKeep (the "Yes" written as a mark) · bankAnsweredPage (what the page's list and reconciliation do with an answered line)
 * CALLED BY cap-bank.js (bankLedger · bankExplain) · cap-bank-sheet.js (bkshPairing · bkshPageFollows); tests tests/bank-same-payment-1225.test.cjs
 * FLOW      press "Yes, same payment" → preview.pairs → bankAnsweredKeep → bkbStep accept, how 'same_payment' → the log. Next read: bankAnsweredOf → pairing.answered / posted → the engine's own match.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS015
 * OWNER     cb-finance
 * RISK      money (decides which entry a statement line is; writes no entry)
 */
'use strict';
const BANK_NEAR_DAYS = 14;
/** the entry number inside a ledger line's id ('MJ/1#3' → 'MJ/1') */
const bankNumberOf = (id) => String(id == null ? '' : id).split('#')[0];
/** each statement line's key, as the engine keys its own rows: the line's facts, #n for the n-th line with the same facts */
function bankAnsweredKeys(lines, lineKey) {
  const seen = {};
  return (lines || []).map((line) => {
    const base = lineKey(line), nth = seen[base] || 0;
    seen[base] = nth + 1;
    return lineKey(line, nth);
  });
}
/**
 * what the kept answers of this account say about this file → { answered: { line index: entry_no }, taken: { entry_no: true }, earlier: { entry_no: true } }.
 * rec = the replayed marks; live = { entry_no: true } of the entries standing in the books as read (a reversed one is not there, so its line asks again); from = the period's first day.
 * A mark of ANOTHER file is not used on a line that has a twin here (same date, amount and reference): which twin it meant cannot be told, so the line asks again (FIN-237).
 */
function bankAnsweredOf(args) {
  const { lines, lineKey, rec, live, from, fileHash } = args;
  const marks = (rec && rec.accepted) || {}, files = (rec && rec.markFile) || {};
  const keys = bankAnsweredKeys(lines, lineKey), bases = (lines || []).map((line) => lineKey(line));
  const out = { answered: {}, taken: {}, earlier: {} };
  const entryOf = (mark) => bankNumberOf(((mark && mark.ledger) || [])[0]);
  keys.forEach((key, index) => {
    const mark = marks[key], entry = entryOf(mark);
    if (!mark || mark.how !== 'same_payment' || !live[entry] || out.taken[entry]) return;
    const twin = bases.filter((base) => base === bases[index]).length > 1; /* sum-ok: lines counted, no money */
    if (twin && files[key] && files[key] !== fileHash) return;
    out.answered[index] = entry;
    out.taken[entry] = true;
  });
  /* an entry a line of an EARLIER statement of this account is: not "missing from this statement", and not offered to another line */
  Object.keys(marks).filter((key) => String(key).slice(0, 10) < String(from || '')).forEach((key) => {
    const entry = entryOf(marks[key]);
    if (entry) out.earlier[entry] = out.taken[entry] = true;
  });
  return out;
}
/** the entries of BANK_NEAR_DAYS either side of the period, as the near question takes them: never one this account's own line made, a transfer apart */
function bankNearRows(rows, period, madeHere) {
  return (rows || [])
    .filter((row) => { const day = String(row.date).slice(0, 10); return (day < period.from || day > period.to) && (String(row.event_type || '') === 'transfer' || !madeHere(row.ref)); })
    .map((row, index) => ({
      entry_id: row.entry_id || null, id: String(row.ref) + '#n' + index, date: String(row.date).slice(0, 10), dr_minor: Number(row.dr_minor) || 0, cr_minor: Number(row.cr_minor) || 0,
      ref: (row.source && row.source.how_ref) || null, narration: row.what || '', entry_no: row.ref, chit_id: row.source_chit_id || null
    }));
}
/** why the entries near the period were not read, '' when they were */
const BANK_NEAR_UNREAD = { said: '' };
/** the one line on a statement line's card when the question "is it already in your books?" could not be checked, with Try again; '' when it was */
function bankNearUnreadHtml() {
  const said = BANK_NEAR_UNREAD.said || (typeof BANK_TRANSFER_ASK !== 'undefined' && BANK_TRANSFER_ASK.unread) || '';
  return said ? '<p class="pe-bad" data-testid="bank-near-unread">' + bkbE(said) + ' <button type="button" data-cbsid="CMP009-B01" class="btn" data-testid="bank-near-unread-retry" onclick="bankBooksReadAgain()">' + bkbE(tx('Try again')) + '</button></p>' : '';
}
const bankNearUnreadWords = () => tx('This could not be checked: whether the payment is already in your books.');
/** a second read, beside the period's own: the period's figures and matching never see these. A failure asks nothing more and is said on the line's card */
async function bankNearRead(period, ledgerRead) {
  const shiftedDay = (iso, by) => new Date(Date.parse(iso + 'T00:00:00Z') + by * 86400000).toISOString().slice(0, 10);
  BANK_NEAR_UNREAD.said = '';
  try {
    const reply = await CBPageMore.readAllPages((after, limit) => api('booksLedger', { params: { account: BANK_PAGE.acct }, query: Object.assign({ from: shiftedDay(period.from, -BANK_NEAR_DAYS), to: shiftedDay(period.to, BANK_NEAR_DAYS), limit }, after ? { after } : {}) }));
    await ledgerRead; /* "was it made here" reads the period's own ledger lines, so the rows are made after they are in */
    return bankNearRows(bksLiveLines(reply && reply.lines), period, bankEntryMadeHere);
  } catch (failure) {
    BANK_NEAR_UNREAD.said = cbRefusalSaid(failure, bankNearUnreadWords());
    bkQuiet('bank-near', failure);
    return [];
  }
}
/** the answers for the lines on the page now: bankAnsweredOf over the period's entries and the near ones */
function bankAnsweredNow(lines) {
  const live = {};
  (BANK_PAGE.ledger || []).concat(BANK_PAGE.near || []).forEach((item) => { live[String(item.entry_no)] = true; });
  return bankAnsweredOf({
    lines, lineKey: CBBankRecon.lineKey, rec: bkbRec(), live, from: (BANK_PAGE.ledgerWindow || {}).from,
    fileHash: bankStoreState.view.file && bankStoreState.view.file.hash
  });
}
/** "Yes, same payment" presses of this session, written as marks (the one accept of the bank log), then forgotten by the sheet: the mark is where the answer lives, so Undo is the one Undo */
function bankAnsweredKeep(controller, engine, account) {
  const made = (controller.pairsMade && controller.pairsMade()) || {};
  if (!Object.keys(made).length) return false;
  const lines = ((controller.view() || {}).parsed || {}).lines || [], refs = engine.project.refsOf(lines, account, lines);
  const keys = bankAnsweredKeys(lines, CBBankRecon.lineKey);
  let wrote = false;
  Object.keys(made).forEach((ref) => {
    const index = refs.indexOf(ref);
    if (index < 0 || !bkbStep({ act: 'accept', key: keys[index], how: 'same_payment', chits: [], ledger: [bankNumberOf(made[ref])] })) return;
    const rec = bkbRec(), file = bankStoreState.view.file;
    if (file && file.hash) (rec.markFile = rec.markFile || {})[keys[index]] = file.hash;
    if (controller.unpair) controller.unpair(ref);
    wrote = true;
  });
  return wrote;
}
/** what the sheet's pairing carries with the kept answers: the entries already a line's, and the ones near the period that may be asked about */
function bankAnsweredPairing(lines, refs, posted) {
  const kept = bankAnsweredNow(lines), answered = {};
  Object.keys(kept.answered).forEach((index) => { posted[refs[index]] = answered[refs[index]] = kept.answered[index]; });
  return { line_refs: refs, posted, answered, taken: kept.taken, near: BANK_PAGE.near || [] };
}
/** what the engine is handed for the page: the entries it matches over, and the posted pairs with the answers added */
function bankAnsweredPage(lines, pairing) {
  const now = bankAnsweredNow(lines), refs = pairing.line_refs || lines.map((line, index) => 'line:' + index);
  const posted = Object.assign({}, pairing.posted), named = {};
  Object.keys(now.answered).forEach((index) => { posted[refs[index]] = now.answered[index]; named[now.answered[index]] = true; });
  return { line_refs: refs, posted, ledger: (BANK_PAGE.ledger || []).concat((BANK_PAGE.near || []).filter((item) => named[item.entry_no])), answered: now };
}
/** the engine's reply as the page lists it: an earlier statement's entry is not "missing", and a line whose entry is dated after the period still explains the difference, in words */
function bankAnsweredLists(explained, lines, ledger, answered, periodTo) {
  const byId = {};
  ledger.forEach((item) => { byId[item.id] = item; });
  const later = (row) => row.ledger.map((id) => byId[id]).filter((item) => item && String(item.date).slice(0, 10) > String(periodTo))[0];
  const open = [];
  explained.rows.forEach((row) => {
    const after = answered.answered[row.i] ? later(row) : null;
    if (row.ledger.length && !after) return;
    const item = Object.assign({ i: row.i }, lines[row.i]);
    if (after) item.narration = txf('{what} (on the statement, in the books on {date})', { what: item.narration || '', date: bkDate(String(after.date).slice(0, 10)) });
    open.push(item);
  });
  return { unmatched_ledger: (explained.unmatched_ledger || []).filter((item) => !answered.earlier[bankNumberOf(item.id)]), unmatched_stmt: open };
}
