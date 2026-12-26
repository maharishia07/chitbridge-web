/* tests/cap-shop-golden.test.cjs — public/app/cap-shop.js answers the same after its readability split: unit, refusal and fail closed.
 *
 * OWNS      the replay of tests/fixtures/cap-shop-golden.json: the file is run in a stand-in page (a vm with a fake document, api, toast and timers) and driven through
 *           vaultRungBadge, vaultRowFieldsHTML and vaultRowHTML (plain, coded-list, identity and hostile-text rows), vaultCardHTML (encrypted or not, the whole vault or
 *           one section type, empty or full), loadVault, and the Your shop card CBShop (mount with and without a row, a seat that may not write, a refused read, the
 *           autosave for a shop field and for a vault row, a refused save, shopSave). Recorded from the code BEFORE the split (`--golden-write`); a changed answer,
 *           call order or attribute fails closed (exit 1).
 * CALLED BY scripts/guards.cjs · CI. No browser, no network.
 * FLOW      cap-shop.js text → vm context with stand-ins → scenarios → one JSON of what each call answered and which stand-ins it touched → compared byte for byte
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FIXTURE = path.join(__dirname, 'fixtures', 'cap-shop-golden.json');
const SOURCE = ['cap-shop.js', 'cap-shop-autosave.js'].map((name) => fs.readFileSync(path.join(__dirname, '..', 'public', 'app', name), 'utf8')).join('\n');
const plain = (value) => JSON.parse(JSON.stringify(value === undefined ? null : value));

/** a stand-in element that records what is set on it */
function fakeNode(id, log, extra) {
  const attrs = {};
  const node = Object.assign({
    id,
    value: '',
    disabled: false,
    innerHTML: '',
    textContent: '',
    style: {},
    parentNode: null,
    nextElementSibling: null,
    listeners: {},
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    setAttribute: (name, value) => { attrs[name] = String(value); log.push(id + ' set ' + name + '=' + value); },
    addEventListener: (type, fn) => { node.listeners[type] = fn; log.push(id + ' listen ' + type); },
    querySelector: () => null,
    querySelectorAll: () => [],
    remove: () => log.push(id + ' remove'),
    scrollIntoView: () => log.push(id + ' scrollIntoView'),
    insertBefore: (child) => log.push(id + ' insertBefore ' + child.attrs['data-testid'] + '|' + child.textContent)
  }, extra || {});
  node.attrs = attrs;
  return node;
}
/** a fresh stand-in page with the source run in it; `log` is every call the file makes outward */
function page(options) {
  const log = [];
  const opts = options || {};
  const nodes = {};
  const timers = [];
  const ctx = { console: { log() {}, error() {} }, Date, Promise, JSON, Object, Array, String, Number, Math, RegExp, Error };
  ctx.window = ctx;
  ctx.setTimeout = (fn, ms) => { timers.push(fn); log.push('timer ' + ms); return timers.length; };
  ctx.clearTimeout = () => log.push('clearTimer');
  ctx.tx = (text) => text;
  ctx.txf = (text, values) => String(text).replace(/\{(\w+)\}/g, (all, key) => (values && key in values ? values[key] : all));
  ctx.esc = (text) => String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  ctx._CARD = 'CARD';
  ctx.UI = Object.assign({}, opts.ui || {});
  ctx.SESSION = Object.assign({}, opts.session || {});
  ctx.toast = (message) => log.push('toast ' + message);
  ctx.cblog = (level, message) => log.push('cblog ' + level + ' ' + message);
  ctx.failWords = (failure, fallback) => 'FAIL:' + ((failure && failure.message) || fallback);
  ctx.val = (id) => (nodes[id] ? nodes[id].value : '');
  ctx.packWord = (key, fallback) => fallback || key;
  ctx.taxIdWord = (country) => 'Tax number ' + (country || '-');
  ctx.bankCodeWord = (country) => 'Bank code ' + (country || '-');
  ctx.packRegForm = () => ({ hintTags: opts.hintTags || ['gstin'], secondIds: [['pan', 'PAN'], ['acn', 'ACN']], extraIds: ['iec'] });
  ctx.vaultPatch = (base, now) => (JSON.stringify(base) === JSON.stringify(now) ? null : { changed: now.length });
  ctx._capEnd = () => '<!--end-->';
  ctx.CBRoles = { seatGate: (role) => ' data-gate="' + role + '"' };
  ctx.CBCopy = { field: (html, options2) => '[copy ' + JSON.stringify(options2) + ']' + html, sync: () => log.push('copy sync') };
  ctx.CBOffline = { autodraft: (node, key, o) => log.push('autodraft ' + key + ' ' + JSON.stringify(o)), clearDraft: (key) => log.push('clearDraft ' + key) };
  ctx.CBShell = { headerChanged: () => log.push('headerChanged') };
  ctx.CBFrame = { ended: () => log.push('frame ended') };
  ctx.CBAction = {
    words: (failure, fallback) => 'ACT:' + ((failure && failure.message) || fallback),
    run: (button, work, o) => { log.push('action ' + o.key + ' ' + o.busy); return Promise.resolve(work()).then((r) => { o.outcome(r); return r; }, (e) => { o.onFail('ACT:' + e.message); }); }
  };
  ctx.api = (key, o) => {
    log.push('api ' + key + ' ' + JSON.stringify(o && o.body ? o.body : null));
    const reply = opts.replies && opts.replies[key];
    if (reply instanceof Error) return Promise.reject(reply);
    return Promise.resolve(reply === undefined ? {} : reply);
  };
  ctx.document = {
    getElementById: (id) => (id in nodes ? nodes[id] : null),
    createElement: () => fakeNode('new', log),
    querySelector: () => null,
    querySelectorAll: () => []
  };
  ctx.nodes = nodes;
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  return { ctx, log, nodes, timers, add: (id, extra) => (nodes[id] = fakeNode(id, log, extra)) };
}
const run = (ctx, code) => vm.runInContext(code, ctx);
const tick = () => new Promise((resolve) => setImmediate(resolve));
async function settle() { for (let i = 0; i < 6; i++) await tick(); }

