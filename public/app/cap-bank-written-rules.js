/* app/cap-bank-written-rules.js — the rules a person WRITES with several conditions (requirement 10, Athi 27 Dec 2026): Make a rule from a line, and the list of them.
 * OWNS      bkwOpen(line) (the window: list, then the form) · bkwEngineRule (a kept rule → the shape the engine reads) · bkwForget · bkwAccount (the statement's bank ledger)
 * CALLED BY cap-bank-rows.js (the line's "Make a rule") · cap-bank-rules.js (the read hands the rules over, Forget) · cap-bank.js and cap-bank-sheet.js (bkwAccount)
 * FLOW      a line → the form, filled from it → "Post as" from the engine's own list (whatIsThis) composed by the engine (resolve) → POST /bank/rules { conditions } → the rules are read again → the lines are proposed again
 * ⭐ MATCHING IS THE ENGINE'S (bank-recon-match ruled): this file reads and writes rules and never decides which line one fits. A rule only PROPOSES.
 * ⭐ SHOWN ONLY WHEN THE BOOK KEEPS THEM (the server's switch): otherwise there is no button and no list.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the entry a later line is proposed with)
 */
'use strict';
const BKW = { line: null };
/** the statement's own bank ledger, as a rule names it */
const bkwAccount = () => String(BANK_PAGE.stmtAcct || BANK_PAGE.acct || '');
/** a kept rule → the rule the engine reads */
function bkwEngineRule(row) {
  const answer = row.answer || {};
  return { id: row.id, side: row.side, when: row.when, has: '', party: answer.party || null, event: bkrEventOf(answer), tax_invoice: answer.tax_invoice || null,
    source: { date: (row.at && bankStoreDayOf(row.at)) || null, narration: '', at: row.at || null, by: row.by_name || null }, from_server: true };
}
/** send one change, read the rules again and propose the lines again; → true when the book took it */
async function bkwSend(change) {
  try {
    await api('booksBankRulesSave', { body: { conditions: [change] } });
  } catch (failure) {
    toast(cbRefusalSaid(failure, tx('The book could not keep this rule.')));
    return false;
  }
  const live = await bkrLoad();
  if (live) BANK_PAGE.rules = live;
  bankExplain();
  bankPaint();
  return true;
}
/** Forget: the rule and its words are deleted from the book */
const bkwForget = (id) => bkwSend({ act: 'forget', id });

