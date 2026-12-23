/* public/app/cap-leave.js — LEAVE for the person it belongs to: the doors, My leave and the ask form (PAY-SUITE S14; api routes/people-leave.js).
 * ID        EMP001
 * OWNER     cb-people
 * RISK      privacy (a person's leave: the api answers their own, and anyone's to the owner and the shop's bookkeeper only)
 * OWNS      the switch read (suite) · the doors (bar · wire · openDoor · openMine · openFromAddress) · My leave (mineView) · the ask form (askForm) · the words and rows both leave files draw (balancesHtml · requestHtml · load · press)
 * CALLED BY public/app/cap-employees.js (paintBar calls bar, the person sheet calls wire, mount opens #leave); public/app/cap-leave-decide.js draws with inPlace; loaded by public/employees.html after cap-pay-details.js
 * FLOW      bar ──▶ GET /api/entities/policy (payroll_suite on?) ──▶ press ──▶ GET /api/people/leave/requests ──▶ 200 the queue (cap-leave-decide.js) · 403 LEAVE_SEAT My leave · anything else the sentence and Try again
 * CARD      17-people-employees-hr-and-payroll/leave
 * Nothing is worked out here: the balance, what waits and what would be left are the api's figures, and who may decide is its `may`; lengths are written and read by CBShopTime.
 * ⭐ A LATE ANSWER IS DROPPED: every read paints only over its own waiting mark, so one person's leave never lands on another's sheet or reopens a closed one.
 * ⭐ THE QUEUE IS READ ON A PRESS, never on page load: the api logs whose requests were seen.
 */
