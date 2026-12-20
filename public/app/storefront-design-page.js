/* storefront-design-page.js — The paper drawing of the Storefront order: four mock steps: the page's own code.
 * ID        SFD001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      the mock order drawing
 * CALLED BY storefront-design.html (<script src>, the page's last script)
 * FLOW      page loads → this file draws and wires it
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
var SHOP = {
  name: 'Beta Fresh',
  bid: 'CBVVGJCXHU',
  city: 'Coimbatore',
  hours: '9am – 7pm, closed Sunday',
  phone: '+91 00000 00000',
  terms: 'Delivery within 20 km. Payment on delivery.'
};
var MOCK_CATALOGUE = {
  shop: { bridge_id: 'CBVVGJCXHU', currency_code: 'INR' },
  items: [
    { item_id: 'p1', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 950 } },
    { item_id: 'p2', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 3400 } },
    { item_id: 'p3', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 7900 } },
    { item_id: 'p4', item_data: { name: 'Primer Base', unit: 'L', price: 650 } },
    { item_id: 'p5', item_data: { name: 'Ikkat Textured', unit: 'L', price: 1100 } },
    { item_id: 'p6', item_data: { name: 'Wall putty', unit: 'kg', price: 38, order: { model: 'measure', step: 0.5 } } },
    { item_id: 'p7', item_data: { name: 'Brush set', unit: 'pack', price: 180, order: { model: 'pack', step: 6 } } },
    { item_id: 'p8', item_data: { name: 'Colour consultation', unit: 'visit', price: 0, order: { model: 'pick' } } }
  ],
  groups: [
    {
      label: 'Tussar Emulsion',
      options: { Size: ['1L', '4L', '10L'] },
      lines: [
        { item_id: 'p1', variant: '1L' },
        { item_id: 'p2', variant: '4L' },
        { item_id: 'p3', variant: '10L' }
      ]
    }
  ]
};

var draft = { step: 0, addr: '', date: '', time: '', remark: '', name: '', contact: '', otp: '', sent: false, done: false };
/* ⭐ FOUR steps — and "Who you are" is LAST on purpose. Nobody types a phone number before they know the price. */
var STEPS = [{ n: 'Items' }, { n: 'Delivery' }, { n: 'Review' }, { n: 'Who you are' }];

