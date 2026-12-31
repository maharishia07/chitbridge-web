/* app/cap-bank-rules-offer.js — posting by itself is where a new rule starts, and the amount is offered, never filled (the owner, 31 Dec 2026)
 * ID        BKS029
 * OWNS      bkwStartsPosting(out) (does a new rule start on "post it by itself") · bkwOfferPaint() (the press beside the empty box) · bkwOfferTake() · bkwNarrowOnly(kept, now) (did the change only take names out) · bkwWidenedCheck() (a posting rule that was widened asks for its amount again)
 * CALLED BY cap-bank-written-rules.js (the form) · cap-bank-rules-post.js (bkwFollow) · cap-bank-rules-try.js (on every change) · cap-bank-rules-list.js (the opened rule)
 * ⭐ NO AMOUNT IS PUT IN THE BOX FOR THE PERSON: it is pressed or typed, and Save asks for it.
 * FLOW      the form drawn ──▶ posting chosen, the box empty ──▶ the figure offered ──▶ pressed or typed; a widening change empties it
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (what may post without a person)
 */
'use strict';
const BKW_OFFER = { asked: false };
/** a new rule starts on "post it by itself" where the business posts and the money goes out */
const bkwStartsPosting = (out) => out && !!BANK_RULES.posting;
/** the largest amount the rule takes among the lines at hand; 0 when it takes none */
function bkwLargestSoFar() {
  const draft = bkwTryDraft();
  if (!draft || !window.CBBankReconMatch) return 0;
  const taken = (bkwFitLines() || []).filter((line) => !!+line.debit_minor && !!bkwRuled(line, [draft], bkwAccount()));
  return taken.reduce((most, line) => Math.max(most, +line.debit_minor), 0); /* sum-ok: the largest of the lines, offered and never posted */
}
/** the figure offered: what it posted up to before, else the largest line it takes, else the amount its conditions stop at */
function bkwOfferedMinor() {
  const kept = bkwKept(WRITTEN.id);
  if (kept && kept.posts) return { minor: kept.posts.limit_minor, said: 'Up to {amount}, as before' };
  const most = bkwLargestSoFar();
  return most ? { minor: most, said: 'Up to {amount}, the largest so far' } : { minor: bkwRuleUpTo(), said: 'Up to {amount}, as the rule says' };
}
/** the press beside the box, while posting is chosen and the box is empty */
function bkwOfferPaint() {
  const press = document.getElementById('bkw_offer');
  if (!press) return;
  const offered = bkwField('bkw_auto') === 'post' && !bkwField('bkw_limit') ? bkwOfferedMinor() : null;
  press.hidden = !offered || !(offered.minor > 0);
  if (press.hidden) return;
  press.textContent = txf(offered.said, { amount: bkMoney(offered.minor, bkCur()) });
  press.dataset.minor = offered.minor;
}
function bkwOfferTake(press) {
  const box = document.getElementById('bkw_limit');
  box.value = bkwMajorOf(Number(press.dataset.minor));
  box.removeAttribute('aria-invalid');
  bkwFollow();
  bkwCount();
}
/** true when the only difference is that names were taken out: that narrows, and posting stays on */
function bkwNarrowOnly(kept, now) {
  const sets = (when) => [when].concat(when.any_of || []), rest = (set) => JSON.stringify(['amount_from', 'amount_to', 'month_total_to_minor', 'account', 'day_from', 'day_to', 'match'].map((key) => set[key]));
  const words = (test) => (test.values || [test.value]).map((word) => String(word).trim().toUpperCase());
  const within = (set, other) => rest(set) === rest(other) && (set.text || []).length === (other.text || []).length &&
    (set.text || []).every((test, at) => test.field === other.text[at].field && test.op === other.text[at].op && words(test).every((word) => words(other.text[at]).includes(word)) && (test.op !== 'not' || words(test).length === words(other.text[at]).length));
  return sets(now).every((set) => sets(kept).some((other) => within(set, other)));
}
/** a posting rule changed to take more: the amount is emptied once and offered again, so posting it is pressed anew */
function bkwWidenedCheck() {
  const kept = bkwKept(WRITTEN.id), box = document.getElementById('bkw_limit');
  if (!kept || !kept.posts || !box || BKW_OFFER.asked || WRITTEN.only) return;
  const said = bkwWhen();
  if (said.why || bkwNarrowOnly(kept.when, said.when)) return;
  BKW_OFFER.asked = true;
  box.value = '';
  bkwFollow();
}
