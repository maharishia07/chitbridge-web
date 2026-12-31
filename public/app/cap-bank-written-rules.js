/* app/cap-bank-written-rules.js — the rules a person WRITES with several conditions (requirement 10, the owner 27 Dec 2026): Make a rule from a line, and the list of them.
 * OWNS      bkwOpen(line) (the window: the form, then the list) · bkwFitHtml (the lines the rule being written fits) · bkwWouldMatch / bkwCountWords (the waiting lines it takes, and the near miss) · bkwEngineRule (a kept rule → the shape the engine reads) · bkwForget · bkwAccount (the statement's bank ledger)
 * CALLED BY cap-bank-rows.js (the line's "Make a rule") · cap-bank-rules.js (the read hands the rules over, Forget) · cap-bank.js and cap-bank-sheet.js (bkwAccount)
 * FLOW      a line → one line per condition, filled from it → "Then post to" from the engine's own list (whatIsThis) composed by the engine (eventOfAnswer) → POST /bank/rules { conditions } → the rules are read again → the lines are proposed again
 * ⭐ MATCHING IS THE ENGINE'S (bank-recon-match ruled): this file reads and writes rules and never decides which line one fits. A rule only SUGGESTS; the person accepts.
 * ⭐ SHOWN ONLY WHEN THE BOOK KEEPS THEM (the server's switch): otherwise there is no button and no list.
 * ID        BKS029
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the entry a later line is proposed with)
 */
'use strict';
const WRITTEN = { line: null, conds: [], id: null, first: false, instead: '' }; /* the line the window was opened on, the form's conditions, and the id of the kept rule being changed */
/** the statement's own bank ledger, as a rule names it */
const bkwAccount = () => String(BANK_PAGE.stmtAcct || BANK_PAGE.acct || '');
/** a bank account's name by its number in the chart; the number when the chart does not hold it */
const bkwBankName = (code) => (bkbBanks(BANK_PAGE.accts || []).filter((one) => String(one.code) === String(code))[0] || {}).name || String(code);
/** a kept rule → the rule the engine reads */
function bkwEngineRule(row) {
  const answer = row.answer || {};
  return { id: row.id, side: row.side, when: row.when, has: '', general: !!row.general, clash: row.waits ? tx(row.waits) : undefined, party: answer.party || null, event: bkrEventOf(answer), tax_invoice: answer.tax_invoice || null,
    source: { date: (row.at && bankStoreDayOf(row.at)) || null, narration: '', at: row.at || null, by: row.by_name || null }, place: row.place || undefined, from_server: true };
}
/** send one change, read the rules again and propose the lines again; → true when the book took it */
async function bkwSend(change) {
  try {
    const said = await api('booksBankRulesSave', { body: { conditions: [change] } });
    if (said && said.note) toast(said.note); /* switched on again and it only suggests: the server says why */
  } catch (failure) {
    bkwSay(bkrNotKeptWords(failure));
    return false;
  }
  if (BK.tab === 'bankrules') {
    await bkpRedraw();
    return true;
  }
  const live = await bkrLoad();
  if (live) BANK_PAGE.rules = live;
  bankExplain();
  if (typeof bflRulesRedraw !== 'function' || !bflRulesRedraw()) bankPaint();
  return true;
}
/** Forget: the rule and its words are deleted from the book */
const bkwForget = (id) => bkwSend({ act: 'forget', id });

/** what the engine's lists read of this shop and statement */
function bkwEngineOpts() {
  return Object.assign({ country: bkbCountry(), own_accounts: bkshOwnAccounts(), statement_account: bkshStatementOwn() }, bkshInputCredit(), bkshGstBasisOpt());
}
/** an account's key, and two accounts in the order of their ledger numbers, the numbers the page shows */
const bkwKey = (one) => one.code || one.role;
const bkwByNumber = (a, b) => bflNumber(bkwKey(a)).localeCompare(bflNumber(bkwKey(b)), undefined, { numeric: true });
/** the answers a rule may post for a line's side: a cost, money that is not a sale, a move between own accounts; each named as the page names it, by number under its kind's words */
function bkwChoices(out) {
  const said = CBBankEntry.whatIsThis(bkwEngineOpts());
  return (said.items || []).filter((item) => ['expense', 'other_income', 'transfer'].includes(item.id) && (item.side === 'both' || item.side === (out ? 'out' : 'in'))) /* sum-ok: builds the list of accounts to choose from, no number is added */
    .reduce((list, item) => list.concat(item.accounts.slice().sort(bkwByNumber).map((one) => ({ value: item.id + '|' + bkwKey(one), keys: [one.code, one.role], group: tx(item.words), label: bflNamed(bkwKey(one), one.name) }))), []) /* sum-ok: builds the list of choices, adds no figure */;
}
/** the options of "post to": the kind's words head its own accounts, so each line stays as short as on the page */
function bkwPostOptions(out) {
  const choices = bkwChoices(out);
  return [...new Set(choices.map((one) => one.group))].flatMap((group) => [{ group }].concat(choices.filter((one) => one.group === group).map((one) => [one.value, one.label])));
}
/** "post to": the one dropdown, a kept rule's account chosen */
function bkwPostMenu(out, kept) {
  const chosen = kept ? bkwChoices(out).filter((one) => one.keys.includes(bkwAnswerKey(kept)))[0] : null;
  return bkwMenu('bkw_post', tx('Choose'), chosen ? chosen.value : '', [['', tx('Choose')]].concat(bkwPostOptions(out)), () => bkwCount());
}
/** the engine's list of tax kinds for the pack; none when it names none */
function bkwTaxKinds(dayText) {
  const pack = typeof CBRegulation !== 'undefined' ? CBRegulation.resolve({ country: bkbCountry() }) : null;
  return pack && CBBankEntry.taxKinds ? CBBankEntry.taxKinds(pack, dayText) : [];
}
/** what a condition can look at, and how: [what, its words, [[how, its words]]] */
/** an owner's own business is never called a client */
const bkwFirm = () => typeof CBBooksActing !== 'undefined' && CBBooksActing.isFirm();
const bkwOfThis = () => (bkwFirm() ? tx('of this client') : tx('of this business'));
const bkwTextHows = () => [['has', tx('has it anywhere, also inside a word')], ['is', tx('is exactly')], ['starts', tx('starts with')], ['not', tx('does not have')]];
const bkwKinds = () => [['description', tx('Description'), bkwTextHows()], ['reference', tx('Reference'), bkwTextHows()],
  ['amount', tx('Amount'), [['to', tx('is up to')], ['from', tx('is from')], ['between', tx('is between')], ['exact', tx('is exactly')]]], ['month', tx('Total this month'), [['to', tx('is up to')]]], ['day', tx('Day of the month'), [['between', tx('is between')]]], ['account', tx('Bank account'), [['this', tx('is this account')]]]];
