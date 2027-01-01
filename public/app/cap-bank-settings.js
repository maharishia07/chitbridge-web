/* app/cap-bank-settings.js — BANK SETTINGS: the shop's bank accounts in one list (the owner, 31 Dec 2026: "bank settings built now"). Shown only when the server says the part is on.
 * OWNS      bsetView(body) (the view 'banksettings') · bsetForm (add and change, one form) · bsetAct (retire, bring back, delete)
 * CALLED BY accounts-page-views.js (BK.views.banksettings) · accounts-page-chrome.js (the menu line) · cap-bank-account-new.js (Add a bank account opens bsetForm when on)
 * FLOW      the menu → GET /bank-accounts → CBList (a pressed row opens in the one open box) → a press → ui.dialog / the api → read again → painted again
 * ⭐ NEVER A WHOLE NUMBER ON THE LIST: the server sends the last four; "Show" asks for one.
 * ID        BKS055
 * CARD      16-finance/bank-reconciliation-and-bank-rail
 * OWNER     cb-settings
 * RISK      personal-data
 */
'use strict';
const BSET_KEY = 'POST /bank-accounts';
/* bsetOn, whether the part is on, is in app/bank-batch-menu.js: the menu needs it on every page of Accounts */
const bsetOwner = () => bsetOn() && CBMay.of(BSET_KEY).ok;
const BSET = { rows: [], facts: {}, books: false, shown: {}, busy: false, ref: '' };
const BSET_KINDS = [['current', 'Everyday (current) account'], ['savings', 'Savings account'], ['overdraft', 'Overdraft or cash credit'], ['other', 'Another kind']];
const bsetKindWords = (kind) => tx((BSET_KINDS.find((item) => item[0] === kind) || ['', 'Not given'])[1]);
/** the server's own sentence for a refusal of this page's acts (a 4xx says what to do); else the page's words */
const bsetSaid = (failure, words) => {
  const data = (failure && failure.data) || {};
  return cbRefusalSaid(failure, (failure && failure.status >= 400 && failure.status < 500 && (data.detail || data.message || failure.message)) || words);
};
const bsetStatus = (row) => (row.no_details ? tx('No bank details yet') : '') || bsetLimitWord(row) || (row.retired_on ? txf('Retired {day}', { day: row.retired_on }) : row.main ? tx('Main') : tx('In use'));
/** the pay-to name that goes with a branch code of the country-words table */
const BSET_PAY = { bsb: ['payid', 'PayID'], ifsc: ['upi_id', 'UPI id'] };
/** the number fields of this shop's country: an IBAN where the number is one, else the account number with its branch code (the country-words table) and the pay-to name */
function bsetCountryFields() {
  const code = bankCodeWord(bkbCountry()), pay = BSET_PAY[code[1]];
  if (code[1] === 'iban') return [['iban', code[0]], ['swift', 'SWIFT / BIC']];
  const branch = bkbBranchRule() ? [[code[1], code[0]]] : [];
  return [['account_no', 'Account number']].concat(branch, pay ? [pay] : []);
}
/** one button of this page, the shared one. `key` names the kind: one press for every row's own, the row read from the button */
const bsetButton = (key, verb, label, onPress, more) => ui.action('command', Object.assign({ mount: 'BKS055-U03', key, verb, label, effect: 'none', onPress }, more));
const bsetPress = (key, verb, label, act, ref, more) => bsetButton(key, verb, label, (button) => act(button.dataset.ref), Object.assign({ data: { ref } }, more));
/** the word for a limit that needs one, else '' */
const bsetLimitWord = (row) => (!row.limit ? '' : row.limit.past_minor ? txf('Past the limit by {amount}', { amount: bkMoney(row.limit.past_minor) }) : row.limit.ended ? tx('Limit ended') : '');
/** what an agreed limit adds to the opened account */
function bsetLimitFacts(row) {
  if (!row.limit) return [];
  const l = row.limit, apart = row.overdraft_ledger;
  return [['Agreed limit', bkMoney(l.limit_minor)], ['Ends on', l.until ? bkDate(l.until) : ''], ['Drawn in your books', bkMoney(l.drawn_minor)], ['Left to use', bkMoney(l.left_minor)],
    ['Past the limit', l.past_minor ? bkMoney(l.past_minor) : ''], ['Also on ' + (apart ? apart.name : ''), apart ? bkMoney(apart.owed_minor) : '']].filter((pair) => pair[1]);
}
/** the opened account's facts in the shared list, without its tools */
function bsetFactsMount() {
  document.querySelectorAll('[data-bset-facts]:not([data-done])').forEach((host) => {
    host.setAttribute('data-done', '1');
    CBList.mount(host, { key: 'bank-set-facts', t: tx, fill: false, view: 'grid', tools: { bar: false },
      rows: BSET.facts[host.getAttribute('data-bset-facts')] || [], id: (fact) => fact.what,
      columns: [{ key: 'what', label: 'Detail', prio: 1, keep: true }, { key: 'value', label: 'Value', prio: 1, keep: true }] });
  });
}
/** the opened account's facts as [what, value], only those there are */
function bsetFacts(row) {
  const ledger = row.ledger_name ? row.ledger_name + ' ' + row.ledger_code : '';
  return [['Number', (BSET.shown[row.ref] || row.number) || tx('Not given')], ['Bank', row.bank_name], ['BSB', row.bsb], ['IFSC', row.ifsc], ['SWIFT / BIC', row.swift], ['PayID', row.payid], ['UPI id', row.upi_id], ['Account holder', row.holder],
    ['In the books', ledger]].filter((pair) => pair[1]).concat(bsetLimitFacts(row));
}
/** why a used account cannot be deleted */
const bsetUsedWords = (row) => txf('It has {what}, so it cannot be deleted. Retire it instead.', { what: tx(row.used) });
/** the Delete of an account that is not the main one: greyed, saying why, once it has been used */
const bsetDeleteButton = (row) => bsetPress('delete', 'REMOVE', tx('Delete'), bsetDelete, row.ref, row.used ? { disabled: bsetUsedWords(row) } : {});
/** an account of the books with nothing kept on it yet: the one thing to do is add its details, on the same account */
const bsetAddDetails = (ref) => bsetForm('', null, bsetRow(ref).ledger_code);
/** what the form for a ledger without details starts from: the name the books give it */
const bsetBare = (code) => {
  const held = BSET.rows.find((item) => item.no_details && item.ledger_code === code);
  return held ? { name: held.name } : {};
};
/** what the owner may do with the opened account */
function bsetOwnerButtons(row) {
  if (row.no_details) return [bsetPress('details', 'CHANGE', tx('Add bank details'), bsetAddDetails, row.ref)];
  const buttons = row.number ? [bsetPress('show', 'OPEN', tx('Show'), bsetShow, row.ref)] : [];
  if (row.retired_on) buttons.push(bsetPress('back', 'CHANGE', tx('Bring back'), bsetBringBack, row.ref));
  else {
    buttons.push(bsetPress('change', 'CHANGE', tx('Change'), bsetChange, row.ref));
    if (!row.main) buttons.push(bsetPress('retire', 'REMOVE', tx('Retire'), bsetRetire, row.ref));
  }
  if (!row.main) buttons.push(bsetDeleteButton(row));
  return buttons;
}
/** the sentence under the facts that says what the owner cannot do here, and why */
function bsetNote(row) {
  const words = row.no_details ? '' : row.main ? tx('The main account stays: payments marked "by bank" go to it. If your bank changed, change its number.') : row.used ? bsetUsedWords(row) : '';
  return words ? '<p class="pe-note">' + bkbE(words) + '</p>' : '';
}
/** what an opened row shows */
function bsetOpened(row) {
  const owner = bsetOwner();
  BSET.facts[row.ref] = bsetFacts(row).map((pair) => ({ what: tx(pair[0]), value: String(pair[1]) }));
  setTimeout(bsetFactsMount, 0); /* the opened text is on the page by then */
  return '<div data-testid="bank-set-open"><div data-bset-facts="' + bkbE(row.ref) + '"></div>' + (owner ? bsetNote(row) : '') +
    '<div style="display:flex;gap:8px;flex-wrap:wrap">' + (owner ? bsetOwnerButtons(row) : []).join('') + '</div></div>';
}
/** the server's list; null when the read failed, which is then said with Try again */
async function bsetRead(body) {
  try {
    await CBMay.read('bank');
    return (await api('bankAccounts', { fresh: true })) || {};
  } catch (failure) {
    bkQuiet('bank-settings', failure);
    body.innerHTML = scrErr(failure, tx('Bank settings'), 'bsetPaint()');
    return null;
  }
}
/** what the answer holds, kept for the page */
function bsetKeep(answer) {
  Object.assign(BSET, { rows: answer.accounts || [], books: !!answer.books, checks: answer.checks || [], posting: answer.posting || null });
}
/** the one top of a list page: the green add on the title's own line, as on Bank rules */
function bsetTop(body) {
  if (document.querySelector('#nav .nav-btn') && !document.querySelector('#nav [data-view="banksettings"]')) navPaint('banksettings'); /* opened by its address: the menu was painted before the server answered */
  const top = bkbEl('bset_top');
  if (!top || !bsetOwner() || BK.tab !== 'banksettings') return;
  CBPageTop.head(bkTitleMore() || top, body, { id: 'bset', add: { words: tx('+ Bank account'), testid: 'bank-set-add', press: () => bsetForm() } });
}
/** the list; a failed read is said with Try again */
async function bsetView(body) {
  body.innerHTML = '<div data-testid="bank-set"><div style="display:flex;justify-content:flex-end" id="bset_top"></div><div id="bset_checks"></div><div id="bset_list" class="cbo-list"></div><div id="bset_more"></div></div>';
  const answer = await bsetRead(body);
  if (!answer) return;
  bsetKeep(answer);
  bsetTop(body);
  if (BSET.rows.length) return bsetListed();
  bkbEl('bset_list').innerHTML = '<p class="pe-note" data-testid="bank-set-none">' + bkbE(tx('No bank account yet.')) + '</p>';
}
/** the accounts in the shared list, with what does not add up above and the posting and people notes below */
function bsetListed() {
  CBOpenBox.injectCss();
  CBList.mount(bkbEl('bset_list'), {
    key: 'bank-settings', rows: BSET.rows, t: tx, defaultCols: ['name', 'kind', 'number', 'status'],
    columns: [{ key: 'name', label: 'Account', prio: 1 }, { key: 'kind', label: 'Kind', prio: 3, cell: (row) => (row.no_details ? '' : bsetKindWords(row.kind)) }, { key: 'number', label: 'Number', prio: 2 }, { key: 'status', label: 'Now', prio: 1, keep: true, cell: bsetStatus }],
    next: bsetOpened
  });
  bkbEl('bset_checks').innerHTML = bsetChecksHTML(BSET.checks);
  bkbEl('bset_more').innerHTML = bsetMoreHTML();
}
/** what the server found that does not add up; nothing at all when all is well */
const bsetChecksHTML = (checks) => (checks && checks.length
  ? '<div class="pe-bad" data-testid="bank-set-checks"><b>' + bkbE(tx('To look at')) + '</b><ul style="margin:4px 0 0">' + checks.map((check) => '<li>' + bkbE(check.words) + '</li>').join('') + '</ul></div>'
  : '');
