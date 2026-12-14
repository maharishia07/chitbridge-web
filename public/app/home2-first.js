/* home2-first.js — CBHome2First: the Start here steps of the one Home (split out of home2.js, which sits at its file-size ceiling).
 * ID        LIB010
 * OWNER     cb-ux-locale
 * OWNS      the first steps a new shop is offered and whether each is done (ACC-513, read through CBAvatar, the one /me reader); home2.js draws the card
 * CALLED BY home2.js (firstRunHTML, doFirst, the CBHome2 export); loaded before it by index.html, read at call time only
 * FLOW      home2.doFirst → states(home) → { rows, next } → home2.firstRunHTML draws it
 * CARD      26-reporting-mis-and-bi/home-facts
 * RISK      plain
 */
(function (root) {
  'use strict';
  if (root.CBHome2First) return;
  /* AW-06 (walk 3 Dec): a new shop was told "Add what you sell · Not ready yet". The first steps are the first three READY ones (the shell's readyAt over manifest `ready`) */
  var FIRST_STEPS = [['shop', 'Add your business'], ['catalogue', 'Add what you sell'], ['till', 'Make the first bill'], ['accounts', 'Switch on your books'], ['bank', 'Add a bank statement']];
  /** the first three steps a new shop can take today: [{ id, words, entry }] (an entry missing, with no route or not ready is skipped) */
  function firstSteps(home) {
    var ready = home.shell.readyAt || function (entry) { return entry.ready !== false; }, entries = home.manifest.entries || [];
    return FIRST_STEPS.map(function (step) { return { id: step[0], words: step[1], entry: entries.filter(function (candidate) { return candidate.id === step[0]; })[0] }; })
      .filter(function (step) { return step.entry && step.entry.route && ready(step.entry, { search: '' }); }).slice(0, 3);
  }
  /** ACC-513: whether a first step is done, read through the ONE reader of /me (CBAvatar: the shop's country, the Ledger switch) that Accounts and To do use; no second check. A step with no reader (the bank statement is read by Accounts itself) is never claimed done. */
  function stepDone(id) {
    var avatar = root.CBAvatar || {};
    if (id === 'shop') return !!(avatar.shopCountry && avatar.shopCountry());
    if (id === 'bank') return statementRead === true;
    return id === 'accounts' && !!(avatar.ledgerOn && avatar.ledgerOn() === true);
  }
  /** ACC-513: the bank step is done when the Bank card's own answer (GET /api/facts/bank, the ONE ask the card shares) carries a statement: signed (figures.statement), loaded and waiting (figures.unsigned) or months signed off (figures.signed_no_run). Bank entries posted from bills are NOT a statement read. null until the answer lands. */
  var statementRead = null;
  function statementIn(reply) {
    var figures = (reply && reply.figures) || {};
    return !!(figures.statement || figures.unsigned || figures.signed_no_run);
  }
  /** ask the bank step's facts once (the shell's cached ask) and repaint when they land; a failed ask leaves the step to do, as before */
  function learn(home, repaint) {
    var step = firstSteps(home).filter(function (one) { return one.id === 'bank'; })[0];
    if (statementRead !== null || !step || !step.entry.facts || !home.shell.facts || learn.asked) return;
    learn.asked = true;
    home.shell.facts(step.entry.facts).then(function (reply) { statementRead = statementIn(reply); repaint(home); }, function () { learn.asked = false; });
  }
  /** HOME-AFTER-SIGNIN-1: true until the reads Home's first sentence ticks from have ANSWERED well: /me (the shop's country), the bank step's facts, and every card's facts (data-read="ok", set by the shell when a card is painted); an unknown or failed read is not "nothing started" and not "nothing needs you" */
  function waiting(home) {
    var avatar = root.CBAvatar || {}, entries = (home.manifest && home.manifest.entries) || [], el = home.shell.el || root.document || { querySelector: function () { return null; } };
    var bankAsked = firstSteps(home).some(function (step) { return step.id === 'bank'; });
    var cardPending = entries.some(function (entry) { var spot = entry.facts && entry.state === 'built' && entry.ready !== false ? el.querySelector('[data-testid="shell-facts-' + entry.id + '"]') : null; return !!spot && spot.getAttribute('data-read') !== 'ok'; });
    return !(avatar.shopCountry && avatar.shopCountry()) || (bankAsked && statementRead === null) || cardPending;
  }
  /** the steps with their state, and the first one still to do (next is null when all are done: the card hides); waiting: a read is still out, home2.doFirst writes no sentence then */
  function states(home) {
    var rows = firstSteps(home).map(function (step) { return { step: step, done: stepDone(step.id) }; });
    return { rows: rows, waiting: waiting(home), next: rows.filter(function (row) { return !row.done; })[0] || null };
  }
  root.CBHome2First = { firstSteps: firstSteps, states: states, learn: learn, statementIn: statementIn };
})(window);
