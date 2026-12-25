/* app/network-design-page.js — Network Lab: the page's own code.
 * ID        NLB001
 * OWNER     cb-network
 * RISK      plain
 * OWNS      the mock network, its stores, catalogues and the order walk
 * CALLED BY network-design.html (<script src>, same place the inline script sat)
 * FLOW      page loads → this file runs as the inline script did
 * CARD      network-and-trade/network-design
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
/* The network, in the operator's own arrangement (sort_order), then by name. Distances are from ME. */
var MY_STORE_ID = 'n0';
/* the sample's money is the SHOP's (CBSample.forCountry, the one list): '' until the shop's country is read, then bare amounts, never a rupee on a guess */
var SAMPLE_CCY = '';
var STORES = [
  { id: 'n0', name: 'Alpha Timers · North', bid: 'CBNORTH01', city: 'City A', km: 0, purpose: 'Head office & main store' },
  { id: 'n1', name: 'Alpha Timers · East', bid: 'CBEAST022', city: 'City B', km: 92, purpose: 'Regional depot' },
  { id: 'n2', name: 'Alpha Timers · South', bid: 'CBSOUTH33', city: 'City C', km: 161, purpose: 'Overflow / seasonal stock' },
  { id: 'n3', name: 'Model Yard (all 6 order models)', bid: 'CBMODELS1', city: 'City D', km: 507, purpose: 'one item per order model' }
];
/* ⚠️ `avail` is what the store REPORTED, with WHEN. No avail at all = never reported ≠ zero. */
var CATS = {
  n0: {
    shop: { bridge_id: 'CBNORTH01', currency_code: SAMPLE_CCY },
    groups: [],
    items: [{ item_id: 'x1', item_data: { name: 'Test North Product', unit: 'Unit', price: 250, avail: { qty: 14, as_of: '2026-08-07' } } }]
  },
  n1: {
    shop: { bridge_id: 'CBEAST022', currency_code: SAMPLE_CCY },
    items: [
      { item_id: 'e1', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 950, avail: { qty: 40, as_of: '2026-08-08' } } },
      { item_id: 'e2', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 3400, avail: { qty: 0, as_of: '2026-08-08' } } },
      { item_id: 'e3', item_data: { name: 'Primer Base', unit: 'L', price: 650 } },
      { item_id: 'e4', item_data: { name: 'Wall Putty 20kg', unit: 'bag', price: 410, avail: { qty: 6, as_of: '2026-07-02' } } }
    ],
    groups: [
      {
        label: 'Tussar Emulsion',
        options: { Size: ['1L', '4L'] },
        lines: [
          { item_id: 'e1', variant: '1L' },
          { item_id: 'e2', variant: '4L' }
        ]
      }
    ]
  },
  n2: { shop: { bridge_id: 'CBSOUTH33', currency_code: SAMPLE_CCY }, groups: [], items: [] },
  n3: {
    shop: { bridge_id: 'CBMODELS1', currency_code: SAMPLE_CCY },
    groups: [],
    items: [
      { item_id: 'm1', item_data: { name: 'Paint tin', unit: 'tin', price: 100, avail: { qty: 80, as_of: '2026-08-08' } } },
      { item_id: 'm2', item_data: { name: 'Sand', unit: 'kg', price: 20, order: { model: 'measure', step: 0.5 } } },
      { item_id: 'm3', item_data: { name: 'Bolts', unit: 'box', price: 12, order: { model: 'pack', step: 12 } } },
      { item_id: 'm4', item_data: { name: 'Cable', unit: 'm', price: 9, order: { model: 'range', min: 5, max: 500, step: 5 } } },
      { item_id: 'm5', item_data: { name: 'Site survey', unit: 'visit', price: 2500, order: { model: 'pick' } } },
      { item_id: 'm6', item_data: { name: 'Reclaimed teak', unit: 'cft', price: 900, order: { model: 'offer', price_min: 700, price_max: 1100 } } }
    ]
  }
};
var labState = { st: null, q: '', step: 0, by: '', addr: '', note: '' };
var STEPS = [{ n: 'Items' }, { n: 'Details' }, { n: 'Review' }]; /* three — the store IS the recipient */

function isMe() {
  return labState.st && labState.st.id === MY_STORE_ID;
}

