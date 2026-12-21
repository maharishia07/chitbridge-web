/* app/country-lab-page-cells.js — Country Lab cells: the page's own code.
 * ID        CLB001
 * OWNER     cb-country
 * RISK      plain
 * OWNS      the table's cells painted from the facts: the fold, the one plain line per row, the pack rows, the chart-of-accounts diff and the "what it means" lines
 * CALLED BY country-lab.html (<script src>, same place the inline script sat; third of the page's own files)
 * FLOW      facts → cellHTML(key, facts) → one plain line, the legal detail behind a fold (never rewritten, never dropped)
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/country-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
'use strict';

/* ── the pack rows the lab added (CTRY-39): one plain line, the detail behind the fold ─────────────────────── */
/** CTRY-39 · a pack's silence on one of those rows, said on the row (never filled in) */
var NONE_IN_PACK = 'none in the pack';
/** Keep records for: the years, in the engine's words */
function retentionCell(facts) {
  return facts.retention ? '<b>' + esc(facts.retention) + '</b>' : NONE_IN_PACK;
}
/** Records the law names: the first two kinds on the line, all of them and the citation behind the fold */
function keptCell(facts) {
  var kept = facts.kept.list;
  if (!kept.length) return NONE_IN_PACK;
  var detail = kept.map(function (item) {
    return esc(item.kind) + ': ' + esc(item.n) + ' ' + item.unit;
  });
  var shown = kept.slice(0, 2).map(function (item) {
    return esc(item.kind) + ' <b>' + esc(item.n) + '</b> ' + item.unit;
  });
  return shown.join(' · ') + (kept.length > 2 ? ' · +' + (kept.length - 2) + ' more' : '') + fold('why', list(detail) + cite(facts.kept.cite));
}
/** Tax heads paid: the heads a return pays; the optional ones named in the fold */
function payHeadsCell(facts) {
  var heads = facts.payheads.heads,
    optional = facts.payheads.optional;
  if (!heads.length) return NONE_IN_PACK;
  return '<b>' + heads.map(esc).join(' · ') + '</b>' + (optional.length ? fold('why', '<div>' + optional.map(esc).join(' · ') + ' only when the shop uses it</div>') : '');
}
/** Time zones: the engine's short list, every zone behind the fold */
function zonesCell(facts) {
  var zones = facts.zones.all;
  if (!zones.length) return NONE_IN_PACK;
  /* CTRY-49: the table keeps one short line - the first two zones and a count; the popup writes them all */
  if (FOLDS.mode === 'hide' && zones.length > 2) return esc(zones.slice(0, 2).join(', ')) + ' · +' + (zones.length - 2) + ' more';
  return esc(facts.zones.words || zones.join(', ')) + (zones.length > 1 ? fold('why · ' + zones.length + ' zones', list(zones.map(esc))) : '');
}
/** Dates and numbers: a sample date on the line, a sample number and the format tag in the fold */
function formatsCell(facts) {
  var formats = facts.formats;
  if (!formats.tag) return NONE_IN_PACK;
  var detail = [formats.numbers ? 'a number: ' + esc(formats.numbers) : null, 'format ' + esc(formats.tag)].filter(Boolean);
  return '<b>' + esc(formats.dates) + '</b>' + fold('why', list(detail));
}
/** Voucher numbers: the shape in plain words, the format and the series behind the fold */
function voucherCell(facts) {
  var voucher = facts.voucher;
  if (!voucher.format) return NONE_IN_PACK;
  var detail = ['format ' + esc(voucher.format)].concat(voucher.series.length ? ['series: ' + voucher.series.map(esc).join(' · ')] : []);
  return CBLabKit.plain(voucher.format) + fold('why', list(detail));
}
var PACK_ROW_CELLS = { retention: retentionCell, kept: keptCell, payheads: payHeadsCell, zones: zonesCell, formats: formatsCell, voucher: voucherCell };
/** CTRY-39 · one cell of those rows: one plain line, the detail behind the fold */
function packRowCell(key, facts) {
  var make = PACK_ROW_CELLS[key];
  return make ? make(facts) : '';
}
/** CTRY-39 · what each of those rows means for the shop */
function packRowMeaning(key) {
  switch (key) {
    case 'retention':
      return 'How long the books and bills are kept, and the purge waits for it.';
    case 'kept':
      return 'Which records the law names, and for how long.';
    case 'payheads':
      return 'The tax heads a return pays to the authority.';
    case 'zones':
      return "The shop\'s day opens and closes in its own time zone.";
    case 'formats':
      return 'Dates and numbers are written the way people there read them.';
    case 'voucher':
      return 'Every voucher number follows this shape; each kind has its own series.';
  }
  return '';
}

