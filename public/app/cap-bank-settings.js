/* app/cap-bank-settings.js — BANK SETTINGS: the shop's bank accounts in one list (the owner, 31 Dec 2026: "bank settings built now"). Shown only when the server says the part is on.
 * OWNS      bksOn (the server's answer) · bksView(body) (the view 'banksettings') · bksForm (add and change, one form) · bksAct (retire, bring back, delete)
 * CALLED BY accounts-page-views.js (BK.views.banksettings) · accounts-page-chrome.js (the menu line) · cap-bank-account-new.js (Add a bank account opens bksForm when on)
 * FLOW      the menu → GET /bank-accounts → CBList (a pressed row opens in the one open box) → a press → ui.dialog / the api → read again → painted again
 * ⭐ NEVER A WHOLE NUMBER ON THE LIST: the server sends the last four; "Show" asks for one.
 * ID        BKS055
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-settings
 * RISK      personal-data
 */
'use strict';
const BKS_KEY = 'POST /bank-accounts';
/** the server's answer, never a switch of this page's own: it names the key only while the part is on */
const bksOn = () => typeof CBMay !== 'undefined' && ![CBMay.WAITING, CB_MAY_FAILED].includes(CBMay.of(BKS_KEY).why);
const bksOwner = () => bksOn() && CBMay.of(BKS_KEY).ok;
const BKS = { rows: [], books: false, shown: {}, busy: false, ref: '' };
const BKS_KINDS = [['current', 'Everyday (current) account'], ['savings', 'Savings account'], ['overdraft', 'Overdraft or cash credit'], ['other', 'Another kind']];
const bksKindWords = (kind) => tx((BKS_KINDS.find((item) => item[0] === kind) || ['', 'Not given'])[1]);
const bksStatus = (row) => (row.retired_on ? txf('Retired {day}', { day: row.retired_on }) : row.main ? tx('Main') : tx('In use'));
/** the number fields of this shop's country: the branch code as its pack names it, or an IBAN where the number is one */
function bksCountryFields() {
  const country = bkbCountry(), rule = bkbBranchRule();
  if (country === 'AE') return [['iban', 'IBAN'], ['swift', 'SWIFT / BIC']];
  const branch = country === 'AU' ? [['bsb', 'BSB']] : country === 'IN' ? [['ifsc', 'IFSC']] : [];
  return [['account_no', 'Account number']].concat(rule ? branch : []).concat(country === 'AU' ? [['payid', 'PayID']] : country === 'IN' ? [['upi_id', 'UPI id']] : []);
}
/** one button of this page */
const bksButton = (label, press, extra) => '<button type="button" class="btn' + (extra || '') + '" onclick="' + press + '">' + bkbE(tx(label)) + '</button>';
const bksPress = (label, fn, ref) => bksButton(label, fn + "('" + bkbE(ref) + "')");
/** what an opened row shows */
function bksOpened(row) {
  const facts = [['Number', (BKS.shown[row.ref] || row.number) || tx('Not given')], ['Bank', row.bank_name], ['BSB', row.bsb], ['IFSC', row.ifsc], ['SWIFT / BIC', row.swift], ['PayID', row.payid], ['UPI id', row.upi_id], ['Account holder', row.holder],
    ['In the books', row.ledger_name ? row.ledger_name + ' ' + row.ledger_code : '']].filter((pair) => pair[1]);
  const buttons = [];
  if (bksOwner()) {
    if (row.number) buttons.push(bksPress('Show', 'bksShow', row.ref));
    if (row.retired_on) buttons.push(bksPress('Bring back', 'bksBringBack', row.ref));
    else {
      buttons.push(bksPress('Change', 'bksChange', row.ref));
      if (!row.main) buttons.push(bksPress('Retire', 'bksRetire', row.ref));
    }
    if (!row.main) buttons.push(row.used ? '<button type="button" class="btn" disabled>' + bkbE(tx('Delete')) + '</button>' : bksPress('Delete', 'bksDelete', row.ref));
  }
  return '<div data-testid="bank-set-open"><table>' + facts.map((pair) => '<tr><th style="text-align:start">' + bkbE(tx(pair[0])) + '</th><td>' + bkbE(pair[1]) + '</td></tr>').join('') + '</table>' +
    (row.main && bksOwner() ? '<p class="pe-note">' + bkbE(tx('The main account stays: payments marked "by bank" go to it. If your bank changed, change its number.')) + '</p>' : '') +
    (row.used && !row.main && bksOwner() ? '<p class="pe-note">' + bkbE(txf('It has {what}, so it cannot be deleted. Retire it instead.', { what: tx(row.used) })) + '</p>' : '') +
    '<div style="display:flex;gap:8px;flex-wrap:wrap">' + buttons.join('') + '</div></div>';
}
/** the list; a failed read is said with Try again */
async function bksView(body) {
  body.innerHTML = '<div data-testid="bank-set"><div style="display:flex;justify-content:flex-end" id="bks_top"></div><div id="bks_list" class="cbo-list"></div></div>';
  let answer;
  try {
    await CBMay.read('bank');
    answer = await api('bankAccounts', { fresh: true });
  } catch (failure) {
    bkQuiet('bank-settings', failure);
    body.innerHTML = scrErr(failure, tx('Bank settings'), 'bksPaint()');
    return;
  }
  Object.assign(BKS, { rows: (answer && answer.accounts) || [], books: !!(answer && answer.books) });
  const top = bkbEl('bks_top');
  if (top && bksOwner()) top.innerHTML = bksButton('Add a bank account', 'bksForm()', ' pri');
  CBOpenBox.injectCss();
  CBList.mount(bkbEl('bks_list'), {
    key: 'bank-settings', rows: BKS.rows, t: tx,
    columns: [{ key: 'name', label: 'Account', prio: 1 }, { key: 'kind', label: 'Kind', prio: 3, cell: (row) => bksKindWords(row.kind) }, { key: 'number', label: 'Number', prio: 2 }, { key: 'status', label: 'Now', prio: 1, keep: true, cell: bksStatus }],
    next: bksOpened
  });
}
const bksPaint = () => (BK.tab === 'banksettings' ? bksView(bkbEl('bk_body')) : undefined);
const bksRow = (ref) => BKS.rows.find((row) => row.ref === ref) || {};
const bksSay = (words) => {
  const out = bkbEl('bks_out');
  if (out) out.innerHTML = words ? '<div class="pe-bad" role="alert" data-testid="bank-set-say">' + bkbE(words) + '</div>' : '';
};
/** add (no ref) or change: the one form. The request's own id is made when the form opens, so one form never adds twice */
function bksForm(ref, then) {
  const row = ref ? bksRow(ref) : {};
  Object.assign(BKS, { ref: ref || '', request: ref ? '' : crypto.randomUUID(), then: typeof then === 'function' ? then : null, busy: false });
  const text = (key, label, value, hint) => peField('bks_' + key, label, peInput('bks_' + key, value || '', hint || '', 'text', ' maxlength="80" autocomplete="off"'));
  ui.dialog({
    mount: 'BKS055-U01', pop: 'POP190', titleText: tx(ref ? 'Change this bank account' : 'Add a bank account'), bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: text('name', 'Name', row.name, tx('Name, e.g. Savings account')) +
      ui.select({ mount: 'BKS055-U02', key: 'kind', id: 'bks_kind', label: 'Kind of account', value: row.kind || 'current', options: BKS_KINDS.map((item) => ({ value: item[0], label: item[1], words: true })) }) +
      bksCountryFields().map((field) => text(field[0], field[1], field[0] === 'account_no' || field[0] === 'iban' ? '' : row[field[0]], (field[0] === 'account_no' || field[0] === 'iban') && ref ? tx('Leave empty to keep') + ' ' + (row.number || '') : '')).join('') +
      text('bank_name', 'Bank', row.bank_name) + text('holder', 'Account holder', row.holder) + '<div id="bks_out" class="pe-slot"></div>',
    footerHtml: bksButton(ref ? 'Cancel' : 'Later', 'closeModal()') + '<button type="button" class="pri" id="bks_save" data-testid="bank-set-save" onclick="bksSave()">' + bkbE(tx('Save')) + '</button>'
  });
}
/** what the form holds: an empty number box keeps the number held */
function bksTyped() {
  const body = {};
  for (const key of ['name', 'kind', 'bank_name', 'holder'].concat(bksCountryFields().map((field) => field[0]))) {
    const value = String(peVal('bks_' + key) || '').trim();
    if (!(BKS.ref && !value && (key === 'account_no' || key === 'iban'))) body[key] = value;
  }
  return body;
}
/** one press, one write; a refusal stays in the form in the server's words */
async function bksSave() {
  if (BKS.busy) return;
  const body = bksTyped();
  if (!body.name) return bksSay(tx('Type a name'));
  if (!BKS.ref) Object.keys(body).forEach((key) => { if (!body[key]) delete body[key]; });
  BKS.busy = true;
  const button = bkbEl('bks_save');
  if (button) button.disabled = true;
  try {
    const made = BKS.ref ? await api('bankAccountChange', { params: { ref: BKS.ref }, body }) : await api('bankAccountAdd', { body: Object.assign({ ref: BKS.request }, body) });
    closeModal();
    toast(tx('Bank details kept.'));
    if (BKS.then && made && made.account) return BKS.then(made.account.ledger_code || '');
    bksPaint();
  } catch (failure) {
    BKS.busy = false;
    if (button) button.disabled = false;
    bksSay(cbRefusalSaid(failure, tx('Could not be saved. Nothing was changed; try again.')));
  }
}
const bksChange = (ref) => bksForm(ref);
/** ask, do it once, say it, read again */
function bksAct(button, key, ref, ask, done) {
  return CBAction.run(button, async () => {
    try {
      const answer = await api(key, { params: { ref } });
      toast(done(answer));
    } catch (failure) {
      toast(cbRefusalSaid(failure, tx('Could not be saved. Nothing was changed; try again.')));
    }
    bksPaint();
  }, { key: key + ref, confirm: ask });
}
const bksRetire = (ref) => bksAct(document.activeElement, 'bankAccountRetire', ref, { title: tx('Retire this account?'), body: bkbE(tx('It stays with everything on it and is not offered again. Rules naming it are switched off.')), yes: tx('Retire'), danger: false },
  (answer) => (answer && answer.rules_off ? txf('Retired. {n} rules switched off.', { n: answer.rules_off }) : tx('Retired.')));
const bksBringBack = (ref) => bksAct(document.activeElement, 'bankAccountBringBack', ref, undefined, () => tx('Offered again.'));
const bksDelete = (ref) => bksAct(document.activeElement, 'bankAccountDelete', ref, { title: tx('Delete this account?'), body: bkbE(tx('Nothing has happened on it. It is removed.')), yes: tx('Delete'), danger: true }, () => tx('Deleted.'));
/** the one number in full, asked by the owner */
async function bksShow(ref) {
  try {
    const answer = await api('bankAccounts', { query: { show: ref }, fresh: true });
    const row = ((answer && answer.accounts) || []).find((item) => item.ref === ref);
    if (row) toast(row.name + ': ' + row.number);
  } catch (failure) {
    toast(cbRefusalSaid(failure, tx('Could not be read')));
  }
}
