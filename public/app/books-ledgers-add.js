/* app/books-ledgers-add.js — CBLedgersAdd: "+ Ledger" (a ledger of its own in a group) and the pencil beside a ledger's name. Owner only; the server decides and may refuse, in its own words.
 * ID        BKS045
 * OWNER     cb-reports
 * RISK      money (writes the chart: POST /accounts, POST /accounts/:id/rename; no entry is touched)
 * CARD      14-accounting/books
 * OWNS      CBLedgersAdd.head(view, pencilHost, noteHost) · form(view, host, done)
 * CALLED BY books-ledgers-drawn.js
 * FLOW      + Ledger ──▶ a name and a group ──▶ POST (the number is the system's) ──▶ the page reads again · the pencil (only when GET /accounts answers can_rename) ──▶ a new name ──▶ POST ──▶ read again
 */
'use strict';
(function (root) {
  if (typeof EP !== 'undefined') Object.assign(EP, { booksAccountRename: { m: 'POST', p: '/api/books/accounts/:id/rename', idem: 'attempt' } });

  function row(view) {
    if (view.sel.party) return null;
    return view.accounts.filter(function (one) { return String(one.code) === String(view.sel.code); })[0] || null;
  }

  function refused(host, failure) {
    host.querySelector('[data-testid=lga-said]').textContent = root.cbRefusalSaid(failure, root.bkWhy(failure));
  }

  function actions(words, testid) {
    return '<div class="cbf-said" role="alert" data-testid="lga-said"></div><div class="cbf-act"><button type="button" class="btn" data-cbsid="BKS045-B01" data-testid="lga-cancel">' + root.esc(root.tx('Cancel')) + '</button><button type="submit" class="btn pri" data-cbsid="BKS045-B02" data-testid="' + testid + '">' + root.esc(root.tx(words)) + '</button></div>';
  }

  function nameBox(value) {
    return '<label>' + root.esc(root.tx('Name')) + ' <input class="inp" data-cbsid="BKS045-I01" data-testid="lga-name" name="name" maxlength="60" required value="' + root.esc(value) + '"></label>';
  }

  /** the rename form of one ledger, watched so that a typed name is not lost */
  function renameBox(view, note, account) {
    note.innerHTML = '<form class="lga" data-testid="lga-rename">' + nameBox(account.name) + '<p class="lgd-say">' + root.esc(root.txf('The number {code}, the group and every entry stay. Every page shows the new name, past months too. The older name is kept in the history.', { code: account.code })) + '</p>' + actions('Save', 'lga-save') + '</form>';
    var form = note.firstElementChild;
    if (root.CBUnsaved) root.CBUnsaved.watch(note); /* a name typed and not saved is asked about before it is lost */
    form.querySelector('[data-testid=lga-cancel]').onclick = function () { head(view, null, note); };
    form.onsubmit = async function (event) {
      event.preventDefault();
      try {
        await root.api('booksAccountRename', { params: { id: account.account_id }, body: { name: form.elements.name.value.trim() } });
        root.toast(root.tx('Saved'));
        root.bkTab('ledgers');
      } catch (failure) {
        refused(form, failure);
      }
    };
    form.elements.name.focus();
  }

  /** the pencil beside the name, and under the head what the ledger was called before */
  function head(view, pencilHost, note) {
    var account = row(view);
    var was = account && account.was;
    note.innerHTML = was ? '<p class="lgd-say" data-testid="lga-was">' + root.esc(root.txf('Was "{name}" until {date}.', { name: was.name, date: root.bkDate(String(was.on).slice(0, 10)) })) + '</p>' : '';
    if (!pencilHost) return;
    var words = root.esc(root.tx('Change the name'));
    pencilHost.innerHTML = account && view.canRename ? '<button type="button" class="lgd-pen" data-cbsid="BKS045-B03" data-testid="lga-pen" title="' + words + '" aria-label="' + words + '">' + root.CBEntryBox.PEN + '</button>' : '';
    if (pencilHost.firstElementChild) pencilHost.firstElementChild.onclick = function () { renameBox(view, note, account); };
  }

  function groupsOf(view) {
    return view.accounts.filter(function (one) { return one.is_group; }).map(function (one) { return [String(one.code), one.name]; });
  }

  function formHtml(view, chosen) {
    var menu = { key: 'group', label: root.tx('Group'), value: chosen, options: groupsOf(view), testid: 'lga-group', plain: true, said: chosen ? '' : root.tx('Group') + ': ' + root.tx('Choose') };
    return '<form class="lga" data-testid="lga-new"><h2>' + root.esc(root.tx('New ledger')) + '</h2>' + nameBox('') + '<span class="cbl cbtr">' + root.CBTopRow.dropHtml(menu) + '</span>' +
      '<p class="lgd-say">' + root.esc(root.tx('The number is given by the system. The ledger gets its own line in the trial balance and the reports.')) + '</p><p class="lgd-say" data-testid="lga-why"></p>' + actions('Add ledger', 'lga-add') + '</form>';
  }

  /** what the new ledger still lacks, in words; '' when it can be added */
  function lacks(name, chosen) {
    if (!name) return root.tx(chosen ? 'Give it a name.' : 'Give it a name and a group.');
    return chosen ? '' : root.tx('Choose a group.');
  }

  /** "Add ledger" stays grey, with the reason beside it, until a name and a group are given */
  function gate(node, chosen) {
    var why = lacks(node.elements.name.value.trim(), chosen);
    node.querySelector('[data-testid=lga-add]').disabled = !!why;
    node.querySelector('[data-testid=lga-why]').textContent = why;
  }

  /** the new ledger's form in the pane; no group is chosen for the person; the name typed is kept when the group is picked */
  function form(view, host, done) {
    var chosen = '';
    var box = root.document.createElement('div');
    host.textContent = '';
    host.appendChild(box);
    /** draw the add form again, keeping the name already typed */
    var draw = function (name) {
      box.innerHTML = formHtml(view, chosen);
      var node = box.firstElementChild;
      node.elements.name.value = name;
      gate(node, chosen);
      node.elements.name.oninput = gate.bind(null, node, chosen);
      if (root.CBUnsaved) root.CBUnsaved.watch(box); /* a new ledger's name is asked about before it is lost */
      node.querySelector('[data-testid=lga-cancel]').onclick = function () { done(); };
      /** add the ledger once both are given, then show it */
      node.onsubmit = async function (event) {
        event.preventDefault();
        if (lacks(node.elements.name.value.trim(), chosen)) return;
        try {
          var made = await root.api('booksAccountAdd', { body: { name: node.elements.name.value.trim(), parent_code: chosen } });
          if (made && made.account) root.BK.lt.sel = { code: made.account.code };
          done();
        } catch (failure) {
          refused(node, failure);
        }
      };
      node.elements.name.focus();
    };
    root.CBTopRow.bind(box, {
      pick: function (key, value) {
        chosen = value;
        draw(box.firstElementChild.elements.name.value);
      },
      remove: function () {}
    });
    draw('');
  }

  root.CBLedgersAdd = { head: head, form: form };
})(typeof window !== 'undefined' ? window : globalThis);
