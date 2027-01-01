/* app/bank-one-press.js — what a press on Post answers on the one-screen Bank page: which lines can go, what goes with each, one line or many.
 * ID        BKS014
 * OWNS      bnoCanPost / bnoCanJoin · bnoNearNotes / bnoNearYes (a line over a rule's "up to" and its Yes) · bnoAnswerLines (the answer shown on screen, given at the press) · bnoRunPost (the run, 50 at a time) · bnoHoldPage · bnoAllHtml (Post all filled lines) · bnoCanJoin / bnoLookWords (a line held against its rule posts on its own) · bnoRuleCheckHtml · bnoNoBoxWords
 * CALLED BY bank-one-line.js · bank-one.js · bank-one-choices.js
 * FLOW      press ──▶ a line a rule or memory filled is answered with what the box shows ──▶ the sheet's controller ──▶ postReady, 50 lines a part
 * ⭐ THE PRESS IS THE PERSON'S YES (decided 28 Dec: "rules post, the few left open like a manual entry"): the tax tick as drawn, the tick on a guess, a rule that only part fits and says so.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (decides which lines a press posts, and with which tax kind)
 */
'use strict';
/** what a press can answer by itself: the person's tick, the tax tick on the line, a part-fitting rule, a balance that does not follow (ticked on one line only) */
const BNO_PRESSED = ['needs_tick', 'tax_kind', 'rule_check', 'balance_break'];
const BNO_PART = 50;
/** every code still held against the line */
const bnoStops = (item) => (item.blockers || []).concat(item.needs ? [item.needs] : []);
const bnoHolds = (item, code) => bnoStops(item).indexOf(code) >= 0;
/** a guess from the bank's own words: posted only from its own line, after a look */
const bnoGuess = (item) => item.rule !== 'learned' && bnoHolds(item, 'needs_tick');
/** what the engine is told at the press: the ledger and the tax tick as the box shows them, the words' own kind, or nothing (the tick is enough) */
function bnoAnswerOf(item) {
  const event = item.event || {};
  if (!event.class) return item.what && item.what.kind ? { kind: item.what.kind } : null;
  const kind = bnoRegistered() ? bnoKindOfGuess(item, event) : bnoKinds().off; /* not registered: nothing is claimed */
  return kind ? { account: event.class, tax_kind: kind } : { account: event.class };
}
/** the line cannot be posted until it is answered, not only ticked */
const bnoMustAnswer = (item) => bnoHolds(item, 'tax_kind') || bnoHolds(item, 'rule_check');
/** nothing is asked of the person beyond what the press itself answers */
function bnoUnasked(item) {
  if (bnoStops(item).some((code) => BNO_PRESSED.indexOf(code) < 0)) return false;
  if (bnoHolds(item, 'tax_kind') && !(bnoKinds().off && item.event.class)) return false; /* no kind to give */
  return !bnoMustAnswer(item) || !!bnoAnswerOf(item);
}
/** can this line go on a press */
const bnoCanPost = (item) => !!(item && item.event && item.entry && !bnoRateAsked(item) && !bnoUnheld(item) && !bnoNear(item).length && item.state !== 'closed' && !item.tillAsked && !item.resolveWhy && bnoUnasked(item));
/** the engine holds the line against its rule (the amount differs, two rules fit, a tax office, only part of the words): its own code, never a second test */
const bnoMarked = (item) => bnoHolds(item, 'rule_check');
/** could go in one press with others but for the rule mark: never a guess from words, a move between own accounts, or a balance that does not follow */
const bnoAlike = (item) => bnoCanPost(item) && !bnoGuess(item) && !bnoHolds(item, 'balance_break') && !bnoMovesOwn(item);
/** may this line go in one press with others: a marked one is looked at and posted by its own press */
const bnoCanJoin = (item) => bnoAlike(item) && !bnoMarked(item);
/** the answers and ticks of the press, for these lines: lines with the same answer are laid together (one projection), and teach no rule */
function bnoAnswerLines(keys) {
  const groups = {}, ticks = [];
  bkshNow().ctl.view().items.filter((one) => keys.indexOf(one.key) >= 0 && !one.ready && bnoCanPost(one)).forEach((one) => {
    const answer = bnoMustAnswer(one) || (one.rule === 'learned' && one.event.class && !(one.tax && one.tax.tax_minor)) ? bnoAnswerOf(one) : null; /* a taxed line keeps what it carries (the invoice word): the tick alone */
    if (!answer) return ticks.push(one.key);
    (groups[JSON.stringify(answer)] = groups[JSON.stringify(answer)] || { answer, keys: [] }).keys.push(one.key);
  });
  Object.keys(groups).forEach((id) => bkshNow().ctl.resolveMany(groups[id].keys, groups[id].answer, true));
  ticks.forEach((key) => bkshNow().ctl.tick(key));
}
/** a long run holds the page: the menu, Back and reload ask first (the one leave-page helper) */
function bnoHoldPage() {
  if (window.CBUnsaved) CBUnsaved.form({ key: 'bank-one-run', dirty: () => !!BANK_ONE.progress, words: () => tx('Lines are still being added. If you leave, the run stops after the lines now being sent.') });
}
/** the run of one press: up to 50 lines a part through the sheet's own postReady (the batch door); the count, of lines the server answered, said where the button is. It stops when the page is left, or a whole part did not go in */
async function bnoRunPost(sent) {
  if (sent.length <= BNO_PART) {
    bkshNow().ctl.only(sent.length === 1 ? sent[0] : sent);
    return bkshPostReady();
  }
  const total = { added: 0 }, runCtl = bkshNow().ctl, page = location.hash;
  bnoHoldPage();
  for (let at = 0; at < sent.length; at += BNO_PART) {
    BANK_ONE.progress = txf('Adding {a} of {n}', { a: total.added, n: sent.length });
    bnoAgain();
    runCtl.only(sent.slice(at, at + BNO_PART));
    const part = await bkshPostReady(true); /* the read after the run projects once */
    Object.keys(part).forEach((name) => { total[name] = name === 'blocked' ? part[name] : (total[name] || 0) + part[name]; }); /* sum-ok: counts of lines */
    if (part.blocked || !(part.added || part.held) || location.hash !== page || bkshNow().ctl !== runCtl) {
      total.stopped = at + BNO_PART < sent.length && !part.blocked; /* the lines of the later parts were never sent */
      break;
    }
  }
  return total;
}
/** a run refused at the door, or stopped before its later parts were sent */
const bnoHeldBackWords = (sent, done) => (done.blocked ? tx(done.blocked) : txf('The run stopped. {a} added, {f} still to post.', { a: done.added, f: sent.length - done.added - (done.held || 0) }));
/** post these lines on one press; no rule is kept from it */
async function bnoPostKeys(keys) {
  if (!keys.length) return;
  keys.forEach((key) => { delete BANK_ONE.keep[key]; });
  await bnoPost(keys[0], keys);
  BANK_ONE.ticked = {};
  BANK_ONE.open = '';
  bnoAgain();
}
/** every line still to post that a rule or memory filled, drawn or not */
function bnoRuleFilled() {
  if (BANK_ONE.tab !== 'todo' || bkbReadOnly() || !bkshNow().ctl) return [];
  return bkbLineRows().filter((row) => row.item && BNO_TODO.indexOf(row.status) >= 0 && row.item.rule === 'learned').map((row) => row.item);
}
/** those one press can take */
const bnoFilled = () => bnoRuleFilled().filter(bnoCanJoin);
/** said beside a press on many: how many like these are left out of it, to be looked at one by one */
function bnoLookWords(items) {
  const n = items.filter(bnoMarked).length; /* sum-ok: a count of lines */
  return n ? '<span class="pe-note" data-testid="bno-over">' + bkbE(txf('{n} to look at', { n })) + '</span>' : '';
}
/** "Post all 320 filled lines"; while a long run goes, how far it is */
function bnoAllHtml() {
  if (BANK_ONE.progress) return '<div class="bno-ticked" role="status" data-testid="bno-progress">' + bkbE(BANK_ONE.progress) + '</div>';
  const all = bnoFilled();
  if (all.length < 2 || bnoTicked().length) return bnoTicked().length ? '' : bnoLookWords(bnoRuleFilled());
  const sums = bulkSums(all), said = [sums.total ? txf('money out {b}', { b: bnoMoney(sums.total) }) : '', sums.in ? txf('money in {a}', { a: bnoMoney(sums.in) }) : ''].filter(Boolean).join(' · ');
  return '<div class="bno-ticked"><button type="button" data-cbsid="CMP005" class="btn" data-bno-all data-testid="bno-all"' + (bkshNow().posting || bnoHold() ? ' disabled' : '') + '>' + bkbE(txf('Post all {n} filled lines', { n: all.length }) + ' · ' + said) + '</button>' + bnoLookWords(bnoRuleFilled()) + '</div>';
}
/** said on a line where the statement's own balance does not follow: it posts on its own press only */
function bnoBreakHtml(item) {
  return bnoHolds(item, 'balance_break') ? '<p class="bno-why" data-testid="bno-break">' + bkbE(tx('The balance does not follow on this line. Check your statement, then post it here if it is right.')) + '</p>' : '';
}
/** under an open line whose rule only part fits: the rule's own reason, and that Post accepts it */
function bnoRuleCheckHtml(item) {
  if (!bnoHolds(item, 'rule_check')) return '';
  const why = String(item.why || '').split(' — but ')[1] || CBBankPreview.NEEDS_WORDS.rule_check;
  return '<p class="bno-why" data-testid="bno-rule-check">' + bkbE(txf('Check this one: {why}. Post it if it is right.', { why })) + '</p>';
}
/** a line this page cannot post yet: what is missing, and the way on from here */
function bnoNoBoxWords(item) {
  const missing = bnoStops(item).filter((code) => code !== 'needs_tick')[0];
  if (!missing) return tx('Pick the ledger for this line again, then press Post.');
  return txf('{q}. It stays in To post: enter it with + Entry in the Day book, and it is then matched here.', { q: CBBankPreview.NEEDS_WORDS[missing] || tx('One answer is missing') });
}
/** could a Yes post this line: all it asks beyond the press is the paper, which a rule's own posting does not ask either */
const bnoNearCan = (item) => bnoCanPost(Object.assign({}, item, { needs: item.needs === 'tax_invoice' ? null : item.needs, blockers: (item.blockers || []).filter((code) => code !== 'tax_invoice') }));
/** the near answer of a line filled in from above its rule's "up to"; null for every other line */
const bnoNearOf = (item) => (item && item.rule === 'learned' && bnoMarked(item) ? CBBankNear.of(item.line, bkbRules(), bkwAccount()) : null);
const bnoYesHtml = (item) => (bnoNearCan(item) && !bkbReadOnly() ? '<div><button type="button" data-cbsid="CMP005" class="btn" data-bno-yes="' + bkbE(item.key) + '" data-testid="bno-yes">' + bkbE(tx('Yes')) + '</button></div>' : '');
/** under an open line: the near reason, with its Yes while the box's own Post waits for the paper; else the held rule's note once Post is ready */
function bnoBoxCheckHtml(item, ready) {
  const near = bnoNearOf(item);
  if (!near) return ready ? bnoRuleCheckHtml(item) : '';
  return '<p class="bno-why" data-testid="bno-rule-check">' + bkbE(near.words) + '</p>' + (ready ? '' : bnoYesHtml(item));
}
/** under a shut line: the reason, and the one press that posts it as it is filled in; '' for any other line, and for one an open bill holds */
function bnoNearNotes(row) {
  const item = row.item, near = bnoNearOf(item);
  if (!near || (bkrsWaitOf(row) || {}).reason === 'RULE_WAIT_OPEN_BILL') return '';
  return '<div class="bno-why" data-testid="bno-why">' + bkbE(near.words) + '</div>' + bnoYesHtml(item);
}
/** the Yes: where the paper would be asked the line posts as a rule posts it (the credit waits until the invoice is confirmed), then the one post of a line */
function bnoNearYes(key) {
  const item = bkshNow().ctl.view().items.filter((one) => one.key === key)[0];
  if (item && bnoHolds(item, 'tax_invoice')) bkshNow().ctl.invoice(key, 'waits');
  return bnoPost(key);
}
