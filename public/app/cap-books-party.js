/* app/cap-books-party.js — CB ACCOUNTS: the party's own fields, edited where the party is shown (name, phone, tax ids, terms), and the PICK CONTROLS that move between parties and periods (ACC-473). The party editor was split out of cap-books.js, code moved verbatim.
 * OWNS      the party editor: bkTaxSchemes · partyRowOf · partyTaxRowHTML · partyTaxAdd · partyEditOpen · partyTaxRows · partyDupCheck · partyEditSave and the TAX_SCHEMES list
 *           ACC-473 (walk 6 Dec 2026): cbPickWrap · cbPickStep (‹ [pick ▾] › around any select: the return's period) · cbPartyPickHtml · cbPartyPick · cbPartyFind · cbPartyBest (‹ [customer ▾] › on a party's ledger, owing most first) ·
 *           cbBsChartMount · cbBsChartDay (the Balance sheet's net-assets line, what we own / owe as a choice; one /bs read per month end, the table's own read)
 * CALLED BY public/accounts.html, crm.html (script tag, after cap-books.js) · app.html CAP_WITH books; app.html's party rows call partyEditOpen at run time
 * ⭐ NO NEW SUM (ACC-473): the party list is the one Dues read (BK.dues); each chart point is a figure of the SAME /bs answer the table is read from; the picks only choose which figure is drawn. cap-period.js peReturnPeriodField and cap-books.js bkLgHead / bkBS call them.
 * FLOW      a party row's Edit → partyEditOpen → partyTaxRows (one row per tax id) → partyDupCheck (the server says if the id is taken) → partyEditSave
 * CARD      16-finance/cb-finance
 */
'use strict';
/* ── the party's own fields, edited where the party is shown ── */
/* the schemes the server accepts (lib/party-fields.js): a party can carry several tax ids, so the sheet edits a LIST of them */
var TAX_SCHEMES = ['GSTIN', 'PAN', 'TAN', 'TRN', 'ABN', 'VAT', 'TIN', 'CIN', 'UDYAM'];
/** CX0: the schemes offered are the shop's PACK's — an Australian shop's parties carry an ABN, a UAE shop's a TRN; India's own (GSTIN · PAN · TAN · UDYAM · CIN)
    under India's pack or none known. STD2: the pack's word is helpers.js taxIdWord (the one reader), not a second `p.abn ?` here */
