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
    '<div class="mfoot">' + bkrBtn('bkg-no', tx('No, only this client'), () => closeModal(), { code: 'BKS029-B61', verb: 'CANCEL', surface: 'dialog' }) +
    bkrBtn('bkg-yes', tx('Yes, all clients, also ones added later') + ' (' + String(BANK_RULES.clients || 0) + ')', (b) => bkgShare(b.dataset.id), { code: 'BKS029-B62', verb: 'CONFIRM', surface: 'dialog', tone: 'primary', data: { id } }) + '</div></div>', false); /* a question, a small box */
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
    '<div class="mfoot">' + ui.action('cancel', { mount: 'BKS029-U04', key: 'remove-cancel', surface: 'dialog', onPress: () => closeModal() }) +
    bkrBtn('bkg-remove-yes', tx('Remove'), (b) => bkgUnshare(b.dataset.id), { code: 'BKS029-B63', verb: 'REMOVE', surface: 'dialog', tone: 'primary', data: { id } }) + '</div></div>', true);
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
  if (row.general || row.shared) return ' ' + bkrBtn('bkg-unshare', tx('Remove for all clients'), (b) => bkgRemove(b.dataset.id), { code: 'BKS029-B64', verb: 'REMOVE', data: { id: row.id } });
  return bkgCannot(row) ? '' : ' ' + bkrBtn('bkg-share', tx('Use for all clients'), (b) => bkgAsk(b.dataset.id), { code: 'BKS029-B65', data: { id: row.id } });
}
