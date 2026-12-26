/* app/cap-books-remind.js — THE REMINDER FOR A BILL WITH NO MESSAGE THREAD (26 Dec 2026): the whole window, earlier contact on top, the words to change, WhatsApp and Call.
 * ID        BKS001
 * OWNER     cb-finance (the record and its privacy gate are CRM's: POST /crm/parties/:id/interactions; the history is its timeline)
 * OWNS      bkRemindPlain (the window) · bkRemindSay (record, then WhatsApp or the call) · bkRemindHistory · bkRemindLeave (changed words are asked about)
 * CALLED BY cap-books.js bkRemindOpen, which loads this file the first time it is needed; a bill with a thread keeps the thread
 * FLOW      press Remind ──▶ this window ──▶ WhatsApp / Call ──▶ one record on the party (the server's privacy gate answers first) ──▶ the app on the phone
 * CARD      16-finance/cb-accounts
 * RISK      money
 * Nothing here says "sent": we know only that WhatsApp or the call was opened.
 */
'use strict';
if (typeof EP !== 'undefined') {
  EP.crmLog = EP.crmLog || { m: 'POST', p: '/api/crm/parties/:id/interactions', ok: 'y' };
  EP.crmTimeline = EP.crmTimeline || { m: 'GET', p: '/api/crm/parties/:id/timeline', ok: 'y' };
}
var REMIND = { target: null, first: '', said: '', busy: false };
/** the number as WhatsApp takes it: only one stored with + and its country code; else '' (the shop's number is never guessed into another country's) */
function bkRemindDigits(phone) {
  var typed = String(phone || '').trim();
  var digits = typed.replace(/\D+/g, '');
  return typed.charAt(0) === '+' && digits.length >= 8 && digits.length <= 15 ? digits : '';
}
/** the WhatsApp button, or why there is none with the way to put it right */
function bkRemindWhatsApp(target) {
  if (bkRemindDigits(target.phone)) return '<button type="button" data-cbsid="CMP009" class="btn" style="background:var(--accent);border-color:var(--accent);color:var(--accent-ink)" data-testid="remind_whatsapp" onclick="bkRemindSay(\'whatsapp\')">' + esc(tx('WhatsApp') + ' ' + target.phone) + '</button>';
  var why = target.phone ? tx('WhatsApp needs the number with + and the country code.') : tx('No phone number is kept for them.');
  return (
    '<button type="button" data-cbsid="CMP009" class="btn" data-testid="remind_whatsapp" disabled>' + esc(tx('WhatsApp')) + '</button>' +
    '<span class="sub" data-testid="remind_why">' + esc(why) + ' <a data-testid="remind_fix" href="/crm.html#/party/' + encodeURIComponent(target.party_id) + '" target="_blank" rel="noopener">' + esc(tx('Open their record')) + '</a></span>'
  );
}
/** the Call button: nothing when there is no number */
function bkRemindCall(phone) {
  return phone ? '<button type="button" data-cbsid="CMP009" class="btn" data-testid="remind_call" onclick="bkRemindSay(\'call\')">' + esc(tx('Call') + ' ' + phone) + '</button>' : '';
}
/** the window's body: the bill, what was said before, the words, the two ways */
function bkRemindBody(target, words) {
  return (
    '<div data-testid="remind_for" style="margin-bottom:8px">' +
    esc(bkBillNo(target.bill.bill_no, target.bill.against_ref, target.bill.due_date) + ' · ' + bkMoney(target.bill.due_minor, target.currency) + ' · ' + bkDate(target.bill.due_date)) +
    '</div><div data-testid="remind_nothread">' +
    '<div id="remind_history" data-testid="remind_history" aria-live="polite">' + esc(tx('Reading…')) + '</div>' +
    '<textarea id="remind_words" data-testid="remind_draft" class="inp" rows="3" aria-label="' + esc(tx('Your reminder')) + '" style="width:100%;max-height:14em;overflow:auto" oninput="bkRemindGrow(this)">' + esc(words) + '</textarea>' +
    '<div class="supacts" style="flex-wrap:wrap;gap:8px;margin-top:8px">' + bkRemindWhatsApp(target) + bkRemindCall(target.phone) + '</div>' +
    '<p id="remind_note" data-testid="remind_note" role="status" class="sub"></p>' +
    '<p class="sub">' + esc(tx('This bill has no message thread. For a promise to pay, add a follow-up.')) + '</p></div>'
  );
}
/** the box grows with the words; past its most it scrolls */
function bkRemindGrow(box) {
  box.style.height = 'auto';
  box.style.height = box.scrollHeight + 'px';
}
/** the day of a moment, as the device's calendar has it */
function bkRemindDay(moment) {
  var at = new Date(moment);
  if (isNaN(at)) return '';
  return bkDate(at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0'));
}
/** what was said or done with them before, newest first (the party's own records); a failed read says so and can be tried again */
async function bkRemindHistory() {
  var target = REMIND.target;
  var box = document.getElementById('remind_history');
  if (!target || !box) return;
  var reply;
  try {
    reply = await api('crmTimeline', { params: { id: target.party_id }, query: { limit: 50 } });
  } catch (failure) {
    bkFailedRead('remind-history', failure, tx('Could not read the earlier messages.'), {});
    box.innerHTML = '<p class="sub">' + esc(tx('Could not read the earlier messages.')) + ' <button type="button" data-cbsid="CMP009" class="btn" data-testid="remind_history_retry" onclick="bkRemindHistory()">' + esc(tx('Try again')) + '</button></p>';
    return;
  }
  var said = ((reply && (reply.entries || reply.timeline)) || []).filter(function (entry) { return entry.kind === 'interaction' && entry.body; }).slice(0, 8);
  box.innerHTML = said.length
    ? '<ul style="list-style:none;margin:0 0 8px;padding:0;max-height:10em;overflow:auto">' + said.map(function (entry) {
        return '<li data-testid="remind_earlier"><span class="muted">' + esc(bkRemindDay(entry.at)) + '</span> · ' + esc(entry.body) + '</li>';
      }).join('') + '</ul>'
    : '<p class="sub" data-testid="remind_none">' + esc(tx('Nothing recorded with them yet.')) + '</p>';
}
/** the line under the buttons */
function bkRemindNote(html) {
  var note = document.getElementById('remind_note');
  if (note) note.innerHTML = html;
}
/** a press: the record first (the server's privacy gate answers there), then WhatsApp or the call; refused = nothing opens and the reason stands */
async function bkRemindSay(way) {
  var target = REMIND.target;
  var box = document.getElementById('remind_words');
  if (!target || !box || REMIND.busy) return;
  REMIND.busy = true;
  var words = box.value;
  var call = way === 'call';
  var tab = call ? null : window.open('', '_blank'); /* opened in the press itself, or the browser blocks it; filled once the record stands */
  var about = { no: bkBillNo(target.bill.bill_no, target.bill.against_ref, target.bill.due_date), amt: bkMoney(target.bill.due_minor, target.currency) };
  try {
    await api('crmLog', { params: { id: target.party_id }, body: { kind: call ? 'call' : 'message', direction: 'out', body: txf(call ? 'Reminder call for {no} · {amt}' : 'Reminder for {no} opened in WhatsApp · {amt}', about) } });
  } catch (failure) {
    if (tab) tab.close();
    REMIND.busy = false;
    bkRemindNote(esc((typeof errWhy === 'function' ? errWhy(failure) : failure.message) || tx('It could not be recorded, so nothing was opened.')));
    return;
  }
  REMIND.busy = false;
  REMIND.said = words;
  if (call) {
    location.href = 'tel:' + String(target.phone).replace(/\s+/g, '');
    bkRemindNote(esc(tx('Call recorded.')));
  } else {
    var link = 'https://wa.me/' + bkRemindDigits(target.phone) + '?text=' + encodeURIComponent(words);
    if (tab) {
      tab.opener = null;
      tab.location.href = link;
      bkRemindNote(esc(tx('Recorded. WhatsApp is open in a new tab: press send there.')));
    } else {
      bkRemindNote(esc(tx('Recorded.')) + ' <a data-testid="remind_link" href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(tx('Open WhatsApp')) + '</a>');
    }
  }
  bkRemindHistory();
}
/** closing: words changed and not used are asked about, never dropped silently */
function bkRemindLeave() {
  var box = document.getElementById('remind_words');
  var changed = box && box.value !== REMIND.first && box.value !== REMIND.said;
  if (!changed || typeof CBConfirm !== 'function') return bkRemindClose();
  CBConfirm(tx('Close without your words?'), esc(tx('What you changed will be lost.')), tx('Discard'), bkRemindClose, true);
}
/** every way out of this window goes through bkRemindLeave: Close, the corner ✕, Escape */
function bkRemindGuardExits() {
  var box = document.getElementById('remind_words');
  if (!box) return;
  box.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    bkRemindLeave();
  });
  var sheet = box.closest('dialog');
  if (!sheet) return;
  var corner = sheet.querySelector('.mx');
  if (corner) corner.onclick = bkRemindLeave;
  if (sheet.dataset.remindGuard) return;
  sheet.dataset.remindGuard = '1';
  /* Escape with the focus on a button, and a click beside the sheet, reach the page's own listeners, which close without asking: this one hears them first */
  var guard = function (event) {
    if (!document.getElementById('remind_words')) return; /* the sheet shows something else now */
    event.preventDefault();
    event.stopImmediatePropagation();
    bkRemindLeave();
  };
  sheet.addEventListener('cancel', guard, true);
  sheet.addEventListener('click', function (event) {
    if (event.target === sheet) guard(event);
  }, true);
}
/** the window: large, the earlier contact on top, the reminder written */
function bkRemindPlain(target, words) {
  REMIND = { target: target, first: words, said: '', busy: false };
  ui.dialog({
    mount: bkDialogMount(4),
    pop: 'POP094',
    wide: true,
    titleText: tx('Remind') + ' · ' + (target.party || ''),
    titleTestid: 'remind_title',
    body: bkRemindBody(target, words),
    footerHtml: '<button data-cbsid="CMP005-B01"' + bkMountAttribute('CMP005') + ' data-testid="remind_close" onclick="bkRemindLeave()">' + tx('Close') + '</button>'
  });
  var box = document.getElementById('remind_words');
  if (box) bkRemindGrow(box);
  bkRemindGuardExits();
  bkRemindHistory();
}
