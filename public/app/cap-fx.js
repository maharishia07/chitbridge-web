/* cap-fx.js — FOREIGN CURRENCY (FX1, 2026-10-14): CB Accounts › Setup › Rates, and Month lock's "Foreign balances" line.
 * A foreign bill posts at the rate of ITS day; a rate is evidence the owner types or imports (CSV) — the server never fetches one and never assumes one.
 * A bill with no rate waits on Waiting, named ("No USD rate for 14 Oct — add it in Accounts › Rates"); it posts once the rate is here.
 *
 * ── WHAT IS REUSED (CLAUDE.md rule 1) ────────────────────────────────────────────────────────────────────────────────────────────
 *   · the rates ARE CBList (app/list-ctl.js): search, the source filter, sort, cards at 390 px, only the rows scroll
 *   · each write (add · import · revalue) goes through CBAction.run (M64, accounts-shell.js); the server's `may` greys the button WITH its sentence
 *   · a field row is Move in's miRow (cap-move-in.js); every amount is bkMoney / bkDrCr (M36 / M25, cap-books.js); dates bkDate
 *   · every figure — the rate, the revaluation, the gain or loss — is the server's (lib/fx-rates over CBPosting fxRevaluation); nothing is computed here
 * ── WHAT IS NEW, AND WHY ──────────────────────────────────────────────────────────────────────────────────────────────────────────
 *   fxView · fxPaint · fxList · fxAdd* · fxImport · fxLockLine · fxRevalue — nothing kept exchange rates or revalued a foreign balance before.
 *   Flow: FX (Foreign currency) steps 1–3, docs/process/flows.json.
 * Better than Xero / QuickBooks (a rate feed you cannot see the source of, revaluation as a report you re-run) because every entry NAMES the rate it used
 * (typed, imported or official, and its day), a missing rate is a named wait — never a silent guess — and the revaluation is two sealed entries that come back.
 
 * OWNS      foreign-currency rates: the Rates screen (typed or imported day rates, the revaluation button) and Month lock's foreign-balances line
 * CARD      16-finance/cb-finance
 * CALLED BY (loaded by) public/accounts.html · 2 tests
 */
'use strict';
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    booksFxRates: { m: 'GET', p: '/api/books/fx-rates', ok: 'y' } /* anyone who reads the books: the rates, ready, may.add, the pack's rule */,
    booksFxRateAdd: { m: 'POST', p: '/api/books/fx-rates', ok: 'y' } /* owner: one rate (insert-only; a newer row for the day corrects it) */,
    booksFxImport: { m: 'POST', p: '/api/books/fx-rates/import', ok: 'y' } /* owner: a CSV of rates — good rows in, bad rows named */,
    booksFxRevalue: { m: 'GET', p: '/api/books/fx-revalue', ok: 'y' } /* owner: the open foreign balances at the closing rate (Month lock) */,
    booksFxRevaluePost: { m: 'POST', p: '/api/books/fx-revalue', ok: 'y' } /* owner: post the revaluation and its reversal */
  });
}

var FX_VIEW = { r: null, err: '', add: null, gen: 0, lk: null };
var FX_SOURCE = { manual: 'Typed', import: 'Imported', official: 'Official' };

