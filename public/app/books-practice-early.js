/**
 * books-practice-early.js — part of books-practice.js: the firm's client list asked while the page is still being read.
 *
 * ID        HOM001
 * OWNER     cb-finance
 * RISK      personal-data (holds the answered client list for the one sign-in that asked)
 * OWNS      the list's address · the request sent as this file is read, before the rest of the page · one early read of the list, kept for the sign-in that asked it
 * CALLED BY index.html (loaded after books-form.js and books-practice-bank.js, ahead of the page's other files) · books-practice.js (through root.CBPracticeKit)
 * FLOW      this file, while the document is loading: sendNow() → the request is on its way · books-practice.js read(): sentFor(url, token) takes that answer, once, or asks itself
 * CARD      23-speed/first-open
 *
 * Decides nothing: read() and token() are books-practice.js's own, and a failed early answer is read again the normal way.
 */
(function (root) {
  'use strict';
  var practiceKit = (root.CBPracticeKit = root.CBPracticeKit || {});
  practiceKit.listEndpoint = { m: 'GET', p: '/api/books-grants/practice' };
  var sent = null;
  /** the request itself, for this address and this sign-in only, handed over once; anything else is asked the normal way */
  practiceKit.sentFor = function (url, bearer) {
    var answer = sent && sent.url === url && sent.bearer === bearer ? sent.answer : null;
    if (answer) sent = null;
    return answer;
  };
  /** the refusal of the list's request, read by the shared reader (accounts-shell.js cbRefusalRead, loaded by the time the answer is taken): the server's code and words are kept */
  practiceKit.refusalOf = function (answer) {
    return root.cbRefusalRead ? root.cbRefusalRead(answer) : root.Promise.resolve(null);
  };
  /** the files of the list itself, fetched beside the request for a login last seen as a firm (books-practice withList runs them) */
  function fetchListFiles() {
    if (String(root.cbStoreRead('cb_practice_hint', '', { where: 'practice-early', root: root })).slice(0, 2) !== '1:') return;
    ['list-ctl-css', 'list-ctl-click', 'list-ctl-wire', 'list-ctl'].forEach(function (name) {
      var link = root.document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = '/app/' + name + '.js';
      root.document.head.appendChild(link);
    });
  }
  /** nothing here is shown or decided: a failure leaves the page to ask as it always did */
  function sendNow() {
    try {
      var bearer = (JSON.parse(root.cbStoreRead('cb_sess', 'null', { where: 'practice-early', root: root })) || {}).token;
      if (!bearer) return;
      var url = (root.CB_API || '') + practiceKit.listEndpoint.p + root.CBPracticeBank.words();
      sent = { url: url, bearer: bearer, answer: root.fetch(url, { method: practiceKit.listEndpoint.m, headers: { Authorization: 'Bearer ' + bearer } }) };
      sent.answer.catch(function (failure) {
        if (root.cbQuiet) root.cbQuiet('practice:sent-early', failure);
      });
      fetchListFiles();
    } catch (failure) {
      if (root.cbQuiet) root.cbQuiet('practice:send-early', failure);
    }
  }
  if (root.document && root.document.readyState === 'loading' && root.CBPracticeBank) sendNow();
  /** one early read of the client list per sign-in: ask() sends it, first(token) hands it over once, or reads again */
  practiceKit.earlyReads = function (read, token) {
    /* SPEED (slow presses, 28 Dec): the client list leaves while the page is still being read; the first readAll of the same sign-in takes that answer */
    var early = null;
    function askEarly() {
      var bearer = token();
      if (bearer) early = { bearer: bearer, answer: read(undefined, undefined, bearer).then(null, function () { return { failed: true }; }) };
    }
    /** the early answer for this sign-in only; a failed one is read again the normal way, and that answer is the one painted */
    function firstRead(bearer) {
      var asked = early && early.bearer === bearer ? early.answer : null;
      early = null;
      if (!asked) return read(undefined, undefined, bearer);
      return asked.then(function (answer) { return answer && answer.failed ? read(undefined, undefined, bearer) : answer; });
    }
    return { ask: askEarly, first: firstRead };
  };
})(typeof window !== 'undefined' ? window : globalThis);
