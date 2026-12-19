/* cap-finance-returns.js — CB Finance · Returns (round T3-P1-MONEY): COUNTRY-FIRST. An Indian shop downloads the GSTR-1 / GSTR-3B files the server
 * already builds, for the month chosen; an AU / AE shop is told which return applies (BAS · VAT return) and where it is prepared (CB Accounts › GST);
 * a country whose pack has no return is told so; no country → Settings › Country. Loaded by finance.html after cap-finance.js.
 *
 * ⭐ REUSE (CLAUDE.md rule 1, named in the PR): api('me') (the shop's country — the read Home and Settings make; no ledger needed: India's return is the
 * rail's) · shopReg (helpers.js: the shop's pack, CBRegulation — never a second `country === 'IN'` for words) · gstrDownload (helpers.js: THE ONE download,
 * lifted from cap-admin.js misTaxExport) · monthNames (helpers.js) · bkToday (cap-books.js, the shop's day) · CBAction (M64 — a press, one file) · the
 * page's .card / .act / .inp / .hint (no new look) · finDenied.
 * ⭐ ONE CALCULATION (rule 2): nothing is summed here. The files are the server's (routes/tax.js → tax-lines gstr1 · gstr3b, the one builder); AU BAS /
 * AE VAT201 are books-period.taxReturn → engines gst-returns.returnFor, painted in CB Accounts — this tab builds no second return and shows no figure.
 * ⭐ NEW PATHS (rule 4): RETURNS_TAB (this tab's state) · frMonths (the last twelve calendar months as a picker; the workshop's band has one typed month and
 * bkMonths is the fiscal year's names, not a picker) · frPaint.
 * ⚠️ A failure with a code (the api's 422 GSTR_REFUSED: no GSTIN, not India, composition) is painted by the ONE error card (helpers scrErr): the api's sentence, its next step and data-cb-error-code, with Try again; a failure with no code says "Could not read this month." (DW-01b).
 * OWNS      the Returns tab of CB Finance: the country's return, the server's files and words painted (frLoad · frMount · frMonths · frCard · frPaint · frGet)
 * CALLED BY public/finance.html (script tag) · public/app/cap-finance.js (frLoad · frMount). Not loaded by app.html
 * FLOW      finance.html opens Returns → api('me') (the shop's country) → frPaint: India downloads the GSTR files (gstrDownload), AU / AE are told where the return is prepared → Try again on a failure
 * CARD      15-tax-and-country-packs/gst-returns-bas-vat
 */
'use strict';

var RETURNS_TAB = { gen: 0, state: 'loading', err: null, code: null, pack: null, reg: null }; /* reg: CBTaxReg.read() — true · false · null (G1: only an owner's "not registered" drops the return words) */
var FR_SEE = 'Only the owner may see returns.';

/** CX0: the pack's words reach this page too, so the session carries the country */
function frKeepSessionCountry(code) {
  if (code && typeof SESSION !== 'undefined' && SESSION) SESSION.country = code;
}
/** the shop's country code, upper case, from the "me" answer; null when it names none */
function frCountryOf(reply) {
  var shop = (reply && reply.entity) || reply || {};
  return shop.country ? String(shop.country).toUpperCase() : null;
}
/** the Returns page's read: the shop's country and its tax pack (a late answer is dropped, an owner-only refusal is said in words) */
async function frLoad(quiet) {
  var generation = ++RETURNS_TAB.gen;
  if (!quiet) {
    RETURNS_TAB.state = 'loading';
    frPaint();
  }
  try {
    var reply = await api('me');
    if (generation !== RETURNS_TAB.gen) return;
    var code = frCountryOf(reply);
    RETURNS_TAB.code = code;
    RETURNS_TAB.pack = code ? shopReg(code) : null;
    RETURNS_TAB.reg = await CBTaxReg.read(); /* the ONE web reader; unknown keeps the tax words */
    frKeepSessionCountry(code);
    RETURNS_TAB.state = 'ready';
    ftNav();
  } catch (failure) {
    if (generation !== RETURNS_TAB.gen) return;
    if (failure && failure.status === 403) {
      finDenied(FR_SEE, 'Returns');
      return;
    }
    RETURNS_TAB.state = 'error';
    RETURNS_TAB.err = failure;
    frPaintError(document.getElementById('screen'), failure); /* painted in place, with the api's code */
    return;
  }
  frPaint();
}
function frRetry() {
  frLoad();
}