/* ── the view (BK.views.rates) ── */
function fxView(body) {
  FX_VIEW.add = null;
  FX_VIEW.err = '';
  body.innerHTML =
    '<div data-testid="fx" class="fx"><div id="fx_bar"></div><div id="fx_form"></div><div id="fx_rows" data-testid="fx-rows" style="min-height:240px"></div></div>';
  fxLoad();
}
/** read the rate list from the server and repaint, ignoring an answer that a newer read has overtaken */
function fxLoad() {
  var generation = ++FX_VIEW.gen;
  return CBPageMore.readAllPages(function (next, limit) { return api('booksFxRates', { query: { page: next || 1, limit: limit } }); }, 'rates').then( /* PG-3: every page, following `next` */
    function (reply) {
      if (generation !== FX_VIEW.gen) return;
      FX_VIEW.r = reply || {};
      FX_VIEW.lk = null; /* reviews7 EL-10 M2: new rates change the revaluation figure; never show the cached one */
      FX_VIEW.err = '';
      fxPaint();
    },
    function (failure) {
      if (generation !== FX_VIEW.gen) return;
      FX_VIEW.r = null;
      FX_VIEW.err = bkWhy(failure, tx('Could not be read'));
      fxPaint();
    }
  );
}
function fxMay() {
  return (FX_VIEW.r && FX_VIEW.r.may && FX_VIEW.r.may.add) || { may: false, why: FX_VIEW.err || null };
}
/** the toolbar markup: Add rate and Import CSV (greyed with the reason when the viewer may not add rates), the reason, and the tax-rate rule note */
function fxBarHtml(permission, rule) {
  var disabledAttr = permission.may ? '' : ' disabled title="' + esc(permission.why || '') + '"';
  return (
    '<div class="supacts" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">' +
    '<button data-cbsid="BKS025-B01" type="button" data-testid="fx-add" onclick="fxAddOpen()"' +
    disabledAttr +
    '>' +
    esc(tx('Add rate')) +
    '</button>' +
    '<label class="act" data-testid="fx-import-label" style="cursor:pointer' +
    (permission.may ? '' : ';opacity:.6;pointer-events:none') +
    '">' +
    esc(tx('Import CSV')) +
    '<input data-cbsid="BKS025-I01" type="file" accept=".csv,text/csv" data-testid="fx-import" onchange="fxImport(this)" style="display:none"' +
    (permission.may ? '' : ' disabled') +
    '></label></div>' +
    (!permission.may && permission.why ? '<div data-testid="fx-why" style="color:var(--grey);font-size:var(--fs-1);margin-bottom:8px">' + esc(permission.why) + '</div>' : '') +
    (rule.official_name
      ? '<div data-testid="fx-rule" title="' +
        esc(rule.tax_rate_rule || '') +
        '" style="color:var(--grey);font-size:var(--fs-1);margin-bottom:8px">' +
        esc(txf('Tax value uses the {name}.', { name: rule.official_name })) +
        '</div>'
      : '')
  );
}
/** paint the toolbar (add-rate form, disabled with the reason when the viewer may not add rates) */
function fxPaint() {
  var bar = document.getElementById('fx_bar');
  if (!bar) return;
  var permission = fxMay(),
    reply = FX_VIEW.r || {},
    rule = reply.rule || {};
  bar.innerHTML = fxBarHtml(permission, rule);
  if (FX_VIEW.err && !FX_VIEW.r) {
    document.getElementById('fx_rows').innerHTML = '<div class="err" data-testid="fx-err" style="color:var(--warn-2)">' + esc(FX_VIEW.err) + '</div>';
    return;
  }
  fxList();
}
/* the rates table: day · currency · rate · source · reference */
function fxColumns(currency) {
  return [
    fxCol('date', tx('Day'), 1, 120, { sort: 'date' }, function (row) {
      return bkDate(row.date);
    }),
    fxCol('from', tx('Currency'), 1, 100, { sort: 'from' }, function (row) {
      return row.from;
    }),
    fxCol('rate', tx('Rate'), 1, 170, { num: true }, function (row) {
      return '1 ' + row.from + ' = ' + row.rate + ' ' + (row.to || currency);
    }),
    fxCol('source', tx('Source'), 2, 110, { hfilter: 'source' }, function (row) {
      return tx(FX_SOURCE[row.source] || row.source);
    }),
    fxCol('ref', tx('Reference'), 3, 220, {}, function (row) {
      return row.source_ref || '';
    })
  ];
}
/** one column of the rates table: its key, heading (already through tx), priority, width, any extra settings, and how a row fills its cell */
function fxCol(key, label, prio, width, extra, cell) {
  return Object.assign({ key: key, label: label, prio: prio, w: width, cell: cell }, extra);
}

/* the one filter: by source */
function fxFilters() {
  return [
    {
      key: 'source',
      label: tx('Source'),
      all: tx('Every source'),
      options: Object.keys(FX_SOURCE).map(function (item) {
        return { v: item, label: tx(FX_SOURCE[item]) };
      }),
      match: function (row, value) {
        return row.source === value;
      }
    }
  ];
}

/* newest first (the server order) or by currency */
function fxSorts() {
  return [
    {
      key: 'date',
      label: tx('Newest first'),
      cmp: function () {
        return 0;
      }
    },
    {
      key: 'from',
      label: tx('Currency'),
      cmp: function (left, right) {
        return String(left.from).localeCompare(String(right.from)) || String(right.date).localeCompare(String(left.date));
      }
    }
  ];
}