/* ── the rows, painted from the facts ──────────────────────────────────────────────────────────────────────── */
/** a bulleted list of already-escaped html items (nothing when there are none) */
function list(items) {
  return items.length
    ? '<ul>' +
        items
          .map(function (item) {
            return '<li>' + item + '</li>';
          })
          .join('') +
        '</ul>'
    : '';
}
/** the "why" fold: closed by default; carries the legal detail and its citation (CL2 #5 — one plain line per cell, the rest behind this) */
function fold(summary, inner) {
  if (!inner || FOLDS.mode === 'hide') return '';
  if (FOLDS.mode === 'open') return '<div class="why-open"><div class="hint"><b>' + esc(summary) + '</b></div>' + inner + '</div>';
  return '<details class="why"><summary>' + esc(summary) + '</summary>' + inner + '</details>';
}
/**
 * CTRY-49: how a fold is painted. 'details' (everywhere else on the page) is the closed fold it always was; 'hide' (a row of the table) keeps
 * ONE short line and leaves the legal detail out; 'open' (the row's popup) writes it all out.
 */
var FOLDS = { mode: 'details' };
/** build html with the folds painted one way ('details' · 'hide' · 'open'), then put the way back */
function withFolds(mode, build) {
  var before = FOLDS.mode;
  FOLDS.mode = mode;
  try {
    return build();
  } finally {
    FOLDS.mode = before;
  }
}
/** a pack's citation as a quiet line (nothing when it names none) */
function cite(source) {
  return source ? '<div class="hint">' + esc(source) + '</div>' : '';
}

/* ── ⭐ ONE PLAIN LINE PER CELL (CL2 #5, the owner: "assume they cannot read") ──────────────────────────────── */
/* Each cell returns the line, then fold('why', …) with the legal detail — the pack's own `why` and `cite` words, never rewritten. Nothing is
   dropped: everything the CL1 cell said is still here, behind the fold. A pack's silence is still said on the row ("none in the pack"), never filled in. */
