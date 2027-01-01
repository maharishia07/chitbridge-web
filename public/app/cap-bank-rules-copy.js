/* app/cap-bank-rules-copy.js — ONE LINE of a rule, copied or changed in the rules page's popup (the owner, 1 Jan 2027: "only that rule should be copied, not the entire one" · "one at a time, not to mix it").
 * ID        BKS029
 * OWNS      bkrcpButton(rule, row) · bkrcpOpen(mode, id, row) · bkrcpSave(told) · bkrcpLineWhen / bkrcpRestWhen (pure: the pressed line alone, and the rule without it)
 * CALLED BY cap-bank-rules-ledger.js (a line: Copy, Change) · cap-bank-rules-list.js (a whole rule: Copy) · cap-bank-written-rules.js (bkwSave hands a line's popup here)
 * ⭐ NOTHING SECOND: the popup is bkpPopup, the form is bkwFieldsHtml, the refusals are the form's own, a copy that joins nothing is saved by bkwSave itself.
 * ⭐ JOINED ONLY WHEN IT CHANGES NOTHING FOR ANYONE (every figure, the posting limit and the answer equal, no month total), and unseen: the list shows the line on its own. Else it stands alone.
 * ⭐ THE OTHER NAMES ARE NEVER TOUCHED: taking a line out of a shared rule is ONE request (one transaction on the server), so it is all kept or none of it.
 * ⭐ A MONTH TOTAL is counted for a rule as a whole, so a shared one is not split here: such a rule is copied and changed whole, as before (waits for the server to count by name).
 * FLOW      ⧉ or "Change the rule" on a line ──▶ the popup with that line's own values ──▶ Save ──▶ a rule of its own
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (saves a rule that may post by itself)
 */
'use strict';
const BKRCP = { form: null, from: '', mode: '', line: null, key: '', was: [] };
const BKRCP_OWN = ['account', 'day_from', 'day_to']; /* said once for the whole rule, whichever box speaks */
/* a line's popup as drawn: one name and no second, half the page wide */
const BKRCP_STYLE = '<style>.bkw[data-one] [data-testid^="bkw-word-add"]{display:none}@media (min-width:701px){#acc_sheet:has(.bkw[data-one]){width:min(860px,98vw)}}'  + '#bkrcp_same:empty{display:none}</style>';
const bkrcpSets = (when) => [when].concat(when.any_of || []);
const bkrcpMonth = (when) => bkrcpSets(when).some((set) => set.month_total_to_minor != null);
const bkrcpLines = (rule) => bkrlRows(rule, () => '');
/** these boxes as one rule's conditions, with the rule's own account and days */
function bkrcpPacked(when, sets) {
  const further = sets.slice(1).map((set) => {
    const box = Object.assign({}, set);
    BKRCP_OWN.concat('any_of').forEach((key) => delete box[key]);
    return box;
  });
  const first = Object.assign({ match: 'all' }, sets[0]);
  delete first.any_of;
  BKRCP_OWN.forEach((key) => { if (when[key] !== undefined) first[key] = when[key]; });
  return further.length ? Object.assign(first, { any_of: further }) : first;
}
/** a box with these names only */
const bkrcpNamed = (set, names) => Object.assign({}, set, { text: [{ field: 'description', op: 'has', values: names }] });
/** the pressed line alone: box `at`, and of its names only `name` (null = the box as it is) */
function bkrcpLineWhen(when, at, name) {
  const set = bkrcpSets(when)[at];
  return bkrcpPacked(when, [name == null ? set : bkrcpNamed(set, [name])]);
}
/** the rule without that line; null = nothing of it is left */
function bkrcpRestWhen(when, at, name) {
  const sets = bkrcpSets(when), test = (sets[at].text || [])[0];
  const left = name == null ? [] : (test.values || [test.value]).filter((one) => one !== name);
  const kept = sets.map((set, n) => (n !== at ? set : left.length ? bkrcpNamed(set, left) : null)).filter(Boolean);
  return kept.length ? bkrcpPacked(when, kept) : null;
}
/** does the server keep posting on by itself for this narrowing? a box gone, or a lower limit in one of several, switches it off (bank-rule-narrows) */
function bkrcpKeepsOn(was, is) {
  const before = bkrcpSets(was);
  return before.length === bkrcpSets(is).length && (before.length === 1 || before.every((set) => set.post_to_minor == null));
}
/** the box a pressed row of the list stands for (sum-ok below: the stored figures are matched to the row they came from, none is judged or added) */
function bkrcpAt(rule, row) {
  /* sum-ok: which box this row came from, by its own stored figures */
  return bkrcpSets(rule.when).findIndex((set, at) => (set.amount_to == null ? null : set.amount_to) === row.up_to && (set.post_to_minor == null ? null : set.post_to_minor) === row.post_to &&
    (!row.plain || (bkrlNames(rule.when, set, at) || []).includes(row.name)));
}
/** the pressed line, when its rule holds others that can be left as they are; else null: the rule is taken whole */
function bkrcpLineOf(rule, row) {
  if (!row || bkrcpMonth(rule.when) || bkrcpLines(rule).length < 2) return null;
  const at = bkrcpAt(rule, row);
  return at < 0 || (!row.plain && bkwNames(bkrcpLineWhen(rule.when, at, null)).length > 1) ? null : { at, name: row.plain ? row.name : null };
}
const bkrcpList = (names) => (names.length > 1 ? txf('{names} and {last}', { names: names.slice(0, -1).join(', '), last: names[names.length - 1] }) : names[0] || '');
const bkrcpButton = (rule, row) => (rule.general || bkbReadOnly() || !BANK_RULES.conditionsKept || (!row && bkwNames(rule.when).length > 1) ? '' :
  ui.action('command', { mount: 'BKS029-U01', key: 'copy-' + rule.id + (row ? '-' + row.name : ''), face: '⧉', says: txf('Copy the rule {rule}', { rule: row && row.plain ? row.name : bkwWhenWords(rule.when) }), verb: 'ADD', effect: 'none', size: 'compact', testid: 'bkrcp-copy', onPress: () => bkrcpOpen('copy', rule.id, row) }));