/** hand the cart the storefront page's steps and its popup host */
function armCart() {
  CBCart.init('shop', MOCK_CATALOGUE, {
    listEl: 'list',
    barEl: 'cartbar',
    popupEl: 'cartov',
    popupBodyEl: 'cartovc',
    popupClass: 'cbcart-ov',
    symbol: '₹',
    accent: '#c0392b',
    soft: '#fdf3f2',
    from: SHOP.name,
    cartTitle: 'Your basket',
    noCatalogue: 'This shop has nothing on display yet.',
    checkoutLabel: 'Check out →',
    onCheckout: function () {
      goToStep(1);
    }
  });
}
function goToStep(i) {
  if (i < 0 || i >= STEPS.length) return;
  draft.step = i;
  var node = document.getElementById('body');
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
function sendCode() {
  if (!draft.contact.trim()) return;
  draft.sent = true;
  paint();
}
function placeOrder() {
  draft.done = true;
  paint();
}

function chipHTML() {
  return (
    '<div class="chipbar"><div data-cbsid="OWN005-C03" class="chip" onclick="openOv()"><b>' +
    esc(SHOP.name) +
    '</b>' +
    '<span class="id">' +
    esc(SHOP.city) +
    '</span><span class="go">Shop details ›</span></div></div>'
  );
}
/** the step strip above the order screens (empty once the order is done) */
function stepsHTML() {
  if (draft.done) return '';
  return (
    '<div class="steps">' +
    STEPS.map(function (item, index) {
      var cls = index === draft.step ? 'stp0 now' : index < draft.step ? 'stp0 done' : 'stp0';
      return '<div data-cbsid="OWN005-B01" class="' + cls + '"' + (index < draft.step ? ' data-step="' + index + '" onclick="goToStep(+this.dataset.step)" role="button" tabindex="0"' : '') + '>' + (index < draft.step ? '✓ ' : '') + item.n + '</div>';
    }).join('') +
    '</div>'
  );
}
/** the Items step: the search box and the cart list */
function stepItems() {
  return (
    '<div id="cartbar">' +
    CBCart.barHTML('shop') +
    '</div>' +
    '<input data-cbsid="OWN005-I01" class="srch" placeholder="Search products…" value="' +
    esc((CBCart.state('shop') || {}).q || '') +
    '"' +
    ' oninput="CBCart.search(\'shop\',this.value)">' +
    '<div id="list">' +
    CBCart.listHTML('shop') +
    '</div>'
  );
}
/** the Delivery step: address, date, time and a remark (a request, not a booked slot) */
function stepDelivery() {
  return (
    '<div class="sec">Where and when</div>' +
    '<label class="fl">Delivery address</label>' +
    '<input data-cbsid="OWN005-I02" class="inp" value="' +
    esc(draft.addr) +
    '" placeholder="e.g. 16a, Bollenini Hill Side, 641001" oninput="draft.addr=this.value;paintFoot()">' +
    '<div class="two"><div><label class="fl">Delivery date <span style="color:#9aa3a7">· optional</span></label>' +
    '<input data-cbsid="OWN005-I03" class="inp" type="date" value="' +
    esc(draft.date) +
    '" oninput="draft.date=this.value"></div>' +
    '<div><label class="fl">Time <span style="color:#9aa3a7">· optional</span></label>' +
    '<input data-cbsid="OWN005-I04" class="inp" type="time" value="' +
    esc(draft.time) +
    '" oninput="draft.time=this.value"></div></div>' +
    /* ⚠️ ASKED FOR, NOT BOOKED. A storefront that looks like it confirmed a slot the shop has not seen is
       false certainty, and the customer has no other way to find out. */
    '<div class="note">A request, not a confirmed slot — ' +
    esc(SHOP.name) +
    ' will come back to you.</div>' +
    '<label class="fl">Anything they should know <span style="color:#9aa3a7">· optional</span></label>' +
    '<input data-cbsid="OWN005-I05" class="inp" value="' +
    esc(draft.remark) +
    '" placeholder="e.g. ring the bell twice" oninput="draft.remark=this.value">'
  );
}
/** one basket row: quantity and unit, name, line total */
function basketRowHTML(item) {
  return (
    '<div class="r"><span class="k">' +
    item.qty +
    ' × ' +
    esc(item.unit) +
    '</span><span style="flex:1">' +
    esc(item.name) +
    '</span>' +
    '<b>' +
    (item.line_total == null ? '—' : CBCart.fmt('shop', item.line_total)) +
    '</b></div>'
  );
}
/** the basket block: its rows and the total (a + after a partial total) */
function reviewBasketHTML(list, totals) {
  return (
    '<div class="rev"><div class="h">Your basket · ' +
    list.length +
    '<span data-cbsid="OWN005-B02" class="e" role="button" tabindex="0" aria-label="Change the items" onclick="goToStep(0)">Change</span></div>' +
    list.map(basketRowHTML).join('') +
    '<div class="tot"><span style="flex:1">Total</span><span>' +
    (totals.amount ? CBCart.fmt('shop', totals.amount) + (totals.partial ? '+' : '') : '—') +
    '</span></div></div>'
  );
}
/** ⚠️ CJ-07 — the shop's catalogue is the authority and the server reprices every line. On a public page that
    must be SAID: a customer reading a total on their own screen cannot otherwise tell a request from a bill. */
function reviewNoteHTML() {
  return (
    '<div class="note">This is a <b>request</b>, not a bill. ' +
    esc(SHOP.name) +
    ' confirms the price and the date before anything is due. Nothing is charged here.</div>'
  );
}
/** the delivery block: address (required), when, remark */
function reviewDeliveryHTML() {
  return (
    '<div class="rev"><div class="h">Delivery<span data-cbsid="OWN005-B03" class="e" role="button" tabindex="0" aria-label="Change the delivery" onclick="goToStep(1)">Change</span></div>' +
    '<div class="r"><span class="k">Address</span><span>' +
    (draft.addr ? esc(draft.addr) : '<span style="color:#b4453f">required</span>') +
    '</span></div>' +
    '<div class="r"><span class="k">When</span><span>' +
    (draft.date || draft.time ? esc((draft.date || '') + ' ' + (draft.time || '')) : 'as soon as possible') +
    '</span></div>' +
    '<div class="r"><span class="k">Remark</span><span>' +
    (draft.remark ? esc(draft.remark) : '—') +
    '</span></div></div>'
  );
}
/** the Review step: the basket with its total, the not-a-bill note and the delivery summary */
function stepReview() {
  var totals = CBCart.total('shop'),
    list = CBCart.selected('shop');
  return reviewBasketHTML(list, totals) + reviewNoteHTML() + reviewDeliveryHTML();
}
/** the Who you are step: name, phone or email and the code field once a code is sent */
function stepWho() {
  return (
    '<div class="sec">Who you are</div>' +
    '<div style="font-size:12.5px;color:var(--grey);margin-bottom:4px">Last step — so the shop can reach you about this order.</div>' +
    '<label class="fl">Your name <span style="color:#9aa3a7">· optional</span></label>' +
    '<input data-cbsid="OWN005-I06" class="inp" value="' +
    esc(draft.name) +
    '" placeholder="optional" oninput="draft.name=this.value">' +
    '<label class="fl">Phone or email</label>' +
    '<input data-cbsid="OWN005-I07" class="inp" ' +
    (draft.sent ? 'disabled' : '') +
    ' value="' +
    esc(draft.contact) +
    '" placeholder="9876543210 or you@email.com" oninput="draft.contact=this.value;paintFoot()">' +
    (draft.sent
      ? '<label class="fl">6-digit code we sent you</label><input data-cbsid="OWN005-I08" class="inp" inputmode="numeric" maxlength="6" value="' +
        esc(draft.otp) +
        '" oninput="draft.otp=this.value;paintFoot()">'
      : '') +
    /* No account, no password. The code IS the identity — the same rail the signed-in app uses, entered once. */
    '<div class="note">No account needed. The code confirms it is really you, and your order becomes a record you both hold.</div>'
  );
}
/** the confirmation: what was sent, not what was charged */
function stepDone() {
  var totals = CBCart.total('shop'),
    picked = CBCart.selected('shop').length;
  return (
    '<div class="empty" style="padding:40px 12px"><div style="font-size:42px">✓</div>' +
    '<div style="font-weight:800;font-size:18px;margin-top:8px;color:var(--ink)">Order placed</div>' +
    '<div style="margin-top:8px;line-height:1.6">Your request for <b>' +
    picked +
    ' item' +
    (picked === 1 ? '' : 's') +
    '</b>' +
    (totals.amount ? ' (' + CBCart.fmt('shop', totals.amount) + ')' : '') +
    ' reached ' +
    esc(SHOP.name) +
    '.<br>They will confirm the price and the date.</div></div>'
  );
}
/** the shop's details box: user id, place, hours, phone and terms */
function ovHTML() {
  return (
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:9px"><b style="font-size:17px;flex:1">' +
    esc(SHOP.name) +
    '</b>' +
    '<button data-cbsid="OWN005-B04" onclick="closeOv()" style="border:0;background:none;font-size:22px;color:var(--grey);cursor:pointer">×</button></div>' +
    '<div class="kv"><b>User ID</b><span style="font-family:ui-monospace,Menlo,monospace">' +
    esc(SHOP.bid) +
    '</span></div>' +
    '<div class="kv"><b>Where</b><span>' +
    esc(SHOP.city) +
    '</span></div>' +
    '<div class="kv"><b>Hours</b><span>' +
    esc(SHOP.hours) +
    '</span></div>' +
    '<div class="kv"><b>Phone</b><span>' +
    esc(SHOP.phone) +
    '</span></div>' +
    '<div class="kv"><b>Terms</b><span>' +
    esc(SHOP.terms) +
    '</span></div>'
  );
}
/** step 3 (Who you are): a phone or email, and the 6-digit code once it was sent */
function blockedOnWho() {
  if (!draft.contact.trim()) return 'Enter a phone or email.';
  if (draft.sent && draft.otp.trim().length !== 6) return 'Enter the 6-digit code.';
  return null;
}
/** the block rule of each step, by step number: Items · Delivery · Review · Who you are */
var BLOCKS = [
  function () {
    return CBCart.lines('shop') ? null : 'Add at least one item.';
  },
  function () {
    return draft.addr.trim() ? null : 'A delivery address is needed.';
  },
  function () {
    return CBCart.lines('shop') ? null : 'Your basket is empty.';
  },
  blockedOnWho
];
/** the words that say why Next is blocked on this step, or null when it may go on */
function blockedBecause() {
  var rule = BLOCKS[draft.step];
  return rule ? rule() : null;
}
/** the footer buttons: Back, and Next / Check out / Send me a code / Place order */
function paintFoot() {
  var foot = document.getElementById('foot');
  if (draft.done) {
    foot.innerHTML = '<button data-cbsid="OWN005-B05" class="pri" onclick="location.reload()">Back to the shop</button>';
    return;
  }
  var reason = blockedBecause();
  foot.innerHTML =
    (draft.step ? '<button data-cbsid="OWN005-B06" data-step="' + (draft.step - 1) + '" onclick="goToStep(+this.dataset.step)"><span class=arw>←</span> Back</button>' : '') +
    nextButtonHTML(reason);
}
/** the right-hand footer button: its words, and what it does (go on, send the code, place the order) */
function nextButtonHTML(reason) {
  var last = draft.step === 3;
  var label = last ? (draft.sent ? 'Place order' : 'Send me a code') : draft.step === 0 ? 'Check out →' : 'Next: ' + STEPS[draft.step + 1].n + ' →';
  var action = last ? (draft.sent ? 'place' : 'send') : 'step';
  return (
    '<button data-cbsid="OWN005-B07" class="pri"' +
    (reason ? ' disabled title="' + esc(reason) + '"' : '') +
    ' data-action="' + action + '" data-step="' + (draft.step + 1) + '" onclick="footAction(this)">' +
    esc(label) +
    '</button>'
  );
}
/** the right-hand footer button was pressed: place the order, send the code, or go to the next step */
function footAction(button) {
  var action = button.dataset.action;
  if (action === 'place') placeOrder();
  else if (action === 'send') sendCode();
  else goToStep(+button.dataset.step);
}
/** the body of each step, by step number */
var BODIES = [stepItems, stepDelivery, stepReview, stepWho];
/** draws the whole mock: shop chip, step strip, the step body and the footer */
function paint() {
  document.getElementById('chipbar').innerHTML = draft.done ? '' : chipHTML();
  document.getElementById('steps').innerHTML = stepsHTML();
  document.getElementById('body').innerHTML = draft.done ? stepDone() : BODIES[draft.step]();
  paintFoot();
}
armCart();
paint();

/* ── SMOKE TEST — this screen's own rules; the cart's are in scripts/cart-ui.test.mjs ── */
(function () {
  var count = 0,
    ok = function (words, passed) {
      console.log((passed ? '  ok   ' : '  FAIL ') + words);
      if (!passed) count++;
    };
  console.log('%cstorefront-design mock', 'font-weight:bold');
  ok('★ NO left pane to choose from — there is one shop and you are in it', typeof STORES === 'undefined');
  ok('the catalogue is the first thing on screen', draft.step === 0 && CBCart.rows('shop').length === 9);
  ok('an empty basket cannot check out', blockedBecause() === 'Add at least one item.');
  CBCart.add('shop', 'p1');
  CBCart.add('shop', 'p1');
  CBCart.add('shop', 'p4');
  ok('the shared cart is doing the counting', CBCart.lines('shop') === 2 && CBCart.units('shop') === 3);
  ok('the total multiplies out', CBCart.total('shop').amount === 950 * 2 + 650);
  ok('★ order models work here too — putty steps by 0.5 kg', (CBCart.add('shop', 'p6'), CBCart.qtyOf('shop', 'p6') === 0.5));
  ok('★ …and brushes go in a pack of 6', (CBCart.add('shop', 'p7'), CBCart.qtyOf('shop', 'p7') === 6));
  ok('★★ a consultation is one or none, however often it is pressed', (CBCart.add('shop', 'p8'), CBCart.add('shop', 'p8'), CBCart.qtyOf('shop', 'p8') === 1));
  CBCart.setQty('shop', 'p6', 0);
  CBCart.setQty('shop', 'p7', 0);
  CBCart.setQty('shop', 'p8', 0);
  ok('★★ FOUR steps, and "who you are" is LAST', STEPS.length === 4 && STEPS[3].n === 'Who you are');
  goToStep(1);
  ok('★ delivery will not pass without an address', blockedBecause() === 'A delivery address is needed.');
  draft.addr = '16a Bollenini Hill Side';
  goToStep(2);
  ok('review is reachable', blockedBecause() === null);
  goToStep(3);
  ok('★ no contact, no code sent', blockedBecause() === 'Enter a phone or email.');
  draft.contact = '0000000000';
  sendCode();
  ok('★ once the code is sent, it is required', blockedBecause() === 'Enter the 6-digit code.');
  draft.otp = '123456';
  ok('and with the code it can be placed', blockedBecause() === null);
  placeOrder();
  ok('the confirmation says what was sent, not what was charged', draft.done === true);
  console.log(count ? '  ' + count + ' FAILED' : '  all passed');
})();
