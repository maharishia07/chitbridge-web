/* app/country-lab-page-rows.js — Country Lab rows: the page's own code.
 * ID        CLB001
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the side-by-side table: the row list, each row's verdict, the rows painted, the row's popup and the live tax-id check
 * CALLED BY country-lab.html (<script src>, same place the inline script sat; fourth of the page's own files)
 * FLOW      facts → verdictOf (CBCountryCompare) → rowHTML → paintRows; a Details press → openRowDetail → the labs' one popup
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';

/** every row of the table: its key and its name, in the order the shop reads them */
var ROWS = [
  ['currency', 'Currency'],
  ['fy', 'Financial year'],
  ['scheme', 'Tax scheme'],
  ['kinds', 'Supply kinds'],
  ['invoice', 'Tax invoice'],
  ['taxid', 'Tax id'],
  ['returns', 'The return'],
  ['ledgers', 'Chart of accounts'],
  ['words', 'Statement words'],
  ['retention', 'Keep records for'],
  ['kept', 'Records the law names'],
  ['payheads', 'Tax heads paid'],
  ['zones', 'Time zones'],
  ['formats', 'Dates and numbers'],
  ['voucher', 'Voucher numbers'],
  ['setup', 'Country setup asks']
];
/** CTRY-49: what the compare module needs from this page's readers (money, symbol, month) - the facts themselves come from the packs */
var COMPARE_READER = { money: fromMinor, symbol: symbolOf, month: monthName };
/** CTRY-49 · a row's verdict, part by part (CBCountryCompare): "Same", or "Changes: ₹ → A$ · same rule: 2 decimals" */
function verdictOf(key, fromFacts, toFacts) {
  if (!fromFacts || !toFacts) return { same: false, chip: '<span class="chip warn">no pack</span>', word: 'no pack', rows: [] };
  var comparison = CBCountryCompare.line(key, fromFacts, toFacts, COMPARE_READER),
    lead = comparison.same ? 'Same' : 'Changes:';
  return {
    same: comparison.same,
    rows: comparison.rows,
    word: comparison.text,
    chip: '<span class="vline ' + (comparison.same ? 'ok' : 'bad') + '"><b>' + lead + '</b>' + esc(comparison.text.slice(lead.length)) + '</span>'
  };
}
/** the Details button of one row (the key rides in a data attribute, the handler is constant) */
function detailsButtonHTML(key, name) {
  return (
    '<td class="means"><button data-cbsid="CLB001-B03" type="button" class="btn" data-testid="cl-more-' + key +
    '" data-key="' + key + '" onclick="openRowDetail(this.dataset.key)" aria-label="Details: ' + esc(name) + '">Details</button></td>'
  );
}
/** one row of the table: the row's name, both countries' one-line values, the part-by-part verdict and the Details button */
function rowHTML(item, factsFrom, factsTo, verdict) {
  var key = item[0],
    left = key === 'ledgers' ? ledgerCell(factsFrom, factsTo, 'from') : cellHTML(key, factsFrom),
    right = key === 'ledgers' ? ledgerCell(factsTo, factsFrom, 'to') : cellHTML(key, factsTo);
  if (key === 'taxid') {
    left += idCheckHTML('from');
    right += idCheckHTML('to');
  }
  return (
    '<tr data-row="' + key + '" data-testid="cl-row-' + key + '" class="' + (verdict.same ? 'same' : 'different') + '">' +
    '<td class="k">' + esc(item[1]) + '</td>' +
    '<td class="v from" data-side="' + esc(countryName(labState.from)) + '">' + left + '</td>' +
    '<td class="v to" data-side="' + esc(countryName(labState.to)) + '">' + right + '</td>' +
    '<td class="verdict" data-testid="cl-verdict-' + key + '">' + verdict.chip + '</td>' +
    detailsButtonHTML(key, item[1]) + '</tr>'
  );
}
/** CL2 #8 — the same rows collapse under one line, so the eye lands on the changes; the button opens them (and stays open across repaints) */
function sameFoldHTML(sameNames) {
  if (!sameNames.length) return '';
  return (
    '<tr class="samefold" data-testid="cl-samefold"><td colspan="5"><button data-cbsid="CLB001-B04" type="button" class="btn" data-testid="cl-samefold-btn" onclick="toggleSame()">' +
    sameNames.length + (sameNames.length === 1 ? ' row is' : ' rows are') + ' the same · ' + (labState.showSame ? 'hide' : 'show') +
    '</button><span class="hint">' + esc(sameNames.join(' · ')) + '</span></td></tr>'
  );
}
/** the table body: every row painted with its folds hidden, the unchanged rows named under one line, both column heads worded */
function paintRows() {
  var factsFrom = FACTS.from,
    factsTo = FACTS.to,
    body = document.getElementById('rows-body'),
    verdicts = ROWS.map(function (item) {
      return verdictOf(item[0], factsFrom, factsTo);
    }),
    sameNames = ROWS.filter(function (item, at) {
      return verdicts[at].same;
    }).map(function (item) {
      return item[1];
    });
  document.getElementById('th-from').textContent = 'Registered · ' + countryName(labState.from);
  document.getElementById('th-to').textContent = 'Registering · ' + countryName(labState.to);
  body.className = labState.showSame ? 'showsame' : '';
  body.innerHTML =
    withFolds('hide', function () {
      return ROWS.map(function (item, at) {
        return rowHTML(item, factsFrom, factsTo, verdicts[at]);
      }).join('');
    }) + sameFoldHTML(sameNames);
}
/** CTRY-49 · what ChitBridge does about a row - one sentence per row, in the shopkeeper's words (the pack's facts are read, never worded here) */
var CB_DOES = {
  currency: 'Every amount is kept in the smallest unit of this money and shown with its symbol. Nothing is converted.',
  fy: 'Month locks, the year close and the reports follow this year.',
  scheme: 'The bill splits its tax into these heads and the books post each head to its own ledger.',
  kinds: 'Each line carries a supply kind; the kind sets the rate and whether the credit is kept.',
  invoice: 'The bill becomes a tax invoice when this rule says so, carrying the fields it must carry.',
  taxid: 'The setup step checks the number as you type, with this rule.',
  returns: 'The return is prepared from the posted ledgers, box by box. Filing it stays with the shop.',
  ledgers: 'The chart of accounts is made from the pack when the books open.',
  words: 'The statements are headed in this country\'s own words.',
  retention: 'Books and bills are kept at least this long; the purge waits.',
  kept: 'Each record the law names is kept for its own period.',
  payheads: 'A return pays these heads to the authority.',
  zones: 'The shop\'s day opens and closes in its own time zone.',
  formats: 'Dates and numbers print the way people there read them.',
  voucher: 'Every voucher takes the next number in its own series, in this shape.',
  setup: 'The setup step asks these four and starts each one from the pack.'
};
/** one line of the popup's part table: the part, both countries' values (none when silent) and whether it changes */
function partRowHTML(row) {
  var left = row.from.value == null ? 'none' : row.from.value,
    right = row.to.value == null ? 'none' : row.to.value;
  return '<tr class="' + (row.same ? 'same' : 'different') + '"><td>' + esc(row.name) + '</td><td>' + esc(left) + '</td><td>' + esc(right) + '</td><td>' + (row.same ? 'Same' : 'Changes') + '</td></tr>';
}
/** CTRY-49 · the popup's part table: each part of the row, both countries' values, and whether it changes */
function partsTable(verdict, fromName, toName) {
  if (!verdict.rows.length) return '';
  return (
    '<table class="cmp-parts" data-testid="cl-parts"><thead><tr><th>Part</th><th>' + esc(fromName) + '</th><th>' + esc(toName) + '</th><th></th></tr></thead><tbody>' +
    verdict.rows.map(partRowHTML).join('') +
    '</tbody></table>'
  );
}
/** CTRY-49 · the popup body of one row: the verdict, the parts, both countries' full values (every fold open), what it means and what ChitBridge does */
function rowDetailHTML(key, factsFrom, factsTo, verdict) {
  var fromName = countryName(labState.from),
    toName = countryName(labState.to);
  var side = function (facts, other, which, name) {
    var inner = key === 'ledgers' ? ledgerCell(facts, other, which) : cellHTML(key, facts);
    return '<section class="rd-side" data-testid="cl-detail-' + which + '"><h4>' + esc(name) + '</h4>' + inner + '</section>';
  };
  return withFolds('open', function () {
    return (
      '<p class="rd-verdict" data-testid="cl-detail-verdict">' + verdict.chip + '</p>' +
      partsTable(verdict, fromName, toName) +
      '<div class="rd-sides">' + side(factsFrom, factsTo, 'from', fromName) + side(factsTo, factsFrom, 'to', toName) + '</div>' +
      '<p data-testid="cl-detail-means"><b>What it means for the shop</b><br>' + esc(meaning(key, factsFrom, factsTo, verdict.same)) + '</p>' +
      '<p data-testid="cl-detail-does"><b>What ChitBridge does</b><br>' + esc(CB_DOES[key] || '') + '</p>'
    );
  });
}
/** CTRY-49 · the row's full detail in the labs' one popup (CBLabKit.popup): Esc, the x and a press outside close it */
function openRowDetail(key) {
  var factsFrom = FACTS.from,
    factsTo = FACTS.to,
    row = ROWS.filter(function (item) {
      return item[0] === key;
    })[0];
  if (!row) return;
  var title = row[1] + ' · ' + countryName(labState.from) + ' vs ' + countryName(labState.to);
  if (!factsFrom || !factsTo) {
    CBLabKit.popup(title, function (body) {
      body.innerHTML = '<p data-testid="cl-detail-nopack">No pack on this side: the books never open on a guess.</p>';
    }, 'cl-detail');
    return;
  }
  var verdict = verdictOf(key, factsFrom, factsTo);
  CBLabKit.popup(title, function (body) {
    body.innerHTML = rowDetailHTML(key, factsFrom, factsTo, verdict);
  }, 'cl-detail');
}
/** the "N rows are the same" button: show or hide the unchanged rows */
function toggleSame() {
  labState.showSame = !labState.showSame;
  paintRows();
}

