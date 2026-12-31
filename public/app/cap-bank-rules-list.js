/* app/cap-bank-rules-list.js — the Bank rules page as the accepted drawing draws it (29 Dec 2026): figures on top, the rules in the person's order (dragged), a switch per rule.
 * ID        BKS029
 * OWNS      bkpDraw(body) · the figures that filter · an opened rule read as Given, When, Then · the order by dragging · the on/off switch · the form beside the list (bkpOpen / bkpShut)
 * CALLED BY cap-bank-rules-page.js (bkpView, after the rules are read)
 * FLOW      rules read ──▶ each line of the open statement asked of the engine (ruled, then taughtBy) ──▶ figures and lists ──▶ a drag sends the server's own up / down steps
 * ⭐ NO SECOND MATCHER: which rule speaks for a line is the engine's answer alone. Figures that need a statement say so and are never 0 without one.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the order decides which rule speaks)
 */
'use strict';
const RULES_UI = { tab: 'all', find: '', drag: '', dirty: false, open: '' };

/** the lines of the statement this page has read, in the engine's shape; null when none is read (then nothing is counted) */
const bkpStatement = () => (BANK_PAGE.parsed && BANK_PAGE.parsed.lines) || null;
/** what speaks for one line: the written rule the engine picks, else the answer taught before; `auto` when that rule posts it by itself */
function bkpSpeaks(line) {
  const out = !!+line.debit_minor, rule = bkpRuleFor(line, out ? 'out' : 'in');
  const row = rule && (BANK_RULES.conditions || []).filter((one) => one.id === rule.id)[0];
  const auto = out && bkpPostsItself(row, rule, +line.debit_minor);
  return { rule, row, what: !rule ? 'none' : auto ? 'auto' : 'ask' };
}
/** the rule that speaks for a line: a written one, else what was taught */
function bkpRuleFor(line, side) {
  const rules = BANK_PAGE.rules || [], account = bkwAccount();
  return CBBankReconMatch.ruled(line, rules, side, account) || CBBankReconMatch.taughtBy(rules, side, CBBankRecon.keyOf(line.narration || '', null), line.narration);
}
/** whether a payment out is posted by itself: the rule says so, books allow it, no clash, and the amount is within its limit */
function bkpPostsItself(row, rule, amount) {
  return !!(row && row.posts && BANK_RULES.posting && !rule.clash && !CBBankReconMatch.overPostLimit({ debit_minor: amount }, row.posts.limit_minor)); /* the limit is the matcher's question (engine 1.181.0) */
}
const bkpRead = () => { const lines = bkpStatement(); return lines ? lines.map((line, at) => ({ line, at, speaks: bkpSpeaks(line) })) : null; };
const bkpAllRows = () => (BANK_RULES.conditions || []).concat(BANK_RULES.rows);
const bkpOwn = () => (BANK_RULES.conditions || []).filter((one) => !one.general);
/** may this rule be dragged: the book keeps an order and the rule is the client's own written one */
const bkpMovable = (row) => !!BANK_RULES.ordered && !row.general && bkpOwn().length > 1;
const bkpSwitchHtml = (on, act, of) => '<button type="button" data-cbsid="BKS029-B02" class="bkp-sw" role="switch" aria-checked="' + !!on + '" title="' + esc(tx('On')) + '" aria-label="' + esc(tx('On')) + '" data-testid="bkp-switch" data-act="' + act + '" data-of="' + esc(of) + '" onclick="bkpPressed(this)"></button>';
/** a rule that fits lines of the statement and speaks for none of them: a higher one takes them (the engine's own matcher, asked with this rule alone, then with all) */
function bkpHidden(row, read) {
  if (!row.on || !read) return '';
  const alone = [bkwEngineRule(row)];
  const mine = read.filter((one) => !!+one.line.debit_minor === (row.side === 'out') && CBBankReconMatch.ruled(one.line, alone, row.side, bkwAccount()));
  if (!mine.length || mine.some((one) => !one.speaks.rule || one.speaks.rule.id === row.id)) return '';
  const winner = mine[0].speaks.row;
  return ' <span class="pe-warn" data-testid="bkp-hidden">' + esc(txf('Never used: the rule for {ledger} stands higher and takes its lines.', { ledger: winner ? bkwAnswerWords(winner) : tx('a learned answer') })) + '</span>';
}
/** the ledger a rule posts to, marked where its tax kind carries tax (the pack's own list says which) */
function bkpTaxed(row) {
  const kind = (row.answer || {}).tax_kind;
  return !!kind && bkwTaxKinds(bkToday()).some((one) => one.id === kind && one.rate > 0);
}
const bkpLedger = (row) => esc(bkwAnswerWords(row)) + (bkpTaxed(row) ? ' <span class="cbpt-soft">+ ' + esc(packWord('taxName')) + '</span>' : '');
/** what a rule looks for, as short as the list needs it: its first words, then how many conditions more stand inside; a rule for one account says which */
function bkpShort(row) {
  const when = row.when, first = (when.text || []).filter((test) => test.op !== 'not')[0];
  const all = bkwCondsOf(when).filter((cond) => cond.what !== 'account').length, more = first ? all - 1 : all; /* sum-ok: a count of conditions */
  const words = first ? (first.values || [first.value]).join(' ' + tx('or') + ' ') : bkwWhenWords(Object.assign({}, when, { account: undefined }));
  return esc(words) + (first && more > 0 ? ' <span class="cbpt-soft">· ' + esc(more === 1 ? tx('1 more condition') : txf('{n} more conditions', { n: more })) + '</span>' : '') +
    (when.account ? ' <span class="cbpt-soft">· ' + esc(txf('only {account}', { account: bkwBankName(when.account) })) + '</span>' : '');
}
/** an opened rule read as Given, When, Then; what can be done with it stands under it */
function bkpInside(row) {
  const when = Object.assign({}, row.when, { account: undefined, day_from: undefined, day_to: undefined });
  const sets = [when].concat(when.any_of || []), line = (word, said) => '<p><b>' + esc(word) + '</b><span>' + said + '</span></p>';
  const asked = sets.map((set, at) => bkpAsked(set, at, when.match, line)).join('');
  return '<div class="cbpt-gwt">' + line(tx('Given'), esc(bkpGiven(row))) + asked + line(tx('Then'), esc(tx('post to')) + ' ' + bkpLedger(row) + '; ' + esc(bkpHowSaid(row))) + '</div><div class="cbpt-act">' + bkpFoot(row) + '</div>';
}
/** which way the money goes, in which account, on which days */
function bkpGiven(row) {
  const days = row.when.day_from || row.when.day_to ? ', ' + txf('day {from} to {to} of the month', { from: row.when.day_from || 1, to: row.when.day_to || 31 }) : '';
  return (row.side === 'out' ? tx('money goes out') : tx('money comes in')) + ', ' + (row.when.account ? bkwBankName(row.when.account) : tx('any bank account')) + days;
}
/** one set of the rule's conditions, a line each */
function bkpAsked(set, at, match, line) {
  const join = '<i>' + esc(match === 'any' ? tx('or') : tx('and')) + '</i> ';
  const lead = at ? tx('Or when') : tx('When');
  return bkwSetWords(set).map((part, place) => line(place ? '' : lead, (place ? join : '') + esc(part))).join('');
}
/** what the rule does with a line it speaks for */
function bkpHowSaid(row) {
  if (!row.on) return tx('switched off');
  return row.posts ? txf('by itself up to {amount}, above it waits for you', { amount: bkMoney(row.posts.limit_minor, bkCur()) }) : tx('it suggests, you accept');
}
/** under the rule: change it, what it has posted or delete it, and who made it */
function bkpFoot(row) {
  const ownRule = !row.general, used = row.posted || 0;
  const change = ownRule ? bkpButton('BKS029-B68', 'bkp-change', tx('Change'), 'edit', row.id) : '';
  return change + bkpUsedHtml(row, used, ownRule) + '<span class="cbpt-soft">' + esc([row.general ? tx('all clients') : '', bkpMade(row)].filter(Boolean).join(' · ')) + '</span>';
}
/** how many entries it has posted; a rule that posted none may be deleted */
function bkpUsedHtml(row, used, ownRule) {
  if (used) return '<span class="cbpt-soft" data-testid="bkp-used">' + esc(used === 1 ? tx('Posted 1 entry') : txf('Posted {n} entries', { n: used })) + '</span>';
  return ownRule ? bkpButton('BKS029-B03', 'bkp-delete', tx('Delete'), 'ask', row.id) : '';
}
/** one written rule on one line */
function bkpRow(row, read) {
  const id = row.id, movable = bkpMovable(row);
  const grip = movable ? '<button type="button" data-cbsid="CMP005" class="bkp-grip" data-testid="bkp-grip" data-id="' + esc(id) + '" title="' + esc(tx('Drag, or use the arrow keys: the higher rule speaks first')) + '" aria-label="' + esc(tx('Move this rule')) + '" onkeydown="bkpKey(event, this.dataset.id)">⠿</button>' : '';
  return '<tr data-testid="bkp-row" data-id="' + esc(id) + '" class="cbpt-r' + (row.on ? '' : ' off') + '" onclick="bkpRowPress(event, this)"' + (movable ? ' draggable="true" ondragstart="RULES_UI.drag = this.dataset.id" ondragover="event.preventDefault()" ondrop="event.preventDefault(); bkpDrop(this.dataset.id)"' : '') + '>' +
    '<td title="' + esc(bkwWhenWords(row.when)) + '">' + bkpShort(row) + bkpHidden(row, read) + '</td><td>' + bkpLedger(row) + '</td><td>' + esc(row.on ? bkpPosting(row) : tx('Off')) + '</td><td class="bkp-end">' + grip + (row.general ? '' : bkpSwitchHtml(row.on, 'switch', id)) + '</td></tr>';
}
/** one taught answer (the payee rule a person's own answer made) */
function bkpLearnedRow(row, at) {
  return '<tr data-testid="bkp-learned" data-id="' + esc(bkrEngineRule(row).id) + '" data-at="' + at + '" class="cbpt-r' + (row.on ? '' : ' off') + '" onclick="bkpRowPress(event, this)"><td>' + esc(row.key) + '</td><td>' + bkpLedger(row) + '</td><td>' + esc(row.on ? bkpPosting(row) : tx('Off')) + '</td><td class="bkp-end">' + bkpSwitchHtml(row.on, 'learnedSwitch', at) + '</td></tr>';
}
const bkpLearnedInside = (at) => '<div class="cbpt-gwt"><p>' + esc(tx('Learned from your own answers for this name: it suggests, you accept.')) + '</p></div><div class="cbpt-act">' + bkpButton('BKS029-B68', 'bkp-learned-forget', tx('Delete'), 'learnedAsk', at) + '<span class="cbpt-soft">' + esc(bkpMade(BANK_RULES.rows[at])) + '</span></div>';
/** a press on a rule's line opens it in the one open box; the grip and the switch keep their own press */
function bkpRowPress(event, line) {
  if (event.target.closest('button:not([data-cbo-press])')) return;
  const open = document.querySelector('#bk_body .cbpt-list tr.cbo-head');
  if (open && open !== line) CBOpenBox.close(open);
  CBOpenBox.toggle(line, line.dataset.at ? bkpLearnedInside(Number(line.dataset.at)) : bkpInside(bkpById(line.dataset.id)));
  CBOpenBox.reveal(line);
}
/** the four figures of the page, each with the rules it stands for */
const BKP_FIGS = { all: () => true, ask: (row) => row.on && !row.posts, auto: (row) => row.on && !!row.posts, off: (row) => !row.on };
function bkpRowsHtml(read) {
  const seen = (html) => !RULES_UI.find || html.replace(/<[^>]*>/g, ' ').toLowerCase().includes(RULES_UI.find.toLowerCase());
  const mine = BKP_FIGS[RULES_UI.tab], written = (BANK_RULES.conditions || []).filter(mine).map((row) => bkpRow(row, read));
  const learned = BANK_RULES.rows.map((row, at) => (mine(row) ? bkpLearnedRow(row, at) : '')).filter(Boolean);
  const rows = written.concat(learned).filter(seen).map((html, at) => (at % 2 ? html.replace('class="cbpt-r', 'class="cbpt-r z') : html));
  if (!rows.length) return '<p class="pe-note" style="padding:16px" data-testid="bkp-none">' + esc(bkpAllRows().length ? tx('Nothing here.') : tx('No rule yet.')) + '</p>';
  return '<table class="cbpt-tb" data-testid="bkp-list">' + '<thead><tr>' + [tx('When the line says'), tx('Post to'), tx('How'), tx('On')].map((head, at) => '<th' + (at === 3 ? ' class="bkp-end"' : '') + '>' + esc(head) + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
}
const bkpFind = (value) => { RULES_UI.find = value; bkpRepaint(); };
const bkpTab = (tab) => { RULES_UI.tab = tab; bkpRepaint(); };
/** the whole page: the one top (CBPageTop), the figures, the list with the form beside it; a redraw keeps the form that is open */
function bkpDraw(body) {
  if (!BKP_FIGS[RULES_UI.tab]) RULES_UI.tab = 'all';
  if (!body.querySelector('.cbpt')) RULES_UI.find = '';
  const page = CBPageTop.draw(body, { id: 'bkp', find: { said: tx('Find a rule'), value: RULES_UI.find, typed: bkpFind }, add: BANK_RULES.conditionsKept ? { words: tx('+ New rule'), testid: 'bkp-new', press: () => bkpNew('out') } : null });
  const count = (key) => bkpAllRows().filter(BKP_FIGS[key]).length; /* sum-ok: a count of rules */
  CBPageTop.figures(page.figures, [{ key: 'all', n: count('all'), words: tx('All') }, { key: 'ask', n: count('ask'), words: tx('suggest') }, { key: 'auto', n: count('auto'), words: tx('post') }, { key: 'off', n: count('off'), words: tx('off') }], RULES_UI.tab, bkpTab);
  const posted = (BANK_RULES.conditions || []).reduce((sum, row) => sum + (row.posted || 0), 0); /* sum-ok: the server's counts of entries */
  page.list.innerHTML = bkpStyle() + (posted ? '<div class="cbpt-act" style="padding:0 12px"><button data-cbsid="CMP005" type="button" class="btn" data-testid="bkp-posted-show" onclick="bkrpList(1)">' + esc(txf('Posted by rules: {n}', { n: posted })) + '</button></div>' : '') + '<div id="bkrp_list"></div>' + bkpRowsHtml(bkpRead());
  page.side.id = 'bkp_side';
  page.side.setAttribute('aria-label', tx('Rule'));
}
/** the form beside the list, as the drawing has it: the same fields as the window a bank line opens */
function bkpOpen(title, line, kept) {
  const side = document.getElementById('bkp_side');
  if (!side) return;
  if (RULES_UI.dirty && !side.hidden && window.CBUnsaved) return CBUnsaved.leave(() => { RULES_UI.dirty = false; bkpOpen(title, line, kept); }); /* another rule opened over typed words is asked about first */
  WRITTEN.line = line;
  side.innerHTML = '<div data-testid="bkw-window"><div class="bkp-head"><h3>' + esc(title) + '</h3><button type="button" data-cbsid="CMP005" class="bkw-x" data-testid="bkp-shut" onclick="bkpClose()" title="' + esc(tx('Close')) + '" aria-label="' + esc(tx('Close')) + '">×</button></div>' +
    '<div class="bkw">' + bkwFieldsHtml(line, kept) + '</div><div class="bkp-foot">' + bkpFormPresses(kept) + '<button data-cbsid="BKS029-B01" type="button" class="btn pri" data-testid="bkw-save" onclick="bkwSave()">' + esc(tx('Save the rule')) + '</button></div></div>';
  side.hidden = false;
  RULES_UI.dirty = false;
  side.oninput = () => { RULES_UI.dirty = true; };
  side.onkeydown = (event) => { if (event.key === 'Escape') { event.preventDefault(); bkpClose(); } };
  if (window.CBUnsaved) CBUnsaved.form({ key: 'bkp-side', dirty: () => RULES_UI.dirty && side.isConnected && !side.hidden });
  setTimeout(bkwBind, 0);
}
/** the presses a kept rule of the business's own carries in its form */
function bkpFormPresses(kept) {
  if (!kept || kept.general) return '';
  return (typeof bkrpButton === 'function' ? bkrpButton(kept) : '') + bkgButtons(kept) + bkpButton('BKS029-B03', 'bkp-forget', tx('Delete'), 'ask', kept.id);
}
/** the person's own way out of the form: typed words are asked about first */
function bkpClose() {
  if (window.CBUnsaved) return CBUnsaved.leave(bkpShut);
  bkpShut();
}
function bkpShut() {
  const side = document.getElementById('bkp_side');
  RULES_UI.dirty = false;
  if (side) { side.hidden = true; side.innerHTML = ''; }
}
function bkpRepaint() {
  const body = document.getElementById('bk_body');
  if (body) bkpDraw(body);
}
/** move a rule `by` places among the client's own: the server's one-step act, once per place, then the page read again */
async function bkpMove(id, by) {
  if (!by) return;
  try {
    for (let step = 0; step < Math.abs(by); step += 1) await api('booksBankRulesSave', { body: { conditions: [{ act: by < 0 ? 'up' : 'down', id }] } });
  } catch (failure) {
    toast(bkrNotKeptWords(failure));
  }
  await bkpRedraw();
}
const bkpPlace = (id) => bkpOwn().map((one) => one.id).indexOf(id);
function bkpDrop(onto) {
  const from = bkpPlace(RULES_UI.drag), to = bkpPlace(onto);
  if (from >= 0 && to >= 0) bkpMove(RULES_UI.drag, to - from);
  RULES_UI.drag = '';
}
function bkpKey(event, id) {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  const at = bkpPlace(id), to = at + (event.key === 'ArrowUp' ? -1 : 1);
  if (to >= 0 && to < bkpOwn().length) bkpMove(id, to - at);
}
const bkpStyle = () => '<style>.cbpt-tb tr.bkp-asked td{background:color-mix(in srgb,var(--accent) 24%,transparent)}.cbpt-tb .bkp-end{text-align:end;white-space:nowrap;width:96px}.bkp-head{display:flex;justify-content:space-between;align-items:center}.bkp-head h3{margin:0;font-size:17px}' +
  '.bkp-foot{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;position:sticky;bottom:0;background:var(--card);padding:4px 0 8px}' +
  '#bk_body button.bkp-grip{all:unset;cursor:grab;line-height:22px;margin-inline-end:10px;opacity:0}#bk_body .cbpt-r:hover button.bkp-grip,#bk_body button.bkp-grip:focus-visible{opacity:1}.bkp-grip:focus-visible{outline:2px solid var(--blue,#2468BD)}' +
  ':root{--bkp-off:#c9c6bd;--bkp-knob:#fff}.bkp-sw{position:relative;vertical-align:middle;width:38px;height:22px;min-height:0!important;padding:0!important;border-radius:11px!important;border:1px solid var(--line)!important;background:var(--bkp-off)!important;cursor:pointer}.bkp-sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--bkp-knob)}.bkp-sw[aria-checked="true"]{background:var(--ok,#1f7a4d)!important}.bkp-sw[aria-checked="true"]::after{left:18px}' +
  '</style>';
