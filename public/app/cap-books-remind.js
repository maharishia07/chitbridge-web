/* app/cap-books-remind.js — THE REMINDER FOR A BILL WITH NO MESSAGE THREAD (26 Dec 2026): the whole window, earlier contact on top, the words to change, WhatsApp and Call.
 * ID        BKS001
 * OWNER     cb-finance (the record and its privacy gate are CRM's: POST /crm/parties/:id/interactions; the history is its timeline)
 * OWNS      bkRemindPlain (the window) · bkRemindCopy (the words to the clipboard) · bkRemindSay (read the bill again, record once, then WhatsApp or the call) · bkRemindHistory · bkRemindPromise (a promise to pay: the call outcome "Will pay") · bkRemindLeave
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
  EP.crmFollowAdd = EP.crmFollowAdd || { m: 'POST', p: '/api/crm/followups', ok: 'y' };
  EP.crmOutcome = EP.crmOutcome || { m: 'POST', p: '/api/crm/parties/:id/outcome', ok: 'y' };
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
  if (bkRemindDigits(target.phone)) return '<button type="button" data-cbsid="CMP009" class="supact-pri" data-testid="remind_whatsapp" onclick="bkRemindSay(\'whatsapp\')">' + esc(tx('WhatsApp') + ' ' + target.phone) + '</button>';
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
/** the bill's day, and how late it is: "due 01 Dec 26, 25 days late" (calendar days to the shop's today) */
function bkRemindDue(day) {
  if (!day) return '';
  var due = txf('due {date}', { date: shopDay(day, 'full') });
  var late = Math.round((Date.parse(bkToday()) - Date.parse(day)) / 864e5);
  if (!(late > 0)) return due;
  return due + ', ' + (late === 1 ? tx('1 day late') : txf('{n} days late', { n: late }));
}
/** the bill's own line: its number, what is asked, its day */
function bkRemindForLine(target) {
  return bkBillNo(target.bill.bill_no, target.bill.against_ref, target.bill.due_date) + ' · ' + bkMoney(target.bill.due_minor, target.currency) + ' · ' + bkRemindDue(target.bill.due_date);
}
/** the window's body: the bill, what was said before, the words, the two ways */
function bkRemindBody(target, words) {
  /* unsaved-popup-in: public/app/cap-books-remind.js::bkRemindPlain (this body sits in a ui.dialog popup; its ✕ and Escape ask when the words were changed, Back and reload through sheet-dialog.js) */
  return (
    '<div data-testid="remind_for" style="margin-bottom:8px">' +
    esc(bkRemindForLine(target)) +
    '</div><div data-testid="remind_nothread">' +
    '<p class="sub" data-testid="remind_nothread_why">' + esc(tx('Nothing can be sent from here for this bill. Copy the words, or use WhatsApp or Call.')) + '</p>' +
    '<div id="remind_history" data-testid="remind_history" aria-live="polite">' + esc(tx('Reading…')) + '</div>' +
    '<textarea data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' id="remind_words" data-testid="remind_draft" class="inp" rows="3" aria-label="' + esc(tx('Your reminder')) + '" style="width:100%;max-height:14em;overflow:auto" oninput="bkRemindGrow(this)">' + esc(words) + '</textarea>' +
    '<div class="supacts" style="flex-wrap:wrap;gap:8px;margin-top:8px">' + bkRemindCopyButton() + bkRemindWhatsApp(target) + bkRemindCall(target.phone) + '</div>' +
    '<p id="remind_note" data-testid="remind_note" role="status" class="sub"></p>' +
    '<div id="remind_promise" class="supacts" style="margin-top:8px"><button type="button" data-cbsid="CMP009" class="btn" data-testid="remind_promise" onclick="bkRemindPromise()">' + esc(tx('Note a promise to pay')) + '</button></div></div>'
  );
}
/** the words can always be taken along, whatever is kept about the person; copying records nothing */
function bkRemindCopyButton() {
  return '<button type="button" data-cbsid="CMP009" class="btn" data-testid="remind_copy" onclick="bkRemindCopy()">' + esc(tx('Copy the words')) + '</button>';
}
/** to the clipboard; where the browser gives none, the words are selected and it says so */
async function bkRemindCopy() {
  var box = document.getElementById('remind_words');
  if (!box) return;
  try {
    await navigator.clipboard.writeText(box.value);
  } catch (failure) {
    box.select();
    return bkRemindNote(esc(tx('Select it and copy')));
  }
  REMIND.said = box.value;
  bkRemindNote(esc(tx('Copied')));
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
  return shopDay(at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0'), 'short');
}
/** the line one reminder of this bill leaves on the party, by the way it went */
function bkRemindRecord(target, call, amount) {
  var about = { no: bkBillNo(target.bill.bill_no, target.bill.against_ref, target.bill.due_date), amt: amount };
  return txf(call ? 'Reminder call for {no} · {amt}' : 'Reminder for {no} opened in WhatsApp · {amt}', about);
}
/** "Last reminded 20 Dec 26": the newest record of either way for this bill; '' when there is none */
function bkRemindLastLine(target, said) {
  var starts = [bkRemindRecord(target, false, ''), bkRemindRecord(target, true, '')];
  var last = said.filter(function (entry) { return starts.some(function (start) { return entry.body.indexOf(start) === 0; }); })[0];
  return last ? '<p class="sub" data-testid="remind_last">' + esc(txf('Last reminded {date}', { date: bkRemindDay(last.at) })) + '</p>' : '';
}
/** was this very reminder recorded today already (a second press, or a press after closing)? */
async function bkRemindRecorded(body) {
  await REMIND.history;
  var today = shopDay(bkToday(), 'short');
  return (REMIND.entries || []).some(function (entry) { return entry.body === body && bkRemindDay(entry.at) === today; });
}
/** the bill as the server holds it now, by the same read the window was opened from; null when it is no longer listed */
async function bkRemindNow(target) {
  var reply = await api('booksPayPreview', { body: { party_id: target.party_id, direction: 'in', amount_minor: 1, currency: bkCur(), allocate: 'oldest_first' } });
  var bill = ((reply && reply.proposal) || []).filter(function (item) { return item.against_ref === target.bill.against_ref; })[0];
  return bill ? { due_minor: Number(bill.due_minor != null ? bill.due_minor : bill.open_minor), disputed: !!bill.disputed } : null;
}
/** a new amount stands in the window; words the person has not touched are written again with it */
function bkRemindNewAmount(target, amount) {
  var box = document.getElementById('remind_words');
  var untouched = !!box && box.value === REMIND.first;
  target.bill.due_minor = amount;
  var line = document.querySelector('[data-testid="remind_for"]');
  if (line) line.textContent = bkRemindForLine(target);
  if (!untouched) return;
  var late = !!(target.bill.due_date && target.bill.due_date < bkToday());
  box.value = REMIND.first = bkRemindWords(target.party || '', target.bill, target.currency, late);
  bkRemindGrow(box);
}
/** '' when the reminder may still go as it stands; else what changed, to be said */
async function bkRemindChanged(target) {
  var now = await bkRemindNow(target);
  if (!now || !(now.due_minor > 0)) return tx('This bill is no longer open, so nothing was opened.'); /* sum-ok: a zero test of the server's amount due */
  if (now.disputed) return tx('This bill is disputed now, so nothing was opened.');
  if (now.due_minor === Number(target.bill.due_minor)) return ''; /* sum-ok: asks whether the server's amount due changed since the screen was drawn; nothing is added */
  bkRemindNewAmount(target, now.due_minor);
  return txf('The amount is now {amt}. Check the words, then press again.', { amt: bkMoney(now.due_minor, target.currency) });
}
/** before anything opens: the bill read again, then the record, once. Answers why nothing may open, '' when it may */
async function bkRemindClear(target, call) {
  var changed = await bkRemindChanged(target);
  if (changed) return changed;
  var body = bkRemindRecord(target, call, bkMoney(target.bill.due_minor, target.currency));
  if (!(await bkRemindRecorded(body))) await api('crmLog', { params: { id: target.party_id }, body: { kind: call ? 'call' : 'message', direction: 'out', body: body } });
  return '';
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
  var said = ((reply && (reply.entries || reply.timeline)) || []).filter(function (entry) { return entry.kind === 'interaction' && entry.body; });
  REMIND.entries = said;
  box.innerHTML = bkRemindLastLine(target, said) + (said.length
    ? '<ul style="list-style:none;margin:0 0 8px;padding:0;overflow:auto">' + said.map(function (entry) {
        return '<li data-testid="remind_earlier"><span class="muted">' + esc(bkRemindDay(entry.at)) + '</span> · ' + esc(entry.body) + '</li>';
      }).join('') + '</ul>'
    : '<p class="sub" data-testid="remind_none">' + esc(tx('Nothing recorded with them yet.')) + '</p>');
  var rows = box.querySelectorAll('li');
  /* five stand; more scroll in their own part */
  if (rows.length > 5) rows[0].parentNode.style.maxHeight = rows[5].offsetTop - rows[0].offsetTop + 'px';
}
/** "Note a promise to pay": how much (the bill's, changeable: a part is a promise too) and on which day */
function bkRemindPromise() {
  var box = document.getElementById('remind_promise');
  if (!box) return;
  box.innerHTML =
    '<div class="supacts" style="flex-wrap:wrap;gap:8px;align-items:center"><label>' + esc(tx('They will pay')) + ' ' +
    bkMoneyInput({ id: 'remind_promise_amt', minor: REMIND.target.bill.due_minor }) + '</label>' +
    '<label>' + esc(tx('on')) + ' <input data-cbsid="CMP040-I02"' + bkMountAttribute('CMP040') + ' type="date" data-cbdate class="inp" style="width:auto" data-testid="remind_promise_day" id="remind_promise_day" min="' + esc(bkToday()) + '"></label>' +
    '<button type="button" data-cbsid="CMP009" class="btn" data-testid="remind_promise_save" onclick="bkRemindPromiseSave()">' + esc(tx('Note it')) + '</button></div>';
  document.getElementById('remind_promise_day').focus();
}
/** why the promise cannot be noted yet, as said to the person; '' when it can */
function bkRemindPromiseWrong(amount, promisedDay) {
  if (!(amount > 0)) return tx('Type how much they will pay.');
  if (!promisedDay) return tx('Choose the day they will pay.');
  return promisedDay < bkToday() ? tx('Choose today or a later day.') : '';
}
/** the promise is written as the call outcome "Will pay" (the Dues page reads it); a server that keeps none gets a follow-up. Answers whether one was kept, the server's words why not, and the follow-up's day */
async function bkRemindPromiseWrite(target, amount, promisedDay) {
  try {
    var reply = await api('crmOutcome', { params: { id: target.party_id }, body: { outcome: 'will_pay', due_at: promisedDay, amount_minor: amount } });
    var set = (reply && reply.followup) || {}; /* the server answers the promise only when it kept it; else it says why, and rings on its own next working day */
    return { kept: !!(reply && reply.promise), why: (reply && reply.promise_note) || '', day: set.due_day || promisedDay };
  } catch (failure) {
    if (failure.code !== 'BAD_OUTCOME') throw failure;
    var about = { no: bkBillNo(target.bill.bill_no, target.bill.against_ref, target.bill.due_date), amt: bkMoney(amount, target.currency) };
    await api('crmFollowAdd', { body: { party_id: target.party_id, what: txf('Said they will pay · {no} · {amt}', about), due_at: promisedDay, source: 'dues' } });
    return { kept: false, why: '', day: promisedDay };
  }
}
/** "Note it": checked, written once, and said as what it is */
async function bkRemindPromiseSave() {
  var target = REMIND.target;
  var input = document.getElementById('remind_promise_day');
  if (!target || !input || REMIND.busy) return;
  var promisedDay = input.value;
  var amount = bkMoneyRead('remind_promise_amt');
  var wrong = bkRemindPromiseWrong(amount, promisedDay);
  if (wrong) return bkRemindNote(esc(wrong));
  REMIND.busy = true;
  var written;
  try {
    written = await bkRemindPromiseWrite(target, amount, promisedDay);
  } catch (failure) {
    bkRemindNote(esc(bkRemindWhy(failure, tx('It could not be noted.'))));
    return;
  } finally {
    REMIND.busy = false;
  }
  var box = document.getElementById('remind_promise');
  var said = { amt: bkMoney(amount, target.currency), date: shopDay(promisedDay, 'full') };
  if (box) box.innerHTML = '<p class="sub" data-testid="remind_promised">' + esc(written.kept ? txf('Promise noted: {amt} on {date}.', said) : (written.why ? written.why + ' ' : '') + txf('Follow-up noted for {date}', { date: shopDay(written.day, 'full') })) + '</p>';
  bkRemindNote('');
  bkRemindHistory();
}
/** the line under the buttons */
function bkRemindNote(html) {
  var note = document.getElementById('remind_note');
  if (note) note.innerHTML = html;
}
/** what a failure says, else the fallback */
function bkRemindWhy(failure, fallback) {
  return (typeof errWhy === 'function' ? errWhy(failure) : failure.message) || fallback;
}
/** WhatsApp with the words, in the tab opened by the press; a blocked tab gets a link to press */
function bkRemindToWhatsApp(newTab, phone, words) {
  var link = cbWhatsAppLink(bkRemindDigits(phone), words);
  if (!newTab) return bkRemindNote(esc(tx('Recorded.')) + ' <a data-testid="remind_link" href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(tx('Open WhatsApp')) + '</a>');
  newTab.opener = null;
  newTab.location.href = link;
  bkRemindNote(esc(tx('Recorded. WhatsApp is open in a new tab: press send there.')));
}
/** the call, after its record */
function bkRemindToCall(phone) {
  location.href = 'tel:' + String(phone).replace(/\s+/g, '');
  bkRemindNote(esc(tx('Call recorded.')));
}
/** a press: the record first (the server's privacy gate answers there), then WhatsApp or the call; refused = nothing opens and the reason stands */
async function bkRemindSay(channel) {
  var target = REMIND.target;
  var box = document.getElementById('remind_words');
  if (!target || !box || REMIND.busy) return;
  REMIND.busy = true;
  var call = channel === 'call';
  var newTab = call ? null : window.open('', '_blank'); /* opened in the press itself, or the browser blocks it; filled once the record stands */
  var stop;
  try {
    stop = await bkRemindClear(target, call);
  } catch (failure) {
    stop = bkRemindWhy(failure, tx('It could not be recorded, so nothing was opened.'));
  } finally {
    REMIND.busy = false;
  }
  if (stop) {
    if (newTab) newTab.close();
    return bkRemindNote(esc(stop));
  }
  var words = box.value;
  REMIND.said = words;
  if (call) bkRemindToCall(target.phone);
  else bkRemindToWhatsApp(newTab, target.phone, words);
  REMIND.history = bkRemindHistory();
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
  /* where-used: out-of-scope the mount is bkDialogMount(4): the host screen's own code plus -U24, so it cannot be one literal */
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
  REMIND.history = bkRemindHistory();
}