const bkwKind = (what) => bkwKinds().filter((one) => one[0] === what)[0];
/** every dropdown of this form is the one dropdown (CBTopRow, top-row.js), behind this one function; the chosen value stands in a hidden box under the same id, where the form reads it */
const BKW_MENU = {};
function bkwMenu(id, label, value, options, after) {
  BKW_MENU[id] = { label, options, after };
  return '<span class="bkw-dd" id="dd_' + id + '">' + bkwMenuInner(id, value) + '</span>';
}
function bkwMenuInner(id, value) {
  const menu = BKW_MENU[id], testid = id.replace('_', '-');
  return '<input type="hidden" id="' + id + '" value="' + esc(value) + '">' + CBTopRow.html({ testid: testid + '-row', menus: [{ key: id, label: menu.label, value, options: menu.options, testid, plain: true, bare: true }] });
}
function bkwPicked(id, value) {
  const span = document.getElementById('dd_' + id), menu = BKW_MENU[id];
  if (!span || !menu) return;
  span.innerHTML = bkwMenuInner(id, value);
  bkwSay('');
  span.dispatchEvent(new Event('input', { bubbles: true })); /* a pick is work, as a typed word is */
  if (menu.after) menu.after(value);
  bkwTherePaint(); /* every pick can bring the rule against another one */
}
/** the form stands on the page: the dropdowns answer, and "Try this rule" is said for what the rule already asks, before anything is touched */
function bkwShown() {
  bkwBind();
  bkwAboveSync(); /* a kept amount is there before anything is typed */
  bkwTryPaint();
}
/** the dropdowns answer in the window or the side panel the form stands in; bound once per box */
function bkwBind() {
  const form = document.querySelector('.bkw'), host = form && (form.closest('.bkrcp') || form.closest('#bkp_side') || form.closest('dialog'));
  if (!host || host.dataset.bkwBound) return;
  host.dataset.bkwBound = '1';
  CBTopRow.bind(host, { pick: (key, value) => { if (BKW_MENU[key]) bkwPicked(key, value); }, remove: () => {} });
}
/** the conditions that stand under "Given" (which line at all); the rest are the "When" rows */
const bkwIsGiven = (cond) => cond.what === 'day' || cond.what === 'account';
/** one condition on one line; `first` says "When" (or "Or when" for a further set), the others "and", "but" for words the line must not have */
function bkwCondRow(cond, at, match, first) {
  const number = at + 1, given = bkwIsGiven(cond),
    text = cond.what === 'description' || cond.what === 'reference',
    money = cond.what === 'amount' || cond.what === 'month',
    box = (code, id, value, words, hint) => money ? bkwMoneyBox(id, value, words) : '<input data-cbsid="' + code + '" class="inp' + (text ? ' bkw-words' : ' bkw-num') + '" id="' + id + '" data-testid="' + id.replace('_', '-') + '" maxlength="' + (text ? 200 : 20) + '"' + (text ? '' : ' inputmode="numeric"') + ' value="' + esc(value) + '" placeholder="' + esc(hint || '') + '" aria-label="' + esc(words) + '">';
  const head = '<b class="' + (first ? '' : 'bkw-and') + '">' + esc(bkwCondWord(cond, match, first, given)) + '</b>' + (first && !cond.set ? '<span class="bkw-say">' + esc(tx('the bank line says')) + '</span>' : '');
  const look = cond.what === 'account' ? bkwAccountLook(cond, number)
    : cond.what === 'day' ? '<span>' + esc(tx('the day of the month is between')) + '</span>' + box('BKS017-I01', 'bkw_value' + number, cond.v, tx('First day'), '1') + '<span>' + esc(tx('and')) + '</span>' + box('BKS017-I02', 'bkw_upper' + number, cond.w, tx('Last day'), '6')
    : bkwTextLook(cond, number, text, box);
  return '<div class="bkw-row">' + head + look + bkwRemovePress(number, at) + '</div>';
}
/** the word a condition's row opens with */
function bkwCondWord(cond, match, first, given) {
  if (first) return cond.set ? tx('Or when') : tx('When');
  if (match === 'any' && !given) return tx('or');
  return cond.how === 'not' ? tx('but') : tx('and');
}
/** "the account is" with the bank accounts */
function bkwAccountLook(cond, number) {
  const accounts = bkbBanks(BANK_PAGE.accts || []).map((one) => [String(one.code), one.name]);
  return '<span>' + esc(tx('the account is')) + '</span>' + bkwMenu('bkw_value' + number, tx('Bank account'), cond.v, [['', tx('Choose')]].concat(accounts), bkwShape);
}
/** where to look, how it must match and the value or values */
function bkwTextLook(cond, number, text, box) {
  const where = bkwKinds().filter((one) => one[0] !== 'day' && one[0] !== 'account').map((one) => [one[0], one[1]]);
  return bkwMenu('bkw_what' + number, tx('Where to look'), cond.what, where, bkwShape) +
    bkwMenu('bkw_how' + number, tx('How it must match'), cond.how, bkwKind(cond.what)[2], bkwShape) +
    (text ? bkwWordsBox(number, cond) : box('BKS017-I01', 'bkw_value' + number, cond.v, tx('Value'), '')) +
    (cond.how === 'between' ? '<span>' + esc(tx('and')) + '</span>' + box('BKS017-I02', 'bkw_upper' + number, cond.w, tx('Upper value')) : '');
}
/** a condition can be removed while another one stays */
function bkwRemovePress(number, at) {
  if (!(WRITTEN.conds.length > 1)) return '';
  return bkrBtn('bkw-remove' + number, tx('Remove this condition'), (b) => bkwRemove(Number(b.dataset.at)), { code: 'BKS029-B05', verb: 'CLOSE', face: '×', says: tx('Remove this condition'), surface: 'own', cls: 'bkw-x', data: { at } });
}
const bkwField = (id) => String((document.getElementById(id) || {}).value || '').trim();
/** what is on the screen → WRITTEN.conds, so a redraw keeps what was typed; a changed "what" starts its "how" again */
function bkwRead() {
  WRITTEN.conds = WRITTEN.conds.map((cond, at) => {
    const what = bkwField('bkw_what' + (at + 1)) || cond.what,
      hows = bkwKind(what)[2].map((one) => one[0]),
      how = bkwField('bkw_how' + (at + 1));
    const own = document.getElementById('bkw_boxto' + (cond.set || 0)), post = own ? own.value.trim() : cond.post; /* the box's own "posts up to" rides on each of its rows */
    if (what !== cond.what) return { what, how: hows[0], v: '', w: '', set: cond.set, post };
    if (cond.stop) return Object.assign({}, cond, { v: bkwField('bkw_limit') });
    return { what, step: cond.step, how: hows.includes(how) ? how : hows[0], v: document.getElementById('bkw_kept' + (at + 1)) ? bkwJoinWords(bkwWordsOf(at + 1)) : bkwField('bkw_value' + (at + 1)), w: bkwField('bkw_upper' + (at + 1)), set: cond.set, post };
  });
}
/** the sets a rule has ("When", then each "Or when"), numbered 0.. in the order they stand */
function bkwSets() {
  const seen = [...new Set(WRITTEN.conds.filter((cond) => !bkwIsGiven(cond)).map((cond) => cond.set || 0))].sort((a, b) => a - b);
  WRITTEN.conds.forEach((cond) => { if (!bkwIsGiven(cond)) cond.set = seen.indexOf(cond.set || 0); });
  return seen.length || 1;
}
const bkwRowsHtml = (match) => {
  const sets = bkwSets();
  return Array.from({ length: sets }, (_, set) => {
    const mine = WRITTEN.conds.map((cond, at) => ({ cond, at })).filter((one) => !bkwIsGiven(one.cond) && (one.cond.set || 0) === set && one.at !== bkwStepAt(match));
    const rows = mine.map((one, place) => bkwCondRow(one.cond, one.at, match, place === 0)).join('') +
      '<div class="bkw-row">' + bkrBtn('bkw-add' + (set || ''), tx('+ and'), (b) => bkwAdd(Number(b.dataset.set)), { code: 'BKS029-B04', verb: 'ADD', surface: 'own', cls: 'bkw-t', data: { set } }) + '</div>';
    return bkwBoxHtml(set, sets, rows + bkwBoxToHtml(set, sets, mine.map((one) => one.cond)));
  }).join('') + (match !== 'any' && sets < 6 ? '<div class="bkw-row">' + bkrBtn('bkw-or', tx('+ or when'), () => bkwOr(), { verb: 'ADD', surface: 'own', cls: 'bkw-t' }) + '</div>' : '');
};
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
    bkrBtn('bkw-above-stop', tx('Leave larger lines to me'), () => bkwStepAdd(true), { verb: 'CLOSE', face: '×', says: tx('Leave larger lines to me'), surface: 'own', cls: 'bkw-x' }) + '</div>';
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
/** the two offers under Given, each while the rule does not say it yet */
const bkwGiveHtml = () => ['account', 'day'].filter((what) => !WRITTEN.conds.some((cond) => cond.what === what))
  .map((what) => bkrBtn('bkw-give-' + what, what === 'account' ? tx('+ and account') : tx('+ and day'), (b) => bkwGive(b.dataset.what), { verb: 'ADD', data: { what } })).join(' ');
