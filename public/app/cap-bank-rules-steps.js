/* app/cap-bank-rules-steps.js — a rule's amounts as steps, one line each: posts by itself, suggests, leaves it to you (the accepted list, 31 Dec 2026).
 * ID        BKS029
 * OWNS      bkrsgSteps(row) (pure: a list row of bkrlRows → [{ kind, over?, to? }]) · bkrsgAmounts(row) · bkrsgPills(row) · BKRSG_STYLE (the pills and the green bands)
 * CALLED BY cap-bank-rules-ledger.js (By ledger) · cap-bank-rules-list.js (By rule)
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