function bkTaxSchemes(t) {
  var p = (typeof shopReg === 'function' && shopReg()) || null,
    w = p ? taxIdWord() : '',
    list = w && TAX_SCHEMES.indexOf(w) >= 0 && w !== TAX_SCHEMES[0] ? [w, 'TIN', 'VAT'] : TAX_SCHEMES;
  return t && t.scheme && list.indexOf(t.scheme) < 0 ? [t.scheme].concat(list) : list;
}
function partyRowOf(kind, partyId) {
  if (kind === 'supplier')
    return (UI.sups || []).find(function (item) {
      return item.supplier_entity_id === partyId;
    });
  return (UI.custs || []).find(function (item) {
    return item.customer_identity_id === partyId;
  });
}
/** one tax-id row of the edit sheet; the first keeps the ids the Ledger's own tests read (pe_scheme / pe_taxid) */
function partyTaxRowHTML(kind, partyId, taxEntry, i) {
  var schemeId = i === 0 ? 'pe_scheme' : 'pe_scheme' + i,
    taxIdBoxId = i === 0 ? 'pe_taxid' : 'pe_taxid' + i;
  return (
    '<div class="supacts pe_taxrow" style="display:flex;gap:6px"><select data-cbsid="CMP041-S01"' + bkMountAttribute('CMP041') + ' class="inp" id="' +
    schemeId +
    '" data-testid="' +
    schemeId +
    '" style="width:auto" aria-label="' +
    esc(tx('Scheme')) +
    '">' +
    bkTaxSchemes(taxEntry)
      .map(function (item) {
        return '<option' + (taxEntry.scheme === item ? ' selected' : '') + '>' + item + '</option>';
      })
      .join('') +
    '</select>' +
    '<input data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' class="inp" id="' +
    taxIdBoxId +
    '" data-testid="' +
    taxIdBoxId +
    '" value="' +
    esc(taxEntry.value == null ? '' : taxEntry.value) +
    '" aria-label="' +
    esc(tx('Tax id')) +
    '" style="width:100%" oninput="partyDupCheck(\'' +
    kind +
    "','" +
    escJs(partyId) +
    '\')"></div>'
  );
}
function partyTaxAdd(kind, partyId) {
  var box = document.getElementById('pe_taxes');
  if (!box) return;
  var n = box.querySelectorAll('.pe_taxrow').length,
    node = document.createElement('div');
  node.innerHTML = partyTaxRowHTML(kind, partyId, {}, n);
  box.appendChild(node.firstChild);
}
/* open the party edit form (name, contact, tax ids) for a customer or supplier */
/** the hint beside a credit-days box: a terms change applies to new documents only (invoices or bills by side) (BW-03) */
function newBillsNote(kind) {
  return ' <span class="hint" data-testid="terms-new-bills-note">' + txf('applies to new {docs}', { docs: docNounOfSide(kind, true) }) + '</span>'; /* FW3-03: a customer's terms apply to new invoices, a supplier's to new bills */
}
/** one text input of the party sheet (id doubles as its test id); a null value shows empty */
function partyInp(id, value, placeholder, extra) {
  return (
    '<input data-cbsid="CMP040-I01"' + bkMountAttribute('CMP040') + ' class="inp" id="' + id + '" data-testid="' + id + '" value="' + esc(value == null ? '' : value) + '" placeholder="' + esc(placeholder || '') + '" style="width:100%" ' + (extra || '') + '>'
  );
}
/** the phone and e-mail row of the party sheet, only for a minted (local) party that has contacts */
function partyContactHTML(row) {
  /* a minted (local) party has no profile of its own: the shop holds its phone and e-mail, so the sheet edits them (a party on ChitBridge keeps its own) */
  return row.contacts
    ? '<div style="display:flex;gap:8px"><label style="flex:1">' +
      tx('Phone') +
      partyInp('pe_phone', row.contacts.phone, '', 'inputmode="tel"') +
      '</label><label style="flex:1">' +
      tx('E-mail') +
      partyInp('pe_email', row.contacts.email, '', 'inputmode="email"') +
      '</label></div>'
    : '';
}
/** the Tax ids block of the party sheet: one row per tax id and the Add button */
function partyTaxesHTML(kind, partyId, taxes) {
  return (
    '<div><div style="font-weight:600;margin-bottom:4px">' + tx('Tax ids') + '</div><div id="pe_taxes" style="display:flex;flex-direction:column;gap:6px">' +
    taxes.map(function (item, index) { return partyTaxRowHTML(kind, partyId, item, index); }).join('') +
    '</div>' +
    '<button data-cbsid="CMP007-B01"' + bkMountAttribute('CMP007') + ' type="button" data-testid="pe_taxadd" style="margin-top:6px" data-kind="' + esc(kind) + '" data-party="' + esc(partyId) + '" onclick="partyTaxAdd(this.dataset.kind, this.dataset.party)">+ ' + tx('Add a tax id') + '</button></div>'
  );
}
/** the credit days and credit limit row of the party sheet */
function partyCreditHTML(row, kind) {
  return (
    '<div style="display:flex;gap:8px"><label style="flex:1">' + tx('Credit days') + newBillsNote(kind) + partyInp('pe_days', row.credit_days, '30', 'inputmode="numeric"') + '</label>' +
    '<label style="flex:1">' + tx('Credit limit') + bkMoneyInput({ id: 'pe_limit', minor: row.credit_limit_minor != null ? row.credit_limit_minor : null, ph: '' }) + '</label></div>'
  );
}
/** the body of the party sheet: names, contact, one row per tax id, credit terms and (where the tax turns on it) the state code */
function partyEditBodyHTML(kind, partyId, row, taxes) {
  return (
    '<label>' + tx('Legal name') + partyInp('pe_legal', row.legal_name, tx('as on their tax registration')) + '</label>' +
    '<label>' + tx('Nickname') + partyInp('pe_nick', row.nickname, tx('what you call them')) + '</label>' +
    partyContactHTML(row) +
    partyTaxesHTML(kind, partyId, taxes) +
    '<div id="pe_dup" data-testid="pe_dup" style="font-size:var(--fs-1);color:var(--warn-2)"></div>' +
    partyCreditHTML(row, kind) +
    (typeof packSplitsByState !== 'function' || packSplitsByState()
      ? '<label>' + tx('State code') + partyInp('pe_state', row.state_code, '33') + '</label>'
      : '') /* CX0: a state only where the tax turns on it (India) */ +
    ''
  );
}
/** the party's edit sheet: its fields, one row per tax id, the duplicate check and the save, drawn into the sheet the page opens */
function partyEditOpen(kind, partyId) {
  var row = partyRowOf(kind, partyId) || {};
  var taxes = row.tax_ids && row.tax_ids.length ? row.tax_ids : [{}];
  /* where-used: out-of-scope the mount is bkDialogMount(n): the host screen's own code plus -U2n, so it cannot be one literal */
  ui.dialog({
    mount: bkDialogMount(2), pop: 'POP089', bodyStyle: 'display:flex;flex-direction:column;gap:8px',
    titleText: tx('Party') + ' · ' + partyNameOf(row),
    body: partyEditBodyHTML(kind, partyId, row, taxes),
    footerHtml:
      '<button data-cbsid="CMP003-B01"' + bkMountAttribute('CMP003') + ' onclick="closeModal()">' +
      tx('Cancel') +
      '</button><button data-cbsid="CMP001-B01"' + bkMountAttribute('CMP001') + ' class="pri" data-testid="pe_save" onclick="partyEditSave(\'' +
      kind +
      "','" +
      escJs(partyId) +
      '\')">' +
      tx('Save') +
      '</button>'
  });
  partyDupCheck(kind, partyId);
}
/** the sheet's tax-id rows → [{scheme, value}], blanks dropped */
function partyTaxRows() {
  return Array.prototype.slice
    .call(document.querySelectorAll('#pe_taxes .pe_taxrow'))
    .map(function (row) {
      return {
        scheme: (row.querySelector('select') || {}).value,
        value: String((row.querySelector('input') || {}).value || '')
          .trim()
          .toUpperCase()
      };
    })
    .filter(function (item) {
      return item.value;
    });
}
/** ⚠️ duplicate parties come from free text with no tax-id check — warn before saving (the research's failure 5) */
function partyDupCheck(kind, partyId) {
  var box = document.getElementById('pe_dup');
  if (!box) return;
  var mine = partyTaxRows();
  if (!mine.length) {
    box.textContent = '';
    return;
  }
  var all = (UI.custs || [])
    .map(function (item) {
      return { id: item.customer_identity_id, name: partyNameOf(item), tax: item.tax_ids };
    })
    .concat(
      (UI.sups || []).map(function (item) {
        return { id: item.supplier_entity_id, name: partyNameOf(item), tax: item.tax_ids };
      })
    );
  var clash = null,
    hitScheme = null;
  mine.forEach(function (item) {
    if (clash) return;
    clash =
      all.filter(function (p) {
        return (
          p.id !== partyId &&
          (p.tax || []).some(function (t) {
            return t.scheme === item.scheme && String(t.value).toUpperCase() === item.value;
          })
        );
      })[0] || null;
    hitScheme = clash ? item.scheme : hitScheme;
  });
  box.textContent = clash ? txf('{name} already has this {scheme}', { name: clash.name || '', scheme: hitScheme }) : '';
}
/** the trimmed text of one field of the party sheet ('' when it is not there) */
function partyFieldText(id) {
  return String((document.getElementById(id) || {}).value || '').trim();
}
/** reads the party sheet into the body the api takes (phone and e-mail only when the sheet shows them) */
function partyEditBody() {
  var limitText = partyFieldText('pe_limit'),
    days = partyFieldText('pe_days');
  var body = {
    legal_name: partyFieldText('pe_legal') || null,
    nickname: partyFieldText('pe_nick') || null,
    state_code: partyFieldText('pe_state') || null,
    credit_days: days === '' ? null : parseInt(days, 10),
    credit_limit_minor: limitText === '' ? null : bkMoneyMinor(limitText),
    tax_ids: partyTaxRows()
  };
  if (document.getElementById('pe_phone')) {
    body.phone = partyFieldText('pe_phone') || null;
    body.email = partyFieldText('pe_email') || null;
  }
  return body;
}
/** what is wrong with the credit terms in the body, said in words, or '' when they are fine */
function partyEditRefusal(body) {
  if (body.credit_days != null && !(body.credit_days >= 0)) return tx('Credit days: a whole number');
  if (body.credit_limit_minor != null && !(body.credit_limit_minor >= 0)) return tx('Credit limit: an amount');
  return '';
}
/** after a saved party edit: repaint the open record and tell CB CRM to re-read */
function partyEditAfter(kind, partyId) {
  if (kind === 'supplier') {
    if (typeof paintSupSlide === 'function') paintSupSlide();
  } else if (typeof paintCustDetail === 'function') paintCustDetail();
  if (typeof crmAfterEdit === 'function') crmAfterEdit(kind, partyId); /* CB CRM re-reads its list and the record */
}
/* save the party edit form: send only what changed, then repaint the party record */
async function partyEditSave(kind, partyId) {
  var row = partyRowOf(kind, partyId) || {};
  var listId = kind === 'supplier' ? row.supplier_list_id : row.customer_list_id;
  var body = partyEditBody();
  var refusal = partyEditRefusal(body);
  if (refusal) {
    toast(refusal);
    return;
  }
  try {
    await api(kind === 'supplier' ? 'supPatch' : 'custGroup', { params: { id: listId }, body: body });
    /* a party on both lists is one party: the words and tax ids it carries are written to the other list too (its credit terms are its own) */
    if (row.also && row.also.id)
      await api(row.also.kind === 'supplier' ? 'supPatch' : 'custGroup', {
        params: { id: row.also.id },
        body: { legal_name: body.legal_name, nickname: body.nickname, state_code: body.state_code, tax_ids: body.tax_ids }
      });
    Object.assign(row, body);
    closeModal();
    toast(tx('Saved'));
    partyEditAfter(kind, partyId);
  } catch (e) {
    /* the server's own duplicate check (409 DUPLICATE_PARTY) says the same as the warning, with authority */
    var box = document.getElementById('pe_dup');
    if (box) box.textContent = bkWhy(e, tx('Could not save'));
  }
}