/** start the sample cart on the chosen store's catalogue, and tell it where to draw its list and total */
function armCart() {
  CBCart.init('net', labState.st ? CATS[labState.st.id] : { items: [], groups: [] }, {
    listEl: 'list',
    barEl: 'cartbar',
    popupEl: 'cartov',
    popupBodyEl: 'cartovc',
    popupClass: 'cbcart-ov',
    accent: '#3F66A6',
    soft: '#eef4ff',
    from: labState.st ? labState.st.name : '',
    cartTitle: 'Your request',
    noCatalogue: 'This store has published nothing you can see.',
    // ⚠️ The ONE screen that asks for stock. Everywhere else hideAvail stays true (its default), so no other
    // catalogue grows an 'avl —' on every row for a report it never claimed to make.
    hideAvail: false,
    staleDays: 14,
    checkoutLabel: 'Check out →',
    onCheckout: function () {
      goToStep(1);
    }
  });
}
function pick(id) {
  labState.st = STORES.filter(function (item) {
    return item.id === id;
  })[0];
  labState.step = 0;
  CBCart.close('net');
  armCart();
  paint();
}
function netSearch(v) {
  labState.q = v;
  paintList();
}
function goToStep(i) {
  if (i < 0 || i >= STEPS.length) return;
  labState.step = i;
  var node = document.getElementById('rbody');
  if (node) node.scrollTop = 0;
  paint();
}
function openOv() {
  document.getElementById('ovc').innerHTML = ovHTML();
  document.getElementById('ov').className = 'ov on';
}
function closeOv() {
  document.getElementById('ov').className = 'ov';
}
CBSheetKeys.exitWhen('ov', closeOv, function () { return document.getElementById('ov').className.indexOf('on') > 0; }); /* Escape closes the box (ACC-466) */

