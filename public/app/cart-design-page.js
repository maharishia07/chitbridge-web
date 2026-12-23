/* cart-design-page.js — The paper drawing of the Compose cart: four mock steps: the page's own code.
 * ID        CDG001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      the mock cart drawing
 * CALLED BY cart-design.html (<script src>, the page's last script)
 * FLOW      page loads → this file draws and wires it
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
/* MY OWN catalogue — compose orders from what I sell, or from nothing at all. */
var MOCK_CATALOGUE = {
  shop: { bridge_id: 'CBNORTH01', currency_code: 'INR' },
  items: [
    { item_id: 'c1', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 950 } },
    { item_id: 'c2', item_data: { name: 'Tussar Emulsion', unit: 'L', price: 3400 } },
    { item_id: 'c3', item_data: { name: 'Primer Base', unit: 'L', price: 650 } },
    { item_id: 'c4', item_data: { name: 'test2', unit: 'kg', price: 555 } },
    { item_id: 'c5', item_data: { name: 'test1', unit: 'kg', price: 100 } },
    { item_id: 'c6', item_data: { name: 'Test North Product', unit: 'Unit', price: 250 } },
    { item_id: 'c7', item_data: { name: 'Sand', unit: 'kg', price: 20, order: { model: 'measure', step: 0.5 } } },
    { item_id: 'c8', item_data: { name: 'Wall Putty', unit: 'bag' } }
  ] /* no price — the total goes partial */,
  groups: [
    {
      label: 'Tussar Emulsion',
      options: { Size: ['1L', '4L'] },
      lines: [
        { item_id: 'c1', variant: '1L' },
        { item_id: 'c2', variant: '4L' }
      ]
    }
  ]
};

var draft = { step: 0, to: [], sendAs: 'North · entity', priority: 'Normal', subject: '', by: '', addr: '', note: '', files: [] };
/* ⭐ FOUR steps. "To" survives here and only here — the recipient is genuinely unknown. */
var STEPS = [
  { k: 'items', n: 'Items', t: 'What are you sending?' },
  { k: 'to', n: 'To', t: 'Who is this going to?' },
  { k: 'details', n: 'Details', t: 'Subject, delivery and anything attached' },
  { k: 'review', n: 'Review', t: 'Check it, then send' }
];

