/* app/cap-bank-rules-steps.js — a rule's amounts as steps, one line each: posts by itself, suggests, leaves it to you (the accepted list, 31 Dec 2026).
 * ID        BKS029
 * OWNS      bkrsgSteps(row) (pure: a list row of bkrlRows → [{ kind, over?, to? }]) · bkrsgAmounts(row) · bkrsgPills(row) · BKRSG_STYLE (the pills and the green bands) · in the form: bkwStepsHtml / bkwStepAdd / bkwStepOut (the lines under the posting amount) · bkwPlain / bkwMore / bkwTryShow (what stands under More and behind Try)
 * CALLED BY cap-bank-rules-ledger.js (By ledger) · cap-bank-rules-list.js (By rule) · cap-bank-written-rules.js (the form)
 * ⭐ NO SUM: every amount said is one the rule keeps (the posting limit, a box's "posts up to", a box's upper amount); "above" is said of it, never a cent added.
 * FLOW      a list row of bkrlRows ──▶ bkrsgSteps ──▶ one line of amount and one pill per step
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (says what a rule will post without a person)
 */
'use strict';
/** what the rule keeps: the most it posts by itself (null = it does not post) and the upper amount above which it does not take the line at all (null = none) */
function bkrsgSteps(row) {
  const posts = bkrlMost(row), upper = row.up_to;
  if (posts == null) return upper == null ? [{ kind: 'sug' }] : [{ kind: 'sug', to: upper }, { kind: 'non', over: upper }];
  const first = { kind: 'post', to: posts };
  if (upper == null) return [first, { kind: 'sug', over: posts }];
  if (upper <= posts) return [first, { kind: 'non', over: posts }]; /* bkrlMost already holds the lower of the two */
  return [first, { kind: 'sug', over: posts, to: upper }, { kind: 'non', over: upper }];
}
function bkrsgSaid(step) {
  const figure = (minor) => bkMoney(minor, bkCur());
  if (step.over != null && step.to != null) return txf('above {from}, up to {amount}', { from: figure(step.over), amount: figure(step.to) });
  if (step.to != null) return txf('up to {amount}', { amount: figure(step.to) });
  return step.over != null ? txf('above {amount}', { amount: figure(step.over) }) : tx('any amount');
}
const bkrsgPillWords = () => ({ post: tx('posts by itself'), sug: tx('suggests'), non: tx('leaves it to you'), off: tx('Off') });
const bkrsgLine = (html) => '<span class="bkrsg-line">' + html + '</span>';
/** the amount column: a line per step; a learned answer keeps its own words */
function bkrsgAmounts(row) {
  if (row.learned) return bkrsgLine(esc(bkrlAmount(row)));
  return bkrsgSteps(row).map((step) => bkrsgLine(esc(bkrsgSaid(step)))).join('');
}
/** the "then it" column: a pill per step, in the same order; a rule switched off says only that */
function bkrsgPills(row) {
  const words = bkrsgPillWords(), pill = (kind) => bkrsgLine('<span class="bkrsg-pill bkrsg-' + kind + '">' + esc(words[kind]) + '</span>');
  if (!row.rule.on) return pill('off');
  return row.learned ? pill('sug') : bkrsgSteps(row).map((step) => pill(step.kind)).join('');
}
const BKRSG_STYLE = '<style>.bkrsg-stack{display:inline-block;vertical-align:top;min-width:9em}.bkrsg-line{display:block;line-height:24px;white-space:nowrap}.bkrsg-pill{border-radius:11px;padding:2px 9px;font-size:13px;font-weight:600}' +
  '.bkrsg-post{background:var(--green-t,#dcebd9);color:var(--green,#1d4f22)}.bkrsg-sug{background:var(--amber-t,#fdf1d8);color:var(--lgd-tag-ink,#6f3d08)}.bkrsg-non,.bkrsg-off{background:color-mix(in srgb,var(--muted) 16%,transparent)}' +
  /* the opened head paints its cells white; the pills keep their colours */
  '#bk_body tr.cbo-head .bkrsg-post{background:var(--green-t,#dcebd9)!important;color:var(--green,#1d4f22)!important}#bk_body tr.cbo-head .bkrsg-sug{background:var(--amber-t,#fdf1d8)!important;color:var(--lgd-tag-ink,#6f3d08)!important}#bk_body tr.cbo-head :is(.bkrsg-non,.bkrsg-off){background:var(--card)!important;color:var(--ink)!important}' +
  '.cbpt-tb tr.bkrsg-band td{background:color-mix(in srgb,var(--accent) 16%,var(--card))}.cbpt-tb tr.bkrsg-band td:first-child{box-shadow:inset 6px 0 0 var(--accent);font-weight:700}.cbpt-tb tr.bkrsg-under td:first-child{padding-inline-start:28px}' +
  '@media (max-width:640px){.bkrsg-line{white-space:normal;line-height:20px}.bkrsg-cards>thead{display:none}table.bkrsg-cards,.bkrsg-cards>tbody,.bkrsg-cards>tbody>tr,.bkrsg-cards>tbody>tr>td{display:block;min-width:0;width:auto;white-space:normal}' +
  '#bk_body .bkrsg-cards>tbody>tr>td.bkp-end{width:auto;text-align:start}.bkrsg-cards>tbody>tr.bkrsg-band>td:first-child~td{box-shadow:none}}</style>';
