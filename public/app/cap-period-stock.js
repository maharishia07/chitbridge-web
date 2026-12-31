/* app/cap-period-stock.js — CB ACCOUNTS › Month & year end › Closing stock. Split out of cap-period.js (file-size ratchet, 20 Nov), code moved verbatim.
 * OWNS      selling an asset (ACC-620): peSellForm · peSellSave · peSoldHtml, the tax asked as the server says (sale_tax); peSetupKeep (ACC-410: the owner's VAT period and Emirate kept as the shop's setup answers; here for the size ratchet); the Closing stock tab: peStockView · peStockList · peStockAdd · peStockSave; and peAssetAsk (the Add asset question, moved here for the size ratchet) · peAssetsHead · peAssetColumns · peAssetActions (the asset list's parts, called by peAssetsList in cap-period.js)
 * CALLED BY public/accounts.html (script tag, after cap-period.js); BK.views closingstock opens peStockView
 * FLOW      Closing stock tab → peStockView → peStockList (the server's lines) → peStockAdd → peStockSave (POST /closing-stock) → the list paints again
 * CARD      14-accounting/periods-month-lock-year-close
 * ID        BKS016
 * OWNER     cb-accounting
 * RISK      money
 */
'use strict';
/* ═══ 1 · CLOSING STOCK ═════════════════════════════════════════════════════════════════════════════════════════════════
   POST /closing-stock { date, value_minor, nrv_minor?, method: 'manual', client_ref } — only the DIFFERENCE from the books posts (the engine reads `book`).
   The last counts are the stock ledger's own lines (GET /ledger/stock): date · entry · what it changed · stock after. */