/** the running month and the eleven before it, newest first, from the shop's day — value YYYY-MM, label in the reader's month words (IN-F-08: the month in progress can be asked for, marked as running) */
function frMonths() {
  var today = bkToday(),
    y = Number(today.slice(0, 4)),
    monthNo = Number(today.slice(5, 7)),
    names = monthNames('short'),
    out = [];
  for (var index = 0; index < 12; index++) {
    var shownMonth = monthNo - index,
      shownYear = y;
    while (shownMonth < 1) {
      shownMonth += 12;
      shownYear -= 1;
    }
    out.push({ v: shownYear + '-' + String(shownMonth).padStart(2, '0'), label: names[shownMonth - 1] + ' ' + shownYear + (index === 0 ? ' · ' + tx('running') : '') });
  }
  return out;
}
function frCard(html, tid) {
  return '<div class="content"><div class="card" data-testid="' + tid + '" style="margin:0">' + html + '</div></div>';
}

/** India's return files (GSTR-1 and GSTR-3B), read from the rail: the month picker, the two file buttons greyed with the reason for a view-only login, the month's GST by head */
function frPaintRail(node) {
  var months = frMonths(),
    shut = viewOnlyLogin() ? viewOnlyMoneyWhy() : ''; /* M-F-03: a view-only login is refused the figures by the api; the file buttons are GREYED with that reason (one readiness state), never offered */
  var shutAttrs = shut ? ' aria-disabled="true" data-ready="no" disabled title="' + esc(shut) + '" style="opacity:.55;cursor:not-allowed"' : '';
  node.innerHTML = frCard(
    '<h2>' +
      esc(tx('GSTR-1 and GSTR-3B')) +
      '</h2><p>' +
      esc(tx('Read from the rail. Check in the offline tool before filing.')) +
      '</p>' +
      '<div id="fr_left" data-testid="fr-left-out"></div>' + /* IN-new-5: the server's left-out warning, above the month, the figures and both downloads */
      '<label style="display:flex;flex-direction:column;gap:4px;font-size:13.5px;font-weight:600">' +
      esc(tx('Month')) +
      '<select data-cbsid="FIN007-S01" class="inp" id="fr_month" data-testid="fr-month" onchange="frShow()">' +
      months
        .map(function (x) {
          return '<option value="' + esc(x.v) + '">' + esc(x.label) + '</option>';
        })
        .join('') +
      '</select></label>' +
      '<div class="supacts"><button data-cbsid="FIN007-B01" type="button" class="act" data-testid="fr-gstr1"' + shutAttrs + ' onclick="frGet(\'gstr1\',this)">' +
      esc(tx('GSTR-1 file')) +
      '</button>' +
      '<button data-cbsid="FIN007-B02" type="button" class="act quiet" data-testid="fr-gstr3b"' + shutAttrs + ' onclick="frGet(\'gstr3b\',this)">' +
      esc(tx('GSTR-3B file')) +
      '</button></div>' +
      (shut ? '<p class="hint" data-testid="fr-shut-why">' + esc(shut) + '</p>' : '') +
      '<div id="fr_view" data-testid="fr-view" role="status"></div>' +
      '<div id="fr_out" class="hint" role="status" data-testid="fr-out"></div>' +
      '<p class="hint" data-testid="fr-prepared">' +
      esc(tx('Prepared, not filed.')) +
      '</p>',
    'fr-gstr'
  );
  if (!shut) frShow(); /* IN-F-08: the running month's GST is on the screen as it opens (a view-only login is refused it, so it is not asked) */
}
/** a shop that said "not registered" has no return to lodge: its one card says so (the reader is CBTaxReg; unknown keeps the return words); true when painted */
function frPaintUnregistered(node) {
  if (CBTaxReg.showsTaxWords(RETURNS_TAB.reg)) return false;
  node.innerHTML = frCard('<h2 data-testid="fr-unregistered">' + esc(tx('No return to lodge')) + '</h2><p>' + esc(txf('This shop is not registered for {tax}, so there is no return to lodge.', { tax: packWord('taxName') || tx('tax') })) + '</p>', 'fr-none-registered');
  return true;
}
/** the read failed: the ONE failure card (scrErr): the api's sentence, next step, Try again and data-cb-error-code */
function frPaintError(node, failure) {
  if (!node) return;
  node.className = 'screen';
  node.innerHTML = frCard(scrErr(failure, tx('your country'), 'frRetry()'), 'fr-error');
}
/** no country is set: the one card that sends the owner to Settings to choose it */
function frPaintNoCountry(node) {
  node.innerHTML = frCard(
    '<h2>' +
      esc(tx('Country not set')) +
      '</h2><p>' +
      esc(tx('A return follows the country your shop keeps its books in.')) +
      '</p>' +
      '<a class="act" href="/settings.html#/country" data-testid="fr-country">' +
      esc(tx('Set the country')) +
      '</a>',
    'fr-nocountry'
  );
}
/** a country whose return is prepared in Accounts (the pack names it), or whose pack has no return yet */
function frPaintOther(node, pack) {
  if (pack && pack.returns && pack.returns.id) {
    node.innerHTML = frCard(
      '<h2 data-testid="fr-which">' +
        esc(pack.returns.short || pack.returns.id) +
        '</h2><p>' +
        esc(txf('{name}: prepared in Accounts, not here.', { name: pack.returns.name || pack.returns.id })) +
        '</p>' +
        '<a class="act" href="/accounts.html#gstclose" data-testid="fr-accounts">' +
        esc(tx('Open Accounts')) +
        '</a>',
      'fr-elsewhere'
    );
    return;
  }
  node.innerHTML = frCard(
    '<h2>' +
      esc(tx('No return built yet')) +
      '</h2><p data-testid="fr-none-why">' +
      esc(txf('Nothing is built for {country} yet.', { country: (pack && pack.name) || RETURNS_TAB.code })) +
      '</p>',
    'fr-none'
  );
}
/** the Returns screen drawn from RETURNS_TAB: loading, the read failed, no country set, the GST rail (frPaintRail), or the country pack's own return */
function frPaint() {
  /* unsaved-exempt: the one box is the month whose GST is shown and filed as a download; choosing a month writes nothing, so there is nothing typed to lose */
  var node = document.getElementById('screen');
  if (!node) return;
  node.className = 'screen';
  if (RETURNS_TAB.state === 'loading') {
    node.innerHTML = frCard('<div class="loadwrap"><span class="spin"></span>' + esc(tx('Loading…')) + '</div>', 'fr-loading');
    return;
  }
  if (RETURNS_TAB.state === 'error') {
    frPaintError(node, RETURNS_TAB.err);
    return;
  }
  if (!RETURNS_TAB.code) {
    frPaintNoCountry(node);
    return;
  }
  var pack = RETURNS_TAB.pack;
  if (frPaintUnregistered(node)) return;
  /* India's GSTR-1 / 3B are the RAIL's read (books-period.taxReturn refuses the ledgers for the IN pack the same way): the pack id decides, not a word */
  if (pack && packRegForm(pack.id).railReturn) {
    frPaintRail(node);
    return;
  }
  frPaintOther(node, pack);
}
/** one table row per tax head (CGST · SGST · IGST): on your sales · credit from purchases · to pay now · credit kept */
function frHeadRows(heads) {
  var cell = function (v) {
    return '<td style="text-align:end">' + esc(fmtMoney(v || 0)) + '</td>';
  };
  return heads
    .map(function (h) {
      return '<tr data-testid="fr-view-' + h.name.toLowerCase() + '"><th scope="row" style="text-align:start">' + esc(h.name) + '</th>' + cell(h.out) + cell(h.inp) + cell(h.pay) + cell(h.keep) + '</tr>';
    })
    .join('');
}
/**
 * IN-F-08 (walk IN 21 Nov): THIS MONTH'S GST BY HEAD, ON SCREEN, with the set-off preview — read only. Every figure is the server's (GET /api/tax/gstr?form=gstr3b: tax on sales, credit from purchases and
 * _cb.setoff, the engine's own CBPosting.gstSetOff in s.49 order); nothing is summed here. It posts nothing: the GST close stays closed until the month has ended.
 */
