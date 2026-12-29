/**
 * books-practice-early.js — part of books-practice.js: the firm's client list asked while the page is still being read.
 *
 * ID        HOM001
 * OWNER     cb-finance
 * RISK      personal-data (holds the answered client list for the one sign-in that asked)
 * OWNS      one early read of the list, kept for the sign-in that asked it
 * CALLED BY books-practice.js (through root.CBPracticeKit.earlyReads); loaded before it
 * FLOW      books-practice.js, while the document is loading: ask() → read() leaves · its first readAll: first(tok) → that answer, or a fresh read
 * CARD      23-speed/first-open
 *
 * Decides nothing: read() and token() are books-practice.js's own, and a failed early answer is read again the normal way.
 */
(function (root) {
  'use strict';
  var practiceKit = (root.CBPracticeKit = root.CBPracticeKit || {});
  /** one early read of the client list per sign-in: ask() sends it, first(token) hands it over once, or reads again */
  practiceKit.earlyReads = function (read, token) {
    /* SPEED (slow presses, 28 Dec): the client list leaves while the page is still being read; the first readAll of the same sign-in takes that answer */
    var early = null;
    function askEarly() {
      var tok = token();
      if (tok) early = { tok: tok, answer: read(undefined, undefined, tok).then(null, function () { return { failed: true }; }) };
    }
    /** the early answer for this sign-in only; a failed one is read again the normal way, and that answer is the one painted */
    function firstRead(tok) {
      var asked = early && early.tok === tok ? early.answer : null;
      early = null;
      if (!asked) return read(undefined, undefined, tok);
      return asked.then(function (answer) { return answer && answer.failed ? read(undefined, undefined, tok) : answer; });
    }
    return { ask: askEarly, first: firstRead };
  };
})(typeof window !== 'undefined' ? window : globalThis);