/* ═══ ACC-473 · ‹ [pick ▾] › AND THE CUSTOMER SWITCHER ═══ */
const CB_PICK_CSS =
  '.rp-pick{display:inline-flex;align-items:center;gap:6px;flex-wrap:nowrap;max-width:100%}.rp-pick select{flex:1 1 auto;min-width:0}' +
  '.rp-pick button{flex:0 0 auto;min-width:36px;min-height:36px;border:1px solid var(--line,#DDD6C6);background:var(--card,#fff);color:var(--blue,#2468BD);border-radius:8px;font:600 15px system-ui;cursor:pointer}' +
  '.rp-pick button:disabled{opacity:.4;cursor:not-allowed}.rp-pick .rp-find{flex:0 1 160px;min-width:110px}';
/** the one style of the arrow line, added once */
function cbPickStyle() {
  if (document.getElementById('rp-pick-css')) return;
  const style = document.createElement('style');
  style.id = 'rp-pick-css';
  style.textContent = CB_PICK_CSS;
  document.head.appendChild(style);
}
/** the mark of a step arrow: the stop form |‹ ›| when there is nowhere further (books-form part 'bas'); the balance sheet's and profit and loss's arrows use it too */
const cbPickMark = (dir, end) => (end && typeof bookForm === 'function' && bookForm('bas') ? (dir < 0 ? '|‹' : '›|') : dir < 0 ? '‹' : '›');
/** one arrow button: dir -1 reads "earlier" (the list's first side), +1 "later"; at the end of the list it is the stop mark, pale and disabled */
const cbPickArrow = (id, dir, reverse, code, order, end) =>
  '<button type="button" data-cbsid="' + code + '" data-testid="' + id + '-' + (dir < 0 ? 'prev' : 'next') + '" style="order:' + order + '" aria-label="' + esc(tx(dir < 0 ? 'Earlier' : 'Later')) + '"' + (end ? ' disabled' : '') +
  ' data-pick="' + esc(id) + '" data-dir="' + dir + '" data-reverse="' + (reverse ? 'true' : 'false') + '" onclick="cbPickStep(this.dataset.pick, Number(this.dataset.dir), this.dataset.reverse === \'true\')">' + cbPickMark(dir, end) + '</button>';
