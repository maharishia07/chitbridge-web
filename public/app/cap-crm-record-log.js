/* app/cap-crm-record-log.js — the LOG SHEET on a party's record: a call, a visit, a WhatsApp or a note, with the follow-up it may leave. Split out of cap-crm-record.js (file-size ratchet, batch 1129; capability split), code moved verbatim.
 * OWNS      the log sheet: LOG (its draft) · crmLogOpen · crmLogSave · crmLogSegmentHtml · crmLogBodyHtml · crmHalvesLine (net-gross #4, the "They owe you · You owe them · Net" line under a both-sides party)
 * CALLED BY cap-crm-record.js (crmRecordClick opens it from the record's Log button and reads LOG for the kind, direction and follow-up toggles); loaded by crm.html before it
 * FLOW      crmLogOpen(p) → the sheet → the person fills it → crmLogSave → api (a timeline entry, optionally a follow-up) → the record repaints
 * CARD      11-crm-and-marketing/crm-record
 * ID        CRM006
 * OWNER     cb-crm
 * RISK      plain
 */
'use strict';
/* ═══ THE LOG SHEET — a call, a visit, a WhatsApp or a note; optionally the follow-up it leaves (F4) ═════════════════ */
var LOG = { kind: 'call', dir: 'out', fu: false, busy: false };
/** One row of toggle buttons (a segmented control): each item is [value, label]; the one equal to `current` is pressed. */
function crmLogSegmentHtml(action, items, current) {
  var buttons = items.map(function (item) {
    return (
      '<button data-cbsid="CRM006-B20" type="button" data-crm="' +
      action +
      '" data-v="' +
      item[0] +
      '" aria-pressed="' +
      (item[0] === current) +
      '" data-testid="crm-' +
      action +
      '-' +
      item[0] +
      '">' +
      esc(tx(item[1])) +
      '</button>'
    );
  });
  return '<div class="seg2" role="group">' + buttons.join('') + '</div>';
}
/** The whole body of the log sheet: kind and direction toggles, the text, the follow-up toggle and its box, the message line. */
function crmLogBodyHtml() {
  var kinds = [
    ['call', 'Call'],
    ['visit', 'Visit'],
    ['whatsapp', 'WhatsApp'],
    ['note', 'Note']
  ];
  var directions = [
    ['out', 'Out'],
    ['in', 'In']
  ];
  return (
    '<div class="supacts">' +
    crmLogSegmentHtml('logkind', kinds, 'call') +
    '<span id="crm_logdir">' +
    crmLogSegmentHtml('logdir', directions, 'out') +
    '</span></div>' +
    '<label>' +
    esc(tx('What happened?')) +
    '<textarea data-cbsid="CRM006-T01" class="inp" id="crm_log_body" data-testid="crm-log-body" rows="4" placeholder="' +
    esc(tx('Said, agreed, asked…')) +
    '"></textarea></label>' +
    '<label style="flex-direction:row;align-items:center;gap:8px;font-weight:600"><input data-cbsid="CRM006-I01" type="checkbox" id="crm_log_fu" data-crm="logfu" data-testid="crm-log-fu"> ' +
    esc(tx('Add a follow-up')) +
    '</label>' +
    crmLogFollowUpHtml() +
    '<div id="crm_log_msg" class="hint" role="status"></div>'
  );
}
/** The follow-up box under the log text: what to call back about, a due date and the presets (hidden until the toggle is ticked). */
function crmLogFollowUpHtml() {
  return (
    '<div id="crm_log_fubox" hidden style="display:none;flex-direction:column;gap:8px"><input data-cbsid="CRM006-I02" class="inp" id="crm_log_fuwhat" data-testid="crm-log-fuwhat" placeholder="' +
    esc(tx('Call back about…')) +
    '"><div class="supacts"><input data-cbsid="CRM006-I03" class="inp" id="crm_log_fudue" data-testid="crm-log-fudue" type="date" style="width:auto">' +
    crmLogPresetsHtml() +
    '</div></div>'
  );
}
/** The follow-up date presets ("Tomorrow", "Next week") as small buttons. */
function crmLogPresetsHtml() {
  return [
    ['tomorrow', 'Tomorrow'],
    ['week', 'Next week']
  ]
    .map(function (preset) {
      return '<button data-cbsid="CRM006-B21" type="button" class="crm-mini" data-crm="logpreset" data-v="' + preset[0] + '">' + esc(tx(preset[1])) + '</button>';
    })
    .join('');
}
/** Opens the log sheet for party `party` with a fresh draft (a call, outgoing, no follow-up). */
function crmLogOpen(party) {
  LOG.kind = 'call';
  LOG.dir = 'out';
  LOG.fu = false;
  LOG.busy = false;
  LOG.p = party;
  ui.dialog({
    mount: 'CRM006-U201',
    pop: 'POP101',
    titleText: tx('Log') + ' · ' + party.display_name,
    testid: 'crm-log-sheet',
    body: crmLogBodyHtml(),
    actions: [
      { name: 'cancel', options: { mount: 'CRM006-U201' } },
      { name: 'save', options: { mount: 'CRM006-U201', key: 'save', effect: 'preference', testid: 'crm-log-save', data: { crm: 'logsave' } } }
    ]
  });
  document.getElementById('crm_log_body').focus();
}
/** The trimmed text of the sheet's input `id` ('' when the box is missing). */
function crmLogFieldText(id) {
  return String((document.getElementById(id) || {}).value || '').trim();
}
/** The words the server's crmLog call wants for the sheet's draft: a WhatsApp is stored as a message, a note has no direction. */
function crmLogEntryBody() {
  return { kind: LOG.kind === 'whatsapp' ? 'message' : LOG.kind, direction: LOG.kind === 'note' ? null : LOG.dir, body: crmLogFieldText('crm_log_body') };
}
/** Adds the follow-up the person ticked, when both its text and its date are filled; otherwise does nothing. */
async function crmLogSaveFollowUp(party) {
  if (!(LOG.fu && crmLogFieldText('crm_log_fuwhat') && crmLogFieldText('crm_log_fudue'))) return;
  await api('crmFollowAdd', {
    body: { party_id: party.party_id, what: crmLogFieldText('crm_log_fuwhat'), due_at: new Date(crmLogFieldText('crm_log_fudue') + 'T09:00:00').toISOString(), source: 'interaction' }
  });
}
/** Saves the log entry (and the follow-up when ticked and filled), then repaints the record; a failure says so on the sheet's message line. */
async function crmLogSave() {
  if (LOG.busy) return;
  var message = document.getElementById('crm_log_msg'),
    party = LOG.p;
  if (!crmLogFieldText('crm_log_body')) {
    message.textContent = tx('Say what happened.');
    return;
  }
  LOG.busy = true;
  try {
    await api('crmLog', { params: { id: party.party_id }, body: crmLogEntryBody() });
    await crmLogSaveFollowUp(party);
    closeModal();
    toast(tx('Logged'));
    crmLoad(true);
    if (CRM.route && CRM.route.view === 'party') crmRecordOpen(CRM.route);
  } catch (err) {
    message.textContent = cbRefusalSaid(err, err && err.status === 503 ? tx('Calls and follow-ups start after an update. Nothing is lost.') : tx("Couldn't save that. Try again.")); /* keeps the api's code on the line */
  }
  LOG.busy = false;
}
/** CRM-PARTY-MONEY: a party on BOTH lists says each half beside the net: "They owe you A · You owe them B · Net C you'll get" — the two figures and the net the BOOKS made (dues.owes_us_minor, dues.we_owe_minor, dues.net_minor); nothing is added here.
 *  '' for any other party, or when the server hid or did not read the halves (a reader who may not see supplier money, an unread ledger: "not shown", never 0). */
function crmHalvesLine(p) {
  var d = p && p.dues;
  if (!d || d.side !== 'both' || d.owes_us_minor == null || d.we_owe_minor == null) return '';
  return (
    ' <span class="sub" data-testid="party-due-halves-' + esc(p.party_id) + '">' +
    esc(tx('They owe you') + ' ' + bkMoney(d.owes_us_minor, CRM.currency) + ' · ' + tx('You owe them') + ' ' + bkMoney(d.we_owe_minor, CRM.currency) + ' · ' + tx('Net') + ' ' + crmMoneyWord(d.net_minor) + ' ' + (d.net_label || '')) +
    '</span>'
  );
}