/* the rates: CBList — day · currency · rate · source · reference; newest first (the server's order) */
function fxList() {
  var el = document.getElementById('fx_rows');
  if (!el) return;
  var reply = FX_VIEW.r || {},
    rows = reply.rates || [],
    currency = reply.currency || '';
  CBList.reset('fx-rates');
  CBList.mount(el, {
    key: 'fx-rates',
    t: tx,
    rows: function () {
      return rows;
    },
    id: function (row) {
      return row.rate_id;
    },
    rowTid: function (row) {
      return 'fx-row-' + row.from + '-' + row.date;
    },
    columns: fxColumns(currency),
    defaultCols: ['date', 'from', 'rate', 'source', 'ref'],
    filters: fxFilters(),
    sorts: fxSorts(),
    search: function (row) {
      return [row.date, row.from, row.rate, row.source, row.source_ref].join(' ');
    },
    empty: { title: tx("No rates yet. Add the day's rate.") }
  });
}

/* W-48 (5 Dec): the form's example comes from THIS shop's own rate list (its newest rate), never a fixed rupee example on an Australian shop; no rate yet = no number */
function fxExample() {
  var rows = (FX_VIEW.r && FX_VIEW.r.rates) || [], newest = rows.slice().sort(function (older, newer) { return String(newer.date).localeCompare(String(older.date)); })[0];
  return newest ? { from: String(newest.from || ''), rate: String(newest.rate || '') } : { from: '', rate: '' };
}

/* ── add one rate (the one write, M64) ── */
function fxAddOpen() {
  var node = document.getElementById('fx_form');
  if (!node) return;
  FX_VIEW.add = { err: '' };
  var today = bkToday();
  node.innerHTML =
    '<div data-testid="fx-form" style="max-width:420px;margin-bottom:10px">' + /* unsaved-blur-ok: filter the day only asks for a suggested rate, nothing is saved */
    miRow(tx('Day'), '<input data-cbsid="BKS025-I02" class="inp" type="date" data-cbdate id="fx_date" data-testid="fx-date" value="' + esc(today) + '" onchange="fxSuggest()" style="width:auto;max-width:100%">') +
    miRow(tx('Currency'), '<input data-cbsid="BKS025-I03" class="inp" id="fx_cur" data-testid="fx-cur" maxlength="3" placeholder="' + esc(fxExample().from) + '" oninput="fxSuggest()" style="width:6em;text-transform:uppercase">') +
    miRow(
      txf('Rate in {c}', { c: (FX_VIEW.r && FX_VIEW.r.currency) || '' }),
      '<input data-cbsid="BKS025-I04" class="inp" id="fx_rate" data-testid="fx-rate" inputmode="decimal" placeholder="' + esc(fxExample().rate) + '" style="width:9em">'
    ) +
    miRow(
      tx('Source'),
      '<select data-cbsid="BKS025-S01" class="inp" id="fx_src" data-testid="fx-src" style="min-width:0;max-width:100%"><option value="manual">' +
        esc(tx('Typed')) +
        '</option><option value="official">' +
        esc(tx('Official')) +
        '</option></select>'
    ) +
    miRow(
      tx('Reference'),
      '<input data-cbsid="BKS025-I05" class="inp" id="fx_ref" data-testid="fx-ref" maxlength="120" placeholder="' + esc(tx('Where it came from')) + '" style="width:100%">'
    ) +
    '<div id="fx_hint" data-testid="fx-hint" style="color:var(--ink-2,#555);font-size:var(--fs-1)"></div>' +
    '<div id="fx_ferr" data-testid="fx-form-err" style="color:var(--warn-2);font-size:var(--fs-1)"></div>' +
    '<div style="display:flex;gap:8px;margin-top:6px"><button data-cbsid="BKS025-B02" type="button" class="supact-pri" data-testid="fx-save" onclick="fxAddSave(this)">' +
    esc(tx('Save rate')) +
    '</button>' +
    '<button data-cbsid="BKS025-B03" type="button" data-testid="fx-cancel" onclick="fxAddCancel()">' +
    esc(tx('Cancel')) +
    '</button></div></div>';
}
/**
 * ACC-377 (d) — a day with no rate (a weekend, a holiday): the server NAMES the newest earlier rate and its day; the owner reads it and types the rate to use it.
 * Nothing is filled in and nothing is saved on its own — a suggestion is words, the rate is the owner's entry. The sentence and the figures are the server's.
 */
