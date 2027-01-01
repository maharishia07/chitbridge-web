/* app/bank-guess-yes.js — ONE Yes for a group of lines that say the same (bank flow slice 2, 17 Dec 2026)
 * OWNS      bghRunYes (pure: the lines of a group, one after another, through injected tick and post) · bghYesGroups (the press: asks first, then runs, then ONE read of the books) · bghYesOf (the words of the result)
 * CALLED BY bank-guess-tabs.js (the Yes buttons); tests e2e/bank-guess-yes.test.cjs
 * FLOW      press -> confirmAsk (count, ledger, what moves) -> per line: the line is read again, its tick is laid (the same ctl.tick the line's own "Yes, this is right" calls), it is read again and posts only if nothing is left to answer and its ledger is unchanged -> bkshPostLine (the ONE single-line post, also used by Add as guessed) -> bkshAfterPost once
 * ⭐ NO SECOND WRITER: nothing here posts but bkshPostLine; a line that still has a question after its tick is skipped and named, never posted
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS019
 * OWNER     cb-finance
 * RISK      money (adds entries; each is the line's own engine entry)
 */
'use strict';
/** the line is still a guess a Yes may add: { ok } or { why } */
function bghStillGuess(deps, key) {
  const found = deps.item(key), tier = deps.tier(found.item, found.result);
  return tier === 'sure' || tier === 'likely' ? { ok: true, item: found.item } : { why: 'This line has changed, so it is not a guess any more.' };
}
/** the line still asks a question, or its ledger is not the one the owner was shown */
const bghHasQuestion = (next, ledger, deps) => (next.item.blockers || []).length > 0 || deps.ledger(next.item) !== ledger || deps.tier(next.item, next.result) === 'needs';
/** after the tick the line has no question left and its ledger is the one the owner was shown: { ok } or { why } */
function bghSettled(deps, key, ledger) {
  const next = deps.item(key);
  return !next.item || bghHasQuestion(next, ledger, deps) ? { why: 'A question is still open on this line. Use the answer under it.' } : { ok: true };
}
/** the page's shared BKSH object, read through one door */
const bghSheetOf = () => BKSH;
/** one line of a Yes: the line is read again, ticked when it only waits for the tick, read again, then posted through deps.post; the counts and the skipped list are added to */
async function bghYesLine(key, deps, out) {
  const first = (deps.check || bghStillGuess)(deps, key); /* a bulk answer (bank-bulk.js) brings its own check, prepare and settle steps; the loop, the counts and the one post stay this one */
  if (!first.ok) return void out.skipped.push({ key, why: first.why });
  const ledger = deps.ledger(first.item);
  if (deps.prepare) deps.prepare(key); else if ((first.item.blockers || []).length) deps.tick(key);
  const settled = (deps.settle || bghSettled)(deps, key, ledger);
  if (!settled.ok) return void out.skipped.push({ key, why: settled.why });
  bghCount(out, key, (await deps.post(key)) || {});
}
/** what the one post said about a line, added to the Yes's counts; a line it sent nothing for is named as left */
function bghCount(out, key, done) {
  out.added += done.added || 0; /* sum-ok: a count of lines, not money */
  out.failed += done.failed || 0; /* sum-ok: a count of lines, not money */
  out.there += done.there || 0; /* sum-ok: a count of lines, not money */
  if (!done.added && !done.failed && !done.there) out.skipped.push({ key, why: done.blocked || 'Nothing was added for this line.' });
}
/** run a Yes over keys, strictly one after another. deps: item(key) -> { item, result } · tier(item, result) · tick(key) · post(key) -> postReady's answer · ledger(item). Returns { added, failed, skipped: [{ key, why }] } */
/** a bulk answer (bank-bulk.js): every line is read, prepared and settled first, then the settled ones are posted in ONE call (deps.many: the controller's own batch route, 100 lines to a call) and counted from each line's own result (deps.done) */
async function bghYesMany(keys, deps, out) {
  const ready = [];
  for (const key of keys) {
    const first = deps.check(deps, key);
    if (!first.ok) { out.skipped.push({ key, why: first.why }); continue; }
    if (deps.prepare) deps.prepare(key);
    const settled = deps.settle(deps, key, '');
    if (settled.ok) ready.push(key); else out.skipped.push({ key, why: settled.why });
  }
  const size = deps.chunk || ready.length || 1; /* a bulk run posts in parts (the one runner, 100 to a call) and lets the page breathe between them; no chunk size = one call, as before */
  for (let at = 0; at < ready.length; at += size) if (out.stopped) ready.slice(at, at + size).forEach((key) => out.skipped.push({ key, why: out.stopped })); else await bghYesChunk(ready.slice(at, at + size), deps, out, { at, all: ready.length });
  return out;
}
/** one part of a bulk run: lines whose answer changed since the Yes are left for the owner, the rest go in one call. A call that answers `blocked` (a question about the statement is open) or throws entered nothing: its lines are left with THAT reason and the run stops (25 Dec: an Accept of 600 entered nothing and nothing said so) */
async function bghYesChunk(part, deps, out, where) {
  let signedOut = false;
  const same = part.filter((key) => !deps.moved || !deps.moved(key));
  part.filter((key) => same.indexOf(key) < 0).forEach((key) => out.skipped.push({ key, why: 'This line changed after you said yes: it stays here for you.' }));
  try {
    const sent = same.length ? await deps.many(same) : null;
    if (sent && sent.blocked) { out.stopped = tx(sent.blocked); same.forEach((key) => out.skipped.push({ key, why: out.stopped })); }
    else same.forEach((key) => bghCount(out, key, deps.done(key)));
  } catch (failure) {
    signedOut = !!failure && failure.status === 401; /* the first one ends the run: the rest stays, and core.js has already asked to sign in */
    out.stopped = signedOut ? tx('Not sent yet: your session ended. Sign in again, then add it.') : tx('The books did not answer, so nothing was added for this line.');
    if (signedOut) out.signedOut = true;
    same.forEach((key) => { const done = signedOut ? deps.done(key) || {} : {}; if (done.added || done.there) bghCount(out, key, done); else out.skipped.push({ key, why: out.stopped }); }); /* signed out part way through a part: what the books already took is counted, never called unsent */
  }
  if (deps.progress && !signedOut) await deps.progress(Math.min(where.at + part.length, where.all), where.all);
}
async function bghRunYes(keys, deps) {
  const out = { added: 0, failed: 0, there: 0, skipped: [] };
  if (deps.many) return bghYesMany(keys, deps, out);
  for (const key of keys) await bghYesLine(key, deps, out);
  return out;
}
/** the words of a Yes: what was added, what failed, what was left for the owner */
function bghYesOf(res) {
  return [res.added ? txf('{n} added to your books.', { n: res.added }) : '', res.failed ? txf('{n} not added: each says why on its line.', { n: res.failed }) : '', res.there ? txf('{n} already there.', { n: res.there }) : '', res.skipped.length ? txf('{n} left for you.', { n: res.skipped.length }) : ''].filter(Boolean).join(' ') || tx('Nothing was added.');
}
/** the Yes after the owner agreed: the lines one after another through the one post, the books read once, the words said */
async function bghYesRun(keys) {
  bghSheetOf().posting = true;
  bkshPaint();
  try {
    const skip = bghNotToAnswer(), tier = (item, result) => bgtTierOf(item, result, CBBankPreviewUIAsks.sureOf, skip);
    const res = await bghRunYes(keys, { item: bkshGuessItem, tier, tick: (key) => bghSheetOf().ctl.tick(key), post: bkshPostLine, ledger: bgtSignOf });
    await bkshAfterPost();
    bkshSay(bghYesOf(res), !res.failed);
  } catch (failure) {
    bkQuiet('bank-guess-yes', failure);
    bkshSayAddFailed();
  }
  bghSheetOf().posting = false;
  bkshPaint();
  bankStmtPaint();
}
/** FW3-01 (critic): a line decided by a rule THIS owner taught (not the books' counted guess, whose ids hold ':books:') may be added with the one press of Yes; every other guess still asks first */
const bghOwnRule = (item) => item.rule === 'learned' && !!item.learned_id && String(item.learned_id).indexOf(':books:') < 0;
/** the press: the owner is asked with the count and the ledger, then each line is added one after another */
function bghYesGroups(groups, after) {
  const keys = [].concat(...groups.map((one) => one.keys)), where = groups.map((one) => one.label).join(', ');
  if (!keys.length || bghSheetOf().posting) return;
  if (typeof bulkAskFirst === 'function' && bulkAskFirst(() => bghYesGroups(groups, after))) return; /* the open question about the statement first, as the other two Accepts ask it */
  if (keys.every((key) => bghOwnRule(bkshGuessItem(key).item || {}))) return void bghYesRun(keys).then(after); /* the owner's own answer, said back in the line's small print: one press */
  if (typeof confirmAsk !== 'function') return toast(tx('Adding from this list is not ready yet.'));
  confirmAsk(tx('Add these lines as guessed?'), '<p>' + bkbE(txn('Adds {count} line, each as its own entry: {where}.', 'Adds {count} lines, each as its own entry: {where}.', keys.length, { where })) + '</p>', tx('Yes, add them'), () => bghYesRun(keys).then(after));
}
/** FIN-154: every line's ONE standing on this page (bkbStandingByKey), and the lines it says are not to answer: sent to the owner, or before the books start. Never a second reading of either */
const bghStanding = () => (typeof bkbStandingByKey === 'function' ? bkbStandingByKey() : {});
/** FIN-231: a line's standing by the line itself: the server's waiting list is asked by the line's own ref, whether or not the page's rows are read yet (the owner's first paint listed held lines) */
const bghStandingOf = (standing, item) => (typeof CBBankWaiting !== 'undefined' && CBBankWaiting.holdsRef(item.ref) ? 'waiting' : standing[item.key]);
const bghNotToAnswer = (standing = bghStanding()) => (item) => ['waiting', 'opening'].includes(bghStandingOf(standing, item));
if (typeof module !== 'undefined') module.exports = { bghRunYes, bghYesOf, bghOwnRule };