async function peStockView(body) {
  const ownerSeat = peOwner();
  body.innerHTML =
    (ownerSeat
      ? '<div class="pe-card" data-testid="ps-form"><div class="pe-form">' +
        peField('ps_date', 'Month end', peInput('ps_date', (typeof periodEndStockDay === 'function' && periodEndStockDay()) || peMonthEnd(1), '', 'date')) +
        peField('ps_val', 'Stock on hand, at cost', peAmt('ps_val')) +
        peField('ps_nrv', 'Worth less now? (only if lower)', peAmt('ps_nrv', '', tx('Leave empty if not'))) +
        '</div><div class="supacts">' +
        peBtn('ps-save', 'Save closing stock', 'peStockSave(this)') +
        '</div><div id="ps_out" class="pe-slot"></div></div>'
      : peNoOwner('Only the owner enters the closing stock')) + '<div id="bkl_stock" data-testid="stock-list"></div>';
  await peStockList();
}
/* the counts the list shows - one array, so a count just saved is added here and painted at once (M173) */
var PE_STOCK = { lines: [], api: null };
/** the closing-stock lines of the last 400 days (newest first), every page of the ledger; a missing ledger (404) is no lines, any other failure is thrown */
async function peStockLines() {
  try {
    const reply = await CBPageMore.readAllPages((after, limit) => api('booksLedger', { params: { account: 'stock' }, query: Object.assign({ from: peDaysAgo(400), to: peYmd(new Date()), limit }, after ? { after } : {}) })); /* REQ-1133: every count of 400 days, read page after page through `next`; the page size is the helper's */
    return ((reply && reply.lines) || [])
      .filter((item) => /closing stock/i.test(String(item.what || '')))
      .map((item, index) => Object.assign({ i: index }, item))
      .reverse();
  } catch (failure) {
    if (failure && failure.status === 404) return [];
    throw failure;
  }
}
/** the closing-stock list's columns: month end · entry · change · stock after */
function peStockColumns() {
  return [
    { key: 'date', label: tx('Month end'), prio: 1, sort: 'date', w: 150, html: true, cell: (l) => esc(bkDate(l.date)) },
    { key: 'entry', label: tx('Entry'), prio: 3, sort: 'entry', w: 150, html: true, cell: (l) => '<span class="mono">' + esc(l.ref || '') + '</span>' },
    {
      key: 'change',
      label: tx('Changed the stock by'),
      prio: 2,
      sort: 'change',
      num: true,
      w: 200,
      html: true,
      cell: (l) => esc(l.dr_minor ? peMoney(l.dr_minor) + ' ' + tx('Dr') : peMoney(l.cr_minor) + ' ' + tx('Cr'))
    },
    { key: 'after', label: tx('Stock after'), prio: 4, sort: 'after', num: true, w: 190, html: true, cell: (l) => esc(bkDrCr(l.running_minor)) }
  ];
}
/** the closing-stock counts of the last 400 days (the stock ledger's "closing stock" lines, newest first), painted as the shared list */
async function peStockList() {
  const host = peEl('bkl_stock');
  if (!host) return;
  let lines = [];
  try {
    lines = await peStockLines();
  } catch (failure) {
    host.innerHTML = '<div class="pe-bad">' + bkErr(failure) + '</div>';
    return;
  }
  CBList.reset && CBList.reset('stock');
  PE_STOCK.lines = lines;
  if (PE_STOCK.api) {
    try {
      PE_STOCK.api.destroy();
    } catch (failure) { if (typeof cbQuiet === 'function') cbQuiet('stock:destroy', failure); } /* best effort: the person sees nothing change */
  }
  PE_STOCK.api = CBList.mount(host, {
    key: 'stock',
    t: tx,
    rows: () => PE_STOCK.lines,
    id: (l) => String(l.ref) + '#' + l.i,
    rowTid: (l) => 'stock-' + l.i,
    defaultCols: 'top3', columns: peStockColumns(),
    search: (l) => [l.date, l.ref, l.what].join(' '),
    sorts: [{ key: 'date', label: tx('Newest first'), cmp: (a, b) => String(b.date).localeCompare(String(a.date)) }],
    empty: { title: tx('No counts yet') }
  });
}
/** M173: the count just saved goes into the list below at once, from the server's answer (only the difference posted: book_minor is what the ledger held) - no second read */
function peStockAdd(body, valueMinor, reply) {
  const now = body.nrv_minor != null ? Math.min(valueMinor, body.nrv_minor) : valueMinor,
    book = Number(reply && reply.book_minor) || 0,
    diff = now - book;
  const i = PE_STOCK.lines.reduce((total, item) => Math.max(total, item.i), -1) + 1;
  PE_STOCK.lines = [
    {
      i,
      date: body.date,
      ref: (reply && reply.entry_no) || '',
      what: 'Closing stock ' + body.date,
      dr_minor: diff > 0 ? diff : 0,
      cr_minor: diff < 0 ? -diff : 0,
      running_minor: now
    }
  ].concat(PE_STOCK.lines);
  if (PE_STOCK.api) PE_STOCK.api.refresh();
  else peStockList();
}
/** Save closing stock: the month end and the value on hand (and a lower worth, if any) go to the server as one count; the answer is added to the list below */
async function peStockSave(btn) {
  const date = peVal('ps_date'),
    valueMinor = bkMoneyMinor(peVal('ps_val'));
  if (!date || isNaN(valueMinor)) return peBad('ps_out', tx('Enter the month end and the value of the stock on hand.'));
  const body = { date, value_minor: valueMinor, method: 'manual', client_ref: peRef('stock') };
  if (peVal('ps_nrv')) {
    const lowerMinor = bkMoneyMinor(peVal('ps_nrv'));
    if (isNaN(lowerMinor)) return peBad('ps_out', tx('The lower value must be an amount.'));
    body.nrv_minor = lowerMinor;
  }
  await bkOnce('pe-stock', btn, async () => {
    try {
      const reply = await api('perStock', { body });
      periodState.ref.stock = null;
      peOk('ps_out', reply && reply.entry_no ? esc(txf('Saved · {no}', { no: reply.entry_no })) : esc(tx((reply && reply.why) || 'Saved')));
      peStockAdd(body, valueMinor, reply);
    } catch (e) {
      peBad('ps_out', e);
    }
  });
}
/** the question Add asset asks first: what it is, what it cost, the day and where the money came from (the sheet's own words, nothing added up here) */
function peAssetAsk(body, paidBox) {
  const from = paidBox && paidBox.selectedOptions && paidBox.selectedOptions[0] ? paidBox.selectedOptions[0].text : body.how;
  return {
    title: txf('Add {name}?', { name: body.name }),
    body: esc(txf('It cost {amt}, bought {date}, paid from {from}. It goes into the books now.', { amt: bkMoney(body.cost_minor), date: body.date, from })),
    yes: tx('Add asset')
  };
}
/** the setup's period key for the stagger the person picked: the pack's own stagger, else (W-51) its period choice, kept the same way under the same setup answer; undefined when it names none */
function peSetupPeriodKey(returnAnswer, stagger) {
  const table = (returnAnswer && returnAnswer.staggers) || {};
  return Object.keys(table).find((item) => item === String(stagger) || (stagger === 'monthly' && table[item].monthly)) || (((returnAnswer && returnAnswer.period_choices) || []).find((item) => item.value === stagger) || {}).value;
}
/** ACC-410: the owner's VAT period and Emirate are kept as the shop's setup answers (PUT country-setup particulars, the one home: asked.period · asked.region), so the return reads them for the owner, the adviser and the auditor alike.
 *  `stagger` is the pack's stagger key ('monthly' maps to the key that is monthly); '' leaves it unchanged. → the reloaded return, or null when the save was refused (not the owner) */
