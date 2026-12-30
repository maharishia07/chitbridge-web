/* cap-crm-add.js — the ONE add-a-party sheet (CBPartyAdd): one field, the network and your parties looked at first, a phone, e-mail and one optional tax number (CRM-265: the pack's word, saved as tax_ids through the edit route), the role, the add.
* OWNS      CBPartyAdd.open(opts) · the sheet's search ("Already your party" is the server's search) · the add through the one party door (custAdd / supAdd) · the contact the door did not take
 *           (the e-mail; a supplier's phone) written through the party's own edit route · matches (a typed phone finds the party that holds it however it was spaced).
 * CALLED BY cap-crm.js (crmAddOpen: crm.html's Add party) · cap-bank-sheet.js (a Bank line's "Add as supplier / customer": the same sheet, prefilled with the line's name and kind).
 *           crm.html loads it after cap-crm.js; accounts.html loads it with the Bank group. It reads only the page's api, ui.dialog, tx, esc and toast.
 * FLOW      open({ q, role, ... }) → search (server) → Add → api(custAdd | supAdd) → contact rest → closeModal → toast → opts.onAdded({ made, id, role, name }).
 *           opts: onPick({ id, name, role }) (a host that takes a party that already exists: each "Already your party" row then has Use this party) · q (the name) · role customer|supplier|both · roles (the choices offered; default all three) · rows() the page's loaded parties to match meanwhile · normalize(list) · chips(item) ·
 *           icon(name) · onOpen(item) (a result's Open; none = the row is only shown) · onAdded(result) · onCancel() · found:false skips the network look (a Bank line is a name, not a handle).
 * CARD      11-crm-and-marketing/crm-parties
 * ID        CRM001
 * OWNER     cb-crm
 * RISK      plain
 * ⚠️ One form for a party: a second one (a Bank line's own name + kind box) was the W-26 finding; the Bank asks for THIS sheet and keeps only the line's prefill.
 */
