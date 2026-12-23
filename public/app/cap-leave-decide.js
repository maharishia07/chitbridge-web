/* public/app/cap-leave-decide.js — LEAVE for the one who decides: the queue, one request with the balance beside it, a person's leave, and time added or taken off (PAY-SUITE S14).
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy (other people's leave: the api answers the owner and the shop's bookkeeper, and only the owner's decision counts)
 * OWNS      queueView · oneView (approve · decline) · openPersonLeave (cancel · ask for them) · adjustForm
 * CALLED BY public/app/cap-leave.js (openDoor hands over the queue, wire opens a person); loaded by public/employees.html after it
 * FLOW      queue ──▶ a request ──▶ GET /api/people/leave?person_id ──▶ balance and `may.decide` ──▶ Approve (asked first; below zero only on a second press) or Decline (a note) ──▶ what the api answered
 * CARD      17-people-employees-hr-and-payroll/leave
 * ⭐ WHO MAY DECIDE IS THE API'S ANSWER (`may.decide` with its sentence): a seat is never worked out here, and the api refuses on its own.
 * ⭐ ONE REFERENCE PER OPENED FORM: a change sent twice is saved once; a reference is never renewed by itself, because the first send may have been saved.
 */
(function (root) {
  'use strict';
  var EMPTY = String();
  var shared = root.CBLeave.inPlace;
  var spoken = shared.spoken, safe = shared.safe, el = shared.el, button = shared.button;

  function post(path, body) { return shared.host().call('POST', shared.LEAVE + path, body); }
  /** buttons side by side: live, or greyed together in the page's own way (.emp-act.no) */
  function choiceHtml(may, buttons) { return '<div class="emp-act' + (may.ok ? EMPTY : ' no') + '">' + buttons + '</div>'; }
  /** a button that is open, or disabled; the api's sentence stands above it (whyHtml) */
  function mayButton(id, code, label, may, quiet) {
    if (may.ok) return button(id, code, label, quiet);
    return '<button data-cbsid="' + code + '" type="button" class="act quiet" id="' + id + '" data-testid="' + id + '" disabled aria-disabled="true">' + safe(spoken(label)) + '</button> ';
  }
  function whyHtml(may) { return may.ok ? EMPTY : '<p class="sub" data-testid="leave-why">' + safe(may.why) + '</p>'; }
  /** what a request is, in one line, for a question or a title */
  function inWords(request, types) { return shared.daysWords(request) + ' · ' + shared.labelOf(types, request.type_key) + ' · ' + shared.lengthWords(request.minutes); }

  /* ── the queue ── */
  function queueView(answer) {
    var rows = answer.requests.map(function (request) {
      return '<div class="emp-duty-row" data-testid="leave-waiting"><b>' + safe(request.person_name) + '</b><br><span class="sub">' + safe(inWords(request, answer.types)) + '</span><br>' +
        '<button data-cbsid="EMP001-B50" type="button" class="act quiet" data-testid="leave-open" data-open="' + safe(request.id) + '">' + safe(spoken('Open')) + '</button></div>';
    });
    var body = rows.length ? '<div data-testid="leave-queue">' + rows.join(EMPTY) + '</div>' : '<p class="sub" data-testid="leave-queue-empty">' + safe(spoken('Nobody is waiting for an answer.')) + '</p>';
    shared.host().sheet(shared.titleHtml(spoken('Leave'), 'Waiting for an answer') + '<div id="leave_mine_slot"></div>' + body);
    root.document.querySelectorAll('#emp_sheet [data-open]').forEach(function (btn) {
      var request = answer.requests.filter(function (item) { return item.id === btn.getAttribute('data-open'); })[0];
      btn.onclick = function () { openOne(request, answer.types); };
    });
    offerMine();
  }
  /** My leave beside the queue, for a reader who also has a staff record (the owner has none: the api answers 404) */
  function offerMine() {
    var slot = el('leave_mine_slot');
    shared.host().call('GET', shared.LEAVE + '?limit=1').then(function () {
      if (!slot || !slot.isConnected) return;
      slot.innerHTML = button('leave_mine', 'EMP001-B60', 'My leave', true);
      el('leave_mine').onclick = root.CBLeave.openMine;
    }, function () { /* no leave of their own to show: the queue stands alone */ });
  }

  /* ── one request ── */
  function openOne(request, types) {
    return shared.load(shared.titleHtml(request.person_name, 'Leave'), function () { return shared.leaveOf(request.person_id); }, function (answer) { oneView(request, types, answer); });
  }
  function oneView(request, types, answer) {
    var mayDecide = answer.may.decide;
    var reopen = function () { openOne(request, types); };
    shared.host().sheet(shared.titleHtml(request.person_name, 'Leave') + '<p data-testid="leave-asked"><b>' + safe(inWords(request, types)) + '</b></p>' + shared.balancesHtml(answer.balances) + shared.outHtml() + whyHtml(mayDecide) +
      '<div id="leave_choice">' + choiceHtml(mayDecide, mayButton('leave_yes', 'EMP001-B51', 'Approve', mayDecide) + mayButton('leave_no', 'EMP001-B52', 'Decline', mayDecide, true)) + button('leave_back', 'EMP001-B49', 'Back', true) + '</div>');
    el('leave_back').onclick = root.CBLeave.openDoor;
    if (!mayDecide.ok) return;
    el('leave_yes').onclick = function () {
      var question = { title: spoken('Approve this leave?'), body: safe(request.person_name + ' · ' + inWords(request, types)), yes: spoken('Approve'), danger: false };
      approve(el('leave_yes'), request, false, { confirm: question, refused: function (failure) { offerAnyway(failure, request); shared.again(reopen)(failure); } });
    };
    el('leave_no').onclick = function () { declineForm(request); };
  }
  function approve(btn, request, acceptShort, options) {
    var body = { request_id: request.id };
    if (acceptShort) body.accept_short = true;
    shared.press(btn, function () { return post('/approve', body); }, function (answer) { decided(request, 'Approved.', answer); }, options);
  }
  /** not enough leave left: the api's sentence stands, and a yes to it is a press of its own */
  function offerAnyway(failure, request) {
    if (failure.code !== 'LEAVE_BALANCE_SHORT') return;
    el('leave_out').insertAdjacentHTML('beforeend', button('leave_anyway', 'EMP001-B54', 'Approve anyway'));
    el('leave_anyway').onclick = function () { approve(el('leave_anyway'), request, true); };
  }
  function declineForm(request) {
    el('leave_choice').innerHTML = shared.field('leave_note', 'Why not? They will read this.', shared.noteBox('leave_note', 'EMP001-I34')) +
      shared.saveHtml('leave_decline', 'EMP001-B53', 'Decline') + button('leave_back', 'EMP001-B49', 'Back', true);
    el('leave_back').onclick = root.CBLeave.openDoor;
    el('leave_note').focus();
    el('leave_decline').onclick = function () {
      var note = el('leave_note').value.trim();
      shared.press(el('leave_decline'), function () { return post('/decline', { request_id: request.id, note: note }); }, function (answer) { decided(request, 'Declined.', answer); }, { refused: shared.again(root.CBLeave.openDoor) });
    };
  }
  /** the jobs a person holds, said only when there are any: approving moves none */
  function jobsWords(count) {
    if (!count) return EMPTY;
    return count === 1 ? spoken('1 open job stays with them.') : spoken('{n} open jobs stay with them.').replace('{n}', count);
  }
  function decided(request, word, answer) {
    var left = typeof answer.balance_minutes === 'number' ? '<p data-testid="leave-left">' + safe(spoken('Leave left: {time}').replace('{time}', shared.lengthWords(answer.balance_minutes))) + '</p>' : EMPTY;
    var jobs = jobsWords(answer.open_jobs);
    shared.host().sheet(shared.titleHtml(request.person_name, 'Leave') + '<p role="status" data-testid="leave-done"><b>' + safe(spoken(word)) + '</b></p>' + left + (jobs ? '<p class="sub" data-testid="leave-jobs">' + safe(jobs) + '</p>' : EMPTY) +
      '<p>' + button('leave_back', 'EMP001-B49', 'Back', true) + '</p>');
    el('leave_back').onclick = root.CBLeave.openDoor;
  }

  /* ── one person's leave, from their sheet ── */
  function openPersonLeave(person, said) {
    return shared.load(shared.titleHtml(person.name, 'Leave'), function () { return shared.leaveOf(person.id); }, function (answer) { personView(person, answer, said); });
  }
  function personView(person, answer, said) {
    var mayDecide = answer.may.decide;
    var reopen = function () { openPersonLeave(person); };
    shared.host().sheet(shared.titleHtml(person.name, 'Leave') + shared.balancesHtml(answer.balances) + shared.outHtml() + whyHtml(mayDecide) + choiceHtml(mayDecide, mayButton('leave_adjust', 'EMP001-B56', 'Add or take off time', mayDecide, true)) +
      '<p>' + button('leave_ask', 'EMP001-B46', 'Ask for leave') + button('leave_back', 'EMP001-B49', 'Back', true) + '</p>' +
      shared.requestsHtml(answer.requests, answer.balances, function (request) { return mayDecide.ok && (request.state === 'approved' || request.state === 'taken') ? cancelHtml(request) : EMPTY; }));
    if (said) shared.refuseForm(said);
    el('leave_back').onclick = function () { shared.host().openPerson(person.id); };
    el('leave_ask').onclick = function () { root.CBLeave.inPlace.askForm({ balances: answer.balances, person: person, back: reopen }); };
    if (mayDecide.ok) el('leave_adjust').onclick = function () { adjustForm(person, answer.balances); };
    root.document.querySelectorAll('#emp_sheet [data-cancel]').forEach(function (btn) {
      var request = answer.requests.filter(function (item) { return item.id === btn.getAttribute('data-cancel'); })[0];
      btn.onclick = function () {
        var question = { title: spoken('Call off this leave?'), body: safe(inWords(request, answer.balances)) + '<br>' + safe(spoken('All its time goes back. Ask again for any days already taken.')), yes: spoken('Call off') };
        shared.press(btn, function () { return post('/cancel', { request_id: request.id }); }, reopen, { confirm: question, refused: shared.again(reopen) });
      };
    });
  }
  function cancelHtml(request) {
    return '<button data-cbsid="EMP001-B55" type="button" class="act quiet" data-testid="leave-cancel" data-cancel="' + safe(request.id) + '">' + safe(spoken('Call off leave')) + '</button>';
  }

  /* ── time added or taken off ── */
  function adjustForm(person, balances) {
    var ref = 'web-' + root.crypto.randomUUID();
    var today = root.CBShopTime.today();
    var tracked = balances.filter(function (type) { return type.tracks_balance; });
    shared.host().sheet(shared.titleHtml(person.name, 'Add or take off time') + shared.balancesHtml(tracked) + '<div data-testid="leave-adjust-form">' + shared.field('adjust_type', 'Which leave?', shared.typeBox('adjust_type', 'EMP001-S09', tracked)) +
      shared.field('adjust_way', 'Add or take off?', '<select data-cbsid="EMP001-S10" id="adjust_way" class="inp" data-testid="adjust_way"><option value="add">' + safe(spoken('Add time')) + '</option><option value="off">' + safe(spoken('Take off time')) + '</option></select>') +
      shared.lengthBoxes('adjust_hours', 'adjust_minutes', ['EMP001-I35', 'EMP001-I36']) + shared.field('adjust_day', 'Counts from', shared.dayBox('adjust_day', 'EMP001-I37', today)) + '<p class="sub" id="adjust_later" data-testid="adjust_later"></p>' +
      shared.field('adjust_note', 'Why?', shared.noteBox('adjust_note', 'EMP001-I38')) + '</div>' + shared.outHtml() +
      '<p>' + shared.saveHtml('adjust_save', 'EMP001-B57', 'Save') + button('leave_back', 'EMP001-B49', 'Back', true) + '</p>');
    el('adjust_day').onchange = function () {
      var day = el('adjust_day').value;
      el('adjust_later').textContent = day > today ? spoken('The balance changes on that day, not now.') : EMPTY;
    };
    el('leave_back').onclick = function () { openPersonLeave(person); };
    el('adjust_save').onclick = function () { saveAdjust(person, ref); };
  }
  function saveAdjust(person, ref) {
    var length = root.CBShopTime.lengthOf(el('adjust_hours').value, el('adjust_minutes').value);
    if (length.refuse) return shared.refuseForm(length.refuse);
    var body = { person_id: person.id, type_key: el('adjust_type').value, minutes: el('adjust_way').value === 'off' ? -length.minutes : length.minutes, effective_on: el('adjust_day').value, note: el('adjust_note').value.trim(), client_ref: ref };
    shared.press(el('adjust_save'), function () { return post('/adjust', body); }, function () { openPersonLeave(person); }, { refused: function (failure) {
      if (failure.code === 'LEAVE_ADJUST_REPEAT' || failure.code === 'LEAVE_REF_USED') openPersonLeave(person, failure.message); /* already saved, or the first send was: show the balance as it is now */
    } });
  }

  root.CBLeaveDecide = { queueView: queueView, openPersonLeave: openPersonLeave };
})(typeof window !== 'undefined' ? window : globalThis);