async function peSetupKeep(returnAnswer, stagger, emirate) {
  if (!peOwner()) return null; /* ONEP-1: a seat reading the owner's return never writes the shop's setup (a firm's device picks are not the client's answers) */
  const key = peSetupPeriodKey(returnAnswer, stagger),
    particulars = {};
  if (key) particulars.period = key;
  if (emirate) particulars.region = emirate;
  if (!Object.keys(particulars).length) return returnAnswer;
  try {
    const held = (await api('countrySetup')) || {};
    await api('countrySetupSave', { body: { country: held.country && held.country.code, currency: held.currency, fy_start_month: held.fy_start_month, particulars } });
    return await peReturnLoad();
  } catch (failure) {
    bkFailedRead('setup-keep', failure, tx('Could not keep that choice in the shop setup.'), {});
    return null;
  }
}

/** W-51: "How often" for a pack that names its period choices (NZ: every month · every two months A/B · six-monthly): the server's list, the choice the shop holds selected; nothing typed here */
function peReturnCadenceFields(returnAnswer) {
  const asked = returnAnswer.asked || {},
    choices = returnAnswer.period_choices || [],
    held = choices.find((item) => item.frequency === asked.frequency && (item.stagger || '') === String(asked.stagger || ''));
  return peField('pr_f', 'How often', peSel('pr_f', [['', '—']].concat(choices.map((item) => [item.value, item.label])), held ? held.value : '', ' onchange="peReturnCadence(this.value)"'));
}
/** a "How often" pick: the owner's pick is kept as the shop's setup answer (peSetupKeep); a seat's stays this view's own (the choice's frequency and stagger), then the periods are asked again */
async function peReturnCadence(value) {
  const choice = ((PE_RET.r && PE_RET.r.period_choices) || []).find((item) => item.value === value);
  if (!choice) return;
  const kept = await peSetupKeep(PE_RET.r, value, '');
  PE_RET.q.frequency = kept ? null : choice.frequency;
  PE_RET.q.stagger = kept ? null : choice.stagger;
  delete PE_RET.q.period; /* the choice changes WHICH periods exist */
  try {
    const answer = await peReturnLoad();
    if (answer) peReturnPaint(answer);
  } catch (failure) {
    peBad('pr_out', failure, tx('Could not be read'));
  }
}

/* ═══ 4 · THE DEPRECIATION METHOD IN WORDS (web #954, moved here from cap-period.js for the file-size ratchet, code unchanged) ═══
   The method words join PE_BASIS (cap-period.js, loaded before this file) so the schedule rows and the run both say them. */
Object.assign(PE_BASIS, { prime_cost: 'Prime cost', diminishing_value: 'Diminishing value', slm: 'Straight line', wdv: 'Written-down value' });
/** the method words: one place (PE_BASIS, the label the screen already uses) */
const peMethodWord = (code) => tx(PE_BASIS[code] || String(code).replace(/_/g, ' '));
/**
 * the depreciation answer's method part (REQ-DEPRECIATION-METHOD, Athi 2 Dec: RECOMMEND ONLY): the assets that still need a method are named and nothing is posted for them;
 * each shows the server's side-by-side and a picker (peMethodChoiceHtml). The screen never reads the country pack: the options are the server's. Nothing here ever says the system guessed a method.
 */
