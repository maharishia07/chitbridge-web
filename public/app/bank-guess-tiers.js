/* app/bank-guess-tiers.js — which lines of a statement are Sure, Likely, Needs you or Already in your books, and the groups of lines that say the same (bank flow slice 2, 17 Dec 2026)
 * OWNS      bgtTierOf (the ONE tier of a controller item) · bgtGroupsOf (items -> groups by the same words, side and ledger) · bgtReasonOf (the reason a line shows) · bgtCountsOf (the counts on the tabs) · bgtLaterSet / bgtLaterToggle (Ask me later, kept on this device)
 * CALLED BY bank-guess-tabs.js (the tab bodies) · bank-guess-yes.js (which lines a Yes may reach); tests e2e/bank-guess-tiers.test.cjs
 * FLOW      BKSH.ctl.view() items + results (the controller the Bank page already runs) -> bgtTierOf -> bgtGroupsOf -> words. The page matches nothing and sums no money: a tier READS the engine's own flags (sure, state, blockers, source).
 * RULES     sure = the engine's sure flag, tested by CBBankPreviewUIAsks.sureOf (passed in); likely = a proposed line whose ONLY open blocker is the owner's tick; every other line waits for an answer; a line the books already hold is done and is never offered again (the engine's line key already pairs a line with an earlier file's entry)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS018
 * OWNER     cb-finance
 * RISK      money (decides which lines a Yes may add; the add itself is bkshPostLine)
 */
'use strict';
/** the books hold the line, it was just added, or it is before the books start */
const bgtIsDone = (item, result, skip) => item.state === 'in_books' || !!(result && result.ok) || !!(skip && skip(item));
/** the only thing a person still has to say about the line is the tick */
const bgtOnlyTick = (item) => (item.blockers || []).every((code) => code === 'needs_tick');
/** the line has an entry composed, is not held by a month lock and asks no question */
const bgtStandsOpen = (item, result) => !result && item.state === 'proposed' && !!item.entry && !item.closed && !item.moveTo && !item.needs;
/** the tier of one controller item: 'done' | 'sure' | 'likely' | 'needs'. sureOf(item, result) is the one test of a sure match; skip(item) is a line before the books start */
function bgtTierOf(item, result, sureOf, skip) {
  if (!item) return 'needs';
  if (bgtIsDone(item, result, skip)) return 'done';
  if (typeof bulkLeftStands === 'function' && bulkLeftStands(item)) return 'needs'; /* a line a run left is a person's to see until it is in the books or answered again: it never reads as guessed */
  if (sureOf && sureOf(item, result)) return 'sure';
  return bgtStandsOpen(item, result) && bgtOnlyTick(item) ? 'likely' : 'needs';
}
/** the way money moves on a line: 'out' (a payment) or 'in' */
const bgtSideOf = (item) => (item.line && item.line.debit_minor > 0 ? 'out' : 'in'); /* sum-ok: the sign of a carried figure, nothing is added */
/** where the proposal puts the money: the ledger code of its event, or the party it settles; '' when it names none */
function bgtLedgerOf(item) {
  const event = item.event || {};
  return String(event.class || (event.party ? 'party:' + event.party : '') || '');
}
/** FW3-01 (critic): what the owner was SHOWN for a line and a Yes must still find unchanged: where the money goes, the tax kind, the tax invoice word and the amount; a change between painting and pressing is a line to look at again */
function bgtSignOf(item) {
  const event = item.event || {}, line = item.line || {};
  return [bgtLedgerOf(item), event.tax_kind || '', event.tax_invoice || item.tax_invoice || '', line.debit_minor || line.credit_minor || 0].join('|');
}
/** the one sentence of why: the rule's own source (books history or a taught rule), else the engine's reason */
function bgtReasonOf(item) {
  const source = item.source && item.source.narration;
  return String(source || item.why || '');
}
/** FW3-01 (g): the lines oldest first, lines of one day keeping the statement's order, so every list the groups feed reads in date order */
function bgtByDate(items) {
  const day = (item) => String((item.line && item.line.date) || '');
  return (items || []).map((item, at) => ({ item, at })).sort((left, right) => day(left.item).localeCompare(day(right.item)) || left.at - right.at).map((one) => one.item);
}
/** the items as groups of lines that say the same (same words, same side, same ledger), by tier: { sure, likely, needs, done } each a list of { id, tier, phrase, side, ledger, keys, items } */
function bgtGroupsOf(items, results, phraseOf, sureOf, skip) {
  const out = { sure: [], likely: [], needs: [], done: [] }, seen = {};
  bgtByDate(items).forEach((item) => {
    const tier = bgtTierOf(item, (results || {})[item.key], sureOf, skip), phrase = phraseOf(item.line && item.line.narration) || '', side = bgtSideOf(item), ledger = tier === 'needs' || tier === 'done' ? '' : bgtLedgerOf(item), id = [tier, phrase, side, ledger].join('|');
    if (!seen[id]) {
      seen[id] = { id, tier, phrase, side, ledger, keys: [], items: [] };
      out[tier].push(seen[id]);
    }
    seen[id].keys.push(item.key);
    seen[id].items.push(item);
  });
  return out;
}
/** how many LINES a list of groups holds */
const bgtLinesIn = (list) => [].concat(...list.map((one) => one.keys)).length;
/** how many LINES each tab holds, counted from the groups once: guessed (sure + likely), needs, done, all */
function bgtCountsOf(groups) {
  return { sure: bgtLinesIn(groups.sure), likely: bgtLinesIn(groups.likely), guessed: bgtLinesIn(groups.sure.concat(groups.likely)), needs: bgtLinesIn(groups.needs), done: bgtLinesIn(groups.done), all: bgtLinesIn(groups.sure.concat(groups.likely, groups.needs, groups.done)) };
}
/** a failure the person need not see, noted where the page notes them (nothing in a plain node run) */
const bgtQuietly = (what, failure) => (typeof bkQuiet === 'function' ? bkQuiet(what, failure) : undefined);
/** the lines asked about later: a set of line refs kept on this device under one key; storage is passed in (the browser's, or a stand-in in a test) */
function bgtLaterSet(storage, place) {
  try {
    return new Set(JSON.parse(storage.getItem('cb.bank.later.' + place) || '[]'));
  } catch (failure) {
    bgtQuietly('bank-later-read', failure);
    return new Set();
  }
}
/** put a line in, or take it out of, the later set and keep it; returns the set */
function bgtLaterToggle(storage, place, ref) {
  const set = bgtLaterSet(storage, place);
  if (set.has(ref)) set.delete(ref);
  else set.add(ref);
  try {
    storage.setItem('cb.bank.later.' + place, JSON.stringify(Array.from(set)));
  } catch (failure) {
    bgtQuietly('bank-later-write', failure); /* a full or blocked store: the line simply stays where it was */
  }
  return set;
}
if (typeof module !== 'undefined') module.exports = { bgtSignOf, bgtTierOf, bgtSideOf, bgtLedgerOf, bgtReasonOf, bgtGroupsOf, bgtCountsOf, bgtLaterSet, bgtLaterToggle };
