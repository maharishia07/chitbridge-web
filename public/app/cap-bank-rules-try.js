/* app/cap-bank-rules-try.js — "Try this rule": while a rule is written, made-up lines at its edges and one line of the person's own, each with what the rule would do and why (the owner, 30 Dec 2026)
 * ID        BKS029
 * OWNS      bkwTryHtml() (the block of the form, always there) · bkwTryPaint() (said again on every change) · bkwTryLine(at) (an example into the boxes) · bkwEngine(name, again) (an engine here, still coming or lost: said, never an empty space)
 * CALLED BY cap-bank-written-rules.js (bkwFieldsHtml) · cap-bank-rules-fit.js (bkwCount)
 * FLOW      the form's when ──▶ CBBankRuleTry.examples (the lines) ──▶ CBBankReconMatch.ruled (taken or left) and .explain (each condition) ──▶ rows and words
 * ⭐ NOTHING IS WORKED OUT HERE: the answer and the reason are the engine's, the same that answer the real bank lines. Nothing is posted or kept.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (says what a rule would do)
 */
'use strict';
const BKW_TRY = { lines: [], shown: 8, lost: {} };
const BKW_TRY_STYLE = '<style>.bkw-try{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin:8px 0}.bkw-try h3{margin:0 0 4px;font-size:14px}.bkw-try table{width:100%;border-collapse:collapse;font-size:13px}.bkw-try table{table-layout:fixed}#bk_body .bkw-try td{padding:4px 4px;height:26px;border-top:1px solid var(--line);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bkw-try td:nth-child(2){width:88px}.bkw-try td:nth-child(3){width:92px}.bkw-try.auto td:nth-child(3){width:176px}.bkw-try .pe-note{font-size:12px;font-weight:400;margin:0}.bkw-try .r{text-align:end;white-space:nowrap;font-variant-numeric:tabular-nums}' +
  '.bkw-try tr[data-at]{cursor:pointer}#bk_body .bkw-try td:first-child,.bkw-try td:first-child{white-space:normal;overflow-wrap:anywhere}.bkw-try [data-testid=bkw-try-why]{display:block}.bkw-try .yes{color:var(--ok,#1f7a4d);font-weight:600;white-space:nowrap}.bkw-try .no{color:var(--red,#8f3a12);font-weight:600;white-space:nowrap}.bkw-try .bkw-row .inp{min-height:36px}#bkw_try_words{flex:1 1 150px;min-width:0}#bkw_try_ref{flex:0 1 110px;min-width:0}#bkw_try_day{width:52px}</style>';