function fxSuggest() {
  var dayKey = fxVal('fx_date'),
    currency = fxVal('fx_cur').toUpperCase(),
    hint = document.getElementById('fx_hint');
  if (!hint) return;
  hint.textContent = '';
  if (!dayKey || currency.length !== 3) return;
  var asked = dayKey + currency;
  FX_VIEW.asked = asked;
  api('booksFxRates', { query: { from: currency, suggest_for: dayKey, limit: 1 } }).then(
    function (reply) {
      var near = reply && reply.suggestion;
      if (FX_VIEW.asked !== asked || !near) return;
      hint.textContent = txf('No {c} rate for {d}. The last one was {r} on {e} — type it below to use it.', { c: currency, d: bkDate(dayKey), r: near.rate, e: bkDate(near.date) });
    },
    function () {}
  );
}
function fxAddCancel() {
  FX_VIEW.add = null;
  var node = document.getElementById('fx_form');
  if (node) node.innerHTML = '';
}
function fxVal(id) {
  var el = document.getElementById(id);
  return el ? String(el.value || '').trim() : '';
}
/** send the typed rate to the server through the one action runner */
function fxAddSave(btn) {
  var body = { date: fxVal('fx_date'), currency: fxVal('fx_cur').toUpperCase(), rate: fxVal('fx_rate'), source: fxVal('fx_src') || 'manual' };
  if (fxVal('fx_ref')) body.source_ref = fxVal('fx_ref');
  CBAction.run(
    btn,
    function () {
      return api('booksFxRateAdd', { body: body });
    },
    {
      key: 'fx-add',
      busy: tx('Saving…'),
      outcome: function (r) {
        var x = (r && r.rate) || {};
        toast(txf('{c} rate for {d} saved.', { c: x.from || body.currency, d: bkDate(x.date || body.date) }));
        fxAddCancel();
        fxLoad();
      },
      onFail: function (words) {
        var e = document.getElementById('fx_ferr');
        if (e) e.textContent = words;
      }
    }
  );
}
/* ── import a CSV: date · currency · rate (· source · source_ref) — the server checks each row and names the bad ones ── */
function fxImport(input) {
  var file = input && input.files && input.files[0];
  if (!file) return;
  var label = document.querySelector('[data-testid="fx-import-label"]');
  file.text().then(function (text) {
    CBAction.run(
      label,
      function () {
        return api('booksFxImport', { body: { csv: text, file_name: file.name } });
      },
      {
        key: 'fx-import',
        busy: tx('Importing…'),
        outcome: function (r) {
          var bad = (r && r.refused) || [];
          toast(txf('{n} rates added.', { n: (r && r.added) || 0 }) + (bad.length ? ' ' + txf('Line {l}: {w}', { l: bad[0].line, w: bad[0].why }) : ''));
          input.value = '';
          fxLoad();
        },
        onFail: function (words) {
          toast(words);
          input.value = '';
        }
      }
    );
  });
}

