/* app/cap-bank-rules-list.js — the Bank rules page as the accepted drawing draws it (29 Dec 2026): figures on top, the rules in the person's order (dragged), a switch per rule.
 * ID        BKS029
 * OWNS      bkpDraw(body) · the figures that filter · an opened rule read as Given, When, Then · the order by dragging · the on/off switch (the popup a rule is changed or tried in: cap-bank-rules-popup.js)
 * CALLED BY cap-bank-rules-page.js (bkpView, after the rules are read)
 * FLOW      rules read ──▶ each line of the open statement asked of the engine (ruled, then taughtBy) ──▶ figures and lists ──▶ a drag sends the server's own up / down steps
 * ⭐ NO SECOND MATCHER: which rule speaks for a line is the engine's answer alone. Figures that need a statement say so and are never 0 without one.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the order decides which rule speaks)
 */
'use strict';
const RULES_UI = { tab: 'all', find: '', drag: '', open: '', shows: '', was: null }; /* shows: the line the popup stands for; was: the form as it was painted */

/** the lines of the statement this page has read, in the engine's shape; null when none is read (then nothing is counted) */
const bkpStatement = () => (BANK_PAGE.parsed && BANK_PAGE.parsed.lines) || null;
/** what speaks for one line: the written rule the engine picks, else the answer taught before; `auto` when that rule posts it by itself */
function bkpSpeaks(line) {
  const out = !!+line.debit_minor, rule = bkpRuleFor(line, out ? 'out' : 'in');
  const row = rule && (BANK_RULES.conditions || []).filter((one) => one.id === rule.id)[0];
  const auto = out && bkpPostsItself(row, rule, line);
  return { rule, row, what: !rule ? 'none' : auto ? 'auto' : 'ask' };
}
/** the rule that speaks for a line: a written one, else what was taught */
function bkpRuleFor(line, side) {
  const rules = BANK_PAGE.rules || [], account = bkwAccount();
  return CBBankReconMatch.ruled(line, CBBankNear.learned(line, rules, account), side, account) || CBBankReconMatch.taughtBy(rules, side, CBBankRecon.keyOf(line.narration || '', null), line.narration);
}
/** whether a payment out is posted by itself: the rule says so, books allow it, no clash, and the amount is within its limit */
function bkpPostsItself(row, rule, line) {
  return !!(row && row.posts && BANK_RULES.posting && !rule.clash && !CBBankReconMatch.overPostLimit(line, CBBankRulePosting.postLimit(rule, line, bkwAccount(), row.posts.limit_minor))); /* the limit, a box's lower one too, is the engine's question */
}
const bkpRead = () => { const lines = bkpStatement(); return lines ? lines.map((line, at) => ({ line, at, speaks: bkpSpeaks(line) })) : null; };
const bkpAllRows = () => (BANK_RULES.conditions || []).concat(BANK_RULES.rows);
const bkpOwn = () => (BANK_RULES.conditions || []).filter((one) => !one.general);
/** may this rule be dragged: the book keeps an order and the rule is the client's own written one */
const bkpMovable = (row) => !!BANK_RULES.ordered && !row.general && bkpOwn().length > 1;
/** a line with no grip, or no switch, keeps their room: "Try" stands in one column */
const bkpGripGap = () => (BANK_RULES.ordered && bkpOwn().length > 1 ? '<span class="bkp-nogrip" aria-hidden="true">⠿</span>' : '');
const bkpSwitchHtml = (on, act, of) => bkrBtn('bkp-switch', tx('On'), (b) => bkpPressed(b), { code: 'BKS029-B02', face: '', says: tx('On'), switched: !!on, verb: 'TICK', surface: 'own', cls: 'bkp-sw', data: { act, of } });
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
  const names = bkwNames(when), rest = names.length - 2; /* sum-ok: a count of names */
  const words = first ? (names.length > 1 ? names.slice(0, 2).join(' ' + tx('or') + ' ') : names[0]) : bkwWhenWords(Object.assign({}, when, { account: undefined }));
  return esc(words) + bkpShortMore(first ? rest : 0, first && rest <= 0 ? more : 0, names) +
    (when.account ? ' <span class="cbpt-soft">· ' + esc(txf('only {account}', { account: bkwBankName(when.account) })) + '</span>' : '');
}
/** what the short words leave out: further names (kept in the row, so Find meets them), else further conditions */
function bkpShortMore(rest, more, names) {
  if (rest > 0) return ' <span class="cbpt-soft">' + esc(txf('+ {count} more', { count: rest })) + '</span><span hidden> ' + esc(names.slice(2).join(' ')) + '</span>';
  return more > 0 ? ' <span class="cbpt-soft">· ' + esc(more === 1 ? tx('1 more condition') : txf('{n} more conditions', { n: more })) + '</span>' : '';
}
/** an opened rule read as Given, When, Then; what can be done with it stands under it */
function bkpInside(row) {
  const when = Object.assign({}, row.when, { account: undefined, day_from: undefined, day_to: undefined });
  const sets = [when].concat(when.any_of || []), line = (word, said) => '<p><b>' + esc(word) + '</b><span>' + said + '</span></p>';
  const asked = bkpAskedAll(sets, when, line);
  return '<div class="cbpt-gwt">' + line(tx('Given'), esc(bkpGiven(row))) + asked + line(tx('Then'), esc(tx('post to')) + ' ' + bkpLedger(row) + '; ' + esc(bkpHowSaid(row))) + '</div><div class="cbpt-act">' + bkpFoot(row) + '</div>';
}
/** one set stands as it is; several stand in numbered boxes with OR between; a rule with brackets says its one sentence under them */
function bkpAskedAll(sets, when, line) {
  const box = (set, at) => (at ? '<div class="bkp-between">' + esc(tx('OR')) + '</div>' : '') + '<div class="bkp-box" data-testid="bkp-box' + (at + 1) + '"><b>' + esc(txf('{n} · all of these', { n: at + 1 })) + '</b>' + bkpAsked(set, 0, at ? 'all' : when.match, line) + '</div>';
  const asked = sets.length > 1 ? BKP_BOX_STYLE + sets.map(box).join('') : bkpAsked(sets[0], 0, when.match, line);
  return asked + (bkwBracketed(when) ? '<p class="bkp-said" data-testid="bkp-said"><span>' + esc(bkwOccasions(when)) + '</span></p>' : '');
}
const BKP_BOX_STYLE = '<style>.bkp-box{border:1.5px solid var(--line);border-radius:10px;padding:4px 10px;margin:2px 0}.bkp-between{font-weight:700;margin:4px 0 4px 10px}.bkp-said{font-weight:600}</style>';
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
  return row.posts ? txf('posts by itself up to {amount}', { amount: bkMoney(row.posts.limit_minor, bkCur()) }) : tx('it suggests, you accept');
}
/** under the rule: change it, what it has posted or delete it, try it, and who made it */
function bkpFoot(row) {
  const ownRule = !row.general, used = row.posted || 0;
  const change = ownRule ? bkpButton('BKS029-B68', 'bkp-change', tx('Change'), 'edit', row.id) : '';
  const may = ownRule && row.on && !row.posts && row.side === 'out' && !!BANK_RULES.posting;
  return change + (may ? bkpButton('CMP005', 'bkp-post', tx('Post by itself'), 'post', row.id) : '') + bkpUsedHtml(row, used, ownRule) + bkpTryButton(row.id) + '<span class="cbpt-soft">' + esc([row.general ? tx('all clients') : '', bkpMade(row)].filter(Boolean).join(' · ')) + '</span>';
}
/** how many entries it has posted; a rule that posted none may be deleted */
function bkpUsedHtml(row, used, ownRule) {
  if (used) return '<span class="cbpt-soft" data-testid="bkp-used">' + esc(used === 1 ? tx('Posted 1 entry') : txf('Posted {n} entries', { n: used })) + '</span>';
  return ownRule ? bkpButton('BKS029-B03', 'bkp-delete', tx('Delete'), 'ask', row.id) : '';
}
/** the amounts and what happens at each, a line per step; names of one rule that differ say which is which */
function bkpSteps(rule) {
  const rows = bkrlRows(rule, bkrlSaid).map((row) => Object.assign(row, { rule }));
  const differ = new Set(rows.map(bkrsgAmounts)).size > 1;
  const bkpStepCell = (drawStep) => (differ ? rows.map((row) => bkrsgLine('<i>' + esc(row.name) + '</i>') + drawStep(row)).join('') : drawStep(rows[0]));
  return '<td>' + bkpStepCell(bkrsgAmounts) + '</td><td>' + bkpStepCell(bkrsgPills) + '</td>';
}
/** one written rule on one line */
function bkpRow(row, read) {
  const id = row.id, movable = bkpMovable(row);
  const grip = movable ? '<button type="button" data-cbsid="CMP005" class="bkp-grip" data-testid="bkp-grip" data-id="' + esc(id) + '" title="' + esc(tx('Drag, or use the arrow keys: the higher rule speaks first')) + '" aria-label="' + esc(tx('Move this rule')) + '" onkeydown="bkpKey(event, this.dataset.id)">⠿</button>' : '';
  return '<tr data-testid="bkp-row" data-rule="' + esc(id) + '" data-id="' + esc(id) + '" class="cbpt-r bkrsg-band' + (row.on ? '' : ' off') + '" tabindex="0" onclick="bkpRowPress(event, this)" onkeydown="bkpRowKey(event, this)"' + (movable ? ' draggable="true" ondragstart="RULES_UI.drag = this.dataset.id" ondragover="event.preventDefault()" ondrop="event.preventDefault(); bkpDrop(this.dataset.id)"' : '') + '>' +
    '<td title="' + esc(bkwWhenWords(row.when)) + '">' + bkpShort(row) + bkpHidden(row, read) + (row.general ? ' <small class="cbpt-soft">' + esc(tx('all clients')) + '</small>' : '') + '</td><td>' + bkpLedger(row) + '</td>' + bkpSteps(row) + '<td class="bkp-end">' + bkrcpButton(row) + (grip || bkpGripGap()) + (row.general ? '<span class="bkp-nosw"></span>' : bkpSwitchHtml(row.on, 'switch', id)) + '</td></tr>';
}
const bkpLearnedSteps = (rule) => { const row = { learned: true, rule, largest: bkrLargestOf(rule) }; return '<td>' + bkrsgAmounts(row) + '</td><td>' + bkrsgPills(row) + '</td>'; };
/** one taught answer (the payee rule a person's own answer made) */
function bkpLearnedRow(row, at) {
  return '<tr data-testid="bkp-learned" data-id="' + esc(bkrEngineRule(row).id) + '" data-at="' + at + '" class="cbpt-r' + (row.on ? '' : ' off') + '" tabindex="0" onclick="bkpRowPress(event, this)" onkeydown="bkpRowKey(event, this)"><td>' + esc(row.key) + ' <small class="cbpt-soft">' + esc(tx('learned')) + '</small></td><td>' + bkpLedger(row) + '</td>' + bkpLearnedSteps(row) + '<td class="bkp-end">' + bkpGripGap() + bkpSwitchHtml(row.on, 'learnedSwitch', at) + '</td></tr>';
}
const bkpLearnedSaid = () => tx('Learned from your own answers for this name: it suggests, you accept.');
const bkpLearnedWhy = () => tx('It cannot be changed: you can switch it off or delete it.');
const bkpLearnedInside = (at) => '<div class="cbpt-gwt"><p>' + esc(bkpLearnedSaid() + ' ' + bkpLearnedWhy()) + '</p></div><div class="cbpt-act">' + bkpButton('BKS029-B68', 'bkp-learned-forget', tx('Delete'), 'learnedAsk', at) + bkpTryButton(bkrEngineRule(BANK_RULES.rows[at]).id) + '<span class="cbpt-soft">' + esc(bkpMade(BANK_RULES.rows[at])) + '</span></div>';
/** "Try me", inside the opened rule beside Change and Delete */
const bkpTryButton = (id) => bkpButton('CMP005', 'bkp-try', tx('Try me'), 'try', id);
/** the four figures of the page, each with the rules it stands for */
const BKP_FIGS = { all: () => true, ask: (row) => row.on && !row.posts, auto: (row) => row.on && !!row.posts, off: (row) => !row.on };
function bkpRowsHtml(read) {
  const seen = (html) => !RULES_UI.find || html.replace(/<[^>]*>/g, ' ').toLowerCase().includes(RULES_UI.find.toLowerCase());
  const mine = BKP_FIGS[RULES_UI.tab], written = (BANK_RULES.conditions || []).filter(mine).map((row) => bkpRow(row, read));
  const learned = BANK_RULES.rows.map((row, at) => (mine(row) ? bkpLearnedRow(row, at) : '')).filter(Boolean);
  const rows = written.concat(learned).filter(seen).map((html, at) => (at % 2 ? html.replace('class="cbpt-r', 'class="cbpt-r z') : html));
  if (!rows.length) return '<p class="pe-note" style="padding:16px" data-testid="bkp-none">' + esc(bkpAllRows().length ? tx('Nothing here.') : tx('No rule yet.')) + '</p>';
  return BKRSG_STYLE + '<table class="cbpt-tb bkrsg-cards" data-testid="bkp-list">' + '<thead><tr>' + [tx('When the line says'), tx('It goes to'), tx('and the amount is'), tx('then it'), tx('On')].map((head, at) => '<th' + (at === 4 ? ' class="bkp-end"' : '') + '>' + esc(head) + '</th>').join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
}
const bkpFind = (value) => { RULES_UI.find = value; bkpRepaint(); };
const bkpTab = (tab) => { RULES_UI.tab = tab; bkpRepaint(); };
/** how many entries the rules have posted, as a press that lists them; nothing posted, nothing drawn */
function bkpPostedPress() {
  const posted = (BANK_RULES.conditions || []).reduce((sum, row) => sum + (row.posted || 0), 0); /* sum-ok: the server's counts of entries */
  return posted ? '<div class="cbpt-act" style="padding:8px 12px 0">' + bkrBtn('bkp-posted-show', txf('Posted by rules: {n}', { n: posted }), () => bkrpList(1)) + '</div>' : '';
}
/** the whole page: the one top (CBPageTop), the figures, the list across the whole width; a redraw keeps the popup that is open */
function bkpDraw(body) {
  if (!BKP_FIGS[RULES_UI.tab]) RULES_UI.tab = 'all';
  if (!body.querySelector('.cbpt')) RULES_UI.find = '';
  const views = typeof bkrlMenu === 'function' ? { menusRight: [bkrlMenu()], pick: bkrlPick } : null; /* cap-bank-rules-ledger.js: By ledger / By rule */
  const page = CBPageTop.draw(body, { id: 'bkp', ...views, find:{ said: tx('Find a rule'), value: RULES_UI.find, typed: bkpFind }, add: BANK_RULES.conditionsKept ? { words: tx('+ New rule'), testid: 'bkp-new', press: () => bkpNew('out') } : null });
  const count = (key) => (views && bkrlOn() ? bkrlCount(key) : bkpAllRows().filter(BKP_FIGS[key]).length); /* sum-ok: a count of rules, or of lines By ledger */
  CBPageTop.figures(page.figures, [{ key: 'all', n: count('all'), words: tx('All') }, { key: 'ask', n: count('ask'), words: tx('suggest') }, { key: 'auto', n: count('auto'), words: tx('post') }, { key: 'off', n: count('off'), words: tx('off') }], RULES_UI.tab, bkpTab);
  page.list.innerHTML = bkpStyle() + bkpPostedPress() + '<div id="bkrp_list"></div>' + (views && bkrlOn() ? bkrlHtml() : bkpRowsHtml(bkpRead()));
  page.side.id = 'bkp_side'; /* stays hidden: it marks this page for the rule's own "open that rule" presses */
  bkpFollow();
  if (views) bkrlFollow();
  if (typeof bkrcpMark === 'function') bkrcpMark();
}
const bkpLineOf = (id) => Array.from(document.querySelectorAll('#bk_body .cbpt-list tr[data-id]')).filter((one) => one.dataset.id === id)[0];
/** the line's one open box, opened or shut */
function bkpOpenLine(line) {
  const open = document.querySelector('#bk_body .cbpt-list tr.cbo-head');
  if (open && open !== line) CBOpenBox.close(open);
  CBOpenBox.toggle(line, line.dataset.at ? bkpLearnedInside(Number(line.dataset.at)) : bkpInside(bkpById(line.dataset.id)));
  CBOpenBox.reveal(line);
}
/** the line the popup stands for is the open one; a new rule has none */
function bkpMarkLine(id) {
  const open = document.querySelector('#bk_body .cbpt-list tr.cbo-head'), line = id ? bkpLineOf(id) : null;
  if (line && line !== open) return bkpOpenLine(line);
  if (open && open !== line) CBOpenBox.close(open);
}
/** a press anywhere on a rule's line opens it, or shuts it */
function bkpRowPress(event, line) {
  if (!event.target.closest('button:not([data-cbo-press])')) bkpOpenLine(line);
}
/** Enter or Space on the line itself does what a press does */
function bkpRowKey(event, line) {
  if (event.target !== line || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  bkpOpenLine(line);
}
/** the list was drawn again: a rule that is gone takes its popup with it, else its line is marked again */
function bkpFollow() {
  if (!RULES_UI.shows || !bkpPop()) return;
  if (!bkpById(RULES_UI.shows) && !BANK_RULES.rows.some((row) => bkrEngineRule(row).id === RULES_UI.shows)) return bkpShut();
  bkpMarkLine(RULES_UI.shows);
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
const bkpStyle = () => '<style>.cbpt-tb tr.bkp-asked td{background:color-mix(in srgb,var(--accent) 24%,transparent)}.cbpt-tb .bkp-end{text-align:end;white-space:nowrap;width:124px}#bk_body button.bkp-try{min-height:22px;height:22px;padding:0 8px;margin-inline-end:6px;border:0;background:none;color:var(--accent);font-weight:600;font-size:13px;vertical-align:middle;cursor:pointer}#bk_body tr.cbo-head button.bkp-try{color:inherit}.bkp-away{margin-inline-end:auto}.bkp-head{flex:none;display:flex;justify-content:space-between;align-items:center}.bkp-head h3{margin:0;font-size:17px}' +
  '.cbpt-tb tr.cbo-head button.bkp-grip,.cbpt-tb tr.cbo-head .bkp-nogrip{display:none}' +
  '.bkp-foot{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;flex:none;position:sticky;bottom:0;background:var(--card);padding:4px 0 8px}' +
  '#bk_body button.bkp-grip{all:unset;cursor:grab;line-height:22px;margin-inline:8px 10px;opacity:0}#bk_body .cbpt-r:hover button.bkp-grip,#bk_body button.bkp-grip:focus-visible{opacity:1}.bkp-grip:focus-visible{outline:2px solid var(--blue,#2468BD)}.bkp-nogrip{visibility:hidden;line-height:22px;margin-inline-end:10px}.bkp-nosw{display:inline-block;width:38px;vertical-align:middle}@media (max-width:640px){#bk_body .cbpt-tb :is(td,th){padding-inline:6px}#bk_body .cbpt-tb .bkp-end{white-space:normal;width:50px}#bk_body button.bkp-try{display:inline-block;margin:0 0 6px}.bkp-nogrip,.bkp-nosw{display:none}}' +
  '@media (min-width:1300px){#bk_body .cbpt-tb.bkrsg-cards :is(th,td):nth-child(2){width:23%}}' + /* the ledger's name on one or two lines */
  '@media (min-width:641px) and (max-width:1299px){#bk_body .cbpt-tb.bkrsg-cards :is(td,th){padding-inline:6px}#bk_body .cbpt-tb.bkrsg-cards :is(td,th):first-child,#bk_body .cbpt-tb.bkrsg-cards :is(td,th):first-child *{white-space:normal}#bk_body .cbpt-tb.bkrsg-cards .bkp-end{white-space:normal;width:50px}}' + /* a narrower desk: the copy mark stands over the switch */
  ':root{--bkp-off:#c9c6bd;--bkp-knob:#fff}.bkp-sw{position:relative;vertical-align:middle;width:44px;height:22px;min-height:0!important;padding:0!important;border:0!important;background:transparent!important;cursor:pointer}.bkp-sw::before{content:"";position:absolute;left:3px;top:50%;margin-top:-11px;box-sizing:border-box;width:38px;height:22px;border-radius:11px;border:1px solid var(--line);background:var(--bkp-off)}.bkp-sw::after{content:"";position:absolute;left:5px;top:50%;margin-top:-8px;width:16px;height:16px;border-radius:50%;background:var(--bkp-knob)}.bkp-sw[aria-checked="true"]::before{background:var(--ok,#1f7a4d)}.bkp-sw[aria-checked="true"]::after{left:23px}' +
  '</style>';
