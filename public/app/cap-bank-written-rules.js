/* app/cap-bank-written-rules.js — the rules a person WRITES with several conditions (requirement 10, the owner 27 Dec 2026): Make a rule from a line, and the list of them.
 * OWNS      bkwOpen(line) (the window: the form, then the list) · bkwEngineRule (a kept rule → the shape the engine reads) · bkwForget · bkwAccount (the statement's bank ledger)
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
const WRITTEN = { line: null, conds: [], id: null }; /* the line the window was opened on, the form's conditions, and the id of the kept rule being changed */
/** the statement's own bank ledger, as a rule names it */
const bkwAccount = () => String(BANK_PAGE.stmtAcct || BANK_PAGE.acct || '');
/** a kept rule → the rule the engine reads */
function bkwEngineRule(row) {
  const answer = row.answer || {};
  return { id: row.id, side: row.side, when: row.when, has: '', general: !!row.general, clash: row.waits ? tx(row.waits) : undefined, party: answer.party || null, event: bkrEventOf(answer), tax_invoice: answer.tax_invoice || null,
    source: { date: (row.at && bankStoreDayOf(row.at)) || null, narration: '', at: row.at || null, by: row.by_name || null }, place: row.place || undefined, from_server: true };
}
/** send one change, read the rules again and propose the lines again; → true when the book took it */
async function bkwSend(change) {
  try {
    await api('booksBankRulesSave', { body: { conditions: [change] } });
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
    .reduce((list, item) => list.concat(item.accounts.slice().sort(bkwByNumber).map((one) => ({ value: item.id + '|' + bkwKey(one), keys: [one.code, one.role], group: tx(item.words), label: bflNamed(bkwKey(one), one.name) }))), []);
}
/** the options of "post to": the kind's words head its own accounts, so each line stays as short as on the page; a kept rule's account is chosen */
function bkwPostOptions(out, kept) {
  const choices = bkwChoices(out);
  return [...new Set(choices.map((one) => one.group))].map((group) =>
    '<optgroup label="' + esc(group) + '">' + choices.filter((one) => one.group === group).map((one) => bkwOption(one.value, one.label, kept && one.keys.includes(bkwAnswerKey(kept)) ? one.value : '')).join('') + '</optgroup>').join('');
}
/** the engine's list of tax kinds for the pack; none when it names none */
function bkwTaxKinds(dayText) {
  const pack = typeof CBRegulation !== 'undefined' ? CBRegulation.resolve({ country: bkbCountry() }) : null;
  return pack && CBBankEntry.taxKinds ? CBBankEntry.taxKinds(pack, dayText) : [];
}
const bkwOption = (value, label, chosen) => '<option value="' + esc(value) + '"' + (chosen === value ? ' selected' : '') + '>' + esc(label) + '</option>';
/** what a condition can look at, and how: [what, its words, [[how, its words]]] */
const bkwTextHows = () => [['has', tx('has')], ['is', tx('is exactly')], ['starts', tx('starts with')], ['not', tx('has not')]];
const bkwKinds = () => [['description', tx('Description'), bkwTextHows()], ['reference', tx('Reference'), bkwTextHows()],
  ['amount', tx('Amount'), [['to', tx('is up to')], ['from', tx('is from')], ['between', tx('is between')]]], ['day', tx('Day of the month'), [['between', tx('is between')]]], ['account', tx('Bank account'), [['this', tx('is this account')]]]];
const bkwKind = (what) => bkwKinds().filter((one) => one[0] === what)[0];
const bkwSelect = (code, id, words, options, chosen) => '<select data-cbsid="' + code + '" class="inp" id="' + id + '" data-testid="' + id.replace('_', '-') + '" aria-label="' + esc(words) + '" onchange="bkwShape()">' + options.map((one) => bkwOption(one[0], one[1], chosen)).join('') + '</select>';
/** one condition on one line */
function bkwCondRow(cond, at, match) {
  const number = at + 1,
    text = cond.what === 'description' || cond.what === 'reference',
    box = (code, id, value, words) => '<input data-cbsid="' + code + '" class="inp' + (text ? ' bkw-words' : '') + '" id="' + id + '" data-testid="' + id.replace('_', '-') + '" maxlength="60"' + (text ? '' : ' inputmode="decimal"') + ' value="' + esc(value) + '" aria-label="' + esc(words) + '">';
  return '<div class="bkw-row"><b>' + esc(at ? (match === 'any' ? tx('or') : tx('and')) : tx('When')) + '</b>' +
    bkwSelect('BKS017-S07', 'bkw_what' + number, tx('Where to look'), bkwKinds().map((one) => [one[0], one[1]]), cond.what) +
    bkwSelect('BKS017-S08', 'bkw_how' + number, tx('How it must match'), bkwKind(cond.what)[2], cond.how) +
    (cond.what === 'account' ? '' : box('BKS017-I01', 'bkw_value' + number, cond.v, tx('Value'))) +
    (cond.how === 'between' ? '<span>' + esc(tx('and')) + '</span>' + box('BKS017-I02', 'bkw_upper' + number, cond.w, tx('Upper value')) : '') +
    (WRITTEN.conds.length > 1 ? '<button data-cbsid="BKS029-B05" type="button" class="btn" data-testid="bkw-remove' + number + '" data-at="' + at + '" onclick="bkwRemove(Number(this.dataset.at))" aria-label="' + esc(tx('Remove this condition')) + '" title="' + esc(tx('Remove this condition')) + '">✕</button>' : '') + '</div>';
}
const bkwField = (id) => String((document.getElementById(id) || {}).value || '').trim();
/** what is on the screen → WRITTEN.conds, so a redraw keeps what was typed; a changed "what" starts its "how" again */
function bkwRead() {
  WRITTEN.conds = WRITTEN.conds.map((cond, at) => {
    const what = bkwField('bkw_what' + (at + 1)) || cond.what,
      hows = bkwKind(what)[2].map((one) => one[0]),
      how = bkwField('bkw_how' + (at + 1));
    if (what !== cond.what) return { what, how: hows[0], v: '', w: '' };
    return { what, how: hows.includes(how) ? how : hows[0], v: bkwField('bkw_value' + (at + 1)), w: bkwField('bkw_upper' + (at + 1)) };
  });
}
const bkwRowsHtml = (match) => WRITTEN.conds.map((cond, at) => bkwCondRow(cond, at, match)).join('');
function bkwDrawRows() {
  const rows = document.getElementById('bkw_rows');
  rows.innerHTML = bkwRowsHtml(bkwField('bkw_match'));
  if (rows.querySelectorAll) rows.querySelectorAll('input').forEach((box) => { const held = box.value; box.defaultValue = ''; box.value = held; }); /* a redraw is not a save: what a box holds still asks before the window goes */
}
function bkwShape() {
  bkwRead();
  bkwDrawRows();
}
function bkwAdd() {
  bkwRead();
  const what = ['description', 'amount', 'day', 'account', 'reference'].filter((one) => !WRITTEN.conds.some((cond) => cond.what === one))[0] || 'description';
  WRITTEN.conds.push({ what, how: bkwKind(what)[2][0][0], v: '', w: '' });
  bkwDrawRows();
}
function bkwRemove(at) {
  bkwRead();
  WRITTEN.conds.splice(at, 1);
  bkwDrawRows();
}
/** the conditions the form opens with: a kept rule's own, else the line's words and its amount as the most the rule takes */
function bkwStartConds(line, kept) {
  if (kept) return bkwCondsOf(kept.when);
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
  return '<select data-cbsid="BKS017-S11" class="inp" id="bkw_tax" data-testid="bkw-tax" aria-label="' + esc(packWord('taxName')) + '">' + bkwOption('', packWord('taxName') + ' …', '') + kinds.map((one) => bkwOption(one.id, one.name, chosen)).join('') + '</select>';
}
/* the form's fields for a new rule (from this line) or for a kept one: conditions, match, what to post to, the tax kind */
function bkwFieldsHtml(line, kept) {
  const out = !line.in,
    stmt = line.stmt || {},
    match = kept ? kept.when.match : 'all';
  WRITTEN.conds = bkwStartConds(line, kept);
  WRITTEN.id = kept ? kept.id : null;
  return '<p class="pe-note">' + esc(stmt.narration || '') + '</p><p data-testid="bkw-only-suggests"><b>' + esc(tx('Suggests only, you accept.')) + '</b> ' + esc(out ? tx('For money out') : tx('For money in')) + '</p>' +
    '<div id="bkw_rows">' + bkwRowsHtml(match) + '</div>' +
    '<div class="bkw-row"><button data-cbsid="BKS029-B04" type="button" class="btn" data-testid="bkw-add" onclick="bkwAdd()">' + esc(tx('+ Add a condition')) + '</button>' +
    '<label>' + esc(tx('Match')) + ' ' + bkwSelect('BKS017-S09', 'bkw_match', tx('Match'), [['all', tx('all conditions')], ['any', tx('any condition')]], match) + '</label></div>' +
    '<div class="bkw-row"><b>' + esc(tx('Then')) + '</b><label>' + esc(tx('post to')) + ' <select data-cbsid="BKS017-S10" class="inp" id="bkw_post" data-testid="bkw-post">' + bkwOption('', tx('Choose'), '') + bkwPostOptions(out, kept) + '</select></label>' +
    bkwTaxPick(bkwTaxKinds(stmt.date), kept) + '</div>' +
    '';
}
function bkwFootHtml() {
  return '<div class="pe-bad" id="bkw_say" data-testid="bkw-say" role="alert"></div>' +
    '<button data-cbsid="CMP003" type="button" class="btn" onclick="closeModal()">' + esc(tx('Cancel')) + '</button><button data-cbsid="BKS029-B01" type="button" class="btn pri" data-testid="bkw-save" onclick="bkwSave()">' + esc(tx('Save the rule')) + '</button>';
}
/** what a kept rule asks for, in words */
function bkwWhenWords(when) {
  const currency = bkCur();
  const parts = (when.text || []).map((test) => (test.field === 'reference' ? tx('Reference') : tx('Description')) + ' ' + bkwTextHows().filter((one) => one[0] === test.op)[0][1] + ' "' + test.value + '"');
  if (when.amount_from != null && when.amount_to != null) parts.push(tx('Amount') + ' ' + bkMoney(when.amount_from, currency) + ' – ' + bkMoney(when.amount_to, currency));
  else if (when.amount_from != null) parts.push(tx('Amount from') + ' ' + bkMoney(when.amount_from, currency));
  else if (when.amount_to != null) parts.push(tx('Amount up to') + ' ' + bkMoney(when.amount_to, currency));
  if (when.day_from != null) parts.push(tx('Day of month from') + ' ' + when.day_from);
  if (when.day_to != null) parts.push(tx('Day of month up to') + ' ' + when.day_to);
  if (when.account) parts.push(tx('Only this bank account') + ' (' + when.account + ')');
  return parts.join(when.match === 'any' ? ' ' + tx('or') + ' ' : ' · ');
}
/** the amount condition of a kept rule, as one line of the form; none when it names no amount */
function bkwAmountCond(low, high) {
  const major = (minor) => String(bkMoney(minor, bkCur())).replace(/^\D+|\D+$/g, '');
  if (low != null && high != null) return [{ what: 'amount', how: 'between', v: major(low), w: major(high) }];
  if (low != null) return [{ what: 'amount', how: 'from', v: major(low), w: '' }];
  return high != null ? [{ what: 'amount', how: 'to', v: major(high), w: '' }] : [];
}
/** the day-of-month condition, likewise */
function bkwDayCond(when) {
  if (when.day_from == null && when.day_to == null) return [];
  return [{ what: 'day', how: 'between', v: String(when.day_from || ''), w: String(when.day_to || '') }];
}
/** a kept rule's conditions, as the lines of the form */
function bkwCondsOf(when) {
  const conds = (when.text || []).map((test) => ({ what: test.field, how: test.op, v: test.value, w: '' }));
  conds.push(...bkwAmountCond(when.amount_from, when.amount_to), ...bkwDayCond(when));
  if (when.account) conds.push({ what: 'account', how: 'this', v: '', w: '' });
  return conds;
}
/** the account a rule posts to, however its answer names it */
const bkwAnswerKey = (row) => (row.answer || {}).class || (row.answer || {}).to || (row.answer || {}).from || '';
/** what a kept rule posts to, in the same words as the form */
function bkwAnswerWords(row) {
  const answer = row.answer || {},
    key = bkwAnswerKey(row),
    found = bkwChoices(row.side === 'out').filter((one) => one.keys.includes(key))[0];
  return found ? found.label : key || answer.type || '';
}
/** the written rules of this book, each with its switch and Forget */
function bkwListHtml() {
  if (BANK_RULES.failed) return bkrUnreadHtml('bkw-unread', 'bkwAgain');
  const rows = BANK_RULES.conditions || [];
  if (!rows.length) return '';
  return '<h3>' + esc(tx('Your rules')) + '</h3><table class="bkw-list" data-testid="bkw-list">' + rows.map((row) =>
    '<tr><td>' + esc(row.side === 'out' ? tx('Money out') : tx('Money in')) + '</td><td>' + esc(bkwWhenWords(row.when)) + '</td>' + bkgForCell(row) + '<td>' + esc(bkwAnswerWords(row)) + '</td>' +
    '<td>' + (row.general ? esc(tx('For a different answer here, make your own rule.')) : '<button data-cbsid="BKS029-B02" type="button" class="btn" data-testid="bkw-switch" onclick="bkwSwitch(\'' + escJs(row.id) + '\')">' + esc(row.on ? tx('Switch off') : tx('Switch on')) + '</button> ' +
    '<button data-cbsid="BKS029-B03" type="button" class="btn" data-testid="bkw-forget" onclick="bkwDrop(\'' + escJs(row.id) + '\')">' + esc(tx('Forget')) + '</button>') + bkgButtons(row) + '</td></tr>').join('') + '</table>';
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
}
/** one amount line into the rule's two ends; a figure that is no number is left as typed so the server refuses it in words */
function bkwAmountInto(when, cond) {
  const minorOf = (typed) => CBMoney.toMinor(typed.replace(/,/g, ''), bkCur()),
    upper = { to: cond.v, between: cond.w }[cond.how];
  if (cond.how !== 'to' && cond.v) when.amount_from = minorOf(cond.v);
  if (upper) when.amount_to = minorOf(upper);
}
function bkwDayInto(when, cond) {
  if (cond.v) when.day_from = Number(cond.v);
  if (cond.w) when.day_to = Number(cond.w);
}
function bkwAccountInto(when) {
  when.account = bkwAccount();
}
const BKW_INTO = { account: bkwAccountInto, amount: bkwAmountInto, day: bkwDayInto }; /* a named function: an arrow under the key took the name of one elsewhere, and the unsaved check lost two forms by it */
/** the conditions as typed → { when } or { why }. "any" reads one amount, one day, one account: two such lines would be read as one range, so they are refused */
function bkwWhen() {
  bkwRead();
  const when = { match: bkwField('bkw_match'), text: WRITTEN.conds.filter((cond) => !BKW_INTO[cond.what] && cond.v).map((cond) => ({ field: cond.what, op: cond.how, value: cond.v })) },
    others = WRITTEN.conds.filter((cond) => BKW_INTO[cond.what]);
  if (when.match === 'any' && new Set(others.map((cond) => cond.what)).size < others.length) return { why: tx('With "any condition", use one line for the amount, the day and the bank account.'), at: 'bkw_match' };
  others.forEach((cond) => BKW_INTO[cond.what](when, cond));
  return { when };
}
/** what was chosen under "post to" → { given } for the engine, or { why } when a choice is missing */
function bkwGiven() {
  const chosen = bkwField('bkw_post').split('|');
  if (!chosen[1]) return { why: tx('Choose what the rule posts.'), at: 'bkw_post' };
  const given = { kind: chosen[0], account: chosen[1] };
  if (chosen[0] === 'transfer' || !document.getElementById('bkw_tax')) return { given };
  if (!bkwField('bkw_tax')) return { why: tx('Say the tax kind the rule posts with.'), at: 'bkw_tax' };
  return { given: Object.assign(given, { tax_kind: bkwField('bkw_tax') }) };
}
/** the answer chosen, composed by the engine as for any line → { answer } or { why } */
function bkwAnswer(line) {
  const chosen = bkwGiven();
  if (chosen.why) return chosen;
  const pack = CBRegulation.resolve({ country: bkbCountry() }),
    made = CBBankEntry.eventOfAnswer(chosen.given, !line.in, pack, bkwEngineOpts()); /* the entry's kind words and ids only: the figures are each line's own */
  const answer = made && made.event ? bkrFlatAnswer({ event: JSON.parse(JSON.stringify(made.event)) }) : null;
  return answer ? { answer } : { why: (made && made.why) || tx('This answer cannot be kept as a rule.'), at: 'bkw_post' };
}
/** a refusal while the rule window is open stands inside it, above its buttons, and the cursor goes to the box it is about (a message on the page lies under an open window); with no window it is said on the page */
function bkwSay(words, at) {
  const node = document.getElementById('bkw_say');
  if (!node) return void (words && toast(words));
  node.textContent = words;
  const box = at && document.getElementById(at);
  if (!box) return;
  box.setAttribute('aria-invalid', 'true');
  box.focus();
  box.addEventListener('change', () => { node.textContent = ''; box.removeAttribute('aria-invalid'); }, { once: true });
}
/** keep what the box holds as a written rule; what is missing or refused is said to the person */
async function bkwSave() {
  const line = WRITTEN.line,
    said = bkwWhen(),
    made = said.why ? said : bkwAnswer(line);
  bkwSay('');
  if (made.why) return bkwSay(made.why, made.at);
  const id = WRITTEN.id || crypto.randomUUID(),
    took = await bkwSend({ act: 'save', id, side: line.in ? 'in' : 'out', when: said.when, answer: made.answer, pack: bkrPackStamp() });
  if (!took) return;
  closeModal();
  if (bkgAsk(id)) return;
  toast(tx('Rule saved. It suggests; you accept.'));
}
async function bkwSwitch(id) {
  const row = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  if (row && (await bkwSend({ act: row.on ? 'off' : 'on', id }))) bkwOpen(WRITTEN.line);
}
async function bkwDrop(id) {
  if (await bkwForget(id)) bkwOpen(WRITTEN.line);
}
