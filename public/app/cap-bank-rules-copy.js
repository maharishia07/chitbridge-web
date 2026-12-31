/* app/cap-bank-rules-copy.js — a rule copied in place: the whole form under the rule it came from, Save / Cancel / Esc / Enter (the accepted list, 31 Dec 2026).
 * ID        BKS029
 * OWNS      bkrcpButton(rule) · bkrcpOpen(id) · bkrcpShut() · bkrcpPut() (the open copy stands through a redraw)
 * CALLED BY cap-bank-rules-ledger.js · cap-bank-rules-list.js (the rows) · cap-bank-rules-popup.js (a popup shuts the copy first) · cap-bank-written-rules.js (bkwShut after a save)
 * ⭐ NOTHING SECOND: the form is bkwFieldsHtml, the save is bkwSave with its refusals, so every condition of the rule comes across and is shown.
 *    A copy is the business's own, never "for all clients" until that is chosen.
 * FLOW      ⧉ on a row ──▶ the form drawn under it with the rule's own values ──▶ bkwSave (its refusals) ──▶ shut and the list drawn again
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (saves a rule that may post by itself)
 */
'use strict';
const BKRCP = { node: null, from: '', was: '' };
const bkrcpButton = (rule) => (rule.general || bkbReadOnly() || !BANK_RULES.conditionsKept ? '' :
  ui.action('command', { mount: 'BKS029-U01', key: 'copy-' + rule.id, face: '⧉', says: txf('Copy the rule {rule}', { rule: bkwWhenWords(rule.when) }), verb: 'ADD', effect: 'none', size: 'compact', testid: 'bkrcp-copy', onPress: () => bkrcpOpen(rule.id) }));
const bkrcpMoved = () => !!BKRCP.node && bkpTyped(BKRCP.node) !== BKRCP.was;
/** the rule an open copy came from, while nothing in the copy differs from it; else null */
const bkrcpSame = () => (BKRCP.node && BKRCP.node.isConnected && !bkrcpMoved() ? bkpById(BKRCP.from) || null : null);
/** what the copy starts as: the rule's own conditions and answer, as a new rule of this business */
function bkrcpDraft(rule) {
  return Object.assign(JSON.parse(JSON.stringify(rule)), { id: '', general: false, shared: false });
}
/** the copy opened under its rule; a copy already typed into is asked about first */
function bkrcpOpen(id) {
  if (bkrcpMoved() && window.CBUnsaved) return CBUnsaved.leave(() => { bkrcpShut(); bkrcpOpen(id); });
  bkrcpShut();
  const rule = bkpById(id);
  if (!rule) return;
  const node = document.createElement('tr'), line = { in: rule.side === 'in', stmt: {} };
  node.className = 'bkrcp';
  node.setAttribute('data-testid', 'bkrcp');
  WRITTEN.line = line;
  node.innerHTML = '<td colspan="5"><div class="bkw" data-testid="bkrcp-form"><h4>' + esc(txf('A copy of: {rule}', { rule: bkwWhenWords(rule.when) })) + '</h4>' + bkwFieldsHtml(line, bkrcpDraft(rule)) +
    '<div class="bkw-row">' + ui.action('save', { mount: 'BKS029-U01', key: 'save', testid: 'bkrcp-save', effect: 'commit', confirmedBy: 'page', /* the form's own checks ask before a rule is kept */ onPress: bkrcpSave }) +
    ui.action('cancel', { mount: 'BKS029-U01', key: 'cancel', testid: 'bkrcp-cancel', onPress: bkrcpCancel }) + '</div></div></td>';
  BKW_JOIN.declined = true; /* a copy is its own rule: never offered as one more name of the rule it came from */
  Object.assign(BKRCP, { node, from: id });
  bkrcpPut();
  bkrcpNameIn(node);
  BKRCP.was = bkpTyped(node);
  bkwTherePaint(); /* the name moved into its box above: said again now that the copy knows what it started as */
  if (window.CBUnsaved) CBUnsaved.form({ key: 'bkrcp', dirty: bkrcpMoved });
  node.addEventListener('keydown', bkrcpKey);
  ['input', 'change'].forEach((kind) => node.addEventListener(kind, (event) => { if (!event.target.closest('#bkw_try')) bkwTryPaint(); }));
  const name = document.getElementById('bkw_value1');
  if (name) name.select();
  node.scrollIntoView({ block: 'nearest' });
}
/** a single name stands in its box, selected, to be typed over (the drawing); several names stay as they are */
function bkrcpNameIn(node) {
  if (node.querySelectorAll('[data-testid="bkw-chip1"]').length !== 1) return;
  const chip = node.querySelector('[data-testid="bkw-chip-change1"]');
  if (chip) chip.click();
}
/** under the rule it came from, again after every redraw; a list that no longer shows that rule takes the copy with it */
function bkrcpPut() {
  if (!BKRCP.node || BKRCP.node.isConnected) return;
  const row = document.querySelector('#bk_body tr[data-rule="' + BKRCP.from + '"]');
  const list = document.querySelector('#bk_body .cbpt-list tbody');
  if (row) row.after(BKRCP.node);
  else if (list) list.append(BKRCP.node); /* its rule is filtered out: what is typed is not thrown away */
}
function bkrcpShut() {
  if (BKRCP.node) BKRCP.node.remove();
  BKRCP.node = null;
}
function bkrcpCancel() {
  if (bkrcpMoved() && window.CBUnsaved) return CBUnsaved.leave(bkrcpShut);
  bkrcpShut();
}
/** Enter saves from a box (the names box keeps Enter for itself), Esc gives the copy up */
function bkrcpKey(event) {
  if (event.defaultPrevented) return;
  if (event.key === 'Escape') { event.preventDefault(); return bkrcpCancel(); }
  if (event.key !== 'Enter' || !event.target.matches('input:not([type=checkbox]):not([type=radio])')) return;
  event.preventDefault();
  bkrcpSave();
}
/** the one save; the new rule then takes the place right under the one it came from */
async function bkrcpSave() {
  const from = BKRCP.from;
  if (!(await bkwSave())) return;
  const own = bkpOwn().map((one) => one.id), at = own.indexOf(WRITTEN.id), after = own.indexOf(from);
  if (BANK_RULES.ordered && after >= 0 && at > after + 1) await bkpMove(WRITTEN.id, after + 1 - at);
}
