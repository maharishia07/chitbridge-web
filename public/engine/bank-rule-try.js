/* ADOPTED from chitbridge-engines v1.182.1 · bank-rule-try · sha256 a2e4920247df38a1ecc216fcbe9b0237cdcb5d3a73343867b631e4b42a5524a8 — DO NOT EDIT HERE. Change it in chitbridge-engines, release a version, then run tools/adopt.cjs. */
/*
 * src/bank-rule-try.js — made-up bank lines that show what a rule would do, at the very edges of its conditions
 *
 * OWNER     cb-finance
 * RISK      plain (made-up lines only; nothing is matched, posted or kept here)
 * OWNS      examples(when, opts) → [{ set, about: 'fits'|'word'|'words'|'not'|'from'|'below'|'above'|'day', line: { narration, ref, date, debit_minor, credit_minor } }]
 * CALLED BY the rule form while it is written (web), which asks CBBankReconMatch.ruled for the answer of every line
 * FLOW      a rule's sets ("when", then each "or when") → one line that has all a set asks → the same line with one thing changed: another name, a word it must not have, a figure on the edge and just past it, a day outside
 * ⭐ NO ANSWER IS GIVEN HERE: a line made to miss one set may well fit another ("or when"); only the matcher says.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 */
(function (root) {
  'use strict';
  // @stage tested
  // @stage-note Pure: no clock, no store, no network; the month and the money unit are the caller's.
  var MOST_WORDS = 3;

  function wordsOf_(test) {
    return (test.values || [test.value]).map(function (word) { return String(word == null ? '' : word).trim(); }).filter(Boolean);
  }
  /** a text that has all the set asks of one field: "is" is the whole text, "starts" comes first; `swap` puts another of the words of test number `at` */
  function textFor_(tests, field, swap) {
    var mine = tests.map(function (test, at) { return { test: test, word: swap && swap.at === at ? swap.word : wordsOf_(test)[0] }; })
      .filter(function (one) { return one.test.field === field && one.test.op !== 'not' && one.word; });
    var whole = mine.filter(function (one) { return one.test.op === 'is'; })[0];
    if (whole) return whole.word;
    var first = mine.filter(function (one) { return one.test.op === 'starts'; });
    return first.concat(mine.filter(function (one) { return one.test.op !== 'starts'; })).map(function (one) { return one.word; }).join(' ');
  }
  /** an amount inside the set's ends; with none asked, a hundred of the money */
  function amountFor_(set, unit) {
    if (set.amount_to != null) return set.amount_to;
    return set.amount_from != null ? set.amount_from : 100 * unit;
  }

  var asksAmount_ = function (set) { return set.amount_from != null || set.amount_to != null; };
  var asksDay_ = function (when) { return when.day_from != null || when.day_to != null; };
  /** the line's text or its reference, whichever the condition reads */
  function textChange_(field, words) {
    return field === 'reference' ? { ref: words } : { narration: words };
  }
  /** one words condition: each further word it takes, or each word it must not have */
  function wordChanges_(tests, test, at) {
    if (test.op === 'not') return wordsOf_(test).slice(0, MOST_WORDS).map(function (word) {
      return Object.assign({ about: 'not' }, textChange_(test.field, (textFor_(tests, test.field) + ' ' + word).trim()));
    });
    return wordsOf_(test).slice(1, MOST_WORDS).map(function (word) {
      return Object.assign({ about: 'word' }, textChange_(test.field, textFor_(tests, test.field, { at: at, word: word })));
    });
  }
  /** the words of a set: those above, then a line with another name */
  function textChanges_(tests, other) {
    var named = tests.filter(function (test) { return test.op !== 'not'; })[0];
    return [].concat.apply([], tests.map(function (test, at) { return wordChanges_(tests, test, at); }))
      .concat(named ? [Object.assign({ about: 'words' }, textChange_(named.field, other))] : []);
  }
  /** the amount of a set: just past its upper end, at its lower end, just before it */
  function amountChanges_(set) {
    var above = set.amount_to == null ? [] : [{ about: 'above', amount: set.amount_to + 1 }]; /* sum-ok: the smallest step past the edge, a made-up line */
    if (set.amount_from == null) return above;
    var from = set.amount_from === set.amount_to ? [] : [{ about: 'from', amount: set.amount_from }];
    return above.concat(from, { about: 'below', amount: set.amount_from - 1 }); /* sum-ok: the smallest step before the edge, a made-up line */
  }
  /** the days of a rule: the day after its last, else the day before its first */
  function dayChanges_(when) {
    if (when.day_to != null && when.day_to < 28) return [{ about: 'day', day: when.day_to + 1 }]; /* sum-ok: a day of the month */
    return when.day_from > 1 ? [{ about: 'day', day: when.day_from - 1 }] : []; /* sum-ok: a day of the month */
  }
  /** a set's own line with one thing changed, as a bank line */
  function lineOf_(tests, base, changed, opts) {
    var made = Object.assign({}, base, changed);
    return {
      narration: made.narration == null ? textFor_(tests, 'description') || opts.other : made.narration, ref: made.ref == null ? textFor_(tests, 'reference') : made.ref,
      date: opts.month + '-' + String(made.day).padStart(2, '0'), debit_minor: opts.side === 'out' ? made.amount : 0, credit_minor: opts.side === 'in' ? made.amount : 0
    };
  }

  /** opts = { side: 'in'|'out', month: 'YYYY-MM', unit: minor units in one of the money, other: the words of a line the rule knows nothing of } */
  function examples(when, opts) {
    return [].concat.apply([], [when].concat(when.any_of || []).map(function (set, number) {
      var tests = set.text || [];
      if (!tests.length && !asksAmount_(set) && !asksDay_(when) && !when.account) return [];
      var base = { amount: amountFor_(set, opts.unit), day: when.day_from || when.day_to || 1 };
      return [{ about: 'fits' }].concat(textChanges_(tests, opts.other), amountChanges_(set), number === 0 ? dayChanges_(when) : [])
        .filter(function (changed) { return changed.amount == null || changed.amount > 0; })
        .map(function (changed) { return { set: number, about: changed.about, line: lineOf_(tests, base, changed, opts) }; });
    }));
  }

  var EXPORTS = { examples: examples };
  /* ONE FILE, EVERY HOST: node takes module.exports; a page takes window.CBBankRuleTry. */
  if (typeof module !== 'undefined' && module.exports) module.exports = EXPORTS;
  if (root) root.CBBankRuleTry = EXPORTS;
})(typeof window !== 'undefined' ? window : null);
