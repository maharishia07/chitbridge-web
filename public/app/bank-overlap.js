/* app/bank-overlap.js — a statement whose lines are already in an earlier statement keeps only its NEW lines, and says how many (bank flow v2, 17 Dec 2026)
 * OWNS      boNewOnly (pure: the lines, the earlier files' lines, the engine's fingerprint → { lines, dropped, kept }) · boPaidAgain (pure: the payments made more than once across statements) · boEarlierFiles (which kept files count as earlier) · boWords (the sentence) · boApply / bankOverlapApply (the press: read the earlier files, filter the page's lines) · boTransferHints (control b)
 * CALLED BY cap-bank.js bankTake (one call after the file is read) and bank-band.js (the transfer hint, through bankTransferHints); tests e2e/bank-finish-1217.test.cjs
 * FLOW      parsed lines ──▶ the account's earlier kept files that cross the period (GET /bank/statement-files/:id/file, read by the ONE reader) ──▶ per FINGERPRINT counts: a fingerprint held n times in an earlier file and m times in this one leaves max(m - n, 0) of this one's, the first ones dropped ──▶ the page lists the rest. The file itself is kept whole (BANK_PAGE.parsedRaw keeps the whole parse); nothing is deleted or posted.
 * ⭐ COUNTS, NOT REFS: the engine's ref 'bank:<fp>-<n>' numbers a line within its OWN file, so a file starting mid-day numbers two equal lines from 1 again; the fingerprint counts do not drift. The posted-ref check (postedFlags) stays the last word for lines already in the books.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (decides which lines are offered; never posts)
 */
'use strict';
const boPage = () => BANK_PAGE; /* the page's one state, read through one door */
/** how many times each fingerprint appears in one list of lines → { fingerprint: count } */
function boCountsOf(list, fpOf) {
  const counts = {};
  (list || []).forEach((line) => {
    const fp = fpOf(line);
    counts[fp] = (counts[fp] || 0) + 1; /* sum-ok: a count of lines, no money */
  });
  return counts;
}
/** the most any ONE earlier file holds of each fingerprint (two earlier files that overlap each other must not count a line twice) */
function boHeldIn(earlier, fpOf) {
  const have = {};
  (earlier || []).forEach((list) => {
    const mine = boCountsOf(list, fpOf);
    Object.keys(mine).forEach((fp) => { have[fp] = Math.max(have[fp] || 0, mine[fp]); });
  });
  return have;
}
/** lines, earlier = [[line]] (one list per earlier file), fpOf(line) → { lines (the new ones, order kept), dropped (how many), kept (how many) } */
function boNewOnly(lines, earlier, fpOf) {
  const have = boHeldIn(earlier, fpOf);
  let dropped = 0;
  const kept = (lines || []).filter((line) => {
    const fp = fpOf(line);
    if (!(have[fp] > 0)) return true;
    have[fp] -= 1; /* sum-ok: counts of lines, no money */
    dropped += 1; /* sum-ok: counts of lines, no money */
    return false;
  });
  return { lines: kept, dropped, kept: kept.length };
}
/**
 * the payments this file shows the bank made MORE than once while an earlier statement holds fewer of them → [{ date, amount (signed), paid, from, to }]. A line with the bank's own reference is never one (the same reference is the
 * same payment). It has more of them than the earlier file, or one whose running balance is not the earlier one's (no balance printed proves nothing, so it counts).
 */
/** how often the bank paid this line's payment, when that is more than the earlier statement shows; 0 when it is not */
function boPaidTimes(mine, theirs) {
  const known = (value) => value !== null && value !== undefined;
  const same = (held, one) => known(held.balance_minor) && known(one.balance_minor) && held.balance_minor === one.balance_minor; /* sum-ok: is it the same line: two printed balances compared */
  const apart = mine.filter((one) => !theirs.some((held) => same(held, one))).length; /* sum-ok: a count of lines */
  const paid = Math.max(mine.length, theirs.length + apart); /* sum-ok: counts of lines */
  return paid > theirs.length ? paid : 0; /* sum-ok: counts of lines */
}
/** the earlier statement that holds most of one payment → { list, same }; undefined when none is read */
const boHeldMost = (earlier, print, fpOf) => (earlier || []).map((list) => ({ list, same: list.filter((one) => fpOf(one) === print) })).sort((a, b) => b.same.length - a.same.length)[0]; /* sum-ok: counts of lines */
function boPaidAgain(lines, earlier, fpOf) {
  const out = [], seen = {};
  (lines || []).forEach((line) => {
    const print = fpOf(line);
    if (line.ref || seen[print]) return;
    seen[print] = true;
    const theirs = boHeldMost(earlier, print, fpOf);
    const paid = theirs && theirs.same.length ? boPaidTimes(lines.filter((one) => fpOf(one) === print), theirs.same) : 0;
    const file = paid ? theirs.list.file || {} : null;
    if (file) out.push({ date: line.date, amount: (Number(line.credit_minor) || 0) - (Number(line.debit_minor) || 0), paid, from: file.period_from, to: file.period_to }); /* sum-ok: the line's own signed figure, to find its entries */
  });
  return out;
}
/**
 * true when this file starts in the middle of a day an earlier statement holds: its opening is the running balance of one of that statement's lines on its first day, and it holds none of that day's earlier lines. The entries
 * of those lines then stand in the books with no line here, so this file cannot be signed off. No balances printed: false, nothing is guessed.
 */
