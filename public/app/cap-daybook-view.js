/* cap-daybook-view.js — the DAY BOOK's "View as" switch and its ledger filter (ACC-464, BKS002; 5 Dec 2026 decision P-08: all four formats behind one remembered switch, one shared row design, a filter by classification with its total).
 * ID        BKS002
 * OWNER     cb-accounting
 * RISK      plain
 * CARD      14-accounting/books
 * OWNS      View as (A Table · B Words · C List · D Accounts) — the one gist line CBList draws under each entry, per mode, remembered per person on this device · the Ledger filter (a choice of the accounts present on the entries held) and its strip
 * CALLED BY cap-books.js (bkDvMount: gist · bkDvRowsShown: rows · bkDaybook: mount); loaded by accounts-start.js
 * FLOW      pick a mode → localStorage → the list repaints (CBList refresh) · pick a ledger → rows narrow to the entries that touch it → ONE ledger read (booksLedger, limit 1) → the strip says the server's closing balance
 * ⭐ NO SECOND LIST: CBList stays the one renderer; this file only chooses the words of the gist line. ⭐ NOTHING IS ADDED HERE: the filter's figure is the ledger's own closing_minor over the range (the Ledgers page reads the same route); the entries' amounts come from bkDvGist, the page's one reader.
 *   D is today's line (every account with its amount). A is the account names only, the account the entry is counted as first; B says it in one sentence; C is the counted-as account alone.
 */
(function (root) {
  'use strict';
  var KEY = 'cb.db.viewas',
    MODES = [['A', 'Table'], ['B', 'Words'], ['C', 'List'], ['D', 'Accounts']],
    state = { ledger: '' };
  /** the remembered mode (this device); D, today's line, until a person picks another */
  function mode() {
    var saved = '';
    try { saved = root.localStorage.getItem(KEY) || ''; } catch (failure) { root.console.warn('day book view: the saved choice could not be read', failure); }
    return MODES.some(function (item) { return item[0] === saved; }) ? saved : 'D';
  }
  function setMode(value) {
    try { root.localStorage.setItem(KEY, value); } catch (failure) { root.console.warn('day book view: the choice could not be saved', failure); }
    if (root.BK && root.BK.dv && root.BK.dv.api) root.BK.dv.api.refresh();
  }
  /** the gist line of one entry in the chosen mode; `base` is the page's own D line */
  function gist(entry, currency, base) {
    var chosen = mode(), parts = root.bkDvGist(entry);
    if (chosen === 'D' || chosen === 'A' || !parts.length) return base(entry, currency); /* A draws through html() (the row template); its text stays today's line */
    if (chosen === 'C') return parts[0].name;
    if (chosen === 'B') return root.txf('Counted as {a} {m} {s}', { a: parts[0].name, m: root.bkMoney(parts[0].amt, currency), s: root.tx(parts[0].cr > 0 ? 'Cr' : 'Dr') });
    return parts.map(function (item) { return item.name; }).join(' · ');
  }
  /** the gist line as trusted markup for CBList's gistHtml: A is the reason BIG, then small: A the account it is counted as, B the words (counted as, amount, side), C nothing, D today's line (P-08) */
  function html(entry, currency, base) {
    var chosen = mode();
    if (chosen === 'D') return root.esc(gist(entry, currency, base));
    var parts = root.bkDvGist(entry), reason = entry.narration || root.bkDvParty(entry) || (parts[0] || {}).name || '', small = function (testid, text) { return ' <small data-testid="' + testid + '" style="color:var(--grey)">' + root.esc(text) + '</small>'; };
    if (chosen === 'C') return '<b data-testid="db-reason">' + root.esc(reason) + '</b>';
    return '<b data-testid="db-reason">' + root.esc(reason) + '</b>' + (chosen === 'B' ? small('db-words', gist(entry, currency, base)) : small('db-class', parts.length ? parts[0].name : ''));
  }
  /** an entry touches this ledger when one of its lines carries the code */
  function touches(entry, code) {
    return (entry.lines || []).some(function (item) { return String(item.code) === String(code); });
  }
  /** the entries the Ledger filter keeps (all of them when none is picked) */
  function rows(all) {
    return state.ledger ? all.filter(function (entry) { return touches(entry, state.ledger); }) : all;
  }
  /** the accounts present on the entries held, by code: [[code, name]] */
  function ledgers(entries) {
    var seen = {};
    (entries || []).forEach(function (entry) { (entry.lines || []).forEach(function (item) { seen[String(item.code)] = item.name; }); });
    return Object.keys(seen).sort().map(function (code) { return [code, seen[code]]; });
  }
  function select(id, code, label, options, chosen) {
    return '<select class="inp sm" id="' + id + '" data-cbsid="' + code + '"' + root.bkMountAttribute('CMP041') + ' data-testid="' + id.replace(/_/g, '-') + '" aria-label="' + root.esc(label) + '" style="max-width:min(22em,100%)">' +
      options.map(function (item) { return '<option value="' + root.esc(item[0]) + '"' + (item[0] === chosen ? ' selected' : '') + '>' + root.esc(item[1]) + '</option>'; }).join('') + '</select>';
  }
  /** the strip under the switch: the server's closing balance of the picked ledger over the range (one read), or nothing */
  async function strip(host) {
    var box = host.querySelector('[data-testid="db-ledger-strip"]');
    if (!box) return;
    if (!state.ledger) { box.textContent = ''; return; }
    var book = root.BK.dv, want = state.ledger;
    try {
      var reply = await root.api('booksLedger', { params: { account: want }, query: { from: book.range.from, to: book.range.to, limit: 1 } });
      if (state.ledger !== want) return;
      var shown = rows(book.r.entries || []).length;
      box.textContent = root.txf('{n} entries touch {a}; its balance at the end of this range: {m}', { n: shown, a: (reply.account && reply.account.name) || want, m: root.bkDrCr(reply.closing_minor, reply.currency) });
    } catch (failure) {
      root.bkQuiet('daybook-ledger-strip', failure);
      box.textContent = '';
    }
  }
  /** the two controls and the strip, drawn once above the list */
  function mount(host) {
    if (!host || !root.BK || !root.BK.dv) return;
    state.ledger = '';
    host.innerHTML = '<span class="mut" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' + root.esc(root.tx('View as')) + ' ' +
      select('db_viewas', 'CMP041-S01', root.tx('View as'), MODES.map(function (item) { return [item[0], item[0] + ' · ' + root.tx(item[1])]; }), mode()) +
      select('db_ledger', 'CMP041-S01', root.tx('Ledger'), [['', root.tx('Every ledger')]].concat(ledgers(root.BK.dv.r.entries).map(function (item) { return [item[0], item[0] + ' ' + item[1]]; })), '') +
      '<span class="sub" data-testid="db-ledger-strip" style="font-size:var(--fs-1)"></span></span>';
    host.querySelector('#db_viewas').onchange = function (event) { setMode(event.target.value); };
    host.querySelector('#db_ledger').onchange = function (event) {
      state.ledger = event.target.value;
      root.BK.dv.api.refresh();
      strip(host);
    };
  }
  root.CBDayView = { mount: mount, gist: gist, html: html, rows: rows, mode: mode, modes: MODES, ledgers: ledgers, touches: touches };
})(typeof window !== 'undefined' ? window : globalThis);
