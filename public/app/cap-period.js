/* cap-period.js — MONTH & YEAR END on CB Accounts: Closing stock · Assets & depreciation · Accruals & recurring · GST close & pay · Year close.
 * OWNS      the five Month & year end views of CB Accounts: Closing stock (peStockView) · Assets & depreciation (peAssetsView) · Accruals & recurring (peAccrualsView) · GST close & pay
 *           (peGstView · peReturnWord) · Year close (peYearView), and the small form helpers cap-bank.js reuses (peBad · peVal · peField · peSel · peAmt · peBtn · peOwner)
 * CALLED BY public/accounts.html (script tag; BK.views closingstock · assets · accruals · gstclose · yearclose, and the PE_RET.word it reads for the return's name) · public/app/cap-bank.js (peBad · peVal · peField · peSel · peAmt · peBtn · peOwner).
 *           Not loaded by app.html (no ensureCap name)
 * FLOW      a tab opens → the period's read (GET /api/books/… · /returns) → paint → an action (close · pay · year close) → the server's answer painted in its slot
 * CARD      14-accounting/periods-month-lock-year-close
 * Contract: docs/design/cb-accounts-ia/REQUIREMENT.md ("Month & year end"); the server's shapes: chitbridge-api routes/books.js (the period-end routes),
 * lib/books-period.js, lib/books-recurring.js and GET /year/:fy/status. Loaded by accounts.html after cap-books.js, which owns the helpers used here
 * (bkMoney · bkToMinor · bkOnce · bkRef · bkWhy · bkPeriodsLoad · bkIsOwner · CBList mounting).
 *
 * ⭐ THE PAGE COMPUTES NO MONEY. Every figure on these pages is read from the API's answer (set-off, payable, basis, entry number, WDV);
 *   a typed amount is parsed to minor units (bkToMinor) and sent. Nothing is added up here.
 * ⭐ EVERY ENTRY IS POSTED THROUGH THE API, which numbers it (MJ / JV) — this file shows the number it was given and never makes one.
 * ⭐ ONE TAP, ONE RECORD: each form carries ONE client_ref from the moment it opens (PE.ref), the button is dead while its call is out (bkOnce),
 *   and the ref is replaced only after the server said yes — so a second tap answers the first entry (duplicate) instead of posting twice.
 * ⭐ OWNER-ONLY ACTIONS ARE NOT DRAWN for anyone else (the server enforces it; this only decides who is offered the button).
 * ⭐ A REFUSAL IS A PLAIN SENTENCE WITH ITS FIX: the server's words, and the one button that goes where the fix is (Month lock for a locked month).
 *   A 503 (the table is not migrated yet) is one calm line — "Starts after an update" — never a raw message.
 * Never the word "accounting" on a screen.
 */
'use strict';
if (typeof EP !== 'undefined') {
  Object.assign(EP, {
    perStock: { m: 'POST', p: '/api/books/closing-stock' },
    perAssets: { m: 'GET', p: '/api/books/assets' },
    perAssetAdd: { m: 'POST', p: '/api/books/assets' },
    perAssetSell: { m: 'POST', p: '/api/books/assets/:id/dispose' },
    perAssetMethod: { m: 'POST', p: '/api/books/assets/:id/method' },
    perMissedPreview: { m: 'GET', p: '/api/books/assets/:id/missed-years' },
    perMissedPost: { m: 'POST', p: '/api/books/assets/:id/missed-years' },
    perDepRun: { m: 'POST', p: '/api/books/depreciation/run' },
    perDepSchedule: { m: 'GET', p: '/api/books/depreciation/schedule' },
    perRecList: { m: 'GET', p: '/api/books/recurring' },
    perRecAdd: { m: 'POST', p: '/api/books/recurring' },
    perRecPatch: { m: 'PATCH', p: '/api/books/recurring/:id' },
    perRecStop: { m: 'DELETE', p: '/api/books/recurring/:id' },
    perRecPost: { m: 'POST', p: '/api/books/recurring/:id/post' },
    perRecSkip: { m: 'POST', p: '/api/books/recurring/:id/skip' },
    perAccrue: { m: 'POST', p: '/api/books/accruals' },
    perAccrueRev: { m: 'POST', p: '/api/books/accruals/:ref/reverse' },
    perGstClose: { m: 'POST', p: '/api/books/gst/close' },
    perGstPay: { m: 'POST', p: '/api/books/gst/pay', idem: 'attempt' },
    perReturn: { m: 'GET', p: '/api/books/returns' } /* BAS1: the shop's OWN return (AU BAS · AE VAT201), read from the posted books */,
    perYearStatus: { m: 'GET', p: '/api/books/year/:fy/status' },
    perYearClose: { m: 'POST', p: '/api/books/year/:fy/close' },
    perYearReopen: { m: 'POST', p: '/api/books/year/:fy/reopen' }
  });
}

var PE = { ref: {}, accr: [], rec: [], tab: 'rec' };
const peEl = (id) => document.getElementById(id);
const peVal = (id) => {
  const field = peEl(id);
  return field ? String(field.value || '').trim() : '';
};
const peOwner = () => typeof bkIsOwner === 'function' && bkIsOwner();
const peRef = (k) => PE.ref[k] || (PE.ref[k] = bkRef());
const peYmd = (date) => date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
/** the last day of the month `back` months ago (1 = last month) — a date for a field's default, not money */
function peMonthEnd(back) {
  const date = new Date();
  return peYmd(new Date(date.getFullYear(), date.getMonth() - back + 1, 0));
}
/** ⭐ WX-R2R: the year a close or a depreciation run is for — last year when the books hold it, else the books' FIRST year (the server's
   GET /periods years). Never a year before the books began: the Year close used to open on it and paint twelve "not locked" crosses. */
