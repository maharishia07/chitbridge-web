/* app/bank-flow-rules.js — written rules on the Bank flow's step 2 (requirement 10, 27 Dec 2026): a line a rule answered says so, and an opened answer card offers "Make a rule".
 * OWNS      bflRuleParts (the two pieces one line may carry) · bflRuleOpen (the press) · bflRulesRedraw (the proposals made again after a rule changed) · bflRulesUnread (the rules were not read: said, with Try again)
 * CALLED BY bank-flow-pick.js (bflLineParts) · cap-bank-written-rules.js (bkwSend, after the book took a change); walk e2e/walk-bank-flow-rules-live.cjs
 * FLOW      Answer -> the card -> Make a rule -> cap-bank-written-rules (the form) -> saved -> the card closes, the sheet's proposals are made again, the same line shows its account and "your rule"
 * ⭐ NOTHING IS WORKED OUT OR POSTED HERE: whether a rule fits is the engine's word (the line's own why). Without the server's switch, or for a seat that may not write, neither piece is drawn.
 * ID        BKS021
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the account a later line is proposed with; nothing is posted here)
 */
'use strict';
const bflRulesOn = () => typeof BANK_RULES !== 'undefined' && !!BANK_RULES.conditionsKept && (typeof bghMayAct !== 'function' || bghMayAct());
/** the engine says "your rule" for a rule a person wrote or taught; only a written one carries that name in quotes */
const bflByRule = (item) => item.rule === 'learned' && /^your rule "/i.test(String(item.why || ''));
/** a guess to the account a written rule would have used, on a line above that rule's limit (the engine's words) */
const bflOverLimit = (item) => /over your rule's limit$/.test(String(item.why || ''));
/** the few words under the account: which rule put it there, or that the line is over a rule's limit; '' for any other guess */
function bflRuleSaid(item) {
  const [testid, words] = bflByRule(item) ? ['bank-flow-your-rule', 'your rule'] : bflOverLimit(item) ? ['bank-flow-over-limit', 'over your rule’s limit'] : ['', ''];
  return words ? '<br><small data-testid="' + testid + '" title="' + bkstE(item.why) + '">' + bkstE(tx(words)) + '</small>' : '';
}
/** → { said: under the account, button: under the opened card } for this line; both '' when rules are not offered */
function bflRuleParts(item) {
  if (!bflRulesOn()) return { said: '', button: '' };
  const said = bflRuleSaid(item),
    button = '<button type="button" data-cbsid="BKS021-B01" class="bks-btn" data-testid="bank-flow-rule" data-key="' + bkstE(item.key) + '" onclick="bflRuleOpen(this.dataset.key)">' + bkstE(tx('Make a rule')) + '</button> ';
  return { said, button };
}
/** the form, opened on this line */
function bflRuleOpen(key) {
  const item = (bulkSheet().ctl.view().items || []).filter((one) => one.key === key)[0];
  if (item && item.line) bkwOpen({ stmt: item.line, in: +item.line.credit_minor > 0 }); /* sum-ok: a zero test: is the line money in */
}
/** step 2: the rules could not be read, so no line says a rule answered it */
const bflRulesUnread = () => (typeof bkrUnreadHtml === 'function' ? bkrUnreadHtml('bank-flow-rules-unread', 'bflRulesAgain') : '');
async function bflRulesAgain() {
  const live = await bkrLoad();
  if (live) BANK_PAGE.rules = live;
  if (!bflRulesRedraw()) bankPaint();
}
/** a rule changed: the sheet's controller read the rules when it was made, so it is made again (the person's own answers go back on their lines).
 * → true when the Bank flow is on and its page was drawn again at the same place (the caller then paints nothing over it) */
function bflRulesRedraw() {
  if (typeof bkshNow === 'function' && bkshNow().ctl) {
    bkshNow().carried = bkshNow().ctl.carry();
    bkshNow().ctl = bkshController();
    bkshNow().said = bkshLoadStatement();
  }
  if (typeof bflOn !== 'function' || !bflOn()) return false;
  bankRowNow().key = '';
  bgrBackToPage(); /* the one way back the line's own card uses after the books are read */
  return true;
}
