/* app/books-ledgers-list.js — CBLedgersList: the drawn Ledgers page's list at the left and the one dropdown under the ledger's name. Both list the same ledgers from the same state.
 * ID        BKS042
 * OWNER     cb-reports
 * RISK      money (display only: the trial balance's balance per ledger)
 * CARD      14-accounting/books
 * OWNS      CBLedgersList.html(view) · rows(view) · menu(view)
 * CALLED BY books-ledgers-drawn.js
 * FLOW      BK.lt.model (bands, groups, ledgers) + BK.lt.bal (balances, which moved) ──▶ the groups with their ledgers ──▶ the list, and the dropdown's choices
 * RULE      "with entries" is the old page's own rule (bkLtActive); the search is its own too (bkLtLedgerHit), and a party's name finds it
 */
'use strict';
(function (root) {
  /** every ledger of the chart in its group's order; a control account is followed by its parties */
  function groups() {
    var out = [];
    (root.BK.lt.model || []).forEach(function (band) {
      band.ctrl.forEach(function (ctrl) {
        out.push({ title: ctrl.name, accounts: [ctrl], parties: root.bkLtParties(ctrl.code) });
      });
      band.groups.forEach(function (group) {
        out.push({ title: group.title, accounts: group.accts, parties: [] });
      });
    });
    return out;
  }

  function finder(words) {
    var query = String(words || '').trim().toLowerCase();
    var matches = root.bkLtHit(query);
    return {
      ledger: function (account) { return !query || root.bkLtLedgerHit(account, query, matches); },
      party: function (party) { return !!query && matches(party.party_no, party.name); }
    };
  }

  /** the groups as shown: with entries or all, narrowed by what is typed; an empty group is left out */
  function rows(view) {
    var find = finder(view.q);
    return groups().map(function (group) {
      var parties = group.parties.filter(function (party) {
        return view.q ? find.party(party) || find.ledger(group.accounts[0]) : view.sel.code === group.accounts[0].code;
      });
      var accounts = group.accounts.filter(function (account) {
        return (find.ledger(account) || parties.length) && (view.all || view.q || root.bkLtActive(account.code));
      });
      return { title: group.title, accounts: accounts, parties: accounts.length ? parties : [] };
    }).filter(function (group) { return group.accounts.length; });
  }

  function balance(code) {
    var figures = root.BK.lt.bal;
    var minor = figures && figures.map[code];
    if (minor === undefined || minor === null || !minor) return '–';
    return root.esc(root.CBEntryBox.side(minor, figures.cur));
  }

  function ledgerHtml(view, account) {
    var on = !view.sel.party && view.sel.code === account.code;
    return '<button type="button" class="lgd-pick" data-cbsid="BKS042-B01" data-lgd="pick" data-code="' + root.esc(account.code) + '" data-testid="lgd-l-' + root.esc(account.code) + '"' + (on ? ' aria-current="true"' : '') + '>' +
      '<span class="cbx-code">' + root.esc(account.code) + '</span><span class="lgd-pn">' + root.esc(account.name) + '</span><span class="num">' + balance(account.code) + '</span></button>';
  }

  function partyHtml(view, party, code) {
    var on = view.sel.party === party.party_id;
    return '<button type="button" class="lgd-pick sub" data-cbsid="BKS042-B02" data-lgd="pick" data-code="' + root.esc(code) + '" data-party="' + root.esc(party.party_id) + '"' + (on ? ' aria-current="true"' : '') + '>' +
      '<span class="lgd-pn">' + root.esc(root.bkPartyLabel(party.party_id, party.name)) + '</span><span class="num">' + root.esc(root.bkOwes(party.balance_minor, root.BK.lt.bal && root.BK.lt.bal.cur)) + '</span></button>';
  }

  function groupHtml(view, group) {
    var out = '<div class="lgd-group" role="group" aria-label="' + root.esc(root.tx(group.title)) + '"><div class="lgd-gh">' + root.esc(root.tx(group.title)) + '</div>';
    out += group.accounts.map(function (account) { return ledgerHtml(view, account); }).join('');
    out += group.parties.map(function (party) { return partyHtml(view, party, group.accounts[0].code); }).join('');
    return out + '</div>';
  }

  /** the list's scrolling part, painted again as words are typed */
  function listHtml(view) {
    var shown = rows(view);
    return shown.map(function (group) { return groupHtml(view, group); }).join('') || '<p class="lgd-say">' + root.esc(root.tx('Nothing found.')) + '</p>';
  }

  function segment(key, words, n, on) {
    return '<button type="button" data-cbsid="BKS042-B03" data-lgd="' + key + '" data-testid="lgd-' + key + '" aria-pressed="' + on + '">' + root.esc(root.tx(words)) + ' · ' + n + '</button>';
  }

  /** the server's own answer for adding a ledger (POST /accounts, CBMay): the same key its route checks */
  function mayAdd() {
    var answer = CBMay.of('POST /accounts');
    return answer.ok && answer.show;
  }

  function addButton() {
    return '<button type="button" class="btn" data-cbsid="BKS042-B04" data-lgd="new" data-testid="lgd-new">' + root.esc(root.tx('+ Ledger')) + '</button>';
  }

  /** where + Ledger stands: filled at once when the answer is held, else when it arrives */
  function addPlace() {
    if (CBMay.of('POST /accounts').why === CBMay.WAITING) CBMay.read('bank').then(fillAdd);
    return '<span style="display:contents" data-lgd-add>' + (mayAdd() ? addButton() : '') + '</span>';
  }

  function fillAdd() {
    var place = root.document.querySelector('[data-lgd-add]');
    if (place && !place.firstChild && mayAdd()) place.innerHTML = addButton();
  }

  function headHtml(view) {
    var counts = root.bkLtCounts(), words = root.tx('Find a ledger or party');
    var add = addPlace();
    return '<div class="lgd-lh"><div class="lgd-lr"><input type="search" class="inp" data-cbsid="BKS042-I01" data-testid="lgd-find" autocomplete="off" placeholder="' + root.esc(words) + '" aria-label="' + root.esc(words) + '" value="' + root.esc(view.q) + '">' + add + '</div>' +
      '<div class="lgd-seg" role="group" aria-label="' + root.esc(root.tx('Which ledgers')) + '">' + segment('with', 'With entries', counts.active, !view.all) + segment('every', 'All', counts.total, view.all) + '</div>' +
      '<div id="lgd_attn" data-testid="lt-attn"></div></div>';
  }

  function html(view) {
    return headHtml(view) + '<div class="lgd-ls" data-testid="lgd-list">' + listHtml(view) + '</div>';
  }

  /** the dropdown under the ledger's name: ledgers with entries first, with their balance, then the others, then the parties */
  function menu(view) {
    var withEntries = [], without = [], people = [];
    groups().forEach(function (group) {
      group.accounts.forEach(function (account) {
        var words = account.code + ' · ' + account.name;
        var moved = root.bkLtMoved(account.code);
        var figures = root.BK.lt.bal, minor = figures && figures.map[account.code];
        (moved ? withEntries : without).push([account.code, words + (moved && minor ? '   ' + root.CBEntryBox.side(minor, figures.cur) : '')]);
      });
      group.parties.forEach(function (party) { people.push(['P:' + party.party_id + ':' + group.accounts[0].code, root.bkPartyLabel(party.party_id, party.name)]); });
    });
    var options = [{ group: root.tx('With entries') }].concat(withEntries, without.length ? [{ group: root.tx('No entries') }] : [], without, people.length ? [{ group: root.tx('People') }] : [], people);
    var value = view.sel.party ? 'P:' + view.sel.party + ':' + view.sel.code : view.sel.code;
    return { key: 'led', label: root.tx('Ledger'), value: value, said: view.title, options: options, testid: 'lgd-name', plain: true };
  }

  root.CBLedgersList = { html: html, list: listHtml, rows: rows, menu: menu };
})(typeof window !== 'undefined' ? window : globalThis);