function bkwGive(what) {
  bkwRead();
  WRITTEN.conds.push({ what, how: bkwKind(what)[2][0][0], v: what === 'account' ? bkwAccount() : '', w: '' });
  bkwDrawRows();
}
/** draw the condition rows again without marking the form as changed */
function bkwDrawRows() {
  const rows = document.getElementById('bkw_rows');
  rows.innerHTML = bkwRowsHtml(bkwField('bkw_match'));
  const steps = document.getElementById('bkw_steps');
  if (steps) steps.innerHTML = bkwStepsHtml(bkwField('bkw_match'));
  const given = document.getElementById('bkw_given');
  if (given) given.innerHTML = bkwGivenHtml(bkwField('bkw_match'));
  const give = document.getElementById('bkw_give');
  if (give) give.innerHTML = bkwGiveHtml();
  bkwCount();
  bkwBind();
  if (rows.querySelectorAll) rows.querySelectorAll('input').forEach((box) => { const held = box.value; box.defaultValue = ''; box.value = held; }); /* a redraw is not a save: what a box holds still asks before the window goes */
}
function bkwShape() {
  bkwRead();
  bkwDrawRows();
}
function bkwAdd(set) {
  bkwRead();
  const used = WRITTEN.conds.filter((cond) => (cond.set || 0) === (set || 0)).map((cond) => cond.what);
  const what = ['description', 'amount', 'reference', 'month'].filter((one) => !used.includes(one))[0] || 'description';
  WRITTEN.conds.push({ what, how: bkwKind(what)[2][0][0], v: '', w: '', set: set || 0 });
  bkwDrawRows();
}
function bkwOr() {
  bkwRead();
  WRITTEN.conds.push({ what: 'description', how: 'has', v: '', w: '', set: bkwSets() });
  bkwDrawRows();
}
function bkwRemove(at) {
  bkwRead();
  WRITTEN.conds.splice(at, 1);
  bkwDrawRows();
}
/** the conditions the form opens with: a kept rule's own, else the line's words and its amount as the most the rule takes */
function bkwStartConds(line, kept) {
  const ends = kept && kept.posts && kept.when.amount_to === kept.posts.limit_minor; /* the rule takes nothing above what it posts */
  if (kept) return bkwCondsOf(kept.when).map((cond) => (cond.what === 'amount' && cond.how === 'to' ? Object.assign(cond, { step: true, stop: !!ends }) : cond));
  const stmt = line.stmt || {},
    words = String(CBBankRecon.keyOf(stmt.narration || '', null) || '').toLowerCase(),
    minor = +(line.in ? stmt.credit_minor : stmt.debit_minor) || 0;
  const conds = [{ what: 'description', how: 'has', v: words, w: '' }];
  if (minor) conds.push({ what: 'amount', how: 'to', v: String(bkMoney(minor, bkCur())).replace(/^\D+|\D+$/g, ''), w: '' });
  return conds;
}
/** the tax choice beside the account, where the pack has tax kinds */
function bkwTaxPick(kinds, kept) {
  if (!kinds.length) return '';
  const chosen = ((kept || {}).answer || {}).tax_kind || '';
  return bkwMenu('bkw_tax', txf('Choose {tax}', { tax: packWord('taxName') }), chosen, kinds.map((one) => [one.id, bkwTaxWords(one)]));
}
/** a tax choice as a person says it: "With <tax>" for the pack's taxed supply, its own short name for one that bears none; a numbered rate keeps its name */
function bkwTaxWords(kind) {
  if (/_\d/.test(kind.id)) return kind.name;
  if (kind.rate > 0) return txf('With {tax}', { tax: packWord('taxName') });
  const pack = CBRegulation.resolve({ country: bkbCountry() }), own = (((pack || {}).tax || {}).supplyKinds || {})[kind.id];
  return (own && own.short) || kind.name;
}
const BKW_STYLE = '<style>.bkw-box{border:1.5px solid var(--line);border-radius:10px;padding:6px 8px}.bkw-boxhead{display:flex;justify-content:space-between;align-items:center}.bkw-between{font-weight:700;margin:6px 0 6px 10px}.bkw-wordsof{display:inline-flex;gap:4px;align-items:center;flex-wrap:wrap;max-width:100%}.bkw-chip{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--line);border-radius:99px;padding:1px 4px 1px 10px;font-weight:600;overflow-wrap:anywhere}.bkw-chip button{border:0;background:transparent;cursor:pointer;min-width:28px;min-height:28px;font-size:15px;color:inherit}.bkw-joint{margin:0 4px}.bkw-chips{display:contents}.bkw-chip .bkw-chip-word{min-width:0;font:inherit;font-size:13px;padding:0}.bkw-chip.marked{outline:2px solid var(--accent);background:color-mix(in srgb,var(--accent) 16%,transparent)}.bkw-find{width:11em}.bkw-gone{flex-basis:100%;font-size:13px}.bkw-gone:empty{display:none}.bkw-occ{margin:6px 0;font-weight:600}.bkw-blk{border-inline-start:3px solid var(--line);padding-inline-start:10px;margin:2px 0 6px}.bkw .bkw-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:2px 0}.bkw .bkw-row[hidden]{display:none}.bkw-walk{border-color:var(--accent)!important}.bkw-walk progress{display:block;width:100%;height:8px;margin:6px 0;accent-color:var(--accent)}.bkw-walk ul{list-style:none;margin:0;padding:0;min-height:120px}.bkw-walk li{line-height:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bkw-walk li:last-child{animation:bkw-in .18s ease-out}.bkw-walk li b{display:inline-block;width:18px}.bkw-walk .ok b{color:var(--ok,#1f7a4d)}.bkw-walk .hit b{color:var(--amber,#9a5b00)}@keyframes bkw-in{from{opacity:0;transform:translateY(8px)}}@media(prefers-reduced-motion:reduce){.bkw-walk li:last-child{animation:none}}.bkw-there{border:2px solid var(--amber,#9a5b00);border-radius:10px;padding:8px 12px;margin:8px 0}.bkw .pe-note,.bkw .pe-warn{margin:2px 0}.bkw h3{margin:4px 0;font-size:15px}.bkw-row>b{min-width:56px}.bkw-dd [aria-invalid]{border:2px solid var(--red,#c4562f)!important}.bkw .bkw-said{margin:2px 0}.bkw-and{font-weight:400;color:var(--grey)}.bkw input.inp{width:auto;padding:4px 8px}.bkw input.bkw-num{max-width:96px}.bkw input.bkw-words{flex:1;min-width:120px}.bkw select.inp{max-width:250px;padding:4px 8px}.bkw button.bkw-t{border:0;background:none;color:var(--accent);font:inherit;font-weight:600;cursor:pointer;padding:0 6px;min-height:28px}#bk_body #bkp_side .bkw button.bkw-link,.bkw button.bkw-link{border:0;background:none;color:var(--accent);min-height:0;height:auto;padding:0;font-size:12.5px;font-weight:600;text-decoration:underline}.bkw-x{border:0;background:none;font:inherit;cursor:pointer;padding:4px 8px}.bkw-dd{display:inline-block}.bkw-fit{width:100%}.bkw-fit td{padding:2px 6px}' +
  /* shut, the rule is one sentence; what stands under More stays in the form (read and saved as ever), only not on the screen */
  '.bkw [hidden]{display:none!important}.bkw .bkw-chip{padding-inline:10px 6px}.bkw-say{display:none}.bkw:has(#bkw_state[data-shut]) .bkw-say{display:inline}.bkw:has(#bkw_state[data-shut]) :is(.bkw-rest,#bkw_rows .bkw-dd,#bkw_rows [data-testid^="bkw-add"],#bkw_rows [data-testid="bkw-or"]){display:none}' +
  '.bkw:has(#bkw_state[data-shut]) .bkw-blk{border:0;padding-block:0;margin-block:0}' +
  '.bkw:has(#bkw_state):not([data-try]) #bkw_try:not([data-open]){display:none}' +
  '.bkw:has(#bkw_state[data-shut]) .bkw-blk :is(.bkw-row,#bkw_upline){padding-inline-start:92px;position:relative}.bkw:has(#bkw_state[data-shut]) .bkw-blk .bkw-row>:is(b,.bkw-lab){position:absolute;inset-inline-start:0;top:50%;transform:translateY(-50%);font-weight:400;color:var(--muted)}' +
  '@media(max-width:520px){.bkw:has(#bkw_state[data-shut]) .bkw-blk :is(.bkw-row,#bkw_upline){padding-inline-start:0}.bkw:has(#bkw_state[data-shut]) .bkw-blk .bkw-row>:is(b,.bkw-lab){position:static;transform:none;flex-basis:100%}}' +
  '.bkw-fit td{vertical-align:baseline;border-top:1px solid var(--line)}.bkw-fit .pe-note:empty{display:none}@media(max-width:520px){.bkw-fit tr{display:grid;grid-template-columns:auto 1fr auto;column-gap:4px;border-top:1px solid var(--line)}.bkw-fit td{border:0}.bkw-fit td:last-child{grid-column:2/-1}}</style>';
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
/* the form as the accepted drawing lays it out: Given (which money, which account, which day), When / and / but, Then post to, then suggest or post by itself, Else */
function bkwFieldsHtml(line, kept) {
  const out = !line.in,
    stmt = line.stmt || {},
    match = kept ? kept.when.match : 'all';
  WRITTEN.conds = bkwStartConds(line, kept);
  WRITTEN.id = kept ? kept.id : null;
  BKW_JOIN.declined = false;
  WRITTEN.first = false;
  WRITTEN.instead = '';
  WRITTEN.only = null;
  const block = (inner) => '<div class="bkw-blk">' + inner + '</div>';
  const side = bkwSideHtml(out, !kept && !stmt.narration), scope = bkwScopeHtml(kept), shut = bkwPlain(line, kept);
  setTimeout(bkwShown, 0); /* the window or panel holds the form by then */
  return BKW_STYLE + (stmt.narration ? '<p class="pe-note">' + esc(stmt.narration) + '</p>' : '') +
    '<span id="bkw_state" hidden' + (shut ? ' data-shut' : '') + '></span>' +
    block('<div class="bkw-row bkw-rest"><b>' + esc(tx('Given')) + '</b>' + side + scope + '<span class="bkw-give" id="bkw_give">' + bkwGiveHtml() + '</span></div><div id="bkw_given" class="bkw-rest" oninput="bkwCount()">' + bkwGivenHtml(match) + '</div>') +
    block('<div id="bkw_rows" oninput="bkwCount()">' + bkwRowsHtml(match) + '</div>' + bkwMatchHtml(match)) +
    '<p class="bkw-occ" id="bkw_occ" data-testid="bkw-occasions" hidden></p>' +
    block('<div class="bkw-row"><b class="bkw-rest">' + esc(tx('Then')) + '</b><span class="bkw-rest">' + esc(tx('post to')) + '</span><span class="bkw-say bkw-lab">' + esc(tx('put it in')) + '</span>' + bkwPostMenu(out, kept) +
      bkwTaxPick(bkwTaxKinds(stmt.date), kept) +
      bkrBtn('bkw-see', tx('See the ledger'), () => bkwLedger(), { surface: 'own', cls: 'bkw-t bkw-link' }) + '</div><div oninput="bkwCount()">' + bkwHowHtml(out, kept) + '</div><div id="bkw_steps" oninput="bkwCount()">' + bkwStepsHtml(match) + '</div>') +
    '<div class="bkw-row">' + bkrBtn('bkw-more', shut ? tx('More') : tx('Less'), (b) => bkwMore(b), { surface: 'own', cls: 'bkw-t', pressed: !shut }) + bkrBtn('bkw-try-open', tx('Try this rule'), (b) => bkwTryShow(b), { surface: 'own', cls: 'bkw-t', pressed: false }) + '</div>' +
    '<div id="bkw_there"></div><div id="bkw_count">' + bkwFitHtml(bkwWhenOf(match), out) + '</div>' + bkwTryHtml();
}
/** a rule started from the page chooses its side; one started from a line keeps the line's */
function bkwSideHtml(out, free) {
  if (free) return bkwMenu('bkw_side', tx('Money in or out'), out ? 'out' : 'in', [['out', tx('money goes out')], ['in', tx('money comes in')]], bkwSide);
  return '<span>' + esc(out ? tx('money goes out') : tx('money comes in')) + '</span>';
}
/** this business, or all of a firm's clients where the person may share */
function bkwScopeHtml(kept) {
  if (!BANK_RULES.mayShare) return '<span>' + esc(bkwOfThis()) + '</span>';
  return bkwMenu('bkw_for', tx('For which clients'), kept && (kept.general || kept.shared) ? 'all' : 'this', [['this', bkwOfThis()], ['all', tx('of all my clients')]]);
}
/** all conditions or any: asked only of a rule that already matches any */
function bkwMatchHtml(match) {
  if (match !== 'any') return '<input type="hidden" id="bkw_match" value="all">';
  return '<div class="bkw-row"><b>' + esc(tx('Match')) + '</b>' + bkwMenu('bkw_match', tx('Match'), match, [['all', tx('all conditions')], ['any', tx('any condition')]], bkwShape) + '</div>';
}
/** suggest, or post by itself up to an amount: the amount in the shop's money beside the choice, one line under it that follows what is typed. Offered only where the server posts, for money out */
function bkwHowHtml(out, kept) {
  const can = !!BANK_RULES.posting && out, limit = kept && kept.posts ? kept.posts.limit_minor : 0, posting = limit > 0 || (!kept && bkwStartsPosting(out)), shut = posting ? '' : ' hidden';
  BKW_OFFER.asked = false;
  return '<div class="bkw-row"><b class="bkw-and">' + esc(tx('and')) + '</b>' + bkwMenu('bkw_auto', tx('suggest it, I accept'), posting ? 'post' : '', [['', tx('suggest it, I accept')], ['post', tx('post it by itself, up to'), '', !can]], bkwAuto) +
    '<span id="bkw_upto"' + shut + '>' + bkwLimitBox(limit) + '</span>' + bkrBtn('bkw-offer', tx('Use that amount'), (b) => bkwOfferTake(b), { surface: 'own', cls: 'bkw-t bkw-link', id: 'bkw_offer', unshown: true }) + '</div>' +
    '<p class="pe-note" id="bkw_upline" data-testid="bkw-upline" aria-live="polite"' + shut + '>' + esc(bkwUpSaid(limit)) + '</p>' +
    bkrBtn('bkw-amount-out', tx('Take the amount out of When'), () => bkwAmountOut(), { id: 'bkw_amount_out', unshown: true }) + bkwWhyNotHtml(out);
}
/** why posting by itself is not offered here, when it is not */
function bkwWhyNotHtml(out) {
  if (!out) return '<p class="pe-note" data-testid="bkw-only-suggests">' + esc(tx('Money in is never posted by itself: the rule suggests, you accept.')) + '</p>';
  return BANK_RULES.posting ? '' : '<p class="pe-note" data-testid="bkw-posting-off">' + esc(tx('Posting by itself is switched off for this business: the rule suggests, you accept.')) + '</p>';
}
/** money in or out chosen: the form again for that side, the words typed kept */
function bkwSide(value) {
  bkwRead();
  const held = WRITTEN.conds, box = document.querySelector('.bkw');
  WRITTEN.line = { in: value === 'in', stmt: {} };
  if (!box) return;
  box.innerHTML = bkwFieldsHtml(WRITTEN.line);
  WRITTEN.conds = held;
  bkwDrawRows();
}
/** the statement lines still waiting for an answer, as the page's one grouping holds them; none where no statement is open */
function bkwWaiting() {
  const sheet = typeof bulkSheet === 'function' ? bulkSheet() : null;
  if (!sheet || !sheet.ctl) return [];
  const groups = bghGroups();
  return [].concat(...[].concat(groups.sure, groups.likely, groups.needs).map((group) => group.items)).filter((item) => item && item.line).map((item) => item.line);
}
/** what the rule being written would take of the waiting lines: { hits, minor, near }; near = the description fits and the amount does not. The engine's own matcher answers, the one the server posts by:
 *  asked again without the amount, so a line outside it on either side is found. */