function frViewHTML(reply) {
  var body = reply || {},
    outputTax = (body.sup_details || {}).osup_det || {},
    credit = (body.itc_elg || {}).itc_net || {},
    setOff = (body._cb || {}).setoff;
  if (!setOff) return '<p class="hint" data-testid="fr-view-none">' + esc(tx('The set-off could not be worked out for this month.')) + '</p>';
  var heads = [
    { name: 'CGST', out: outputTax.camt, inp: credit.camt, pay: setOff.payable.cgst, keep: setOff.carried.cgst },
    { name: 'SGST', out: outputTax.samt, inp: credit.samt, pay: setOff.payable.sgst, keep: setOff.carried.sgst },
    { name: 'IGST', out: outputTax.iamt, inp: credit.iamt, pay: setOff.payable.igst, keep: setOff.carried.igst }
  ];
  var rows = frHeadRows(heads);
  var used = (setOff.utilised || [])
    .map(function (u) {
      return esc(txf('{from} credit {amount} set against {against}', { from: String(u.from).toUpperCase(), amount: fmtMoney(u.amount), against: String(u.against).toUpperCase() }));
    })
    .join(' · ');
  return (
    '<table class="tbl" data-testid="fr-view-table" style="width:100%;margin-top:10px"><thead><tr><th style="text-align:start">' + esc(tx('Tax')) + '</th><th style="text-align:end">' + esc(tx('On your sales')) +
    '</th><th style="text-align:end">' + esc(tx('Credit from purchases')) + '</th><th style="text-align:end">' + esc(tx('To pay now')) + '</th><th style="text-align:end">' + esc(tx('Credit kept')) + '</th></tr></thead><tbody>' +
    rows + '</tbody></table>' +
    (used ? '<p class="hint" data-testid="fr-view-setoff">' + used + '</p>' : '') +
    '<p class="hint" data-testid="fr-view-note">' + esc(txf('A preview from your bills of the month, credit used in this order: {order}. Nothing is posted; the tax close opens when the month has ended.', { order: [heads[2], heads[0], heads[1]].map(function (h) { return h.name; }).join(', ') })) + '</p>'
  );
}
/** the server's own warnings of this return (_cb.warnings, as sent), one line each; none sent = nothing drawn */
function frWarningsHtml(cb) {
  var lines = ((cb && cb.warnings) || []).map(frWarnWords).filter(Boolean);
  return lines.map(function (words) { return '<p class="hint" data-testid="fr-warning">' + esc(words) + '</p>'; }).join('');
}
/** the words of one warning: a plain sentence, or { words } as the api sends it */
function frWarnWords(one) {
  return String((one && one.words) || one || '');
}
/** the server's left-out warning for the answer in hand, above everything else on the screen (tax-left-out.js; nothing is counted here; none in the answer = none drawn) */
function frLeftOut(reply) {
  var slot = document.getElementById('fr_left');
  if (slot) slot.innerHTML = taxLeftOutHtml(taxLeftOutOf(reply)) + frWarningsHtml(reply && reply._cb);
}
/** the month chosen, on screen: the server's GSTR-3B read, painted by frViewHTML (a late answer for another month is dropped) */
async function frShow() {
  var select = document.getElementById('fr_month'),
    box = document.getElementById('fr_view');
  if (!select || !box) return;
  var month = select.value,
    seen = (RETURNS_TAB.viewGen = (RETURNS_TAB.viewGen || 0) + 1);
  box.innerHTML = '<div class="hint">' + esc(tx('Loading…')) + '</div>';
  try {
    var reply = await api('taxGstr', { query: { month: month, form: 'gstr3b' } });
    if (seen !== RETURNS_TAB.viewGen) return;
    box.innerHTML = frViewHTML(reply);
    frLeftOut(reply);
  } catch (failure) {
    if (seen !== RETURNS_TAB.viewGen) return;
    frLeftOut(null);
    box.innerHTML = '<div data-testid="fr-view-failed">' + scrErr(failure && failure.code ? failure : { message: tx('Could not read this month.') }, tx('this month'), 'frShow()') + '</div>'; /* DW-01b: a refusal (422 GSTR_REFUSED: no GSTIN, not India, composition) is painted by the ONE error card with the api's sentence, next step and code (data-cb-error-code), never our own words over it */
  }
}
/** BE-F-03: the plain reason a figure differs, from what the server's check names (place_of_supply · supply → place; cgst · sgst · igst · cess → split; every other figure → value) */
function frReasonOf(what) {
  var key = String(what || '');
  if (/^(place_of_supply|supply)$/.test(key)) return 'place';
  if (/^(cgst|sgst|igst|cess|csamt)$/.test(key)) return 'split';
  return 'value';
}
/** BE-F-03: the bills the server's check disagrees with, ONE line per reason (never one long line per bill): the reason, how many, which bills (the first four). A bill's own number is read off the server's sentence ("Bill C1/…:"). Items with no named differences pass through as the server's own words. */
function frTaxDiffers(items) {
  var order = ['place', 'split', 'value'],
    group = { place: [], split: [], value: [] },
    plain = [];
  (items || []).forEach(function (item) {
    var diffs = item && item.differences;
    if (!diffs || !diffs.length) {
      var said = typeof item === 'string' ? item : item && (item.words || item.says);
      if (said) plain.push(String(said));
      return;
    }
    var named = /^Bill (.+?):/.exec(String(item.words || '')),
      label = named ? named[1] : tx('a bill'),
      seen = {};
    diffs.forEach(function (d) {
      var reason = frReasonOf(d && d.what);
      if (!seen[reason]) {
        seen[reason] = true;
        group[reason].push(label);
      }
    });
  });
  var words = {
    place: 'State of supply (inside or outside your state) differs from the server check ({n}): {bills}.',
    split: 'The CGST, SGST and IGST split differs from the server check ({n}): {bills}.',
    value: 'The taxable value or total differs from the server check ({n}): {bills}.'
  };
  var lines = order
    .filter(function (reason) { return group[reason].length; })
    .map(function (reason) {
      var bills = group[reason];
      return txf(words[reason], { n: bills.length, bills: bills.slice(0, 4).join(', ') + (bills.length > 4 ? txf(' and {m} more', { m: bills.length - 4 }) : '') });
    });
  if (lines.length) lines.push(tx('The file carries the figures as issued. Look at these bills before you file.'));
  return plain.concat(lines);
}
/** BE-F-03: the period totals the file holds, read from the download's own _cb (summary for GSTR-1, net for GSTR-3B), never summed here → '' when the file carries none */
function frTotalsHtml(cb) {
  cb = cb || {};
  var text = '';
  if (cb.summary) text = txf('Invoices {i} · Credit notes {n} · Taxable value {taxable} · Tax {tax}', { i: cb.summary.invoices, n: cb.summary.notes, taxable: fmtMoney(cb.summary.taxable || 0), tax: fmtMoney(cb.summary.tax || 0) });
  else if (cb.net && cb.net.total != null) text = txf('Net tax in this file {tax}', { tax: fmtMoney(cb.net.total) });
  return text ? '<p data-testid="fr-totals" style="margin:6px 0 0">' + esc(text) + '</p>' : '';
}
/** what the return says beside its figures: the tax the server's check does not reproduce (one line per reason, frTaxDiffers), the e-invoice warning, and the bills reversed after filing (their credit-note rows, the server's own sentences) → [sentence] */
function frNotes(cb) {
  cb = cb || {};
  var said = [];
  function addNote(item) {
    var t = typeof item === 'string' ? item : item && (item.words || item.says);
    if (t) said.push(String(t));
  }
  frTaxDiffers(cb.tax_differs).forEach(function (line) { said.push(line); });
  if (cb.einvoice) addNote(cb.einvoice);
  (cb.reversed || []).forEach(addNote);
  return said;
}
function frNotesHtml(cb) {
  var said = frNotes(cb);
  if (!said.length) return '';
  return '<ul class="hint" data-testid="fr-notes" style="margin:6px 0 0;padding-left:18px">' + said.slice(0, 5).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + (said.length > 5 ? '<li>' + esc(txf('{n} more in the file', { n: said.length - 5 })) + '</li>' : '') + '</ul>';
}
/** one press, one file: the server's JSON saved as gstr1-YYYY-MM.json / gstr3b-YYYY-MM.json (helpers.js gstrDownload) */
function frGet(form, btn) {
  var node = document.getElementById('fr_month'),
    month = node ? node.value : null;
  if (!month) return;
  var cb = null;
  return CBAction.run(
    btn,
    function () {
      return gstrDownload(month, form, function (reply) { cb = reply && reply._cb; if (cb && cb.typed_not_in_return) frLeftOut(reply); });
    },
    {
      key: 'fr-' + form,
      out: 'fr_out',
      failed: tx('Could not build the file'),
      done: tx('Downloaded'),
      outcome: function (name) {
        var element = document.getElementById('fr_out');
        if (element) element.innerHTML = esc(tx('Saved as') + ' ' + name) + frTotalsHtml(cb) + frNotesHtml(cb);
      }
    }
  );
}
function frMount(frame) {
  var node = document.getElementById('screen');
  if (!node) return;
  ftNav();
  frPaint();
  if (!frame) frLoad(RETURNS_TAB.state === 'ready');
}

