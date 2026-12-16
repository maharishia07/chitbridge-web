/* app/cap-move-in-class.js — Move in's CLASS SWITCH: the two-option switch on a preview row of the chart of accounts that can land under more than one class (expense / reduces fixed assets), and the person's pick sent back as a decision. Split out of cap-move-in.js (file size).
 * OWNS      the switch on a preview row (miClassSwitch) · the Action column that wears it (miActionColumn) · the pick kept per line (miClassPick) · the picks as the api's per-row answers (miClassAnswers)
 * CALLED BY cap-move-in.js (miRowColumns takes miActionColumn from here; miDecisions adds the answers; a file or column change empties the picks); loaded beside it by accounts.html (the movein late group)
 * FLOW      preview row carries data.choices [{ group, label, chosen }] → two options: ui.choice (the shared segmented choice); more than two (a type the api did not know, held): ui.select (miGroupSelect) → a press → miClassPick → the preview is read again → the row repainted under the class picked
 * CARD      14-accounting/move-in-from-xero-quickbooks
 * ID        BKS024
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ NOTHING HERE NAMES A CLASS: the options, their words and the one in force are the api's (api lib/move-in-class); the api refuses a value it did not offer.
 */
'use strict';
var MI_CLASS_MOUNT = 'BKS024-U01'; /* the one switch of the Move in screen (UI register: BKS024-U01, a CMP025 choice) */
var MI_GROUP_MOUNT = 'BKS024-U02'; /* the group list a row of an unknown type asks from (a CMP056 select: more than two options do not fit a switch) */
/** the reference that binds a pick to its row: the api's own (data.ref), else their account code, else the account's name */
function miClassRef(row) {
  var data = row.data || {};
  return String(data.ref || data.source_code || data.name || row.what || '');
}
/** the class in force on a row: the person's pick if they made one, else the option the api marked chosen, else '' (a held row waits for a pick) */
function miClassValue(row) {
  var pick = MOVE_IN_VIEW.picks && MOVE_IN_VIEW.picks[row.line];
  if (pick) return pick.value;
  var chosen = ((row.data && row.data.choices) || []).filter(function (item) {
    return item.chosen;
  })[0];
  return chosen ? chosen.group : '';
}
/** the switch for one preview row, or '' when the row has no choice; a held row also says "Pick a class" until it is picked */
function miClassSwitch(row) {
  var choices = row.data && row.data.choices;
  if (!choices || choices.length < 2) return '';
  var value = miClassValue(row);
  if (choices.length > 2) return miGroupSelect(row, choices, value);
  return (
    '<div data-testid="mi-class-' + esc(row.line) + '" style="margin-top:6px">' +
    (value ? '' : '<div data-testid="mi-class-ask-' + esc(row.line) + '" style="color:var(--warn-2);font-weight:600;margin-bottom:4px">' + esc(tx('Pick a class')) + '</div>') +
    ui.choice({
      mount: MI_CLASS_MOUNT,
      key: 'line-' + row.line,
      label: txf('Class for line {n}', { n: row.line }),
      value: value,
      size: 'compact',
      cls: 'mi-class-sw', /* the chosen class wears a fill and a tick (accounts-page.css), not only a shade */
      testid: 'mi-class-sw-' + row.line,
      items: choices.map(function (item) {
        return { value: item.group, label: item.label };
      }),
      onChange: function (picked) {
        miClassPick(row, picked);
      }
    }) +
    '</div>'
  );
}
/** a row whose type is unknown: ONE select of the chart's own groups (the shared ui.select, type-ahead on its name), nothing chosen until the person picks; the pick goes back as the same per-row answer */
function miGroupSelect(row, choices, value) {
  var options = [{ value: '', label: tx('Pick a group') }].concat(
    choices.map(function (item) {
      return { value: item.group, label: item.label };
    })
  );
  return (
    '<div data-testid="mi-class-' + esc(row.line) + '" style="margin-top:6px">' +
    ui.select({
      mount: MI_GROUP_MOUNT,
      key: 'line-' + row.line,
      label: txf('Which group does {name} belong in?', { name: row.what }),
      value: value,
      options: options,
      testid: 'mi-group-sel-' + row.line,
      onChange: function (picked) {
        if (picked) miClassPick(row, picked);
      }
    }) +
    '</div>'
  );
}
/** a press on the switch: keep the pick for this line and its reference, and read the preview again so the row is planned under it */
function miClassPick(row, value) {
  MOVE_IN_VIEW.picks[row.line] = { ref: miClassRef(row), value: value };
  MOVE_IN_VIEW.plan = null;
  miOnStep('preview');
}
/** the picks as the api's per-row answers: { line, ref, action: 'group', value } */
function miClassAnswers() {
  return Object.keys(MOVE_IN_VIEW.picks || {}).map(function (line) {
    var pick = MOVE_IN_VIEW.picks[line];
    return { line: Number(line), ref: pick.ref, action: 'group', value: pick.value };
  });
}
/** the preview list's Action column: the chip of what the import will do with the row, and the class switch when the row has one */
function miActionColumn() {
  return {
    key: 'action',
    label: tx('Action'),
    prio: 2,
    sort: 'action',
    w: 240,
    html: true,
    hfilter: 'action',
    /** One step cell of the move-in table. */
    cell: function (row) {
      return (
        '<span class="step ' +
        (MI_TONE[row.action] || '') +
        '" data-testid="mi-act-' +
        esc(row.line) +
        '" data-action="' +
        esc(row.action) +
        '">' +
        esc(tx(row.action === 'add' && MOVE_IN_VIEW.f && MOVE_IN_VIEW.f.kind === 'proof_trial_balance' ? 'Will compare' : MI_ACTION[row.action] || row.action)) +
        '</span>' +
        miClassSwitch(row)
      );
    }
  };
}