function peDepMethodHtml(answer) {
  const waiting = ((answer && answer.assets) || []).filter((asset) => asset.needs_method);
  if (!waiting.length) return answer && (answer.needs_method || []).length ? '<div class="pe-warn" data-testid="pdp-method-left-out">⚠ ' + esc(tx('Some assets have no method yet, so nothing was posted for them. Press See it first to choose.')) + '</div>' : '';
  return (
    '<div class="pe-warn" data-testid="pdp-method-needed">⚠ ' + esc(txf('Choose how to depreciate {names}: nothing is posted for them until you do.', { names: waiting.map((asset) => asset.name).join(', ') })) + '</div>' +
    waiting.map(peMethodChoiceHtml).join('')
  );
}
/** one asset's side-by-side from the server: each method with this year's charge, the larger deduction marked Recommended with the reason, and the picker (empty until a person chooses) */
function peMethodChoiceHtml(asset) {
  const options = (asset.compare && asset.compare.options) || [];
  if (!options.length) return '';
  const id = asset.asset_id,
    rows = options
      .map(
        (option) =>
          '<div class="pe-row" data-testid="pdp-option-' + esc(id) + '-' + esc(option.method) + '"><span>' + esc(peMethodWord(option.method)) +
          (option.method === asset.compare.recommended ? ' <span class="optchip" data-testid="pdp-recommended">' + esc(tx('Recommended')) + '</span>' : '') +
          '</span><span class="mono">' + esc(CBLocale.money(Number(option.amount), bkCur())) + '</span></div>'
      )
      .join('');
  const reasonLine = asset.compare.recommended ? '<div class="pe-note" data-testid="pdp-recommended-why">' + esc(tx(asset.compare.recommended_reason || 'larger deduction this year')) + '</div>' : '';
  return (
    '<div class="pe-card" data-testid="pdp-choice-' + esc(id) + '"><div class="pe-sub">' + esc(asset.name) + '</div><div class="pe-rows">' + rows + '</div>' + reasonLine +
    '<div class="pe-form">' + peField('pdm_' + id, 'Method for this asset', peSel('pdm_' + id, [['', tx('Choose…')]].concat(options.map((option) => [option.method, peMethodWord(option.method)])), '')) + '</div>' +
    '<div class="supacts">' + peBtn('pdp-use-' + id, 'Use this method', "peMethodSave(this,'" + escJs(id) + "')", undefined, 'POST /assets/:id/method') + '</div></div>'
  );
}
/** a person's choice, kept on the asset (refused by the server once anything is posted for it, in words) */
async function peMethodSave(btn, id) {
  const method = peVal('pdm_' + id);
  if (!method) return peBad('pdp_out', tx('Choose a method first.'));
  await bkOnce('pe-method-' + id, btn, async () => {
    try {
      await api('perAssetMethod', { params: { id }, body: { method } });
      peOk('pa_out', esc(tx('Method saved')));
      peAssetsList();
      if (peEl('pdp_out')) peDepPreview();
    } catch (e) {
      peBad('pdp_out', e);
    }
  });
}
/** "Post missed years": the server works each missed year, oldest first; the person sees every year BEFORE anything posts */
async function peMissedForm(id) {
  const host = peEl('pa_form');
  try {
    const offer = (await api('perMissedPreview', { params: { id } })) || {};
    const rows = (offer.years || [])
      .map(
        (line) =>
          '<div class="pe-row" data-testid="pmy-year-' + esc(line.fy) + '"><span>' + esc(line.fy) + '</span><span class="mono">' + esc(peMoney(line.opening_wdv_minor, offer.currency)) +
          '</span><span class="mono">' + esc(peMoney(line.charge_minor, offer.currency)) + '</span><span class="mono">' + esc(peMoney(line.closing_wdv_minor, offer.currency)) + '</span></div>'
      )
      .join('');
    host.innerHTML = rows
      ? '<div class="pe-card" data-testid="pmy-form"><div class="pe-sub">' + esc(offer.name) + ' · ' + esc(peMethodWord(offer.method)) + '</div>' +
        '<div class="pe-note">' + esc(tx('Year · value at the start · charge · value at the end')) + '</div><div class="pe-rows" data-testid="pmy-years">' + rows + '</div>' +
        '<div class="pe-note" data-testid="pmy-total">' + esc(txf('To post: {m}, one entry for each year, dated {d}', { m: peMoney(offer.total_minor, offer.currency), d: bkDate(offer.dated) })) + '</div>' +
        '<div class="supacts">' + peBtn('pmy-post', 'Post these years', "peMissedPost(this,'" + escJs(id) + "','" + escJs((offer.years || []).map((line) => line.fy).join(',')) + "')", undefined, 'POST /assets/:id/missed-years') +
        peBtn('pmy-cancel', 'Cancel', "peEl('pa_form').innerHTML=''", '', '-') + '</div><div id="pmy_out" class="pe-slot"></div></div>'
      : '<div class="pe-note" data-testid="pmy-none">' + esc(tx('No year is missing for this asset.')) + '</div>';
  } catch (e) {
    peBad('pa_out', e);
  }
}
/** posts exactly the years that were on the screen; the server refuses a list that is not what is missed now */
async function peMissedPost(btn, id, years) {
  await bkOnce('pe-missed-' + id, btn, async () => {
    try {
      const done = (await api('perMissedPost', { params: { id }, body: { years: String(years).split(',') } })) || {};
      peEl('pa_form').innerHTML = '';
      peOk('pa_out', esc(txf('Saved · {n} years', { n: (done.years || []).length })));
      peAssetsList();
    } catch (e) {
      peBad('pmy_out', e);
    }
  });
}