/** is there nowhere to go that way, read from the select as it is drawn (books-form part 'bas'; off = the arrows as before) */
function cbPickAtEnd(selectHtml, dir, reverse) {
  if (typeof bookForm !== 'function' || !bookForm('bas')) return false;
  const options = selectHtml.match(/<option\b[^>]*>/g) || [],
    next = Math.max(0, options.findIndex((option) => / selected\b/.test(option))) + dir * (reverse ? -1 : 1);
  return next < 0 || next >= options.length;
}
/**
 * a select (already built, id given) with ‹ › around it. The select stays FIRST in the markup, so a label around it still hands its click to the select, never to an arrow; CSS order puts ‹ before it.
 * codes { earlier, later } are the register codes of the two arrows; reverse = the list is newest first (the return's periods), so ‹ means the next option.
 */
function cbPickWrap(selectHtml, id, codes, reverse) {
  cbPickStyle();
  const arrow = (dir, code) => cbPickArrow(id, dir, reverse, code, dir, cbPickAtEnd(selectHtml, dir, reverse));
  return '<span class="rp-pick">' + selectHtml + arrow(-1, codes.earlier) + arrow(1, codes.later) + '</span>';
}
/** moves the select by one option and lets the screen's own change handler run; at the end of the list nothing moves */
function cbPickStep(id, dir, reverse) {
  const select = document.getElementById(id);
  if (!select) return;
  const next = select.selectedIndex + dir * (reverse ? -1 : 1);
  if (next < 0 || next >= select.options.length) return;
  select.selectedIndex = next;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}
