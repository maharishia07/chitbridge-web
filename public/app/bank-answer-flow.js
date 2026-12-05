/* bank-answer-flow.js — W-116 (5 Dec 2026, Athi: "make it as a flow"): the open Bank line asks ONE question at a time instead of every box at once.
 * OWNS      how the "What was it?" question of an open statement line is DRAWN as a flow: the objective once with its progress, step 1 (the engine's guess first, a few cards, "Something else…"),
 *           step 2 (one box, only when the answer needs an account), step 3 (the books effect in one sentence, then the Add button below). Presentation and flow only: every answer is the same
 *           data-act press the boxes made before (kind · useacct · addown · addparty · meant · change), every choice and its words come from CBBankEntry.whatIsThis, the one entry sentence is entryNote.
 * CALLED BY app/bank-preview-ui-parts.js (build(ctx) after the kind boxes; openBoxes and the open-row panel draw flowHtml first) · app/bank-preview-ui.js (flowpick · flowback · flowmore, flowKeeps, the objective)
 * FLOW      ctx.flowHtml(item, result) → '' (not a flow line: the old boxes) | the step the line is at; ctx.flow[key] = { kind, more, seen, done } is screen state only, never an answer
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * CONTROLS  BKS017-B44 an answer card · BKS017-B45 "Something else…" · BKS017-B46 Next · BKS017-B47 Back · BKS017-B48 add an account · BKS017-B49 Change answer · BKS017-S14 the account list of step 2
 * Not here: the whole-statement Add stays the one write (the sheet's own button); no step adds a line by itself.
 */