/** posting and people: what is set elsewhere is said here with the way there, never set here */
function bsetMoreHTML() {
  const link = (tab, words) => '<a href="#/' + tab + '">' + bkbE(tx(words)) + '</a>';
  const posting = BSET.posting
    ? '<h3>' + bkbE(tx('Posting')) + '</h3><p>' + bkbE(tx('The highest amount a rule may post by itself is set on each rule.')) + ' ' + link('bankrules', 'Bank rules') + '</p><p>' +
      bkbE(txf('The two sides of a transfer between your own accounts are matched up to {days} days apart. This is not changed here.', { days: BSET.posting.transfer_days })) + '</p>'
    : '';
  return '<div data-testid="bank-set-more" class="pe-note">' + posting + '<h3>' + bkbE(tx('People')) + '</h3><p>' +
    bkbE(tx('Only the owner changes bank details. The accountant, and a person the owner gave the books, may read them.')) + (bsetOwner() ? ' ' + link('access', 'Who can see my books') : '') + '</p></div>';
}
const bsetPaint = () => (BK.tab === 'banksettings' ? bsetView(bkbEl('bk_body')) : undefined);
const bsetRow = (ref) => BSET.rows.find((row) => row.ref === ref) || {};
const bsetSay = (words) => {
  const out = bkbEl('bset_out');
  if (out) out.innerHTML = words ? '<div class="pe-bad" role="alert" data-testid="bank-set-say">' + bkbE(words) + '</div>' : '';
  if (words && out && out.scrollIntoView) out.scrollIntoView({ block: 'nearest' }); /* a phone's form is longer than the screen */
};
/** the two boxes that hold the account's number: empty keeps what is held */
const bsetIsNumber = (key) => key === 'account_no' || key === 'iban';
/** the country's number boxes; a box that holds the account's number says what is held and is left empty */
function bsetNumberBoxes(text, ref, row) {
  const hint = ref ? tx('Leave empty to keep') + ' ' + (row.number || '') : '';
  return bsetCountryFields().map((field) => (bsetIsNumber(field[0]) ? text(field[0], field[1], '', hint) : text(field[0], field[1], row[field[0]], ''))).join('');
}
/** an overdraft's two boxes: the agreed limit and the day it ends */
const bsetLimitBoxes = (row) => '<div id="bset_limit_rows"' + (row.kind === 'overdraft' ? '' : ' hidden') + '>' + peField('bset_limit', 'Agreed overdraft limit', peAmt('bset_limit', '', row.limit_minor ? tx('Leave empty to keep') + ' ' + bkMoney(Number(row.limit_minor)) : '')) + peField('bset_limit_until', 'Limit ends on', peInput('bset_limit_until', row.limit_until || '', '', 'date')) + '</div>';
/** the two boxes show for an overdraft only; a limit typed before the kind was changed away is not sent, and the form says so */
function bsetKindShow(kind, row) {
  const over = kind === 'overdraft', typed = peVal('bset_limit') || peVal('bset_limit_until') !== (row.limit_until || '');
  bkbEl('bset_limit_rows').hidden = !over;
  bsetSay(!over && typed ? tx('The limit will not be kept: only an overdraft has one.') : '');
}
/** add (no ref) or change: the one form. The request's own id is made when the form opens, so one form never adds twice */
function bsetForm(ref, then, ledger) {
  const row = ref ? bsetRow(ref) : bsetBare(ledger);
  Object.assign(BSET, { ref: ref || '', request: ref ? '' : crypto.randomUUID(), then: typeof then === 'function' ? then : null, ledger: ledger || '', busy: false });
  const text = (key, label, value, hint) => peField('bset_' + key, label, peInput('bset_' + key, value || '', hint || '', 'text', ' maxlength="80" autocomplete="off"'));
  ui.dialog({
    mount: 'BKS055-U01', pop: 'POP190', titleText: tx(ref ? 'Change this bank account' : row.name ? 'Add bank details' : 'Add a bank account'), bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    body: text('name', 'Name', row.name, tx('Name, e.g. Savings account')) +
      ui.select({ mount: 'BKS055-U02', key: 'kind', id: 'bset_kind', label: 'Kind of account', value: row.kind || 'current', onChange: (kind) => bsetKindShow(kind, row), options: BSET_KINDS.map((item) => ({ value: item[0], label: item[1], words: true })) }) +
      bsetNumberBoxes(text, ref, row) +
      bsetLimitBoxes(row) +
      text('bank_name', 'Bank', row.bank_name) + text('holder', 'Account holder', row.holder) + '<div id="bset_out" class="pe-slot"></div>',
    footerHtml: bsetButton('leave', 'CANCEL', ref ? tx('Cancel') : tx('Later'), () => closeModal(), { surface: 'dialog' }) +
      ui.action('save', { mount: 'BKS055-U04', surface: 'dialog', effect: 'preference', id: 'bset_save', testid: 'bank-set-save', onPress: () => bsetSave() })
  });
}
/** the agreed limit as typed: an overdraft's two boxes */
function bsetLimitTyped() {
  const typed = String(peVal('bset_limit') || '').trim(), until = String(peVal('bset_limit_until') || '');
  return Object.assign({ limit_until: until }, typed ? { limit_minor: String(bkMoneyMinor(typed)) } : {}); /* a refused amount reads as NaN and the server says so */
}
/** what the form holds: an empty number box keeps the number held */
function bsetTyped() {
  const body = {};
  for (const key of ['name', 'kind', 'bank_name', 'holder'].concat(bsetCountryFields().map((field) => field[0]))) {
    const value = String(peVal('bset_' + key) || '').trim();
    if (!(BSET.ref && !value && bsetIsNumber(key))) body[key] = value;
  }
  return body.kind === 'overdraft' ? Object.assign(body, bsetLimitTyped()) : body;
}
/** a change of the account the form stands for, or a new one */
function bsetSend(body) {
  if (BSET.ref) return api('bankAccountChange', { params: { ref: BSET.ref }, body });
  return api('bankAccountAdd', { body: Object.assign({ ref: BSET.request }, BSET.ledger ? { ledger: BSET.ledger } : {}, body) });
}
/** kept: the form closes and whoever opened it takes the new account, else the list is read again */
function bsetKept(made) {
  closeModal();
  toast(tx('Bank details kept.'));
  if (BSET.then && made && made.account) return BSET.then(made.account.ledger_code || '');
  return bsetPaint();
}
/** a new account is sent without its empty boxes */
function bsetBody() {
  const body = bsetTyped();
  if (!BSET.ref) Object.keys(body).forEach((key) => { if (!body[key]) delete body[key]; });
  return body;
}
/** one press, one write; a refusal stays in the form in the server's words */
async function bsetSave() {
  if (BSET.busy) return;
  if (!String(peVal('bset_name') || '').trim()) return bsetSay(tx('Type a name'));
  BSET.busy = true;
  const button = bkbEl('bset_save');
  if (button) button.disabled = true;
  try {
    bsetKept(await bsetSend(bsetBody()));
  } catch (failure) {
    BSET.busy = false;
    if (button) button.disabled = false;
    bsetSay(bsetSaid(failure, tx('Could not be saved. Nothing was changed; try again.')));
  }
}
const bsetChange = (ref) => bsetForm(ref);
/** the one form for the account that stands under this ledger of the books: its own, or a new one linked to it */
async function bsetOfLedger(code) {
  try {
    const answer = await api('bankAccounts', { fresh: true });
    Object.assign(BSET, { rows: (answer && answer.accounts) || [] });
  } catch (failure) {
    return toast(bsetSaid(failure, tx('Could not be read')));
  }
  const row = BSET.rows.find((item) => item.ledger_code === code);
  return row && !row.no_details ? bsetForm(row.ref) : bsetForm('', null, code);
}
/** ask, do it once, say it, read again */
function bsetAct(button, key, ref, question, done) {
  return CBAction.run(button, async () => {
    try {
      const answer = await api(key, { params: { ref } });
      toast(done(answer));
    } catch (failure) {
      toast(bsetSaid(failure, tx('Could not be saved. Nothing was changed; try again.')));
    }
    bsetPaint();
  }, { key: key + ref, confirm: question });
}
const bsetRetire = (ref) => bsetAct(document.activeElement, 'bankAccountRetire', ref, { title: tx('Retire this account?'), body: bkbE(tx('It stays with everything on it and is not offered again. Rules naming it are switched off.')), yes: tx('Retire'), danger: false },
  (answer) => (answer && answer.rules_off ? txf('Retired. {n} rules switched off.', { n: answer.rules_off }) : tx('Retired.')));
const bsetBringBack = (ref) => bsetAct(document.activeElement, 'bankAccountBringBack', ref, undefined, () => tx('Offered again.'));
const bsetDelete = (ref) => bsetAct(document.activeElement, 'bankAccountDelete', ref, { title: tx('Delete this account?'), body: bkbE(tx('Nothing has happened on it. It is removed.')), yes: tx('Delete'), danger: true }, () => tx('Deleted.'));
/** the one number in full, asked by the owner */
async function bsetShow(ref) {
  try {
    const answer = await api('bankAccounts', { query: { show: ref }, fresh: true });
    const row = ((answer && answer.accounts) || []).find((item) => item.ref === ref);
    if (row) toast(row.name + ': ' + row.number);
  } catch (failure) {
    toast(bsetSaid(failure, tx('Could not be read')));
  }
}