const SECTIONS = () => [
  { type: 'identity', label: 'Our "shop"', rows: [
    { name: 'GSTIN', tag: 'gstin', value: '22AAAAA0000A1Z5' },
    { name: 'Legal name', tag: 'legal_name', value: 'Asha & <Sons>', rung: 'checked', source: 'bank', as_of: '2026-12-01T10:00:00Z' },
    { name: "O'Neil", value: '', rung: 'copied' }
  ] },
  { type: 'bank', label: '', rows: [
    { name: 'Incoterm', tag: 'incoterm', value: 'FOB' },
    { name: 'Incoterm odd', tag: 'incoterm', value: 'ZZZ-1' },
    { name: 'Incoterm none', tag: 'incoterm', value: '' },
    { name: 'Mode', tag: 'mode', value: 'sea' },
    { name: 'Account', value: 'a"b\'c', rung: 'verified', source: 'profile' }
  ] }
];

async function scenarios() {
  const out = {};
  /* the trust badge, every shape of row */
  {
    const { ctx } = page();
    const rows = [{}, { rung: 'declared', source: 'profile' }, { rung: 'declared' }, { rung: 'copied' }, { rung: 'checked', source: 'bank', as_of: '2026-12-01T10:00:00Z' }, { rung: 'verified', source: 'profile' }, { source: 'gst' }, { rung: 'declared', source: 'x"y' }, { rung: 'odd', as_of: '2026-01-02' }, { as_of: 12345678901, source: 'zz' }];
    out.badge = rows.map((row) => [row, run(ctx, 'vaultRungBadge(' + JSON.stringify(row) + ')')]);
  }
  /* a row: coded list, plain, identity tax home, hostile text, plain mode */
  for (const plainMode of [false, true]) {
    const { ctx } = page({ ui: { _vaultOnly: plainMode ? 'identity' : '' } });
    const sections = SECTIONS();
    out['rows plain=' + plainMode] = [];
    sections.forEach((section, i) => section.rows.forEach((row, j) => {
      ctx.scratch = row;
      out['rows plain=' + plainMode].push([section.type, j, run(ctx, 'vaultRowHTML(scratch, ' + i + ', ' + j + ', ' + JSON.stringify(section.type) + ')'), run(ctx, 'vaultRowFieldsHTML(scratch, ' + i + ', ' + j + ', ' + JSON.stringify(section.type) + ')')]);
    }));
  }
  /* the card: every combination */
  for (const encrypted of [true, false]) {
    for (const only of ['', 'identity', 'bank']) {
      for (const full of [true, false]) {
        const { ctx } = page({ ui: { _vaultOnly: only, _vault: { sections: full ? SECTIONS() : [] } } });
        out['card enc=' + encrypted + ' only=' + only + ' full=' + full] = run(ctx, 'vaultCardHTML(null, ' + encrypted + ')');
      }
    }
  }
  {
    const { ctx } = page({ ui: { _vault: { sections: SECTIONS() } } });
    out['card vault argument'] = [run(ctx, 'vaultCardHTML({}, true)'), run(ctx, 'vaultCardHTML(undefined, false)')];
  }
  /* loadVault: a painted host, a missing host, a seeded vault, a read from the server */
  {
    const p = page({ ui: { _vaultSeeded: true, _vaultEnc: true, _vault: { sections: SECTIONS() } } });
    const host = p.add('vaulthost');
    await run(p.ctx, 'loadVault()');
    out['loadVault seeded'] = { html: host.innerHTML, log: p.log, seeded: p.ctx.UI._vaultSeeded };
    const q = page({ replies: { profile: { vault: { sections: SECTIONS() }, vault_version: 7, vault_encrypted: true } } });
    const host2 = q.add('vaulthost');
    await run(q.ctx, 'loadVault()');
    out['loadVault read'] = { html: host2.innerHTML, log: q.log, version: q.ctx.UI._vaultVersion, enc: q.ctx.UI._vaultEnc };
    const r = page({ replies: { profile: new Error('down') } });
    r.add('vaulthost');
    await run(r.ctx, 'loadVault()');
    out['loadVault failed read'] = { log: r.log, version: r.ctx.UI._vaultVersion, enc: r.ctx.UI._vaultEnc, sections: plain(r.ctx.UI._vault) };
    const s = page();
    await run(s.ctx, 'loadVault()');
    out['loadVault no host'] = s.log;
  }
  /* the Your shop card */
  const shopRow = { display_name: 'Yarra "Bike" Works', gstn: '51992702030', address: '1 Main St', country: 'au', shop: { display_name: 'Seat shop', gstn: '12345679016', address: '2 Side St' } };
  for (const variant of [
    { name: 'owner', session: {}, focus: '' },
    { name: 'owner focus identity', session: {}, focus: 'identity' },
    { name: 'seat', session: { actorId: 'a1' }, focus: '' },
    { name: 'seat without shop', session: { actorId: 'a1' }, focus: '', row: { display_name: 'Casey', country: 'in' } }
  ]) {
    const p = page({ session: variant.session, ui: { _vaultSeeded: true, _vault: { sections: SECTIONS() } }, replies: {} });
    const host = p.add('host');
    const saveBtn = p.add('shop-save');
    const vaultHost = p.add('vaulthost', { querySelectorAll: () => [fakeNode('i1', p.log)] });
    host.querySelectorAll = () => [fakeNode('inp1', p.log), fakeNode('inp2', p.log)];
    host.querySelector = () => fakeNode('head', p.log);
    p.ctx.hostNode = host;
    run(p.ctx, 'CBShop.mount(hostNode, { me: ' + JSON.stringify(variant.row || shopRow) + ', focus: ' + JSON.stringify(variant.focus) + ' })');
    await settle();
    out['shop mount ' + variant.name] = { html: host.innerHTML, vaultHtml: vaultHost.innerHTML, vaultOnly: p.ctx.UI._vaultOnly, country: run(p.ctx, 'CBShop.country()'), saveClick: typeof saveBtn.onclick, listeners: Object.keys(host.listeners), log: p.log };
  }
  /* mount without a row: the page reads /me; a refused read; a 401 */
  for (const reply of [{ entity: { display_name: 'Read shop', country_code: 'nz' } }, { display_name: 'Flat shop' }, Object.assign(new Error('nope'), { status: 500 }), Object.assign(new Error('out'), { status: 401 })]) {
    const p = page({ replies: { me: reply }, ui: { _vaultSeeded: true, _vault: { sections: [] } } });
    const host = p.add('host');
    p.add('vaulthost');
    p.ctx.hostNode = host;
    run(p.ctx, 'CBShop.mount(hostNode, {})');
    run(p.ctx, 'CBShop.refresh()');
    await settle();
    out['shop read ' + (reply instanceof Error ? reply.status : Object.keys(reply)[0])] = { html: host.innerHTML, country: run(p.ctx, 'CBShop.country()'), log: p.log };
  }
  /* the autosave: a shop field, a vault row, both, a refused one, an actor, a field outside */
  for (const scenario of ['shop', 'vault', 'both', 'refused shop', 'refused vault', 'conflict vault', 'actor', 'outside', 'again']) {
    const refuse = /refused/.test(scenario);
    const p = page({ session: scenario === 'actor' ? { actorId: 'a1' } : {}, ui: { _vaultSeeded: true, _vaultVersion: '3', _vaultBase: [], _vault: { sections: SECTIONS() } }, replies: { saveProfile: scenario === 'refused shop' ? new Error('shop said no') : {}, vaultSave: scenario === 'conflict vault' ? Object.assign(new Error('stale'), { status: 409 }) : refuse ? new Error('vault said no') : { version: 4 } } });
    const host = p.add('host');
    p.add('vaulthost');
    p.add('pf_err_profile');
    p.add('vault_err');
    p.add('pf_addr', { value: '9 New Rd', parentNode: fakeNode('wrap', p.log), nextElementSibling: { getAttribute: () => '1', remove: () => p.log.push('old badge removed') } });
    p.add('pf_shopname', { value: '', parentNode: fakeNode('wrap2', p.log) });
    p.ctx.hostNode = host;
    run(p.ctx, 'CBShop.mount(hostNode, { me: { display_name: "x", address: "y" } })');
    await settle();
    p.log.length = 0;
    const fire = (el, inVault) => host.listeners.change && host.listeners.change({ target: Object.assign(el, { closest: (sel) => (sel === '#vaulthost' && inVault ? {} : null) }) });
    if (scenario === 'shop' || scenario === 'both' || scenario === 'refused shop' || scenario === 'again') fire(p.nodes.pf_addr, false);
    if (scenario === 'vault' || scenario === 'both' || scenario === 'refused vault' || scenario === 'conflict vault') { p.ctx.UI._vault.sections[0].rows[0].value = 'changed'; fire(fakeNode('vrow', p.log, { parentNode: fakeNode('vwrap', p.log) }), true); }
    if (scenario === 'outside') fire(fakeNode('other', p.log), false);
    if (scenario === 'actor') fire(p.nodes.pf_addr, false);
    if (scenario === 'again') { fire(p.nodes.pf_shopname, false); }
    while (p.timers.length) { const fn = p.timers.shift(); fn(); await settle(); }
    out['autosave ' + scenario] = { log: p.log, profileErr: p.nodes.pf_err_profile.textContent, vaultErr: p.nodes.vault_err.textContent, vaultErrHtml: p.nodes.vault_err.innerHTML };
  }
  /* shopSave: nothing to save, a body, a refusal */
  for (const scenario of ['empty', 'body', 'refused']) {
    const p = page({ replies: { saveProfile: scenario === 'refused' ? new Error('no luck') : {} }, ui: { _me: 'x', _vaultSeeded: true, _vault: { sections: [] } } });
    p.add('pf_err_profile', { textContent: 'old' });
    p.add('pf_addr', { value: scenario === 'empty' ? '' : '5 Elm' });
    p.add('pf_shopname', { value: scenario === 'empty' ? '' : 'Elm shop' });
    p.add('shop-save');
    p.add('host');
    p.add('vaulthost');
    p.ctx.hostNode = p.nodes.host;
    run(p.ctx, 'CBShop.mount(hostNode, { me: { display_name: "z" } })');
    await settle();
    p.log.length = 0;
    run(p.ctx, 'shopSave(document.getElementById("shop-save"))');
    await settle();
    out['shopSave ' + scenario] = { log: p.log, err: p.nodes.pf_err_profile.textContent, me: p.ctx.UI._me };
  }
  return plain(out);
}