/** a line's popup stands on the screen */
const bkrcpOn = () => !!BKRCP.form && BKRCP.form.isConnected && !!bkpPop();
/** the rule a copy came from, while nothing in the copy differs from it; else null */
const bkrcpSame = () => (bkrcpOn() && BKRCP.mode === 'copy' && !bkpMoved() ? bkpById(BKRCP.from) || null : null);
/** the other rules as they will stand: while a line is changed, its rule is held without it */
function bkrcpOthers(rules) {
  if (!bkrcpOn() || BKRCP.mode !== 'change' || !BKRCP.line) return rules;
  return rules.flatMap((rule) => {
    if (rule.id !== BKRCP.from) return [rule];
    const rest = bkrcpRestWhen(bkpById(BKRCP.from).when, BKRCP.line.at, BKRCP.line.name);
    return rest ? [Object.assign({}, rule, { when: rest })] : [];
  });
}
/** title and the quiet line under it */
function bkrcpHead(mode, rule, line, row) {
  const names = bkwNames(rule.when), said = row && row.plain ? row.name : bkrcpList(names);
  if (mode === 'copy') {
    const first = row || bkrcpLines(rule)[0];
    return { title: tx('New rule'), name: txf('Copied from {name}, {amount}', { name: said, amount: bkrlAmount(Object.assign({ rule }, first)) }) };
  }
  const others = line ? Array.from(new Set(bkrcpLines(rule).map((one) => one.name))).filter((one) => one !== row.name) : [];
  return { title: txf('Change rule: {name}', { name: said }), name: others.length ? txn('{names} stays as it is', '{names} stay as they are', others.length, { names: bkrcpList(others) }) : '' };
}
/** the popup's own presses: Save, and on a changed line Delete */
function bkrcpFoot(mode) {
  const save = bkrBtn('bkw-save', mode === 'copy' ? tx('Save new rule') : tx('Save the rule'), () => bkwSave(), { code: 'BKS029-B01', verb: 'SAVE', effect: 'commit', confirmedBy: 'page', surface: 'dialog', tone: 'primary' });
  const out = mode === 'change' ? '<span class="bkp-away" style="margin-inline-end:auto">' + bkrBtn('bkrcp-out', tx('Delete'), () => bkrcpAskOut(), { surface: 'dialog' }) + '</span>' : '';
  return { save, out };
}
/** Copy or Change pressed on a line (row) or on a whole rule (no row) */
function bkrcpOpen(mode, id, row) {
  const rule = bkpById(id);
  if (!rule) return;
  if (bkpMoved() && window.CBUnsaved) return CBUnsaved.leave(() => { RULES_UI.was = null; bkrcpOpen(mode, id, row); });
  const line = bkrcpLineOf(rule, row), head = bkrcpHead(mode, rule, line, row);
  Object.assign(BKRCP, { form: null, from: id, mode, line, key: row ? row.key : '' });
  if (mode === 'change' && !line) { /* the rule is this one line, or shares a month total: the whole rule, as before */
    bkpOpen(head.title, { in: rule.side === 'in', stmt: {} }, rule, head.name || undefined);
    return bkrcpMark();
  }
  const draft = Object.assign(JSON.parse(JSON.stringify(rule)), { id: '', general: false, shared: false }, line ? { when: bkrcpLineWhen(rule.when, line.at, line.name) } : null);
  WRITTEN.line = { in: rule.side === 'in', stmt: {} };
  const foot = bkrcpFoot(mode);
  bkpPopup(id, { title: head.title, name: head.name, body: BKRCP_STYLE + '<div class="bkw" data-one data-testid="bkrcp">' + bkwFieldsHtml(WRITTEN.line, draft) + '</div>' },
    '<p class="pe-note" id="bkrcp_same" data-testid="bkrcp-same" role="status" style="flex:1 1 15em;align-self:center;margin:0"></p>' + foot.out, foot.save);
  BKW_JOIN.declined = true; /* one name to a rule: never offered as one more name of another */
  bkwShown();
  bkrcpStart(document.getElementById('acc_sheet'));
}
/** the popup stands: the one name goes into its box to be typed over, and what is there now is what "changed" is judged against */
function bkrcpStart(sheet) {
  const form = sheet.querySelector('.bkw');
  bkrcpNameIn(form);
  BKRCP.form = form;
  RULES_UI.was = bkpTyped(sheet);
  BKRCP.was = bkrcpRows(form).map(bkrcpSig);
  const again = () => setTimeout(bkrcpMark, 0);
  ['input', 'change', 'click'].forEach((kind) => form.addEventListener(kind, again));
  form.addEventListener('keydown', bkrcpKey);
  sheet.addEventListener('close', bkrcpUnmark, { once: true });
  bkwTherePaint();
  bkrcpMark();
  const name = document.getElementById('bkw_value1');
  if (name) { name.focus(); name.select(); }
}
/** a single name stands in its box, to be typed over; several names stay as they are */
function bkrcpNameIn(form) {
  if (form.querySelectorAll('[data-testid="bkw-chip1"]').length !== 1) return;
  const chip = form.querySelector('[data-testid="bkw-chip-change1"]');
  if (chip) chip.click();
}
const bkrcpRows = (form) => Array.from(form.querySelectorAll('.bkw-row')).filter((row) => !row.closest('#bkw_try') && row.querySelector('input, select'));
const bkrcpSig = (row) => Array.from(row.querySelectorAll('input, select')).map((box) => (box.type === 'checkbox' || box.type === 'radio' ? box.checked : box.value)).join('|');
/** the pressed line stays marked behind the popup; Save waits while nothing differs; what differs says so in a word */
function bkrcpMark() {
  const line = bkrcpRowOf();
  if (line && bkpPop()) line.style.outline = '3px solid var(--accent)';
  if (!bkrcpOn()) return;
  const sheet = bkpPop(), same = !bkpMoved(), save = sheet.querySelector('[data-testid="bkw-save"]'), said = sheet.querySelector('#bkrcp_same');
  if (save) save.disabled = same;
  const source = bkrcpSame();
  if (said) said.textContent = source ? txf('Still the same as your rule {name}. Change the name or the amount.', { name: CBBankReconMatch.ruleName(source) }) : '';
  bkrcpRows(BKRCP.form).forEach((row) => {
    const tag = row.querySelector(':scope > [data-testid="bkrcp-changed"]'), changed = !same && !BKRCP.was.includes(bkrcpSig(row));
    if (changed && !tag) row.insertAdjacentHTML('beforeend', '<b class="bkrsg-pill bkrsg-post" data-testid="bkrcp-changed">' + esc(tx('changed')) + '</b>');
    else if (!changed && tag) tag.remove();
  });
}
/** the list's row of the pressed line, or of the whole rule */
function bkrcpRowOf() {
  const rows = Array.from(document.querySelectorAll('#bk_body [data-testid="bkrl-row"], #bk_body [data-testid="bkp-row"]'));
  return rows.find((row) => (row.dataset.lrow !== undefined ? ((BKRL.rows[Number(row.dataset.lrow)] || {}).key === BKRCP.key) : row.dataset.rule === BKRCP.from));
}
function bkrcpUnmark() {
  document.querySelectorAll('#bk_body tr[style*="outline"]').forEach((row) => { row.style.outline = ''; });
}
/** Enter saves from a box; the names box keeps Enter for itself */
function bkrcpKey(event) {
  if (event.defaultPrevented || event.key !== 'Enter' || !event.target.matches('input:not([type=checkbox]):not([type=radio])')) return;
  event.preventDefault();
  bkwSave();
}
/** a kept rule sent again with other conditions; one that posted and would be switched off by it asks to post with the same save; one that was off stays off */
function bkrcpKept(rule, when, posting) {
  const save = { act: 'save', id: rule.id, side: rule.side, when, answer: rule.answer, pack: rule.pack || bkrPackStamp() };
  if (posting) save.post_limit_minor = posting;
  return [save].concat(rule.on === false ? [{ act: 'off', id: rule.id }] : []);
}
/** the rule without the changed line, to be saved first */
function bkrcpRest() {
  const source = bkpById(BKRCP.from), when = bkrcpRestWhen(source.when, BKRCP.line.at, BKRCP.line.name);
  return when && { source, when, limit: source.posts && !bkrcpKeepsOn(source.when, when) ? source.posts.limit_minor : 0 };
}
/** Save in a line's popup: one name. A copy that joins nothing is the form's own save; a join and a changed line go as ONE request */
async function bkrcpSave(told) {
  if (!bkpMoved()) return false;
  const said = bkwWhen(), names = said.when ? bkwNames(said.when) : [];
  if (names.length > 1) return bkwSay(tx('One rule holds one name. Copy it for another.'), 'bkw_value1');
  const from = BKRCP.from, form = BKRCP.form;
  if (BKRCP.mode === 'copy' && !bkrcpTarget(said)) {
    const posting = bkwPostAsked().posting;
    BKRCP.form = null; /* the form's own save now: its refusals, its posting switch */
    const done = await bkwSave(told);
    if (!done) { BKRCP.form = form; return done; }
    bkrcpSay(bkwSavedSays(posting));
    await bkrcpUnder(WRITTEN.id, from);
  } else if (!(await bkrcpSend(said, told))) return false;
  bkrcpArrived(WRITTEN.id, names.join(''));
  return true;
}
/** the rule this line could stand in without changing anything for anyone, else null */
function bkrcpTarget(said) {
  const draft = said.when && !bkrcpMonth(said.when) ? bkwThereDraft() : null;
  return draft ? bkwJoinFind(draft, bkrcpOthers(BANK_RULES.conditions || []), true) : null;
}
/** the acts of a join, or of a changed line leaving its shared rule → { acts, id, kept: the rule joined or null } */
function bkrcpActs(said, made, post) {
  const rest = BKRCP.mode === 'change' && BKRCP.line ? bkrcpRest() : null, target = bkrcpTarget(said), limit = post.posting ? post.limit : 0;
  const first = (over) => (rest && rest.source.id !== over ? bkrcpKept(rest.source, rest.when, rest.limit) : []);
  if (target) return { id: target.id, kept: target, acts: first(target.id).concat(bkrcpKept(target, bkwJoinWhen(target.when, said.when), limit)) };
  const id = crypto.randomUUID(), own = Object.assign({ act: 'save', id, side: WRITTEN.line.in ? 'in' : 'out', when: said.when, answer: made.answer, pack: bkrPackStamp() }, limit ? { post_limit_minor: limit } : null, WRITTEN.first ? { first: true } : null);
  return { id, kept: null, acts: first(id).concat(own) };
}
/** the form's own refusals, then the one request; refused by the server, nothing is changed and the typing stands */
async function bkrcpSend(said, told) {
  const made = said.why ? said : bkwAnswer(WRITTEN.line);
  bkwSay('');
  if (made.why) return bkwSay(made.why, made.at);
  const post = bkwPostAsked();
  if (bkwAmountsRefused(said.when, post)) return false;
  if (told === true ? bkwTherePaint(true).length : await bkwThereStops()) return false;
  const send = bkrcpActs(said, made, post), name = bkwNames(said.when).join('');
  if (!(await bkwSend(send.acts))) return false;
  WRITTEN.id = send.id;
  RULES_UI.was = null; /* kept: nothing typed is left behind to ask about */
  bkpShut();
  bkrcpSay(send.kept ? txf('Rule saved. {name} is kept with your rule for {ledger}.', { name, ledger: bkwAnswerWords(send.kept) }) : bkwSavedSays(post.posting));
  return true;
}
/** said after the press is done with: the press's own "Done" would stand over the sentence */
const bkrcpSay = (words) => setTimeout(() => toast(words), 0);
/** a copy that is its own rule takes the place right under the one it came from */
async function bkrcpUnder(id, from) {
  const own = bkpOwn().map((one) => one.id), at = own.indexOf(id), after = own.indexOf(from);
  if (BANK_RULES.ordered && after >= 0 && at > after + 1) await bkpMove(id, after + 1 - at);
}
/** the saved line says it is new, for a moment */
function bkrcpArrived(id, name) {
  const rows = Array.from(document.querySelectorAll('#bk_body [data-testid="bkrl-row"], #bk_body [data-testid="bkp-row"]')).filter((row) => row.dataset.rule === id);
  const row = rows.find((one) => one.cells[0].textContent.includes(name)) || rows[0];
  if (!row) return;
  const cell = row.querySelector('td:not(.cbpt-grip)') || row.cells[0];
  cell.insertAdjacentHTML('beforeend', ' <b class="bkrsg-pill bkrsg-post" data-testid="bkrcp-new">' + esc(tx('new')) + '</b>');
  row.scrollIntoView({ block: 'nearest' });
  setTimeout(() => row.querySelectorAll('[data-testid="bkrcp-new"]').forEach((one) => one.remove()), 6000);
}
/** Delete on a line: that line alone leaves its rule */
function bkrcpAskOut() {
  const name = BKRCP.line.name, source = bkpById(BKRCP.from);
  RULES_UI.was = null;
  bkpConfirm(name == null ? bkwWhenWords(bkrcpLineWhen(source.when, BKRCP.line.at, null)) : name, 'lineOut', BKRCP.from);
}
async function bkrcpOut() {
  const rest = bkrcpRest();
  closeModal();
  if (rest) await bkwSend(bkrcpKept(rest.source, rest.when, rest.limit));
}
