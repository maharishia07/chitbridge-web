/* app/bank-others-open.js — WHAT THE ACCOUNT'S OTHER STATEMENTS EXPLAIN, for the one reconciliation of the statement on the page (the owner, 31 Dec 2026: "429.90 unexplained" where nothing was).
 * ID        BKS014
 * OWNS      bankOthersSides(ledger, stmt, others) (pure: what the ONE reconciliation is given) · bankOthers(upTo) (the same for the page; reads the other files once, then draws again)
 * CALLED BY cap-bank.js bankBrs · cap-bank-store.js (the sentence under Sign off)
 * FLOW      the other kept files with lines to answer ──▶ read by the ONE reader, paired by the ONE pairing ──▶ their open lines are bank lines the books lack; an entry posted from their lines is ON the bank, not outstanding
 * ⭐ NOTHING IS SUMMED HERE: the lines go to CBBankRecon.brs. A file that cannot be read, or whose open lines do not count as the server counts them, adds nothing (the page then says what it said before).
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the difference a sign-off is held on)
 */
'use strict';
const BANK_OTHERS = { key: '', lines: [], elsewhere: new Set(), complete: false };
/** the books' lines still outstanding and the bank lines still to post, for one day: an entry made from another statement's line is not outstanding; that statement's open lines are still to post */
function bankOthersSides(ledger, stmt, others, upTo) {
  const by = (line) => String(line.date).slice(0, 10) <= upTo;
  return {
    unmatched_ledger: (ledger || []).filter((item) => by(item) && !others.elsewhere.has(String(item.entry_no))),
    unmatched_stmt: (stmt || []).concat(others.complete ? others.lines.filter(by) : [])
  };
}
/** the entries the books made from lines that are not this statement's (the same rule the matcher pairs by) */
function bankOthersElsewhere(pairing) {
  const own = new Set(pairing.line_refs || []);
  return new Set(Object.keys(pairing.posted || {}).filter((ref) => !own.has(ref)).map((ref) => String(pairing.posted[ref])));
}
/** the account's other kept files that still hold lines (never counted: they are read to find out) */
function bankOthersFiles() {
  const account = typeof bkhAccountByCode === 'function' ? bkhAccountByCode(BANK_PAGE.acct) : null, data = typeof BKST !== 'undefined' && BKST ? BKST.data : null;
  if (!account || !data) return [];
  const shown = typeof BANK_HUB !== 'undefined' ? BANK_HUB.readId : '', parsed = BANK_PAGE.parsed, period = bkstPeriod(parsed) || {};
  const own = (file) => file.id === shown || (file.period_from === period.from && file.period_to === period.to && file.closing_minor === parsed.closing_minor); /* sum-ok: is this the same file: two carried figures compared, nothing shown */
  return bkhKept(data).filter((file) => file.account_id === account.account_id && !own(file) && file.open_lines !== 0);
}
/** one file's open lines, by the one reader and the one pairing; null when it cannot be read or its count differs from the server's */
async function bankOthersRead(file) {
  try {
    const res = await bkstFetchFile(file.id, 'read');
    if (!res.ok) return null;
    const read = CBBankPreviewCheck.parse(CBBankRecon, await res.text(), { format: 'auto', preset: blPresetFor(BANK_PAGE, BKST.data, BANK_PAGE.acct), mapping: blMappingFor(BANK_PAGE, BKST.data, BANK_PAGE.acct), country: bkbCountry() });
    if (!read || !read.ok) return null;
    const pairing = bkshPairing(read.lines), open = read.lines.map((line, i) => ({ line, ref: pairing.line_refs[i] })).filter((one) => !(pairing.posted || {})[one.ref]);
    return file.open_lines === null || open.length === file.open_lines ? open : null;
  } catch (failure) {
    bkQuiet('bank-others', failure);
    return null;
  }
}
/** the other files read, each line once however many files hold it */
async function bankOthersLoad(key, files, ownRefs) {
  const seen = new Set(ownRefs), lines = [];
  let complete = true;
  for (const file of files) {
    const open = await bankOthersRead(file);
    if (!open) complete = false;
    (open || []).forEach(({ line, ref }) => { if (!seen.has(ref)) { seen.add(ref); lines.push(line); } });
  }
  if (BANK_OTHERS.key !== key) return; /* another statement is on the page by now */
  Object.assign(BANK_OTHERS, { lines, complete });
  bankBrs();
  bankPaint();
}
/** what the other statements explain, for the statement on the page */
function bankOthers() {
  if (typeof bkshPairing !== 'function' || !BANK_PAGE.parsed) return { lines: [], elsewhere: new Set(), complete: false };
  const pairing = bkshPairing(BANK_PAGE.parsed.lines);
  BANK_OTHERS.elsewhere = bankOthersElsewhere(pairing);
  const files = bankOthersFiles(), key = [BANK_PAGE.acct, typeof BANK_HUB !== 'undefined' ? BANK_HUB.readId : '', files.map((file) => [file.id, file.open_lines].join(':')).join(), Object.keys(pairing.posted || {}).length].join('|');
  if (key !== BANK_OTHERS.key) {
    Object.assign(BANK_OTHERS, { key, lines: [], complete: !files.length });
    if (files.length) bankOthersLoad(key, files, pairing.line_refs || []);
  }
  return BANK_OTHERS;
}
if (typeof module !== 'undefined') module.exports = { bankOthersSides, bankOthersElsewhere };
