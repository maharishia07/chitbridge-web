/* app/cap-bank-rules-page.js — BANK RULES: every rule of this client on one page (the owner 27 Dec 2026: "we need to have a menu item to see all the rules together under bank"): made, changed, switched off, deleted.
 * OWNS      bkpView(body) (the view 'bankrules') · bkpNew(side) · bkpEdit(id) · bkpSwitch / bkpAsk / bkpForget · bkpLearned* (the answers the page was taught)
 * CALLED BY accounts-page-views.js (BK.views.bankrules) · cap-bank-written-rules.js (bkwSend repaints this page)
 * FLOW      the menu → the accounts and the rules are read → one table → a row's buttons → POST /bank/rules → read again → painted again
 * ⭐ ONE FORM: a rule made here and a rule made from a bank line are the same window (cap-bank-written-rules bkwFieldsHtml and bkwFootHtml, opened with ui.dialog); this file only fills it.
 * ⭐ Only what is recorded is shown: nothing is counted or guessed here. An auditor has no menu line and, by the typed address, the usual refusal.
 * ID        BKS029
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-finance
 * RISK      money (the entry a later line is proposed with)
 */
'use strict';

/** a seat that may only look (an auditor) */
const bkpReadOnly = () => typeof bkbReadOnly === 'function' && bkbReadOnly();
/** the accounts and the rules read again, then the table drawn into the page */
async function bkpView(body) {
  if (bkpReadOnly()) return CBBooksActing.hiddenView(body); /* the usual refusal: nothing is read */
  try {
    const accounts = await api('booksAccounts');
    BANK_PAGE.accts = (accounts && accounts.accounts) || [];
  } catch (failure) {
    bkQuiet('bank-rules-accounts', failure);
    return bkpReadFailed(body, failure && failure.status, bkrFailureSaid(failure, ''));
  }
  const live = await bkrLoad();
  if (BANK_RULES.failed) return bkpReadFailed(body, BANK_RULES.status);
  if (BANK_RULES.refused) {
    body.innerHTML = bkrUnreadHtml('bkp', '');
    return;
  }
  if (!live) {
    body.innerHTML = '<div class="pe-note" data-testid="bkp-none">' + esc(tx('The book does not keep rules yet.')) + '</div>';
    return;
  }
  bkpDraw(body);
}
/** a failed read is said as one, with the way to try again: never an empty list, never "no rules" */
function bkpReadFailed(body, status, refusal) {
  body.innerHTML = '<div data-testid="bkp-failed"></div>';
  CBShell.readFailed(body.firstChild, { what: tx('The rules of this book'), status: status || 0, detail: refusal, retry: () => bkpView(body) }); /* detail is printed for a refusal only */
}
/** the page as it stands after a change */
async function bkpRedraw() {
  const body = document.getElementById('bk_body');
  if (body) await bkpView(body);
}
const bkpButton = (code, id, words, act, of) => '<button data-cbsid="' + code + '" type="button" class="btn" data-testid="' + id + '" data-act="' + act + '" data-of="' + esc(of == null ? '' : of) + '" onclick="bkpPressed(this)">' + esc(words) + '</button>';
/** what each button of the page does, by its data-act; data-of is the rule it stands for */
const BKP_ACTS = {
  up: (of) => bkwSend({ act: 'up', id: of }), down: (of) => bkwSend({ act: 'down', id: of }), new: (of) => bkpNew(of),
  edit: (of) => bkpEdit(of), switch: (of) => bkpSwitch(of), ask: (of) => bkpAsk(of), forget: (of) => bkpForget(of),
  learnedSwitch: (of) => bkpLearnedSwitch(Number(of)), learnedAsk: (of) => bkpLearnedAsk(Number(of)), learnedForget: (of) => bkpLearnedForget(Number(of))
};
const bkpPressed = (button) => BKP_ACTS[button.dataset.act](button.dataset.of);
/** who made a rule and on what day */
const bkpMade = (row) => [row.by_name, row.at ? bankStoreDayOf(row.at) : ''].filter(Boolean).join(' · ');
/** what a rule does with a line, in words */
const bkpPosting = (row) => (typeof bkrpWords === 'function' ? bkrpWords(row) : row.on ? tx('Suggests, a person accepts') : tx('Switched off'));
/** earlier or later in the person's order: which of two rules that fit speaks */
function bkpMoves(row) {
  const own = (BANK_RULES.conditions || []).filter((one) => !one.general), at = own.indexOf(row), id = row.id;
  if (!BANK_RULES.ordered || at < 0 || own.length < 2) return '';
  return (at > 0 ? ' ' + bkpButton('BKS029-B75', 'bkp-up', tx('Move up'), 'up', id) : '') +
    (at < own.length - 1 ? ' ' + bkpButton('BKS029-B76', 'bkp-down', tx('Move down'), 'down', id) : '');
}
/** one written rule: its conditions, for whom, what it posts, who and when, its buttons */
function bkpRow(row) {
  const id = row.id;
  const buttons = row.general
    ? '<small>' + esc(tx('For a different answer here, make your own rule.')) + '</small>'
    : bkpButton('BKS029-B66', 'bkp-change', tx('Change'), 'edit', id) + ' ' +
      bkpButton('BKS029-B02', 'bkp-switch', row.on ? tx('Switch off') : tx('Switch on'), 'switch', id) + ' ' +
      bkpButton('BKS029-B03', 'bkp-forget', tx('Delete'), 'ask', id) + (typeof bkrpButton === 'function' ? bkrpButton(row) : '') + bkpMoves(row);
  return '<tr data-testid="bkp-row"><td>' + esc(row.side === 'out' ? tx('Money out') : tx('Money in')) + '</td><td>' + esc(bkwWhenWords(row.when)) + '</td>' +
    (bkgForCell(row) || '<td>' + esc(tx('This client')) + '</td>') +
    '<td>' + esc(bkwAnswerWords(row)) + '</td><td>' + esc(bkpPosting(row)) + '</td><td>' + esc(bkpMade(row)) + '</td><td>' + buttons + bkgButtons(row) + '</td></tr>';
}
/** one taught answer (the payee rule a person's own answer made) */
function bkpLearnedRow(row, at) {
  return '<tr data-testid="bkp-learned"><td>' + esc(row.side === 'out' ? tx('Money out') : tx('Money in')) + '</td><td>' + esc(tx('Description') + ' "' + row.key + '"') + '</td><td>' + esc(tx('This client')) + '</td>' +
    '<td>' + esc(bkwAnswerWords(row)) + '</td><td>' + esc(bkpPosting(row)) + '</td><td>' + esc(bkpMade(row)) + '</td><td>' +
    bkpButton('BKS029-B67', 'bkp-learned-switch', row.on ? tx('Switch off') : tx('Switch on'), 'learnedSwitch', at) + ' ' +
    bkpButton('BKS029-B68', 'bkp-learned-forget', tx('Delete'), 'learnedAsk', at) + '</td></tr>';
}
/** the whole page: the written rules, then the taught answers, in one table */
function bkpDraw(body) {
  const rows = (BANK_RULES.conditions || []).map(bkpRow).concat(BANK_RULES.rows.map(bkpLearnedRow)).join(''),
    heads = [tx('Money'), tx('When'), tx('For'), tx('Posts to'), tx('Posting'), tx('Made by'), ''];
  const make = BANK_RULES.conditionsKept
    ? '<div class="bkw-row">' + bkpButton('BKS029-B69', 'bkp-new-out', tx('+ Rule for money out'), 'new', 'out') + ' ' + bkpButton('BKS029-B70', 'bkp-new-in', tx('+ Rule for money in'), 'new', 'in') + '</div>'
    : '<p class="pe-note">' + esc(tx('This book does not keep written rules yet.')) + '</p>';
  body.innerHTML = '<div class="bkw" data-testid="bkp-page"><h2>' + esc(tx('Bank rules')) + '</h2>' + make +
    '<p class="pe-note">' + esc(tx('A client’s own rule always comes first.') + (BANK_RULES.ordered ? ' ' + tx('When two of them fit, the higher one is used.') : '')) + '</p>' +
    (rows ? '<div style="overflow:auto"><table class="bkw-list" data-testid="bkp-list"><tr>' + heads.map((head) => '<th>' + esc(head) + '</th>').join('') + '</tr>' + rows + '</table></div>'
      : '<p data-testid="bkp-none">' + esc(tx('No rule yet.')) + '</p>') + '</div>';
}
/** the one form, opened without a bank line: a new rule, or a kept one filled in */
function bkpForm(side, row) {
  const line = { in: side === 'in', stmt: {} };
  WRITTEN.line = line;
  ui.dialog({ pop: 'POP234', mount: 'BKS029-U02', titleText: row ? tx('Change the rule') : tx('Make a rule'), testid: 'bkw-window', wide: true, body: '<div class="bkw">' + bkwFieldsHtml(line, row) + '</div>', footerHtml: bkwFootHtml() });
}
const bkpNew = (side) => bkpForm(side, null);
const bkpById = (id) => (BANK_RULES.conditions || []).filter((one) => one.id === id)[0];
const bkpEdit = (id) => bkpById(id) && bkpForm(bkpById(id).side, bkpById(id));
async function bkpSwitch(id) {
  const row = bkpById(id);
  if (row) await bkwSend({ act: row.on ? 'off' : 'on', id });
}
/** delete asks first: the rule and its words are gone */
function bkpConfirm(words, act, of) {
  modal('<div class="bkw" data-testid="bkp-confirm"><h3>' + esc(tx('Delete this rule?')) + '</h3><p class="pe-note">' + esc(words) + '</p>' +
    '<div class="mfoot"><button data-cbsid="CMP003" type="button" class="btn" onclick="closeModal()">' + esc(tx('Cancel')) + '</button>' +
    bkpButton('BKS029-B71', 'bkp-delete-yes', tx('Delete'), act, of) + '</div></div>', false);
}
const bkpAsk = (id) => bkpById(id) && bkpConfirm(bkwWhenWords(bkpById(id).when), 'forget', id);
async function bkpForget(id) {
  closeModal();
  await bkwSend({ act: 'forget', id });
}
/** a change to a taught answer → the book, then the page again */
async function bkpLearnedSend(at, act) {
  const row = BANK_RULES.rows[at];
  if (!row) return;
  if (await bkrSend([{ act, side: row.side, key: row.key }])) return bkpRedraw();
  toast(bkrNotKeptWords(BANK_RULES.failure)); /* the row stays as the book has it */
}
const bkpLearnedSwitch = (at) => bkpLearnedSend(at, BANK_RULES.rows[at] && BANK_RULES.rows[at].on ? 'off' : 'on');
const bkpLearnedAsk = (at) => bkpConfirm('"' + BANK_RULES.rows[at].key + '"', 'learnedForget', at);
async function bkpLearnedForget(at) {
  closeModal();
  await bkpLearnedSend(at, 'forget');
}
