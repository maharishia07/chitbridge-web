/* supplier-design-page.js — The paper drawing of the Suppliers order: three mock steps: the page's own code.
 * ID        SPD001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      the mock order drawing
 * CALLED BY supplier-design.html (<script src>, the page's last script)
 * FLOW      page loads → this file draws and wires it
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
var SUPS = [
  { id: 's1', name: 'Beta Fresh', bid: 'CBVVGJCXHU', cat: 'paints', clear: { out: 35, met: 0 }, notes: 'contact: Ravi · 30-day terms' },
  { id: 's2', name: 'Gamma Reg', bid: 'CBGEJEFX7M', cat: 'hardware', clear: null, notes: '' },
  { id: 's3', name: 'North Depot', bid: 'CBNORTH01', cat: 'consumables', clear: { out: 2, met: 2 }, notes: '' },
  /* Every ORDER MODEL on one screen, so each can be clicked and compared. The catalogue DECLARES; the cart obeys. */
  { id: 's4', name: 'Model Yard (all 6 order models)', bid: 'CBMODELS1', cat: 'demo', clear: null, notes: 'one item per model' }
];
var CATS = {
  s1: {
    shop: { bridge_id: 'CBVVGJCXHU', currency_code: 'INR' },
    items: [
      { item_id: 'a1', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 950 } },
      { item_id: 'a2', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 3400 } },
      { item_id: 'a3', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 7900 } },
      { item_id: 'a4', item_data: { name: 'Primer Base', unit: 'L', price: 650 } },
      { item_id: 'a5', item_data: { name: 'Ikkat Textured', unit: 'L', price: 1100 } },
      { item_id: 'a6', item_data: { name: 'Wall Putty 20kg', unit: 'bag' } }
    ],
    groups: [
      {
        label: 'Tussar Emulsion',
        options: { Size: ['1L', '4L', '10L'] },
        lines: [
          { item_id: 'a1', variant: '1L' },
          { item_id: 'a2', variant: '4L' },
          { item_id: 'a3', variant: '10L' }
        ]
      }
    ]
  },
  s2: {
    shop: { bridge_id: 'CBGEJEFX7M', currency_code: 'INR' },
    items: [
      { item_id: 'b1', item_data: { name: 'M8 Bolt', unit: 'box', price: 220 } },
      { item_id: 'b2', item_data: { name: 'Sandpaper 120', unit: 'sheet', price: 12 } }
    ],
    groups: []
  },
  s3: { shop: { bridge_id: 'CBNORTH01', currency_code: 'INR' }, items: [], groups: [] },
  s4: {
    shop: { bridge_id: 'CBMODELS1', currency_code: 'INR' },
    groups: [],
    items: [
      { item_id: 'm1', item_data: { name: 'Paint tin', unit: 'tin', price: 100 } },
      { item_id: 'm2', item_data: { name: 'Sand', unit: 'kg', price: 20, order: { model: 'measure', step: 0.5 } } },
      { item_id: 'm3', item_data: { name: 'Bolts', unit: 'box', price: 12, order: { model: 'pack', step: 12 } } },
      { item_id: 'm4', item_data: { name: 'Cable', unit: 'm', price: 9, order: { model: 'range', min: 5, max: 500, step: 5 } } },
      { item_id: 'm5', item_data: { name: 'Site survey', unit: 'visit', price: 2500, order: { model: 'pick' } } },
      { item_id: 'm6', item_data: { name: 'Reclaimed teak', unit: 'cft', price: 900, order: { model: 'offer', price_min: 700, price_max: 1100 } } }
    ]
  }
}; /* nothing published — honest empty */

var draft = { sup: null, q: '', step: 0, by: '', addr: '', note: '' };
/* ⭐ Three steps. No "To" — on a supplier order the recipient was never a question. */
var STEPS = [{ n: 'Items' }, { n: 'Details' }, { n: 'Review' }];