(function (root) {
  'use strict';
  var STATE = { role: 'customer', q: '', busy: false, found: null, mine: null, opts: {} };
  var timer = null;
  var TAX_KIND_SHAPE = /^[A-Z]{3,5}$/; /* a pack's tax-id kind is a short upper-case word the party route stores as a scheme; the neutral "Tax number" is not */
  function catalogueText(text) {
    return typeof tx === 'function' ? tx(text) : text;
  }
  function sayWith(text, values) {
    return typeof txf === 'function' ? txf(text, values) : String(text).replace(/\{(\w+)\}/g, function (all, name) { return values[name]; });
  }
  /** the text of one of the sheet's own fields, trimmed ('' when the field is not open) */
  function field(id) {
    var node = document.getElementById(id);
    return node ? String(node.value || '').trim() : '';
  }
  /** is the typed e-mail empty (optional) or shaped like an address; the server judges it again */
  function emailOk(email) {
    return !email || /^\S+@\S+\.\S+$/.test(email);
  }
  /** A-F-33: a typed phone finds the party that holds it however it was spaced ("+61 412 345 678" = "+61412345678"); other text matches as before */
  function matches(item, lowered) {
    var words = [item.display_name, item.nickname, item.party_no, item.user_id, item.phone, item.email].join(' ').toLowerCase();
    return words.indexOf(lowered) >= 0 || phoneMatches(item.phone, lowered);
  }
  /** a typed run of 7 or more digits (no letters) is a phone: it finds the number however it was spaced */
  function phoneMatches(phone, lowered) {
    var digits = lowered.replace(/[^0-9]/g, '');
    if (digits.length < 7 || /[a-z@]/.test(lowered)) return false;
    return String(phone || '').replace(/[^0-9]/g, '').indexOf(digits) >= 0;
  }
  /** CRM-260: the contact the add door did not take (the e-mail; a supplier's phone), written once through the party's own edit route */
  async function contactRest(first, made, contact) {
    var rest = restOf(first, contact);
    if (!Object.keys(rest).length) return;
    await api(first === 'supplier' ? 'supPatch' : 'custGroup', { params: { id: await listIdOf(first, made) }, body: rest });
    await taxOnOtherList(contact);
  }
  /** the list row a party's edit route is addressed by: the door's answer when it carries one, else the party's own record (a supplier add answers the party id only) */
  async function listIdOf(side, made) {
    var held = made.customer_list_id || made.supplier_list_id;
    if (held) return held;
    var record = await api('crmParty', { params: { id: idOf(made) } });
    return ((record && record[side]) || {}).list_id;
  }
  /** the fields the add door did not take: the e-mail, a supplier's phone, the tax number */
  function restOf(first, contact) {
    var rest = {};
    if (contact.email) rest.email = contact.email;
    if (contact.phone && first === 'supplier') rest.phone = contact.phone;
    if (contact.tax) rest.tax_ids = [contact.tax];
    return rest;
  }
  /** a party added as both carries its tax number on the supplier list too (the second add's answer) */
  async function taxOnOtherList(contact) {
    var other = STATE.second && STATE.second.supplier;
    if (contact.tax && other) await api('supPatch', { params: { id: await listIdOf('supplier', other) }, body: { tax_ids: [contact.tax] } });
  }
  /** CRM-265: the pack's tax-id word when the server stores it (a kind such as ABN or TRN), else '' (no pack, or a country whose number has no stored kind yet: the box is not drawn) */
  function taxWord() {
    var word = typeof taxIdWord === 'function' ? taxIdWord() : '';
    return TAX_KIND_SHAPE.test(word) ? word : '';
  }
  /** the phone, e-mail and tax number typed in the sheet: none for a party found on the network (it keeps its own) */
  function contactOf(kind) {
    if (kind === 'found') return { phone: '', email: '', tax: null };
    var typed = field('crm_addtax');
    return { phone: field('crm_addphone'), email: field('crm_addemail'), tax: typed && taxWord() ? { scheme: taxWord(), value: typed } : null };
  }
  /** the refusal of the tax number, in the sheet under its box (the server's sentence); '' clears it */
  function taxWhy(text) {
    var box = document.getElementById('crm_addtaxwhy');
    if (box) box.textContent = text || '';
  }
  /** the toast's first words for the role that was added */
  function doneWords(role) {
    return role === 'both' ? 'Customer and supplier added' : role === 'supplier' ? 'Supplier added' : 'Customer added';
  }
  /** the id of the party an add door answered with, whichever shape that door uses; null when it sent none */
  function idOf(made) {
    return (root.CBPartyId || require('./party-id.js')).of(made); /* the one reading (party-id.js) */
  }
  /** the body of one add call: a party found on the network by its handle, or a local one by name (and phone, for a customer) */
  function bodyOf(kind, role, byHandle, name, phone) {
    if (kind === 'found') return role === 'supplier' ? { supplier_bridge_id: byHandle.bridge_id } : { handle: byHandle.user_id };
    return role === 'customer' && phone ? { name: name, phone: phone } : { name: name };
  }
  /** after the add: the contact the door did not take, the sheet closed, the toast, then the host's own next step (crm.html opens the record; the Bank matches the line) */
  async function done(made, role, first, contact) {
    var id = idOf(made),
      name = partyNameOf(made) || STATE.q.trim();
    await contactRest(first, made, contact);
    STATE.pending = STATE.second = null;
    closeModal();
    toast(catalogueText(doneWords(role)) + ': ' + name);
    if (STATE.opts.onAdded) await STATE.opts.onAdded({ made: made, id: id, role: role, first: first, name: name });
  }
  /** BANK-PICK-PARTY-1: the host takes a party that already exists: the sheet closes, nothing is added, the host gets { id, name, role } (the party's own role, else the one the sheet was opened for) */
  async function pickIt(item) {
    var id = item && String(item.party_id || '');
    if (!id || STATE.busy) return;
    STATE.busy = true;
    closeModal();
    await STATE.opts.onPick({ id: id, name: partyNameOf(item), role: item.role || item.kind || STATE.role });
  }
  function badEmail() {
    toast(catalogueText('That e-mail does not look right.'));
    STATE.busy = false;
  }
  /** CRM-259: ask the server for the 4 parties that match the typed words; the answer is read only if the words are still the same */
  function askServer(typed) {
    api('crmParties', { query: { q: typed, limit: 4 } }).then(
      function (found) {
        if (STATE.q.trim() === typed) {
          var list = (found && found.parties) || [];
          STATE.mine = STATE.opts.normalize ? STATE.opts.normalize(list) : list;
          paintResults();
        }
      },
      function () {} /* the loaded list keeps answering */
    );
  }
  /** the businesses the network search answered, whichever shape it used */
  function networkList(reply) {
    if (Array.isArray(reply)) return reply;
    return (reply && (reply.results || reply.entities)) || [];
  }
  /** the words are too short, or half an e-mail: nothing to look for yet */
  function tooLittle(typed) {
    return typed.length < 2 || halfEmail(typed);
  }
  async function search() {
    var typed = STATE.q.trim();
    STATE.found = STATE.mine = null;
    if (tooLittle(typed)) return paintResults();
    askServer(typed); /* CRM-259: 'Already your party' is the server's search, not a filter over the page */
    if (STATE.opts.found === false) return paintResults();
    try {
      var reply = await api('entitySearch', { query: { q: typed } });
      if (STATE.q.trim() === typed) STATE.found = networkList(reply);
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('add party: the network search failed', failure); /* the sheet still adds a local party */
      STATE.found = [];
    }
    paintResults();
  }
  function mineRows(lowered) {
    var rows = STATE.mine || (STATE.opts.rows ? STATE.opts.rows() : []).filter(function (item) { return matches(item, lowered); });
    return rows.slice(0, 4);
  }
  /** BANK-PICK-PARTY-1: a host that takes an existing party (the Bank line) gets a button that picks them; none for a host that does not */
  function pickHtml(item) {
    return STATE.opts.onPick
      ? '<button data-cbsid="CRM001-B14" type="button" class="act sm" data-pa="pick" data-k="' + esc(item.party_id || '') + '" data-testid="crm-add-pick">' + esc(catalogueText('Use this party')) + '</button>'
      : '';
  }
  function mineHtml(item) {
    var chips = STATE.opts.chips ? STATE.opts.chips(item) : '';
    var open = STATE.opts.onOpen
      ? '<button data-cbsid="CMP010" type="button" class="act sm ghost" data-pa="open" data-k="' + esc(item.party_id || '') + '">' + esc(catalogueText('Open')) + '</button>'
      : '';
    var pick = pickHtml(item);
    return '<div class="result" data-testid="crm-add-mine"><span><span class="k">' + esc(catalogueText('Already your party')) + '</span> <b>' + esc(partyNameOf(item)) + '</b> <span class="pno mono">' +
      esc(item.party_no || '') + '</span><br>' + chips + '</span>' + open + pick + '</div>';
  }
  function foundHtml(entry, index) {
    return '<div class="result" data-testid="crm-add-found"><span><span class="k">' + esc(catalogueText('On the network — is this them?')) + '</span> <b>' + esc(entry.display_name) + '</b><br><span class="mono hint">' +
      esc(entry.user_id || '') + '</span><span class="hint">' + (entry.city ? ' · ' + esc(entry.city) : '') + '</span></span>' +
      '<button data-cbsid="CMP007" type="button" class="act sm" data-pa="found" data-i="' + index + '" data-testid="crm-add-this">' + esc(catalogueText('Add')) + '</button></div>';
  }
  function localHtml(text) {
    return '<div class="result" data-testid="crm-add-local"><span><span class="k">' + esc(catalogueText('Not on the network')) + '</span> <b>' + esc(sayWith('Add “{q}” as a local party', { q: text })) +
      '</b><br><span class="hint">' + esc(catalogueText('Documents are yours only until they join.')) + '</span></span></div>';
  }
  /** the one add, in the foot beside Cancel; it starts grey with its reason */
  function addInFoot(sheet) {
    var foot = sheet && sheet.parentNode && sheet.parentNode.querySelector('.mfoot');
    if (!foot) return;
    foot.insertAdjacentHTML('beforeend', '<button data-cbsid="CRM001-B11" data-cbname="command" type="button" class="pri" data-testid="crm-add-local-go" aria-disabled="true">' + esc(catalogueText(roleWords(STATE.role)[1])) + '</button>');
    foot.lastElementChild.onclick = function () {
      if (this.getAttribute('aria-disabled') !== 'true') addIt('local');
    };
  }
  /** is the typed text an e-mail-looking word that is not an address (the network is found by User ID or e-mail) */
  function halfEmail(text) {
    return text.indexOf('@') >= 0 && !/\S+@\S+\.\S+/.test(text);
  }
  /** the results under the one field: your own parties, the network's, then the one way forward (or the warning for half an e-mail) */
  function resultsHtml(text) {
    var mine = mineRows(text.toLowerCase()),
      network = STATE.found || [];
    var tail = halfEmail(text)
      ? '<div class="banner" data-testid="crm-add-warn">' + (STATE.opts.icon ? STATE.opts.icon('warn') : '') + '<span>' + esc(catalogueText('Use their User ID or e-mail to find them on the network.')) + '</span></div>'
      : localHtml(text);
    return mine.map(mineHtml).join('') + network.map(foundHtml).join('') + tail;
  }
  /** the window's title and its green button say the role chosen */
  function roleWords(role) {
    return { customer: ['New customer', 'Add customer'], supplier: ['New supplier', 'Add supplier'], both: ['New customer and supplier', 'Add customer and supplier'] }[role];
  }
  function paintRole() {
    var title = document.getElementById('crm_addtitle'), button = goButton();
    if (title) title.textContent = catalogueText(roleWords(STATE.role)[0]);
    if (button) button.textContent = catalogueText(roleWords(STATE.role)[1]);
  }
  /** the add button in the window's foot */
  function goButton() {
    return document.querySelector ? document.querySelector('[data-testid="crm-add-local-go"]') : null;
  }
  /** grey until a name is typed; Enter presses it only when nobody found is waiting to be chosen */
  function paintGo(text) {
    var button = goButton();
    if (!button) return;
    var greyed = !text || halfEmail(text);
    var alone = !greyed && !mineRows(text.toLowerCase()).length && !(STATE.found || []).length;
    button.title = greyed ? catalogueText('Type a name first.') : '';
    button.setAttribute('aria-disabled', String(greyed));
    if (alone) button.setAttribute('data-sheet-save', '');
    else button.removeAttribute('data-sheet-save');
  }
  function paintResults() {
    var box = document.getElementById('crm_addres');
    if (!box) return;
    var text = STATE.q.trim();
    box.innerHTML = text ? resultsHtml(text) : '<p class="hint" style="margin:0">' + esc(catalogueText('Type a name, a User ID or an e-mail.')) + '</p>';
    paintGo(text);
  }
  /** the add door(s) for the chosen role: "both" is the two EXISTING adds (the second finds the same party and adds the other role); the customer's answer is the one the host reads */
  async function addDoors(kind, byHandle, contact) {
    var role = STATE.role,
      first = role === 'both' ? 'customer' : role,
      name = STATE.q.trim().replace(/\s+/g, ' ');
    var bodyFor = function (one) {
      return bodyOf(kind, one, byHandle, name, contact.phone);
    };
    /* a refused tax number leaves the party ADDED: the next press only writes the contact again (a second supplier add says "already in your list") */
    var reply = STATE.pending || (await api(first === 'supplier' ? 'supAdd' : 'custAdd', { body: bodyFor(first) }));
    STATE.pending = reply;
    if (!STATE.second) STATE.second = role === 'both' ? await api('supAdd', { body: bodyFor('supplier') }) : null;
    await done((reply && (reply.customer || reply.supplier)) || {}, role, first, contact);
  }
  /** a refused add: said in a toast, or (a tax number was typed, and the e-mail was shape-checked already) under the tax box where the person fixes it */
  function refused(failure, contact) {
    var sentence = (failure && failure.message) || catalogueText("Couldn't add that. Try again.");
    if (contact.tax) taxWhy(sentence);
    else toast(sentence);
  }
  async function addIt(kind, byHandle) {
    if (STATE.busy) return;
    STATE.busy = true;
    /* CRM-260: a local party may be added with a phone and an e-mail, typed here; the server judges both (the same checks as the party's own edit) */
    var contact = contactOf(kind);
    if (!emailOk(contact.email)) return badEmail();
    taxWhy('');
    try {
      await addDoors(kind, byHandle, contact);
    } catch (failure) {
      refused(failure, contact);
    }
    STATE.busy = false;
  }
  function chooseRole(value) {
    STATE.role = value;
    document.querySelectorAll('[data-pa="role"]').forEach(function (item) {
      item.checked = item.getAttribute('data-v') === value;
    });
    paintRole();
  }
  /** one delegated press on the sheet: a role, a found party, the local add, or Open */
  /** the listed party whose Open was pressed (the server's answer, else the page's own rows) */
  function openedParty(key) {
    var shown = STATE.mine || (STATE.opts.rows ? STATE.opts.rows() : []);
    return shown.filter(function (item) {
      return String(item.party_id || '') === key;
    })[0];
  }
  function onPress(event) {
    /* unsaved-popup-in: public/app/cap-crm-add.js::open (this sheet is a ui.dialog popup; its Esc, X, Back and reload ask through sheet-dialog.js) */
    var control = event.target.closest && event.target.closest('[data-pa]');
    if (!control) return;
    var action = control.getAttribute('data-pa');
    if (action === 'role') chooseRole(control.getAttribute('data-v'));
    else if (action === 'found') addIt('found', (STATE.found || [])[+control.getAttribute('data-i')]);
    else if (action === 'local') addIt('local');
    else handOver(action, openedParty(control.getAttribute('data-k')));
  }
  /** Open and Use this party hand the row's party to the host that asked for them (a host with neither does nothing) */
  function handOver(action, party) {
    var take = { open: STATE.opts.onOpen, pick: STATE.opts.onPick ? pickIt : null }[action];
    if (take) take(party);
  }
  /** Enter in the one field (rule 4): read what was typed now, not after the pause, then press the one way forward when there is exactly one (Add as local); with matches to choose from nothing is added for them */
  function onEnter(event) {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    clearTimeout(timer);
    search().then(function () {
      var only = document.querySelector('[data-testid="crm-add-local-go"][data-sheet-save]');
      if (only) only.click();
    });
  }
  function onType(event) {
    STATE.q = event.target.value;
    STATE.pending = STATE.second = null; /* another name is another party */
    clearTimeout(timer);
    timer = setTimeout(search, 250);
    paintResults();
  }
  /** the role choices, one literal radio each with its word AFTER it (walk 14 Dec, Athi: the radio stands before its word); an element has ONE code, written where it is drawn */
  function roleButtons(roles) {
    var rowStyle = 'display:inline-flex;flex-direction:row;align-items:center;gap:6px;margin:0 14px 0 0;white-space:nowrap';
    var checked = function (one) {
      return one === STATE.role ? ' checked' : '';
    };
    var all = {
      customer: '<label class="rolechoice" style="' + rowStyle + '"><input data-cbsid="CRM001-B08" type="radio" name="crm_role" style="width:auto;margin:0" data-pa="role" data-v="customer"' + checked('customer') + ' data-testid="crm-add-role-customer"> ' + esc(catalogueText('Customer')) + '</label>',
      supplier: '<label class="rolechoice" style="' + rowStyle + '"><input data-cbsid="CRM001-B09" type="radio" name="crm_role" style="width:auto;margin:0" data-pa="role" data-v="supplier"' + checked('supplier') + ' data-testid="crm-add-role-supplier"> ' + esc(catalogueText('Supplier')) + '</label>',
      both: '<label class="rolechoice" style="' + rowStyle + '"><input data-cbsid="CRM001-B10" type="radio" name="crm_role" style="width:auto;margin:0" data-pa="role" data-v="both"' + checked('both') + ' data-testid="crm-add-role-both"> ' + esc(catalogueText('Both')) + '</label>'
    };
    return roles
      .map(function (one) {
        return all[one];
      })
      .join('');
  }
  /** a box's label with "(optional)" on the same line */
  function optionalWords(label) {
    return '<span>' + esc(catalogueText(label)) + ' <span class="hint">' + esc(catalogueText('(optional)')) + '</span></span>';
  }
  /** CRM-265: the one optional tax-number box, labelled by the pack's word; nothing where the pack has no stored kind */
  function taxBox() {
    var word = taxWord();
    if (!word) return '';
    return '<label><span>' + esc(word) + ' <span class="hint">' + esc(catalogueText('(optional)')) + '</span></span><input data-cbsid="CRM001-I07" class="inp" id="crm_addtax" data-testid="crm-addtax" autocomplete="off" style="width:100%" aria-describedby="crm_addtaxwhy">' +
      '<span class="hint">' + esc(catalogueText('Invoices to them then use it. Spaces are fine.')) + '</span><span id="crm_addtaxwhy" data-testid="crm-addtax-why" role="alert" class="hint" style="display:block;color:var(--bad,#b3261e)"></span></label>';
  }
  function bodyHtml(roles) {
    return (
      '<p class="hint" style="margin:0">' + esc(catalogueText('We look in your list and on the network first.')) + '</p>' +
      '<label>' + esc(catalogueText('Who?')) + '<input data-cbsid="CRM001-I01" class="inp" id="crm_addq" data-testid="crm-addq" value="' + esc(STATE.q) + '" placeholder="' + esc(catalogueText('Name, User ID, phone or e-mail')) + '" autocomplete="off"></label>' +
      '<div style="display:flex;gap:8px"><label style="flex:1">' + optionalWords('Phone') + '<input data-cbsid="CRM001-I05" class="inp" id="crm_addphone" data-testid="crm-addphone" type="tel" inputmode="tel" autocomplete="off" style="width:100%"></label><label style="flex:1">' + optionalWords('E-mail') +
      '<input data-cbsid="CRM001-I06" class="inp" id="crm_addemail" data-testid="crm-addemail" type="email" inputmode="email" autocomplete="off" style="width:100%"></label></div>' +
      taxBox() +
      '<div class="supacts"><span class="hint">' + esc(catalogueText('As')) + '</span><div class="seg2" role="group" aria-label="' + esc(catalogueText('Role')) + '">' + roleButtons(roles) + '</div></div>' +
      '<div id="crm_addres" aria-live="polite" style="display:flex;flex-direction:column;gap:8px"></div>'
    );
  }
  /** the sheet's one field takes the keyboard and hears typing and Enter; a press anywhere on the sheet is heard once */
  function bindSheet(field) {
    if (!field) return;
    field.focus();
    field.addEventListener('input', onType);
    field.addEventListener('keydown', onEnter);
    var sheet = field.closest('.mbody');
    if (sheet) sheet.addEventListener('click', onPress);
    addInFoot(sheet);
  }
  /** open the sheet; see the header for opts */
  function open(opts) {
    opts = opts || {};
    var roles = opts.roles || ['customer', 'supplier', 'both'];
    STATE = { role: roles.indexOf(opts.role) >= 0 ? opts.role : roles[0], q: opts.q || '', busy: false, found: null, mine: null, opts: opts };
    ui.dialog({
      mount: 'CRM001-U201',
      pop: 'POP095',
      titleText: catalogueText(roleWords(STATE.role)[0]),
      titleId: 'crm_addtitle',
      testid: 'crm-add-sheet',
      body: bodyHtml(roles),
      actions: [{ name: 'cancel', options: { mount: 'CRM001-U201', onPress: opts.onCancel || undefined } }]
    });
    bindSheet(document.getElementById('crm_addq'));
    paintResults();
    if (STATE.q.trim()) search(); /* a prefilled name looks itself up at once */
  }
  root.CBPartyAdd = { open: open, matches: matches, idOf: idOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBPartyAdd;
})(typeof globalThis !== 'undefined' ? globalThis : this);
