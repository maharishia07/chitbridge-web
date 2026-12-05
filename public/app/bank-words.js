/**
 * bank-words.js — PATTERN P-A (one sentence, one writer): the Bank page's repeated sentences, said ONCE.
 * OWNS      the words the old add-a-statement card, the new Statements card, the Bank sheet, the line preview and the public demo all say alike: the file label, "could not be read", "which currency", "which account", "which column", "no figures", "no longer here", "after an update"
 * CALLED BY cap-bank.js · cap-bank-statements-add.js · cap-bank-statements.js · cap-bank-home.js · cap-bank-map.js · cap-bank-rows.js · cap-bank-sheet.js · cap-bank-post.js · bank-preview.js · bank-preview-line.js · bank-preview-ui-parts.js · bank-demo.js (accounts.html, bank-demo.html)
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
    addBelow: 'It is ready. Press the Add button below to put it in your books.',
    whichColumn: 'We could not tell which column is which in that file.',
    noFigures: 'The engine sent no figures for this press, so nothing was added.',
    statementGone: 'That statement is no longer here.',
    adviserCannotPost: 'The owner has not let you post straight into these books. Prepare a journal for the owner to accept instead.',
    afterUpdate: 'This starts after an update'
  };
  /** W-116: what each answer of "What was it?" MEANS, one line under its words, keyed by the engine's own answer id (bank-entry.whatIsThis); a guard test fails when the engine lists an id this table lacks */
  var MEANS = {
    transfer: 'Not income or a cost: money moved between your own accounts',
    card_settlement: 'Card or EFTPOS sales paid into the bank',
    cash: 'Cash you took out, or paid in',
    tax_payment: 'Money paid to the tax office',
    park: 'Held in Suspense until you know; the month cannot be signed off with it',
    loan_taken: 'Money you borrowed and must pay back',
    loan_repaid: 'A payment on a loan you owe',
    drawings: 'Money you took out for yourself',
    owner_capital: 'Money you put into the business',
    equipment: 'Something you bought to keep and use',
    expense: 'A cost of running the business',
    other_income: 'Money in that is not a sale'
  };
  /** the meaning line of an engine answer id ('' when it has none) */
  function meaning(id) {
    return MEANS[id] ? (typeof root.tx === 'function' ? root.tx(MEANS[id]) : MEANS[id]) : '';
  }
  /** the sentence of that name, through tx() when the page has it (the English is the key) */
  function say(name) {
    var sentence = WORDS[name];
    return typeof root.tx === 'function' ? root.tx(sentence) : sentence;
  }
  root.CBBankWords = { say: say, W: WORDS, MEANS: MEANS, meaning: meaning };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankWords;
})(typeof window !== 'undefined' ? window : globalThis);
