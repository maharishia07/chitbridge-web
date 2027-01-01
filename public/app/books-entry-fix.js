/* app/books-entry-fix.js — CBEntryFix: Correct, in the entry's own open box: how it should be, then ONE press. The server writes the reversal and the right entry, both or neither.
 * ID        BKS050
 * OWNER     cb-reports
 * RISK      money (posts, through POST /entries/:id/correct; the server checks and may refuse, and its words are shown)
 * CARD      14-accounting/books
 * OWNS      CBEntryFix.open(box, entry, accounts, done)
 * CALLED BY books-ledgers-drawn.js (and the drawn day book), from the pencil's Correct
 * FLOW      lines as they stand ──▶ the person changes ledger or amount ──▶ debit and credit agree and a reason is written ──▶ POST ──▶ done() reads the page again
 */
'use strict';
(function (root) {
  if (typeof EP !== 'undefined') Object.assign(EP, { booksEntryCorrect: { m: 'POST', p: '/api/books/entries/:id/correct', idem: 'attempt' } });

  function typed(entry) {
    return (entry.lines || []).map(function (line) {
      var on = line.cr_minor ? 'cr' : 'dr';
      var amount = root.bkMinorText(line[on + '_minor'], entry._currency);
      return { account: String(line.code), party: line.party_id || null, was: String(line.code), note: line.note || null, dr: on === 'dr' ? amount : '', cr: on === 'cr' ? amount : '' };
    });
  }

  /** what is typed, in minor units; a blank box is nothing */
  function minorOf(text, currency) {
    return String(text).trim() ? root.bkMoneyMinor(text, currency) : 0;
  }

  function sides(state) {
    var total = function (key) {
      return root.CBMoney.sumMinor(state.lines, state.entry._currency, function (line) { return minorOf(line[key], state.entry._currency) || 0; }); /* sum-ok: what the person is typing, added to say whether it agrees; the server checks again */
    };
    return { dr: total('dr'), cr: total('cr') };
  }

  function ready(state) {
    var two = sides(state);
    return two.dr === two.cr && two.dr > 0 && !!state.reason.trim() && state.lines.every(function (line) { return !!line.account; }); /* sum-ok: the two typed sides compared, to say whether they agree */
  }

  function ledgerMenu(state, at) {
    var options = state.accounts.filter(function (account) { return !account.is_group; }).map(function (account) { return [String(account.code), account.code + ' · ' + account.name]; });
    return { key: 'led' + at, label: root.tx('Ledger'), value: state.lines[at].account, testid: 'cbf-led-' + at, options: options, plain: true, said: state.lines[at].account ? '' : root.tx('Ledger') };
  }

  function amountBox(state, at, key, words) {
    return root.bkMoneyInput({ id: 'cbf_' + key + '_' + at, tid: 'cbf-' + key + '-' + at, cur: state.entry._currency, text: state.lines[at][key], ph: '', w: '100%', extra: 'data-cbf="' + at + ':' + key + '" aria-label="' + root.esc(root.tx(words)) + '"' });
  }

  function rowsHtml(state) {
    return state.lines.map(function (line, at) {
      return '<tr><td><span class="cbl cbtr">' + root.CBTopRow.dropHtml(ledgerMenu(state, at)) + '</span></td><td class="num">' + amountBox(state, at, 'dr', 'Debit') + '</td><td class="num">' + amountBox(state, at, 'cr', 'Credit') + '</td></tr>';
    }).join('');
  }

  function agreeHtml(state) {
    var two = sides(state), currency = state.entry._currency;
    if (two.dr === two.cr && two.dr > 0) return '<span class="cbf-ok">✓ ' + root.esc(root.tx('debit = credit')) + '</span>'; /* sum-ok: the two typed sides compared, to say whether they agree */
    return '<span class="cbf-bad">' + root.esc(root.tx('difference')) + ' ' + root.esc(root.bkMoney(Math.abs(two.dr - two.cr), currency)) + '</span>'; /* sum-ok: the gap between the two typed sides, said while typing */
  }

  function formHtml(state) {
    var head = function (words, num) { return '<th' + (num ? ' class="num"' : '') + '>' + root.esc(root.tx(words)) + '</th>'; };
    return '<div class="cbf" data-testid="cbf"><table class="cbx-lines"><thead><tr>' + head('How it should be') + head('Debit', true) + head('Credit', true) + '</tr></thead><tbody>' + rowsHtml(state) + '</tbody></table>' +
      '<div class="cbf-act"><button type="button" class="btn" data-cbsid="BKS050-B01" data-cbf-do="line" data-testid="cbf-line">' + root.esc(root.tx('+ line')) + '</button><span data-testid="cbf-agree">' + agreeHtml(state) + '</span></div>' +
      '<div class="cbf-act"><label>' + root.esc(root.tx('Reason')) + ' <input class="inp" data-cbsid="BKS050-I02" data-cbf="reason" data-testid="cbf-reason" maxlength="200" value="' + root.esc(state.reason) + '"></label><label>' + root.esc(root.tx('Date')) + ' <input class="inp" type="date" data-cbdate data-cbsid="BKS050-I03" data-cbf="date" data-testid="cbf-date" value="' + root.esc(state.date) + '"></label></div>' +
      '<div class="cbf-said" role="alert" data-testid="cbf-said">' + root.esc(state.said) + '</div>' +
      '<div class="cbf-act"><button type="button" class="btn" data-cbsid="BKS050-B02" data-cbf-do="cancel" data-testid="cbf-cancel">' + root.esc(root.tx('Cancel')) + '</button><button type="button" class="btn pri" data-cbsid="BKS050-B03" data-cbf-do="post" data-testid="cbf-post"' + (ready(state) ? '' : ' disabled') + '>' + root.esc(root.tx('Post the correction')) + '</button></div>' +
      '<div class="cbf-why">' + root.esc(root.tx('Two entries are made: this one turned round, and the right one. The old one stays readable.')) + '</div></div>';
  }

  function paint(state) {
    state.box.innerHTML = formHtml(state);
  }

  /** what Correct sends: only the lines that name a ledger and an amount */
  function body(state) {
    var currency = state.entry._currency;
    var lines = state.lines.filter(function (line) { return line.account && (line.dr || line.cr); }).map(function (line) {
      var out = { account: line.account };
      if (line.dr) out.dr_minor = minorOf(line.dr, currency);
      else out.cr_minor = minorOf(line.cr, currency);
      if (line.party && line.account === line.was) out.party = line.party;
      if (line.note) out.note = line.note; /* sent back as it was read, so a correction never loses it */
      return out;
    });
    var sent = { reason: state.reason.trim(), client_ref: state.ref, lines: lines };
    if (state.date) sent.date = state.date;
    if (state.entry.narration) sent.narration = state.entry.narration;
    return sent;
  }

  /** send the correction, or say the refusal in the form */
  async function post(state, button) {
    button.disabled = true;
    try {
      var reply = await root.api('booksEntryCorrect', { params: { id: state.entry.entry_id }, body: body(state) });
      root.toast([root.txf('Corrected: {no}', { no: reply.entry_no }), reply.words].filter(Boolean).join('. ')); /* words: money a correction left on account */
      state.done();
    } catch (failure) {
      state.said = root.cbRefusalSaid(failure, root.bkWhy(failure));
      paint(state);
    }
  }

  /** a typed box is kept, and only the agreement line and the press are drawn again, so the cursor stays */
  function onInput(state, event) {
    var mark = event.target.getAttribute('data-cbf');
    if (!mark) return;
    var parts = mark.split(':');
    if (parts.length === 1) state[mark] = event.target.value;
    else state.lines[Number(parts[0])][parts[1]] = event.target.value;
    state.box.querySelector('[data-testid=cbf-agree]').innerHTML = agreeHtml(state);
    state.box.querySelector('[data-testid=cbf-post]').disabled = !ready(state);
  }

  function onPress(state, event) {
    var button = event.target.closest('[data-cbf-do]');
    if (!button) return;
    var what = button.getAttribute('data-cbf-do');
    if (what === 'post') return post(state, button);
    if (what === 'cancel') return state.done(true);
    state.lines.push({ account: '', party: null, was: '', dr: '', cr: '' });
    paint(state);
  }

  /** done(cancelled): the page reads again, or only shuts the form */
  function open(box, entry, accounts, done) {
    var state = { box: box, entry: entry, accounts: accounts, done: done, lines: typed(entry), reason: '', date: String(entry.posting_date || '').slice(0, 10), said: '', ref: root.bkRef() };
    paint(state);
    var host = box.firstElementChild.parentNode;
    host.oninput = function (event) { onInput(state, event); };
    host.onclick = function (event) { onPress(state, event); };
    root.CBTopRow.bind(host, {
      pick: function (key, value) {
        state.lines[Number(key.slice(3))].account = value;
        paint(state);
      },
      remove: function () {}
    });
  }

  root.CBEntryFix = { open: open };
})(typeof window !== 'undefined' ? window : globalThis);