(function (root) {
  'use strict';
  var EMPTY = String();
  var LEAVE = '/api/people/leave';
  var STATE_WORD = { pending: 'Waiting for an answer', approved: 'Approved', declined: 'Declined', withdrawn: 'Taken back', cancelled: 'Called off', taken: 'Taken' };
  var turn = 0; /* the number of the latest read; its waiting mark carries it */
  var suiteRead = null; /* the one policy read of the page; a failure is not remembered */

  function spoken(text) { return typeof root.tx === 'function' ? root.tx(text) : text; }
  function safe(text) { return root.esc(text); }
  function host() { return root.CBEmployees.inPlace; }
  function el(id) { return root.document.getElementById(id); }
  function decide() { return root.CBLeaveDecide; }

  /* ── what both files draw ── */
  function button(id, code, label, quiet) {
    return '<button data-cbsid="' + code + '" type="button" class="act' + (quiet ? ' quiet' : EMPTY) + '" id="' + id + '" data-testid="' + id + '">' + safe(spoken(label)) + '</button> ';
  }
  function titleHtml(name, what) {
    return '<h2 data-testid="leave-title">' + safe(name) + '</h2>' + (what ? '<div class="sub">' + safe(spoken(what)) + '</div>' : EMPTY);
  }
  function outHtml() { return '<div id="leave_out" class="emp-out" role="status" data-testid="leave-out"></div>'; }
  /** one labelled control in its own block, so the line that says it is missing stands under it */
  function field(id, label, html) { return '<p><label class="sub" for="' + id + '">' + safe(spoken(label)) + '</label>' + html + '</p>'; }
  function lengthWords(minutes) { return root.CBShopTime.lengthText(minutes); }
  function daysWords(request) {
    var first = root.CBShopTime.day(request.from_day), last = root.CBShopTime.day(request.to_day);
    return first === last ? first : first + ' – ' + last;
  }
  /** a type's name from the api's own list; its key when the list does not hold it */
  function labelOf(types, key) {
    var found = (types || []).filter(function (type) { return type.type_key === key; })[0];
    return found ? found.label : key;
  }
  /** one line per leave type in use: the balance large, what would be left when something waits; a type with no balance is only named */
  function balancesHtml(balances) {
    var lines = balances.filter(function (type) { return type.enabled || type.minutes; }).map(function (type) {
      var figure = type.tracks_balance ? '<b data-testid="leave-balance-' + safe(type.type_key) + '">' + safe(lengthWords(type.minutes)) + '</b>' : '<span>' + safe(spoken('Not counted')) + '</span>';
      var after = type.tracks_balance && type.pending_minutes ? '<span class="sub" data-testid="leave-after-' + safe(type.type_key) + '">' + safe(spoken('Left if approved: {time}').replace('{time}', lengthWords(type.after_pending))) + '</span>' : EMPTY;
      return '<div class="emp-count"><span class="sub">' + safe(type.label) + '</span><br>' + figure + (after ? '<br>' + after : EMPTY) + '</div>';
    });
    return '<div data-testid="leave-balances">' + lines.join(EMPTY) + '</div>';
  }
  /** one request as a row: days, type, length, its state in words and the note of a no; `act` is the button the caller may offer */
  function requestHtml(request, types, act) {
    var state = Object.hasOwn(STATE_WORD, request.state) ? STATE_WORD[request.state] : 'Not known';
    return '<div class="emp-duty-row" data-testid="leave-request" data-state="' + safe(request.state) + '"><b>' + safe(daysWords(request)) + '</b> · ' + safe(labelOf(types, request.type_key)) + ' · ' + safe(lengthWords(request.minutes)) +
      '<br><span class="sub" data-testid="leave-state">' + safe(spoken(state)) + (request.state === 'declined' && request.decision_note ? ': ' + safe(request.decision_note) : EMPTY) + '</span>' + (act ? '<br>' + act : EMPTY) + '</div>';
  }
  function requestsHtml(requests, types, actFor) {
    if (!requests.length) return '<p class="sub" data-testid="leave-none">' + safe(spoken('No leave asked for yet.')) + '</p>';
    return '<div data-testid="leave-requests">' + requests.map(function (request) { return requestHtml(request, types, actFor ? actFor(request) : EMPTY); }).join(EMPTY) + '</div>';
  }

  /* ── reading ── */
  /** every page of a leave list → the first page's answer with all its requests */
  function readAll(path) {
    var head = null, join = path.indexOf('?') === -1 ? '?' : '&';
    return root.CBList.every(function (page) {
      return host().call('GET', LEAVE + path + join + 'page=' + page + '&limit=200').then(function (answer) { head = head || answer; return answer; });
    }, 'requests').then(function (rows) { return Object.assign({}, head, { requests: rows }); });
  }
  var leaveOf = function (personId) { return readAll(personId ? '?person_id=' + encodeURIComponent(personId) : EMPTY); };
  function failureHtml(failure, testid) {
    return root.CBPayDetails.refusalHtml({ status: failure.status, message: failure.message, code: failure.code || 'LEAVE_FAILED' }, testid || 'leave-refusal');
  }
  /** a sheet that waits for a read and paints it only if it is still waiting for that read; `failed` may handle a refusal and answer true */
  function load(title, read, paint, failed) {
    var mine = String(++turn);
    var waiting = function () { var mark = el('leave_wait'); return !!mark && mark.getAttribute('data-turn') === mine; };
    host().sheet(title + '<div class="loadwrap" id="leave_wait" data-turn="' + mine + '"><span class="spin"></span> ' + safe(spoken('Loading')) + '</div>');
    return read().then(function (answer) { if (waiting()) paint(answer); }, function (failure) {
      if (!waiting() || (failed && failed(failure))) return;
      host().sheet(title + failureHtml(failure) + (failure.status === 409 ? EMPTY : button('leave_again', 'EMP001-B41', 'Try again')));
      if (el('leave_again')) el('leave_again').onclick = function () { load(title, read, paint, failed); };
    });
  }
  /** one press, one write (CBAction). `done` runs only while this form is still open; a refusal is painted in the form and handed to `refused` */
  function press(btn, write, done, options) {
    var form = el('leave_out');
    var open = function () { return !!form && form.isConnected; };
    return root.CBAction.run(btn, write, Object.assign({
      outcome: function (answer) { if (open()) done(answer); },
      onFail: function (words, failure) {
        if (!open()) return;
        form.innerHTML = failure.status ? failureHtml(failure) : '<p class="sub" role="alert" data-testid="leave-refusal">' + safe(words) + '</p>';
        if (options && options.refused) options.refused(failure);
      }
    }, (options && options.confirm) ? { confirm: options.confirm } : {}));
  }

  /* ── the switch and the doors ── */
  function suite() {
    suiteRead = suiteRead || host().call('GET', '/api/entities/policy').then(
      function (answer) { return !!answer.flags && answer.flags.payroll_suite === 'on'; },
      function () { suiteRead = null; return false; }
    );
    return suiteRead;
  }
  /** the People bar's Leave button, in its own place from the start; before the greyed owner buttons for a seat that may not add people */
  function bar(node) {
    if (!node || el('emp_leave_slot')) return;
    var staff = (host().E.may.add || {}).ok === false;
    node.insertAdjacentHTML(staff ? 'afterbegin' : 'beforeend', '<span class="emp-add" id="emp_leave_slot"></span>');
    suite().then(function (on) {
      var slot = el('emp_leave_slot');
      if (!on || !slot || el('emp_leave')) return;
      slot.innerHTML = host().actRow('emp_leave', '🌴', spoken('Leave'), { ok: true }, EMPTY, 'EMP001-B27');
      el('emp_leave').onclick = openDoor;
    });
  }
  /** the Leave row of a person's sheet: greyed with the api's own sentence for a seat that may not read others */
  function wire(person) {
    suite().then(function (on) {
      return on ? root.CBPayDetails.access() : null;
    }).then(function (answer) {
      var acts = root.document.querySelector('#emp_sheet .emp-acts');
      if (!answer || !acts || el('emp_leave_row') || !el('emp_out')) return;
      var may = answer.ok ? { ok: true } : { ok: false, why: spoken('Only the owner and your own bookkeeper can see that.') };
      acts.insertAdjacentHTML('beforeend', host().actRow('emp_leave_row', '🌴', spoken('Leave'), may, EMPTY, 'EMP001-B28'));
      if (answer.ok) el('emp_leave_row').onclick = function () { decide().openPersonLeave(person); };
    });
  }
  /** the waiting requests, then the type names (a seat that may not read the queue stops at the first) */
  function readQueue() {
    return readAll('/requests').then(function (queue) {
      return host().call('GET', LEAVE + '/types').then(function (answer) { return Object.assign(queue, { types: answer.types }); });
    });
  }
  /** the queue for those who may read it, else the person's own leave; any other answer is said, never guessed past */
  function openDoor() {
    return load(titleHtml(spoken('Leave')), readQueue, function (answer) { decide().queueView(answer); }, function (failure) {
      if (failure.status !== 403 || failure.code !== 'LEAVE_SEAT') return false;
      openMine();
      return true;
    });
  }

  /** employees.html#leave opens My leave by itself, for a link that is handed to a person */
  function openFromAddress() {
    if (root.location && root.location.hash === '#leave') suite().then(function (on) { if (on) openMine(); });
  }

  /* ── My leave ── */
  function openMine() {
    return load(titleHtml(spoken('My leave')), function () { return leaveOf(); }, mineView);
  }
  function mineView(answer) {
    host().sheet(titleHtml(spoken('My leave')) + balancesHtml(answer.balances) + outHtml() + '<p>' + button('leave_ask', 'EMP001-B29', 'Ask for leave') + '</p>' +
      requestsHtml(answer.requests, answer.balances, function (request) { return request.state === 'pending' ? takeBackHtml(request) : EMPTY; }));
    el('leave_ask').onclick = function () { askForm({ balances: answer.balances, back: openMine }); };
    root.document.querySelectorAll('#emp_sheet [data-take-back]').forEach(function (btn) {
      var request = answer.requests.filter(function (item) { return item.id === btn.getAttribute('data-take-back'); })[0];
      btn.onclick = function () { takeBack(btn, request); };
    });
  }
  function takeBackHtml(request) {
    return '<button data-cbsid="EMP001-B30" type="button" class="act quiet" data-testid="leave-take-back" data-take-back="' + safe(request.id) + '">' + safe(spoken('Take back')) + '</button>';
  }
  function takeBack(btn, request) {
    var question = { title: spoken('Take back this request?'), body: safe(daysWords(request) + ' · ' + lengthWords(request.minutes)), yes: spoken('Take back'), danger: false };
    press(btn, function () { return host().call('POST', LEAVE + '/withdraw', { request_id: request.id }); }, openMine, { confirm: question, refused: again(openMine) });
  }
  /** a request someone else has dealt with meanwhile: the sentence is shown, and one press reads the list again */
  function again(reopen) {
    return function (failure) {
      if (failure.code !== 'LEAVE_ALREADY_DECIDED' && failure.status) return;
      el('leave_out').insertAdjacentHTML('beforeend', button('leave_reread', 'EMP001-B42', 'Show the latest', true));
      el('leave_reread').onclick = reopen;
    };
  }

  /* ── ask for leave: `asking` = { balances, back, person? } (person: the owner or bookkeeper asks for them) ── */
  function lengthBoxes(hours, minutes, codes) {
    return field(hours, 'Hours', '<input data-cbsid="' + codes[0] + '" id="' + hours + '" class="inp" inputmode="numeric" autocomplete="off" data-testid="' + hours + '">') +
      field(minutes, 'Minutes', '<input data-cbsid="' + codes[1] + '" id="' + minutes + '" class="inp" inputmode="numeric" autocomplete="off" data-testid="' + minutes + '">');
  }
  function typeBox(id, code, types) {
    return '<select data-cbsid="' + code + '" id="' + id + '" class="inp" data-testid="' + id + '">' + types.map(function (type) { return '<option value="' + safe(type.type_key) + '">' + safe(type.label) + '</option>'; }).join(EMPTY) + '</select>';
  }
  /** a day; a first value goes in the markup, because the date box reads it once when it takes the input over */
  function dayBox(id, code, day) { return '<input data-cbsid="' + code + '" id="' + id + '" class="inp" type="date" data-cbdate required data-required-msg="' + safe(spoken('Pick the day.')) + '" data-testid="' + id + '" value="' + safe(day || EMPTY) + '">'; }
  function noteBox(id, code) { return '<input data-cbsid="' + code + '" id="' + id + '" class="inp" maxlength="200" required data-required-msg="' + safe(spoken('Say why, in a few words.')) + '" data-testid="' + id + '">'; }
  function saveHtml(id, code, label) { return '<button data-cbsid="' + code + '" type="button" class="act" id="' + id + '" data-sheet-save data-testid="' + id + '">' + safe(spoken(label)) + '</button> '; }
  function askForm(asking) {
    var types = asking.balances.filter(function (type) { return type.enabled; });
    host().sheet(titleHtml(asking.person ? asking.person.name : spoken('My leave'), 'Ask for leave') + '<div data-testid="leave-form">' + field('leave_type', 'Which leave?', typeBox('leave_type', 'EMP001-S05', types)) +
      field('leave_from', 'First day', dayBox('leave_from', 'EMP001-I21')) + field('leave_to', 'Last day', dayBox('leave_to', 'EMP001-I22')) +
      '<p class="sub">' + safe(spoken('Working hours off, in all')) + '</p>' + lengthBoxes('leave_hours', 'leave_minutes', ['EMP001-I23', 'EMP001-I24']) + '</div>' + outHtml() +
      '<p>' + saveHtml('leave_send', 'EMP001-B31', 'Send request') + button('leave_back', 'EMP001-B32', 'Back', true) + '</p>');
    var follows = true; /* the last day follows the first until it is changed */
    el('leave_to').onchange = function () { follows = false; };
    el('leave_from').onchange = function () { if (follows) el('leave_to').value = el('leave_from').value; };
    el('leave_back').onclick = asking.back;
    el('leave_send').onclick = function () { send(asking); };
  }
  function refuseForm(words) { el('leave_out').innerHTML = '<p class="sub" role="alert" data-testid="leave-refusal">' + safe(words) + '</p>'; }
  function send(asking) {
    var length = root.CBShopTime.lengthOf(el('leave_hours').value, el('leave_minutes').value);
    if (length.refuse) return refuseForm(length.refuse);
    var body = { type_key: el('leave_type').value, from_day: el('leave_from').value, to_day: el('leave_to').value, minutes: length.minutes };
    if (asking.person) body.person_id = asking.person.id;
    press(el('leave_send'), function () { return host().call('POST', LEAVE + '/request', body); }, asking.back, { refused: again(asking.back) }); /* no answer at all: look before asking twice */
  }

  root.CBLeave = { bar: bar, wire: wire, openDoor: openDoor, openMine: openMine, openFromAddress: openFromAddress, inPlace: { LEAVE: LEAVE, spoken: spoken, safe: safe, host: host, el: el, button: button, titleHtml: titleHtml, outHtml: outHtml, field: field, lengthWords: lengthWords, daysWords: daysWords, labelOf: labelOf, balancesHtml: balancesHtml, requestHtml: requestHtml, requestsHtml: requestsHtml, leaveOf: leaveOf, load: load, press: press, again: again, lengthBoxes: lengthBoxes, typeBox: typeBox, dayBox: dayBox, noteBox: noteBox, saveHtml: saveHtml, askForm: askForm, refuseForm: refuseForm } }; /* inPlace: the parts cap-leave-decide.js draws with */
})(typeof window !== 'undefined' ? window : globalThis);