/** Currency: the code and decimals on the line; the bill's rounding and the line-tax rule behind the fold */
function currencyCell(facts) {
  var currency = facts.currency,
    why = [];
  why.push(currency.round ? 'the bill total rounds to ' + esc(currency.round) : 'the pack names no invoice rounding');
  if (currency.lineRound) why.push("each line's tax " + esc(currency.lineRound.replace(/_/g, ' ')));
  return '<b>' + esc(currency.code) + '</b> · ' + currency.decimals + ' decimal' + (currency.decimals === 1 ? '' : 's') + fold('why', list(why));
}
/** Financial year: the month it starts in; how the year is written behind the fold */
function yearCell(facts) {
  var written = facts.fy.label === 'split' ? 'written across two years (2026-27)' : 'written as one year (2026)';
  return '<b>' + esc(monthName(facts.fy.startMonth)) + '</b> start' + fold('why', '<div>' + written + '</div>');
}
/** Tax scheme: its name and heads on the line; how the supply splits and the rates on the menu behind the fold */
function schemeCell(facts) {
  var scheme = facts.scheme,
    reasons = [];
  reasons.push(
    scheme.supply === 'state'
      ? 'split by state: same state → two heads, another state → one'
      : 'decided at the border: one head at home, nothing charged across it'
  );
  reasons.push('rates on the menu: ' + esc(scheme.rates.join(' · ')) + '%' + (scheme.standard != null ? ' · standard ' + esc(scheme.standard) + '%' : ''));
  return '<b>' + esc(scheme.scheme) + '</b> · heads ' + esc(scheme.heads.join(' · ')) + fold('why', list(reasons));
}
/** one supply kind inside the fold: its name, whether the credit is kept, where it is reported, its reason and its citation */
function kindWhyHTML(kind) {
  return (
    '<b>' + esc(kind.name) + '</b> · credit ' + (kind.credit ? 'kept' : 'not claimable') +
    (kind.at ? ' · reported at ' + esc(kind.at) : '') +
    '<div class="hint">' + esc(kind.why) + '</div>' + cite(kind.cite)
  );
}
/** Supply kinds: each kind and its rate on the line; the credit, the report box and the citation behind the fold */
function kindsCell(facts) {
  /* CL2 #7 — plain words: "India: each item's own GST rate decides." (a pack with no kinds reads the line's slab rate) */
  if (!facts.kinds.length) return esc(countryName(facts.id)) + ": each item's own " + esc(facts.scheme.scheme) + ' rate decides.';
  var line = facts.kinds
    .map(function (item) {
      return '<b>' + esc(item.name.replace(/ supply$/i, '')) + '</b> ' + esc(item.rate) + '%';
    })
    .join(' · ');
  return line + fold('why', list(facts.kinds.map(kindWhyHTML)));
}
/** the tax-invoice thresholds the pack states, one plain phrase each (nothing when it states none) */
function invoiceThresholdWhy(thresholds, code, taxIdName) {
  var why = [];
  if (!thresholds) return why;
  if (thresholds.from_minor != null) why.push('a tax invoice from ' + fromMinor(thresholds.from_minor, code) + ' (incl. tax)');
  if (thresholds.buyer_identity_from_minor != null) why.push("the buyer's identity or " + esc(taxIdName) + " from " + fromMinor(thresholds.buyer_identity_from_minor, code));
  if (thresholds.simplified_upto_minor != null) why.push('a simplified invoice up to ' + fromMinor(thresholds.simplified_upto_minor, code) + ' (a non-registrant: always)');
  if (thresholds.within_days != null) why.push('issued within ' + esc(thresholds.within_days) + ' days');
  return why;
}
/** the invoice's language rule in one phrase */
function invoiceLanguageWhy(language) {
  if (!language) return 'language: the pack states no language rule';
  var request = language.records_on_request
    ? '; ' + esc(String(language.records_on_request).toUpperCase()) + ' on request, at the ' + esc(language.translation_cost) + "'s cost"
    : '';
  return 'language: ' + (language.english_accepted ? 'English accepted' : 'as the pack says') + request;
}
/** everything behind the Tax invoice fold: thresholds, e-invoice, language and the fields the invoice must carry */
function invoiceWhy(facts) {
  var invoice = facts.invoice,
    code = facts.currency.code;
  var why = invoiceThresholdWhy(invoice.thresholds, code, facts.taxid.name);
  if (invoice.einvoice) why.push('e-invoice (IRN) above ' + fromMinor(invoice.einvoice.above_minor, code) + ' turnover from ' + esc(invoice.einvoice.from));
  why.push(invoiceLanguageWhy(invoice.language));
  if (invoice.must && invoice.must.length) why.push('it must carry ' + invoice.must.length + ' things: ' + invoice.must.map(esc).join('; '));
  else if (!invoice.must) why.push('the pack lists no invoice fields');
  return why;
}
/** the Tax invoice line: what THIS cart needs, else the pack's threshold, else its e-invoice band, else a plain "none" */
function invoiceLine(invoice, code) {
  if (invoice.kind) {
    var kind = invoice.kind;
    var issue = kind.issue ? ', ' + esc(kind.issue) : '';
    return 'this cart: ' + (kind.required ? 'a <b>' + esc(kind.kind || 'tax') + '</b> invoice' + issue : 'no tax invoice needed');
  }
  if (invoice.thresholds && invoice.thresholds.from_minor != null) return 'a tax invoice from ' + fromMinor(invoice.thresholds.from_minor, code);
  if (invoice.einvoice) return 'e-invoice (IRN) above ' + fromMinor(invoice.einvoice.above_minor, code) + ' turnover';
  return 'no tax-invoice thresholds in the pack';
}
/** Tax invoice: this cart's invoice kind on the line; thresholds, e-invoice, language and required fields behind the fold */
function invoiceCell(facts) {
  return invoiceLine(facts.invoice, facts.currency.code) + fold('why', list(invoiceWhy(facts)));
}
/** Tax id: the name and rule on the line; the detail and its citation behind the fold */
function taxIdCell(facts) {
  var taxId = facts.taxid;
  return '<b>' + esc(taxId.name) + '</b> · ' + esc(taxId.rule) + fold('why', (taxId.detail ? '<div>' + esc(taxId.detail) + '</div>' : '') + cite(taxId.cite));
}
/** The return: its id and how often on the line; every box and its label behind the fold (a pack with no return says so) */
function returnsCell(facts) {
  var returns = facts.returns;
  if (!returns) {
    var gstr = "<div>the pack carries no returns member — its GSTR-3B is the gst-returns engine's, which this page does not load</div>";
    return 'none in the pack' + (facts.id === 'IN' ? fold('why', gstr) : '');
  }
  var boxes = Object.keys(returns.labels).map(function (item) {
    return '<b>' + esc(item) + '</b> ' + esc(returns.labels[item]);
  });
  return '<b>' + esc(returns.id) + '</b> · ' + esc(returns.frequencies.join(' or ')) + fold('why · ' + boxes.length + ' boxes', list(boxes));
}
/** Statement words: the basis and the statement-line count on the line; the netting and every label behind the fold */
function wordsCell(facts) {
  var words = facts.words,
    why = [];
  var labels = Object.keys(words.labels).map(function (item) {
    return '<span class="hint">' + esc(item) + '</span> ' + esc(words.labels[item]);
  });
  if (words.netting.length) why.push('tax on the balance sheet: ' + esc(words.netting.join('; ')));
  if (labels.length) why.push(labels.length + ' words the statements use:' + list(labels));
  return (words.basis ? esc(words.basis) + ' · ' : '') + words.lines + ' statement lines' + fold('why', list(why));
}
/** Country setup asks: the four answers on the line; each one spelled out, with the registration threshold, behind the fold */
function setupCell(facts) {
  var setup = facts.setup,
    why = [];
  why.push(
    'country <b>' + esc(setup.country) + '</b> · money <b>' + esc(setup.currency) + '</b> · year from <b>' + esc(monthName(setup.fy)) +
      '</b> · tax number <b>' + esc(setup.taxid) + '</b>'
  );
  why.push('registered for tax? ' + esc(setup.threshold) + (setup.thresholdVerified ? '' : ' <span class="chip warn">unverified</span>') + cite(setup.thresholdCite));
  return esc(setup.country) + ' · ' + esc(setup.currency) + ' · ' + esc(monthName(setup.fy)) + ' · ' + esc(setup.taxid) + fold('why', list(why));
}
var CELL_MAKERS = {
  currency: currencyCell,
  fy: yearCell,
  scheme: schemeCell,
  kinds: kindsCell,
  invoice: invoiceCell,
  taxid: taxIdCell,
  returns: returnsCell,
  words: wordsCell,
  setup: setupCell
};
/** one cell of the table for one row key: the plain line and its fold (a chip when the country has no pack) */
function cellHTML(key, facts) {
  if (!facts) return '<span class="chip warn">no pack</span>';
  var make = CELL_MAKERS[key];
  return make ? make(facts) : packRowCell(key, facts);
}

