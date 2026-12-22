'use strict';
// COV-LOAD-9: tax-slab-ui.js loaded under its REAL absolute path (the run recorder credits only that); answers worked by hand.
// Map cell: area 15 web_module tax-slab-ui.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const box = { console };
box.window = box;
box.globalThis = box;
box.esc = esc;
vm.createContext(box);
const full = path.join(ROOT, 'public', 'app', 'tax-slab-ui.js');
vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });

(async () => {
  // columns and the fallback sentence (no tx, no txf on the page yet)
  same(box.cbRateColumnKeys(), ['cess_rate'], 'no slab engine: only the cess column');
  assert.strictEqual(box.slabT_('Plain'), 'Plain');
  assert.strictEqual(box.slabT_('Hi {a} {b}', { a: 1, b: null }), 'Hi 1 {b}', 'a missing value keeps its slot');
  box.CBTaxSlab = { SLAB_KEY: 'slab', SLAB_NAME_KEY: 'slab_name', RATE_KEY: 'rate' };
  same(box.cbRateColumnKeys(), ['slab', 'slab_name', 'rate', 'cess_rate']);
  box.tx = (s) => 'T:' + s;
  box.txf = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => v[k]);
  assert.strictEqual(box.slabT_('Plain'), 'T:Plain', 'tx is used once the page has it');
  box.tx = (s) => s;

  // option groups
  const gov = { definition_id: 'g1', name: 'GST 10', rules: { rate: 10 }, governance: { jurisdiction: 'AU', scheme: 'GST' } };
  const own = { id: 's2', name: 'Zero <z>', rules: {} };
  const opts = box.cbSlabOptionsHTML([gov, own], 's2');
  assert.ok(opts.includes('<optgroup label="AU GST · governance"><option value="g1">GST 10 · 10%</option></optgroup>'), 'governed slabs first, with the rate');
  assert.ok(opts.includes('<optgroup label="Your slabs"><option value="s2" selected>Zero &lt;z&gt;</option></optgroup>'), 'own slabs, the chosen one selected, no rate when none');
  assert.strictEqual(box.cbSlabOptionsHTML([], ''), '');
  assert.strictEqual(box.cbSlabOptionsHTML(null, ''), '');
  assert.ok(box.cbSlabOptionsHTML([{ governance: {}, name: 'N', id: 'x' }], '').includes('label=" · governance"'), 'a governance with no names still reads');

  // the picker
  assert.ok(box.cbcatSlabPickHTML({}).includes('reading your slabs…'), 'no cache function: reading');
  let live = 0, ready = 0;
  box.cbDefsCached = () => null;
  box.cbDefsLive = () => { live += 1; return Promise.resolve([]); };
  assert.ok(box.cbcatSlabPickHTML({}, { onReady: () => { ready += 1; } }).includes('reading your slabs…'));
  await Promise.resolve();
  await Promise.resolve();
  same([live, ready], [1, 1], 'the live read repaints through onReady');
  box.cbDefsCached = () => [];
  assert.ok(box.cbcatSlabPickHTML({}).includes('No live slab yet — name one under <b>Catalogue setup › Tax</b>.'));
  box.cbDefsCached = () => [gov, own];
  const pick = box.cbcatSlabPickHTML({ default_slab: 'g1' });
  assert.ok(pick.includes('data-testid="catg-slab"') && pick.includes('<option value="g1" selected>') && pick.includes('— inherit the catalogue default —') && !pick.includes(' disabled') && pick.includes('Products here that name no slab'));
  const grey = box.cbcatSlabPickHTML({}, { may: { ok: false, why: 'Owner only' } });
  assert.ok(grey.includes(' disabled title="Owner only"') && grey.includes('data-testid="catg-slab-why"') && grey.includes('>Owner only<'));
  assert.ok(!box.cbcatSlabPickHTML({}, { may: { ok: true } }).includes(' disabled'), 'allowed: not greyed');
  let painted = 0;
  box.slabPickRepaint_();
  box.CBCAT_UI = { form: null };
  box.cbcatPaint = () => { painted += 1; };
  box.slabPickRepaint_();
  box.CBCAT_UI.form = {};
  box.slabPickRepaint_();
  assert.strictEqual(painted, 1, 'only an open form repaints');

  // who charges tax
  assert.strictEqual(box.cbTaxCharges({ reg_type: 'regular', gstin: ' 29ABC ' }), true);
  assert.strictEqual(box.cbTaxCharges({ gstn: 'X' }), true, 'reg_type defaults to regular; gstn also counts');
  assert.strictEqual(box.cbTaxCharges({ reg_type: 'regular' }, null), false, 'regular without a tax id charges nothing');
  assert.strictEqual(box.cbTaxCharges({ reg_type: 'regular', gstin: ' ' }, { collect_without_tax_id: true }), true, 'a pack that collects without an id');
  assert.strictEqual(box.cbTaxCharges({ reg_type: 'composition', gstin: 'X' }), false);
  assert.strictEqual(box.cbTaxCharges(null, null), false);

  // source words
  assert.strictEqual(box.cbSlabSourceWords(null), '');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'none', rate: 5 }), '');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'product' }), '', 'no rate: nothing');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'product', rate: 0 }), 'on this item', 'a zero rate is still a rate');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'category', rate: 5, via_category_name: 'Food' }), 'from category Food');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'category', rate: 5 }), 'from category', 'no name: trimmed');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'catalogue', rate: 5 }), 'from shop default');
  assert.strictEqual(box.cbSlabSourceWords({ source: 'other', rate: 5 }), '');

  // who may set the rate
  same(box.cbRateMay({ may_set_rate: true }), { ok: true, why: '' });
  same(box.cbRateMay({ may_set_rate: false, owner: true }), { ok: false, why: 'Ask the owner or a manager to set the tax rate.' }, 'the api word wins over the role');
  assert.strictEqual(box.cbRateMay({ owner: true }).ok, true);
  assert.strictEqual(box.cbRateMay({ is_owner: true }).ok, true);
  assert.strictEqual(box.cbRateMay({ hat: 'Manager' }).ok, true);
  assert.strictEqual(box.cbRateMay({ hat: 'clerk' }).ok, false);
  assert.strictEqual(box.cbRateMay(null).ok, false);
  const on = box.cbRateButtonHTML({ ok: true, why: '' }, { tid: 't1', onclick: 'go(1)', word: 'Change' });
  assert.strictEqual(on, ' <button type="button" class="act quiet" data-testid="t1" onclick="go(1)" data-cbsid="SCR046-B01">Change</button>');
  const off = box.cbRateButtonHTML({ ok: false, why: 'No' }, {});
  assert.ok(off.includes(' disabled title="No"') && off.includes('>Set rate</button>') && off.includes('<span class="sub" data-testid="rate-why">No</span>'), 'greyed with the reason beside it');

  // chip
  box.CBTaxSlab = { describe: (r, o) => 'D:' + (r.rate == null ? 'none' : r.rate) + (o.short ? ':short' : '') + ':' + o.country };
  assert.strictEqual(box.cbSlabChipHTML({ source: 'product', rate: 10 }, { tid: 'c', country: 'AU' }), '<span class="tag green" data-tone="rate" data-testid="c">D:10:short:AU</span> <span class="sub">on this item</span>');
  assert.strictEqual(box.cbSlabChipHTML({ source: 'none' }, { action: '<a>' }), '<span class="tag amber" data-tone="none">D:none:short:undefined</span><a>', 'no rate: the amber chip then the action');
  assert.strictEqual(box.cbSlabChipHTML({ source: 'other', rate: 1 }, { action: '!' }), '<span class="tag green" data-tone="rate">D:1:short:undefined</span>!', 'a rate with no known source: no source words');
  box.CBTaxSlab = {};
  assert.strictEqual(box.cbSlabChipHTML(null), '<span class="tag amber" data-tone="none"></span>', 'no describe: empty words');

  // the menu
  const raw = (id, rate, extra) => Object.assign({ id, name: 'N' + id, rate, status: 'live' }, extra);
  box.CBTaxSlab = { slabOf: (r) => (r.rate === undefined ? { id: r.id, rate: null } : { id: r.id, name: r.name, rate: r.rate, nil_kind: r.nil_kind, tax_kind: r.tax_kind }) };
  box.CBTaxPacks = {
    menuAsOf: (pack) => (pack ? { rates: [0, 5, 10], cite: 'Sch 1' } : null),
    suggestFor: (pack, code) => (code === '0401' ? { id: 'basic_food', rate: 0, name: 'Basic food', note: 'GST-free', cite: 'Div 38' } : code === '9999' ? { id: 'a_b', rate: 7, name: '', note: '', cite: '' } : null)
  };
  const slabs = [raw('a', 10), raw('b', 0, { nil_kind: 'exempt' }), raw('c', 5), raw('d', 12), raw('e', 5, { status: 'draft' }), raw('f', undefined), null];
  const menu = box.cbSlabMenu(slabs, { scheme: 'GST' }, '0401');
  same(menu.rows.map((r) => [r.id, r.rate, r.words, r.suggested]), [['b', 0, 'No GST (exempt)', true], ['c', 5, 'GST 5%', false], ['a', 10, 'GST 10%', false]], 'the pack menu drops 12 and a draft; the suggested row leads');
  same(menu.suggestion, { code: '0401', slab_id: 'b', rate: 0, words: '0401 · basic food · 0%', name: 'Basic food', note: 'GST-free', cite: 'Div 38' });
  assert.strictEqual(menu.cite, 'Sch 1');
  assert.strictEqual(menu.scheme, 'GST');
  const spaced = box.cbSlabMenu(slabs, { tax: { scheme: 'VAT' } }, ' 04 01');
  assert.strictEqual(spaced.scheme, 'VAT', 'a pack wrapper holding .tax is unwrapped');
  const noMatch = box.cbSlabMenu(slabs, { scheme: 'GST' }, '9999');
  assert.strictEqual(noMatch.suggestion.slab_id, null, 'a suggested rate with no live slab');
  same(noMatch.rows.map((r) => r.id), ['b', 'c', 'a'], 'no matching row: order stays by rate');
  assert.strictEqual(noMatch.suggestion.words, '9999 · a b · 7%');
  const none = box.cbSlabMenu(null, null, 'zz');
  same([none.scheme, none.rows, none.suggestion, none.cite], ['Tax', [], null, null]);
  box.CBTaxPacks = null;
  assert.strictEqual(box.cbSlabMenu([raw('a', 10)], { scheme: 'GST' }, 'x').rows.length, 1, 'no pack menu: every live slab');
  box.CBTaxSlab = null;
  assert.strictEqual(box.cbSlabMenu([raw('a', 10)], { scheme: 'GST' }, 'x').rows.length, 0, 'no slab engine: none');

  // menu html
  const html = box.cbSlabMenuHTML(menu, { pick: (id) => 'pick(' + id + ')', cls: 'ch' });
  assert.ok(html.startsWith('<div class="slab-menu" data-testid="rate-menu">') && html.includes('data-testid="rate-pick-b" data-rate="0" onclick="pick(b)"'));
  assert.ok(html.includes('class="ch suggested"') && html.includes('0401 · basic food · 0%<span class="u">Use · Nb</span>'), 'the suggested row carries the pack words and Use');
  assert.ok(html.includes('<details class="slab-cite" data-testid="rate-cite">') && html.includes('<b>Basic food</b><br>GST-free<br>Div 38'), 'the cite for the suggestion');
  assert.ok(html.includes('GST 5%<span class="u">Nc</span>'), 'a plain row: words then its name');
  const same2 = box.cbSlabMenuHTML({ rows: [{ id: 'q', rate: 1, name: 'GST 1%', words: 'GST 1%', suggested: false }] }, {});
  assert.ok(same2.includes('GST 1%</button>') && !same2.includes('class="u"'), 'a name equal to the words is not repeated');
  assert.ok(same2.includes('onclick=""'), 'no pick: empty onclick');
  assert.strictEqual(box.cbSlabMenuHTML({ rows: [], scheme: 'GST' }), '<div class="sub" data-testid="rate-none">No GST slab yet — Catalogue setup › Tax</div>');
  assert.ok(box.cbSlabMenuHTML(null).includes('No tax slab yet'), 'no menu: the default scheme word');
  assert.strictEqual(box.slabCiteHTML_(null), '');
  assert.strictEqual(box.slabCiteHTML_({ name: 'x' }), '', 'a name alone is not a cite');
  assert.ok(box.slabCiteHTML_({ cite: 'C' }).endsWith('C</div></details>'));

  // the 0% kind question
  const table = { zero: { id: 'zero', rate: 0, name: 'Zero rated', short: 'Zero', why: 'Exports' }, exempt: { id: 'exempt', rate: '0', name: 'Exempt' }, std: { id: 'std', rate: 10, name: 'Standard' }, bad: null };
  assert.strictEqual(box.cbKindAskOf(null), null);
  assert.strictEqual(box.cbKindAskOf({ supplyKinds: 'x' }), null, 'not a table');
  assert.strictEqual(box.cbKindAskOf({ supplyKinds: { std: table.std } }), null, 'no 0% kinds: no question');
  const ask = box.cbKindAskOf({ supplyKinds: table });
  same(ask, { ask: 'What kind of sale is this at 0%?', kinds: [{ id: 'zero', name: 'Zero rated', short: 'Zero', why: 'Exports' }, { id: 'exempt', name: 'Exempt', short: 'Exempt', why: '' }] });
  assert.strictEqual(box.cbKindAskOf({ supplyKinds: table, returns: { unknownKind: { ask: 'Which?' } } }).ask, 'Which?', 'the pack words the question');
  assert.strictEqual(box.cbKindAskOf({ tax: { supplyKinds: table, unknownKind: { ask: 'Inner?' } } }).ask, 'Inner?', 'a wrapped pack');
  const kh = box.cbKindAskHTML(ask, { chosen: 'zero', pick: (id) => 'k(' + id + ')', suggested: 'exempt', tid: 'ka', sid: 'S1' });
  assert.ok(kh.includes('data-testid="ka"') && kh.includes('aria-pressed="true"') && kh.includes('✓ Zero') && kh.includes('data-cbsid="S1"') && kh.includes('onclick="k(exempt)"'));
  assert.ok(kh.includes('data-testid="kind-suggested">from the name') && kh.includes('data-testid="kind-why">Exports'), 'a hint on the guessed kind; the why of the chosen one');
  const k2 = box.cbKindAskHTML(ask, { chosen: 'exempt', suggested: 'exempt' });
  assert.ok(!k2.includes('kind-suggested') && k2.includes('kind-none') && k2.includes('not filed under any of them') && k2.includes('data-testid="kind-ask"') && k2.includes('data-cbsid="SCR046-B03"'), 'the chosen kind has no hint; one without a why shows the warning');
  assert.strictEqual(box.cbKindAskHTML(null), '');
  assert.strictEqual(box.cbKindAskHTML({ kinds: [] }), '');

  // chip words and the rate question
  assert.strictEqual(box.cbcatTaxChipWords({ name: 'Nil' }), 'Nil');
  assert.strictEqual(box.cbcatTaxChipWords({}), '?');
  assert.strictEqual(box.cbcatTaxChipWords({ rate: 5 }), 'Tax 5%');
  box.packWord = (k) => (k === 'taxName' ? 'GST' : '');
  assert.strictEqual(box.cbcatTaxChipWords({ rate: 0 }), 'GST 0%');
  assert.strictEqual(box.cbKindQuestionFor(5), null, 'not a 0% rate');
  assert.strictEqual(box.cbKindQuestionFor('0'), null, 'no shop pack function');
  box.shopReg = () => ({ supplyKinds: table });
  assert.strictEqual(box.cbKindQuestionFor('0').kinds.length, 2);
  console.log('tax-slab-ui-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