/** hand the cart the design page's steps and its popup host */
function armCart() {
  CBCart.init('cc', MOCK_CATALOGUE, {
    listEl: 'list',
    barEl: 'cartbar',
    popupEl: 'cartov',
    popupBodyEl: 'cartovc',
    popupClass: 'cbcart-ov',
    symbol: '₹',
    accent: '#3F66A6',
    soft: '#eef4ff',
    cartTitle: 'This chit’s lines',
    /* hideAvail is left at its default (true): my own catalogue makes no stock claim on this screen. */
    noCatalogue: 'Your catalogue is empty — type a line below instead.',
    emptyHint: 'Press + on what you are sending',
    checkoutLabel: 'Next: To →',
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
/** A typed one-off. It goes into the SAME cart via the helper — never a second list beside it. */
function addTyped() {
  var node = document.getElementById('cn'),
    quantityBox = document.getElementById('cq'),
    priceBox = document.getElementById('cp');
  if (!node || !node.value.trim()) return;
  var price = parseFloat(priceBox && priceBox.value);
  CBCart.addAdhoc('cc', { name: node.value.trim(), unit: 'unit', price: isFinite(price) ? price : undefined }, parseFloat(quantityBox && quantityBox.value) || 1);
  node.value = '';
  if (priceBox) priceBox.value = '';
  if (quantityBox) quantityBox.value = '1';
  paint();
}
function addTo(role) {
  var node = document.getElementById('tov');
  if (!node || !node.value.trim()) return;
  draft.to.push({ name: node.value.trim(), role: role || 'To' });
  node.value = '';
  paint();
}
function addSelf() {
  if (
    !draft.to.some(function (item) {
      return item.self;
    })
  )
    draft.to.push({ name: 'Myself (own record)', role: 'To', self: true });
  paint();
}
function rmTo(i) {
  draft.to.splice(i, 1);
  paint();
}
function addFile() {
  draft.files.push('quote-' + (draft.files.length + 1) + '.pdf');
  paint();
}
function rmFile(i) {
  draft.files.splice(i, 1);
  paint();
}

/** the step rail: one chip per step, the current step marked "now", the earlier ones "done" */
function railHTML() {
  return STEPS.map(function (item, index) {
    var stateClass = index === draft.step ? 'st now' : index < draft.step ? 'st done' : 'st';
    return (
      '<div data-cbsid="OWN004-C02" class="' +
      stateClass +
      '"' +
      (index < draft.step ? ' data-step="' + index + '" onclick="goToStep(+this.dataset.step)" role="button" tabindex="0"' : '') +
      '><span class="n">' +
      (index < draft.step ? '✓' : index + 1) +
      '</span>' +
      item.n +
      '</div>'
    );
  }).join('');
}
/** the Items step: the catalogue list and the typed one-off line */
function stepItems() {
  return (
    '<div id="cartbar">' +
    CBCart.barHTML('cc') +
    '</div>' +
    '<input data-cbsid="OWN004-I01" class="srch" placeholder="Search your catalogue…" value="' +
    esc((CBCart.state('cc') || {}).q || '') +
    '"' +
    ' oninput="CBCart.search(\'cc\',this.value)">' +
    '<div id="list">' +
    CBCart.listHTML('cc') +
    '</div>' +
    /* ⚠️ ON THIS STEP, not a step of its own — these are ways of ADDING A LINE, so they belong with the other way. */
    '<div class="sec">Not in your catalogue?</div>' +
    '<div class="two"><input data-cbsid="OWN004-I02" class="inp" id="cn" placeholder="Type an item name" style="flex:2">' +
    '<input data-cbsid="OWN004-I03" class="inp" id="cq" value="1" style="max-width:64px">' +
    '<input data-cbsid="OWN004-I04" class="inp" id="cp" placeholder="Price" style="max-width:92px">' +
    ui.action('add', { mount: 'OWN004-U01', object: 'item', display: 'icon', testid: 'cd-add-item', onPress: function () { addTyped(); } }) +
    '</div>' +
    '<div class="two" style="margin-top:9px"><input data-cbsid="OWN004-I05" class="inp" placeholder="✨ Or describe the order in words — AI fills the lines">' +
    '<button data-cbsid="OWN004-B03" class="rb" style="flex:none">✨</button></div>'
  );
}
/** the To step: recipients, the self-addressed chit, send-as and priority */
function stepTo() {
  return (
    '<div class="sec">Recipients</div>' +
    '<div class="two"><select data-cbsid="OWN004-S01" class="inp" id="torole" style="max-width:96px"><option>To</option><option>CC</option><option>For</option></select>' +
    '<input data-cbsid="OWN004-I06" class="inp" id="tov" placeholder="Type a name or User ID">' +
    ui.action('add', { mount: 'OWN004-U02', object: 'recipient', display: 'icon', testid: 'cd-add-recipient', onPress: function () { addTo(document.getElementById('torole').value); } }) +
    '</div>' +
    /* A self-addressed chit is a real chit — one copy in Order, one in Task, same thread. */
    '<div style="margin-top:9px"><button data-cbsid="OWN004-B05" class="inp" style="width:auto;padding:8px 14px;font-weight:700;color:var(--blue);cursor:pointer" onclick="addSelf()">+ Self (own record)</button></div>' +
    '<div style="margin-top:12px">' +
    (draft.to.length
      ? draft.to
          .map(function (item, index) {
            return (
              '<span class="chip"><span class="role">' +
              esc(item.role) +
              '</span>' +
              esc(item.name) +
              '<span data-cbsid="OWN004-C03" class="rm" role="button" tabindex="0" aria-label="Remove recipient" data-index="' +
              index +
              '" onclick="rmTo(+this.dataset.index)">×</span></span>'
            );
          })
          .join('')
      : '<div class="empty">No recipients yet — a chit with none is a draft.</div>') +
    '</div>' +
    '<div class="note">To acts on it · CC is informed · For = on behalf of.</div>' +
    '<div class="sec">Send as</div><select data-cbsid="OWN004-S02" class="inp"><option>North · entity</option></select>' +
    '<label class="fl">External priority · informed, locked once sent</label>' +
    '<select data-cbsid="OWN004-S03" class="inp"><option>Normal</option><option>High</option></select>'
  );
}
/** the Details step: subject, delivery, note and attachments */
function stepDetails() {
  return (
    '<div class="sec">Chit fields · from your Order schema</div>' +
    '<label class="fl">Subject *</label>' +
    '<input data-cbsid="OWN004-I07" class="inp" value="' +
    esc(draft.subject) +
    '" placeholder="e.g. order summary" oninput="draft.subject=this.value;paintFoot()">' +
    '<div class="two"><div><label class="fl">Delivery by</label>' +
    '<input data-cbsid="OWN004-I08" class="inp" type="date" value="' +
    esc(draft.by) +
    '" oninput="draft.by=this.value"></div>' +
    '<div><label class="fl">Deliver to</label>' +
    '<input data-cbsid="OWN004-I09" class="inp" value="' +
    esc(draft.addr) +
    '" placeholder="address / site" oninput="draft.addr=this.value"></div></div>' +
    '<label class="fl">Note</label>' +
    '<input data-cbsid="OWN004-I10" class="inp" value="' +
    esc(draft.note) +
    '" placeholder="instructions" oninput="draft.note=this.value">' +
    /* ── ATTACHMENTS. The tab I flagged as homeless on 2026-08-08 — it lands HERE, with the other things that
       describe the chit, rather than becoming a fifth step nobody needs for most chits. ── */
    '<div class="sec">Attachments</div>' +
    '<button data-cbsid="OWN004-B06" class="inp" style="width:auto;padding:8px 14px;font-weight:700;color:var(--blue);cursor:pointer" onclick="addFile()">+ Attach a file</button>' +
    '<div style="margin-top:9px">' +
    (draft.files.length
      ? draft.files
          .map(function (item, index) {
            return '<span class="chip">📎 ' + esc(item) + '<span data-cbsid="OWN004-C04" class="rm" role="button" tabindex="0" aria-label="Remove file" data-index="' + index + '" onclick="rmFile(+this.dataset.index)">×</span></span>';
          })
          .join('')
      : '<div style="font-size:12px;color:var(--grey)">Nothing attached — optional.</div>') +
    '</div>'
  );
}
/** one line row: quantity and unit, name, line total */
function lineRowHTML(item) {
  return (
    '<div class="r"><span class="k">' +
    item.qty +
    ' × ' +
    esc(item.unit) +
    '</span><span style="flex:1">' +
    esc(item.name) +
    '</span>' +
    '<b>' +
    (item.line_total == null ? '—' : CBCart.fmt('cc', item.line_total)) +
    '</b></div>'
  );
}
/** the lines block: its rows, the total (a + after a partial one) and the partial-total note */
function reviewLinesHTML(list, totals) {
  return (
    '<div class="rev"><div class="h">Lines · ' +
    list.length +
    '' + ui.action('edit', { mount: 'OWN004-U03', object: 'items', testid: 'cd-edit-items', onPress: function () { goToStep(0); } }) + '</div>' +
    list.map(lineRowHTML).join('') +
    '<div class="tot"><span style="flex:1">Total</span><span>' +
    (totals.amount ? CBCart.fmt('cc', totals.amount) + (totals.partial ? '+' : '') : '—') +
    '</span></div></div>' +
    (totals.partial ? '<div class="note">Some lines have no price — the total covers only the priced ones.</div>' : '')
  );
}
/** the recipients block: role and name of each, or "nobody yet" */
function reviewToHTML() {
  return (
    '<div data-cbsid="OWN004-C06" class="rev"><div class="h">To' + ui.action('edit', { mount: 'OWN004-U04', object: 'recipients', testid: 'cd-edit-recipients', onPress: function () { goToStep(1); } }) + '</div>' +
    '<div class="r">' +
    (draft.to.length
      ? draft.to
          .map(function (item) {
            return esc(item.role) + ' ' + esc(item.name);
          })
          .join(' · ')
      : '<span style="color:#b4453f">nobody yet</span>') +
    '</div></div>'
  );
}
/** one label and value row of the details block (a dash when the value is empty) */
function detailRowHTML(label, value) {
  return '<div class="r"><span class="k">' + label + '</span><span>' + (value ? esc(value) : '—') + '</span></div>';
}
/** the details block: subject (required), delivery by, deliver to, note, attachments */
function reviewDetailsHTML() {
  return (
    '<div data-cbsid="OWN004-C07" class="rev"><div class="h">Details' + ui.action('edit', { mount: 'OWN004-U05', object: 'details', testid: 'cd-edit-details', onPress: function () { goToStep(2); } }) + '</div>' +
    '<div class="r"><span class="k">Subject</span><span>' +
    (draft.subject ? esc(draft.subject) : '<span style="color:#b4453f">required</span>') +
    '</span></div>' +
    detailRowHTML('Delivery by', draft.by) +
    detailRowHTML('Deliver to', draft.addr) +
    detailRowHTML('Note', draft.note) +
    detailRowHTML('Attachments', draft.files.join(', ')) +
    '</div>'
  );
}
/** the Review step: the lines with the total, the recipients and the details */
function stepReview() {
  var totals = CBCart.total('cc'),
    list = CBCart.selected('cc');
  return reviewLinesHTML(list, totals) + reviewToHTML() + reviewDetailsHTML() + '<div class="note">It becomes shared the moment you bridge it. A self-addressed chit is still a real chit: one copy in Order, one in Task, same thread.</div>';
}
/** step 4 (Review): lines, a recipient and a subject must all be answered */
function blockedOnReview() {
  if (!CBCart.lines('cc')) return 'No lines.';
  if (!draft.to.length) return 'No recipient.';
  if (!draft.subject.trim()) return 'No subject.';
  return null;
}
/** the block rule of each step, by step number: Items · To · Details · Review */
var BLOCKS = [
  function () {
    return CBCart.lines('cc') ? null : 'Add at least one line.';
  },
  function () {
    return draft.to.length ? null : 'Add at least one recipient.';
  },
  function () {
    return draft.subject.trim() ? null : 'A subject is required.';
  },
  blockedOnReview
];
/** the words that say why Next is blocked on this step, or null when it may go on */
function blockedBecause() {
  var rule = BLOCKS[draft.step];
  return rule ? rule() : null;
}
/** the footer's left button is the library's Back from step 2 on; on step 1 there is nothing to go back to, so Cancel stays visible and says why it is off (OWN004-U06, U07) */
function footBack() {
  var back = draft.step - 1;
  if (!draft.step) return ui.action('cancel', { mount: 'OWN004-U07', testid: 'cd-cancel', role: { ok: false, why: 'This is the first step' } });
  return ui.action('back', { mount: 'OWN004-U06', testid: 'cd-back', onPress: function () { goToStep(back); } });
}
/** the footer: Back or Cancel, Save draft, and Next or Send chit */
function paintFoot() {
  var last = draft.step === STEPS.length - 1,
    reason = blockedBecause();
  document.getElementById('foot').innerHTML =
    footBack() +
    '<button data-cbsid="OWN004-B08">Save draft</button>' +
    '<button data-cbsid="OWN004-B09" class="pri"' +
    (reason ? ' disabled title="' + esc(reason) + '"' : '') +
    ' data-last="' + last + '" data-step="' + (draft.step + 1) + '" onclick="footNext(this)">' +
    (last ? 'Send chit' : 'Next: ' + STEPS[draft.step + 1].n + ' <span class=arw>→</span>') +
    '</button>';
}
/** the right-hand footer button was pressed: on the last step the mock says it sent, else go to the next step */
function footNext(button) {
  if (button.dataset.last === 'true') alert('(mock) chit sent');
  else goToStep(+button.dataset.step);
}
/** the body of each step, by step number */
var BODIES = [stepItems, stepTo, stepDetails, stepReview];
/** draws the whole mock: the step rail, the subtitle, the step body and the footer */
function paint() {
  document.getElementById('rail').innerHTML = railHTML();
  document.getElementById('hSub').textContent = STEPS[draft.step].t;
  document.getElementById('body').innerHTML = BODIES[draft.step]();
  paintFoot();
}
armCart();
paint();

/* ── SMOKE TEST — this screen's own rules; the cart's are in scripts/cart-ui.test.mjs ── */
/** the smoke test's checker: prints ok or FAIL for one rule and counts the failures in tally.failed */
function makeChecker(tally) {
  return function (words, passed) {
    console.log((passed ? '  ok   ' : '  FAIL ') + words);
    if (!passed) tally.failed++;
  };
}
/** smoke part 1: the shared cart counts, totals, order models, the typed one-off and the partial total */
function smokeCart(ok) {
  ok('the catalogue is the first and only thing on step 1', draft.step === 0 && CBCart.rows('cc').length === 9);
  ok('an empty chit cannot move on', blockedBecause() === 'Add at least one line.');
  CBCart.add('cc', 'c1');
  CBCart.add('cc', 'c1');
  CBCart.add('cc', 'c3');
  ok('the shared cart is doing the counting', CBCart.lines('cc') === 2 && CBCart.units('cc') === 3);
  ok('the total multiplies out', CBCart.total('cc').amount === 950 * 2 + 650);
  ok('★ order models work here too — sand steps by 0.5', (CBCart.add('cc', 'c7'), CBCart.qtyOf('cc', 'c7') === 0.5));
  CBCart.setQty('cc', 'c7', 0);
  /* the ad-hoc line — compose's own requirement, met by the helper rather than beside it */
  var before = CBCart.lines('cc');
  var id = CBCart.addAdhoc('cc', { name: 'Scaffold hire', unit: 'week', price: 1200 }, 2);
  ok('★★ a typed one-off joins the SAME cart, not a second list', CBCart.lines('cc') === before + 1);
  ok('★ …carries its quantity', CBCart.qtyOf('cc', id) === 2);
  ok('★★ …and reaches the total, so the bar is never quietly wrong', CBCart.total('cc').amount === 950 * 2 + 650 + 1200 * 2);
  ok('★ …and it can be removed like any other line', (CBCart.setQty('cc', id, 0), CBCart.lines('cc') === before));
  ok('★★ adding an ad-hoc line did NOT empty the cart it was added to', CBCart.lines('cc') === 2);
  CBCart.add('cc', 'c8');
  ok('an unpriced line makes the total partial', CBCart.total('cc').partial === true);
  CBCart.setQty('cc', 'c8', 0);
}
/** smoke part 2: the four steps, each step's block rule, the self recipient, the attachment and the sendable review */
function smokeSteps(ok) {
  ok('★★ FOUR steps — "To" survives HERE, because the recipient is genuinely unknown', STEPS.length === 4 && STEPS[1].k === 'to');
  goToStep(1);
  ok('★ and it will not pass without one', blockedBecause() === 'Add at least one recipient.');
  addSelf();
  ok('★ a self-addressed chit is an ordinary recipient here', draft.to.length === 1 && draft.to[0].self === true);
  addSelf();
  ok('★ …and cannot be added twice', draft.to.length === 1);
  goToStep(2);
  ok('details will not pass without a subject', blockedBecause() === 'A subject is required.');
  draft.subject = 'Paint order';
  addFile();
  ok('★ attachments have a home — on Details, not a fifth step', draft.files.length === 1);
  goToStep(3);
  ok('review is sendable once lines, recipient and subject are answered', blockedBecause() === null);
  CBCart.clear('cc');
  draft.to = [];
  draft.subject = '';
  draft.files = [];
  draft.step = 0;
  paint();
}

(function () {
  var tally = { failed: 0 },
    ok = makeChecker(tally);
  console.log('%ccompose mock', 'font-weight:bold');
  smokeCart(ok);
  smokeSteps(ok);
  console.log(tally.failed ? '  ' + tally.failed + ' FAILED' : '  all passed');
})();