function boMidDay(parsed, earlier, fpOf) {
  const first = (parsed.lines || []).map((line) => line.date).sort()[0], opening = parsed.opening_minor;
  if (!first || typeof opening !== 'number') return false;
  const held = (line) => parsed.lines.some((mine) => fpOf(mine) === fpOf(line) && mine.balance_minor === line.balance_minor); /* sum-ok: is it the same line: two printed balances compared */
  return (earlier || []).some((list) => { const theirs = list.filter((line) => line.date === first); return theirs.some((line) => line.balance_minor === opening) && !theirs.some(held); }); /* sum-ok: the file's opening against a printed balance, to find where it starts */
}
/** the kept files of this account that cross the period and were added before this one. This one is found by its id when the page opened a kept file (its kept period may be wider than its lines: a whole month sent through the api), else by name and period, else every crossing file counts */
function boEarlierFiles(files, accountId, current) {
  const mine = (files || []).filter((file) => file.account_id === accountId && file.period_from <= current.to && file.period_to >= current.from); /* sum-ok: a window of days, no money */
  const self = mine.filter((file) => current.id && file.id === current.id)[0] || mine.filter((file) => file.name === current.name && file.period_from === current.from && file.period_to === current.to)[0];
  return mine.filter((file) => file !== self && (!self || String(file.added_at) <= String(self.added_at)));
}
/** one word or the other by the count */
const boPlural = (count, one, many) => (count === 1 ? one : many);
/** the sentence the page says; '' when nothing was dropped */
function boWords(result, say) {
  const word = say || ((text) => text);
  if (!result || !result.dropped) return '';
  const was = word(boPlural(result.dropped, 'line is', 'lines are')) + ' ' + word('already in an earlier statement and not listed again'); /* sum-ok: words, no money */
  return [result.dropped, was + ';', result.kept, word(boPlural(result.kept, 'new line is', 'new lines are')), word('listed') + '.'].join(' '); /* sum-ok: words, no money */
}
/** one kept file read by the page's reader → { file, same (it holds exactly the text on the page), lines }; null when it cannot be read */
async function boReadKept(file, tools, ownText) {
  try {
    const text = await tools.textOf(file);
    if (text == null) return null;
    if (ownText && text === ownText) return { file, same: true, lines: [] };
    const read = tools.parse(text);
    return read && read.ok ? { file, same: false, lines: read.lines } : null;
  } catch (failure) {
    tools.quiet('bank-overlap', failure);
    return null;
  }
}
/** the lines of each earlier file (a file that cannot be read is skipped). A kept file holding the SAME text is this statement itself (the page's remembered copy carries no id): neither it nor a file added after it is earlier */
async function boEarlierLines(files, tools, ownText) {
  const read = [];
  for (const file of files) {
    const one = await boReadKept(file, tools, ownText);
    if (one) read.push(one);
  }
  const self = read.filter((one) => one.same)[0];
  return read.filter((one) => !one.same && (!self || String(one.file.added_at) <= String(self.file.added_at))).map((one) => Object.assign(one.lines, { file: one.file }));
}
/** the press: filter the page's parsed lines against the account's earlier kept files; returns { parsed (a copy with the new lines), words } and never throws (a file that cannot be read is skipped and the lines stay whole) */
async function boApply(parsed, account, current, pageData, tools) {
  const files = boEarlierFiles((typeof bkhKept === 'function' ? bkhKept(pageData) : pageData && pageData.files), account.account_id, current).slice(0, 6);
  const earlier = files.length ? await boEarlierLines(files, tools, current.text) : [];
  const result = earlier.length ? boNewOnly(parsed.lines, earlier, tools.fpOf) : { dropped: 0 };
  const midDay = boMidDay(parsed, earlier, tools.fpOf);
  if (!result.dropped) return { parsed, words: '', midDay };
  return { midDay, again: boPaidAgain(parsed.lines, earlier, tools.fpOf), parsed: Object.assign({}, parsed, { lines: result.lines, overlap_dropped: result.dropped }), words: boWords(result, tools.say) };
}
/** control b (bank flow v2): the line's words say "transfer" */
const BO_TRANSFER = /\b(transfer|trf|tfr|xfer|trnsfr)\b/i;
/** true when the words name the account: its last four digits as a whole number, or its name (4 letters or more) */
function boNamesAccount(words, item) {
  const digits = item.last4 && new RegExp('(^|\\D)' + item.last4 + '(\\D|$)').test(words); /* sum-ok: a pattern, no money */
  const said = words.toLowerCase(), own = String(item.name || '').toLowerCase(), short = own.replace(/\bbank\s+/g, ''); /* a statement writes "business account" for "Business bank account" */
  const name = own.length >= 4 && (said.indexOf(own) !== -1 || (short.split(/\s+/).length > 1 && said.indexOf(short) !== -1));
  return !!(digits || name);
}
/** lines whose words say "transfer" and name ANOTHER of the shop's own bank accounts → [{ i, account }]. A HINT only: the first side answered posts one contra on both ledgers and the other statement's line then matches that entry (the engine's match), so the pair is never two entries; this says it before either is answered. */
function boTransferHints(lines, accounts, ownCode) {
  const others = (accounts || []).filter((item) => String(item.code) !== String(ownCode));
  const out = [];
  (lines || []).forEach((line, i) => {
    const words = String(line.narration || '');
    const hit = BO_TRANSFER.test(words) ? others.filter((item) => boNamesAccount(words, item))[0] : null;
    if (hit) out.push({ i, account: hit.name || String(hit.code) });
  });
  return out;
}
/** true when nothing can be compared: no account in the box list, no period, or no fingerprint in the engine copy, or no lines */
const boCannot = (account, period, engine, parsed) => !account || !period || !engine || !engine.project || !engine.project.fingerprintOf || !parsed.lines || !parsed.lines.length;
/** the statement on the page, as the reading needs it */
const boShown = () => ({ code: boPage().acct, text: boPage().text, id: boPage().kept ? boPage().keptId : null });
/** bankTake's one call (and Add a statement's, with `of` = its own { code, text }): the page's globals handed to boApply; the lines stay whole when the box is not on the page or the engine's fingerprint is missing */
async function bankOverlapRun(parsed, name, of) {
  const data = typeof BKST !== 'undefined' ? BKST.data : null, shown = of || boShown(),
    account = data && (data.accounts || []).filter((item) => String(item.code) === String(shown.code))[0],
    engine = typeof bkshEngine === 'function' ? bkshEngine() : null,
    period = typeof bkstPeriod === 'function' ? bkstPeriod(parsed) : null;
  if (boCannot(account, period, engine, parsed)) return { parsed, words: '' };
  const key = String(shown.code);
  return boApply(parsed, account, { name, from: period.from, to: period.to, id: shown.id, text: shown.text }, data, {
    textOf: async (file) => { const res = await bkstFetchFile(file.id, 'read'); return res.ok ? res.text() : null; },
    parse: (text) => CBBankPreviewCheck.parse(CBBankRecon, text, { format: 'auto', preset: blPresetFor(BANK_PAGE, data, shown.code), mapping: blMappingFor(BANK_PAGE, data, shown.code), country: bkbCountry() }),
    fpOf: (line) => engine.project.fingerprintOf(line, key),
    say: tx,
    quiet: bkQuiet
  });
}
/** after the file is read onto the page: the page lists only the NEW lines and says how many were already in an earlier statement (BANK_PAGE.parsedRaw keeps the whole parse) */
async function bankOverlapApply(parsed, name) {
  const done = await bankOverlapRun(parsed, name);
  boPage().overlapWords = done.words;
  boPage().paidAgain = done.again || [];
  boPage().midDay = !!done.midDay;
  if (done.words) boPage().parsed = done.parsed;
}
/** a line a person said is not a transfer is not hinted again; its ref may be made with the account's code or its id, as the Transfers page makes it */
function bankHintRefused(lines, at) {
  const kept = (typeof bankStoreState !== 'undefined' && bankStoreState.notTransfer) || [], engine = typeof bkshEngine === 'function' ? bkshEngine() : null;
  const account = (boPage().accts || []).filter((item) => String(item.code) === String(boPage().acct))[0];
  if (!kept.length || !engine || !account) return false;
  return [account.code, account.account_id].some((key) => { const ref = engine.project.refsOf(lines, String(key), lines)[at]; return kept.some((pair) => pair.indexOf(ref) >= 0); });
}
/** the band's transfer hint for the lines on the page: this page's accounts with the last four digits the device holds for each */
const bankTransferHints = (parsed) => boTransferHints(parsed.lines, (boPage().accts || []).map((item) => ({ code: item.code, name: item.name, last4: String((bkbLoad('acctdetails:' + item.code, {}) || {}).last4 || '') })), boPage().acct).filter((hint) => !bankHintRefused(parsed.lines, hint.i)); /* sum-ok: a storage key, no money */
if (typeof module !== 'undefined') module.exports = { boMidDay, boPaidAgain, boNewOnly, boEarlierFiles, boWords, boApply, boTransferHints };
