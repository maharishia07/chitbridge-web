/**
 * add-client.js — CBAddClient: THE ONE "Add a client" sheet of an accountant firm (NET-131). Any page opens it with CBAddClient.open().
 *
 * ID        NET008
 * OWNER     cb-network
 * RISK      personal-data
 * OWNS      the sheet: the client's ChitBridge name, what the firm asks for, whether it needs costs, Ask; after it, the wait with Take it back; the sign-up address for a client not here yet · MAY (the three choices in words)
 * CALLED BY the Network page's "Add a client" button · books-grant-asks.js openAsk('firm') (the firm Home's link, the Requests view) · books-grant-asks.js (MAY)
 * FLOW      open() → POST /api/network/connections { childHandle, type:'agency', access:{may, costs} } → "Waiting for an answer" → Take it back → POST …/:id/decline
 * CARD      04-network/connections-and-invitations
 *
 * Nothing is chosen for the firm. Before the yes it sees the name it typed and nothing else (the server's answer).
 *   CBAddClient.open({ call?, sheet?, closeSheet?, onSent? }) · a page without its own gives nothing: the sheet and the call are made here
 *
 * REUSE     CBAction.run (busy, outcome) · the page's sheet and call() when given · the app's dialog.sheet (sheet-dialog.js keyboard rules) · CBApiBase
 */