/* ── the live tax-id check: typed on the row, answered by the pack's own checker ───────────────────────────── */
var IDS = { from: '', to: '' };
/** the box under the Tax id row of one side: what the pack's checker answers to what is typed (the side rides in a data attribute) */
function idCheckHTML(side) {
  var taxId = taxIdOf(PACKS[side]);
  if (!taxId || !taxId.check) return '';
  return (
    '<div class="idck"><input data-cbsid="CLB001-I04" type="text" placeholder="type a ' + esc(taxId.name) + '" value="' + esc(IDS[side]) +
    '" data-testid="cl-id-' + side + '" data-side="' + side + '" oninput="idCheck(this.dataset.side, this.value)">' +
    '<span id="idres-' + side + '" data-testid="cl-idres-' + side + '">' + idResult(side, IDS[side]) + '</span></div>'
  );
}
/** the pack checker's answer to what was typed, as a chip (a quiet hint while nothing is typed) */
function idResult(side, typed) {
  var taxId = taxIdOf(PACKS[side]);
  if (!taxId || !taxId.check || !String(typed || '').trim()) return '<span class="hint">checked as you type</span>';
  var answer = taxId.check(typed);
  return answer.ok
    ? '<span class="chip ok">valid ' + esc(taxId.name) + (answer.shown ? ' · ' + esc(answer.shown) : '') + '</span>'
    : '<span class="chip bad">' + esc(answer.why || 'not valid') + '</span>';
}
/** a keystroke in a tax-id box repaints only its answer, never the box (a rebuilt input loses its caret) */
function idCheck(side, typed) {
  IDS[side] = typed;
  document.getElementById('idres-' + side).innerHTML = idResult(side, typed);
}