(function (root) {
  'use strict';
  var Words = root.CBBankWords || (typeof require === 'function' ? require('./bank-words.js') : null);
  var CARDS_SHOWN = 4; /* the guess and the next most likely answers; the rest wait under "Something else…" */
  var LABELS = ['What was it', 'Details', 'Add'];

  function build(ctx) {
    var escapeHtml = ctx.escapeHtml, cfg = ctx.cfg, flow = {};
    ctx.flow = flow;
    function stateOf(key) { return flow[key] || (flow[key] = { kind: '', more: false, seen: false, done: false }); }
    /** the answers this line may be given, the guess first; null when the line is not one the flow asks (the old boxes keep it) */
    function choicesOf(item, result) {
      var listed = result ? null : ctx.listedKinds(item);
      var list = listed ? ctx.kindList(item, listed) : null;
      return list && list.length ? list : null;
    }
    function stepsHtml(at) {
      return '<div class="bd-flow-steps" aria-label="Steps">' + LABELS.map(function (name, index) {
        var number = index + 1;
        return '<span class="bd-flow-step' + (number === at ? ' bd-on' : number < at ? ' bd-did' : '') + '">' + number + ' · ' + escapeHtml(name) + '</span>';
      }).join('') + '</div>';
    }
    function questionOf(item) {
      var line = item.line, out = line.debit_minor > 0;
      return ctx.amountText(out ? line.debit_minor : line.credit_minor) + (out ? ' went out to ' : ' came in from ') + (line.narration || 'the bank') + '. What was it?';
    }
    function cardHtml(choice, key, guess) {
      var meaning = Words.meaning(choice.id), note = choice.note || '';
      return '<button data-cbsid="BKS017-B44" type="button" class="bd-card' + (guess ? ' bd-guess' : '') + '" data-testid="bd-card-' + escapeHtml(choice.id) + '" data-act="' + (ctx.choiceNeedsPick(choice) ? 'flowpick' : 'kind') + '" data-key="' + key + '"' + ctx.kindAttrs(choice) + '>' +
        '<b>' + escapeHtml(choice.words) + '</b>' + (guess ? ' <em>our guess</em>' : '') + (meaning ? '<small>' + escapeHtml(meaning) + '</small>' : '') + (note ? '<small>' + escapeHtml(note) + '</small>' : '') + '</button>';
    }
    /** step 1: the question, the cards, and "Something else…" (the rest of the answers, then the party and account boxes) */
    function stepOne(item, list, state) {
      var key = escapeHtml(item.key), said = item.what && item.what.kind, shown = [], rest = [];
      list.forEach(function (choice) { (shown.length < CARDS_SHOWN && choice.id !== 'park' ? shown : rest).push(choice); });
      var cards = shown.map(function (choice) { return cardHtml(choice, key, choice.id === said); }).join('');
      var more = '<button data-cbsid="BKS017-B45" type="button" class="bd-btn bd-link" data-act="flowmore" data-key="' + key + '" aria-expanded="' + state.more + '">Something else…</button>';
      var folded = state.more ? '<div class="bd-cards">' + rest.map(function (choice) { return cardHtml(choice, key, false); }).join('') + '</div>' + ctx.partyBox(item) + ctx.accountBox(item) + (ctx.invoiceBox ? ctx.invoiceBox(item) : '') : '';
      return '<div class="bd-flow" data-testid="bd-flow" data-step="1">' + stepsHtml(1) + '<p class="bd-flow-q">' + escapeHtml(questionOf(item)) + '</p><p class="bd-flow-sub">' + (said ? 'Pick one. Our best guess is first.' : 'Pick one.') + '</p>' +
        (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item) + '<div class="bd-cards">' + cards + '</div><div class="bd-flow-else">' + more + folded + '</div></div>';
    }
    /** step 2: ONE box, the account this answer names (only an answer that has several to choose from comes here) */
    function stepTwo(item, choice, state) {
      var key = escapeHtml(item.key), id = escapeHtml(choice.id);
      var options = ctx.optionsOf(choice.accounts, function (entry) { return entry.role || entry.code; }, function (entry) { return entry.name; }).replace('>Choose<', '>Choose the account<');
      var own = choice.id === 'transfer' && cfg.addOwn ? '<button data-cbsid="BKS017-B48" type="button" class="bd-btn bd-link" data-act="flowmore" data-key="' + key + '" aria-expanded="' + state.more + '">+ add an account</button>' + (state.more ? '<span class="bd-flow-own">' + ctx.addOwnBox(key) + '</span>' : '') : '';
      return '<div class="bd-flow" data-testid="bd-flow" data-step="2">' + stepsHtml(2) + '<p class="bd-flow-q">' + escapeHtml(choice.words) + ': which account?</p>' + (item.resolveWhy ? ctx.tag('bad', item.resolveWhy) : '') + ctx.sayBox(item) +
        '<div class="bd-flow-field"><select data-cbsid="BKS017-S14" class="bd-inp" aria-label="' + escapeHtml('Account for: ' + choice.words) + '" data-act="kindacct-' + id + '" data-key="' + key + '">' + options + '</select>' + own + '</div>' +
        '<div class="bd-flow-go"><button data-cbsid="BKS017-B46" type="button" class="bd-btn bd-go" data-act="kind" data-key="' + key + '" data-kind="' + id + '" data-pick="1">Next</button> <button data-cbsid="BKS017-B47" type="button" class="bd-btn bd-link" data-act="flowback" data-key="' + key + '">Back</button></div></div>';
    }
    /** step 3: what the answer does to the books, in the entry's own sentence; the Add button is the sheet's (one write for the whole statement) */
    function stepThree(item) {
      return '<div class="bd-flow" data-testid="bd-flow" data-step="3">' + stepsHtml(3) + '<p class="bd-flow-q">Ready to add</p><p class="bd-flow-effect" data-testid="bd-flow-effect">' + ctx.entryNote(item) + '</p>' +
        '<p class="bd-flow-sub">' + escapeHtml(Words.say('addBelow')) + '</p>' + ctx.sayBox(item) + '<button data-cbsid="BKS017-B49" type="button" class="bd-btn bd-link" data-act="change" data-testid="bd-change-answer" data-key="' + escapeHtml(item.key) + '">Change answer</button></div>';
    }
    /** the flow for one open line, or '' when the old boxes draw it */
    function flowHtml(item, result) {
      var state = stateOf(item.key), list = choicesOf(item, result);
      if (list) {
        state.seen = true;
        state.done = false;
        var picked = state.kind ? list.filter(function (choice) { return choice.id === state.kind; })[0] : null;
        if (state.kind && !picked) state.kind = '';
        return picked ? stepTwo(item, picked, state) : stepOne(item, list, state);
      }
      return state.seen && state.done && !result && item.entry ? stepThree(item) : '';
    }
    /** the objective, said once above the lines: what the person is doing and how far they are */
    function objectiveHtml(items, results) {
      var waiting = items.filter(function (item) { return ctx.needsAnswer(item, results); }).length;
      if (!waiting) return '';
      return '<div class="bd-objective" data-testid="bd-objective"><b>Tell us what each line was — ' + waiting + ' left</b><progress max="' + items.length + '" value="' + (items.length - waiting) + '"></progress><span>' + (items.length - waiting) + ' of ' + items.length + ' done</span></div>';
    }
    /** a press that answers a line the flow drew keeps that line open (step 3, or the refusal's words) instead of jumping to the next one */
    function flowKeeps(act, key, said) {
      var state = flow[key];
      if (!state || !state.seen || !/^(kind|useacct|change)$/.test(act)) return false;
      if (act === 'change') { state.done = false; state.kind = ''; return true; }
      if (said && said.ok === false) return true;
      state.done = true;
      state.kind = '';
      state.more = false;
      return true;
    }
    function reset() { Object.keys(flow).forEach(function (key) { delete flow[key]; }); }
    Object.assign(ctx, { flowHtml: flowHtml, objectiveHtml: objectiveHtml, flowKeeps: flowKeeps, flowState: stateOf, flowReset: reset });
  }

  root.CBBankAnswerFlow = { build: build, CARDS_SHOWN: CARDS_SHOWN };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CBBankAnswerFlow;
})(typeof globalThis !== 'undefined' ? globalThis : this);
