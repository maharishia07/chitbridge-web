/* app/cap-bank-others-open.js — WHAT THE ACCOUNT'S OTHER STATEMENTS EXPLAIN, for the one reconciliation of the statement on the page (the owner, 31 Dec 2026: "429.90 unexplained" where nothing was).
 * ID        BKS014
 * OWNS      bankOthersSides(ledger, stmt, others, upTo) (pure: what the ONE reconciliation is given) · bankOthers() (the other files, read once, then drawn again) · bankOthersHead(files) (the words of the one line that opens them)
 * CALLED BY cap-bank.js bankBrs · cap-bank-store.js (the sentence under Sign off)
 * FLOW      the other kept files ──▶ read by the ONE reader, paired by the ONE pairing over the posted lines of THEIR days ──▶ their open lines are bank lines the books lack; an entry posted from their lines is ON the bank, not outstanding
 * ⭐ NOTHING IS SUMMED HERE: the lines go to CBBankRecon.brs. Each other file is matched as the page matches its own (CBBankRecon.explain, the kept answers), so a line already in the books by hand is not counted twice. A file that cannot be read adds nothing.
 * ⭐ NOT KNOWN IS NOT OPEN: while another statement's lines, its days' books or its days' posted lines are not read, or the page still holds the statement before the one asked for, nothing is listed, judged or counted.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the difference a sign-off is held on)
 */