/* ── the ONE place this screen configures the shared cart ── */
function armCart() {
  CBCart.init('sup', draft.sup ? CATS[draft.sup.id] : { items: [], groups: [] }, {
    listEl: 'list',
    barEl: 'cartbar',
    popupEl: 'cartov',
    popupBodyEl: 'cartovc',
    popupClass: 'cbcart-ov',
    symbol: '₹',
    accent: '#3F66A6',
    soft: '#eef4ff',
    from: draft.sup ? draft.sup.name : '',
    cartTitle: 'Your order',
    noCatalogue: 'They have not published a catalogue.',
    checkoutLabel: 'Check out →',
    onCheckout: function () {
      goToStep(1);
    } /* the helper hands over; THIS screen decides what next means */
  });
}
/** choose one supplier on the list and show its step */
function pick(id) {
  /* ⚠️ Switching supplier empties the cart — an order belongs to ONE party, and Beta's lines mean nothing to Gamma.
     cart-ui does this by itself: a different catalogue signature starts a new cart. */
  draft.sup = SUPS.filter(function (item) {
    return item.id === id;
  })[0];
  draft.step = 0;
  CBCart.close('sup');
  armCart();
  paint();
}
/** the supplier list search box: keep the words and redraw the list */
function supSearch(text) {
  draft.q = text;
  paintList();
}
function goToStep(i) {
  if (i < 0 || i >= STEPS.length) return;
  draft.step = i;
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

/** draws the supplier list, filtered by the search words */
function paintList() {
  var query = draft.q.trim().toLowerCase();
  var list = SUPS.filter(function (item) {
    return !query || (item.name + ' ' + item.bid + ' ' + item.cat).toLowerCase().indexOf(query) >= 0;
  });
  document.getElementById('supList').innerHTML = list.length
    ? list
        .map(function (item) {
          return (
            '<div data-cbsid="OWN006-B01" role="button" tabindex="0" class="sup' +
            (draft.sup && draft.sup.id === item.id ? ' on' : '') +
            '" data-id="' +
            item.id +
            '" onclick="pick(this.dataset.id)">' +
            '<span class="nm"><b>' +
            esc(item.name) +
            '</b><span>' +
            esc(item.bid) +
            '</span></span>' +
            (item.clear && item.clear.out > item.clear.met ? '<span class="pill w">!</span>' : '<span class="pill">catalogue</span>') +
            '</div>'
          );
        })
        .join('')
    : '<div class="empty" style="padding:22px 12px">No supplier matches.</div>';
}
/** the chip of the chosen supplier, with a warning when clearances are outstanding */
function chipHTML() {
  if (!draft.sup) return '';
  var clearance = draft.sup.clear,
    behind = clearance && clearance.out > clearance.met;
  return (
    '<div class="chipbar"><div data-cbsid="OWN006-C03" class="chip" onclick="openOv()"><b>' +
    esc(draft.sup.name) +
    '</b>' +
    '<span class="id">' +
    esc(draft.sup.bid) +
    '</span>' +
    (behind ? '<span class="warn">⚠ ' + clearance.out + ' clearances outstanding</span>' : '') +
    '<span class="go">Details ›</span></div></div>'
  );
}
/** the step strip above the order screens (empty until a supplier is chosen) */
function stepsHTML() {
  if (!draft.sup) return '';
  return (
    '<div class="steps">' +
    STEPS.map(function (item, index) {
      var stateClass = index === draft.step ? 'st now' : index < draft.step ? 'st done' : 'st';
      return '<div data-cbsid="OWN006-B02" class="' + stateClass + '"' + (index < draft.step ? ' data-step="' + index + '" onclick="goToStep(+this.dataset.step)" role="button" tabindex="0"' : '') + '>' + (index < draft.step ? '✓ ' : '') + item.n + '</div>';
    }).join('') +
    '</div>'
  );
}
/** the Items step: the search box and the supplier's catalogue list */
function stepItems() {
  return (
    '<div id="cartbar">' +
    CBCart.barHTML('sup') +
    '</div>' +
    '<input data-cbsid="OWN006-I02" class="srch" placeholder="Search their catalogue…" value="' +
    esc((CBCart.state('sup') || {}).q || '') +
    '"' +
    ' oninput="CBCart.search(\'sup\',this.value)">' +
    '<div id="list">' +
    CBCart.listHTML('sup') +
    '</div>'
  );
}
/** the Details step: needed-by date, address and a note */
function stepDetails() {
  return (
    '<div class="sec">Your order to ' +
    esc(draft.sup.name) +
    '</div>' +
    '<div class="two"><div><label class="fl">Needed by</label><input data-cbsid="OWN006-I03" class="inp" type="date" value="' +
    esc(draft.by) +
    '" oninput="draft.by=this.value"></div>' +
    '<div><label class="fl">Deliver to</label><input data-cbsid="OWN006-I04" class="inp" value="' +
    esc(draft.addr) +
    '" placeholder="site / address" oninput="draft.addr=this.value"></div></div>' +
    '<label class="fl">Note</label><input data-cbsid="OWN006-I05" class="inp" value="' +
    esc(draft.note) +
    '" placeholder="instructions" oninput="draft.note=this.value">' +
    '<div class="note">Asked for, not agreed — ' +
    esc(draft.sup.name) +
    ' confirms the date and the price.</div>'
  );
}
/** the fixed "To" block: this is their order */
function reviewSupplierHTML() {
  return (
    '<div class="rev"><div class="h">To<span class="e">fixed — this is their order</span></div>' +
    '<div class="r"><b>' +
    esc(draft.sup.name) +
    '</b>&nbsp;<span class="k" style="min-width:0">' +
    esc(draft.sup.bid) +
    '</span></div></div>'
  );
}
/** the buyer's offer beside the seller's asking price, when the line was offered against */
function offerNoteHTML(item) {
  if (!item.offered) return '';
  return (
    '<span style="color:#6a707a;font-size:11.5px"> · your offer ' +
    CBCart.fmt('sup', item.unit_price) +
    ' <span style="text-decoration:line-through;opacity:.6">' +
    CBCart.fmt('sup', item.asking_price) +
    '</span></span>'
  );
}
/** ⚠️ line_total comes FROM THE HELPER. This screen used to recompute it from the catalogue price and so
    ignored the buyer's offer entirely — the review showed the seller's ask on a line that had been offered
    against. Anything that shows money asks cart-ui which price counts. */
function itemRowHTML(item) {
  return (
    '<div class="r"><span class="k">' +
    item.qty +
    ' × ' +
    esc(item.unit) +
    '</span>' +
    '<span style="flex:1">' +
    esc(item.name) +
    offerNoteHTML(item) +
    '</span>' +
    '<b>' +
    (item.line_total == null ? '—' : CBCart.fmt('sup', item.line_total)) +
    '</b></div>'
  );
}
/** the items block: its rows, the total (at the offer when any line was offered) and the offer note */
function reviewItemsHTML(list, totals) {
  return (
    '<div class="rev"><div class="h">Items · ' +
    list.length +
    '<span data-cbsid="OWN006-B03" class="e" role="button" tabindex="0" aria-label="Change the items" onclick="goToStep(0)">Change</span></div>' +
    list.map(itemRowHTML).join('') +
    '<div class="tot"><span style="flex:1">' +
    (totals.offered ? 'Total at your offer' : 'Total') +
    '</span>' +
    '<span>' +
    (totals.amount ? CBCart.fmt('sup', totals.amount) + (totals.partial ? '+' : '') : '—') +
    '</span></div></div>' +
    (totals.offered ? '<div class="note">This contains an OFFER — your price, not theirs. They accept or counter; nothing is agreed yet.</div>' : '')
  );
}
/** one label and value row of the details block (a dash when the value is empty) */
function detailRowHTML(label, value) {
  return '<div class="r"><span class="k">' + label + '</span><span>' + (value ? esc(value) : '—') + '</span></div>';
}
/** the details block: needed by, deliver to, note */
function reviewDetailsHTML() {
  return (
    '<div class="rev"><div class="h">Details<span data-cbsid="OWN006-B04" class="e" role="button" tabindex="0" aria-label="Change the details" onclick="goToStep(1)">Change</span></div>' +
    detailRowHTML('Needed by', draft.by) +
    detailRowHTML('Deliver to', draft.addr) +
    detailRowHTML('Note', draft.note) +
    '</div>'
  );
}
/** the Review step: the supplier, the items with the total, and the details */
function stepReview() {
  var totals = CBCart.total('sup'),
    list = CBCart.selected('sup');
  return reviewSupplierHTML() + reviewItemsHTML(list, totals) + reviewDetailsHTML() + '<div class="note">Their price, as their catalogue states it. They reprice on receipt — this is a request.</div>';
}
/** the supplier's details box: legal name, user id, category, notes and the clearance status */
function ovHTML() {
  var supplier = draft.sup,
    clearance = supplier.clear,
    behind = clearance && clearance.out > clearance.met;
  return (
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:9px"><b style="font-size:17px;flex:1">' +
    esc(supplier.name) +
    '</b>' +
    '<button data-cbsid="OWN006-B05" onclick="closeOv()" style="border:0;background:none;font-size:22px;color:var(--grey);cursor:pointer">×</button></div>' +
    (behind
      ? '<div class="note">⚠ ' + clearance.out + ' clearance(s) outstanding · ' + clearance.met + '/' + clearance.out + ' met — status only, their evidence stays theirs.</div>'
      : '') +
    '<div class="kv"><b>Legal name</b><span>' +
    esc(supplier.name) +
    '</span></div>' +
    '<div class="kv"><b>User ID</b><span style="font-family:ui-monospace,Menlo,monospace">' +
    esc(supplier.bid) +
    '</span></div>' +
    '<div class="kv"><b>Category</b><span>' +
    esc(supplier.cat || '—') +
    '</span></div>' +
    '<div class="kv"><b>Notes</b><span>' +
    esc(supplier.notes || '—') +
    '</span></div>'
  );
}
/** the block rule of each step, by step number: Items · Details (none) · Review */
var BLOCKS = [
  function () {
    return CBCart.lines('sup') ? null : 'Add at least one item.';
  },
  null,
  function () {
    return CBCart.lines('sup') ? null : 'No items.';
  }
];
/** the words that say why Next is blocked on this step, or null when it may go on */
function blockedBecause() {
  if (!draft.sup) return 'Pick a supplier.';
  var rule = BLOCKS[draft.step];
  return rule ? rule() : null;
}
/** the footer: Back or Their details, Save draft, and Check out / Review / Send order */
function paintFoot() {
  if (!draft.sup) {
    document.getElementById('rfoot').innerHTML = '';
    return;
  }
  var last = draft.step === STEPS.length - 1,
    reason = blockedBecause();
  document.getElementById('rfoot').innerHTML =
    (draft.step ? '<button data-cbsid="OWN006-B06" data-step="' + (draft.step - 1) + '" onclick="goToStep(+this.dataset.step)"><span class=arw>←</span> Back</button>' : '<button data-cbsid="OWN006-B07" onclick="openOv()">Their details</button>') +
    '<button data-cbsid="OWN006-B08">Save draft</button>' +
    '<button data-cbsid="OWN006-B09" class="pri"' +
    (reason ? ' disabled title="' + esc(reason) + '"' : '') +
    ' data-last="' + last + '" data-step="' + (draft.step + 1) + '" onclick="footNext(this)">' +
    (last ? 'Send order to ' + esc(draft.sup.name) : draft.step === 0 ? 'Check out <span class=arw>→</span>' : 'Review <span class=arw>→</span>') +
    '</button>';
}
/** the right-hand footer button was pressed: on the last step the mock says it sent, else go to the next step */
function footNext(button) {
  if (button.dataset.last === 'true') alert('(mock) order sent');
  else goToStep(+button.dataset.step);
}
/** the body of each step, by step number */
var BODIES = [stepItems, stepDetails, stepReview];
/** draws the whole mock: the list, the supplier chip, the step strip, the step body and the footer */
function paint() {
  paintList();
  document.getElementById('chipbar').innerHTML = chipHTML();
  document.getElementById('steps').innerHTML = stepsHTML();
  document.getElementById('rbody').innerHTML = !draft.sup
    ? '<div class="empty"><div class="big">🏭</div>Pick a supplier on the left.<br>Their catalogue opens here, ready to order.</div>'
    : BODIES[draft.step]();
  paintFoot();
}
armCart();
paint();

/* ── SMOKE TEST — this screen's own rules. The cart's rules are covered by scripts/cart-ui.test.mjs. ── */
/** the smoke test's checker: prints ok or FAIL for one rule and counts the failures in tally.failed */
function makeChecker(tally) {
  return function (words, passed) {
    console.log((passed ? '  ok   ' : '  FAIL ') + words);
    if (!passed) tally.failed++;
  };
}
/** smoke part 1: picking a supplier, the shared cart, the steps, switching supplier and the search */
function smokeFlow(ok) {
  ok('nothing picked → cannot proceed', blockedBecause() === 'Pick a supplier.');
  pick('s1');
  ok('picking a supplier lands ON their catalogue at step 1', draft.step === 0 && CBCart.rows('sup').length === 7);
  ok('…and still refuses to move on with an empty cart', blockedBecause() === 'Add at least one item.');
  CBCart.add('sup', 'a1');
  CBCart.add('sup', 'a1');
  CBCart.add('sup', 'a4');
  ok('the shared cart is doing the counting', CBCart.lines('sup') === 2 && CBCart.units('sup') === 3);
  ok('★ THREE steps — no "To", the supplier IS the recipient', STEPS.length === 3);
  CBCart.open('sup');
  ok('★ clicking the cart opens the popup', CBCart.state('sup').open === true);
  CBCart.checkout('sup');
  ok('★ checking out from the popup advances THIS screen to Details', draft.step === 1 && CBCart.state('sup').open === false);
  goToStep(2);
  ok('review is reachable and sendable', draft.step === 2 && blockedBecause() === null);
  pick('s2');
  ok('★★ switching supplier starts an empty cart — an order belongs to one party', CBCart.lines('sup') === 0 && draft.step === 0);
  pick('s3');
  ok('a supplier with no catalogue says so', CBCart.rows('sup').length === 0);
  pick('s1');
  CBCart.search('sup', 'primer');
  ok(
    'search narrows their catalogue',
    CBCart.rows('sup').filter(function (item) {
      return item.type === 'line';
    }).length === 1
  );
  CBCart.search('sup', '');
}
/** smoke part 2: the model yard — each order model declares its rule and the cart obeys */
function smokeModels(ok) {
  pick('s4');
  ok('★ the model yard offers one item per order model', CBCart.rows('sup').length === 6);
  CBCart.add('sup', 'm4');
  ok('★ range lands on its declared minimum', CBCart.qtyOf('sup', 'm4') === 5);
  CBCart.setQty('sup', 'm4', '3');
  ok('★★ below the minimum is refused, not raised', CBCart.qtyOf('sup', 'm4') === 0);
  CBCart.add('sup', 'm3');
  ok('★ pack adds a whole pack of 12', CBCart.qtyOf('sup', 'm3') === 12);
  CBCart.add('sup', 'm5');
  CBCart.add('sup', 'm5');
  ok('★★ pick stays at one however often it is pressed', CBCart.qtyOf('sup', 'm5') === 1);
  CBCart.clear('sup');
  draft.sup = null;
  draft.step = 0;
  armCart();
  paint();
}
(function () {
  var tally = { failed: 0 },
    ok = makeChecker(tally);
  console.log('%csupplier-design mock', 'font-weight:bold');
  smokeFlow(ok);
  smokeModels(ok);
  console.log(tally.failed ? '  ' + tally.failed + ' FAILED' : '  all passed');
})();
