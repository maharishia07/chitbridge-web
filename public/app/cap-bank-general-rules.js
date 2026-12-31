/* app/cap-bank-general-rules.js — a firm's rules for all its clients (requirement 9, the owner 27 Dec 2026): a rule belongs to one client; the firm is asked whether it is for everyone.
 * OWNS      bkgAfterSave(id) (the question) · bkgShare / bkgUnshare · bkgForCell, bkgButtons (the list's "For" column and its buttons) · bkgCannot
 * CALLED BY cap-bank-written-rules.js (after a save, and in the list)
 * FLOW      a rule saved by the firm's owner or manager → "is it for everyone?" → POST /bank/rules { conditions: [{ act: 'share', id }] } → the rules are read again
 * ⭐ THE SERVER DECIDES who may (may_share), what can be general and which account fits at another client; this file asks and shows.
 * ⭐ A client's own seats never receive a general rule, so nothing here shows to them.
 * ID        BKS029
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the entry a later line is proposed with) · security (one business's words read at another)
 */
'use strict';

/** why this rule cannot be for everyone, in words; '' when it can be offered (the server checks again) */
function bkgCannot(rule) {
  const when = rule.when || {}, answer = rule.answer || {};
  if (!['expense', 'other_income'].includes(answer.type)) return tx('Cannot be general: it moves money between own accounts.');
  if (answer.party) return tx('Cannot be general: it names a party.');
  if (when.account) return tx('Cannot be general: it names one bank account.');
  if ((when.text || []).some((test) => test.op === 'not')) return tx('Cannot be general: a "has not" condition can name a customer.');
  return '';
}
/** the words the rule looks for, as every client would read them */
const bkgWords = (rule) => ((rule.when || {}).text || []).map((test) => '"' + test.value + '"').join(', ');
/** the question for one kept rule; nothing is shared until "Yes" is pressed */
function bkgAsk(id) {
  const rule = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  if (!rule || !BANK_RULES.mayShare) return false;
  const refusal = bkgCannot(rule);
  if (refusal) {
    bkwSay(refusal);
    return false;
  }
  const words = bkgWords(rule);
  modal('<div class="bkw" data-testid="bkg-ask"><h3>' + esc(tx('Is it a general rule, for everyone?')) + '</h3>' +
    '<p class="pe-note">' + esc(tx('Saved for this client.')) + '</p>' +
    (words ? '<p data-testid="bkg-words">' + esc(tx('These words will be used at every client:')) + ' <b>' + esc(words) + '</b><br>' + esc(tx('No customer or payer names.')) + '</p>' : '') +
    '<p class="pe-note">' + esc(tx('A client’s own rule always comes first.')) + '</p>' +
    '<div class="mfoot"><button data-cbsid="BKS029-B61" type="button" class="btn" data-testid="bkg-no" onclick="closeModal()">' + esc(tx('No, only this client')) + '</button>' +
    '<button data-cbsid="BKS029-B62" type="button" class="btn pri" data-testid="bkg-yes" onclick="bkgShare(\'' + escJs(id) + '\')">' + esc(tx('Yes, all clients, also ones added later')) + ' (' + esc(String(BANK_RULES.clients || 0)) + ')</button></div></div>', false); /* a question, a small box */
  return true;
}
async function bkgShare(id) {
  if (!(await bkwSend({ act: 'share', id }))) return;
  closeModal();
  toast(tx('Rule kept for all clients. It suggests; you accept.'));
}
/** remove a general rule: it goes from every client, so it is asked first and says how many */
function bkgRemove(id) {
  modal('<div class="bkw" data-testid="bkg-remove-ask"><h3>' + esc(tx('Remove for all clients?')) + ' (' + esc(String(BANK_RULES.clients || 0)) + ')</h3>' +
    '<div class="mfoot"><button data-cbsid="CMP003" type="button" class="btn" onclick="closeModal()">' + esc(tx('Cancel')) + '</button>' +
    '<button data-cbsid="BKS029-B63" type="button" class="btn pri" data-testid="bkg-remove-yes" onclick="bkgUnshare(\'' + escJs(id) + '\')">' + esc(tx('Remove')) + '</button></div></div>', true);
}
async function bkgUnshare(id) {
  if (await bkwSend({ act: 'unshare', id })) bkwOpen(WRITTEN.line);
}
/** the "For" column of one rule; nothing when this seat cannot see general rules */
function bkgForCell(row) {
  if (BANK_RULES.mayShare == null) return '';
  return '<td data-testid="bkg-for">' + esc(row.general || row.shared ? tx('Everyone') : tx('This client')) + (row.waits ? '<br><small>' + esc(tx(row.waits)) + '</small>' : '') + '</td>';
}
/** what the firm's owner or manager may do with one rule beyond its switch */
function bkgButtons(row) {
  if (!BANK_RULES.mayShare) return '';
  if (row.general || row.shared) return ' <button data-cbsid="BKS029-B64" type="button" class="btn" data-testid="bkg-unshare" onclick="bkgRemove(\'' + escJs(row.id) + '\')">' + esc(tx('Remove for all clients')) + '</button>';
  return bkgCannot(row) ? '' : ' <button data-cbsid="BKS029-B65" type="button" class="btn" data-testid="bkg-share" onclick="bkgAsk(\'' + escJs(row.id) + '\')">' + esc(tx('Use for all clients')) + '</button>';
}