/** draw the store list, filtered by the search words */
function paintList() {
  var query = labState.q.trim().toLowerCase();
  var list = STORES.filter(function (item) {
    return !query || (item.name + ' ' + item.bid + ' ' + item.city).toLowerCase().indexOf(query) >= 0;
  });
  document.getElementById('stList').innerHTML = list.length
    ? list
        .map(function (item) {
          return (
            '<div data-cbsid="NLB001-C03" role="button" tabindex="0" class="st0' +
            (labState.st && labState.st.id === item.id ? ' on' : '') +
            '" onclick="pick(\'' +
            escJs(item.id) +
            '\')">' +
            '<div class="r1"><b>' +
            esc(item.name) +
            '</b>' +
            (item.id === MY_STORE_ID ? '<span class="tagme">you</span>' : '<span class="km">' + item.km + ' km</span>') +
            '</div>' +
            '<div class="m">' +
            esc(item.city) +
            ' · ' +
            esc(item.purpose) +
            '</div></div>'
          );
        })
        .join('')
    : '<div class="empty" style="padding:22px 12px">No store matches.</div>';
}
/** the chip that names the store whose catalogue is open */
function chipHTML() {
  if (!labState.st) return '';
  return (
    '<div class="chipbar"><div data-cbsid="NLB001-C04" class="chip" onclick="openOv()"><b>' +
    esc(labState.st.name) +
    '</b>' +
    '<span class="id">' +
    esc(labState.st.bid) +
    '</span>' +
    '<span class="id">' +
    esc(labState.st.city) +
    (labState.st.id === MY_STORE_ID ? '' : ' · ' + labState.st.km + ' km') +
    '</span>' +
    /* ⚠️ Said ON the chip, not behind it. Discovering you were ordering from yourself at the Review step is
       discovering it too late. */
    (isMe() ? '<span class="warn">⚠ this is your own store</span>' : '') +
    '<span class="go">Details ›</span></div></div>'
  );
}
/** the step strip above the order screens (empty until a store is chosen) */
function stepsHTML() {
  if (!labState.st) return '';
  return (
    '<div class="steps">' +
    STEPS.map(function (item, index) {
      var cls = index === labState.step ? 'stp0 now' : index < labState.step ? 'stp0 done' : 'stp0';
      return '<div data-cbsid="NLB001-C05" class="' + cls + '"' + (index < labState.step ? ' data-step="' + index + '" onclick="goToStep(+this.dataset.step)" role="button" tabindex="0"' : '') + '>' + (index < labState.step ? '✓ ' : '') + item.n + '</div>';
    }).join('') +
    '</div>'
  );
}
/** the item list and its search box, on the chosen store's catalogue */
function stepItems() {
  return (
    (isMe() ? '<div class="note">⚠ This is your own store. You cannot send yourself a request — pick another store on the left.</div>' : '') +
    '<div id="cartbar">' +
    CBCart.barHTML('net') +
    '</div>' +
    '<input data-cbsid="NLB001-I04" class="srch" placeholder="Search this store’s catalogue…" value="' +
    esc((CBCart.state('net') || {}).q || '') +
    '"' +
    ' oninput="CBCart.search(\'net\',this.value)">' +
    '<div id="list">' +
    CBCart.listHTML('net') +
    '</div>'
  );
}
/** step 2: who needs it by when, where to deliver, and the instructions */
function stepDetails() {
  return (
    '<div class="sec">Your request to ' +
    esc(labState.st.name) +
    '</div>' +
    '<div class="two"><div><label class="fl">Needed by</label><input data-cbsid="NLB001-I05" class="inp" type="date" value="' +
    esc(labState.by) +
    '" oninput="labState.by=this.value"></div>' +
    '<div><label class="fl">Deliver to</label><input data-cbsid="NLB001-I06" class="inp" value="' +
    esc(labState.addr) +
    '" placeholder="site / address" oninput="labState.addr=this.value"></div></div>' +
    '<label class="fl">Note</label><input data-cbsid="NLB001-I07" class="inp" value="' +
    esc(labState.note) +
    '" placeholder="instructions" oninput="labState.note=this.value">' +
    /* Same rail as any other chit — nothing separate is invented for "internal" movement, or it stops being
       reconcilable against everything else. */
    '<div class="note">This goes as an ordinary chit: it lands in their Task list and can be disputed like any other.</div>'
  );
}
/** one line of the review: quantity, unit, name, the offer against the asking price when there is one, and the line total */
function reviewItemRow(item) {
  return (
    '<div class="r"><span class="k">' +
    item.qty +
    ' × ' +
    esc(item.unit) +
    '</span><span style="flex:1">' +
    esc(item.name) +
    (item.offered
      ? '<span style="color:#6a707a;font-size:11.5px"> · your offer ' +
        CBCart.fmt('net', item.unit_price) +
        ' <span style="text-decoration:line-through;opacity:.6">' +
        CBCart.fmt('net', item.asking_price) +
        '</span></span>'
      : '') +
    '</span><b>' +
    (item.line_total == null ? '—' : CBCart.fmt('net', item.line_total)) +
    '</b></div>'
  );
}
/** step 3: the review - the store, the items with their total, the details, and the currency note */
function stepReview() {
  var cartTotal = CBCart.total('net'),
    list = CBCart.selected('net');
  return (
    '<div class="rev"><div class="h">To<span class="e">fixed — this is their request</span></div>' +
    '<div class="r"><b>' +
    esc(labState.st.name) +
    '</b>&nbsp;<span class="k" style="min-width:0">' +
    esc(labState.st.bid) +
    ' · ' +
    esc(labState.st.city) +
    '</span></div></div>' +
    '<div class="rev"><div class="h">Items · ' +
    list.length +
    '<span data-cbsid="NLB001-C06" class="e" role="button" tabindex="0" aria-label="Change the items" onclick="goToStep(0)">Change</span></div>' +
    list.map(reviewItemRow).join('') +
    '<div class="tot"><span style="flex:1">' +
    (cartTotal.offered ? 'Total at your offer' : 'Total') +
    '</span>' +
    '<span>' +
    (cartTotal.amount ? CBCart.fmt('net', cartTotal.amount) + (cartTotal.partial ? '+' : '') : '—') +
    '</span></div></div>' +
    (cartTotal.offered ? '<div class="note">This contains an OFFER — your price, not theirs.</div>' : '') +
    '<div class="rev"><div class="h">Details<span data-cbsid="NLB001-C07" class="e" role="button" tabindex="0" aria-label="Change the details" onclick="goToStep(1)">Change</span></div>' +
    '<div class="r"><span class="k">Needed by</span><span>' +
    (labState.by ? esc(labState.by) : '—') +
    '</span></div>' +
    '<div class="r"><span class="k">Deliver to</span><span>' +
    (labState.addr ? esc(labState.addr) : '—') +
    '</span></div>' +
    '<div class="r"><span class="k">Note</span><span>' +
    (labState.note ? esc(labState.note) : '—') +
    '</span></div></div>' +
    /* Money is stamped per entity and NEVER converted. A store trading in another currency shows its own. */
    '<div class="note">Their price, in their currency, exactly as their catalogue states it. Nothing is converted.</div>'
  );
}
/** the store card that opens over the list: its name, id, city, distance and purpose */
function ovHTML() {
  var chosenStore = labState.st;
  return (
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:9px"><b style="font-size:17px;flex:1">' +
    esc(chosenStore.name) +
    '</b>' +
    '<button data-cbsid="NLB001-B05" onclick="closeOv()" style="border:0;background:none;font-size:22px;color:var(--grey);cursor:pointer">×</button></div>' +
    (chosenStore.id === MY_STORE_ID ? '<div class="note">⚠ This is your own store.</div>' : '') +
    '<div class="kv"><b>User ID</b><span style="font-family:ui-monospace,Menlo,monospace">' +
    esc(chosenStore.bid) +
    '</span></div>' +
    '<div class="kv"><b>Place</b><span>' +
    esc(chosenStore.city) +
    (chosenStore.id === MY_STORE_ID ? '' : ' · ' + chosenStore.km + ' km away') +
    '</span></div>' +
    '<div class="kv"><b>Purpose</b><span>' +
    esc(chosenStore.purpose) +
    '</span></div>'
  );
}
function blockedBecause() {
  if (!labState.st) return 'Pick a store.';
  if (isMe()) return 'This is your own store — pick another.';
  if (labState.step === 0 && !CBCart.lines('net')) return 'Add at least one item.';
  if (labState.step === 2 && !CBCart.lines('net')) return 'No items.';
  return null;
}
/** the footer: Back and the next button, which says why it is off when the step is not ready */
function paintFoot() {
  if (!labState.st) {
    document.getElementById('rfoot').innerHTML = '';
    return;
  }
  var last = labState.step === STEPS.length - 1,
    reason = blockedBecause();
  document.getElementById('rfoot').innerHTML =
    (labState.step ? '<button data-cbsid="NLB001-B06" data-step="' + (labState.step - 1) + '" onclick="goToStep(+this.dataset.step)"><span class=arw>←</span> Back</button>' : '<button data-cbsid="NLB001-B07" onclick="openOv()">Store details</button>') +
    '<button data-cbsid="NLB001-B08">Save draft</button>' +
    '<button data-cbsid="NLB001-B09" class="pri"' +
    (reason ? ' disabled title="' + esc(reason) + '"' : '') +
    ' onclick="' +
    (last ? "alert('Sample only: nothing was sent.')" : 'goToStep(' + (labState.step + 1) + ')') +
    '">' +
    (last ? 'Send request to ' + esc(labState.st.name) : labState.step === 0 ? 'Check out <span class=arw>→</span>' : 'Review <span class=arw>→</span>') +
    '</button>';
}
/** draw the whole page for the current step */
function paint() {
  paintList();
  document.getElementById('chipbar').innerHTML = chipHTML();
  document.getElementById('steps').innerHTML = stepsHTML();
  document.getElementById('rbody').innerHTML = !labState.st
    ? '<div class="empty"><div class="big">🔗</div>Pick a store on the left.<br>Its catalogue opens here, ready to request.</div>'
    : labState.step === 0
      ? stepItems()
      : labState.step === 1
        ? stepDetails()
        : stepReview();
  paintFoot();
}
/** the shop's currency code from the entity answer: its own, else the one list's for its country, else '' */
function shopCurrencyOf(answer) {
  var entity = answer.entity || answer;
  var cc = String(entity.country_code || entity.country || '').toUpperCase();
  return String(entity.currency_code || '').toUpperCase() || CBSample.forCountry(cc).ccy || '';
}
/** the shop's own country and currency from the entity answer, applied to every sample catalogue and the open cart */
function giveSamplesCurrency(body) {
  var ccy = shopCurrencyOf((body && body.data) || body || {});
  if (!ccy) return;
  SAMPLE_CCY = ccy;
  Object.keys(CATS).forEach(function (key) { CATS[key].shop.currency_code = ccy; });
  armCart();
}
/** read the shop's country from /api/entities/me and give the sample stores THAT country's currency (CBSample, the one list); signed out or no country = bare amounts */
function sampleMoneyFromShop() {
  var token = null;
  try { token = (JSON.parse(localStorage.getItem('cb_sess') || 'null') || {}).token || null; } catch (failure) { token = null; if (typeof cbQuiet === 'function') cbQuiet('network design: the saved sign-in could not be read, the sample stays money-less', failure); }
  var api = cbApiParam(new URLSearchParams(location.search).get('api')) || window.CB_API; /* SEC 1129: a foreign ?api= is ignored */
  if (!token || !api || typeof CBSample === 'undefined') return;
  fetch(api + '/api/entities/me', { headers: { Authorization: 'Bearer ' + token } }).then(function (reply) { return reply.ok ? reply.json() : null; }).then(giveSamplesCurrency).catch(function (failure) { /* the sample stays money-less */ if (typeof cbQuiet === 'function') cbQuiet('network design: the shop country was not read, the sample stays money-less', failure); });
}

