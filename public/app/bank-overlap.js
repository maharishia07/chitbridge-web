/* app/bank-overlap.js — a statement whose lines are already in an earlier statement keeps only its NEW lines, and says how many (bank flow v2, 17 Dec 2026)
 * OWNS      boNewOnly (pure: the lines, the earlier files' lines, the engine's fingerprint → { lines, dropped, kept }) · boEarlierFiles (which kept files count as earlier) · boWords (the sentence) · boApply (the press: read the earlier files, filter the page's lines)
 * CALLED BY cap-bank.js bankTake (one call after the file is read); tests e2e/bank-overlap.test.cjs
 * FLOW      parsed lines ──▶ the account's earlier kept files that cross the period (GET /bank/statement-files/:id/file, read by the ONE reader) ──▶ per FINGERPRINT counts: a fingerprint held n times in an earlier file and m times in this one leaves max(m - n, 0) of this one's, the first ones dropped ──▶ the page lists the rest. The file itself is kept whole (the raw parse stays in BANK_PAGE.parsedRaw); nothing is deleted or posted.
 * ⭐ COUNTS, NOT REFS: the engine's ref 'bank:<fp>-<n>' numbers a line within its OWN file, so a file starting mid-day numbers two equal lines from 1 again; the fingerprint counts do not drift. The posted-ref check (postedFlags) stays the last word for lines already in the books.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      money (decides which lines are offered; never posts)
 */
