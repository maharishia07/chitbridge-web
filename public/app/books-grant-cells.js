/**
 * books-grant-cells.js — ACC-176 part of books-grant-view.js: how ONE cell of a books read is painted.
 *
 * OWNS      the cell painters of the firm's books view: figure (the one switch by column kind), the money, Dr/Cr, change, party and risk cells, and the two notes under the list (what is highlighted, how risk is counted)
 * CALLED BY books-grant-view.js (the parts and the parent share one kit object, root.CBBooksGrantKit)
 * FLOW      kit.figure(row, column) → the cell's html or text; every number is the server's, painted in the answer's currency
 * CARD      04-network/ACC-176-AUDITOR-GRANT
 *
 * Computes nothing: a figure is the server's, a risk list is books-grant-filters.js's. Loaded before books-grant-view.js (network.html).
 */
(function (root) {
  'use strict';
  var grantKit = root.CBBooksGrantKit; /* created by books-grant-reports.js, which loads first */
  grantKit.riskNote = riskNote;
  grantKit.minorWords = minorWords;
  grantKit.riskWords = riskWords;
  root.CBBooksGrantCells = Object.assign(root.CBBooksGrantCells || {}, { riskWhy: riskWhy });
  grantKit.figure = figure;
  /** NET005-P05: under the Day book, the fixed hours and day counts the Risk column and its filters use (one sentence; not a setting) */
  function riskNote(report) {
    if (report.k !== 'daybook' || grantKit.viewState.since) return '';
    return '<style>.bv-risk{border:0;font:inherit;cursor:pointer;display:inline-block;min-width:1.6em;text-align:center;border-radius:10px;padding:0 6px;background:var(--amber-t);color:var(--amber-i);font-weight:600}.bv-risknote{margin:6px 0;color:var(--muted);font-size:var(--fs-1,13px)}</style><div class="bv-risknote" data-cbsid="NET005-P05" data-testid="bv-risk-note">' + esc(grantKit.words('Risk counts one point for each of: recorded after the period end · over 7 days late · at a weekend · after hours (8 pm to 7 am) · a round sum (multiple of 100) · no narration.')) + '</div>';
  }
  /** a figure in the answer's currency, the way the books screens paint it (CBBooksActing.money) */
  function minorWords(minor) {
    return root.CBBooksActing.figure(minor, (grantKit.viewState.answer && grantKit.viewState.answer.currency) || (root.CBBooksActing.current() || {}).currency);
  }
  /** the tax word (GST, VAT) of the CLIENT's country (the answer's), never the firm page's own: the ONE reader for every figure the firm shows */
  function taxWord(answer) {
    var read = answer || grantKit.viewState.answer || {};
    return typeof root.packWord === 'function' ? root.packWord('taxName', read.country) || '' : '';
  }
  grantKit.taxWord = taxWord;
  /** a group key (trade_debtors, gst_and_statutory) as words */
  function groupWords(key) {
    var tax = taxWord();
    var ACRONYMS = ['gst', 'vat', 'tds', 'tcs', 'payg', 'abn', 'bas']; /* YE-F-13: a tax name is capitals whichever country's page this is (the client's, not the firm's) */
    var text = String(key).split('_').map(function (part) { return tax && part === tax.toLowerCase() ? tax : ACRONYMS.indexOf(part) >= 0 ? part.toUpperCase() : part; }).join(' ');
    return grantKit.words(text.charAt(0).toUpperCase() + text.slice(1));
  }
  /** the JET rules an entry trips (the filters file's riskOf, read with the period and currency on screen) */
  function riskWords(e) {
    var F = root.CBBooksGrantFilters;
    return F ? F.riskOf(e, grantKit.viewState.period, grantKit.viewState.answer && grantKit.viewState.answer.currency, grantKit.viewState.answer && grantKit.viewState.answer.country) : [];
  }
  /** "1 risk" / "3 risks": the shell's txn (Intl.PluralRules of the reader's locale, the catalogue's one/other forms); English one/other when the page has no txn */
  function riskCount(n) {
    return typeof root.txn === 'function' ? root.txn('{count} risk', '{count} risks', n) : n + (n === 1 ? ' risk' : ' risks');
  }
  var riskSeq = 0; /* the running number that gives each drawn Risk count its own id */
  /** the Risk cell: the count, with the rules it counts as its title and as words for a reader; none = a dash */
  function riskCell(row) {
    var list = row.risk_list || [];
    riskSeq += 1; /* a control carries an id (acc-176): one per drawn count */
    return list.length ? '<button type="button" id="bv_risk_' + riskSeq + '" class="bv-risk" data-cbsid="NET005-P04" data-testid="bv-risk" aria-label="' + esc(riskCount(list.length) + ': ' + list.join(', ')) + '" title="' + esc(list.join(', ')) + '" onclick="event.stopPropagation();CBBooksGrantCells.riskWhy(this)">' + list.length + '</button>' : '—';
  }
  /** P2-9: pressing the count says WHICH of the six rules this entry trips (the same words as the hover title, one toast; a touch screen has no hover) */
  function riskWhy(node) {
    var list = (node && node.getAttribute('title')) || '';
    if (typeof root.toast === 'function') root.toast(riskCount(list ? list.split(', ').length : 0) + ': ' + list);
  }
  /** a cell, by its column: a kind (risk, mark, money …) or a name says how it is painted; the rest is the server's value as words */
  function figure(row, column) {
    var value = row[column[0]];
    var painted = kindCell(row, column, value);
    return painted !== undefined ? painted : plainCell(row, column, value);
  }
  /** the cells a column kind decides (undefined when the kind says nothing: the column name or the value then decides) */
  function kindCell(row, column, value) {
    var kind = column[2];
    if (kind === 'risk') return riskCell(row);
    if (kind === 'explain') return grantKit.explainCell(row);
    if (kind === grantKit.PCT) return pctCell(value, column[0] === 'change_bp' ? (row.prior_net_minor != null ? row.prior_net_minor : row.prior_minor) : false, row.currency);
    if (column[0] === 'change_minor') return changeCell(row, value);
    if (kind === grantKit.DRCR) return isBlank(value) ? '—' : esc(drCrWords(value));
    if (kind === grantKit.MONEY) return narrowLabel(row, column, moneyCell(row, column[0], value));
    return helperCell(row, column, value);
  }
  /** basis points as a percent: a change (was = its base), or a share (was = false), which has no limit */
  function pctCell(value, was, currency) {
    return (value == null ? '' : was === false ? CBUiMoney.sharePercent(value) : CBUiMoney.changePercent(value, true, was, currency)) || '—'; /* RW1-07: the one percent rule, app/ui-money.js */
  }
  /** no value to paint: nothing or the empty text */
  function isBlank(value) {
    return value == null || value === '';
  }
  /** the cells that are a helper's chip: my mark, my bookmark, the evidence */
  function helperCell(row, column, value) {
    var kind = column[2], state = grantKit.viewState;
    if (kind === 'mark') return state.mk.chip(row.entry_id);
    if (kind === 'flag') return state.fl ? state.fl.chip(row.entry_id, grantKit.flagLabel(row)) : ''; /* CMP066: my own bookmark; never the client's, never the mark */
    if (column[0] === 'lock_note') return value || '—'; /* html built from the server's trail, each line escaped */
    if (column[0] === 'party_ref') return partyCell(row, value); /* one painter: the party · ref, and under it who posted it when an adviser did */
    if (kind === 'evidence') return state.ev ? state.ev.chip(row) : '—'; /* CMP062: what stands behind the row (cap-evidence.js); the same chip as the shop Day book, 'No receipt' for a no-source entry (a firm cannot attach in S1), so owner, firm and auditor read the same */
    return undefined;
  }
  /** any other value: blank or a dash when nothing, a day as the shop's day, a key as words, else the text */
  function plainCell(row, column, value) {
    if (value == null || value === '') return row._total ? '' : '—';
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return root.shopDay(value); /* any day, whatever the column is called */
    return /^[a-z]+(_[a-z]+)+$/.test(String(value)) && column[0] !== 'name' ? groupWords(value) : String(value); /* a key (payment_received, soft_locked) as words */
  }
  /** the Party · ref cell (html, so escaped here): the text, and a second line saying who made the entry (V2-03: the one formatter's sentence, CBBooksActing.madeByWords, as it is) */
  function partyCell(row, v) {
    var text = v == null || v === '' ? '—' : String(v), by = row.posted_by_words ? '<div class="sub" data-testid="bv-posted-by">' + esc(String(row.posted_by_words)) + '</div>' : '';
    return esc(text) + by;
  }
  /** W21: on a phone the aged table is a card of values, so each aged figure names its bucket ("1–30 A$220.00"); on a wide screen the column head does that */
  function narrowLabel(row, column, painted) {
    var narrow = typeof root.matchMedia === 'function' && root.matchMedia('(max-width: 600px)').matches;
    var aged = /^age_/.test(column[0]) || (column[0] === 'balance_minor' && grantKit.viewState.report === 'dues');
    return narrow && painted && aged ? grantKit.words(column[1]) + ' ' + painted : painted;
  }
  /** the P&L's Change: a signed amount, with a quiet dot (and a word for a reader) when it is over the server's threshold; html, escaped here */
  function changeCell(row, v, side) {
    if (v == null || v === '') return '—';
    var dot = row.change_over ? '<span class="bv-over-dot" data-cbsid="NET005-P02" role="img" aria-label="' + esc(grantKit.words('Highlighted')) + '" title="' + esc(grantKit.words('Highlighted')) + '">●</span> ' : '';
    return dot + esc((Number(v) > 0 ? '+' : '') + minorWords(v) + (side ? '\u00a0' + grantKit.words(side) : ''));
  }
  /** a net balance in words: the amount, then Dr (debit) or Cr (credit); nil is 0 with neither */
  function drCrWords(minor) {
    var n = Number(minor);
    return minorWords(String(Math.abs(n))) + (n ? ' ' + grantKit.words(n > 0 ? 'Dr' : 'Cr') : '');
  }
  /** a money cell: a nil debit or credit is blank; a supplier's balance is what is owed (no minus) */
  function moneyCell(row, key, value) {
    var nothing = isBlank(value);
    if (key === 'profit_minor' && nothing) return '—'; /* none sent: a dash, as the owner's Month lock */
    if (key === 'sales_minor' && nothing) return grantKit.words('No income');
    if ((key === 'dr_minor' || key === 'cr_minor') && (nothing || String(value) === '0')) return '';
    if (/^age_/.test(key)) return agedMoney(key, value);
    return minorWords(owedValue(row, key, value)) + paidAheadWords(row, key, value);
  }
  /** a supplier's balance is what is owed, so no minus; every other value as it came */
  function owedValue(row, key, value) {
    return (row.side === 'supplier' || isPaidAhead(row, key, value)) && key === 'balance_minor' ? String(Math.abs(Number(value))) : value;
  }
  /** DUES-CREDIT-SIDE-1: a customer whose balance is a minus paid more than the bill: the shop owes THEM */
  function isPaidAhead(row, key, value) {
    return key === 'balance_minor' && row.side === 'customer' && Number(value) < 0;
  }
  /** the words after such an amount (never a bare minus) */
  function paidAheadWords(row, key, value) {
    return isPaidAhead(row, key, value) ? ' ' + grantKit.words('paid ahead') : '';
  }
  /** an aged bucket: an empty one is blank, as the leaders print it (W21); one never read is a dash */
  function agedMoney(key, value) {
    if (value == null) return '—';
    return Number(value) === 0 ? '' : minorWords(value);
  }
})(typeof window !== 'undefined' ? window : globalThis);