armCart();
sampleMoneyFromShop();
paint();

/* ── SMOKE TEST — this screen's own rules; the cart's are in scripts/cart-ui.test.mjs ── */
(function () {
  var count = 0,
    ok = function (n, c) {
      console.log((c ? '  ok   ' : '  FAIL ') + n);
      if (!c) count++;
    };
  console.log('%cnetwork-design mock', 'font-weight:bold');
  ok('nothing picked → cannot proceed', blockedBecause() === 'Pick a store.');
  pick('n1');
  ok('picking a store lands ON its catalogue at step 1', labState.step === 0 && CBCart.rows('net').length === 5);
  ok('…and refuses to move on with an empty cart', blockedBecause() === 'Add at least one item.');
  CBCart.add('net', 'e1');
  CBCart.add('net', 'e1');
  ok('the shared cart is doing the counting', CBCart.lines('net') === 1 && CBCart.units('net') === 2);
  ok('★ THREE steps — the store IS the recipient', STEPS.length === 3);
  CBCart.open('net');
  ok('clicking the cart opens the popup', CBCart.state('net').open === true);
  CBCart.checkout('net');
  ok('checkout advances THIS screen to Details', labState.step === 1);
  pick('n0');
  ok('★★ your OWN store is refused — that is a mistake, not a transfer', blockedBecause() === 'This is your own store — pick another.');
  pick('n2');
  ok('a store with nothing published says so', CBCart.rows('net').length === 0);
  pick('n1');
  ok('★★ switching store starts an empty cart — a request belongs to ONE store', CBCart.lines('net') === 0);
  /* Availability now rides ON the row, from the helper — one short fragment, no second panel. These read the
     rendered list, which is what a person actually sees, rather than a formatter this screen no longer owns. */
  var html = CBCart.listHTML('net');
  ok('★ a reported quantity shows compactly, with its date', html.indexOf('avl 40') >= 0 && html.indexOf('dt 08 Aug') >= 0);
  /* ⚠️ Checked ONE ITEM AT A TIME. Asserting "the page never says avl 0" is wrong on a list that legitimately
     contains a zero — the distinction is per row, so the test has to be per row too. */
  var only = function (it) {
    CBCart.init('probe', { shop: { bridge_id: 'P' }, items: [it], groups: [] }, { hideAvail: false });
    return CBCart.listHTML('probe');
  };
  var never = only(CATS.n1.items[2]); /* Primer Base — never reported */
  ok('★★ a store that never reported reads "avl —", NEVER "avl 0"', never.indexOf('avl —') >= 0 && never.indexOf('avl 0') < 0);
  ok('★ a real zero IS shown as zero', only(CATS.n1.items[1]).indexOf('avl 0') >= 0);
  ok('★ an old report is marked, not presented as current', html.indexOf('⚠') >= 0);
  ok(
    '★★ and it is HIDDEN elsewhere — a supplier catalogue grows no "avl" it never claimed',
    (CBCart.init('other', CATS.n1, {}), CBCart.listHTML('other').indexOf('avl') < 0)
  );
  pick('n3');
  ok('★ the order models work here too — range lands on its minimum', (CBCart.add('net', 'm4'), CBCart.qtyOf('net', 'm4') === 5));
  CBCart.setOffer('net', 'm6', 850);
  CBCart.add('net', 'm6');
  ok(
    '★★ an offer reaches the money on this screen as well',
    CBCart.selected('net').find(function (item) {
      return item.item_id === 'm6';
    }).unit_price === 850
  );
  CBCart.clear('net');
  labState.st = null;
  labState.step = 0;
  armCart();
  paint();
  console.log(count ? '  ' + count + ' FAILED' : '  all passed');
})();