function bkwWouldMatch(when, out, lines, account) {
  const side = out ? 'out' : 'in', fits = (asked, line) => !!CBBankReconMatch.ruled(line, [{ side, when: asked }], side, account);
  const minorOf = (line) => (out ? line.debit_minor : line.credit_minor) || 0;
  const own = lines.filter((line) => minorOf(line) > 0), hits = own.filter((line) => fits(when, line));
  const wide = Object.assign({}, when, { amount_from: undefined, amount_to: undefined });
  const asksNear = when.match !== 'any' && !!(when.text || []).length && (when.amount_from != null || when.amount_to != null);
  const near = asksNear ? own.filter((line) => hits.indexOf(line) < 0 && fits(wide, line)).length : 0; /* sum-ok: a count of lines, no money */
  return { hits: hits.length, minor: hits.reduce((sum, line) => sum + minorOf(line), 0), near }; /* sum-ok: the matched lines' own amounts */
}
/** that, in words; nothing without waiting lines or while a figure is not yet a number */
function bkwCountWords(said, out) {
  const when = said.when, lines = when ? bkwWaiting() : [];
  const asked = when && ((when.text || []).length || ['amount_from', 'amount_to', 'day_from', 'day_to', 'account'].some((name) => when[name] !== undefined));
  if (!asked || !lines.length || [when.amount_from, when.amount_to].some((minor) => minor !== undefined && !Number.isSafeInteger(minor))) return '';
  const found = bkwWouldMatch(when, out, lines, bkwAccount());
  const words = [txn('{count} waiting line would match, {sum}', '{count} waiting lines would match, {sum}', found.hits, { sum: bkMoney(found.minor, bkCur()) })];
  if (found.near) words.push(txn('{count} line: description fits, amount does not: please look', '{count} lines: description fits, amount does not: please look', found.near, {}));
  return words.join(' · ');
}
/** the form's warning, only while some line fits by its words and not by its amount */
function bkwNearHtml(said, out) {
  const lines = said.when ? bkwWaiting() : [];
  if (!lines.length || !bkwWouldMatch(said.when, out, lines, bkwAccount()).near) return '';
  return '<p class="pe-warn" data-testid="bkw-near">' + esc(bkwCountWords(said, out)) + '</p>';
}
/** the form goes: the rules page's popup, else the window */
function bkwShut() {
  if (typeof BKRCP !== 'undefined' && BKRCP.node) return bkrcpShut();
  if (typeof bkpPop === 'function' && bkpPop()) return bkpShut();
  closeModal();
}
function bkwFootHtml() {
  return ui.action('cancel', { mount: 'BKS029-U04', key: 'form-cancel', surface: 'dialog', data: { close: '' }, onPress: () => bkwShut() }) + bkrBtn('bkw-save', tx('Save the rule'), () => bkwSave(), { code: 'BKS029-B01', verb: 'SAVE', effect: 'commit', confirmedBy: 'page', surface: 'dialog', tone: 'primary' });
}
/** the account a rule posts to, however its answer names it */
const bkwAnswerKey = (row) => (row.answer || {}).class || (row.answer || {}).to || (row.answer || {}).from || '';
/** what a kept rule posts to, in the same words as the form */
function bkwAnswerWords(row) {
  const answer = row.answer || {},
    key = bkwAnswerKey(row),
    found = bkwChoices(row.side === 'out').filter((one) => one.keys.includes(key))[0];
  return found ? found.label : key ? bflNamed(key, bkshAccountName(key) || key) : answer.type || '';
}
/** the written rules of this book, each with its switch and Forget */
function bkwListHtml() {
  if (BANK_RULES.failed) return bkrUnreadHtml('bkw-unread', 'bkwAgain');
  const rows = BANK_RULES.conditions || [];
  if (!rows.length) return '';
  return '<h3>' + esc(tx('Your rules')) + '</h3><table class="bkw-list" data-testid="bkw-list">' + rows.map((row) =>
    '<tr><td>' + esc(row.side === 'out' ? tx('Money out') : tx('Money in')) + '</td><td>' + esc(bkwWhenWords(row.when)) + '</td>' + bkgForCell(row) + '<td>' + esc(bkwAnswerWords(row)) + '</td>' +
    '<td>' + (row.general ? esc(tx('For a different answer here, make your own rule.')) : bkrBtn('bkw-switch', row.on ? tx('Switch off') : tx('Switch on'), (b) => bkwSwitch(b.dataset.id), { code: 'BKS029-B02', verb: 'CHANGE', data: { id: row.id } }) + ' ' +
    bkrBtn('bkw-forget', tx('Forget'), (b) => bkwDrop(b.dataset.id), { code: 'BKS029-B03', verb: 'REMOVE', data: { id: row.id } })) + bkgButtons(row) + '</td></tr>').join('') + '</table>';
}
/** read the rules once more, then the window again on the same line */
async function bkwAgain() {
  const live = await bkrLoad();
  if (live) BANK_PAGE.rules = live;
  bkwOpen(WRITTEN.line);
}
function bkwOpen(line) {
  WRITTEN.line = line;
  ui.dialog({ pop: 'POP234', mount: 'BKS029-U02', titleText: tx('Make a rule'), testid: 'bkw-window', wide: true, body: '<div class="bkw">' + bkwFieldsHtml(line) + bkwListHtml() + '</div>', footerHtml: bkwFootHtml() });
  if (typeof bkpThereBeside === 'function') bkpThereBeside(document.getElementById('acc_sheet'));
}
/** what was chosen under "post to" → { given } for the engine, or { why } when a choice is missing */
function bkwGiven(untaxed) {
  const chosen = bkwField('bkw_post').split('|');
  if (!chosen[1]) return { why: tx('Choose what the rule posts.'), at: 'bkw_post' };
  const given = { kind: chosen[0], account: chosen[1] };
  if (chosen[0] === 'transfer' || !document.getElementById('bkw_tax')) return { given };
  if (!bkwField('bkw_tax')) return untaxed ? { given } : { why: tx('Say the tax kind the rule posts with.'), at: 'bkw_tax' };
  return { given: Object.assign(given, { tax_kind: bkwField('bkw_tax') }) };
}
/** the answer chosen, composed by the engine as for any line → { answer } or { why } */
function bkwAnswer(line, untaxed) {
  const chosen = bkwGiven(untaxed);
  if (chosen.why) return chosen;
  const pack = CBRegulation.resolve({ country: bkbCountry() }),
    made = CBBankEntry.eventOfAnswer(chosen.given, !line.in, pack, bkwEngineOpts()); /* the entry's kind words and ids only: the figures are each line's own */
  const answer = made && made.event ? bkrFlatAnswer({ event: JSON.parse(JSON.stringify(made.event)) }) : null;
  return answer ? { answer } : { why: (made && made.why) || tx('This answer cannot be kept as a rule.'), at: 'bkw_post' };
}
/** the rule window's refusals: inside the window (saySheet, accounts-page-chrome.js), else on the page */
function bkwSay(words, at) {
  document.querySelectorAll('.bkw-said').forEach((node) => node.remove());
  document.querySelectorAll('.bkw-dd [aria-invalid]').forEach((node) => node.removeAttribute('aria-invalid'));
  const dropdown = words && at && BKW_MENU[at] ? document.getElementById('dd_' + at) : null; /* a dropdown holds its value in a hidden box: marked on its button, said under its row */
  if (dropdown) return bkwSayAt(dropdown, words);
  if (typeof saySheet === 'function') return saySheet(words, at);
  if (words) toast(words);
}
/** say a refusal under the dropdown it is about and put the cursor there */
function bkwSayAt(dropdown, words) {
  const line = document.createElement('p'), press = dropdown.querySelector('button');
  line.className = 'pe-bad bkw-said';
  line.setAttribute('role', 'alert');
  line.setAttribute('data-testid', 'open-say');
  line.textContent = words;
  (dropdown.closest('.bkw-row') || dropdown).after(line);
  if (!press) return;
  press.setAttribute('aria-invalid', 'true');
  press.focus();
}
/** keep what the box holds as a written rule; what is missing or refused is said to the person */
async function bkwSave(told) {
  const line = WRITTEN.line,
    said = bkwWhen(),
    made = said.why ? said : bkwAnswer(line);
  bkwSay('');
  if (made.why) return bkwSay(made.why, made.at);
  const post = bkwPostAsked();
  if (bkwAmountsRefused(said.when, post)) return;
  if (await bkwStopped(told)) return;
  const id = WRITTEN.id || crypto.randomUUID(),
    took = await bkwSend(Object.assign({ act: 'save', id, side: line.in ? 'in' : 'out', when: said.when, answer: made.answer, pack: bkrPackStamp() }, WRITTEN.first ? { first: true } : null));
  if (!took) return;
  WRITTEN.id = id; /* a second press after a refused switch changes this rule, never makes another */
  if (!(await bkwSwitchPosting(id, post))) return;
  return bkwSaved(id, post.posting);
}
/** the two amounts a rule may not be saved with, said where they are typed: posting with no amount, an upper amount not above it */
function bkwAmountsRefused(when, post) {
  if (bkwLimitMissing(post)) return bkwNoLimit(), true;
  if (!bkwStepLow(when, post)) return false;
  bkwSay(txf('The next amount must be above {amount}', { amount: bkMoney(post.limit, bkCur()) }), 'bkw_value' + (bkwStepAt(when.match) + 1));
  return true;
}
/** asked to post by itself, and no amount to post up to */
const bkwLimitMissing = (post) => post.posting && !(post.limit > 0);
/** whether the check against the other rules holds the save back; told: the person has just answered what it found */
async function bkwStopped(told) {
  if (told === true) return bkwTherePaint().length > 0;
  return (await bkwThereStops()) || bkwJoinAsks();
}
/** the form shuts; a rule for all clients asks its own question, else the save is said */
function bkwSaved(id, posting) {
  const everyone = bkwField('bkw_for') === 'all';
  bkwShut();
  if (everyone && bkgAsk(id)) return true;
  toast(posting ? tx('Rule saved.') : tx('Rule saved. It suggests; you accept.'));
  return true;
}
/** what the form asks about posting by itself, and whether the kept rule did so until now */
function bkwPostAsked() {
  const posting = bkwField('bkw_auto') === 'post';
  const limit = posting ? bkwTyped(bkwField('bkw_limit')) : 0;
  const kept = (BANK_RULES.conditions || []).filter((one) => one.id === WRITTEN.id)[0] || {};
  return { posting, limit, posted: !!kept.posts };
}
/** the server's own switch; a refusal is said by bkwSend → false */
async function bkwSwitchPosting(id, post) {
  const now = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  if (post.posting && now && now.posts && now.posts.limit_minor === post.limit) return true; /* a save that only took names out keeps it on, in the name of who switched it on */ /* sum-ok: the same limit again, no figure worked out */
  if (post.posting) return bkwSend({ act: 'post_on', id, limit_minor: post.limit });
  return post.posted ? bkwSend({ act: 'post_off', id }) : true;
}
async function bkwSwitch(id) {
  const row = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  if (row && (await bkwSend({ act: row.on ? 'off' : 'on', id }))) bkwOpen(WRITTEN.line);
}
async function bkwDrop(id) {
  if (await bkwForget(id)) bkwOpen(WRITTEN.line);
}