/** what the engine's lists read of this shop and statement */
function bkwEngineOpts() {
  return Object.assign({ country: bkbCountry(), own_accounts: bkshOwnAccounts(), statement_account: bkshStatementOwn() }, bkshInputCredit(), bkshGstBasisOpt());
}
/** the answers a rule may post for a line's side: a cost, money that is not a sale, a move between own accounts */
function bkwChoices(out) {
  const said = CBBankEntry.whatIsThis(bkwEngineOpts());
  return (said.items || []).filter((item) => ['expense', 'other_income', 'transfer'].includes(item.id) && (item.side === 'both' || item.side === (out ? 'out' : 'in')))
    .reduce((list, item) => list.concat(item.accounts.map((one) => ({ value: item.id + '|' + (one.code || one.role), label: tx(item.words) + ' · ' + one.name }))), []);
}
/** the engine's list of tax kinds for the pack; none when it names none */
function bkwTaxKinds(dayText) {
  const pack = typeof CBRegulation !== 'undefined' ? CBRegulation.resolve({ country: bkbCountry() }) : null;
  return pack && CBBankEntry.taxKinds ? CBBankEntry.taxKinds(pack, dayText) : [];
}
const bkwOption = (value, label, chosen) => '<option value="' + esc(value) + '"' + (chosen === value ? ' selected' : '') + '>' + esc(label) + '</option>';
const bkwOps = () => [['has', tx('has')], ['is', tx('is exactly')], ['starts', tx('starts with')], ['not', tx('has not')]];
/** one text condition of the form: field, how, words */
function bkwTextRow(number, field, value) {
  return '<div class="bkw-row"><select data-cbsid="BKS017-S07" class="bd-inp" id="bkw_field' + number + '" aria-label="' + esc(tx('Where to look')) + '">' + bkwOption('description', tx('Description'), field) + bkwOption('reference', tx('Reference'), field) + '</select> ' +
    '<select data-cbsid="BKS017-S08" class="bd-inp" id="bkw_op' + number + '" aria-label="' + esc(tx('How it must match')) + '">' + bkwOps().map((one) => bkwOption(one[0], one[1], 'has')).join('') + '</select> ' +
    '<input data-cbsid="BKS017-I01" class="bd-inp" id="bkw_value' + number + '" data-testid="bkw-value' + number + '" maxlength="60" value="' + esc(value) + '" aria-label="' + esc(tx('Words')) + '"></div>';
}
const bkwNumber = (id, label) => '<label>' + esc(label) + ' <input data-cbsid="BKS017-I02" class="bd-inp" id="' + id + '" data-testid="' + id.replace('_', '-') + '" inputmode="decimal" size="8"></label> ';
/** the form, filled from the line it was opened on */
function bkwFormHtml(line) {
  const out = !line.in,
    stmt = line.stmt || {},
    words = String(CBBankRecon.keyOf(stmt.narration || '', null) || '').toLowerCase(),
    kinds = bkwTaxKinds(stmt.date);
  return '<h3>' + esc(tx('Make a rule')) + '</h3><p>' + esc(stmt.narration || '') + '</p><p><b>' + esc(out ? tx('For money out') : tx('For money in')) + '</b></p>' +
    bkwTextRow(1, 'description', words) + bkwTextRow(2, 'reference', '') +
    '<div class="bkw-row">' + bkwNumber('bkw_from', tx('Amount from')) + bkwNumber('bkw_to', tx('to')) + '</div>' +
    '<div class="bkw-row">' + bkwNumber('bkw_day_from', tx('Day of month from')) + bkwNumber('bkw_day_to', tx('to')) + '</div>' +
    '<div class="bkw-row"><label><input data-cbsid="BKS017-I03" type="checkbox" id="bkw_account"> ' + esc(tx('Only this bank account')) + '</label> ' +
    '<select data-cbsid="BKS017-S09" class="bd-inp" id="bkw_match" aria-label="' + esc(tx('Match')) + '">' + bkwOption('all', tx('Match all conditions'), 'all') + bkwOption('any', tx('Match any condition'), 'all') + '</select></div>' +
    '<div class="bkw-row"><label>' + esc(tx('Then post as')) + ' <select data-cbsid="BKS017-S10" class="bd-inp" id="bkw_post" data-testid="bkw-post">' + bkwOption('', tx('Choose'), '') + bkwChoices(out).map((one) => bkwOption(one.value, one.label, '')).join('') + '</select></label> ' +
    (kinds.length ? '<select data-cbsid="BKS017-S11" class="bd-inp" id="bkw_tax" data-testid="bkw-tax" aria-label="' + esc(packWord('taxName')) + '">' + bkwOption('', packWord('taxName') + ' …', '') + kinds.map((one) => bkwOption(one.id, one.name, '')).join('') + '</select>' : '') + '</div>' +
    '<p class="muted">' + esc(tx('A rule only suggests. You still press Add.')) + '</p>' +
    '<button data-cbsid="BKS017-B01" class="btn pri" data-testid="bkw-save" onclick="bkwSave()">' + esc(tx('Save the rule')) + '</button>';
}
/** what a kept rule asks for, in words */
function bkwWhenWords(when) {
  const money = (minor) => bkMoney(minor, bkCur());
  const parts = (when.text || []).map((test) => (test.field === 'reference' ? tx('Reference') : tx('Description')) + ' ' + bkwOps().filter((one) => one[0] === test.op)[0][1] + ' "' + test.value + '"');
  if (when.amount_from != null) parts.push(tx('Amount from') + ' ' + money(when.amount_from));
  if (when.amount_to != null) parts.push(tx('Amount up to') + ' ' + money(when.amount_to));
  if (when.day_from != null) parts.push(tx('Day of month from') + ' ' + when.day_from);
  if (when.day_to != null) parts.push(tx('Day of month up to') + ' ' + when.day_to);
  if (when.account) parts.push(tx('Only this bank account') + ' (' + when.account + ')');
  return parts.join(when.match === 'any' ? ' ' + tx('or') + ' ' : ' ' + tx('and') + ' ');
}
/** the written rules of this book, each with its switch and Forget */
function bkwListHtml() {
  const rows = BANK_RULES.conditions || [];
  if (!rows.length) return '';
  return '<h3>' + esc(tx('Your rules')) + '</h3><table class="bkw-list" data-testid="bkw-list">' + rows.map((row) =>
    '<tr><td>' + esc(row.side === 'out' ? tx('Money out') : tx('Money in')) + '</td><td>' + esc(bkwWhenWords(row.when)) + '</td><td>' + esc((row.answer && (row.answer.class || row.answer.to || row.answer.type)) || '') + '</td>' +
    '<td><button data-cbsid="BKS017-B02" class="btn" data-testid="bkw-switch" onclick="bkwSwitch(\'' + esc(row.id) + '\')">' + esc(row.on ? tx('Switch off') : tx('Switch on')) + '</button> ' +
    '<button data-cbsid="BKS017-B03" class="btn" data-testid="bkw-forget" onclick="bkwDrop(\'' + esc(row.id) + '\')">' + esc(tx('Forget')) + '</button></td></tr>').join('') + '</table>';
}
function bkwOpen(line) {
  BKW.line = line;
  modal('<div data-testid="bkw-window">' + bkwFormHtml(line) + bkwListHtml() + '</div>', true);
}
const bkwField = (id) => String((document.getElementById(id) || {}).value || '').trim();
/** the conditions as typed; a figure that is no number is left as typed so the server refuses it in words */
function bkwWhen() {
  const when = { match: bkwField('bkw_match'), text: [1, 2].map((number) => ({ field: bkwField('bkw_field' + number), op: bkwField('bkw_op' + number), value: bkwField('bkw_value' + number) })).filter((test) => test.value) };
  const amounts = [['amount_from', 'bkw_from'], ['amount_to', 'bkw_to']];
  amounts.forEach((pair) => { const typed = bkwField(pair[1]).replace(/,/g, ''); if (typed) when[pair[0]] = CBMoney.toMinor(typed, bkCur()); });
  [['day_from', 'bkw_day_from'], ['day_to', 'bkw_day_to']].forEach((pair) => { const typed = bkwField(pair[1]); if (typed) when[pair[0]] = Number(typed); });
  if ((document.getElementById('bkw_account') || {}).checked) when.account = bkwAccount();
  return when;
}
/** the answer chosen under "Then post as", composed by the engine as for any line → { answer } or { why } */
function bkwAnswer(line) {
  const chosen = bkwField('bkw_post').split('|');
  if (!chosen[1]) return { why: tx('Choose what the rule posts.') };
  const tax = bkwField('bkw_tax');
  if (document.getElementById('bkw_tax') && !tax && chosen[0] !== 'transfer') return { why: tx('Say the tax kind the rule posts with.') };
  const given = { kind: chosen[0], account: chosen[1] };
  if (tax && chosen[0] !== 'transfer') given.tax_kind = tax;
  const pack = CBRegulation.resolve({ country: bkbCountry() }),
    made = CBBankEntry.eventOfAnswer(given, !line.in, pack, bkwEngineOpts()); /* the entry's kind words and ids only: the figures are each line's own */
  const answer = made && made.event ? bkrFlatAnswer({ event: JSON.parse(JSON.stringify(made.event)) }) : null;
  return answer ? { answer } : { why: (made && made.why) || tx('This answer cannot be kept as a rule.') };
}
async function bkwSave() {
  const line = BKW.line,
    made = bkwAnswer(line);
  if (made.why) return toast(made.why);
  const took = await bkwSend({ act: 'save', id: crypto.randomUUID(), side: line.in ? 'in' : 'out', when: bkwWhen(), answer: made.answer, pack: bkrPackStamp() });
  if (!took) return;
  closeModal();
  toast(tx('Rule saved. It suggests; you still press Add.'));
}
async function bkwSwitch(id) {
  const row = (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
  if (row && (await bkwSend({ act: row.on ? 'off' : 'on', id }))) bkwOpen(BKW.line);
}
async function bkwDrop(id) {
  if (await bkwForget(id)) bkwOpen(BKW.line);
}