/** true when the read was refused as 422 RETURN_PERIOD_UNKNOWN (the api no longer knows this device's remembered pick): the pick is dropped, so the caller may read ONCE more; false = any other refusal, nothing touched */
function peReturnForget(failure) {
  if (!failure || failure.status !== 422 || ((failure.data && failure.data.code) || failure.code) !== 'RETURN_PERIOD_UNKNOWN') return false;
  try { localStorage.removeItem(peRetKey()); } catch (blocked) { cbQuiet('peReturnForget', blocked); }
  PE_RET.q = Object.assign({}, PE_RET.q, { frequency: null, simpler: null, period: null });
  return true;
}
/** booksfix2-1224: the return read again after a refused period carries the server's own sentence (`asked_refused`), so the page says above the fold that the asked period was not read; a null answer (no return here) passes through */
function peReturnForgot(reply, failure) {
  const said = bkWhy(failure, ''); /* the page's one reader of a refusal's words */
  if (reply && said) { reply.asked_refused = String(said); reply.asked_code = (failure.data && failure.data.code) || ''; }
  return reply;
}
/* ═══ THE ASSET LIST'S PARTS — moved from cap-period.js peAssetsList so that file stays inside its size row; the list itself is peAssetsList there ═══ */
/** the asset list's head: the written-down total, and a notice for each class where the register and the Ledger differ */
function peAssetsHead(assetsAnswer, list) {
  return ({
      chips: [{ tid: 'pa-total', text: tx('Written-down value') + ' ' + peMoney(assetsAnswer.total_wdv_minor) }],
      notices: list
        .filter((item) => item.agrees === false)
        .map((item) => ({
          cls: 'bad',
          tid: 'pa-differs-' + item.asset_class,
          text: txf('{c}: the register and the Ledger differ', { c: tx(PE_CLASS_WORD[item.asset_class] || item.asset_class) })
        }))
    });
}
/** the asset list's columns: name (with Sold chip) · kind · cost · bought · put to use · method and rate · depreciation so far · written-down value */
function peAssetColumns() {
  return [
      {
        key: 'name',
        label: tx('Asset'),
        prio: 1,
        sort: 'name',
        w: 240,
        html: true,
        cell: (a) =>
          esc(a.name) + (a.disposed_on ? ' <span class="optchip" data-testid="asset-sold-' + esc(a.asset_id) + '">' + esc(tx('Sold')) + '</span>' : '') + peSoldHtml(a)
      },
      { key: 'class', label: tx('Kind'), prio: 4, sort: 'class', w: 170, html: true, cell: (a) => esc(tx(PE_CLASS_WORD[a.asset_class] || a.asset_class)) },
      { key: 'cost', label: tx('Cost'), prio: 3, sort: 'cost', num: true, w: 150, html: true, cell: (a) => esc(peMoney(a.cost_minor)) },
      { key: 'bought', label: tx('Bought'), prio: 5, sort: 'bought', w: 130, html: true, cell: (a) => esc(bkDate(a.purchased_on || a.put_to_use)) },
      { key: 'use', label: tx('Put to use'), prio: 6, sort: 'use', w: 130, html: true, cell: (a) => esc(bkDate(a.put_to_use)) },
      { key: 'how', label: tx('Method and rate'), prio: 4, w: 210, html: true, cell: (a) => esc(peTerms(a)) },
      { key: 'acc', label: tx('Depreciation so far'), prio: 5, sort: 'acc', num: true, w: 170, html: true, cell: (a) => esc(peMoney(a.accumulated_minor)) },
      { key: 'wdv', label: tx('Written-down value'), prio: 2, sort: 'wdv', num: true, w: 190, html: true, cell: (a) => esc(peMoney(a.wdv_minor)) }
    ];
}
/** the asset list's row actions: Sold or scrapped · Post missed years */
function peAssetActions() {
  return [{ id: 'dispose', icon: '↗', label: 'Sold or scrapped', tid: 'pa-dispose', when: (a) => !a.disposed_on && CBMay.of('POST /assets/:id/dispose').ok /* a list row has no greyed state */, run: (a) => peSellForm(a.asset_id) },
      { id: 'missed', icon: '⏪', label: 'Post missed years', tid: 'pa-missed', when: (a) => !a.disposed_on && !a.needs_method && CBMay.of('POST /assets/:id/missed-years').ok, run: (a) => peMissedForm(a.asset_id) }];
}