/** the one-condition rule of a set, as the form's own words say it */
function bkwTryWord(set, asked, when) {
  const text = asked.what === 'text' ? set.text[asked.at] : null;
  if (text) return bkwWhenWords({ match: 'all', text: [text] });
  if (asked.what === 'amount') return bkwWhenWords({ match: 'all', amount_from: set.amount_from, amount_to: set.amount_to });
  return bkwWhenWords(asked.what === 'account' ? { match: 'all', account: when.account } : { match: 'all', day_from: when.day_from, day_to: when.day_to });
}
/** the sets of a rule as they are said: "when", then each "or when" */
const bkwTrySets = (when) => [when].concat(when.any_of || []);
/** the engine's answer for one line: { taken, by: another rule that speaks first, sets } */
function bkwTryAnswer(line, draft) {
  const account = draft.when.account || bkwAccount(), first = bkwRuled(line, bkwAmong(draft), account);
  return { taken: !!bkwRuled(line, [draft], account), by: first && first.id !== draft.id ? first : null, sets: CBBankReconMatch.explain(draft.when, line, account) };
}
/** taken or left, in a word: what the rule then does with it */
function bkwTryVerdict(line, said, when) {
  if (!said.taken) return '<span class="no">✗ ' + esc(tx('leaves it')) + '</span>';
  if (said.by) return '<span class="no">! ' + esc(txf('your rule "{name}" takes it first', { name: CBBankReconMatch.ruleName(said.by) })) + '</span>';
  return '<span class="yes">✓ ' + esc(tx('takes it')) + (bkwField('bkw_auto') === 'post' ? ', ' + esc(bkwDoes(line, when)) : '') + '</span>'; /* a rule that only suggests always waits: said once, in the form */
}
/** why it is left: of the set nearest to fitting, the conditions that do not hold */
function bkwTryWhy(said, when) {
  const missed = said.sets.map((set, at) => ({ at, not: set.conditions.filter((one) => !one.holds) })).sort((a, b) => a.not.length - b.not.length)[0]; /* sum-ok: a count of conditions */
  return missed.not.map((one) => bkwTryWord(bkwTrySets(when)[missed.at], one, when)).join(' · ');
}
/** every condition of every set, ticked or crossed, for the person's own line */
function bkwTryEach(said, when) {
  return said.sets.map((set, at) => '<div data-testid="bkw-try-set">' + '<b>' + esc(at ? tx('or when') : tx('When')) + '</b> ' +
    set.conditions.map((one) => '<span class="' + (one.holds ? 'yes' : 'no') + '">' + (one.holds ? '✓' : '✗') + '</span> ' + esc(bkwTryWord(bkwTrySets(when)[at], one, when))).join(' <b>' + esc(when.match === 'any' ? tx('or') : tx('and')) + '</b> ') + '</div>').join('');
}
const bkwTryMoney = (line) => bkMoney(+line.debit_minor || +line.credit_minor, bkCur());
/** the made-up lines, one row each; the first eight, every set's own fitting line among them */
function bkwTryRows(draft) {
  const side = draft.side, unit = CBMoney.toMinor('1', bkCur());
  const all = CBBankRuleTry.examples(draft.when, { side, month: bkToday().slice(0, 7), unit, other: tx('ANOTHER NAME') });
  const fitting = all.filter((one) => one.about === 'fits'), rest = all.filter((one) => one.about !== 'fits').slice(0, Math.max(0, BKW_TRY.shown - fitting.length)); /* sum-ok: a count of rows */
  BKW_TRY.lines = all.filter((one) => fitting.includes(one) || rest.includes(one)).map((one) => one.line);
  const days = draft.when.day_from != null || draft.when.day_to != null;
  return BKW_TRY.lines.map((line, at) => {
    const said = bkwTryAnswer(line, draft);
    return '<tr data-at="' + at + '" data-testid="bkw-try-row" title="' + esc(said.taken ? tx('Try this line') : txf('Not met: {conditions}', { conditions: bkwTryWhy(said, draft.when) })) + '" onclick="bkwTryLine(Number(this.dataset.at))"><td>' + esc(line.narration) + (line.ref ? ' <span class="pe-note">' + esc(txf('reference {ref}', { ref: line.ref })) + '</span>' : '') + (days ? ' <span class="pe-note">' + esc(bkDate(line.date)) + '</span>' : '') +
      (said.taken ? '' : ' <span class="pe-note" data-testid="bkw-try-why">' + esc(txf('needs: {conditions}', { conditions: bkwTryWhy(said, draft.when) })) + '</span>') + '</td><td class="r">' + esc(bkwTryMoney(line)) + '</td><td>' + bkwTryVerdict(line, said, draft.when) + '</td></tr>';
  }).join('');
}
/** the line in the boxes, as a bank line; null while nothing is typed or the amount is no number */
function bkwTryOwn(side) {
  const words = bkwField('bkw_try_words'), ref = bkwField('bkw_try_ref'), typed = bkwField('bkw_try_amount'), day = Number(bkwField('bkw_try_day')) || 1;
  if (!words && !ref && !typed) return null;
  const minor = typed ? bkwMinorOf(typed) : 0;
  if (!Number.isSafeInteger(minor)) return null;
  return { narration: words, ref, date: bkToday().slice(0, 7) + '-' + String(day).padStart(2, '0'), debit_minor: side === 'out' ? minor : 0, credit_minor: side === 'in' ? minor : 0 };
}
function bkwTryOwnHtml(draft) {
  const line = bkwTryOwn(draft.side);
  if (!line) return '';
  const said = bkwTryAnswer(line, draft), entry = said.taken && !said.by ? bkwEntryWords(line) : '';
  return '<p data-testid="bkw-try-own" style="margin:4px 0">' + bkwTryVerdict(line, said, draft.when) + (entry ? ' · ' + esc(entry) : '') + '</p>' + bkwTryEach(said, draft.when);
}
/** an engine the Bank rules need: 'here', 'coming' (the late scripts are still arriving: asked again when they have) or 'lost' (reported once) */
function bkwEngine(name, again) {
  if (window[name]) return 'here';
  if (window.CBLate && !window.CBLate.isReady()) {
    window.CBLate.ready().then(again);
    return 'coming';
  }
  if (!BKW_TRY.lost[name] && typeof cblog === 'function') cblog('error', 'bank rules: ' + name + ' did not load');
  BKW_TRY.lost[name] = true;
  return 'lost';
}
/** the rule to try: the kept one of a line with no form, else the form as typed, when it asks something the engine can read */
function bkwTryDraft() {
  if (WRITTEN.only) return WRITTEN.only;
  return WRITTEN.line ? bkwDraft(bkwWhen().when, WRITTEN.line.in ? 'in' : 'out') : null;
}
const bkwTryBroken = () => ({ words: tx('Try this rule could not load. Reload the page.'), lost: true });
/** what the block has to say: the rows, or in one line why there are none */
function bkwTryState() {
  const engines = [bkwEngine('CBBankRuleTry', bkwTryPaint), bkwEngine('CBBankReconMatch', bkwTryPaint)];
  if (engines.includes('coming')) return { words: tx('Loading…') };
  if (engines.includes('lost')) return bkwTryBroken();
  try {
    const draft = bkwTryDraft();
    return draft ? { draft, rows: bkwTryRows(draft) } : { words: tx('Write a condition first.') };
  } catch (failure) {
    if (typeof cblog === 'function') cblog('error', 'bank rules: try this rule failed: ' + ((failure && failure.message) || failure));
    return bkwTryBroken();
  }
}
/** the block of the form: it always stands there; the boxes stand still while one types, only what is said below them is drawn again */
function bkwTryHtml() {
  const box = (id, words, more) => '<input data-cbsid="CMP005" class="inp" id="' + id + '" data-testid="' + id.replace(/_/g, '-') + '" placeholder="' + esc(words) + '" aria-label="' + esc(words) + '" oninput="bkwTryPaint()"' + (more || '') + '>';
  return BKW_TRY_STYLE + '<section class="bkw-try" id="bkw_try" aria-label="' + esc(tx('Try this rule')) + '"><h3>' + esc(tx('Try this rule')) + ' <span class="pe-note">' + esc(tx('made-up lines, nothing is posted')) + '</span></h3>' +
    '<p class="pe-note" id="bkw_try_none" data-testid="bkw-try-none">' + esc(tx('Write a condition first.')) + '</p><div id="bkw_try_boxes" hidden>' +
    '<div class="bkw-row">' + box('bkw_try_words', tx('Your own line'), ' maxlength="200"') + box('bkw_try_ref', tx('Reference'), ' maxlength="60"') + bkMoneyInput({ id: 'bkw_try_amount', tid: 'bkw-try-amount', cur: bkCur(), text: '', ph: tx('Amount'), w: '9em', on: 'bkwTryPaint()', extra: 'maxlength="20" aria-label="' + esc(tx('Amount')) + '"' }) + box('bkw_try_day', tx('Day'), ' inputmode="numeric" maxlength="2"') + '</div><div id="bkw_try_said" role="status"></div><table data-testid="bkw-try-rows"></table></div></section>';
}
/** the one line under the heading: quiet, or in the warning look when the engine is lost */
function bkwTrySay(block, state) {
  const note = block.querySelector('#bkw_try_none');
  note.hidden = !state.words;
  note.textContent = state.words || '';
  note.className = state.lost ? 'pe-warn' : 'pe-note';
  if (state.lost) note.setAttribute('role', 'alert');
  block.querySelector('#bkw_try_boxes').hidden = !state.rows;
}
/** show which made-up lines the rule being written would take */
function bkwTryPaint() {
  const block = document.getElementById('bkw_try');
  if (!block) return;
  const state = bkwTryState();
  bkwTrySay(block, state);
  if (!state.rows) return;
  block.classList.toggle('auto', bkwField('bkw_auto') === 'post');
  block.querySelector('table').innerHTML = state.rows;
  const when = state.draft.when, asksRef = bkwTrySets(when).some((set) => (set.text || []).some((test) => test.field === 'reference'));
  document.getElementById('bkw_try_ref').hidden = !asksRef;
  document.getElementById('bkw_try_day').hidden = when.day_from == null && when.day_to == null;
  document.getElementById('bkw_try_said').innerHTML = bkwTryOwnHtml(state.draft);
}
/** an example pressed: its words and figure into the boxes, to change and see */
function bkwTryLine(at) {
  const line = BKW_TRY.lines[at];
  if (!line) return;
  const put = (id, value) => { document.getElementById(id).value = value; };
  put('bkw_try_words', line.narration);
  put('bkw_try_ref', line.ref);
  put('bkw_try_amount', bkwMajorOf(+line.debit_minor || +line.credit_minor));
  put('bkw_try_day', String(Number(line.date.slice(8, 10))));
  bkwTryPaint();
}