/* ── the chart of accounts, compared ─────────────────────────────────────────────────────────────────────── */
/** which ledger roles the second pack adds, drops or renames against the first (null when either side has no pack) */
function ledgerDiff(fromFacts, toFacts) {
  var added = [],
    removed = [],
    renamed = [];
  if (!fromFacts || !toFacts) return null;
  Object.keys(toFacts.ledgers).forEach(function (item) {
    var before = fromFacts.ledgers[item],
      now = toFacts.ledgers[item];
    if (!before) added.push(item);
    else if (before.name !== now.name || before.code !== now.code) renamed.push(item);
  });
  Object.keys(fromFacts.ledgers).forEach(function (item) {
    if (!toFacts.ledgers[item]) removed.push(item);
  });
  return { added: added, removed: removed, renamed: renamed };
}
/** a ledger as "code name" followed by its role, for the added and removed lists */
function ledgerWithRole(facts, role) {
  return esc(facts.ledgers[role].code + ' ' + facts.ledgers[role].name) + ' <span class="hint">' + esc(role) + '</span>';
}
/** the right-hand cell's detail: the count of ledgers added, removed and renamed, and each added or renamed one behind a fold */
function ledgerToSide(facts, other, diff) {
  var out = ' · ' + diff.added.length + ' added · ' + diff.removed.length + ' removed · ' + diff.renamed.length + ' renamed';
  if (diff.added.length)
    out += fold(
      'added (' + diff.added.length + ')',
      list(
        diff.added.map(function (role) {
          return ledgerWithRole(facts, role);
        })
      )
    );
  if (diff.renamed.length)
    out += fold(
      'renamed (' + diff.renamed.length + ')',
      list(
        diff.renamed.map(function (role) {
          return esc(other.ledgers[role].code + ' ' + other.ledgers[role].name) + ' → ' + esc(facts.ledgers[role].code + ' ' + facts.ledgers[role].name);
        })
      )
    );
  return out;
}
/** the left-hand cell's detail: the ledgers the other pack does not have, behind a fold */
function ledgerFromSide(facts, diff) {
  if (!diff.removed.length) return '';
  return fold(
    'not in the other pack (' + diff.removed.length + ')',
    list(
      diff.removed.map(function (role) {
        return ledgerWithRole(facts, role);
      })
    )
  );
}
/** Chart of accounts: how many ledgers, and what the other country's pack adds, drops or renames */
function ledgerCell(facts, other, side) {
  if (!facts) return '<span class="chip warn">no pack</span>';
  var count = Object.keys(facts.ledgers).length;
  var diff = other ? ledgerDiff(side === 'from' ? facts : other, side === 'from' ? other : facts) : null;
  var out = '<b>' + count + ' ledgers</b>';
  if (!diff) return out + ' · nothing to compare against';
  return out + (side === 'to' ? ledgerToSide(facts, other, diff) : ledgerFromSide(facts, diff));
}