/* ── the return chips the Cash tab's head shows (moved from cap-finance-cash.js, behaviour unchanged): what the next return owes and what the ledgers owe from before it; the server's figures and the pack's words ── */
/** the GST chips of the head: what the next return owes, and (own line) what the ledgers owe from before its period — none when nothing is payable */
function fcGstChips(reply) {
  var chips = [];
  if (reply.gst && Number(reply.gst.payable_minor) > 0) chips.push({ tid: 'fc-gst', text: fcReturnChip(reply.gst, reply.currency) });
  var earlier = reply.gst && reply.gst.earlier;
  if (earlier && Number(earlier.payable_minor) > 0) {
    if (earlier.returns && earlier.returns.length) {
      /* FW-30: the late return is named with its own date, like the BAS page; what no return holds is its own line, never dated */
      earlier.returns.forEach(function (item) {
        chips.push({ tid: 'fc-gst-earlier-' + item.period, text: fcLateReturnChip(reply.gst, item, reply.currency) });
      });
      if (Number(earlier.other_minor) > 0) chips.push({ tid: 'fc-gst-earlier', text: fcOnNoReturnChip(reply.gst, earlier.other_minor, reply.currency) });
    } else chips.push({ tid: 'fc-gst-earlier', text: fcEarlierChip(reply.gst, reply.currency) });
  }
  return chips;
}
/** FW-30: a finished period's return the books still owe — the BAS page's own words: form short · period · figure · its due date · overdue */
function fcLateReturnChip(g, item, cur) {
  return (g.short || '') + ' ' + item.label + ' ' + bkMoney(item.payable_minor, cur) + ' · ' + tx('due') + ' ' + bkDate(item.due_date) + (item.overdue ? ' · ' + tx('overdue') : '');
}
/** FW-30: what the ledgers owe that no return holds (an opening balance or tax dated outside the periods) — said so, with no due date made up for it */
function fcOnNoReturnChip(g, minor, cur) {
  return (packWord('taxName') || g.short) + ' ' + tx('owing, on no return') + ' ' + bkMoney(minor, cur);
}
/** the return chip: the pack's word (gst.short) · the figure · its date and whether it is inside the window — or, with no date (the pack would not guess), the server's sentence */
function fcReturnChip(g, cur) {
  var when = g.due_date ? bkDate(g.due_date) + (g.counted ? '' : ' · ' + tx('after this window')) : g.why || tx('due date not known');
  return g.short + ' ' + bkMoney(g.payable_minor, cur) + ' · ' + when;
}
/** ONE-FIGURE: what the ledgers owe from BEFORE the return's period (an opening balance or earlier periods) — its own line, the server's figure, no due date made up for it */
function fcEarlierChip(g, cur) {
  var e = g.earlier;
  return (packWord('taxName') || g.short) + ' ' + tx('owing from before') + ' ' + (e.before ? shopDay(e.before) : tx('this period')) + ' · ' + bkMoney(e.payable_minor, cur) + ' · ' + tx('due date not recorded');
}