function peLastYear(years) {
  const prev = bkFyPrev(bkFyNow());
  return years.indexOf(prev) >= 0 ? prev : years.slice().sort()[0] || prev;
}
function peDaysAgo(n) {
  const date = new Date();
  date.setDate(date.getDate() - n);
  return peYmd(date);
}
function peList(r, k) {
  return Array.isArray(r) ? r : (r && r[k]) || [];
}
/* ── words: the server's sentence, its one fix button, and the calm line for "not migrated yet" ── */
function peFix(msg, code) {
  if (code === 'PERIOD_RETURN_OPEN') return { label: txf('Open {name}', { name: peReturnName() }), tab: 'gstclose' }; /* ACC-204: the year close waits for every BAS period — branch on the code, never the prose */
  if (/locked|closed for good/i.test(msg)) return { label: tx('Open Month lock'), tab: 'lock' };
  return null;
}
function peWhy(e, fallback) {
  if (e && e.status === 403) CBMay.refused(e); /* the map and the server disagree: ask again */ if (e && e.status === 503) return { text: tx('Starts after an update'), calm: true, fix: null };
  const text = bkWhy(e, fallback || tx('Could not be saved'));
  return { text, calm: false, fix: peFix(text, e && e.data && e.data.code) }; /* the answer's own body rides on e.data (core.js _fail) */
}
/** shows a failed read or write in the slot `id`, in the server words (or the fallback) */
function peBad(id, e, fallback) {
  const el = peEl(id);
  if (!el) return;
  const words = typeof e === 'string' ? { text: e, calm: false, fix: null } : peWhy(e, fallback);
  el.innerHTML =
    '<div class="pe-' + (words.calm ? 'calm' : 'bad') + '" data-testid="pe-refused" role="alert"><span>' + (words.calm ? '⏳ ' : '⚠ ') +
    esc(words.text) + '</span>' +
    (words.fix ? '<button data-cbsid="BKS016-B01" type="button" class="pe-fix" data-testid="pe-fix" onclick="show(\'' + words.fix.tab + '\')">' + esc(words.fix.label) + '</button>' : '') +
    '</div>';
}
function peOk(id, html) {
  const el = peEl(id);
  if (el) el.innerHTML = '<div class="pe-ok" data-testid="pe-ok" role="status">✓ ' + html + '</div>';
}
function peNote(tid, text) {
  return '<div class="pe-note" data-testid="' + tid + '">' + esc(tx(text)) + '</div>';
}
const peNoOwner = (what) => peNote('pe-readonly', what);
const peField = (id, label, inner) => '<label class="pe-f"><span>' + esc(tx(label)) + '</span>' + inner + '</label>';
/** one text input of a Period-end form: its id, value, placeholder, type and any extra attributes */
const peInput = (id, val, ph, type, extra) =>
  '<input data-cbsid="BKS016-I01" class="inp" id="' + id + '" data-testid="' + id + '"' + (type ? ' type="' + type + '"' : ' inputmode="text"') +
  (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' value="' + esc(val || '') + '"' + (extra || '') + '>';
const peAmt = (id, text, hint) => bkMoneyInput({ id: id, text: text || '', ph: hint == null ? undefined : hint }); /* the one money input (cap-books bkMoneyInput) */
const peSelTitle = (opts, chosen) => (opts.filter((item) => String(item[0]) === String(chosen))[0] || [])[1]; /* AW-16 (walk 3 Dec, BAS period cut at 75%): the chosen option whole on hover */
const peSel = (id, opts, chosen, extra) =>
  '<select data-cbsid="BKS016-S01" class="inp" id="' + id + '" data-testid="' +
  id +
  '"' +
  (peSelTitle(opts, chosen) ? ' title="' + esc(tx(peSelTitle(opts, chosen))) + '"' : '') +
  (extra || '') +
  '>' +
  opts
    .map((item) => '<option value="' + esc(item[0]) + '"' + (String(item[0]) === String(chosen) ? ' selected' : '') + '>' + esc(tx(item[1])) + '</option>')
    .join('') +
  '</select>';
/** the ways to pay the books take (cash, bank, card) plus UPI only where the shop's pack carries it (payHasUpi: the country pack, never a hard-coded list; F-33) */
const peModeList = () => [['cash', 'Cash'], ['bank', 'Bank']].concat(payHasUpi() ? [['upi', 'UPI']] : [], [['card', 'Card']]);
const peBtn = (tid, label, fn, cls, mayKey) => /* mayKey: the server's action ('POST /assets'), live / greyed with its sentence / not drawn by CBMay; '-' = calls nothing */
  CBMay.button(mayKey, '<button data-cbsid="BKS016-B02" type="button" class="' + (cls || 'supact-pri') + '" data-testid="' + tid + '" onclick="' + fn + '">' + esc(tx(label)) + '</button>');
/** a minor amount as the text of an amount field (the field is parsed back with bkToMinor — the same digits) */
function peText(minor) {
  return bkMinorText(minor);
}
const peMoney = (minor, c) =>
  bkMoney(minor, c); /* c: the answer's currency (BAS1: an AU return is in AUD, an AE one in AED) — the India pages pass none, as before */
const peHeads = ['cgst', 'sgst', 'igst', 'cess'];
/* ═══ 2 · ASSETS & DEPRECIATION ═════════════════════════════════════════════════════════════════════════════════════════
   GET /assets → the register; POST /assets (by hand); POST /assets/:id/dispose; POST /depreciation/run { fy } → one entry, and the basis it used.
   The classes are the pack's — the same six keys in IN · AU · AE (the server refuses another and names them). */
const PE_CLASSES = [
  ['buildings', 'Buildings'],
  ['plant', 'Plant & machinery'],
  ['furniture', 'Furniture'],
  ['vehicles', 'Vehicles'],
  ['office', 'Office equipment'],
  ['computers', 'Computers']
];
const PE_CLASS_WORD = PE_CLASSES.reduce((total, item) => {
  total[item[0]] = item[1];
  return total;
}, {});
/* CX2 (A5): the basis CODE is the pack's (depreciation.entityBases); its short word is here until a pack carries a label (engines request queued) */
const PE_BASIS = { it_act_wdv: 'Income-tax WDV', schedule_ii: 'Schedule II', div40: 'Division 40', ias16: 'IAS 16' };
const PE_ENTITY = {
  proprietor: 'proprietor',
  partnership: 'partnership',
  llp: 'LLP',
  huf: 'HUF',
  trust: 'trust',
  company: 'company',
  sole_trader: 'sole trader',
  sole_establishment: 'sole establishment'
};
/** the asset register screen for the owner */
async function peAssetsView(body) {
  const refused = await CBMay.gate('assets', 'GET /assets', tx('Only the owner sees the asset register')); if (refused) {
    body.innerHTML = peNoOwner(refused);
    return;
  }
  body.innerHTML =
    '<div class="supacts pe-bar">' +
    peBtn('pa-add-open', '＋ Add an asset', 'peAssetForm()', undefined, 'POST /assets') +
    peBtn('pa-dep-open', 'Run depreciation', 'peDepForm()', '', 'POST /depreciation/run') +
    '</div>' +
    '<div id="pa_form" class="pe-slot"></div><div id="pa_out" class="pe-slot"></div><div id="bkl_assets" data-testid="assets-list"></div>';
  await peAssetsList();
}
/** the method and the rate in words, as the server gave them (the pack's, never worked out here): "Income-tax WDV · 40% a year · life 3 years" */
function peTerms(a) {
  const parts = [];
  const how = PE_BASIS[a.method] || (a.method ? String(a.method).replace(/_/g, ' ') : '');
  if (how) parts.push(tx(how));
  else if (a.needs_method) parts.push(tx('Choose a method'));
  if (a.rate_pct != null) parts.push(txf('{r}% a year', { r: a.rate_pct }));
  if (a.life_years != null) parts.push(txf('life {n} years', { n: a.life_years }));
  return parts.join(' · ');
}
/** load and paint the asset list */
async function peAssetsList() {
  const host = peEl('bkl_assets');
  if (!host) return;
  let r;
  try {
    r = await api('perAssets');
  } catch (e) {
    const refusal = peWhy(e, tx('Could not be read'));
    host.innerHTML = '<div class="' + (refusal.calm ? 'pe-calm' : 'pe-bad') + '" data-testid="pe-refused">' + (refusal.calm ? '⏳ ' : '') + esc(refusal.text) + '</div>'; return;
  }
  PE.assets = (r && r.assets) || [];
  const list = (r && r.net_block) || [];
  CBList.reset && CBList.reset('assets');
  CBList.mount(host, {
    key: 'assets',
    t: tx,
    rows: () => PE.assets,
    id: (a) => a.asset_id,
    rowTid: (a) => 'asset-' + a.asset_id,
    head: () => ({
      chips: [{ tid: 'pa-total', text: tx('Written-down value') + ' ' + peMoney(r.total_wdv_minor) }],
      notices: list
        .filter((item) => item.agrees === false)
        .map((item) => ({
          cls: 'bad',
          tid: 'pa-differs-' + item.asset_class,
          text: txf('{c}: the register and the Ledger differ', { c: tx(PE_CLASS_WORD[item.asset_class] || item.asset_class) })
        }))
    }),
    columns: [
      {
        key: 'name',
        label: tx('Asset'),
        prio: 1,
        sort: 'name',
        w: 240,
        html: true,
        cell: (a) =>
          esc(a.name) + (a.disposed_on ? ' <span class="optchip" data-testid="asset-sold-' + esc(a.asset_id) + '">' + esc(tx('Sold')) + '</span>' : '')
      },
      { key: 'class', label: tx('Kind'), prio: 4, sort: 'class', w: 170, html: true, cell: (a) => esc(tx(PE_CLASS_WORD[a.asset_class] || a.asset_class)) },
      { key: 'cost', label: tx('Cost'), prio: 3, sort: 'cost', num: true, w: 150, html: true, cell: (a) => esc(peMoney(a.cost_minor)) },
      { key: 'bought', label: tx('Bought'), prio: 5, sort: 'bought', w: 130, html: true, cell: (a) => esc(bkDate(a.purchased_on || a.put_to_use)) },
      { key: 'use', label: tx('Put to use'), prio: 6, sort: 'use', w: 130, html: true, cell: (a) => esc(bkDate(a.put_to_use)) },
      { key: 'how', label: tx('Method and rate'), prio: 4, w: 210, html: true, cell: (a) => esc(peTerms(a)) },
      { key: 'acc', label: tx('Depreciation so far'), prio: 5, sort: 'acc', num: true, w: 170, html: true, cell: (a) => esc(peMoney(a.accumulated_minor)) },
      { key: 'wdv', label: tx('Written-down value'), prio: 2, sort: 'wdv', num: true, w: 190, html: true, cell: (a) => esc(peMoney(a.wdv_minor)) }
    ],
    search: (a) => [a.name, a.asset_class, PE_CLASS_WORD[a.asset_class]].join(' '),
    sorts: [
      { key: 'name', label: tx('Name'), cmp: (a, b) => String(a.name).localeCompare(String(b.name)) },
      { key: 'cost', label: tx('Cost'), cmp: (a, b) => a.cost_minor - b.cost_minor },
      { key: 'wdv', label: tx('Written-down value'), cmp: (a, b) => a.wdv_minor - b.wdv_minor },
      { key: 'use', label: tx('Put to use'), cmp: (a, b) => String(a.put_to_use).localeCompare(String(b.put_to_use)) },
      { key: 'bought', label: tx('Bought'), cmp: (a, b) => String(a.purchased_on || a.put_to_use).localeCompare(String(b.purchased_on || b.put_to_use)) },
      { key: 'acc', label: tx('Depreciation so far'), cmp: (a, b) => a.accumulated_minor - b.accumulated_minor },
      { key: 'class', label: tx('Kind'), cmp: (a, b) => String(a.asset_class).localeCompare(String(b.asset_class)) }
    ],
    actions: [{ id: 'dispose', icon: '↗', label: 'Sold or scrapped', tid: 'pa-dispose', when: (a) => !a.disposed_on && CBMay.of('POST /assets/:id/dispose').ok /* a list row has no greyed state */, run: (a) => peSellForm(a.asset_id) },
      { id: 'missed', icon: '⏪', label: 'Post missed years', tid: 'pa-missed', when: (a) => !a.disposed_on && !a.needs_method && CBMay.of('POST /assets/:id/missed-years').ok, run: (a) => peMissedForm(a.asset_id) }],
    empty: { title: tx('No assets yet') }
  });
}
/** the add-asset form */
function peAssetForm() {
  PE.ref.asset = PE.ref.asset || bkRef();
  peEl('pa_form').innerHTML =
    '<div class="pe-card" data-testid="pa-form"><div class="pe-form">' +
    peField('pa_name', 'What is it?', peInput('pa_name', '', tx('e.g. Display fridge'))) +
    peField('pa_class', 'Kind', peSel('pa_class', PE_CLASSES, 'furniture')) +
    peField('pa_cost', 'Cost', peAmt('pa_cost')) +
    peField('pa_date', 'Bought on', peInput('pa_date', peYmd(new Date()), '', 'date')) +
    peField('pa_use', 'Put to use on (if later)', peInput('pa_use', '', '', 'date')) +
    peField('pa_how', 'Paid from', peSel('pa_how', peModeList(), 'bank')) +
    peField(
      'pa_prior',
      'Did you own it before the books began?',
      peSel(
        'pa_prior',
        [
          ['no', 'No, I bought it now'],
          ['yes', 'Yes, it is an existing asset']
        ],
        'no'
      )
    ) +
    peField('pa_acc', 'Depreciation so far (existing asset only)', peAmt('pa_acc')) +
    '<div class="pe-note" data-testid="pa-prior-note">' + esc(tx('An existing asset goes in here only. Do not enter the same asset again in Opening balances, or it is counted twice.')) + '</div>' +
    peField('pa_rate', 'Tax on the price, % (empty if none)', peInput('pa_rate', '', '', 'number')) +
    peField('pa_inc', 'Does the price include the tax?', peSel('pa_inc', [['no', 'No, tax is on top'], ['yes', 'Yes, tax is inside']], 'no')) +
    peField('pa_theirs', 'Supplier tax number (when there is tax)', peInput('pa_theirs', '')) +
    peField('pa_mine', 'Your tax number (when there is tax)', peInput('pa_mine', '')) +
    '</div><div class="supacts">' +
    peBtn('pa-save', 'Add asset', 'peAssetSave(this)', undefined, 'POST /assets') +
    peBtn('pa-cancel', 'Cancel', "peEl('pa_form').innerHTML=''", '', '-') +
    '</div><div id="pa_fout" class="pe-slot"></div></div>';
}
/** save a new asset from the form */
async function peAssetSave(btn) {
  const cost = bkMoneyMinor(peVal('pa_cost'));
  if (!peVal('pa_name') || isNaN(cost)) return peBad('pa_fout', tx('Name the asset and say what it cost.'));
  const body = { name: peVal('pa_name'), class: peVal('pa_class'), cost_minor: cost, date: peVal('pa_date'), how: peVal('pa_how'), client_ref: PE.ref.asset };
  if (peVal('pa_use')) body.put_to_use = peVal('pa_use');
  if (peVal('pa_prior') === 'yes') {
    /* an asset owned before the books began: one opening entry on the server — no bank, no tax */
    const accumulated = peVal('pa_acc') ? bkMoneyMinor(peVal('pa_acc')) : 0;
    if (isNaN(accumulated)) return peBad('pa_fout', tx('Depreciation so far must be an amount.'));
    Object.assign(body, { existing: true, accumulated_minor: accumulated }); delete body.how;
  } else if (peVal('pa_rate')) {
    /* tax on the price: the same bill the expense door sends, so the server claims the tax like any purchase (cost = the taxable part) */
    body.bill = {
      supplier_gstin: peVal('pa_theirs'),
      my_gstin: peVal('pa_mine'),
      price_includes_tax: peVal('pa_inc') === 'yes',
      lines: [{ name: peVal('pa_name'), qty: 1, unit_price: cost / Math.pow(10, bkDec()), gst_rate: Number(peVal('pa_rate')) }]
    };
    delete body.cost_minor;
  }
  if (!(await CBAction.ask(peAssetAsk(Object.assign({}, body, { cost_minor: cost }), peEl('pa_how'))))) return; /* C-F-12: a posting asks first, as Month lock and the debit note do; Cancel sends nothing */
  await bkOnce('pe-asset', btn, async () => {
    try {
      const reply = await api('perAssetAdd', { body });
      PE.ref.asset = null;
      peEl('pa_form').innerHTML = '';
      peOk('pa_out', esc(txf('Asset added · {no}', { no: (reply && reply.entry_no) || '' })));
      peAssetsList();
    } catch (e) {
      peBad('pa_fout', e);
    }
  });
}
/** the sell-asset form for one asset */
function peSellForm(id) {
  PE.ref['sell' + id] = PE.ref['sell' + id] || bkRef();
  const asset = (PE.assets || []).filter((x) => x.asset_id === id)[0] || {};
  peEl('pa_form').innerHTML =
    '<div class="pe-card" data-testid="pa-sell-form"><div class="pe-sub">' +
    esc(asset.name || '') +
    '</div><div class="pe-form">' +
    peField('pd_date', 'Sold or scrapped on', peInput('pd_date', peYmd(new Date()), '', 'date')) +
    peField('pd_get', 'What it fetched (empty if scrapped)', peAmt('pd_get', '', tx('Leave empty if scrapped'))) +
    peField('pd_into', 'Money came into', peSel('pd_into', peModeList(), 'bank')) +
    '</div><div class="supacts">' +
    peBtn('pd-save', 'Save', "peSellSave(this,'" + escJs(id) + "')", undefined, 'POST /assets/:id/dispose') +
    peBtn('pd-cancel', 'Cancel', "peEl('pa_form').innerHTML=''", '', '-') +
    '</div><div id="pd_out" class="pe-slot"></div></div>';
  peEl('pa_form').scrollIntoView && peEl('pa_form').scrollIntoView({ block: 'nearest' });
}
/** save the sale of one asset */
async function peSellSave(btn, id) {
  const body = { date: peVal('pd_date'), into: peVal('pd_into'), client_ref: PE.ref['sell' + id] };
  if (peVal('pd_get')) {
    const m = bkMoneyMinor(peVal('pd_get'));
    if (isNaN(m)) return peBad('pd_out', tx('What it fetched must be an amount.'));
    body.proceeds_minor = m;
  }
  await bkOnce('pe-sell-' + id, btn, async () => {
    try {
      const reply = await api('perAssetSell', { params: { id }, body });
      PE.ref['sell' + id] = null;
      peEl('pa_form').innerHTML = '';
      peOk('pa_out', esc(txf('Saved · {no}', { no: (reply && reply.entry_no) || '' })));
      peAssetsList();
    } catch (e) {
      peBad('pd_out', e);
    }
  });
}
/** the depreciation form for a fiscal year */
async function peDepForm() {
  let L;
  try {
    L = await bkPeriodsLoad();
  } catch (e) {
    return peBad('pa_out', e);
  }
  const years = L.years.slice(),
    prev = peLastYear(years);
  peEl('pa_form').innerHTML =
    '<div class="pe-card" data-testid="pdp-form"><div class="pe-form">' +
    peField(
      'pdp_fy',
      'Financial year',
      peSel(
        'pdp_fy',
        years.map((y) => [y, y]),
        prev,
        ' onchange="peDepLabel()"'
      )
    ) +
    peField('pdp_through', 'Up to (empty = the year end)', peInput('pdp_through', '', '', 'date')) +
    '</div><div class="supacts">' +
    peBtn('pdp-preview', 'See it first', 'peDepPreview()', '', 'GET /depreciation/schedule') +
    CBMay.button('POST /depreciation/run', '<button data-cbsid="BKS016-B03" type="button" class="supact-pri" id="pdp_run" data-testid="pdp-run" onclick="peDepRun(this)"></button>', false) +
    peBtn('pdp-cancel', 'Cancel', "peEl('pa_form').innerHTML=''", '', '-') +
    '</div><div id="pdp_out" class="pe-slot"></div></div>';
  peDepLabel();
}
function peDepLabel() {
  const node = peEl('pdp_run');
  if (node) node.textContent = txf('Run depreciation for {fy}', { fy: peVal('pdp_fy') });
}
/** one schedule row: the asset, its rate, the charge so far, what is due */
function peDepScheduleRow(asset, currency) {
  return (
    '<div class="pe-row"><span>' + esc(asset.name) + '</span><span class="mono">' + esc(asset.rate_pct == null ? '' : asset.rate_pct + '%') + '</span><span class="mono">' +
    esc(asset.needs_method ? tx('choose a method') : peMoney(asset.ytd_minor, currency)) + '</span><span class="mono">' + esc(asset.needs_method ? '' : peMoney(asset.due_minor, currency)) + '</span></div>'
  );
}
/** the schedule to a day, posting nothing: per asset its rate, the charge so far, what is already posted, what is due */
async function peDepPreview() {
  const fiscalYear = peVal('pdp_fy'),
    through = peVal('pdp_through');
  try {
    const schedule = (await api('perDepSchedule', { query: through ? { fy: fiscalYear, through } : { fy: fiscalYear } })) || {};
    const rows = (schedule.assets || []).map((asset) => peDepScheduleRow(asset, schedule.currency)).join('');
    peEl('pdp_out').innerHTML =
      '<div class="pe-basis" data-testid="pdp-preview-head">' + esc(txf('Depreciation of {fy} up to {d} — nothing is posted yet', { fy: fiscalYear, d: bkDate(schedule.through) })) + '</div>' + peDepMethodHtml(schedule) +
      '<div class="pe-rows" data-testid="pdp-preview">' + (rows || '<div class="pe-note">' + esc(tx('No asset in use yet')) + '</div>') + '</div>' +
      '<div class="pe-note" data-testid="pdp-preview-total">' + esc(txf('To post now: {m}', { m: peMoney(schedule.total_due_minor, schedule.currency) })) + '</div>';
  } catch (e) {
    peBad('pdp_out', e);
  }
}
/** the by-class rows of a depreciation run: class word, rate, amount */
function peDepClassRows(byClass) {
  return (
    '<div class="pe-rows" data-testid="pdp-classes">' +
    byClass
      .map(
        (item) =>
          '<div class="pe-row"><span>' + esc(tx(PE_CLASS_WORD[item.class] || item.class)) + '</span><span class="mono">' + esc(item.rate) +
          '%</span><span class="mono">' + esc(CBLocale.money(Number(item.amount), bkCur())) + '</span></div>'
      )
      .join('') +
    '</div>'
  );
}
/** what a depreciation run tells the owner: the basis used, the note, then posted / nothing / already run, then the classes */
function peDepRunHtml(answer, fiscalYear) {
  const basis = (PE_ENTITY[answer.entity_basis] || answer.entity_basis || '') + ': ' + tx(PE_BASIS[answer.basis_rule] || 'as set for this shop');
  let html = '<div class="pe-basis" data-testid="pdp-basis">' + esc(txf('Basis used — {b}', { b: basis })) + '</div>' + peDepMethodHtml(answer);
  if (answer.entity_note) html += '<div class="pe-warn" data-testid="pdp-note">⚠ ' + esc(answer.entity_note) + '</div>';
  if (answer.nothing_to_post) html += '<div class="pe-note" data-testid="pdp-nothing">' + esc(answer.why || tx('Nothing to depreciate')) + '</div>';
  else if (answer.duplicate)
    html += '<div class="pe-note" data-testid="pdp-dup">' + esc(txf('Already run for {fy} · {no}', { fy: fiscalYear, no: answer.entry_no || '' })) + '</div>';
  else html += '<div class="pe-ok" data-testid="pdp-done">✓ ' + esc(txf('Depreciation for {fy} saved · {no}', { fy: fiscalYear, no: answer.entry_no || '' })) + '</div>';
  if ((answer.by_class || []).length) html += peDepClassRows(answer.by_class);
  return html;
}
/** run depreciation for the chosen year and date */
async function peDepRun(btn) {
  const fiscalYear = peVal('pdp_fy'),
    through = peVal('pdp_through');
  await bkOnce('pe-dep', btn, async () => {
    try {
      const answer = (await api('perDepRun', { body: Object.assign({ fy: fiscalYear, client_ref: peRef('dep' + fiscalYear + (through || '')) }, through ? { through } : {}) })) || {};
      PE.ref['dep' + fiscalYear + (through || '')] = null;
      peEl('pdp_out').innerHTML = peDepRunHtml(answer, fiscalYear);
      peAssetsList();
    } catch (e) {
      peBad('pdp_out', e);
    }
  });
}

/* ═══ 4 · GST CLOSE & PAY ═══════════════════════════════════════════════════════════════════════════════════════════════
   POST /gst/close { fy, period } → { utilised: [{ from, against, amount_minor }], payable_minor{cgst_minor…}, rcm_minor?, cash_minor?, carried_minor, pay_total_minor, entry_no }
   POST /gst/pay { fy, period, amounts, rcm, bank, challan_no } — a slip of the finger is caught by the server against what is owed. */
async function peGstView(body) {
  /* ACC-229: the server decides who READS the return (the owner or the shop's auditor; any other login is refused in words, shown below). Closing and paying stay the owner's:
     a reader who is not the owner sees the return and the sentence, never the Close card or the close form. */
  /* BAS1: the shop's OWN return first — an AU shop sees its BAS, an AE shop its VAT return (the pack's words). India (422 RETURN_FROM_RAIL), or a server
     without the route yet, keeps the GST close & pay below as the whole page. */
  await CBMay.read('bas'); let ret = null;
  try {
    const recalled = peRetRecall();
    PE_RET.q = Object.assign({}, recalled, { stagger: null, emirate: null }); /* ACC-410: the VAT period and the Emirate are the SHOP's setup answers (the server reads them for any seat); this device sends no guess of its own */
    /* P2-4: no day is sent - the server's ONE default opens on the earliest period that needs action (overdue or unlodged), never on the part quarter in progress */
    ret = await peReturnLoad();
    if (ret && ret.needs === 'stagger' && (recalled.stagger || recalled.emirate)) ret = await peSetupKeep(ret, recalled.stagger, recalled.emirate); /* a pick this device alone held moves into the shop's setup once */
  } catch (e) {
    body.innerHTML = '<div class="pe-bad">' + bkErr(e) + '</div>';
    return;
  }
  if (ret) {
    peReturnWord(ret);
    body.innerHTML = '<div id="pr_host" data-testid="pr-host"></div>';
    peReturnPaint(ret);
    return;
  }
  if (!CBMay.of('POST /gst/close').show) {
    body.innerHTML = (PE_RET.why ? '<div class="pe-note" data-testid="pg-rail-why">' + esc(tx(PE_RET.why)) + '</div>' : '') + peNoOwner(peOwnerOnlyCloses());
    return;
  }
  let L;
  try {
    L = await bkPeriodsLoad();
  } catch (e) {
    body.innerHTML = '<div class="pe-bad">' + bkErr(e) + '</div>';
    return;
  }
  /* last month, in the shop's year (WX-R2R: the server's period row, else its year start — never an April of this file's own) */
  const last = peMonthEnd(1),
    lp = bkPeriodOfDay(last, L),
    lastP = lp.p,
    lastFy = lp.fy;
  const years = L.years.slice();
  if (years.indexOf(lastFy) < 0) years.push(lastFy);
  years.sort().reverse();
  body.innerHTML =
    (PE_RET.why ? '<div class="pe-note" data-testid="pg-rail-why">' + esc(tx(PE_RET.why)) + '</div>' : '') +
    '<div class="pe-card" data-testid="pg-form"><div class="pe-form">' +
    peField('pg_fy', 'Financial year', peSel('pg_fy', years.map((y) => [y, y]), lastFy)) +
    peField('pg_p', 'Month', peSel('pg_p', bkMonths().map((item, index) => [String(index + 1), item]), String(lastP))) +
    '</div><div class="supacts">' +
    peBtn('pg-close', 'Close the month', 'peGstClose(this)', undefined, 'POST /gst/close') +
    '</div><div id="pg_out" class="pe-slot"></div></div><div id="pg_res"></div>';
}
/** the heads this close answered — the pack's (the server's `heads`); an older server answered India alone, so its four heads stand in */
const peGstHeadsOf = (answer) => (answer && Array.isArray(answer.heads) && answer.heads.length ? answer.heads : peHeads);
const peGstRcmHeadsOf = (answer) => Object.keys((answer && answer.rcm_minor) || {});
const peHeadWord = (headKey) => esc(String(headKey).toUpperCase());
const peGstRow = (testId, label, minor) =>
  '<div class="pe-row" data-testid="' + testId + '"><span>' + label + '</span><span class="mono">' + esc(peMoney(minor)) + '</span></div>';
/** the first half of the set-off card: the credit used, and reverse charge paid in cash where the server named it */
function peGstUsedHTML(answer) {
  const used = answer.utilised || [],
    rcmHeads = peGstRcmHeadsOf(answer);
  let html = '<div class="pe-sub">' + esc(tx('Credit used')) + '</div>';
  html += used.length
    ? '<div class="pe-rows">' +
      used.map((item, index) => peGstRow('pg-used-' + index, peHeadWord(item.from) + ' → ' + peHeadWord(item.against), item.amount_minor)).join('') +
      '</div>'
    : '<div class="pe-note" data-testid="pg-nouse">' + esc(tx('No credit was used')) + '</div>';
  if (rcmHeads.length)
    html +=
      '<div class="pe-sub">' +
      esc(tx('Reverse charge — paid in cash')) +
      '</div><div class="pe-rows">' +
      rcmHeads
        .filter((headKey) => answer.rcm_minor[headKey])
        .map((headKey) => peGstRow('pg-rcm-' + headKey, peHeadWord(headKey), answer.rcm_minor[headKey]))
        .join('') +
      '</div>';
  return html;
}
/** the second half: what is payable per head, what is carried (the pack's word), the total — every head the server named, nothing summed here */
function peGstPayableHTML(answer) {
  const heads = peGstHeadsOf(answer);
  let html =
    '<div class="pe-sub">' +
    esc(answer.form ? txf('To pay · {form}', { form: answer.form }) : tx('To pay by challan')) +
    '</div><div class="pe-rows">' +
    heads
      .filter((headKey) => (answer.payable_minor || {})[headKey + '_minor'])
      .map((headKey) => peGstRow('pg-pay-' + headKey, peHeadWord(headKey), answer.payable_minor[headKey + '_minor']))
      .join('') +
    '</div>';
  const carried = heads.filter((headKey) => (answer.carried_minor || {})[headKey + '_minor']);
  if (carried.length && answer.carried_word)
    html +=
      '<div class="pe-sub" data-testid="pg-carried-word">' +
      esc(answer.carried_word) +
      '</div><div class="pe-rows">' +
      carried.map((headKey) => peGstRow('pg-carried-' + headKey, peHeadWord(headKey), answer.carried_minor[headKey + '_minor'])).join('') +
      '</div>';
  html +=
    '<div class="pe-total" data-testid="pg-total"><span>' +
    esc(tx('Payable')) +
    '</span><span class="mono">' +
    esc(peMoney(answer.pay_total_minor)) +
    '</span></div>';
  return html;
}
/** ACC-336: the amounts a pay form may ask for, per head — still_to_pay_minor (after the payments named for the period) when the server sends it, else the set-off's payable_minor (an older server) */
function peGstStillMinor(answer) {
  return answer.still_to_pay_minor || answer.payable_minor || {};
}
/** ACC-336: the total still to pay: still_to_pay_total_minor when sent (reverse charge included), else pay_total_minor */
function peGstStillTotal(answer) {
  return typeof answer.still_to_pay_total_minor === 'number' ? answer.still_to_pay_total_minor : answer.pay_total_minor || 0;
}
/** ACC-336 / MSC-003: the reverse-charge amount still to pay per head. The server's own still_to_pay_rcm_minor when it sends the key (a month with no reverse charge sends { head: 0 }: a known nothing). An older server sends no key: what is left of still_to_pay_total_minor after the forward heads is handed out head by head, never more than the head owes. */
function peGstRcmStill(answer) {
  if (answer.still_to_pay_rcm_minor && typeof answer.still_to_pay_rcm_minor === 'object') return answer.still_to_pay_rcm_minor;
  const owed = answer.rcm_minor || {}, still = {};
  if (typeof answer.still_to_pay_total_minor !== 'number') return owed;
  const forward = peGstStillMinor(answer);
  let left = answer.still_to_pay_total_minor - peGstHeadsOf(answer).reduce((sum, item) => sum + (forward[item + '_minor'] || 0), 0);
  Object.keys(owed).forEach((item) => {
    still[item] = Math.max(0, Math.min(owed[item] || 0, left));
    left -= still[item];
  });
  return still;
}
/** the close's answer painted: credit used · reverse charge where owed · what is payable per head · what is carried (the pack's word) */
function peGstSetOff(answer) {
  return '<div class="pe-card" data-testid="pg-setoff">' + peGstUsedHTML(answer) + peGstPayableHTML(answer) + '</div>';
}
/** one painter for a close's answer wherever it was asked from (the month form · the return): the note on top, the set-off, the pay form when something is payable */
function peGstPaintClose(answer, resId, outId) {
  let html = peGstSetOff(answer);
  if (answer.duplicate)
    html = '<div class="pe-note" data-testid="pg-dup">' + esc(txf('Already closed · {no}', { no: answer.entry_no || '' })) + '</div>' + html;
  else if (answer.nothing_to_set_off)
    html =
      '<div class="pe-note" data-testid="pg-nothing">' +
      esc(answer.form ? tx('Nothing to set off this period') : tx('Nothing to set off this month')) +
      '</div>' +
      html;
  else
    html =
      '<div class="pe-ok" data-testid="pg-closed">✓ ' +
      esc(txf(answer.form ? 'Period closed · {no}' : 'Month closed · {no}', { no: answer.entry_no || '' })) +
      '</div>' +
      html;
  if (peGstStillTotal(answer) > 0) html += peGstPayForm(answer);
  peEl(resId).innerHTML = html;
  peEl(outId).innerHTML = '';
}
/** close a GST period for the chosen year and period */
async function peGstClose(btn) {
  const fiscalYear = peVal('pg_fy'),
    period = Number(peVal('pg_p'));
  await bkOnce('pe-gst-close', btn, async () => {
    try {
      const r = (await api('perGstClose', { body: { fy: fiscalYear, period, client_ref: 'gstclose-' + fiscalYear + '-' + period } })) || {};
      PE.gst = Object.assign({ fy: fiscalYear, period }, r);
      peGstPaintClose(r, 'pg_res', 'pg_out');
    } catch (e) {
      peBad('pg_out', e);
      peEl('pg_res').innerHTML = '';
    }
  });
}
/** the picks the return was read with (frequency · stagger), handed to the close and the payment exactly as GET /returns took them — the server resolves the period from them */
const peRetPicks = (returnRead) => {
  const asked = (returnRead && returnRead.asked) || {},
    picks = {};
  if (asked.frequency) picks.frequency = asked.frequency;
  if (asked.stagger != null && asked.stagger !== '') picks.stagger = asked.stagger;
  return picks;
};
/** W2-BOOKS: the RETURN's period closed from the return screen (AU BAS · AE VAT201) — the server's own period id; a refusal (PERIOD_NOT_ENDED · RCM_NETTING_NOT_BUILT) is its sentence in the slot */
async function peGstCloseReturn(btn) {
  const returnRead = PE_RET.r,
    period = returnRead && returnRead.period;
  if (!period) return;
  const picks = peRetPicks(returnRead);
  await bkOnce('pe-gst-close', btn, async () => {
    try {
      const answer = (await api('perGstClose', { body: Object.assign({ period: period.period, client_ref: 'gstclose-' + period.period }, picks) })) || {};
      if (answer.needs_confirm) { peGstPaintSweep(answer, period, picks); return; } /* BAS-CLOSE-SWEEP-1: earlier open periods close first, each with its own figure; the person confirms */
      PE.gst = Object.assign({ period: period.period, picks }, answer);
      peGstPaintClose(answer, 'pr_close_res', 'pr_close_out');
    } catch (e) {
      peBad('pr_close_out', e);
      peEl('pr_close_res').innerHTML = '';
    }
  });
}
/** BAS-CLOSE-SWEEP-1: the earlier open periods, oldest first, each with its own amount (the server's, from the close's own figures), and one button to close them all */
function peGstPaintSweep(answer, period, picks) {
  const rows = (answer.periods || []).map((item) => ['<li>', esc(item.label), ' · ', esc(peMoney(item.amount_minor, PE_RET.r && PE_RET.r.currency)), '</li>'].join('')).join('');
  peEl('pr_close_out').innerHTML = '<div class="pe-note" data-testid="pr-sweep">' + esc(tx('Earlier periods are still open. They close first, oldest first.')) + '</div><ul>' + rows + '</ul>' + peBtn('pr-sweep-confirm', 'Close them all', 'peGstSweepConfirm(this)');
  PE.sweep = { period: period.period, picks };
}
async function peGstSweepConfirm(btn) {
  const s = PE.sweep || {};
  await bkOnce('pe-gst-sweep', btn, async () => {
    try {
      const answer = (await api('perGstClose', { body: Object.assign({ period: s.period, sweep: true, through: s.period, client_ref: 'gstclose-' + s.period }, s.picks) })) || {};
      PE.gst = Object.assign({ period: s.period, picks: s.picks }, answer);
      peGstPaintClose(answer, 'pr_close_res', 'pr_close_out');
    } catch (e) { peBad('pr_close_out', e); }
  });
}
/** the payment form: paid from · the pack's reference (its label and hint come from the server — never "challan" typed for another country) · an amount per head the close left payable */
function peGstPayForm(closeAnswer) {
  const toPay = peGstStillMinor(closeAnswer), /* ACC-336: what is STILL to pay after the payments named for the period; an older server sends only payable_minor */
    heads = peGstHeadsOf(closeAnswer).filter((item) => toPay[item + '_minor']),
    rcmStill = peGstRcmStill(closeAnswer), /* ACC-336: reverse charge still owed after the payments named for the period */
    list = peGstRcmHeadsOf(closeAnswer).filter((item) => rcmStill[item]);
  const label = closeAnswer.ref_label || 'Challan number',
    hint = closeAnswer.ref_hint || tx('The CPIN on the challan'); /* no ref words: an older server, which answered India alone */
  return (
    '<div class="pe-card" data-testid="pg-pay-form"><div class="pe-form">' +
    peField('pgp_bank', 'Paid from', peSel('pgp_bank', peModeList(), 'bank')) +
    peField('pgp_ch', label, peInput('pgp_ch', '', hint)) +
    heads.map((item) => peField('pgp_' + item, item.toUpperCase(), peAmt('pgp_' + item, peText(toPay[item + '_minor'])))).join('') +
    list.map((item) => peField('pgr_' + item, item.toUpperCase() + ' · ' + tx('reverse charge'), peAmt('pgr_' + item, peText(rcmStill[item])))).join('') +
    '</div><div class="supacts">' +
    peBtn('pg-pay', 'Pay', 'peGstPay(this)', undefined, 'POST /gst/pay') +
    '</div><div id="pgp_out" class="pe-slot"></div></div>'
  );
}
/** the payment posted: the heads the close named, the pack's reference; a month close (IN) sends fy · period · challan_no, a return close sends the period id · payment_ref · the picks */
async function peGstPay(btn) {
  const g = PE.gst || {},
    amounts = {},
    rcm = {};
  const read = (id, into, key) => {
    const e = peEl(id);
    if (!e) return true;
    const m = bkMoneyMinor(e.value);
    if (isNaN(m)) return false;
    into[key + '_minor'] = m;
    return true;
  };
  for (const k of peGstHeadsOf(g)) if (!read('pgp_' + k, amounts, k)) return peBad('pgp_out', tx('Each amount must be a number.'));
  for (const k of peGstRcmHeadsOf(g)) if (!read('pgr_' + k, rcm, k)) return peBad('pgp_out', tx('Each amount must be a number.'));
  const ref = peVal('pgp_ch');
  if (!ref) return peBad('pgp_out', g.ref_label ? txf('Give the {what}.', { what: g.ref_label.toLowerCase() }) : tx('Give the challan number (the CPIN).'));
  const body = Object.assign(g.form ? Object.assign({ period: g.period, payment_ref: ref }, g.picks || {}) : { fy: g.fy, period: g.period, challan_no: ref }, {
    amounts,
    bank: peVal('pgp_bank')
  });
  if (Object.keys(rcm).length) body.rcm = rcm;
  await bkOnce('pe-gst-pay', btn, async () => {
    try {
      const r = (await api('perGstPay', { body })) || {};
      peOk('pgp_out', esc(txf('Paid · {no}', { no: r.entry_no || '' })));
    } catch (e) {
      peBad('pgp_out', e);
    }
  });
}

/* ═══ 4a · THE SHOP'S OWN RETURN (BAS1, 2026-10-12) — BAS (AU) · VAT return (AE), prepared from the books, never lodged ═══════════════════════════════
   GET /returns?period&frequency&simpler&stagger&emirate → { currency, pack, form, name, short, authority, portal, prepared, asked, periods: [{ period, label, start, end, due, ended, state?, closed? }],
     period, boxes: [{ code, label, amount_minor, tax_minor, roles, accounts: [{ code, name }], note }], payable_minor, refund_minor, net_minor, notes, cite, emirates?, staggers?, needs?, why? }
   ⭐ THE PAGE COMPUTES NOTHING: every figure is the server's READ of the posted ledgers (engines gst-returns.returnFor → the pack's bas / vat201). The list IS CBList (rule 5);
   a box row opens the Ledgers page on the ledgers it counts, for the period; "Copy figures" puts the boxes on the clipboard as one block for the ATO / FTA portal.
   The FTA stagger and the Emirate are never guessed: until the owner picks the stagger the server says so (`needs`) and no box is drawn; the picks are remembered on this device. */
var PE_RET = { r: null, q: {}, api: null, block: '', why: '' };
const peRetKey = () => 'cb_ret_' + ((typeof SESSION !== 'undefined' && SESSION && (SESSION.entityId || SESSION.bridgeId)) || 'shop');
/** keeps this device's BAS picks (How often, Labels) for the owner only; a client's return never keeps them */
function peRetRemember() {
  if (!peOwner()) return; /* ONEP-1: no device picks are kept for a client's return */
  try {
    localStorage.setItem(
      peRetKey(),
      JSON.stringify({
        frequency: PE_RET.q.frequency || null,
        simpler: PE_RET.q.simpler || null
      })
    );
  } catch (failure) { cbQuiet('peRetRecall.store', failure); }
}
/** read this device's remembered return picks (owner only) */
function peRetRecall() {
  if (!peOwner()) return {}; /* ONEP-1: a seat reads the shop's own return, not this device's picks */
  try {
    const parsed = JSON.parse(localStorage.getItem(peRetKey()) || 'null') || {};
    Object.keys(parsed).forEach((item) => {
      if (parsed[item] == null) delete parsed[item];
    });
    return parsed;
  } catch (_) {
    cbQuiet('peRetRecall.read', _);
    return {};
  }
}
const peRetDash = () => '<span style="color:var(--grey)">—</span>';
/** what the shop calls its return — BAS, VAT return — before the server has answered (the pack's word), else the neutral "Tax close" */
const peReturnName = () => PE_RET.word || (typeof packWord === 'function' && packWord('returnName')) || tx('Tax close');
/** the return for the current picks; null when this shop's return is not read from the ledgers (India: 422 RETURN_FROM_RAIL) or the server predates the route (404) */
async function peReturnLoad(retried) {
  const query = {};
  ['period', 'on', 'frequency', 'simpler', 'stagger', 'emirate'].forEach((item) => {
    if (PE_RET.q[item] != null && PE_RET.q[item] !== '') query[item] = String(PE_RET.q[item]);
  });
  /* TOUR-FIX1: the server ANSWERS a shop whose return is not read from the ledgers — 200 { form: null, code: RETURN_FROM_RAIL, why } — and the
     page says `why` above its GST close (the 422 is still read for a server from before) */
  PE_RET.why = '';
  try {
    const reply = await api('perReturn', { query });
    if (reply && (reply.form || reply.needs === 'registration')) return reply; /* G1 NW-15: the no-return answer has no form; the server's flag decides, never the page */
    PE_RET.why = (reply && reply.code === 'RETURN_FROM_RAIL' && reply.why) || '';
    return null;
  } catch (failure) {
    if (failure && (failure.status === 404 || (failure.status === 422 && failure.data && failure.data.code === 'RETURN_FROM_RAIL'))) return null;
    if (!retried && peReturnForget(failure)) return peReturnLoad(true); /* an unknown remembered period: one more read without it */
    throw failure;
  }
}
/** the menu and the title say what the pack calls it — BAS, VAT return, GST return — instead of the neutral "Tax close & pay" */
function peReturnWord(answer) {
  const word = answer.short || answer.form; if (!word) return; /* an answer with no return of its own (India, not registered) keeps the neutral menu word */
  PE_RET.word = word; /* accounts.html taxCloseWord() reads it, so its repaint keeps BAS */
  if (typeof MENU_VIEWS !== 'undefined' && Array.isArray(MENU_VIEWS)) {
    const menuItem = MENU_VIEWS.find((entry) => entry[0] === 'gstclose');
    if (menuItem && menuItem[1] !== word) {
      menuItem[1] = word;
      if (typeof navPaint === 'function') navPaint('gstclose');
    }
  }
  const node = document.getElementById('title');
  if (node && typeof BK !== 'undefined' && BK.tab === 'gstclose') node.textContent = word;
}
/** the picks that change the list of periods itself (monthly or quarterly, the tax-year stagger); every other pick keeps the period the person chose */
const PE_RET_PERIOD_RESETS = ['frequency', 'stagger'];
/** a pick changed (period · frequency · labels · stagger · Emirate): ask again, repaint; the server's refusal is one sentence in the slot */
async function peReturnPick(k, v) {
  if ((k === 'stagger' || k === 'emirate' ? await peSetupKeep(PE_RET.r, k === 'stagger' ? v : '', k === 'emirate' ? v : '') : null) === null) PE_RET.q[k] = v; /* a pick for the shop's setup is kept there (peSetupKeep); only a refused save stays this view's own pick */
  if (k !== 'period') {
    if (PE_RET_PERIOD_RESETS.indexOf(k) >= 0) delete PE_RET.q.period; /* NOPR9 R5#8: only a pick that changes WHICH periods exist drops the chosen one; the Labels (Simpler / Full) and the Emirate keep it */
    peRetRemember();
  }
  const host = peEl('pr_host');
  if (!host) return;
  try {
    const returnAnswer = await peReturnLoad();
    if (returnAnswer) peReturnPaint(returnAnswer);
  } catch (e) {
    peBad('pr_out', e, tx('Could not be read'));
  }
}
/** the Period picker: the latest first, the one to prepare now on top; nothing when the server sent no period */
function peReturnPeriodField(returnAnswer) {
  const period = returnAnswer.period,
    periods = (returnAnswer.periods || []).slice().reverse();
  return (
    (periods.length
      ? peField(
          'pr_p',
          'Period',
          (typeof cbPickWrap === 'function' ? cbPickWrap : (field) => field)(peSel(
            'pr_p',
            periods.map((item) => [item.period, (peNarrow() ? item.label.replace(/\s*\([^)]*\)/, '') : item.label) + ' · ' + tx('due') + ' ' + bkDate(item.due) + (item.ended ? (item.overdue ? ' · ' + tx('overdue') : '') : ' · ' + tx('open')) + peRetStateWord(item.state)]), /* YE-F-07: an ended, unclosed period past its due day says so */
            period ? period.period : '',
            ' onchange="peReturnPick(\'period\', this.value)"'
          ), 'pr_p', { earlier: 'BKS016-B15', later: 'BKS016-B16' }, true)
        ).replace('<label class="pe-f">', '<label class="pe-f" style="grid-column:1/-1">') /* ACC-357: the period has the whole row, so its due date shows whole */
      : '')
  );
}
/** the BAS pickers: How often and the Labels (Simpler or Full) */
function peReturnBasFields(returnAnswer) {
  const asked = returnAnswer.asked || {};
  return (
    peField(
      'pr_f',
      'How often',
      peSel(
        'pr_f',
        [
          ['quarterly', 'Quarterly'],
          ['monthly', 'Monthly']
        ],
        asked.frequency || 'quarterly',
        ' onchange="peReturnPick(\'frequency\', this.value)"'
      )
    ) +
    peField(
      'pr_s',
      'Labels',
      peSel(
        'pr_s',
        [
          ['1', txf('Simpler {name}', { name: peReturnName() })],
          ['0', txf('Full {name}', { name: peReturnName() })]
        ],
        asked.simpler === false ? '0' : '1',
        ' onchange="peReturnPick(\'simpler\', this.value)"'
      )
    )
  );
}
/** the VAT pickers: the tax period (stagger) and, once the return is not waiting on a setup, the emirate */
function peReturnAeFields(returnAnswer) {
  const asked = returnAnswer.asked || {},
    stg = returnAnswer.staggers || {};
  const staggerOpts = [['', '—']].concat(
    Object.keys(stg).map((item) => [
      item, /* the pack's stagger key, as the shop's setup holds it */
      stg[item].monthly ? tx('Monthly') : txf('Stagger {n} · ends {m}', { n: item, m: stg[item].tax_year_end })
    ])
  );
  return (
    peField(
      'pr_st',
      'Tax period',
      peSel('pr_st', staggerOpts, asked.stagger == null ? '' : String(asked.stagger), ' onchange="peReturnPick(\'stagger\', this.value)"')
    ) +
    (!returnAnswer.needs
      ? peField(
          'pr_em',
          'Emirate',
          peSel('pr_em', [['', '—']].concat((returnAnswer.emirates || []).map((e) => [e, e])), asked.emirate || '', ' onchange="peReturnPick(\'emirate\', this.value)"')
        )
      : '')
  );
}
/** the pickers of the shop's own return, as the opening of its card; the choices are the server's */
function peReturnPickers(returnAnswer) {
  const picks = returnAnswer.form === 'VAT201' ? peReturnAeFields(returnAnswer) : returnAnswer.period_choices ? peReturnCadenceFields(returnAnswer) : peReturnBasFields(returnAnswer); /* W-51: a pack that names its period choices (NZ) is asked those, never the BAS pair */
  return '<div class="pe-card" data-testid="pr-card"><div class="pe-form">' + peReturnPeriodField(returnAnswer) + picks + '</div>';
}
/** paints the return card for the chosen period: the pickers, the figures, the close card, and the boxes list (or the registration / needs sentence) */
function peReturnPaint(r) {
  const host = peEl('pr_host');
  if (!host) return;
  PE_RET.r = r;
  const currency = r.currency;
  /* GREY-AU (U-F-09): the server says this shop is not registered for the tax (needs 'registration' + its sentence): no pickers, no boxes, the Close greyed with that sentence */
  if (r.needs === 'registration') {
    host.innerHTML =
      '<div class="pe-card" data-testid="pr-card"><div class="pe-note" data-testid="pr-needs">' + esc(tx(r.why || '')) + '</div>' +
      '<div class="supacts"><button data-cbsid="BKS016-B05" type="button" class="supact-pri" data-testid="pr-close" disabled style="opacity:.55;cursor:not-allowed" title="' + esc(tx(r.why || '')) + '">' + esc(tx('Close')) + '</button></div></div>';
    return;
  }
  let html = peReturnPickers(r);
  if (r.needs) {
    host.innerHTML = html + '<div class="pe-note" data-testid="pr-needs">' + esc(r.why || '') + '</div></div>';
    return;
  }
  html +=
    '<div class="supacts">' +
    peBtn('pr-copy', 'Copy figures', 'peReturnCopy(this)', undefined, '-') +
    peBtn('pr-print', 'Print', 'peReturnPrint()', undefined, '-') +
    '</div><div id="pr_out" class="pe-slot"></div>' +
    '<div class="pe-total" data-testid="pr-total" style="justify-content:flex-start"><span>' +
    esc(r.net_minor < 0 ? tx('Refund due') : tx('To pay')) +
    '</span><span class="mono">' +
    esc(peMoney(Math.abs(r.net_minor || 0), currency)) +
    '</span>' +
    peReturnRisk(r) +
    '</div>' +
    peReturnWaitingBand(r) + peReturnClaimBand(r) +
    peReturnNeedBand(r) +
    '<div class="pe-note" data-testid="pr-prepared">' +
    esc(peReturnStage(r).lodge ? peReturnStage(r).word + ' — ' + txf('lodge it in the {who} portal ({portal})', { who: r.authority, portal: r.portal }) : peReturnStage(r).word) + /* a part period (stage.code 'part') carries lodge:false: "So far, to <day>", never "lodge it" */
    '</div>' + peReturnBasisHtml(r) +
    '</div><div id="pr_list" data-testid="pr-list"></div>';
  if ((r.notes || []).length)
    html +=
      '<details class="pe-card pe-fold" data-testid="pr-basis"><summary class="pe-sub">' +
      esc(tx('How it was read')) +
      '</summary>' +
      r.notes.map((item, index) => '<div class="pe-note" data-testid="pr-note-' + index + '">' + esc(item) + '</div>').join('') +
      '</details>';
  host.innerHTML = '<div id="bk_attn_bas"></div>' + html + peReturnCloseSection(r);
  if (typeof CBAttention !== 'undefined' && r.period) CBAttention.mount(document.getElementById('bk_attn_bas'), { from: r.period.start, to: r.period.end }); /* W15-102: the same strip, the return's days */
  peReturnList(r);
}
/** W15-91: the credit claimed with no tax invoice — the server carried it (the Day book's own flag over this period); the words are CBEvidence's, "See them" opens the Day book on the same days, Evidence = No tax invoice. The return's figures and the lodging are not touched. */
function peReturnClaim(r) {
  return typeof CBEvidence !== 'undefined' && CBEvidence.claimWarning ? CBEvidence.claimWarning(r.unsupported_input, (minor) => peMoney(minor, r.currency), r.short || r.form) : null; /* api #1460: the figure is the server's claim on the purchases without a tax invoice (netted by their own returns); it can exceed the box, so the sentence names none */
}
const peReturnWaitingBand = (r) => (r.credit_waiting && r.credit_waiting.tax_minor > 0 ? '<div class="ev-warnbox" role="status" data-testid="pr-credit-waiting">' + esc(txf('{amount} of tax credit is waiting for a tax invoice on {n} purchases. Attach each invoice and the credit is claimed in the return that is still open.', { amount: peMoney(r.credit_waiting.tax_minor, r.credit_waiting.currency || r.currency), n: String(r.credit_waiting.count) })) + '</div>' : ''); /* CREDIT WAITS: the tax credit waiting for a tax invoice NOW (the server's cumulative `credit_waiting`, absent for a pack with no such rule), in the shared warn box; no figure is worked out here */
/** the claim band under the return total: what the shop may claim back, in the server's words, with its risk mark when the server raised one */
function peReturnClaimBand(answer) {
  const claimed = peReturnClaim(answer); if (!claimed) return '';
  return (
    '<div class="ev-warnbox" role="status" data-testid="pr-claim">' +
    esc(claimed.text) +
    ' <button data-cbsid="BKS016-B10" type="button" class="optchip" data-testid="pr-claim-see" onclick="peReturnSeeClaim()">' +
    esc(claimed.see) +
    '</button></div>'
  );
}
/** a phone: the period words drop their months in brackets so the due date shows whole (shorten words, never clip) */
const peNarrow = () => typeof matchMedia === 'function' && matchMedia('(max-width:620px)').matches;
/** ACC-357: the money at risk, on the To pay line — both figures are the server's (CBEvidence.claimRisk words them; nothing is added here) */
function peReturnRisk(r) {
  const words = typeof CBEvidence !== 'undefined' && CBEvidence.claimRisk ? CBEvidence.claimRisk(r.unsupported_input, r.net_minor, (minor) => peMoney(minor, r.currency)) : null;
  return words ? '<span class="pe-risk" data-testid="pr-risk" style="font-size:13px;font-weight:400;color:var(--warn-2,#b45309)">· ' + esc(words) + '</span>' : '';
}
/** "See them": the Day book for the return's days, narrowed to Evidence = No tax invoice (the list's own preset, replaced once, then the list remembers as usual) */
function peReturnSeeClaim() {
  const P = PE_RET.r && PE_RET.r.period;
  if (!P || typeof BK === 'undefined') return;
  BK.dbp = bkDbPeriod('custom', { from: P.start, to: P.end });
  BK.dvPreset = { filt: { evidence: 'flag' } }; BK.dvClaim = PE_RET.r.unsupported_input || null; BK.dvForm = PE_RET.r.short || PE_RET.r.form || ''; /* R8: the returns netted come with it */
  if (typeof show === 'function') show('daybook');
}
/** the same warning, short, beside the box that counts the input tax (1B) */
function peReturnClaimMark(r, b) {
  const u = r.unsupported_input;
  if (!u || !u.box || u.box !== b.code || !peReturnClaim(r)) return '';
  return ' <span class="ev ev-warn" data-testid="pr-claim-mark">⚠ ' + esc(CBEvidence.words.flag) + ' · ' + esc(String(u.count)) + '</span>';
}
/* PAST-YEARS: each return period carries its state from the server (set_off · months_locked · year_closed · declared_lodged · open): said in the shop's words, never the code */
const PE_RET_STATE = { set_off: 'closed', months_locked: 'closed', year_closed: 'closed with the year', declared_lodged: 'lodged, as you said' };
/** YE-F-06: the ONE stage word of a return — the server's `stage` (declared_lodged · overdue · closed · prepared), else derived from the period's state for an older api: the note under the total and the copied figures say the same thing */
function peReturnStage(r) {
  if (r.stage && r.stage.code === 'part') return { word: txf('So far, to {day}', { day: bkDate(r.stage.to) }), lodge: false }; /* P2-4: figures up to today, not a return to lodge */
  if (r.stage && r.stage.words) return { word: tx(r.stage.words), lodge: r.stage.code !== 'declared_lodged' }; /* the server's one stage word (api: GET /returns stage) */
  const cur = (r.periods || []).find((item) => r.period && item.period === r.period.period);
  if (cur && cur.state === 'declared_lodged') {
    const word = tx(PE_RET_STATE.declared_lodged);
    return { word: word.charAt(0).toUpperCase() + word.slice(1), lodge: false };
  }
  return { word: r.prepared, lodge: true };
}
const peRetStateWord = (state) => (PE_RET_STATE[state] ? ' · ' + tx(PE_RET_STATE[state]) : '');
/** a period closed with its year, or whose months are locked, is READ ONLY: the sentence says why (the server refuses a write all the same) */
const PE_RET_READ_ONLY = {
  year_closed: 'This period was closed with its year. You can read it; nothing here can change it.',
  declared_lodged: 'You said these returns were lodged outside ChitBridge when the year closed. You can read this period; nothing here can change it.',
  months_locked: "This period's months are locked. You can read it; nothing here can change it."
};
const peRetReadOnly = (r) => {
  const cur = (r.periods || []).find((item) => r.period && item.period === r.period.period);
  return (cur && PE_RET_READ_ONLY[cur.state]) || '';
};
/** ACC-229: the foot of the return — the owner gets the Close card; a reader who is not the owner (the shop's auditor) gets the sentence and no button */
function peReturnCloseSection(r) {
  if (peRetReadOnly(r)) return '<div class="pe-card" data-testid="pr-readonly"><div class="pe-note">' + esc(tx(peRetReadOnly(r))) + '</div></div>';
  if (r.closed_state && r.closed_state.closed) return peReturnClosedCard(r); /* BAS-CLOSED-STATE-1: closed by its own close: what was paid and when, no Close button */
  return CBMay.of('POST /gst/close').show ? peReturnCloseCard(r) : peNoOwner(peOwnerOnlyCloses()); /* every seat but the read-only auditor gets the card, its button greyed with the sentence */
}
/** BAS-CLOSED-STATE-1: a period closed (and paid) reads "Paid A$… on …" with no Close button; the figures above are the ones it was closed with. The numbers come from the server's closed_state, never worked out here */
function peReturnClosedCard(r) {
  const c = r.closed_state, label = r.period && r.period.label ? r.period.label : '';
  const paid = c.paid_minor > 0 ? txf('Paid {amount} on {day}', { amount: peMoney(c.paid_minor, r.currency), day: bkDate(c.paid_on) }) : tx('Closed. Nothing is paid yet'); /* sum-ok: a presence test for the sentence, the server sends the figures */
  const left = c.still_to_pay_minor > 0 ? txf('{amount} still to pay', { amount: peMoney(c.still_to_pay_minor, r.currency) }) : ''; /* room for 'Lodged on …' (Release B) as one more line in `lines` */ /* sum-ok: a presence test for the sentence */
  return '<div class="pe-card" data-testid="pr-closed"><div class="pe-sub">' + esc(label) + '</div><div class="pe-note" data-testid="pr-closed-state">' + esc([paid, left].filter(Boolean).join(' · ')) + '</div></div>';
}
/** PATTERN-A (W-13): a return period that ended before the books start — handled outside; no Close (it would record a nil return), the two ways forward in words */
function peReturnBeforeBooksCard(period) {
  return '<div class="pe-card" data-testid="pr-before-books"><div class="pe-sub">' + esc(txf('{period} is before your books', { period: period.label })) + '</div>' +
    '<div class="pe-note" data-testid="pr-before-books-why">' + esc(tx('Your books start after this period, so there is nothing here to close. If you lodged it outside ChitBridge, leave it. To have its figures here, bring them in as opening balances (Setup, Opening balances).')) + '</div></div>';
}
/** W2-BOOKS: close and pay THIS period from the return (the same close & pay India has, per return period) — the server decides: a period still running (`ended` false) is greyed with the day it ends */
function peReturnCloseCard(r) {
  const period = r.period;
  if (!period) return '';
  if (period.before_books) return peReturnBeforeBooksCard(period); /* PATTERN-A (W-13): the server marks a period wholly before the books start: no Close at nil, the way in instead */
  const greyWhy = period.ended ? '' : txf('Ends on {day}', { day: bkDate(period.end) });
  return (
    '<div class="pe-card pe-sticky-foot" data-testid="pr-close-card"><div class="pe-sub">' +
    esc(tx('Close and pay')) +
    '</div>' +
    '<div class="pe-note">' +
    esc(txf("Set the period's credit against its tax in the books, then record what was paid to the {who}.", { who: r.authority })) +
    '</div>' +
    '<div class="supacts">' +
    (greyWhy
      ? '<button data-cbsid="BKS016-B13" type="button" class="supact-pri" data-testid="pr-close" disabled title="' +
        esc(greyWhy) +
        '">' +
        esc(txf('Close {period}', { period: period.label })) +
        '</button>'
      : peBtn('pr-close', txf('Close {period}', { period: period.label }), 'peGstCloseReturn(this)', undefined, 'POST /gst/close')) +
    '</div>' +
    (greyWhy ? '<div class="pe-note" data-testid="pr-close-why">' + esc(greyWhy) + '</div>' : '') +
    '<div id="pr_close_out" class="pe-slot"></div></div><div id="pr_close_res"></div>'
  );
}
/** the boxes as the Task table (CBList): box · label · amount (· VAT) · the ledgers it counts, each a chip that opens it */
function peReturnList(r) {
  const host = peEl('pr_list');
  if (!host) return;
  const c = r.currency,
    two = (r.columns || []).indexOf('tax') >= 0 || r.form === 'VAT201';
  CBList.reset && CBList.reset('return');
  if (PE_RET.api) {
    try {
      PE_RET.api.destroy();
    } catch (_) { cbQuiet('peReturnList.destroy', _); }
  }
  const rows = (r.boxes || []).map((item, index) => Object.assign({ i: index }, item));
  const cols = [
    { key: 'code', label: tx('Box'), prio: 1, w: 90, html: true, cell: (b) => '<b class="mono">' + esc(b.code) + '</b>' },
    {
      key: 'label',
      label: tx('Label'),
      prio: 2,
      w: 320,
      html: true,
      cell: (b) => esc(b.label) + (b.note ? ' <span style="color:var(--grey)">' + esc(b.note) + '</span>' : '') + peReturnClaimMark(r, b)
    },
    {
      key: 'amount',
      label: tx('Amount'),
      prio: 1,
      num: true,
      money: true /* AC-F-03: a figure of the return is never cut: the money column keeps its floor, the squeeze never goes below it */,
      minw: 190,
      w: 190,
      html: true,
      tid: (b) => 'pr-amt-' + b.code,
      cell: (b) => (b.amount_minor == null ? peRetDash() : esc(peMoney(b.amount_minor, c)))
    }
  ];
  if (two)
    cols.push({
      key: 'tax',
      label: peTaxWord(),
      prio: 1,
      num: true,
      money: true,
      minw: 190,
      w: 190,
      html: true,
      tid: (b) => 'pr-tax-' + b.code,
      cell: (b) => (b.tax_minor == null ? peRetDash() : esc(peMoney(b.tax_minor, c)))
    });
  cols.push({
    key: 'opens',
    label: tx('Ledgers'),
    prio: 3,
    w: 120,
    html: true,
    cell: (b) => (b.accounts_n ? '<span data-testid="pr-count-' + esc(b.code) + '">' + esc(txn('{count} ledger', '{count} ledgers', b.accounts_n)) + ' ▸</span>' : peRetDash())
  });
  PE_RET.api = CBList.mount(host, {
    key: 'return',
    t: tx,
    rows: () => rows,
    id: (b) => String(b.code),
    rowTid: (b) => 'pr-box-' + b.code, columns: cols,
    bottom: 150 /* the notes line and the Close bar sit under the list: the list leaves them their room, so the page ends at the screen */,
    defaultCols: cols.map((x) => x.key) /* a return is read whole: every column shown (CBList's default keeps three); ⚙ still chooses */,
    next: (b) => peReturnLedgers(r, b, two) /* ACC-357: the row opens BELOW: one line per ledger with its amount for the period (a shop may have hundreds of places: the server sends the top ten) */
  });
}
/** the panel under a box: its own header row, one line per ledger (largest first, the server's figures), "and n more" with what they add up to when the server cut the list; each ledger opens its entries for the period */
function peReturnLedgers(answer, b, taxColumns) {
  const c = answer.currency,
    grey = 'color:var(--grey);font-size:var(--fs-1)',
    widths = taxColumns ? [130, 130] : [130],
    money = (v) => (v == null ? peRetDash() : esc(peMoney(v, c)));
  const head = CBList.nextRow(
    ['<span style="' + grey + '">' + esc(tx('Ledger')) + '</span>'].concat(taxColumns ? ['<span style="' + grey + '">' + esc(tx('Amount')) + '</span>', '<span style="' + grey + '">' + esc(peTaxWord()) + '</span>'] : ['<span style="' + grey + '">' + esc(tx('Amount')) + '</span>']),
    widths
  );
  const lines = (b.accounts || []).map((item) =>
    CBList.nextRow(
      [
        '<button data-cbsid="BKS016-B06" type="button" style="background:none;border:0;padding:0;min-height:0;font:inherit;color:var(--link,#1a5f8a);cursor:pointer;text-align:left" data-testid="pr-open-' + esc(b.code) + '-' + esc(item.code) + '" onclick="peReturnOpen(\'' + escJs(item.code) + '\')">' + esc(item.code + ' ' + item.name) + '</button>'
      ].concat(taxColumns ? [money(item.amount_minor), money(item.tax_minor)] : [money(item.amount_minor != null ? item.amount_minor : item.tax_minor)]),
      widths
    )
  );
  const more = b.accounts_more_n
    ? '<div style="' + grey + ';padding:4px 0" data-testid="pr-more-' + esc(b.code) + '"><button data-cbsid="BKS016-B11" type="button" style="background:none;border:0;padding:0;min-height:0;font:inherit;color:var(--link,#1a5f8a);cursor:pointer;text-align:left" onclick="peReturnOpen(null)">' + esc(txf('and {n} more', { n: b.accounts_more_n })) + ' ▸</button>' + peMoreSum(b, c, taxColumns) + '</div>'
    : '';
  return '<div data-testid="pr-ledgers-' + esc(b.code) + '">' + head + lines.join('') + more + '</div>';
}
/** a figure opens what it counts: the Ledgers page on that ledger, the period chip set to the return's period (the same ledger read the box was summed from) */
function peReturnOpen(code) {
  const r = PE_RET.r,
    P = r && r.period;
  if (!P) return;
  if (typeof BK !== 'undefined') {
    BK.backTo = { tab: 'gstclose', label: r.short || r.form, code: code == null ? null : String(code) }; /* ACC-357: the Ledgers head says Back to the BAS, and Back returns here */
    BK.lgp = { preset: 'custom', from: P.start, to: P.end };
    if (BK.lt && code != null) {
      BK.lt.sel = null;
      BK.lt.last = { code: String(code), party: null };
      if (typeof bkLtPrefsSave === 'function') bkLtPrefsSave();
    }
    if (code != null) BK.lgAcc = String(code);
  }
  if (typeof show === 'function') show('ledgers');
}
/** the boxes as one block of text for the portal: code · label · amount (· VAT), plain digits — what a shopkeeper pastes box by box */
function peReturnBlock(r) {
  const c = r.currency,
    P = r.period || {},
    lines = [(r.name || r.form) + ' · ' + (P.label || P.period || '') + (P.due ? ' · ' + tx('due') + ' ' + P.due : '')];
  (r.boxes || []).forEach((item) => {
    if (item.amount_minor == null && item.tax_minor == null) return;
    lines.push(
      [item.code, item.label, item.amount_minor == null ? '' : bkMinorText(item.amount_minor, c), item.tax_minor == null ? '' : bkMinorText(item.tax_minor, c)]
        .join('\t')
        .replace(/\t+$/, '')
    );
  });
  lines.push((r.net_minor < 0 ? tx('Refund due') : tx('To pay')) + '\t' + bkMinorText(Math.abs(r.net_minor || 0), c));
  lines.push(peReturnStage(r).word + ' · ChitBridge');
  return lines.join('\n');
}
/** copy the return text to the clipboard */
async function peReturnCopy(btn) {
  const r = PE_RET.r;
  if (!r) return;
  const text = (PE_RET.block = peReturnBlock(r)),
    n = (r.boxes || []).filter((item) => item.amount_minor != null || item.tax_minor != null).length;
  let done = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      done = true;
    }
  } catch (_) { cbQuiet('peReturnCopy.copy', _); }
  if (!done) {
    try {
      const node = document.createElement('textarea');
      node.value = text;
      node.setAttribute('readonly', '');
      node.style.position = 'fixed';
      node.style.opacity = '0';
      document.body.appendChild(node);
      node.select();
      done = !!(document.execCommand && document.execCommand('copy'));
      document.body.removeChild(node);
    } catch (_) { cbQuiet('peReturnCopy.cleanup', _); }
  }
  if (done) peOk('pr_out', esc(txf('Copied {n} boxes · paste them into the {who} portal', { n: n, who: r.authority })));
  else peBad('pr_out', tx('Could not copy — select the figures and copy by hand.'));
}