'use strict';
/** lines, earlier = [[line]] (one list per earlier file), fpOf(line) → { lines (the new ones, order kept), dropped (how many), kept (how many) }. The count an earlier file holds is the most any ONE earlier file holds (two earlier files that overlap each other must not count a line twice). */
function boNewOnly(lines, earlier, fpOf) {
  const have = {};
  (earlier || []).forEach((list) => {
    const mine = {};
    (list || []).forEach((line) => { const fp = fpOf(line); mine[fp] = (mine[fp] || 0) + 1; }); /* sum-ok: a count of lines, no money */
    Object.keys(mine).forEach((fp) => { have[fp] = Math.max(have[fp] || 0, mine[fp]); });
  });
  let dropped = 0;
  const kept = (lines || []).filter((line) => {
    const fp = fpOf(line);
    if (have[fp] > 0) { have[fp] -= 1; dropped += 1; return false; } /* sum-ok: counts of lines, no money */
    return true;
  });
  return { lines: kept, dropped, kept: kept.length };
}
/** the kept files of this account that cross the period and were added before this one (this one found by name and period, else every crossing file counts) */
function boEarlierFiles(files, accountId, current) {
  const mine = (files || []).filter((file) => file.account_id === accountId && file.period_from <= current.to && file.period_to >= current.from);
  const self = mine.filter((file) => file.name === current.name && file.period_from === current.from && file.period_to === current.to)[0];
  return mine.filter((file) => file !== self && (!self || String(file.added_at) <= String(self.added_at)));
}
/** the sentence the page says; '' when nothing was dropped */
function boWords(result, say) {
  const word = say || ((text) => text);
  if (!result || !result.dropped) return '';
  return result.dropped + ' ' + word(result.dropped === 1 ? 'line is' : 'lines are') + ' ' + word('already in an earlier statement and not listed again') + '; ' + result.kept + ' ' + word(result.kept === 1 ? 'new line is' : 'new lines are') + ' ' + word('listed') + '.';
}
/** the press: filter the page's parsed lines against the account's earlier kept files; returns { parsed (a copy with the new lines), words } and never throws (a file that cannot be read is skipped and the lines stay whole) */
async function boApply(parsed, account, current, pageData, tools) {
  const files = boEarlierFiles(pageData && pageData.files, account.account_id, current).slice(0, 6);
  if (!files.length) return { parsed, words: '' };
  const earlier = [];
  for (const file of files) {
    try {
      const text = await tools.textOf(file);
      const read = text == null ? null : tools.parse(text);
      if (read && read.ok) earlier.push(read.lines);
    } catch (failure) {
      tools.quiet('bank-overlap', failure);
    }
  }
  if (!earlier.length) return { parsed, words: '' };
  const result = boNewOnly(parsed.lines, earlier, tools.fpOf);
  if (!result.dropped) return { parsed, words: '' };
  return { parsed: Object.assign({}, parsed, { lines: result.lines, overlap_dropped: result.dropped }), words: boWords(result, tools.say) };
}
/** control b (bank flow v2): lines whose words say "transfer" and name ANOTHER of the shop's own bank accounts (by the last four digits it holds, or by its name) → [{ i, account }]. A HINT only: the first side answered posts one contra on both ledgers and the other statement's line then matches that entry (the engine's match), so the pair is never two entries; this says it before either is answered. */
const BO_TRANSFER = /\b(transfer|trf|tfr|xfer|trnsfr)\b/i;
function boTransferHints(lines, accounts, ownCode) {
  const others = (accounts || []).filter((item) => String(item.code) !== String(ownCode));
  const out = [];
  (lines || []).forEach((line, i) => {
    const words = String(line.narration || '');
    if (!BO_TRANSFER.test(words)) return;
    const hit = others.filter((item) => (item.last4 && new RegExp('(^|\\D)' + item.last4 + '(\\D|$)').test(words)) || (item.name && String(item.name).length >= 4 && words.toLowerCase().indexOf(String(item.name).toLowerCase()) !== -1))[0];
    if (hit) out.push({ i, account: hit.name || String(hit.code) });
  });
  return out;
}
/** bankTake's one call: the page's globals handed to boApply; the lines stay whole when the box is not on the page or the engine's fingerprint is missing */
async function bankOverlapRun(parsed, name) {
  const data = typeof BKST !== 'undefined' ? BKST.data : null,
    account = data && (data.accounts || []).filter((item) => String(item.code) === String(BANK_PAGE.acct))[0],
    engine = typeof bkshEngine === 'function' ? bkshEngine() : null,
    period = typeof bkstPeriod === 'function' ? bkstPeriod(parsed) : null;
  if (!account || !period || !engine || !engine.project || !engine.project.fingerprintOf || !parsed.lines || !parsed.lines.length) return { parsed, words: '' };
  const key = String(BANK_PAGE.acct);
  return boApply(parsed, account, { name, from: period.from, to: period.to }, data, {
    textOf: async (file) => { const res = await bkstFetchFile(file.id, 'read'); return res.ok ? res.text() : null; },
    parse: (text) => CBBankRecon.parse(text, { format: 'auto', preset: blPresetFor(BANK_PAGE, data, BANK_PAGE.acct), mapping: blMappingFor(BANK_PAGE, data, BANK_PAGE.acct), country: bkbCountry() }),
    fpOf: (line) => engine.project.fingerprintOf(line, key),
    say: tx,
    quiet: bkQuiet
  });
}
/** after the file is read onto the page: the page lists only the NEW lines and says how many were already in an earlier statement (BANK_PAGE.parsedRaw keeps the whole parse) */
async function bankOverlapApply(parsed, name) {
  const done = await bankOverlapRun(parsed, name);
  BANK_PAGE.overlapWords = done.words;
  if (done.words) BANK_PAGE.parsed = done.parsed;
}
/** the band's transfer hint for the lines on the page: this page's accounts with the last four digits the device holds for each */
const bankTransferHints = (parsed) => boTransferHints(parsed.lines, (BANK_PAGE.accts || []).map((item) => ({ code: item.code, name: item.name, last4: String((bkbLoad('acctdetails:' + item.code, {}) || {}).last4 || '') })), BANK_PAGE.acct);
if (typeof module !== 'undefined') module.exports = { boNewOnly, boEarlierFiles, boWords, boApply, boTransferHints };
