/* app/cap-bank-rules-there.js — a rule being written, held against the rules already there, before it is saved (the owner, 30 Dec 2026)
 * ID        BKS029
 * OWNS      bkwThere() (what stands in the way) · bkwTherePaint() (said while the rule is written) · bkwThereStops() (the save: each rule checked in turn, seen) · bkwThereChange(id) · bkwThereFirst() · bkwThereOpen(id) · bkwThereInstead(id)
 * CALLED BY cap-bank-written-rules.js (bkwSave) · cap-bank-rules-fit.js (bkwCount, on every change of the form)
 * FLOW      the form's when and answer ──▶ CBBankRuleCompare.compare (the engine; the server asks it again at the save) ──▶ words and the way on: change the rule there, or say which comes first
 * ⭐ THE SAME RULE, WIDER OR NARROWER, IS CHANGED, never made twice. Another answer for the same lines is not saved until one of them is changed or put first.
 * ⭐ AN ANSWER LEARNED for the same name is told too: the written rule takes its place, so one thing answers a line.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (which rule answers a line)
 */
'use strict';
/** the answers learned, in the shape of a rule: a line that has the name */
const bkwLearned = () => (BANK_RULES.rows || []).map((row, at) => ({ id: 'learned:' + at, side: row.side, on: row.on, answer: row.answer, when: { match: 'all', text: [{ field: 'description', op: 'has', value: row.key }] } }));
/** an answer with the tax left out: another ledger for the same lines is a clash whatever the tax is */
const bkwUntaxed = (rule) => { const answer = Object.assign({}, rule.answer); delete answer.tax_kind; return Object.assign({}, rule, { answer }); };
/** the rule in the form as the engine compares it, or null while the form is not complete; a tax kind not chosen yet is no reason to stay silent */
function bkwThereDraft() {
  const said = bkwWhen();
  const { made, untaxed } = bkwThereAnswer(said);
  if (said.why || made.why || !made.answer) return null;
  const own = bkwKept(WRITTEN.id);
  const draft = { id: WRITTEN.id || 'new', side: WRITTEN.line.in ? 'in' : 'out', when: said.when, answer: made.answer, place: own && own.place };
  return untaxed ? Object.assign(bkwUntaxed(draft), { untaxed }) : draft;
}
/** the answer the form gives so far; a tax kind not chosen yet is read without it */
function bkwThereAnswer(said) {
  const made = said.why || !WRITTEN.line ? said : bkwAnswer(WRITTEN.line);
  const untaxed = !said.why && made.at === 'bkw_tax';
  return { made: untaxed ? bkwAnswer(WRITTEN.line, true) : made, untaxed };
}
/** the rules a draft is held against: the client's own written ones, then the answers learned; of its side, switched on, never itself */
const bkwThereHeld = (rules) => (typeof bkrcpOthers === 'function' ? bkrcpOthers(rules) : rules); /* a line being changed is held out of its own rule */
const bkwThereOthers = (draft) => bkwThereHeld(BANK_RULES.conditions || []).filter((rule) => !rule.general).concat(bkwLearned()).filter((rule) => rule.side === draft.side && rule.on !== false && rule.id !== draft.id).map((rule) => (draft.untaxed ? bkwUntaxed(rule) : rule));
/** what stands in the way among these rules, the gravest first */
function bkwThereAmong(draft, others) {
  const account = bkwAccount();
  const fits = (rule, line) => !!bkwRuled(line, [{ id: rule.id, side: rule.side, when: rule.when, has: '' }], account);
  return CBBankRuleCompare.compare(draft, others, bkwFitLines(), fits).filter((one) => !(WRITTEN.first && one.kind === 'against') && one.id !== WRITTEN.instead);
}
function bkwThere() {
  const draft = bkwThereDraft();
  return draft && window.CBBankRuleCompare ? bkwThereAmong(draft, bkwThereOthers(draft)) : []; /* lost is said by bkwTherePaint */
}
const bkwKept = (id) => (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
const bkwThereButton = (testid, words, press, id, main) => bkrBtn(testid, words, (b) => bkwTherePress(b), { tone: main ? 'primary' : 'quiet', data: { press, id } });
/** a press on such a button: only one of these four */
function bkwTherePress(button) {
  const ways = { bkwThereInstead, bkwThereOpen, bkwThereFirst, bkwThereChange };
  return ways[button.dataset.press](button.dataset.id);
}
function bkwThereLearned(found) {
  const row = BANK_RULES.rows[Number(found.id.slice(8))], ledger = bkwAnswerWords(row);
  const says = found.kind === 'against' ? txf('Your own answers post {name} to {ledger}. This rule says another ledger.', { name: row.key, ledger }) : txf('{name} is learned already from your own answers: it posts to {ledger}.', { name: row.key, ledger });
  return '<div class="bkw-there" role="alert" data-testid="bkw-there" data-kind="' + found.kind + '"><b>' + esc(says) + '</b><div class="bkw-row">' + bkwThereButton('bkw-there-instead', tx('Use this rule in its place'), 'bkwThereInstead', found.id, true) + '</div></div>';
}
/** the written rule is kept, then the learned answer goes: one of them answers a line, never both */
async function bkwThereInstead(id) {
  const row = BANK_RULES.rows[Number(id.slice(8))];
  WRITTEN.instead = id;
  if (!(await bkwSave(true))) return;
  if (await bkrSend([{ act: 'forget', side: row.side, key: row.key }])) return bkwThereAgain();
  toast(bkrNotKeptWords(BANK_RULES.failure));
}
/** the rules read again where the page of rules stands */
const bkwThereAgain = () => (BK.tab === 'bankrules' ? bkpRedraw() : undefined);
/** the sentence and its presses for one finding */
function bkwThereHtml(found) {
  if (/^learned:/.test(found.id)) return bkwThereLearned(found);
  const row = bkwKept(found.id), words = bkwWhenWords(row.when), fresh = !WRITTEN.id;
  const both = found.lines.length ? ' ' + txf('{n} lines here fit both.', { n: found.lines.length }) : '';
  const says = found.kind === 'same' ? tx('You have this rule already.')
    : found.kind === 'enhanced' ? tx('You have this rule already, with other conditions.')
    : txf('This goes against a rule that posts the same lines to {ledger}.', { ledger: bkwAnswerWords(row) }) + both;
  const ways = found.kind === 'against'
    ? bkwThereButton('bkw-there-open', tx('Open that rule'), 'bkwThereOpen', row.id, true) + (BANK_RULES.ordered ? bkwThereButton('bkw-there-first', tx('This one comes first'), 'bkwThereFirst', row.id) : '')
    : fresh ? bkwThereButton('bkw-there-change', tx('Change that rule'), 'bkwThereChange', row.id, true) : bkwThereButton('bkw-there-open', tx('Open that rule'), 'bkwThereOpen', row.id, true);
  return '<div class="bkw-there" role="alert" data-testid="bkw-there" data-kind="' + found.kind + '"><b>' + esc(says) + '</b><p class="pe-note">' + esc(words) + '</p><div class="bkw-row">' + ways + '</div></div>';
}
/** said under the conditions while the rule is written → the findings; a copy not yet changed is quiet until it is saved that way */
function bkwTherePaint(saving) {
  const box = document.getElementById('bkw_there');
  if (!box) return [];
  if (saving !== true && typeof bkrcpSame === 'function' && bkrcpSame()) {
    box.innerHTML = '';
    return [];
  }
  const engine = bkwEngine('CBBankRuleCompare', bkwTherePaint);
  if (engine !== 'here') {
    box.innerHTML = engine === 'lost' ? '<p class="pe-warn" role="alert" data-testid="bkw-there-lost">' + esc(tx('The check against your other rules could not load. Reload the page.')) + '</p>' : '';
    return [];
  }
  const found = bkwThere();
  box.innerHTML = found.length ? bkwThereHtml(found[0]) : '';
  if (found.length && typeof bkpWholeTop === 'function') bkpWholeTop();
  return found;
}
const BKW_WALK = { most: 1600, each: 220, shown: 5 }; /* the whole check in under two seconds, however many rules; the last five names stand */
const bkwWalkStill = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.getAttribute('data-motion') === 'reduce';
const bkwWalkRow = (mark, words, kind) => '<li class="' + kind + '"><b aria-hidden="true">' + mark + '</b> ' + esc(words) + '</li>';
/** the save's own check, seen: every rule there is held against the new one in turn, its name with a tick or a warning → the findings */
/** what a rule is called while it is checked: its words, else its conditions */
function bkwWalkName(rule) {
  const first = rule.when.text && rule.when.text[0];
  return first ? (first.values || [first.value]).join(', ') : bkwWhenWords(rule.when);
}
/** check the new rule against each of the others, shown as it goes */
async function bkwThereWalk(box, draft) {
  const others = bkwThereOthers(draft), pause = bkwWalkStill() ? 0 : Math.min(BKW_WALK.each, BKW_WALK.most / Math.max(1, others.length)), rows = [];
  let found = [];
  const draw = (at, head) => {
    box.innerHTML = '<div class="bkw-there bkw-walk" data-testid="bkw-walk"><b role="status">' + esc(head) + '</b><progress max="' + Math.max(1, others.length) + '" value="' + (others.length ? at : 1) + '"></progress><ul>' + rows.slice(-BKW_WALK.shown).join('') + '</ul></div>';
    bkwThereSeen(box);
  };
  for (const [at, rule] of others.entries()) {
    const foundRule = bkwThereAmong(draft, [rule]);
    found = found.concat(foundRule);
    const name = bkwWalkName(rule);
    rows.push(foundRule.length ? bkwWalkRow('!', name, 'hit') : bkwWalkRow('✓', name, 'ok'));
    draw(at + 1, txf('Checking against your rules: {n} of {total}', { n: at + 1, total: others.length })); /* sum-ok: a count of rules */
    if (pause) await new Promise((done) => setTimeout(done, pause));
  }
  if (!found.length) draw(others.length, others.length ? tx('No rule like it, none against it. Saving…') : tx('Your first rule. Saving…'));
  if (pause) await new Promise((done) => setTimeout(done, 500));
  return found;
}
/** the box above the Save button, never behind it */
function bkwThereSeen(box) {
  box.scrollIntoView({ block: 'center' });
}
/** the press on Save: every rule is checked before anything is kept; does something stand in the way? then it is said and brought into view */
async function bkwThereStops() {
  const box = document.getElementById('bkw_there'), draft = bkwThereDraft(), save = document.querySelector('[data-testid=bkw-save]');
  if (!box || !draft) return false;
  if (save) save.disabled = true; /* one press, one check */
  const found = await bkwThereWalk(box, draft);
  if (save) save.disabled = false;
  if (!box.isConnected) return true; /* the form was shut meanwhile: nothing is kept */
  if (!found.length) return false;
  bkwTherePaint(true);
  bkwThereSeen(box);
  const press = box.querySelector('button');
  if (press) press.focus();
  return true;
}
/** the rule there takes the conditions written here: one rule, changed */
function bkwThereChange(id) {
  WRITTEN.id = id;
  return bkwSave(true);
}
/** the person's order answers: this one speaks before the other */
function bkwThereFirst() {
  WRITTEN.first = true;
  return bkwSave(true);
}
/** the other rule in the form; words typed here are asked about first */
function bkwThereOpen(id) {
  if (document.getElementById('bkp_side')) return bkpEdit(id);
  RULES_UI.open = id;
  closeModal();
  bkTab('bankrules');
}
