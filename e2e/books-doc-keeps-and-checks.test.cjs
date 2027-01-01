/* e2e/books-doc-keeps-and-checks.test.cjs — the one invoice / bill form loses nothing typed over a redraw, and Save stands on the server's check.
 * OWNS      the proof that a tax the person picked and the "I hold their tax invoice" tick survive Add a line, Remove and "+ New supplier"; that Save posts only after the check of the same body answered,
 *           asks the duplicate question first, and posts nothing when the check fails or refuses; that an accountant is told at opening; that a credit from the Day book opens this form
 * CALLED BY node e2e/books-doc-keeps-and-checks.test.cjs (offline, no browser: a small page that re-makes its boxes on every redraw, as a browser does, and a fake api)
 * CARD      14-accounting/ledger-accounts-day-book-entries-reverse
 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8');
const tick = () => new Promise((done) => setTimeout(done, 0));

function page(over) {
  const set = Object.assign({ dues: {}, preview: async () => ({ balanced: true, refusals: [], flags: [], lines: [], line_totals: [] }) }, over);
  const world = { calls: [], said: [], asked: [], dialogs: [], presses: {}, boxes: {}, setTimeout, clearTimeout };
  /** one box of the page: what it holds, its marks, who listens */
  const box = (id, value, checked) => {
    const marks = {}, heard = {};
    return { id, value, checked, hidden: false, textContent: '', marks, heard, getAttribute: (k) => (k in marks ? marks[k] : null), setAttribute: (k, v) => { marks[k] = v; }, addEventListener: (k, fn) => { (heard[k] = heard[k] || []).push(fn); }, closest: () => null, querySelector: () => null };
  };
  /** the boxes of a piece of HTML, made anew as a browser makes them */
  const make = (html) => {
    (html.match(/<[a-z]+ [^>]*id="[^"]+"[^>]*>/g) || []).forEach((tag) => {
      const id = /id="([^"]+)"/.exec(tag)[1], held = /data-v="([^"]*)"/.exec(tag);
      world.boxes[id] = box(id, held ? held[1] : '', / checked/.test(tag));
    });
    const rows = world.boxes.bd_rows;
    if (rows && !rows.made) {
      rows.made = true;
      Object.defineProperty(rows, 'innerHTML', { set: (inner) => { Object.keys(world.boxes).filter((id) => /^bd_(what|qty|amount|tax|sum)(_\d+)?$/.test(id)).forEach((id) => delete world.boxes[id]); make(inner); } });
    }
  };
  const drawn = (o) => '<input id="' + o.id + '" data-v="' + (o.value === undefined || o.value === false ? '' : o.value) + '">';
  Object.assign(world, {
    tx: (words) => words, txf: (words) => words, esc: String,
    BK: { tab: 'daybook', dues: set.dues },
    bkPartyLabel: (id, name) => name, bkToday: () => '2027-01-01', bkCur: () => 'AUD', bkRef: () => 'ref-1', bkUncheckedWords: () => 'Could not check this entry',bkWhy: (failure, fallback) => (failure && failure.message) || fallback,
    bkMoneyInput: drawn, bkMoneyRead: (id) => Math.round(Number((world.boxes[id] || {}).value || 0) * 100), bkMoney: (minor) => String(minor),
    toast: (words) => world.said.push(words), closeModal: () => {}, bkTab: () => {}, booksDuesLoad: async () => null,
    enOpen: () => {}, enPick: () => {}, enClose: () => {},
    crmPartiesAll: async () => ({ parties: [{ party_id: 's1', name: 'Kumar Traders', kind: 'business', roles: { supplier: true } }, { party_id: 'c1', name: 'Harbour Walk Trading', kind: 'business', roles: { customer: true } }] }),
    CBPartyAdd: { open: (o) => { world.adding = o; } },
    CBAction: { ask: async (question) => { world.asked.push(question); return world.answer !== false; } },
    api: async (key, opts) => {
      world.calls.push([key, opts ? JSON.parse(JSON.stringify(opts.body || null)) : null]);
      if (key === 'booksEvents') return { may: { post: { ok: true } }, picks: { expense_class: [{ role: 'sundry_expense', name: 'Sundry expense' }] }, events: [{ kind: 'expense', fields: [{ key: 'tax_rate', default: '18', default_needs_supplier_number: true, options: [{ v: '0', l: 'No GST' }, { v: '5', l: '5% GST included' }, { v: '18', l: '18% GST included' }] }] }] };
      if (key === 'booksPreview') return set.preview(opts.body);
      return { ok: true, entry_no: 'N-1' };
    },
    ui: {
      select: (o) => { world.selects = world.selects || {}; world.selects[o.id] = o.options; return '<select id="' + o.id + '" data-v="' + (o.value === undefined ? '' : o.value) + '">'; },
      field: drawn,
      action: (name, o) => { assert.strictEqual(typeof name, 'string', 'ui.action(name, options)'); if (o.testid) world.presses[o.testid] = o.onPress; return ''; },
      dialog: (o) => { world.dialogs.push(o); world.boxes = {}; make(o.body + '<div id="bd_form"></div>'); const rows = /<div id="bd_rows">/.test(o.body); if (rows) { world.boxes.bd_rows = box('bd_rows', ''); make(''); } }
    },
    document: { readyState: 'complete', addEventListener: () => {}, getElementById: (id) => world.boxes[id] || null, querySelector: () => null }
  });
  world.ui.field.read = (id) => ({ value: (world.boxes[id] || {}).value || '' });
  world.ui.select.set = (id, value) => { world.boxes[id].value = value; };
  world.window = world;
  vm.createContext(world);
  vm.runInContext(read('state-pick.js'), world);
  vm.runInContext(read('books-doc-lines.js'), world);
  vm.runInContext(read('books-doc-save.js'), world);
  vm.runInContext(read('books-doc.js') + '\nthis.CBBooksDoc = CBBooksDoc;', world);
  /** what a person does: put a value in a box, then the events a browser fires */
  world.type = (id, value) => {
    world.boxes[id].value = value;
    ['input', 'change'].forEach((kind) => {
      (world.boxes[id].heard[kind] || []).forEach((fn) => fn({ target: world.boxes[id] }));
      ((world.boxes.bd_form || { heard: {} }).heard[kind] || []).forEach((fn) => fn({ target: world.boxes[id] }));
    });
  };
  world.save = () => world.dialogs[world.dialogs.length - 1].actions[1].options.onPress();
  world.posted = () => world.calls.filter((call) => call[0] === 'booksEventPost');
  return world;
}
/** the values of a box after the redraws */
const at = (world, id) => world.boxes[id].value;
async function filled(world, kind) {
  await world.CBBooksDoc.open(kind, 'payables');
  world.type('bd_party', kind === 'supplier_bill' ? 's1' : 'c1');
  world.type('bd_date', '2027-01-01');
  world.type('bd_due', 'terms');
  world.type('bd_incl', 'true');
  if (kind === 'supplier_bill') world.type('bd_account', 'sundry_expense');
  world.type('bd_amount', '100');
}