/* ═══ SELLING AN ASSET (ACC-620) ═════════════════════════════════════════════════════════════════════════════════
   GET /assets says the tax a sale takes: sale_tax { state: 'collects' | 'none' | 'unsaid' | 'unread', rate }. An API that says nothing gets the form as it was. */
/** keep the asset list read: the rows, and the server's word on the tax of a sale */
function peKeepAssets(answer) {
  const said = answer || {};
  periodState.assets = said.assets || [];
  periodState.saleTax = said.sale_tax;
}
/** the shop's own word for its tax */
const peTaxName = () => packWord('taxName');
/** the server's word on the tax of a sale */
const peSaleTax = () => periodState.saleTax || {};
/** the two tax boxes of a sale, only for a shop that collects the tax: the rate or none, and why none */
function peSellTaxFields() {
  const sale = peSaleTax();
  if (sale.state !== 'collects') return '';
  const tax = peTaxName(), rate = String(sale.rate);
  return peField('pd_tax', txf('{tax} in it', { tax }), peSel('pd_tax', [[rate, txf('{rate}% included', { rate })], ['0', txf('No {tax} on this sale', { tax })]], rate, ' onchange="peSellWhy()"')) +
    peField('pd_why', txf('If no {tax}: why', { tax }), peInput('pd_why', '', ''));
}
/** the reason is asked only when "no tax on this sale" is chosen */
function peSellWhy() {
  const why = peEl('pd_why'), box = why && why.closest && why.closest('label');
  if (box) box.style.display = peVal('pd_tax') === '0' ? '' : 'none';
}
/** nobody said whether the business is registered: the question stands on the form from the start, with the way to answer it */
function peSellUnsaid() {
  if (peSaleTax().state !== 'unsaid') return;
  const message = txf('Is this business registered for {tax}? Answer it in Settings → Country setup.', { tax: peTaxName() });
  peBad('pd_out', { message, data: { code: 'TAX_REGISTRATION_UNKNOWN' } });
}
/** an opened row of the asset list: what the narrow list has no column for */
function peAssetOpened(a) {
  return '<div class="pe-sub" data-testid="asset-open-' + esc(a.asset_id) + '">' + esc(txf('Depreciation so far {amt}', { amt: peMoney(a.accumulated_minor) })) + '</div>';
}
/** the label of the amount: a shop that collects the tax types it with the tax in */
const peFetchedLabel = () => (peSaleTax().state === 'collects' ? txf('What it fetched, {tax} included (empty if scrapped)', { tax: peTaxName() }) : 'What it fetched (empty if scrapped)');
/** the sell-asset form for one asset */
function peSellForm(id) {
  periodState.ref['sell' + id] = periodState.ref['sell' + id] || bkRef();
  const asset = (periodState.assets || []).filter((x) => x.asset_id === id)[0] || {};
  peEl('pa_form').innerHTML =
    '<div class="pe-card" data-testid="pa-sell-form"><div class="pe-sub">' +
    esc(asset.name || '') +
    '</div><div class="pe-form">' +
    peField('pd_date', 'Sold or scrapped on', peInput('pd_date', peYmd(new Date()), '', 'date')) +
    peField('pd_get', peFetchedLabel(), peAmt('pd_get', '', tx('Leave empty if scrapped'))) +
    peSellTaxFields() +
    peField('pd_into', 'Money came into', peSel('pd_into', peModeList(), 'bank')) +
    '</div><div class="supacts">' +
    peBtn('pd-save', 'Save', "peSellSave(this,'" + escJs(id) + "')", undefined, 'POST /assets/:id/dispose') +
    peBtn('pd-cancel', 'Cancel', "peEl('pa_form').innerHTML=''", '', '-') +
    '</div><div id="pd_out" class="pe-slot"></div></div>';
  peSellWhy();
  peSellUnsaid();
  peEl('pa_form').scrollIntoView && peEl('pa_form').scrollIntoView({ block: 'nearest' });
}
/** the tax answer that goes with money fetched, written on the body; the words to show when a reason is missing, else ''. Nothing fetched asks nothing */
function peSellTaxAnswer(body) {
  if (!body.proceeds_minor || peSaleTax().state !== 'collects') return '';
  body.tax_rate = peVal('pd_tax');
  if (body.tax_rate !== '0') return '';
  body.no_tax_reason = String(peVal('pd_why')).trim();
  return body.no_tax_reason ? '' : txf('Say why there is no {tax} on this sale.', { tax: peTaxName() });
}
/** money fetched while the registration was not read: read it again and paint the form anew with what was typed, so nothing is sent on an old reading */
async function peSellReadAgain(id) {
  const typed = ['pd_date', 'pd_get', 'pd_into'].map((field) => [field, peVal(field)]);
  await peAssetsList();
  peSellForm(id);
  typed.forEach(([field, value]) => { if (peEl(field)) peEl(field).value = value; });
  peBad('pd_out', peSaleTax().state === 'unread' ? txf('We could not read whether this shop is registered for {tax}. Try again.', { tax: peTaxName() }) : tx('Read now. Check the form and press Save again.'));
}
/** what the server says the sale did: the entry, the tax in it, the profit or the loss, and its own note */
function peSellSaid(reply) {
  const said = [txf('Saved · {no}', { no: reply.entry_no || '' })];
  if (reply.tax_minor) said.push(txf('{tax} {amt}', { tax: peTaxName(), amt: peMoney(reply.tax_minor) }));
  if (reply.gain_minor) said.push(txf(reply.gain_minor > 0 ? 'profit {amt}' : 'loss {amt}', { amt: peMoney(Math.abs(reply.gain_minor)) })); /* sum-ok: no sum: the server's gain without its sign, the word loss says it */
  if (reply.note) said.push(reply.note);
  return said.join(' · ');
}
/** save the sale of one asset */
async function peSellSave(btn, id) {
  const body = { date: peVal('pd_date'), into: peVal('pd_into'), client_ref: periodState.ref['sell' + id] };
  if (peVal('pd_get')) {
    const minorAmount = bkMoneyMinor(peVal('pd_get'));
    if (isNaN(minorAmount)) return peBad('pd_out', tx('What it fetched must be an amount.'));
    body.proceeds_minor = minorAmount;
  }
  if (body.proceeds_minor && peSaleTax().state === 'unread') return peSellReadAgain(id);
  const missing = peSellTaxAnswer(body);
  if (missing) return peBad('pd_out', missing);
  await bkOnce('pe-sell-' + id, btn, async () => {
    try {
      const reply = await api('perAssetSell', { params: { id }, body });
      periodState.ref['sell' + id] = null;
      peEl('pa_form').innerHTML = '';
      peOk('pa_out', esc(peSellSaid(reply || {})));
      peAssetsList();
    } catch (e) {
      peBad('pd_out', e);
    }
  });
}
/** beside a sold asset: what it fetched and the tax inside it, so the register reads with the Ledger */
function peSoldHtml(a) {
  if (!a.disposed_on || !a.proceeds_minor) return '';
  const fetched = txf('fetched {amt}', { amt: peMoney(a.proceeds_minor) });
  const words = a.proceeds_tax_minor ? fetched + ', ' + txf('of it {tax} {amt}', { tax: peTaxName(), amt: peMoney(a.proceeds_tax_minor) }) : fetched;
  return ' <small data-testid="asset-fetched-' + esc(a.asset_id) + '">' + esc(words) + '</small>';
}