/* ── Month lock: the foreign balances of the month to lock next — revalue first, then lock (cap-books bkLockRowsPaint calls this) ── */
function fxLockMonth() {
  var view = (typeof BK !== 'undefined' && BK.lk) || {},
    info = view.info || {};
  var rows = view.rows || {};
  for (var count = 1; count <= 12; count++) {
    var key = view.fy + '|' + count,
      x = info[key];
    if (x && x.lock && x.lock.may && ['soft_locked', 'hard_locked'].indexOf(rows[key]) < 0) return { fy: view.fy, p: count };
  }
  return null;
}
/** the foreign-balance line for the current month: ask the server, then fxLockPaint draws what it said */
function fxLockLine() {
  var host = document.getElementById('lk_fx'),
    month = fxLockMonth();
  if (!host) return;
  if (!month || !bkIsOwner() || (typeof CBBooksActing !== 'undefined' && CBBooksActing.current())) { /* l16 fable2 R2-3: the FX preview is the owner's own door (held back from every grant, the api's GRANT_HELD_BACK): in any acting seat the page does not ask and says nothing */
    host.innerHTML = '';
    return;
  }
  var k = month.fy + '|' + month.p;
  if (FX_VIEW.lk && FX_VIEW.lk.k === k && FX_VIEW.lk.r) return fxLockPaint(host, FX_VIEW.lk.r);
  FX_VIEW.lk = { k: k, r: null };
  api('booksFxRevalue', { query: { fiscal_year: month.fy, period: month.p } }).then(
    function (reply) {
      if (FX_VIEW.lk && FX_VIEW.lk.k === k) {
        FX_VIEW.lk.r = reply || {};
        fxLockPaint(host, FX_VIEW.lk.r);
      }
    },
    function () {
      host.innerHTML = '';
    }
  );
}
/** draw the foreign-balance revaluation line from the server answer (gain or loss, what is missing, who may post) */
function fxLockPaint(host, lock) {
  var rows = lock.rows || [];
  if (!lock.ready || (!rows.length && !(lock.missing || []).length)) {
    host.innerHTML = '';
    return;
  } /* no foreign balance: nothing to say (fine collapses) */
  var functionalCurrency = lock.functional,
    permission = (lock.may && lock.may.post) || { may: false, why: lock.why };
  var word = fxLockWords(lock, functionalCurrency);
  host.innerHTML =
    '<div data-testid="lk-fx" style="border:1px solid var(--line,#ddd);border-radius:8px;padding:8px 10px">' +
    '<div style="font-weight:700">' +
    esc(tx('Foreign balances')) +
    '</div>' +
    '<div data-testid="lk-fx-words" style="font-size:var(--fs-1)">' +
    esc(word) +
    '</div>' +
    rows
      .map(function (x) {
        return CBList.nextRow(
          [esc(x.party || x.code || '') + ' · ' + esc(bkMoney(Math.abs(x.balance_txn_minor), x.txn_currency)), esc(bkDrCr(x.diff_minor, functionalCurrency))],
          [120]
        );
      })
      .join('') +
    fxLockWhy(lock, permission) +
    fxLockRevalueButton(lock, permission) +
    '</div>';
}
/** the sentence on the revaluation line: revalued (with the entry number), the gain or loss at the closing rate, or already at it */
function fxLockWords(lock, functionalCurrency) {
  var gain = Number(lock.gain_minor || 0);
  if (lock.posted) return txf('Revalued — {no}', { no: lock.posted.entry_no });
  if (!gain) return tx('At the closing rate already');
  return txf(gain > 0 ? 'Gain {a} at the closing rate' : 'Loss {a} at the closing rate', { a: bkMoney(Math.abs(gain), functionalCurrency) });
}
/** why the viewer may not revalue, when they may not and nothing is posted yet */
function fxLockWhy(lock, permission) {
  if (permission.may || !permission.why || lock.posted) return '';
  return '<div data-testid="lk-fx-why" style="color:var(--grey);font-size:var(--fs-1)">' + esc(permission.why) + '</div>';
}
/** the Revalue button (greyed with the reason when the viewer may not post); none once it is posted */
function fxLockRevalueButton(lock, permission) {
  if (lock.posted) return '';
  return (
    '<button data-cbsid="BKS025-B04" type="button" data-testid="lk-fx-revalue" style="margin-top:6px"' +
    (permission.may ? ' onclick="fxRevalue(this)"' : ' disabled title="' + esc(permission.why || '') + '"') +
    '>' +
    esc(tx('Revalue')) +
    '</button>'
  );
}
/** post the revaluation for the current month through the one action runner */
function fxRevalue(btn) {
  var month = fxLockMonth();
  if (!month) return;
  CBAction.run(
    btn,
    function () {
      return api('booksFxRevaluePost', { body: { fiscal_year: month.fy, period: Number(month.p) } });
    },
    {
      key: 'fx-revalue',
      busy: tx('Revaluing…'),
      outcome: function (r) {
        toast(txf('Revalued — {no}. It comes back on {d}.', { no: (r && r.entry_no) || '', d: bkDate((r && r.reverses_on) || '') }));
        FX_VIEW.lk = null;
        fxLockLine();
      },
      onFail: function (words) {
        toast(words);
      }
    }
  );
}