(async () => {
  /* the tax choices name the rate alone */
  let world = page();
  await world.CBBooksDoc.open('sale_invoice', 'receivables');
  assert.deepStrictEqual(world.selects.bd_tax.map((item) => item.label), ['No GST', '5% GST', '18% GST']);
  console.log('ok  a tax choice names the rate alone');

  /* no words = no box: the refusal line is drawn empty and the form's own rules hide it while it is */
  assert.ok(world.dialogs[0].body.includes('<div id="bd_said" class="pe-bad" role="alert" data-testid="doc-said"></div>'), 'the refusal line starts with nothing in it');
  assert.ok(read('books-doc-lines.js').includes('#bd_said:empty,#bd_taxhint:empty{display:none}'), 'an empty refusal line or tax hint takes no room');
  console.log('ok  no words, no box');

  /* 1: a picked tax stays over Add a line, Remove, the supplier's number and + New supplier */
  world = page();
  await filled(world, 'supplier_bill');
  world.type('bd_tax', '5');
  world.presses['doc-line-add']();
  world.type('bd_taxno', '27AAPFU0939F1ZV');
  assert.strictEqual(at(world, 'bd_tax'), '5', 'the picked line keeps 5');
  assert.strictEqual(at(world, 'bd_tax_1'), '18', 'a line nobody picked takes the start once the number is typed');
  world.presses['doc-line-del-1']();
  world.type('bd_taxno', '27AAPFU0939F1ZW');
  assert.strictEqual(at(world, 'bd_tax'), '5');
  console.log('ok  a picked tax survives Add a line, Remove and a typed number');

  /* 2: the tick, the picked tax and the typed values come back after + New supplier */
  world.boxes.bd_held.checked = true;
  world.type('bd_party', '+new');
  await tick();
  await world.adding.onAdded({ id: 's9', name: 'New Supplier' });
  await tick();
  world.type('bd_taxno', '27AAPFU0939F1ZV');
  assert.strictEqual(world.boxes.bd_held.checked, true, 'I hold their tax invoice stays ticked');
  assert.strictEqual(at(world, 'bd_tax'), '5', 'the picked tax stays');
  assert.strictEqual(at(world, 'bd_amount'), '100');
  console.log('ok  after + New supplier the tick, the picked tax and the price are as typed');

  /* a price keeps every decimal typed; nil and minus lines are the server's to judge */
  world = page();
  await filled(world, 'sale_invoice');
  world.type('bd_qty', '45.5');
  world.type('bd_amount', '1.899');
  world.presses['doc-line-add']();
  world.type('bd_amount_1', '-2');
  await world.save();
  assert.deepStrictEqual(world.posted()[0][1].lines.map((line) => [line.qty, line.unit_price]), [[45.5, 1.899], [1, -2]]);
  console.log('ok  45.5 at 1.899 is sent as typed; a minus line goes to the server');

  /* 3: Save waits for the check of the same body, then asks the duplicate question, then posts once */
  let answer;
  world = page({ preview: () => new Promise((done) => { answer = done; }) });
  await filled(world, 'sale_invoice');
  const first = world.save(), second = world.save();
  await tick();
  assert.strictEqual(world.posted().length, 0, 'nothing is posted while the check is out');
  answer({ balanced: true, refusals: [], flags: ['Seems duplicated: this customer already has that invoice.'], lines: [] });
  await first; await second;
  assert.strictEqual(world.asked.length, 1, 'the duplicate question is asked');
  assert.strictEqual(world.posted().length, 1, 'two presses, one write');
  const checked = world.calls.filter((call) => call[0] === 'booksPreview').pop()[1];
  assert.deepStrictEqual(world.posted()[0][1], checked, 'what was checked is what was posted');
  console.log('ok  Save waits for the check, asks the duplicate question and posts once');

  /* a supplier's bill asks the entry sheet's own question (dupbill): one question with its words; No posts nothing, "save it" posts once; no flag (another supplier) asks nothing */
  const twin = 'Seems duplicated: bill KT-1 from Kumar Traders is already entered.';
  for (const [flags, answer, asked, posted] of [[[twin], false, 1, 0], [[twin], true, 1, 1], [[], true, 0, 1]]) {
    world = page({ preview: async () => ({ balanced: true, refusals: [], flags, lines: [] }) });
    world.enDoubledQuestion = (words) => ({ title: 'This seems duplicated.', body: words, yes: 'It is another bill, save it' });
    await filled(world, 'supplier_bill');
    world.answer = answer;
    await world.save();
    assert.deepStrictEqual([world.asked.length, world.posted().length], [asked, posted]);
    if (asked) assert.deepStrictEqual([world.asked[0].body.indexOf(twin), world.asked[0].yes], [0, 'It is another bill, save it']);
  }
  console.log('ok  a supplier bill seen before asks the one question of both doors');

  /* a refusal is never kept: its cause may be mended elsewhere (the state picked, a month opened again), so the next press asks again and posts */
  let mended = false;
  world = page({ preview: async () => (mended ? { balanced: true, refusals: [], flags: [], lines: [] } : { balanced: false, refusals: ['The month is closed.'], needs: '', flags: [], lines: [] }) });
  await filled(world, 'sale_invoice');
  await new Promise((done) => setTimeout(done, 450));
  mended = true;
  await world.save();
  assert.strictEqual(world.posted().length, 1, 'Save goes through at the first press after the cause is mended');
  console.log('ok  a refusal the form kept is asked again at Save');

  for (const [name, preview, words] of [
    ['a check that fails', async () => { throw new Error('No connection.'); }, /No connection/],
    ['a check that refuses', async () => ({ balanced: false, refusals: ['That month is locked.'], lines: [] }), /month is locked/]
  ]) {
    world = page({ preview });
    await filled(world, 'sale_invoice');
    await world.save();
    assert.strictEqual(world.posted().length, 0, name + ': nothing is posted');
    assert.ok(words.test(world.boxes.bd_said ? world.boxes.bd_said.textContent : ''), name + ': said under the button');
  }
  console.log('ok  a failed or refusing check posts nothing and says why');

  /* an accountant is told at opening */
  world = page();
  world.CBBooksActing = { isAdviser: () => true, seatRefusal: () => '' };
  await world.CBBooksDoc.open('sale_invoice', 'receivables');
  assert.strictEqual(world.dialogs.length, 0);
  assert.ok(world.said.some((said) => /accountant/.test(said)));
  console.log('ok  an accountant is told at opening, not after filling');

  /* the Day book's "credit this invoice" opens this form with its invoice */
  world = page();
  await world.enOpen({ kind: 'sale_credit_note', v: { customer: 'c1', against_ref: 'INV-7' }, ref: 'ref-db' });
  assert.strictEqual(world.dialogs.length, 1);
  assert.strictEqual(at(world, 'bd_against'), 'INV-7');
  console.log('ok  the Day book credit opens the same form');
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
