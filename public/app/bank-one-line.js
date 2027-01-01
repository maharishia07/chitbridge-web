/* app/bank-one-line.js — the open line of the one-screen Bank page: ledger, tax, the entry it makes (debit and credit) and Post. One row only; more rows come when the server takes them.
 * ID        BKS014
 * OWNS      bnoEntryHtml(row) (the entry of a posted line) · bnoNames(row) · bnoLineHtml(row) · bnoLineChanged (a ledger or tax picked) · bnoPost(key) · bnoMoreHtml(item) / bnoPostHtml(ready) beside the ledger
 * CALLED BY bank-one.js
 * FLOW      ledger or tax picked ──▶ the sheet's controller (resolveLine) ──▶ the entry it would make, drawn from the controller's own preview ──▶ Post ──▶ that line alone, by the Add sheet's own run (bkshPostReady, then bkshAfterPost)
 * ⭐ NOTHING NEW POSTS HERE: the once-only key, the duplicate answer and every refusal are the Add sheet's.
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (posts one line)
 */
'use strict';
let BNO_UI = null;
/** the chart and the tax kinds as the Bank's painter reads them from the country pack */
function bnoChart() {
  if (!BNO_UI || BNO_UI.key !== bkshNow().key) {
    const ui = bkshPageUi(document.createElement('div'), () => {});
    BNO_UI = ui ? { key: bkshNow().key, chartOf: ui.chartOf } : null;
  }
  const chart = BNO_UI ? BNO_UI.chartOf() : { expense: [], income: [], taxKinds: [] };
  const shopNamed = (one) => Object.assign({}, one, { name: (one.role && bkshAccountName(one.role)) || one.name }); /* the shop's own name for the ledger, where its chart has one */
  return Object.assign({}, chart, { expense: chart.expense.map(shopNamed), income: chart.income.map(shopNamed) });
}
/** THE ledger's name for a role on this page: the shop's chart, else the country pack's; '' when neither knows it */
const bnoLedgerName = (role) => bkshAccountName(role) || (bnoChart().expense.concat(bnoChart().income).filter((one) => one.role === role)[0] || {}).name || '';
/** the ledger's name a line carries, '' when none yet */
function bnoNames(row) {
  const item = row.item;
  if (!item) return '';
  if (item.entry && item.entry.lines) return bnoLegs(item).filter((leg) => !leg.bank).map((leg) => leg.name).join(' + ');
  const made = item.event && item.event.class, name = made && bnoLedgerName(made);
  return name ? bflNamed(made, name) : '';
}
/** the entry the line makes, as rows of ledger, debit and credit; `bank` marks the statement account's own leg */
function bnoLegs(item) {
  const own = bkshStatementAccount(), lines = (item.entry && item.entry.lines) || [];
  const named = lines.some((leg) => String(bnoRoleOf(leg)) === String(own.code) || bnoCodeOf(leg) === String(own.code)); /* an account with no role of its own stands in the engine's entry as "bank" */
  return lines.map((leg) => bnoLeg(leg, own, named));
}
/** the role, account or code an entry's leg names */
function bnoRoleOf(leg) {
  return leg.role || leg.account || leg.code || '';
}
/** the account code of a leg, as words */
function bnoCodeOf(leg) {
  return String(leg.code || leg.account || '');
}
/** a leg's ledger in words: the statement's own account by its own name, any other by the page's one name for the role */
const bnoLegName = (leg, role, own) => (role === String(own.code) ? bkshAccountName(role) || own.name : bnoLedgerName(role) || leg.name) || String(role);
/** one leg of the entry: its ledger's name, its sides, and whether it is the statement account's own */
function bnoLeg(leg, own, named) {
  const role = !own.role && !named && bnoRoleOf(leg) === 'bank' ? String(own.code) : bnoRoleOf(leg);
  const name = bflNamed(role, bnoLegName(leg, role, own));
  return { name, dr: leg.dr_minor || 0, cr: leg.cr_minor || 0, bank: [String(own.role), String(own.code)].indexOf(String(role)) >= 0 || bnoCodeOf(leg) === String(own.code) };
}
/** an amount inside a line or the box: the figure alone, the currency stands with the totals on top */
const bnoMoney = (minor) => (minor ? bkbFig(minor, undefined).replace(/^[^0-9-]+/, '') : '');
/** the ledger's dropdown: the one dropdown (CBTopRow), entries it may already be first, then the groups; `empty` is what the button says with none chosen */
function bnoSelect(picked, empty, near, groups) {
  const none = empty || tx('Choose');
  const options = [['', none]].concat(bnoGroup(tx('Already in your books'), (near || []).map((one) => bnoOption('near:' + one.id, bnoEntryWords(one)))), groups);
  const value = options.some((one) => one[0] === picked) ? picked : '';
  return CBTopRow.html({ testid: 'bno-account-row', menus: [{ key: 'bno_account', label: none, value, options, testid: 'bno-account', plain: true, bare: true }] });
}
/** a ledger pressed in that dropdown goes the way a changed box does */
function bnoLedgerPicked(key, value) {
  if (key === 'bno_file') return void bnoChoose(value);
  if (key === 'bno_month') return void ({ add: bnoAdd, print: bnoPrint, csv: bankBrsDownload, undoall: bnoUndoAll, reopen: bnoReopen }[value] || (() => {}))();
  if (key === 'bno_tax') return void bnoRatePicked(value);
  if (key === 'bno_more') return value === 'staff' ? void (bnoChoicePress('staff'), bnoAgain()) : void bkbLineAct(BANK_ONE.open, value);
  bnoLineChanged({ target: { value, hasAttribute: () => false, getAttribute: (name) => (name === 'data-bno-pick' ? 'account' : null) } });
}
/** the tax tick beside the ledger; none where the pack asks no kind, nor for a ledger whose purchases are input taxed */
function bnoTick(kind, taxWord) {
  const kinds = bnoKinds();
  if (!bnoRegistered() || !kinds.on || /input_taxed/.test(kind)) return '';
  return '<input data-cbsid="CMP005" type="checkbox" data-bno-pick="tax" data-testid="bno-tax" aria-label="' + bkbE(taxWord) + '"' + (kind && kind !== kinds.off ? ' checked' : '') + '>';
}
/** one row of the box: ledger, amount, tax, debit, credit */
const bnoEntryRow = (ledger, amount, tick, debit, credit) => '<tr><td>' + ledger + '</td><td class="r">' + bnoMoney(amount) + '</td><td' + (tick ? ' data-side="' + bkbE(packWord('taxName')) + '"' : '') + '>' + tick + '</td><td class="r" data-side="' + bkbE(tx('Debit')) + '">' + bnoMoney(debit) + '</td><td class="r" data-side="' + bkbE(tx('Credit')) + '">' + bnoMoney(credit) + '</td></tr>';
/** why nothing may be posted from this page just now, '' when it may: the one hold of all three presses (one line, the ticked lines, the lines of one payee) */
/** why a post press starts off, '' when it does not; and why no post press asks a question */
const bnoOffWhy = () => bnoHold() || (bkshNow().posting ? tx('Posting now.') : '');
const BNO_UNDOABLE = 'a posted line is taken back with Undo, on the line or for the statement';
function bnoHold() {
  if (bnoOwed().length > 0) return tx('Answer the question above the list first: nothing is posted until then.');
  const untickable = bnoRegistered() && bnoChart().taxKinds.length > 0 && !bnoTaxedKinds().length;
  return untickable ? tx('The tax choice cannot be shown here, so this line cannot be posted from this page.') : '';
}
/** the open line: the bank's own row, the ledger's row, the tax row when there is one; close in the box's corner, Post on the right */
function bnoLineHtml(row) {
  const item = row.item, total = item.line.debit_minor || item.line.credit_minor, taxWord = packWord('taxName');
  const picked = bnoPickedOf(item), legs = bnoLegs(item), others = legs.filter((leg) => !leg.bank);
  const first = bnoBankRow(item, legs, total);
  const state = bnoReady(item, picked.account, taxWord);
  bnoSupplierKnown(item); /* a record's number is given to the books, after this paint */
  const second = bnoLedgerRow(item, others[0], picked, taxWord, state.ready);
  const rest = others.slice(1).map((leg) => bnoEntryRow(bkbE(leg.name), leg.dr || leg.cr, '', leg.dr, leg.cr)).join('');
  return '<div class="bno-box" data-testid="bno-entry">' +
    '<table data-testid="bno-legs"><thead><tr><th>' + bkbE(tx('Ledger')) + '</th><th class="r">' + bkbE(tx('Amount')) + '</th><th>' + bkbE(taxWord) + '</th><th class="r">' + bkbE(tx('Debit')) + '</th><th class="r">' + bkbE(tx('Credit')) + '</th></tr></thead><tbody>' + first + second + rest + '</tbody></table>' +
    bnoWarnHtml(state.refused, BNO_NO_TAX.test(picked.event.type || '')) + bnoAskUnderHtml(item) + bnoAfterHtml(item, picked, state.ready) + '</div>';
}
/** the ledger and tax kind the open line carries: what was picked here, else what the engine or the books guessed */
function bnoPickedOf(item) {
  const event = item.event || {}, pick = BANK_ONE.pick && BANK_ONE.pick.key === item.key ? BANK_ONE.pick : null;
  const account = (pick && pick.account) || event.class || '';
  return { event, pick, account, kind: bnoShownKind(item, event, pick) };
}
/** the tax kind the tick shows: an entry that carries tax shows it ticked, whatever else is held */
function bnoShownKind(item, event, pick) {
  if (item.tax && item.tax.tax_minor) return bnoKinds().on;
  return event.tax_kind || (pick && pick.tax) || bnoKinds().off;
}
/** the box's first row: the statement account's own side */
function bnoBankRow(item, legs, total) {
  const bank = legs.filter((leg) => leg.bank)[0];
  if (bank) return bnoEntryRow(bkbE(bank.name), total, '', bank.dr, bank.cr);
  const own = bkshStatementAccount(), out = !!+item.line.debit_minor;
  return bnoEntryRow(bkbE(bflNamed(own.code, own.name || tx('Bank'))), total, '', out ? 0 : total, out ? total : 0);
}
/** whether Post is ready, and what is said when it is not */
function bnoReady(item, account, taxWord) {
  const hold = bnoHold(), ready = !hold && bnoCanPost(item) && !bkshNow().posting;
  return { ready, refused: hold || BANK_ONE.refused || (bnoRateAsked(item) ? txf('Choose the {tax} rate, then post.', { tax: taxWord }) : bnoStillLacks(item, account, taxWord, ready)) };
}
/** what an unready line still lacks, said once a ledger is there and nothing else is being asked */
function bnoStillLacks(item, account, taxWord, ready) {
  if (ready || !account || bkshNow().posting) return '';
  return item.tillAsked || bnoNear(item).length ? '' : bnoUnheld(item) || bnoSupplierWait(item) || bnoWhyNot(item, taxWord);
}
/** what the ledger's button says when its value is none of its choices */
function bnoEmptyWords(item, main, account, list) {
  if (bnoNear(item).length) return tx('Already in your books');
  return main && !list.some((one) => (one.role || one.code || one.id) === account) ? main.name : '';
}
/** a move, a loan or a settlement carries no tax of its own */
const BNO_NO_TAX = /^(contra|tax_payment|loan_taken|loan_repaid|manual|payment_received|payment_made)$/;
/** the box's second row: the ledger's dropdown with Post and More, its amount, the tax tick and its side */
function bnoLedgerRow(item, main, picked, taxWord, ready) {
  const chart = bnoChart(), list = item.line.debit_minor && +item.line.debit_minor ? chart.expense : chart.income;
  const select = bnoSelect(picked.account, bnoEmptyWords(item, main, picked.account, list), bnoNear(item), bnoGroups(item, list));
  const cell = '<div class="bno-ledger"><span class="bno-pick">' + select + '</span>' + (bnoNarrow() ? '' : bnoPostHtml(ready) + bnoMoreHtml(item)) + '</div>';
  const tick = BNO_NO_TAX.test(picked.event.type || '') ? '' : bnoTaxCell(item, picked, taxWord);
  if (!main) return bnoEntryRow(cell, item.line.debit_minor || item.line.credit_minor, tick, 0, 0);
  return bnoEntryRow(cell, main.dr || main.cr, tick, main.dr, main.cr); /* a line that clears an account (card takings) has no class: its ledger is named from the entry */
}
/** the tax column: a menu of rates where the pack has several, else the tick */
function bnoTaxCell(item, picked, taxWord) {
  if (!bnoSeveralRates() || !picked.account) return bnoTick(picked.kind, taxWord) + bnoPhoneTaxHtml(item);
  return bnoNarrow() ? '' : bnoRateCell(item, picked, taxWord); /* on a phone the column is off the screen: the menu stands under the table */
}
/** under the table: the registration's words, and why the line is not posted */
function bnoWarnHtml(refused, noTax) {
  return (bnoRegistered() || noTax ? '' : /* a line that pays a bill or moves money carries no tax of its own: nothing to say about it there */ '<p class="bno-why" data-testid="bno-registration">' + bkbE(bkshFirstWords(bkshNow().said || { ok: true }, bkshNow().taxRegistered)) + '</p>') +
    (refused ? '<p class="bno-why" role="alert" data-testid="bno-refused">' + bkbE(refused) + '</p>' : '');
}
/** the questions under the box: entries it may already be, the till, what it settles, a move between own accounts */
function bnoAskUnderHtml(item) {
  return bnoAskHtml(item) + (bnoNear(item).length ? bnoNearHtml(item) : '') + (item.tillAsked ? bnoTillHtml(item) : '') + bnoSettles(item) + (bnoMovesOwn(item) ? bnoTransfersLink() : '');
}
/** a question the books ask while a line is being posted (the same money already there): it stands under that line, never in a window */
const bnoAskHtml = (item) => (BANK_ONE.ask && BANK_ONE.ask.key === item.key ? '<div class="bno-ask">' + BANK_ONE.ask.html + '</div>' : '');
/** open the line of this ref and put the question under it; false when this screen or the line is not there */
function bnoAskRow(ref, html) {
  const known = BANK_ONE.host && bnoAt() ? bkshNow().ctl.view().items.filter((one) => one.ref === ref)[0] : null;
  if (!known) return false;
  BANK_ONE.ask = { key: known.key, html };
  BANK_ONE.open = known.key;
  bnoAgain();
  if (document.querySelector('[data-testid="bkt-ask"]')) return true;
  BANK_ONE.ask = null; /* the line's box is not drawn: the window asks instead */
  return false;
}
/** the question is answered: it goes */
function bnoAskGone() {
  if (BANK_ONE.ask) { BANK_ONE.ask = null; bnoAgain(); }
}
/** the last rows of the box: the tax invoice, the rule to keep, the other lines of this payee */
function bnoAfterHtml(item, picked, ready) {
  const held = item.needs === 'tax_invoice' ? '<div class="bno-foot">' + bnoButton('bno-held', tx('Tax invoice held'), { 'bno-held': '' }, { verb: 'CONFIRM', effect: 'preference' }) + '</div>' : '';
  const keep = picked.account ? bnoKeepHtml(item, !!picked.event.class && !picked.pick) : '';
  return bnoPhoneRateHtml(item, picked) + bnoSupplierHtml(item) + bnoPhoneActsHtml(item, ready) + bnoBreakHtml(item) + bnoBoxCheckHtml(item, ready) + held + keep + (ready ? bnoManyHtml(item) : '');
}
/** a rule answers the line already: a new one is offered only when the ledger is changed */
const bnoRuleStands = (item) => item.rule === 'learned' && !(BANK_ONE.pick && BANK_ONE.pick.key === item.key);
/** "Make it a rule": ticked where the ledger was suggested when the line was first drawn; without the tick no rule is kept (bkbKeepRule under bkshNow().noTeach) */
function bnoKeepHtml(item, suggested) {
  if (bkbNoCountryWords() || item.tillAsked || bnoRuleStands(item)) return ''; /* no rule can be kept here, or one already answers it */
  if (BANK_ONE.keep[item.key] === undefined) BANK_ONE.keep[item.key] = suggested;
  const on = BANK_ONE.keep[item.key];
  return '<div class="bno-keep"><label><input data-cbsid="CMP005" type="checkbox" data-bno-keep data-testid="bno-keep"' + (on ? ' checked' : '') + '>' + bkbE(tx('Make it a rule')) + '</label></div>';
}
/** the tick as the post reads it: a suggestion nobody touched is answered with itself so that there is a rule to keep */
function bnoKeepReady(key) {
  const item = bkshNow().ctl.view().items.filter((one) => one.key === key)[0];
  /* the same answer the press gives: a shop not registered still names the kind that bears no tax, which the engine asks for */
  if (bnoNeedsAnswer(key, item)) bkshNow().ctl.resolveLine(key, bnoAnswerOf(item));
}
/** a suggestion nobody touched: it is answered with itself so that there is a rule to keep */
function bnoNeedsAnswer(key, item) {
  if (!item || (bkshNow().ctl.view().taught || {})[key]) return false;
  return item.rule !== 'learned' && !!(item.event && item.event.class);
}
/** the tax kind a guess carries */
function bnoKindOfGuess(item, event) {
  if (item.tax && item.tax.tax_minor) return bnoKinds().on || item.tax.kind;
  return event.tax_kind || bnoKinds().off || (item.tax && item.tax.kind) || '';
}
/** what is said of the rule just made: how many lines still to post it now speaks for */
function bnoRuleWords(key) {
  const made = (bkshNow().taughtBefore || {})[key];
  if (!made) return '';
  const more = bkbLineRows().filter((row) => row.item && BNO_TODO.indexOf(row.status) >= 0 && row.item.learned_id === made.id).length; /* sum-ok: a count of lines, said in words */
  return ' ' + (more ? txf('Rule made: {n} more to post now suggest it.', { n: more }) : tx('Rule made.'));
}
/** the old page's own presses that a line still needs here: record from their chit, ask the party, Dues, note, make or forget a rule. Each says itself when it shows and why it is held */
const BNO_ACTS = ['record', 'ask', 'dues', 'note', 'rule', 'forget'];
function bnoMoreHtml(item) {
  const options = bkbLineActions(item.key, BNO_ACTS).map((act) => [act.id, act.label, '', !!act.why]);
  if (!item.line.credit_minor && !bkbReadOnly()) options.push(['staff', tx('Pay staff (wages / super)')]);
  return options.length ? CBTopRow.html({ testid: 'bno-acts', menus: [{ key: 'bno_more', label: tx('More'), said: tx('More'), value: '', options, testid: 'bno-act', plain: true }] }) : '';
}
/** is one of these ledgers (codes or roles) another of the business's own bank accounts */
function bnoOwnAccount(marks) {
  const code = String(bkshStatementAccount().code), others = bkbBanks(bankPageNow().accts || []).filter((acct) => String(acct.code) !== code);
  return marks.some((mark) => others.some((acct) => [acct.code, acct.role].filter(Boolean).map(String).indexOf(String(mark)) >= 0));
}
/** a line still to post that moves money to or from another own account: it needs its own question, so it is posted alone */
const bnoMovesOwn = (item) => bnoOwnAccount(((item.entry && item.entry.lines) || []).map((leg) => leg.role || leg.account || leg.code));
/** the other side of a move is matched on Transfers between accounts */
const bnoTransfersLink = () => '<div>' + bnoButton('bno-transfers', tx('Transfers'), { 'bno-transfers': '' }, { cls: 'bno-mark' }) + '</div>';
/** Post stands beside the ledger, always seen */
const bnoPostHtml = (ready) => bnoButton('bno-post', tx('Post'), { 'bno-post': '' }, { verb: 'POST', effect: 'commit', undoable: BNO_UNDOABLE, off: ready ? undefined : bnoOffWhy() || tx('This line is not ready to post.'), cls: 'btn pri bno-post' });
/** the entries the engine says this line may already be (same amount and side, nearby: the old page's own list), and one entry in words */
const bnoNear = (item) => (item && item.near) || [];
const bnoEntryWords = (one) => [bnoDate(one.date), one.narration, one.entry_no].filter(Boolean).join(' · ');
/** under the line: each entry it may be, for the person to pick, or "it is new". Nothing is answered for them: a second entry pays twice */
function bnoNearHtml(item) {
  return '<div data-testid="bno-near">' + bnoNear(item).map((one) => '<div class="bno-foot"><span class="grow">' + bkbE(tx('Already in your books') + ': ' + bnoEntryWords(one)) + '</span>' + bnoButton('bno-pair', CBBankWords.say('nearYes'), { 'bno-pair': one.id }, { verb: 'CHOOSE', effect: 'preference' }) + '</div>').join('') +
    '<div class="bno-foot">' + bnoButton('bno-new', CBBankWords.say('nearNo'), { 'bno-new': '' }, { verb: 'CHOOSE' }) + '</div></div>';
}
/** the line is that entry: the engine's pairing, then the old page's own follow-up, which writes it as the "same payment" mark; no entry is made */
function bnoMatch(entryId) {
  const key = BANK_ONE.open, said = bkshNow().ctl.pair(key, entryId);
  if (said && said.ok === false) { BANK_ONE.refused = bnoPlain(said.why); return; }
  bkshPageFollows();
  BANK_ONE.pick = null;
  BANK_ONE.open = bnoNextOpen(key);
}
/** the engine's own question for card takings the books hold nothing to clear against: are these sales already in the till or invoices */
function bnoTillHtml(item) {
  const ask = item.ask;
  return '<p class="bno-why" data-testid="bno-till">' + bkbE(ask.words) + '</p><div class="bno-foot">' + ask.answers.map((one, at) => bnoButton('bno-till-' + at, one.words, { 'bno-till': at }, { verb: 'CHOOSE', effect: 'preference' })).join(' ') + '</div>';
}
/** the answer to it: the first says they are not (the sale is posted as proposed), the second names the kind that clears the card account */
function bnoTill(at) {
  const item = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0];
  if (!item || !item.ask) return;
  const said = at === 0 ? bkshNow().ctl.tick(item.key) : bkshNow().ctl.resolveLine(item.key, { kind: item.ask.answers[at].kind });
  BANK_ONE.refused = said && said.ok === false ? bnoPlain(said.why) : '';
}
/** the other lines of the same payee that one press can post with this one: same bank words, same side, same ledger, nothing held against them */
function bnoSamePayee(item) {
  if (typeof bgpWordsOf !== 'function' || bnoMovesOwn(item) || bnoGuess(item) || bnoMarked(item)) return [item];
  const words = bgpWordsOf(item), side = !!item.line.debit_minor, ledger = item.event.class || '';
  const open = bkbLineRows().filter((row) => row.item && BNO_TODO.indexOf(row.status) >= 0).map((row) => row.item);
  return open.filter((one) => bnoCanJoin(one) && bnoSameAs(one, side, ledger, words));
}
const bnoSameAs = (one, side, ledger, words) => !!one.line.debit_minor === side && ((one.event && one.event.class) || '') === ledger && bgpWordsOf(one) === words;
/** of the same payee's lines, those left out because their rule holds something against them */
function bnoPayeeLook(item) {
  const side = !!item.line.debit_minor, ledger = item.event.class || '', words = bgpWordsOf(item);
  return bnoLookWords(bnoRuleFilled().filter((one) => bnoSameAs(one, side, ledger, words)));
}
/** "Post these 3 · 132.00", money in or out; nothing for a payee with one line */
function bnoManyHtml(item) {
  const many = bnoSamePayee(item);
  if (many.length < 2) return '';
  const sums = bulkSums(many);
  return '<div class="bno-foot">' + bnoButton('bno-many', txf('Post these {n} · {amount}', { n: many.length, amount: bnoMoney(item.line.debit_minor ? sums.total : sums.in) }), { 'bno-many': '' }, { verb: 'POST', effect: 'commit', undoable: BNO_UNDOABLE, cls: 'btn bno-post' }) + bnoPayeeLook(item) + '</div>';
}
/** the lines still to post that stand on the screen now: what the find box leaves, as far as the list is drawn */
const bnoOnScreen = () => bnoFound(bnoMerged(bkbLineRows().filter((row) => row.item && BNO_TODO.indexOf(row.status) >= 0), bnoElsewhere())).slice(0, BANK_ONE.show).filter((row) => row.item);
/** many at once: the lines on the screen that need no further answer (bnoCanPost); ticks offered only where the month has two or more. The count, the sum, "select all" and the post all read this */
function bnoTickable() {
  if (BANK_ONE.tab !== 'todo' || bkbReadOnly() || !bkshNow().ctl) return [];
  const can = (rows) => rows.filter((row) => row.item && BNO_TODO.indexOf(row.status) >= 0 && bnoCanJoin(row.item)).map((row) => row.item);
  return can(bkbLineRows()).length > 1 ? can(bnoOnScreen()) : [];
}
const bnoTicked = () => bnoTickable().filter((item) => BANK_ONE.ticked[item.key]);
/** the tick before a line's words; a line that cannot go with the others keeps the same room, so the words stay in one column */
function bnoTickHtml(key, keys) {
  if (!keys.length) return '';
  const box = keys.indexOf(key) >= 0 ? '<input data-cbsid="CMP005" type="checkbox" data-bno-tick="' + bkbE(key) + '" data-testid="bno-tick" aria-label="' + bkbE(tx('Select this line')) + '"' + (BANK_ONE.ticked[key] ? ' checked' : '') + '>' : '';
  return '<span class="bno-tk">' + box + '</span>';
}
const bnoTickAllHtml = (keys) => (keys.length ? '<span class="bno-tk"><input data-cbsid="CMP005" type="checkbox" data-bno-tick="" data-testid="bno-tick-all" aria-label="' + bkbE(tx('Select all that can be posted')) + '"' + (keys.every((key) => BANK_ONE.ticked[key]) ? ' checked' : '') + '></span>' : '');
/** what the ticked lines will post, added by the Bank's one adder, said before the press */
function bnoTickedHtml() {
  const items = bnoTicked();
  if (!items.length) return '';
  const sums = bulkSums(items), said = [sums.total ? txf('money out {b}', { b: bnoMoney(sums.total) }) : '', sums.in ? txf('money in {a}', { a: bnoMoney(sums.in) }) : '', sums.tax ? bulkTaxWords(bnoMoney(sums.tax)) : ''].filter(Boolean).join(' · ');
  return '<div class="bno-ticked" data-testid="bno-ticked"><span data-testid="bno-ticked-sum">' + bkbE(txf('{n} ticked', { n: items.length }) + ' · ' + said) + '</span>' + bnoButton('bno-tick-post', txf('Post these {n}', { n: items.length }), { 'bno-tickpost': '' }, { verb: 'POST', effect: 'commit', undoable: BNO_UNDOABLE, off: bnoOffWhy() || undefined, cls: 'btn pri' }) + '</div>';
}
/** mark one line, or with no key every line "select all" takes, for "Post these n" */
function bnoMarkLines(key, on) {
  (key ? [key] : bnoTickable().map((item) => item.key)).forEach((one) => { if (on) BANK_ONE.ticked[one] = true; else delete BANK_ONE.ticked[one]; });
}
/** post the ticked lines through the one post */
const bnoPostTicked = () => bnoPostKeys(bnoTicked().map((item) => item.key));
/** why the line cannot be posted yet, in a person's words; the engine's own sentence where it has one */
function bnoWhyNot(item, taxWord) {
  if (item.needs === 'tax_invoice') return txf('A tax invoice is needed to claim {amount} {tax}. Do you hold it?', { amount: bnoMoney((item.tax && item.tax.tax_minor) || 0), tax: taxWord });
  if (item.needs === 'gst_basis') return tx('Country setup has not said cash or accrual yet.');
  if (item.needs === 'which_account') return CBBankWords.say('whichAccount');
  if (BNO_ASKED_UNDER.indexOf(item.needs) >= 0 || item.state === 'closed') return ''; /* asked under the box; a locked month is said at the top */
  return bnoPlain(item.resolveWhy) || bnoNoBoxWords(item);
}
/** what a line needs that is asked under its box */
const BNO_ASKED_UNDER = ['which_invoice', 'interest', 'which_loan', 'which_liability', 'fee_tax', 'which_receipt', 'held_bill'];
/** a ledger or a tax picked: the controller works the line again and the entry follows; a refusal is said under the line */
function bnoLineChanged(event) {
  if (bnoBoxChanged(event.target)) return;
  const picked = event.target.getAttribute('data-bno-pick');
  if (!picked || !BANK_ONE.open) return;
  if (bnoAnswered(picked, event.target.value)) { bnoAgain(); return; }
  if (!BANK_ONE.pick || BANK_ONE.pick.key !== BANK_ONE.open) BANK_ONE.pick = { key: BANK_ONE.open, account: '', tax: '' };
  if (picked === 'account') BANK_ONE.pick.account = event.target.value;
  else BANK_ONE.pick.tax = event.target.checked ? bnoKinds().on : bnoKinds().off;
  BANK_ONE.refused = '';
  bnoResolvePick();
  bnoAgain();
}
/** the statement's account and "keep a rule": true when the changed box was one of them */
function bnoBoxChanged(target) {
  if (target.hasAttribute('data-bno-account') && target.value) { bkshNow().ctl.chooseAccount(target.value); bnoAgain(); return true; }
  if (BANK_ONE.refused && target.hasAttribute('data-bno-field')) { BANK_ONE.refused = ''; document.querySelectorAll('[data-testid="bno-refused"]').forEach((said) => said.remove()); } /* what was refused is being answered: "Choose an invoice first." does not stay beside the chosen one */
  if (BANK_ONE.open && target.hasAttribute('data-bno-keep')) { BANK_ONE.keep[BANK_ONE.open] = target.checked; bnoAgain(); return true; }
  return false;
}
/** a ledger choice that answers the line by itself: an entry it already is, or a person, bill or kind */
function bnoAnswered(picked, value) {
  if (picked !== 'account') return false;
  if (value.indexOf('near:') === 0) { bnoMatch(value.slice(5)); return true; }
  return bnoChosen(value);
}
/** the tick on a sale is its answer: true when it was one */
function bnoSaleTick(known) {
  const pick = BANK_ONE.pick;
  if (!known || known.rule !== 'sale' || pick.account || !pick.tax) return false;
  bkshNow().ctl.resolveLine(known.key, { kind: 'sale', tax_kind: pick.tax });
  return true;
}
/** send the picked ledger and tax to the controller, which works the line again */
function bnoResolvePick() {
  const known = bkshNow().ctl.view().items.filter((one) => one.key === BANK_ONE.open)[0], event = (known && known.event) || {};
  const account = BANK_ONE.pick.account || event.class || ''; /* a guessed or learnt ledger counts: a tick on it is sent too */
  if (bnoSaleTick(known)) return;
  if (bnoNotSendable(account)) return;
  BANK_ONE.pick.said = bnoPickedSaid(account, event);
  BANK_ONE.pickCtl = bkshNow().ctl;
  const before = bnoSupplierHad(known);
  const said = bkshNow().ctl.resolveLine(BANK_ONE.open, BANK_ONE.pick.said);
  BANK_ONE.refused = said && !said.ok ? bnoPlain(said.why) : '';
  if (!BANK_ONE.refused) bnoSupplierAgain(BANK_ONE.open, before);
}
/** no ledger yet, or a tax kind the person could not see and change: nothing is sent */
function bnoNotSendable(account) {
  return !account || (bnoChart().taxKinds.length > 0 && !bnoTaxedKinds().length);
}
/** what is sent for the picked ledger: its tax kind too, where the shop is registered */
function bnoPickedSaid(account, event) {
  const kind = bnoRegistered() ? BANK_ONE.pick.tax || event.tax_kind || bnoLedgerKind(account) || bnoKinds().off : bnoKinds().off; /* a shop not registered claims nothing whatever the kind, and the engine still asks for one */
  return kind ? { account, tax_kind: kind } : { account };
}
/** the books and the page read again after a run, by the Add sheet's own follow-up; a read that fails is said */
async function bnoReadAgain() {
  BANK_ONE.postedKey = '';
  try {
    await bkshAfterPost();
  } catch (failure) {
    bkQuiet('bank-one-after', failure);
    BANK_ONE.said += ' ' + cbRefusalSaid(failure, tx('The books could not be read again. Open the Bank view again to see what was added.'));
  }
}
/** for a run of several lines that broke: how many of them are in the books and how many are not, by the run's own results */
function bnoHowFar(sent) {
  if (sent.length < 2) return '';
  const results = bkshNow().ctl.view().results || {};
  const added = sent.filter((one) => results[one] && results[one].ok).length; /* sum-ok: a count of lines the server answered ok */
  return ' ' + txf('{a} added, {f} not added.', { a: added, f: sent.length - added });
}
/** post this one line: the Add sheet's own run, told to reach this line alone; once it is in the books the next open line opens */
async function bnoPost(key, keys) {
  if (bkshNow().posting || !key) return;
  const hold = bnoHold();
  if (hold) return void ((BANK_ONE.said = hold), bnoAgain());
  if (bnoPressHeld(key)) return void bnoAgain(); /* the line says why, under its box */
  const sent = keys && keys.length ? keys : [key], keep = bnoWillKeep(key);
  bkshNow().posting = true;
  BANK_ONE.said = '';
  bnoAgain();
  let done = null;
  try {
    bnoMakeReady(key, sent, keep);
    done = await bnoRunPost(sent);
    await bnoAfterRun(key, sent, keep, done);
  } catch (failure) {
    await bnoRunBroke(failure, sent, done);
  } finally {
    if (bkshNow().ctl) bkshNow().ctl.only('');
    bkshNow().posting = false;
    bkshNow().noTeach = false;
    BANK_ONE.progress = '';
  }
  bnoAgain();
}
/** whether this post keeps a rule: the tick on the line, where a rule can be kept */
function bnoWillKeep(key) {
  return !!BANK_ONE.keep[key] && !bkbNoCountryWords();
}
/** a run that broke: said with how far it came; one that broke part-way may have added some, so the books are read again */
async function bnoRunBroke(failure, sent, done) {
  BANK_ONE.said = cbRefusalSaid(failure, CBBankWords.say('addBroke')) + bnoHowFar(sent);
  bkQuiet('bank-one-post', failure);
  if (!done && !(failure && failure.status === 401)) await bnoReadAgain();
}
/** before the run: the rule to keep, and the answers the press gives */
function bnoMakeReady(key, sent, keep) {
  bkshNow().noTeach = !keep; /* covers both ways a post teaches: the answer given and the accept that follows */
  if (keep) bnoKeepReady(key);
  bnoAnswerLines(sent);
}
/** after the run: what is said, the books read again, the rule just made, and the next line opened */
async function bnoAfterRun(key, sent, keep, done) {
  const clean = done.added && !done.failed;
  if (clean) BANK_ONE.pick = null;
  BANK_ONE.said = bnoRunWords(sent, done);
  await bnoReadAgain(); /* after every run, whatever it did */
  if (keep && clean) BANK_ONE.said += bnoRuleWords(key);
  if (clean) BANK_ONE.open = bnoNextOpen(key);
}
/** of several lines, those a run did not add count as failed: each keeps its reason on its own row */
function bnoRunWords(sent, done) {
  if (done.blocked || done.stopped) return bnoHeldBackWords(sent, done);
  const short = sent.length > 1 ? sent.length - done.added - (done.held || 0) : 0;
  const told = short > 0 ? Object.assign({}, done, { failed: short }) : done;
  return told.added || told.held || told.failed || told.repeated ? bkshAddedWords(told) : tx(CBBankWords.say('nothingReady'));
}
/** the next line still to do after `key`, '' when none */
function bnoNextOpen(key) {
  const next = bkbLineRows().filter((row) => row.item && row.item.key !== key && BNO_TODO.indexOf(row.status) >= 0)[0];
  return next ? next.item.key : '';
}
/** the kind a tick turns on: only where the pack has ONE rate, else '' (no tick). The kind it turns off, by key; '' where a registered business must say which (several rates) */
function bnoKinds() {
  const taxed = bnoTaxedKinds(), off = ['gst_free', 'zero_rated', 'non_gst'].filter(bnoBearsNoTax)[0];
  return { on: taxed.length === 1 ? taxed[0].id : '', off: taxed.length > 1 && bnoRegistered() ? '' : off || '' };
}
/** the engine's words as a person says them: its own request for a tax kind is this page's tick, so it is not repeated */
function bnoPlain(why) {
  return /tax kind|pack's own list/i.test(why || '') ? '' : why || '';
}
/** the Add sheet's own read of the registration: a tax kind is asked only of a shop that said it is registered, or when that could not be read */
const bnoRegistered = () => bkshNow().taxRegistered === true || bkshNow().taxRegistered === 'unread';
/** a posted line's entry: its number, each ledger with debit and credit, and Undo (the line's own, bankMayUndo / bankUndo); '' for a line with no entry in the books */
function bnoEntryHtml(row) {
  const posted = bnoPosted(row), number = bnoEntryNo(row, posted);
  if (!number && !posted && !bankMayUndo(row)) return '';
  return '<div class="bno-box" data-testid="bno-entry"><table><thead><tr><th>' + bkbE(tx('Ledger')) + (number ? ' · <span data-testid="bno-entry-no">' + bkbE(number) + '</span>' : '') + '</th><th class="r">' + bkbE(tx('Debit')) + '</th><th class="r">' + bkbE(tx('Credit')) + '</th></tr></thead><tbody>' +
    bnoEntrySides(row, posted).map((leg) => '<tr><td>' + bkbE(leg.words) + '</td><td class="r">' + bkbE(leg.dr ? bnoMoney(leg.dr) : '') + '</td><td class="r">' + bkbE(leg.cr ? bnoMoney(leg.cr) : '') + '</td></tr>').join('') + '</tbody></table>' +
    bnoEntryFoot(row) + '</div>';
}
/** the entry number of a posted line: the books' own, else what posting answered */
function bnoEntryNo(row, posted) {
  const entry = bankLineEntries(bankStatementLineOf(row))[0];
  return (entry && entry.entry_no) || (posted && posted.entry_no) || '';
}
/** the entry's ledgers: the bank's side is the line's own amount, since the posted list names only the other ledgers */
function bnoEntrySides(row, posted) {
  const line = bnoLineOf(row), statement = bkshStatementAccount(), code = String(statement.code || bankPageNow().acct);
  const bank = { words: bflNamed(code, statement.name || tx('Bank')), dr: line.credit_minor, cr: line.debit_minor };
  const others = ((posted && posted.ledgers) || []).filter((leg) => String(leg.code) !== code).map((leg) => ({ words: bflNamed(leg.code, leg.name), dr: leg.dr_minor, cr: leg.cr_minor }));
  if (others.length) return [bank].concat(others);
  return [bank, { words: bflDoneAccount(bankStatementLineOf(row), !!+line.credit_minor), dr: line.debit_minor, cr: line.credit_minor }];
}
/** what can be done from a posted entry: clear it from Suspense, say the tax invoice is held, take it back */
function bnoEntryFoot(row) {
  const press = (data, testid, words, more) => bnoButton(testid, words, data, more);
  const waits = bnoWaits(row), may = !bkbReadOnly();
  const all = (bnoOwnAccount(((bnoPosted(row) || {}).ledgers || []).map((leg) => leg.code)) ? bnoTransfersLink() : '') +
    (bnoParked(row) ? press({ 'bno-suspense': '' }, 'bno-suspense', tx('Open Suspense')) : '') +
    (waits && may ? press({ 'bno-confirm': waits.entry_id }, 'bno-confirm', tx('Tax invoice held'), { verb: 'CONFIRM', effect: 'preference' }) : '') +
    (may && bankMayUndo(row) ? press({ 'bno-undo': row.item.key }, 'bno-undo', tx('Undo'), { verb: 'REMOVE', effect: 'commit', confirmedBy: 'page' }) : '');
  return all ? '<div class="bno-foot">' + all + '</div>' : '';
}