/** the parties on the same side as this one, the one owing most first (the server's balance), the open party always in the list */
function cbPartyList(partyId, control) {
  const kind = bkPartyKind(partyId, control),
    all = Object.keys(BK.dues || {}).map((pid) => BK.dues[pid]).filter((row) => bkPartyKind(row.party_id, control) === kind);
  if (!all.some((row) => row.party_id === partyId)) all.push({ party_id: partyId, balance_minor: 0 });
  return all.sort((first, second) => Math.abs(Number(second.balance_minor) || 0) - Math.abs(Number(first.balance_minor) || 0));
}
/** "P-0007 · Chola Auto Care · $1,200.00": the party's words and what the server says is owed */
const cbPartyWords = (row) => bkPartyLabel(row.party_id, row.name) + (Number(row.balance_minor) ? ' · ' + bkMoney(Math.abs(Number(row.balance_minor)), BK.duesCur) : '');
/** ‹ [customer ▾] › and a "Find a customer…" box for the open party's ledger; '' until the Dues read has arrived (the switcher needs the list) */
function cbPartyPickHtml(partyId, control) {
  if (!partyId || !BK.dues || !Object.keys(BK.dues).length) return '';
  const list = cbPartyList(partyId, control),
    ctrl = esc(String(control)),
    options = list.map((row) => '<option value="' + esc(row.party_id) + '"' + (row.party_id === partyId ? ' selected' : '') + '>' + esc(cbPartyWords(row)) + '</option>').join(''),
    select = '<select class="inp" id="cb_party_pick" data-cbsid="CMP041-S01" data-testid="party-pick" aria-label="' + esc(tx('Customer')) + '" data-control="' + ctrl + '" onchange="cbPartyPick(this.value, this.dataset.control)">' + options + '</select>',
    find = '<input class="inp rp-find" list="cb_party_names" data-cbsid="CMP040-I01" data-testid="party-find" placeholder="' + esc(tx('Find a customer…')) + '" aria-label="' + esc(tx('Find a customer')) +
      '" data-control="' + ctrl + '" onchange="cbPartyFind(this, this.dataset.control)"><datalist id="cb_party_names">' + list.map((row) => '<option value="' + esc(bkPartyLabel(row.party_id, row.name)) + '"></option>').join('') + '</datalist>';
  return cbPickWrap(select, 'cb_party_pick', { earlier: 'CMP042-B29', later: 'CMP042-B30' }, false) + find;
}
/** another party chosen: its ledger opens in place through the page's own opener */
function cbPartyPick(partyId, control) {
  if (partyId) bkLtPickParty(partyId, control);
}
/** ACC-486: a name typed into Find (Enter or a pick from the list) opens the exact match, else the first party on the list (the order the box shows, the one the list highlights) whose words hold it; no match is left to be typed on */
function cbPartyFind(input, control) {
  const typed = String(input.value || '').trim().toLowerCase(),
    held = (row) => bkPartyLabel(row.party_id, row.name).toLowerCase(),
    rows = cbPartyList(document.getElementById('cb_party_pick').value, control),
    hit = rows.filter((row) => held(row) === typed)[0] || rows.filter((row) => held(row).indexOf(typed) >= 0)[0];
  if (typed && hit) cbPartyPick(hit.party_id, control);
}

