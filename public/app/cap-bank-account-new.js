/* app/cap-bank-account-new.js — ADD A BANK ACCOUNT: one small form (name, last four digits; bank and branch code under "More"), opened by the Bank page and by Move money.
 * OWNS      bankNewOn · bankNewShown · bankNewPlace · bankNewButton · bankNewDoor · bankNewOpen (the dialog) · bankNewSave
 * CALLED BY cap-bank-statements.js bkstHomeHtml and bank-add-page.js (the button), cap-entry.js enOwnField (Move money's door); loaded on accounts.html in the late group "bank"
 * FLOW      the button → bankNewOpen → the accounts read → bankNewSave → POST /accounts under the bank ledger's own group → the details kept as cap-bank-details.js keeps them → the two next steps
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * ID        BKS014
 * OWNER     cb-finance
 * RISK      personal-data
 */
'use strict';
/* the group is picked by the program (the bank ledger's own), never by the person; the number is never asked for in full */
const BANK_NEW = { busy: false, asked: '', then: null, group: undefined, banks: [], asking: false, draw: {} };
const BANK_NEW_KEY = 'POST /accounts';
/** the part is switched on for this device */
const bankNewOn = () => typeof bookForm === 'function' && bookForm('addbank');
/** the server's answer for this seat (CBMay, GET /api/books/may?screen=bank); an older server or an unread answer is a no */
const bankNewGranted = () => typeof CBMay !== 'undefined' && bankNewOn() && CBMay.of(BANK_NEW_KEY).ok && CBMay.of(BANK_NEW_KEY).show;
/** ask the server once; no page waits for it: the places drawn meanwhile are filled when the answer arrives */
function bankNewAsk() {
  if (BANK_NEW.asking) return;
  BANK_NEW.asking = true;
  CBMay.read('bank').then(() => {
    BANK_NEW.asking = false;
    bankNewFill();
    if (typeof bsetOn === 'function' && bsetOn() && typeof navPaint === 'function') navPaint(BK.tab);
  });
}
/** switched on, and the server says this seat may add one: false until it has answered */
function bankNewShown() {
  if (!bankNewOn() || typeof CBMay === 'undefined') return false;
  if (CBMay.of(BANK_NEW_KEY).why === CBMay.WAITING) bankNewAsk();
  return bankNewGranted();
}
/** the places on screen that are still empty get their button, when this seat may have it */
function bankNewFill() {
  if (!bankNewGranted()) return;
  document.querySelectorAll('[data-bank-new]').forEach((node) => {
    const draw = BANK_NEW.draw[node.dataset.bankNew];
    if (draw && !node.firstChild) node.innerHTML = CBMay.button(BANK_NEW_KEY, draw(), false);
  });
}
/** a place for a button that opens the window: filled now or when the server answers; '' with the part switched off */
function bankNewPlace(name, draw) {
  if (!bankNewOn()) return '';
  BANK_NEW.draw[name] = draw;
  return '<span style="display:contents" data-bank-new="' + name + '">' + (bankNewShown() ? CBMay.button(BANK_NEW_KEY, draw(), false) : '') + '</span>';
}
/** the one button, the same words wherever it stands */
const bankNewButton = (testid) => bankNewPlace(testid, () => ui.action('command', { mount: 'BKS014-U08', key: 'open', code: 'BKS014-U08-B01', verb: 'ADD', effect: 'none', label: tx('Add a bank account'), testid, onPress: () => bankNewOpen() }));
/** open the form; `then(code)` is for a form that opened us and takes the new account itself (Move money) */
async function bankNewOpen(then, last4) {
  if (typeof CBLate !== 'undefined') await CBLate.ready('bank');
  if (typeof bsetOwner === 'function' && bsetOwner()) return bsetForm('', then); /* Bank settings on: the one form */
  let accounts = [];
  try {
    accounts = ((await api('booksAccounts', { fresh: true })) || {}).accounts || [];
  } catch (failure) {
    return toast(cbRefusalSaid(failure, tx('Could not be read')));
  }
  const main = accounts.filter((item) => item.role === 'bank')[0];
  if (!main) return toast(bkbNoBankWords());
  Object.assign(BANK_NEW, { busy: false, asked: '', then: typeof then === 'function' ? then : null, group: main.parent_code, banks: bkbBanks(accounts) });
  bankNewForm(last4);
}
/** the Add a bank account window: name, last four digits (those a statement file printed stand there already), and under More the bank and branch */
function bankNewForm(last4) {
  const words = bkbBranchWords();
  ui.dialog({
    mount: 'BKS014-U08', pop: 'POP190',
    titleText: tx('Add a bank account'),
    bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: '<div data-testid="bank-new" style="display:flex;flex-direction:column;gap:8px">' +
      peField('bk_nname', 'Name', peInput('bk_nname', '', tx('Name, e.g. Savings account'), 'text', ' maxlength="60" autocomplete="off"')) +
      bankLast4Field('bk_nlast4', last4 || '') +
      '<details data-testid="bank-new-more"><summary>' + bkbE(tx('More')) + '</summary>' +
      peField('bk_nbank', 'Bank', peInput('bk_nbank', '', '', 'text', ' maxlength="60" autocomplete="off"')) +
      peField('bk_nbranch', words[0], peInput('bk_nbranch', '', tx('For example') + ' ' + ((bkbBranchRule() || {}).example || ''), 'text', ' maxlength="20" autocomplete="off"')) +
      '</details><div class="pe-note">' + bkbE(tx('The bank and branch are kept on this device only.')) + '</div><div id="bk_nout" class="pe-slot"></div></div>',
    footerHtml: ui.action('cancel', { mount: 'BKS014-U08', key: 'cancel', code: 'BKS014-U08-B02', surface: 'dialog', onPress: () => closeModal() }) +
      ui.action('command', { mount: 'BKS014-U08', key: 'save', code: 'BKS014-U08-B03', surface: 'dialog', tone: 'primary', verb: 'ADD', effect: 'preference', label: tx('Add'), id: 'bk_nsave', testid: 'bank-new-save', onPress: () => bankNewSave() })
  });
}
const bankNewSay = (words) => {
  const out = bkbEl('bk_nout');
  if (out) out.innerHTML = words ? '<div class="pe-bad" role="alert" data-testid="bank-new-say">' + bkbE(words) + '</div>' : '';
};
/** an account of the same name, or with the same last four digits on this device: asked about, never refused */
function bankNewTwin(name, last4) {
  const lower = name.toLowerCase();
  return BANK_NEW.banks.filter((item) => String(item.name).trim().toLowerCase() === lower ||
    (last4 && String((bkbLoad('acctdetails:' + item.code, {}) || {}).last4 || '') === last4))[0] || null;
}
/** a twin is asked about once: the button now says yes */
function bankNewAskTwin(twin, asked) {
  BANK_NEW.asked = asked;
  const save = bkbEl('bk_nsave');
  if (save) save.textContent = tx('Yes, add it');
  return bankNewSay(txf('You have {name} already. Is this another one?', { name: twin.name }));
}
/** the new account's code, from either shape of the answer */
function bankNewCode(made) {
  return String((made && made.account && made.account.code) || (made && made.code) || '');
}
/** the bank details typed are kept on this device only */
function bankNewKeepDetails(code, details) {
  if (code && (details.bank || details.branch || details.last4)) bkbSave('acctdetails:' + code, details);
}
/** the save: one account for one press; a twin is asked about once, and the second press adds it */
async function bankNewSave() {
  if (BANK_NEW.busy) return;
  const value = (id) => String(peVal(id) || '').trim(),
    name = value('bk_nname'), last4 = value('bk_nlast4'), bank = value('bk_nbank'), branch = value('bk_nbranch');
  if (!name) return bankNewSay(tx('Type a name'));
  const refusal = bankDetailsRefusal(branch, last4);
  if (refusal) return bankNewSay(tx(refusal));
  const twin = bankNewTwin(name, last4), asked = name + '|' + last4;
  if (twin && BANK_NEW.asked !== asked) return bankNewAskTwin(twin, asked);
  BANK_NEW.busy = true;
  const button = bkbEl('bk_nsave');
  if (button) button.disabled = true;
  try {
    const made = await api('booksAccountAdd', { body: { name: name, parent_code: BANK_NEW.group } });
    const code = bankNewCode(made);
    bankNewKeepDetails(code, { bank, branch, last4 });
    bankNewRepaint();
    if (BANK_NEW.then) {
      closeModal();
      return BANK_NEW.then(code);
    }
    bankNewNext(code, name); /* writes over the open window: a close just before it empties it, the dialog's close event comes late */
  } catch (failure) {
    if (button) button.disabled = false;
    bankNewSay(bkWhy(failure, tx('Could not add it')));
  } finally {
    BANK_NEW.busy = false;
  }
}
/** the Bank page on screen reads its accounts again, so the new card stands there without a reload */
function bankNewRepaint() {
  const box = bkbEl('bk_stmts'), pane = box && box.closest('.pe-bank');
  if (pane && pane.parentElement && !(typeof BANK_ADD !== 'undefined' && BANK_ADD.on)) bankView(pane.parentElement);
}
/** the two next steps. A statement brings its own first balance; without one the opening balances entry is the way, and there is no third */
function bankNewNext(code, name) {
  BANK_NEW.code = code;
  ui.dialog({
    mount: 'BKS014-U08', pop: 'POP190',
    titleText: txf('{name} is added.', { name: name }),
    body: '<p class="pe-note" data-testid="bank-new-next">' + bkbE(tx('A statement brings its first balance with it. Without one, enter the balance it starts with.')) + '</p>',
    footerHtml: ui.action('command', { mount: 'BKS014-U08', key: 'opening', code: 'BKS014-U08-B04', surface: 'dialog', verb: 'ENTER', effect: 'none', label: tx('Enter its starting balance'), testid: 'bank-new-opening', onPress: () => bankNewOpening() }) +
      ui.action('command', { mount: 'BKS014-U08', key: 'statement', code: 'BKS014-U08-B05', surface: 'dialog', tone: 'primary', verb: 'ADD', effect: 'none', label: tx('Add a statement'), testid: 'bank-new-statement', onPress: () => { closeModal(); bankHubOpen(BANK_NEW.code, 'add'); } })
  });
}
/** the existing Opening balances page with this account's row ready; nothing is posted from here */
function bankNewOpening() {
  closeModal();
  if (typeof OPENING !== 'undefined') OPENING.seed = { code: BANK_NEW.code, dr_minor: null };
  bkTab('opening');
}
/** Move money's own "Add a bank account" button (cap-entry.js enOwnField), '' when this seat may not */
const bankNewDoor = (k) => (bankNewShown()
  ? ui.action('command', { mount: 'BKS014-U08', key: 'addown', verb: 'ADD', effect: 'none', label: tx('Add a bank account'), lead: '+', testid: 'en-addown-open', data: { k }, onPress: (button) => enBankNew(button.dataset.k) }) : '');
