/* app/cap-bank-rules-page.js — BANK RULES: every rule of this client on one page (the owner 27 Dec 2026: "we need to have a menu item to see all the rules together under bank"): made, changed, switched off, deleted.
 * OWNS      bkpView(body) (the view 'bankrules'; drawn by cap-bank-rules-list.js) · bkpNew(side) · bkpEdit(id) · bkpSwitch / bkpAsk / bkpForget · bkpLearned* (the answers the page was taught)
 * CALLED BY accounts-page-views.js (BK.views.bankrules) · cap-bank-written-rules.js (bkwSend repaints this page)
 * FLOW      the menu → the accounts and the rules are read → one table → a row's buttons → POST /bank/rules → read again → painted again
 * ⭐ ONE FORM: a rule made here and a rule made from a bank line are the same window (cap-bank-written-rules bkwFieldsHtml and bkwFootHtml, opened with ui.dialog); this file only fills it.
 * ⭐ Only what is recorded or held is shown: rules are counted; lines only where a statement is open here, by the engine's matcher. An auditor has no menu line and, by the typed address, the usual refusal.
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
  BANK_PAGE.rules = live; /* the figures ask the engine with the rules just read */
  bkpDraw(body);
  const asked = RULES_UI.open;
  RULES_UI.open = ''; /* asked for once, from a line of the Bank month (bank-one.js) */
  if (asked) bkpShowAsked(body, asked);
}
/** the rule a line of the Bank month named: a written one opens its form; a taught answer's row is marked and brought into view */
function bkpShowAsked(body, id) {
  if (bkpById(id)) return bkpEdit(id);
  const row = Array.from(body.querySelectorAll('[data-testid="bkp-learned"]')).filter((one) => one.dataset.id === id)[0];
  if (!row) return;
  row.classList.add('bkp-asked');
  row.scrollIntoView({ block: 'center' });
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
const BKP_ACTS = { try: (id) => bkpTry(id), post: (id) => bkpPostForm(id),
  new: (of) => bkpNew(of),
  edit: (of) => bkpEdit(of), switch: (of) => bkpSwitch(of), ask: (of) => bkpAsk(of), forget: (of) => bkpForget(of),
  learnedSwitch: (of) => bkpLearnedSwitch(Number(of)), learnedAsk: (of) => bkpLearnedAsk(Number(of)), learnedForget: (of) => bkpLearnedForget(Number(of))
};
/** the rule's form with posting chosen and its amount to be pressed or typed */
function bkpPostForm(id) {
  bkpEdit(id);
  if (document.getElementById('bkw_auto')) bkwPicked('bkw_auto', 'post'); /* the same press as choosing it in the form */
}
const bkpPressed = (button) => BKP_ACTS[button.dataset.act](button.dataset.of);
/** who made a rule and on what day */
const bkpMade = (row) => [row.by_name, row.at ? bkDate(bankStoreDayOf(row.at)) : ''].filter(Boolean).join(' · ');
/** what a rule does with a line, in words */
const bkpPosting = (row) => (typeof bkrpWords === 'function' ? bkrpWords(row) : row.on ? tx('Suggests') : tx('Switched off'));
/** the one form, opened without a bank line: a new rule, or a kept one filled in; it stands beside the list */
function bkpForm(side, row) {
  bkpOpen(row ? tx('Change the rule') : tx('Make a rule'), { in: side === 'in', stmt: {} }, row);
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
  closeModal(); /* the form of a rule that is gone goes with it, when the list is drawn again (bkpFollow) */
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