(function (root) {
  'use strict';
  var ASK_MAY = { post: 'I post for them', prepare: 'I prepare, the owner approves', look: 'I only look' };
  var SIGN_UP = '/settings.html#/new'; /* the register door the sign-in window uses */
  /** refusals this sheet says in its own words; any other keeps the server's */
  var WORDS = {
    CHILD_NOT_FOUND: 'We do not know this name. Ask your client to sign up first.',
    ASK_COOLING_OFF: 'They said no a short while ago. Ask again later.',
    FIRM_DIRECTION: 'You are already connected the other way round. Nothing was sent.',
    OWNER_ONLY: 'Only the owner sends requests. Ask your owner.'
  };
  /** this sheet's own sentence for a refusal, else the one the Requests view says for it (one home for each) */
  function saidOf(code) {
    return WORDS[code] || ((root.CBBooksGrantAsks || {}).WORDS || {})[code];
  }
  var CONNECTED = 'You are connected already. Ask them to give you access under Who can see my books.';
  var page = {};

  function words(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function $(id) {
    return root.document.getElementById(id);
  }
  function refusal(failure) {
    if (failure && failure.code === 'EXISTS') failure.message = words(/connected/i.test(failure.message || '') ? CONNECTED : 'Already asked. Waiting for an answer.');
    else if (failure && saidOf(failure.code)) failure.message = words(saidOf(failure.code));
    return failure;
  }
  /** this page's signed-in call, for a page that hands none over */
  function ownCall(method, path, body) {
    var session = root.cbStoreRead('cb_sess', {}, { json: true, where: 'add-client:sess' }) || {};
    var base = root.CBApiBase ? root.CBApiBase.get() : root.CB_API || '';
    return root.fetch(base + path, { method: method, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.token }, body: body ? JSON.stringify(body) : undefined }).then(function (reply) {
      return reply.json().catch(function (failure) { if (root.cbQuiet) root.cbQuiet('add-client:json', failure); return {}; }).then(function (answer) {
        if (!reply.ok) throw root.cbRefusalError ? root.cbRefusalError(reply, answer) : Object.assign(new Error(answer.message || 'API ' + reply.status), { status: reply.status, code: answer.code });
        return answer;
      });
    });
  }
  function call(method, path, body) {
    return (page.call || ownCall)(method, path, body).catch(function (failure) { throw refusal(failure); });
  }

  /* ── the sheet: the page's own, else one made here ── */
  function ownSheet() {
    var node = $('ac_sheet');
    if (node) return node;
    node = root.document.createElement('dialog');
    node.id = 'ac_sheet';
    node.className = 'sheet';
    node.setAttribute('data-pop', 'POP228');
    node.setAttribute('data-testid', 'ac-sheet');
    root.document.body.appendChild(node);
    return node;
  }
  function show(html) {
    if (page.sheet) return page.sheet(html);
    var node = ownSheet();
    node.innerHTML = html;
    if (!node.open) node.showModal();
  }
  function close() {
    if (page.closeSheet) return page.closeSheet();
    var node = ownSheet();
    node.close();
    node.innerHTML = '';
  }

  function choice(value) {
    return '<label class="bg-tick"><input data-cbsid="NET008-I02" type="radio" name="ac_costs" value="' + value + '" data-testid="ac-costs-' + value + '"> ' + root.esc(words(value === 'yes' ? 'Yes' : 'No')) + '</label>';
  }
  function form() {
    var address = root.location.origin + SIGN_UP;
    return '<h2>' + root.esc(words('Add a client')) + '</h2><div class="bg-form" data-testid="ac-form">' +
      '<label class="sub" for="ac_name">' + root.esc(words("The client's ChitBridge name")) + '</label><input data-cbsid="NET008-I01" id="ac_name" class="inp" maxlength="80" autocomplete="off" data-testid="ac-name">' +
      '<label class="sub" for="ac_may">' + root.esc(words('What you ask for')) + '</label><select data-cbsid="NET008-S01" id="ac_may" class="inp" data-testid="ac-may"><option value="">' + root.esc(words('Choose')) + '</option>' +
      Object.keys(ASK_MAY).map(function (k) { return '<option value="' + k + '">' + root.esc(words(ASK_MAY[k])) + '</option>'; }).join('') + '</select>' +
      '<div class="bg-consent" role="group" aria-labelledby="ac_costs_q" data-testid="ac-costs"><b id="ac_costs_q">' + root.esc(words('Do you need to see their costs and margins?')) + '</b>' + choice('yes') + choice('no') + '</div>' +
      '<div class="nw-out" id="ac_out" data-testid="ac-out" role="status"></div>' +
      '<div class="nw-acts"><button data-cbsid="NET008-B01" type="button" class="act" id="ac_ask" data-testid="ac-ask">' + root.esc(words('Ask')) + '</button>' +
      '<button data-cbsid="NET008-B02" type="button" class="act quiet" id="ac_cancel" data-testid="ac-cancel">' + root.esc(words('Cancel')) + '</button></div>' +
      '<div class="sub" data-testid="ac-new">' + root.esc(words('Not here yet? Ask them to sign up first.')) + '</div>' +
      '<div class="nw-acts"><input data-cbsid="NET008-I03" id="ac_link" class="inp" readonly value="' + root.esc(address) + '" aria-label="' + root.esc(words('Sign-up address')) + '" data-testid="ac-link">' +
      '<button data-cbsid="NET008-B03" type="button" class="act quiet" id="ac_copy" data-testid="ac-copy">' + root.esc(words('Copy')) + '</button></div></div>';
  }
  function sayError(text) {
    $('ac_out').textContent = text;
    $('ac_out').setAttribute('data-tone', 'error');
  }
  /** what the form says: the name, the choice and the costs answer; a missing one is said, nothing is sent */
  function filled() {
    var name = $('ac_name').value.trim();
    var may = $('ac_may').value;
    var costs = root.document.querySelector('input[name="ac_costs"]:checked');
    if (!name) return sayError(words("Type the client's ChitBridge name."));
    if (!may) return sayError(words('Say what you ask for.'));
    if (!costs) return sayError(words('Say whether you need to see their costs and margins.'));
    return { childHandle: name, type: 'agency', access: { may: may, costs: costs.value === 'yes' } };
  }
  function sendAsk() {
    $('ac_out').textContent = '';
    var body = filled();
    if (!body) return;
    root.CBAction.run($('ac_ask'), function () { return call('POST', '/api/network/connections', body); }, {
      key: 'ac-ask',
      failed: words("Couldn't send the request"),
      out: 'ac_out',
      outcome: function (edge) { waiting(body.childHandle, edge && edge.id); told(); }
    });
  }
  /** the lists and the bell read again */
  function told() {
    if (page.onSent) page.onSent();
    if (root.CBBell && root.CBBell.refreshAll) root.CBBell.refreshAll();
  }
  function waiting(name, edgeId) {
    show('<h2>' + root.esc(name) + '</h2><div class="bg-form" data-testid="ac-waiting"><div>' + root.esc(words('Waiting for an answer')) + '</div>' +
      '<div class="sub">' + root.esc(words('You see none of its books before the yes.')) + '</div>' +
      '<div class="nw-out" id="ac_out" data-testid="ac-out" role="status"></div>' +
      '<div class="nw-acts"><button data-cbsid="NET008-B04" type="button" class="act" id="ac_done" data-testid="ac-done">' + root.esc(words('Done')) + '</button>' +
      '<button data-cbsid="NET008-B05" type="button" class="act quiet" id="ac_back" data-testid="ac-take-back">' + root.esc(words('Take it back')) + '</button></div></div>');
    $('ac_done').onclick = close;
    $('ac_back').onclick = function () {
      root.CBAction.run($('ac_back'), function () { return call('POST', '/api/network/connections/' + encodeURIComponent(edgeId) + '/decline', {}); }, {
        key: 'ac-back',
        failed: words("Couldn't take it back"),
        done: words('Taken back.'),
        out: 'ac_out',
        outcome: function () { close(); told(); }
      });
    };
  }
  function copy() {
    var box = $('ac_link');
    box.select();
    var said = function () { $('ac_out').textContent = words('Copied.'); $('ac_out').setAttribute('data-tone', 'ok'); };
    var byHand = function () { sayError(words('Select the address and copy it.')); };
    if (!root.navigator.clipboard) return byHand();
    root.navigator.clipboard.writeText(box.value).then(said, byHand);
  }
  /** open(o) → the sheet; o.call, o.sheet, o.closeSheet are the page's own where it has them; o.onSent runs after an ask or a take-back */
  function open(o) {
    /* unsaved-popup-in: public/app/add-client.js::show (a native dialog.sheet: what was typed or chosen here asks through sheet-dialog.js on Esc, the dimmed area, Back and reload; an untouched sheet just closes) */
    page = o || {};
    show(form());
    $('ac_ask').onclick = sendAsk;
    $('ac_cancel').onclick = close;
    $('ac_copy').onclick = copy;
    $('ac_name').onkeydown = function (e) { if (e.key === 'Enter') sendAsk(); };
    $('ac_name').focus();
  }
  root.CBAddClient = { open: open, MAY: ASK_MAY, OWNER_ONLY: WORDS.OWNER_ONLY };
})(typeof window !== 'undefined' ? window : globalThis);