/* ═══ ACC-473 · THE BALANCE SHEET'S CHART ═══ */
const BS_CHART = { what: 'net', reads: {}, tokens: 0, step: 0, currency: null, refusal: '', heads: [] };
/** 'YYYY-MM' as the shop's short month word and the year (Dec 2026) */
const cbBsChartMonth = (key) => monthNames('short')[Number(key.slice(5, 7)) - 1] + ' ' + key.slice(0, 4);
const BS_WHATS = [['net', 'Net assets'], ['own', 'What we own'], ['owe', 'What we owe']];
const BS_SIDES = ['assets', 'liabilities', 'equity'];
/** P-14: the headings of the open sheet (the server's own groups: { assets, liabilities, equity } each a list of { code, name }) as 'side:code' choices, after the three totals */
function cbBsHeadChoices(reply) {
  const groups = (reply && reply.groups) || {};
  return [].concat(...BS_SIDES.map((side) => (groups[side] || []).filter((head) => head.code).map((head) => ['head:' + side + ':' + head.code, head.name])));
}
/** the figure of the chosen view in one reply: a total key, or the amount_minor of the chosen heading (the server's own head sum; a heading the date did not hold is nil) */
function cbBsFigureOf(reply, what) {
  if (what.indexOf('head:') !== 0) return reply[BS_FIGURE[what]];
  const parts = what.split(':'), head = ((reply.groups || {})[parts[1]] || []).filter((item) => String(item.code) === parts[2])[0];
  return head ? head.amount_minor : 0;
}
const BS_FIGURE = { net: 'net_assets_minor', own: 'total_assets_minor', owe: 'total_liabilities_minor' };
/** the last day of a month 'YYYY-MM', or today for the month in progress */
function cbBsChartDay(key, today) {
  if (key === today.slice(0, 7)) return today;
  const last = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate();
  return key + '-' + (last < 10 ? '0' : '') + last;
}
/** one Balance sheet read as at a day, kept for the visit; a failure is kept as the one renderer's words (bkErr) in BS_CHART.refusal, nothing is cached, so the next look asks again */
async function cbBsChartRead(day) {
  if (BS_CHART.reads[day]) return BS_CHART.reads[day];
  try {
    BS_CHART.reads[day] = await api('booksBS', { query: { asOf: day } });
  } catch (failure) {
    BS_CHART.refusal = bkErr(failure);
    return {};
  }
  return BS_CHART.reads[day];
}
/** the replies of the months in the period, three at a time (a year is twelve full sheets: never all at once) */
async function cbBsChartReplies(keys, today) {
  const wanted = keys.filter((key) => key <= today.slice(0, 7)),
    replies = {};
  for (let at = 0; at < wanted.length; at += 3)
    await Promise.all(wanted.slice(at, at + 3).map(async (key) => { replies[key] = await cbBsChartRead(cbBsChartDay(key, today)); }));
  return replies;
}
/** { 'YYYY-MM': minor|null } of the chosen figure; a month the books had not begun (the server says before_books) is null */
function cbBsChartValues(replies) {
  const values = {};
  Object.keys(replies).forEach((key) => {
    const reply = replies[key] || {};
    values[key] = reply.before_books || (reply.as_at && reply.as_at.before_books) ? null : cbBsFigureOf(reply, BS_CHART.what);
  });
  return values;
}
/** the figures of the shown months, drawn; a newer pick that answered first wins (the token) */
async function cbBsChartFill(keys, view, host, token) {
  const today = String(bkToday()).slice(0, 10),
    first = bkBooksStartMonth();
  try {
    const replies = await cbBsChartReplies(keys, today);
    if (token !== BS_CHART.tokens) return;
    if (BS_CHART.refusal) return host.insertAdjacentHTML('beforeend', BS_CHART.refusal), (BS_CHART.refusal = '');
    BS_CHART.currency = Object.keys(replies).map((key) => replies[key].currency).filter(Boolean)[0] || BS_CHART.currency;
    view.setPoints(window.CBDraw.periodFill(keys, cbBsChartValues(replies), { first, last: today.slice(0, 7) }, (key, long) => (long ? cbBsChartMonth(key) : monthNames('short')[Number(key.slice(5, 7)) - 1])));
  } catch (failure) {
    host.setAttribute('data-state', 'unread');
    host.insertAdjacentHTML('beforeend', bkRefused(failure, 'Balance sheet')); /* the one renderer paints the refusal in the server's words */
    bkQuiet('bs-chart', failure);
  }
}
/** the chart under the table, closed: it is drawn (and its month reads made) the first time the owner opens it, so the table keeps its place and no read is spent unasked */
function cbBsChartMount(body, reply) {
  BS_CHART.heads = cbBsHeadChoices(reply);
  const slot = body.querySelector('#bs_chart');
  if (slot) slot.addEventListener('toggle', () => { if (slot.open && !slot.querySelector('.bsc-ctl')) cbBsChartDraw(slot); });
}
/** the Show choices of the Balance sheet chart: the three totals, then each heading of the open sheet */
const cbBsChoices = () => BS_WHATS.concat(BS_CHART.heads);
/** the Show select, in the chart's head row (the one helper CBDraw.seriesMount carries it) */
function cbBsPickHTML() {
  return '<select class="inp cb-cv-select" id="bsc_what" data-cbsid="CMP041-S01" data-testid="bs-chart-what" aria-label="' + esc(tx('Show')) + '">' +
    cbBsChoices().map((item) => '<option value="' + item[0] + '"' + (item[0] === BS_CHART.what ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>').join('') + '</select>';
}
/** the chart's heading names what it shows (P-10) */
const cbBsChartTitle = () => tx((cbBsChoices().filter((item) => item[0] === BS_CHART.what)[0] || BS_WHATS[0])[1]) + ' ' + tx('by month end');
/** the period control beside the chart: which months the chart shows (onKeys gets their keys) */
function cbBsChartPeriod(slot, now, onKeys) {
  window.CBDraw.periodMount(slot.querySelector('[data-bsc-per]'), {
    tid: 'bs-chart-period',
    storeKey: 'cb.bs.chartPeriod',
    codes: { period: 'CMP040-S02', step: 'CMP040-B01' },
    today: { year: Number(now.slice(0, 4)), month: Number(now.slice(5, 7)) },
    fyStartMonth: bkYearStart(),
    step: BS_CHART.step,
    monthWord: cbBsChartMonth,
    words: { fy: tx('FY'), to: tx('to'), earlier: tx('Earlier'), later: tx('Later'), group: tx('Period'), last13: tx('Last 13 months'), calendar: tx('Calendar year') },
    onChange: (period) => (BS_CHART.step = period.step),
    onPeriod: onKeys
  });
}
/** the control line and the chart inside the opened box */
async function cbBsChartDraw(slot) {
  if (!(window.CBDraw && window.CBDraw.periodMount) && window.CBLate) await window.CBLate.ready('overview');
  if (!(window.CBDraw && window.CBDraw.periodMount)) return bkQuiet('bs-chart', new Error('the chart helper did not load'));
  try { await bkPeriodsLoad(); } catch (failure) { bkFailedRead('bs-chart-start', failure, tx('Could not read the months, so the chart starts at the first of the year.'), {}); } /* the day the books start (BK.lk.booksStart); without it every month of the year is drawn */
  const now = String(bkToday()).slice(0, 10);
  /* one helper with the P&L chart (CBDraw.seriesMount): the period beside, then ONE full-width chart whose head row holds the title, this Show select and the type select; level figures on the ends only */
  slot.insertAdjacentHTML('beforeend', '<div class="bsc-ctl" style="margin:6px 0"><div data-bsc-per></div></div><div data-bsc-view style="width:100%"></div>');
  const viewHost = slot.querySelector('[data-bsc-view]');
  const view = window.CBDraw.seriesMount(viewHost, [], {
    valueLabels: 'ends', title: cbBsChartTitle(), headHtml: cbBsPickHTML(),
    tid: 'bs-chart',
    storeKey: 'cb.bs.chartView',
    codes: { view: 'CMP040-S01' },
    aria: tx('Balance sheet by month end'),
    fmt: (minor) => bkMoney(minor, BS_CHART.currency),
    firstKey: bkBooksStartMonth(),
    monthWord: cbBsChartMonth,
    words: { later: tx('later months still to come'), before: tx('no books before'), notYet: tx('Not yet'), noBooks: tx('No books'), month: tx('Month end'), amount: tx('Amount'), note: tx('Note'), group: tx('Chart type'), line: tx('Line'), columns: tx('Columns'), bars: tx('Bars'), table: tx('Table') }
  });
  let keysShown = [];
  const redraw = () => cbBsChartFill(keysShown, view, slot, ++BS_CHART.tokens);
  cbBsChartPeriod(slot, now, (keys) => { keysShown = keys; redraw(); });
  viewHost.addEventListener('change', (event) => {
    if (event.target.id !== 'bsc_what') return;
    BS_CHART.what = cbBsChoices().some((item) => item[0] === event.target.value) ? event.target.value : 'net';
    view.setOptions({ title: cbBsChartTitle(), headHtml: cbBsPickHTML() });
    redraw();
  });
}