/* ═══ 5 · YEAR CLOSE ═══════════════════════════════════════════════════════════════════════════════════════════════════
   GET /year/:fy/status → { fiscal_year, closed, can_close, can_close_if_lodged, reclosing, refusals: [{ name, why }], warnings: [{ name, count, why }], months: [{ period, status }], next } — what a close would say, nothing written
   POST /year/:fy/close { returns_lodged?: true } → { ok, next, locked, opening } · refused (422) with the refusals in plain words */
/** I-F-13: a country whose pack carries Corporate Tax as DATA but whose books do not compute it yet (UAE) says so, greyed, beside the year close: not built is grey and said, never silent */
function peCorpTaxGrey() {
  const pack = typeof shopReg === 'function' ? shopReg() : null;
  if (!pack || !pack.corporateTax) return '';
  return (
    '<div class="pe-card" data-testid="py-corptax-grey" aria-disabled="true" style="opacity:.6;color:var(--grey)"><b>' +
    esc(tx('Corporate tax')) +
    '</b> · ' +
    esc(tx('Not built yet')) +
    '<div class="sub">' +
    esc(tx('ChitBridge does not work out Corporate tax. The ledger has the accounts for it; the figure comes from your adviser.')) +
    '</div></div>'
  );
}
/** the year-end screen */
async function peYearView(body) {
  let L;
  try {
    L = await bkPeriodsLoad();
  } catch (e) {
    body.innerHTML = '<div class="pe-bad">' + bkErr(e) + '</div>';
    return;
  }
  const years = L.years.slice(),
    prev = peLastYear(years);
  body.innerHTML =
    '<div class="pe-card"><div class="pe-form">' +
    peField(
      'py_fy',
      'Financial year',
      peSel(
        'py_fy',
        years.map((y) => [y, y]),
        prev,
        ' onchange="peYearStatus()"'
      )
    ) +
    '</div></div>' +
    peCorpTaxGrey() +
    '<div id="py_res" data-testid="py-res"></div>';
  peYearStatus();
}
/** show whether the chosen year can be closed */
async function peYearStatus() {
  const fy = peVal('py_fy'),
    host = peEl('py_res');
  if (!host) return;
  host.innerHTML = '<div class="loadwrap"><span class="spin"></span> ' + esc(tx('Reading…')) + '</div>';
  let st;
  try {
    st = (await api('perYearStatus', { params: { fy } })) || {};
  } catch (e) {
    const w = peWhy(e, tx('Could not be read'));
    if (e && e.status === 403) { host.innerHTML = bkRefused(e, 'Year close'); return; } /* STAFF-BOOKS: the server's sentence in the one refused state */
    host.innerHTML = '<div class="' + (w.calm ? 'pe-calm' : 'pe-bad') + '" data-testid="pe-refused">' + (w.calm ? '⏳ ' : '') + esc(w.text) + '</div>';
    return;
  }
  PE.year = st;
  const months = st.months || [],
    refs = st.refusals || [];
  let h = '<div class="pe-card" data-testid="py-checks">';
  if (st.closed) h += '<div class="pe-ok" data-testid="py-closed">✓ ' + esc(txf('{fy} is closed', { fy })) + '</div>' + peYearClosedEvidence(st);
  else h += peYearChecksHtml(st, months, refs);
  h += '</div>';
  h += peYearActionsHtml(st);
  h += '<div id="py_out" class="pe-slot"></div>';
  host.innerHTML = h;
}
/* PAST-YEARS: the server says can_close_if_lodged when only the returns stand in the way. PRODUCT POLICY, NOT LAW: ChitBridge takes the owner's word that the returns were lodged outside it
   (an older year the shop moved in with); it records the sentence and posts nothing. Shown only when the server says so; the owner ticks it and the button wakes. */