/* ── one line per row on what it means for the shop — short, what happens · what to do ──────────────────────── */
/** what each row means for the shop, said once the two countries are known: (from facts, to facts, are they the same) → one sentence */
var MEANINGS = {
  currency: function (fromFacts, toFacts, isSame) {
    return isSame
      ? 'Prices, bills and the books stay in ' + toFacts.currency.code + '.'
      : 'Prices, bills and the books are in ' + toFacts.currency.code + ', ' + toFacts.currency.decimals + ' decimals.';
  },
  fy: function (fromFacts, toFacts, isSame) {
    return isSame
      ? 'The year, its month locks and the close keep their dates.'
      : 'The year starts in ' + monthName(toFacts.fy.startMonth) + '; month locks and the close follow.';
  },
  scheme: function (fromFacts, toFacts, isSame) {
    return isSame
      ? "The bill's tax heads are the same."
      : "The bill's tax heads: " + (fromFacts ? fromFacts.scheme.heads.join('+') : '—') + ' there, ' + toFacts.scheme.heads.join('+') + ' here.';
  },
  kinds: function (fromFacts, toFacts) {
    return toFacts.kinds.length ? 'Each line names its kind of supply; the kind sets the rate and the credit.' : "Each item's own rate decides.";
  },
  invoice: function () {
    return 'What a bill must carry to be a tax invoice, and from what amount.';
  },
  taxid: function () {
    return 'The number the setup step asks for, checked as you type (try it).';
  },
  returns: function (fromFacts, toFacts) {
    return toFacts.returns ? 'The shop files ' + toFacts.returns.id + ' from its posted ledgers.' : 'No return in the pack; nothing is filed from it.';
  },
  ledgers: function (fromFacts, toFacts, isSame) {
    return isSame ? 'The chart stays.' : 'The chart comes from the pack: ledgers added, removed or renamed.';
  },
  words: function (fromFacts, toFacts, isSame) {
    return isSame ? 'The statements read the same.' : "The statements use this pack's words and lines.";
  },
  setup: function () {
    return 'The setup step asks these four; each starts from the pack.';
  }
};
/** the row's one line for the shop: its own sentence, else the pack-row sentence */
function meaning(key, fromFacts, toFacts, isSame) {
  var make = MEANINGS[key];
  return make ? make(fromFacts, toFacts || fromFacts, isSame) : packRowMeaning(key);
}
