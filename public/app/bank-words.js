/**
 * bank-words.js — PATTERN P-A (one sentence, one writer): the Bank page's repeated sentences, said ONCE.
 * OWNS      the words the old add-a-statement card, the new Statements card, the Bank sheet, the line preview and the public demo all say alike: the file label, "could not be read", "which currency", "which account", "which column", "no figures", "no longer here", "after an update"
 * CALLED BY bank-flow.js · cap-bank-chart.js · bank-one-choices.js · bank-one-line.js · cap-bank-rules-post.js · cap-bank-written-rules.js · cap-bank-sheet-lock.js · bank-signoff-other.js · bank-signoff-why.js · bank-preview-ui.js · bank-preview-ui-asks.js · cap-bank.js · cap-bank-statements-add.js · cap-bank-statements.js · cap-bank-home.js · cap-bank-map.js · cap-bank-rows.js · cap-bank-sheet.js · cap-bank-post.js · bank-preview.js · bank-preview-line.js · bank-preview-ui-parts.js · bank-demo.js (accounts.html, bank-demo.html)
 * FLOW      CBBankWords.say('fileLabel') → the sentence through tx() (the English is the key, so a language file keeps working)
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * GUARD     tests/patterns-guard.test.cjs (PA: a sentence typed whole in two files fails); one more shared sentence = one more line in WORDS
 *   CBBankWords.say · .W
 */
(function (root) {
  'use strict';
  var WORDS = {
    fileLabel: 'Statement file (CSV, JSON, OFX, QIF)',
    unreadable: 'That file could not be read.',
    unreadableAsStatement: 'That file could not be read as a bank statement.',
    whichCurrency: 'Which currency is this statement in? Nothing is assumed.',
    whichAccount: 'Which account is this for?',
    whichInvoice: 'Which invoice did they pay?',
    pickInvoice: 'Choose an invoice first.',
    whichColumn: 'We could not tell which column is which in that file.',
    noFigures: 'The engine sent no figures for this press, so nothing was added.',
    statementGone: 'That statement is no longer here.',
    booksUnread: 'Could not read your books',
    newSavings: 'Name of a new savings account',
    whichTaxSettled: 'Which tax does this payment settle?',
    interestAsNumber: 'Type the interest as a number, like 250.00.',
    whichReceiptReturned: 'Which payment from a customer did the bank send back?',
    mostOnePayment: 'Say the most one payment may be.',
    nothingReady: 'Nothing was added: no line was ready to send.',
    addBroke: 'Could not finish adding. Nothing more was sent. Open the Bank view again to see what was added.',
    notSignedOff: 'This month was not signed off.',
    adviserCannotPost: 'The owner has not let you post straight into these books. Prepare a journal for the owner to accept instead.',
    afterUpdate: 'This starts after an update',
    partOf: 'part of {bill}, {part} of {open} open',
    nearSame: 'Same amount, same day as {entry}, already in your books. Is it the same payment?',
    nearNear: 'Same amount as {entry}, {days} days apart, already in your books. Is it the same payment?',
    nearMore: ' ({n} entries fit.)',
    nearYes: 'Yes, same payment',
    nearNo: 'No, it is new',
    nearOther: 'Same payment as {date} {narration} {entry} ({days} days apart)',
    noRole: 'This account has no cash or bank role in your chart, so only transfers can be added from its statement. Anything else would be booked to your main bank account.'
  };
  /** the sentence of that name, through tx() when the page has it (the English is the key) */
  function sentenceOf(name) {
    var sentence = WORDS[name];
    return typeof root.tx === 'function' ? root.tx(sentence) : sentence;
  }
  /** FW2-01 (d): the legs of an entry a bank line would make, in the owner's words, never Dr and Cr. The leg on the bank's side of the line (the debit for money in, the credit for money out) is "paid into" or "paid from" the account; every other leg is just its account and amount. Returns [{ lead, name, minor }] with the account side last. `nameOf(leg)` gives the account's words. */
  function legWords(legs, moneyIn, nameOf) {
    var made = (legs || []).map(function (leg) {
      var bankSide = moneyIn ? !!leg.dr_minor : !!leg.cr_minor;
      return { lead: bankSide ? (moneyIn ? 'paid into ' : 'paid from ') : '', name: nameOf(leg), minor: leg.dr_minor || leg.cr_minor || 0 };
    });
    return made.filter(function (one) { return !one.lead; }).concat(made.filter(function (one) { return one.lead; }));
  }
  /** FW2-01 (b): a part payment offered against the one open invoice, in the owner's words: "part of S2, 1,100.00 of 2,200.00 open". `partText` and `openText` are already-formatted money (the page's own formatter); `bill` is the invoice's number. */
  function partOf(bill, partText, openText) {
    return sentenceOf('partOf').replace('{bill}', bill).replace('{part}', partText).replace('{open}', openText);
  }
  /** BNK-new-twin: the ONE question a line asks when a books entry has its amount and side nearby; `entry` is the nearest entry's number (or its day), `days` its gap, `count` how many fit */
  function nearAsk(entry, days, count) {
    var base = sentenceOf(+days === 0 ? 'nearSame' : 'nearNear').replace('{entry}', entry).replace('{days}', days);
    return count > 1 ? base + sentenceOf('nearMore').replace('{n}', count) : base;
  }
  /** a further entry the line could be, as a button label */
  function nearOther(date, narration, entry, days) {
    return sentenceOf('nearOther').replace('{date}', date).replace('{narration}', narration).replace('{entry}', entry).replace('{days}', days);
  }
  var TAX_NAMES = /\b(gst|vat|tds|tcs|payg|abn|bas|ato|igst|cgst|sgst)\b/g; /* a tax name is written in capitals, whichever country's page this is */
  /** the FALLBACK name of an account the chart does not name: its key as words ("gst_collected" → "GST collected"), tax names in capitals. The chart's own display name always wins; this is read only when the chart has none. */
  function keyWords(key) {
    var plain = String(key == null ? 'account' : key).replace(/_/g, ' ').replace(TAX_NAMES, function (word) { return word.toUpperCase(); });
    return plain.charAt(0).toUpperCase() + plain.slice(1);
  }
  root.CBBankWords = { say: sentenceOf, W: WORDS, legWords: legWords, keyWords: keyWords, partOf: partOf, nearAsk: nearAsk, nearOther: nearOther };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankWords;
})(typeof window !== 'undefined' ? window : globalThis);