function peYearLodgedTick() {
  return (
    '<div class="pe-card" data-testid="py-lodged-card"><label class="pe-check" style="cursor:pointer"><input data-cbsid="BKS016-I02" type="checkbox" data-testid="py-lodged" onchange="peYearLodged(this)"> <span>' +
    esc(tx('I lodged these returns outside ChitBridge')) +
    '</span></label><div class="pe-note" data-testid="py-lodged-why">' +
    esc(tx('The year stays shut until you say so. ChitBridge keeps your word on each month and posts nothing.')) +
    '</div></div>'
  );
}
/** the tick wakes or greys Close the year (the server still decides) */
function peYearLodged(box) {
  const btn = document.querySelector('[data-testid="py-close"]');
  if (btn) btn.disabled = !box.checked;
}
/** YEARCLOSE: what waits before a close (the server's warnings[], never a gate) — listed in the dialog so the owner confirms with it in view */
function peYearWarningsHtml(list) {
  if (!list || !list.length) return '';
  return '<div class="pe-note" data-testid="py-warnings"><b>' + esc(tx('Before you close:')) + '</b><ul>' + list.map((w) => '<li>' + esc(w.why) + '</li>').join('') + '</ul>' + esc(tx('You can still close the year.')) + '</div>';
}
/** REOPEN YEAR (owner only; the server refuses any year but the newest closed, in words): the reason is asked in the one reason dialog, then the server opens the year and logs it */
function peYearReopen(btn) {
  const year = peVal('py_fy');
  bkReasonDialog({
    title: txf('Reopen {fy}?', { fy: year }),
    yes: 'Reopen year',
    go: (reason) =>
      bkOnce('pe-year-reopen-' + year, btn, async () => {
        try {
          await api('perYearReopen', { params: { fy: year }, body: { reason } });
          await peYearStatus();
          peOk('py_out', esc(txf('{fy} is open again · the reason is in the change log', { fy: year })));
        } catch (e) {
          peBad('py_out', e);
        }
      })
  });
}
/** close the chosen financial year */
function peYearClose(btn) {
  const fy = peVal('py_fy'),
    tick = document.querySelector('[data-testid="py-lodged"]'),
    lodged = !!(tick && tick.checked && PE.year && PE.year.can_close_if_lodged);
  const again = !!(PE.year && PE.year.reclosing); /* ACC-380: after a reopen the close locks the 12 months and closes the tax periods again */
  confirmAsk(
    tx('Close the year?'),
    esc(again ? txf('{fy} will lock the 12 months again and close the tax periods that were closed before the reopen. A period whose return was lodged stays lodged. You can reopen only this latest year later, with a reason; it is logged.', { fy }) : lodged ? txf('{fy} is carried forward and locked, with its returns marked as lodged outside ChitBridge. You can reopen only this latest year later, with a reason; it is logged.', { fy }) : txf('{fy} is carried forward and locked. You can reopen only this latest year later, with a reason; it is logged.', { fy })) + peYearWarningsHtml(PE.year && PE.year.warnings),
    tx('Close the year'),
    () => {
      bkOnce('pe-year-' + fy, btn, async () => {
        try {
          const r = (await api('perYearClose', { params: { fy }, body: lodged ? { returns_lodged: true } : {} })) || {};
          peOk('py_out', esc(txf('{fy} closed · carried to {next}', { fy, next: r.next || '' })));
          const node = document.querySelector('[data-testid="py-close"]');
          if (node) node.remove();
        } catch (e) {
          peBad('py_out', e);
        }
      });
    },
    true
  );
}