/* the same steps in the form of one rule */
/** the upper amount as a step under "posts up to" (a kept rule's own, or one added by "+"): only one amount line, one set, "all conditions" */
function bkwStepAt(match) {
  const amounts = WRITTEN.conds.filter((cond) => cond.what === 'amount');
  return match !== 'any' && amounts.length === 1 && amounts[0].step && amounts[0].how === 'to' && bkwSets() === 1 ? WRITTEN.conds.indexOf(amounts[0]) : -1;
}
function bkwStepsHtml(match) {
  const at = bkwStepAt(match), number = at + 1;
  if (at >= 0 && WRITTEN.conds[at].stop) return bkwStopHtml(number);
  if (at >= 0) {
    return '<div class="bkw-row" data-testid="bkw-step"><b class="bkw-and">' + esc(tx('above that')) + '</b><span>' + esc(tx('suggests up to')) + '</span>' + bkwMoneyBox('bkw_value' + number, WRITTEN.conds[at].v, tx('Upper amount')) +
      '<span>' + esc(tx('then it leaves it to you')) + '</span><input type="hidden" id="bkw_how' + number + '" value="to">' + bkwRemovePress(number, at) + '</div>';
  }
  if (match === 'any' || bkwSets() > 1 || WRITTEN.conds.some((cond) => cond.what === 'amount')) return '';
  return bkwAboveHtml() + '<div class="bkw-row bkw-rest">' + bkrBtn('bkw-step-add', tx('+ an upper amount'), () => bkwStepAdd(), { verb: 'ADD', surface: 'own', cls: 'bkw-t' }) + '</div>';
}
/** under the posting amount: above it the rule suggests; × says it leaves those lines to the person. Shown once an amount is typed */
function bkwAboveHtml() {
  const shown = bkwField('bkw_auto') === 'post' && bkwTyped(bkwField('bkw_limit')) > 0; /* a form not yet on the screen: bkwShown says it */
  return '<div class="bkw-row" id="bkw_above" data-testid="bkw-above"' + (shown ? '' : ' hidden') + '><b class="bkw-and">' + esc(tx('above that')) + '</b><span class="bkrsg-pill bkrsg-sug">' + esc(bkrsgPillWords().sug) + '</span><span class="pe-note">' + esc(tx('you press Post')) + '</span>' +
    bkrBtn('bkw-above-stop', tx('Leave larger lines to me'), () => bkwStepAdd(true), { verb: 'CLOSE', face: '×', says: tx('Leave larger lines to me'), hint: tx('Leave larger lines to me'), surface: 'own', cls: 'bkw-x' }) + '</div>';
}
/** the rule takes nothing above the amount it posts up to */
function bkwStopHtml(number) {
  return '<div class="bkw-row" data-testid="bkw-stopped"><b class="bkw-and">' + esc(tx('above that')) + '</b><span class="bkrsg-pill bkrsg-non">' + esc(bkrsgPillWords().non) + '</span><input type="hidden" id="bkw_value' + number + '" value=""><input type="hidden" id="bkw_how' + number + '" value="to">' +
    bkrBtn('bkw-above-suggest', tx('+ suggests'), () => bkwStepOut(), { verb: 'ADD', surface: 'own', cls: 'bkw-t' }) + '</div>';
}
/** back to suggesting: the upper end is taken off */
function bkwStepOut() {
  bkwRead();
  WRITTEN.conds = WRITTEN.conds.filter((cond) => !cond.stop);
  bkwDrawRows();
}
function bkwStepAdd(stop) {
  bkwRead();
  WRITTEN.conds.push({ what: 'amount', how: 'to', v: stop ? bkwField('bkw_limit') : '', w: '', set: 0, step: true, stop: !!stop });
  bkwDrawRows();
  const box = stop ? null : document.getElementById('bkw_value' + WRITTEN.conds.length);
  if (box) box.focus();
}
/** amounts rise: the upper step is never under the amount the rule posts up to */
function bkwStepLow(when, post) {
  return post.posting && !when.any_of && when.amount_to != null && when.amount_to < post.limit;
}
const bkwGivenHtml = (match) => WRITTEN.conds.map((cond, at) => (bkwIsGiven(cond) ? bkwCondRow(cond, at, match, false) : '')).join('');
/** a rule the sentence says whole: one "has" condition, "all", at most the upper amount of its steps; the business's own, money out */
function bkwPlain(line, kept) {
  const rest = WRITTEN.conds.filter((cond) => !(cond.what === 'amount' && cond.step));
  const own = !kept || (!kept.general && !kept.shared && kept.when.match === 'all' && !kept.when.any_of);
  return own && !line.in && rest.length === 1 && rest[0].what === 'description' && rest[0].how === 'has';
}
function bkwMore(press) {
  const state = document.getElementById('bkw_state'), shut = !state.hasAttribute('data-shut');
  state.toggleAttribute('data-shut', shut);
  press.setAttribute('aria-pressed', String(!shut));
  press.textContent = shut ? tx('More') : tx('Less');
}
/** "Try this rule": the made-up lines and the person's own line, closed until asked for */
function bkwTryShow(press) {
  const block = document.getElementById('bkw_try');
  if (block) press.setAttribute('aria-pressed', String(block.toggleAttribute('data-open')));
}