'use strict';
const BANK_OTHERS = { lines: {}, posted: [], key: '', files: [], elsewhere: new Set(), complete: false, said: '' };
/** the books' lines still outstanding and the bank lines still to post, for one day: an entry made from another statement's line is not outstanding; each other statement is matched over what is left, and its open lines are still to post */
function bankOthersSides(ledger, stmt, others, upTo) {
  const by = (line) => String(line.date).slice(0, 10) <= upTo;
  const here = (item) => !others.elsewhere.has(String(item.entry_no));
  const left = (ledger || []).filter((item) => by(item) && here(item));
  let pool = left.concat((others.books || []).filter(here)); /* their own days' entries too: a line entered by hand before this statement's days is in the books */
  const open = new Map(); /* each line once, however many files hold it */
  (others.complete ? others.files : []).forEach((file) => {
    const said = others.match(file, pool);
    said.open.forEach((line) => { if (!open.has(line.ref_key)) open.set(line.ref_key, Object.assign(line, { file_id: file.id })); }); /* the first statement that holds it */
    pool = said.left;
  });
  const free = new Set(pool.map((item) => item.id));
  return { unmatched_ledger: others.complete ? left.filter((item) => free.has(item.id)) : left, unmatched_stmt: (stmt || []).concat(Array.from(open.values()).filter(by)) };
}
/** one other file over the entries still outstanding, matched as the page matches its own statement → { open: its lines not in the books, left: the entries it does not hold } */
function bankOthersMatch(file, ledger) {
  const kept = bankAnsweredPage(file.lines, file.pairing);
  const explained = CBBankRecon.explain(file.lines, ledger, [], { window_days: 3, bank_account: bkwAccount(), line_refs: kept.line_refs, posted: kept.posted, country: bkbCountry() });
  const lists = bankAnsweredLists(explained, file.lines, ledger, kept.answered, BANK_PAGE.to);
  const early = typeof CBBankOpening !== 'undefined' && typeof booksStartOf === 'function' ? CBBankOpening.beforeStart(file.lines, booksStartOf()).at : {}; /* the ONE classification: a line before the books start is the opening's, on every statement */
  const open = lists.unmatched_stmt.filter((line) => !early[line.i] && !kept.posted[kept.line_refs[line.i]]).map((line) => Object.assign({ ref_key: kept.line_refs[line.i] }, line));
  return { open, left: lists.unmatched_ledger };
}
/** the entries the books made from lines that are not this statement's (the same rule the matcher pairs by) */
function bankOthersElsewhere(pairing) {
  const own = new Set(pairing.line_refs || []);
  return new Set(Object.keys(pairing.posted || {}).filter((ref) => !own.has(ref)).map((ref) => String(pairing.posted[ref])));
}
/** the statement the Bank page asked to read ('' when none, or the hub is not on this page) */
function bankHubRead() {
  return typeof BANK_HUB !== 'undefined' ? BANK_HUB.readId : '';
}
/** the account's other kept files that still hold lines (never counted: they are read to find out); an unsigned one kept as 0 is read too, so a count kept wrongly is put right */
function bankOthersFiles() {
  const account = typeof bkhAccountByCode === 'function' ? bkhAccountByCode(BANK_PAGE.acct) : null, data = typeof BKST !== 'undefined' && BKST ? BKST.data : null;
  if (!account || !data) return [];
  const shown = BANK_PAGE.fileId || bankHubRead(), parsed = BANK_PAGE.parsed, period = bkstPeriod(parsed) || {};
  const own = (file) => file.id === shown || (file.period_from === period.from && file.period_to === period.to && file.closing_minor === parsed.closing_minor); /* sum-ok: is this the same file: two carried figures compared, nothing shown */
  const unsigned = new Set((typeof bhcUnsigned === 'function' ? bhcUnsigned(data, account) : []).map((file) => file.id));
  const apart = (file) => !period.from || String(file.period_to) < period.from || String(file.period_from) > period.to; /* a file kept as 0 that shares days with this statement holds the same bank lines: read again here, one line would be counted twice */
  const wanted = (file) => file.open_lines !== 0 || (unsigned.has(file.id) && apart(file)) || BANK_OTHERS.files.some((one) => one.id === file.id); /* a count kept from this read does not read again */
  return bkhKept(data).filter((file) => file.account_id === account.account_id && !own(file) && wanted(file));
}
/** one file's lines, by the one reader; null when it cannot be read */
async function bankOthersRead(file) {
  const held = BANK_PAGE.acct + '|' + file.id; /* a kept file's text never changes: read once, paired afresh */
  const asFile = (lines) => ({ id: file.id, lines, quiet: file.open_lines === 0 }); /* quiet: kept as having nothing to answer, so no line of the page's words lists it */
  if (BANK_OTHERS.lines[held]) return asFile(BANK_OTHERS.lines[held]);
  try {
    const res = await bkstFetchFile(file.id, 'read');
    if (!res.ok) return null;
    const read = CBBankPreviewCheck.parse(CBBankRecon, await res.text(), { format: 'auto', preset: blPresetFor(BANK_PAGE, BKST.data, BANK_PAGE.acct), mapping: blMappingFor(BANK_PAGE, BKST.data, BANK_PAGE.acct), country: bkbCountry() });
    return read && read.ok ? asFile((BANK_OTHERS.lines[held] = read.lines)) : null;
  } catch (failure) {
    bkQuiet('bank-others', failure);
    return null;
  }
}
/** the books' lines of the other statements' days that the page's own read does not hold; null when they cannot be read, and the page says so (`said`) */
async function bankOthersBooks(files, key) {
  const from = files.map((file) => String(file.period_from).slice(0, 7) + '-01').sort()[0], to = String(BANK_PAGE.to || '').slice(0, 10);
  try {
    const reply = await bankSoLedger(BANK_PAGE.acct, { from, to }, from, to);
    const held = new Set((BANK_PAGE.ledger || []).map((item) => item.entry_id));
    return bankLedgerLines(reply).filter((item) => !held.has(item.entry_id));
  } catch (failure) {
    if (BANK_OTHERS.key === key) BANK_OTHERS.said = cbRefusalSaid(failure, tx('The books figure for the statement dates could not be read. Open the Bank page again.'));
    return null;
  }
}
/** the bank lines already posted on the other statements' days: the page's own read of the log stops at its statement's days. null when they are not all known */
async function bankOthersPosted(files, key) {
  const from = files.map((file) => String(file.period_from).slice(0, 10)).sort()[0], to = files.map((file) => String(file.period_to).slice(0, 10)).sort().pop();
  try {
    const log = await api('booksBankLog', { query: { account: BANK_PAGE.acct, from, to, marks_limit: 0 }, fresh: true });
    return log && Array.isArray(log.posted) && !log.posted_more ? log.posted : null;
  } catch (failure) {
    if (BANK_OTHERS.key === key) BANK_OTHERS.said = cbRefusalSaid(failure, tx('The lines already posted could not be read, so the other statements are not listed. Open the Bank page again.'));
    return null;
  }
}
/** the other files read, then the difference and the page said again */
async function bankOthersLoad(key, files) {
  const read = [];
  for (const file of files) read.push(await bankOthersRead(file));
  const books = await bankOthersBooks(files, key), posted = await bankOthersPosted(files, key);
  if (BANK_OTHERS.key !== key) return; /* another statement is on the page by now */
  const readable = read.filter(Boolean);
  readable.forEach((file) => { file.pairing = bkshPairing(file.lines, posted); });
  Object.assign(BANK_OTHERS, { files: readable, books: books || [], posted: posted || [], complete: read.every(Boolean) && !!books && !!posted, done: true, said: BANK_OTHERS.said || (posted ? '' : tx('The lines already posted could not be read, so the other statements are not listed. Open the Bank page again.')) });
  bankBrs();
  bankPaint();
  if (typeof bnoAgain === 'function') bnoAgain(); /* the one-screen page is told too: after a post this read lands after its last paint */
}
/** nothing can be judged yet: another statement is asked for and its lines are not the page's yet, or the posted lines of the page's own are not read */
function bankOthersTooEarly() {
  const asked = bankHubRead(), held = BANK_PAGE.fileId;
  if (asked && held && asked !== held) return true;
  return typeof bankStoreState !== 'undefined' && !!bankStoreState.postedUnknown;
}
/** what the other statements explain, for the statement on the page */
function bankOthers() {
  if (typeof bkshPairing !== 'function' || !BANK_PAGE.parsed) return { files: [], elsewhere: new Set(), complete: false };
  BANK_OTHERS.match = bankOthersMatch;
  const failed = typeof bankStoreState !== 'undefined' && !!bankStoreState.postedFailed; /* the log could not be read: said, never "reading" for ever */
  if (bankOthersTooEarly()) return Object.assign(BANK_OTHERS, { key: '', files: [], books: [], posted: [], elsewhere: new Set(), complete: false, done: failed, said: failed ? tx('The lines already posted could not be read, so the other statements are not listed. Open the Bank page again.') : '' });
  const pairing = bkshPairing(BANK_PAGE.parsed.lines);
  const files = bankOthersFiles(), key = [BANK_PAGE.acct, bankHubRead(), files.map((file) => file.id).join(), Object.keys(pairing.posted || {}).length].join('|');
  if (key !== BANK_OTHERS.key) {
    Object.assign(BANK_OTHERS, { key, files: [], books: [], posted: [], complete: !files.length, done: false, said: '' });
    if (files.length) bankOthersLoad(key, files);
  }
  BANK_OTHERS.elsewhere = bankOthersElsewhere(bkshPairing(BANK_PAGE.parsed.lines, BANK_OTHERS.posted));
  return BANK_OTHERS;
}
/** true when the other statements' lines are the whole difference, and every one of them is among the statements the line lists */
function bankOthersExplainAll(files) {
  const whole = typeof BANK_PAGE !== 'undefined' && BANK_OTHERS.complete && BANK_PAGE.brs && BANK_PAGE.brsAlone;
  if (!whole || BANK_PAGE.brs.difference_minor !== 0 || !BANK_PAGE.brsAlone.difference_minor) return false; /* sum-ok: the engine's own two differences read as they are, to choose the words */
  const listed = new Set(files.map((file) => file.id));
  return BANK_OTHERS.files.every((file) => file.quiet || listed.has(file.id));
}
/** the words of the one line that opens the other statements: the figure that is on them, when nothing else is apart; that they could not be read; else '' (the line then counts them) */
function bankOthersHead(files) {
  if (BANK_OTHERS.said) return BANK_OTHERS.said;
  if (!bankOthersExplainAll(files)) return '';
  const apart = BANK_PAGE.brsAlone.difference_minor, amount = bkbFig(Math.abs(apart), undefined); /* sum-ok: the engine's own difference without them, its sign said in words */
  if (apart < 0) return txn('{amount} money out is on the other statement', '{amount} money out is on the {n} other statements', files.length, { amount, n: files.length }); /* sum-ok: which way it goes */
  return txn('{amount} is on the other statement', '{amount} is on the {n} other statements', files.length, { amount, n: files.length });
}
if (typeof module !== 'undefined') module.exports = { bankOthersSides, bankOthersElsewhere };