/** AV-F-02: a quote-bearing index never reaches the handler text; it stays in a data- attribute, and the handler is constant */
function handlerStaysConstant() {
  const { ctx } = page();
  const html = run(ctx, "vaultValueInput({ value: 'v' }, \"1');alert(1);//\", '2\"x', '')");
  const handler = (/oninput="([^"]*)"/.exec(html) || [])[1];
  const seat = run(page({ ui: { _vaultOnly: '' } }).ctx, 'vaultFullCardHTML("", [], "")');
  const gate = /data-testid="vault-save" data-gate="owner" onclick="saveVaultUI\(\)"/.test(seat);
  if (handler === "vaultSetRow(Number(this.dataset.i), Number(this.dataset.j), 'value', this.value)" && /data-i="1&#39;\);alert\(1\);\/\/"/.test(html) && /data-j="2&quot;x"/.test(html) && gate) return;
  console.log('FAIL a value reached an inline handler: ' + handler);
  process.exit(1);
}
/** the leave guard (CBUnsaved, the one helper): the vault card registers once per mount; a change waiting for the autosave is "unsaved"; Save sends it now; a new mount registers again */
async function leaveGuardRegistered() {
  const forms = [];
  const p = page({ ui: { _vaultSeeded: true, _vault: { sections: [] } } });
  p.ctx.CBUnsaved = { form: (registration) => { forms.push(registration); return registration; } };
  run(p.ctx, 'vaultCardHTML(null, true)');
  run(p.ctx, 'vaultCardHTML(null, true)');
  const idle = forms.length === 1 && forms[0].dirty() === false;
  run(p.ctx, 'shopAutosave.dirty.push({ id: "pf_addr" })');
  const waiting = forms[0].dirty() === true;
  const sent = forms[0].save();
  const flushed = sent && typeof sent.then === 'function' && run(p.ctx, 'shopAutosave.dirty.length') === 0;
  await sent;
  p.add('host');
  p.add('vaulthost');
  p.ctx.hostNode = p.nodes.host;
  run(p.ctx, 'CBShop.mount(hostNode, { me: {} })');
  await settle();
  if (idle && waiting && flushed && forms.length === 2) return;
  console.log('FAIL the vault card did not wire the leave guard: idle=' + idle + ' waiting=' + waiting + ' flushed=' + flushed + ' registrations=' + forms.length);
  process.exit(1);
}
(async () => {
  handlerStaysConstant();
  await leaveGuardRegistered();
  const got = await scenarios();
  const text = JSON.stringify(got, null, 1) + '\n';
  if (process.argv.includes('--golden-write')) {
    fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
    fs.writeFileSync(FIXTURE, text);
    console.log('golden written: ' + Object.keys(got).length + ' scenarios');
    return;
  }
  const want = fs.readFileSync(FIXTURE, 'utf8');
  if (want === text) {
    console.log(Object.keys(got).length + ' checks: cap-shop.js unit answers, refusal answers and fail-closed answers all match the recorded ones');
    return;
  }
  const a = JSON.parse(want);
  const bad = Object.keys(got).filter((key) => JSON.stringify(got[key]) !== JSON.stringify(a[key]));
  console.log('FAIL differs in: ' + bad.join(', '));
  process.exit(1);
})().catch((failure) => { console.log('FAIL ' + (failure && failure.stack ? failure.stack : failure)); process.exit(1); });
