'use strict';
// COV-LOAD-10: crm-page-globals.js and crm-page.js loaded (in the page's own order) under their REAL absolute paths; answers worked by hand.
// Map cells: area 11 web_module crm-page, crm-page-globals.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const same = (a, b, why) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), why);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function world(o) {
  o = o || {};
  const log = { frame: [], here: [], toast: [], quiet: [], signin: [], replace: [], route: [], api: [], set: [], attach: null, replaced: [] };
  const els = {};
  const element = (id) => {
    const el = { id, attrs: {}, classes: new Set(), innerHTML: '', textContent: '', open: false, handlers: {}, found: () => [], noModal: false,
      addEventListener(type, fn) { this.handlers[type] = fn; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      removeAttribute(k) { delete this.attrs[k]; },
      querySelectorAll(sel) { return this.found(sel); },
      showModal() { if (this.noModal) throw new Error('no'); this.open = true; },
      close() { if (this.noModal) throw new Error('no'); this.open = false; },
      classList: { toggle(name, force) { const on = force === undefined ? !el.classes.has(name) : !!force; if (on) el.classes.add(name); else el.classes.delete(name); return on; }, contains: (name) => el.classes.has(name) } };
    return el;
  };
  const $ = (id) => (els[id] = els[id] || element(id));
  const mq = { matches: false, addEventListener() {} };
  const store = { cb_sess: JSON.stringify({ token: 'tk', role: 'editor', name: 'Asha', entity: 'E' }) };
  const box = { console, setTimeout, winHandlers: {}, CB_API: 'https://api.test', log, $, store };
  box.window = box;
  box.globalThis = box;
  box.addEventListener = (type, fn) => { box.winHandlers[type] = fn; };
  box.matchMedia = () => mq;
  box.localStorage = {
    getItem: (k) => { if (o.ledgerReadThrows && k === 'cb_crm_ledger') throw new Error('x'); return k in store ? store[k] : null; },
    setItem: (k, v) => { if (o.saveThrows) throw new Error('x'); store[k] = v; log.set.push([k, v]); }
  };
  box.document = { getElementById: $, title: '', querySelector: () => $('brand-name') };
  box.location = { hash: '', replace: (v) => log.replace.push(v) };
  box.history = { replaceState: (a, b, c) => { if (o.historyThrows) throw new Error('x'); log.replaced.push(c); } };
  box.tx = (s) => s;
  box.esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  box.toast = (m) => log.toast.push(m);
  box.cbQuiet = (w) => log.quiet.push(w);
  box.CB_HOMES = {};
  box.chitPageHref = (id) => '/crm.html#/chit/' + id;
  box.CBConfirm = function marker() {};
  box.CBSheetPop = { set: () => {} };
  box.cbGuardNavLinks = () => {};
  box.CBScreenId = { current: () => null, here: (x) => log.here.push(x) };
  box.CBFrame = { mount: (opts) => { log.frame.push(opts); return { session: { token: 'tk' } }; } };
  box.CBSignin = { mount: (host, opts) => log.signin.push(opts) };
  box.CBLive = { attach: () => {} }; /* page-live.js: the page attaches its repaint (tests/page-live-1223) */
  box.CBOnePerson = {
    who: (s) => (s ? { ent: 'e1', name: 'Asha' } : null), sentence: (i) => 'Close ' + i.name, buttonLabel: (i) => 'Sign out ' + i.name,
    stored: () => box.nextStored, goneWords: (n) => 'gone:' + (n ? n.ent : 'none'), traces: () => box.tracesAnswer(),
    clearOut: (item, name) => { log.cleared = [item.name, name]; return Promise.resolve(); }, attach: (cfg) => { log.attach = cfg; }
  };
  box.tracesAnswer = () => Promise.resolve({ others: [] });
  box.CRM_EP = { a: 1 };
  box.MKT_EP = { b: 2 };
  box.crmFace = () => o.face || null;
  box.CRM = { gen: 0, route: {} };
  box.crmRole = () => box.role;
  box.role = 'owner';
  box.crmRoute = (a, b) => log.route.push([!!a, !!b]);
  box.api = (name) => { log.api.push(name); if (name === 'me') return o.meThrows ? Promise.reject(new Error('x')) : Promise.resolve(o.me || { entity: { ledger_on: false, currency_code: 'AUD' }, country: 'AU' }); return o.healthFails ? Promise.reject(new Error('x')) : Promise.resolve({}); };
  vm.createContext(box);
  for (const name of ['crm-page-globals.js', 'crm-page.js']) {
    const full = path.join(ROOT, 'public', 'app', name);
    vm.runInContext(fs.readFileSync(full, 'utf8'), box, { filename: full });
  }
  return { box, log, $, store, run: (expr) => vm.runInContext(expr, box), mq };
}

(async () => {
  // the globals and a normal boot
  const w = world();
  const { box, log, $, run } = w;
  await tick(); await tick();
  assert.strictEqual(run('CFG.API_BASE'), 'https://api.test');
  same(run('[UI.vp, UI.lw, typeof SESSION.token]'), ['lap', 340, 'string']);
  same(run('EP'), { a: 1, b: 2 }, 'the CRM and marketing endpoints are merged into EP');
  same([log.frame.length, log.frame[0].app, log.frame[0].level, log.frame[0].signin], [1, 'crm', '', false]);
  same(log.here, ['crm']);
  same(log.route, [[true, false], [false, true]], 'the boot draws, then repaints once the ledger switch is read');
  same(log.api, ['me'], 'the answer said ledger_on: no second probe');
  same([run('CRM.ledger'), run('SESSION.country'), run('SESSION.currency'), w.store.cb_crm_ledger], [false, 'AU', 'AUD', '0']);
  same([run('SESSION.entityId'), run('SESSION.role'), run('SESSION.shop')], ['e1', 'editor', undefined]);
  assert.strictEqual(box.crmLevelWords('owner'), '');
  assert.strictEqual(box.crmLevelWords('editor'), 'editor');
  assert.strictEqual(box.crmLevelWords('viewer'), 'view-only');
  assert.strictEqual(run('confirmAsk') === box.CBConfirm, true);

  // the frame follows the level
  box.role = 'editor';
  box.whoPaint();
  same([log.frame.length, log.frame[1].level], [2, 'editor'], 'a new level draws the frame again');
  box.whoPaint();
  assert.strictEqual(log.frame.length, 2, 'the same session and level: kept');
  box.crmRole = undefined;
  box.whoPaint();
  assert.strictEqual(log.frame[2].level, '', 'no role reader: the owner view');
  let scrolled = 0;
  $('signin-host').scrollIntoView = (o) => { scrolled = o.block; };
  log.frame[0].avatar.onSignIn();
  assert.strictEqual(scrolled, 'center');
  box.signinScrollIntoView();

  // ledger switch answers
  const sw = async (opts, expect) => { const x = world(opts); await tick(); await tick(); same([x.run('CRM.ledger'), x.log.api], expect, JSON.stringify(opts)); return x; };
  await sw({ me: { country: 'IN' } }, [true, ['me', 'booksHealth']]);
  await sw({ me: { country: 'IN' }, healthFails: true }, [false, ['me', 'booksHealth']]);
  await sw({ meThrows: true }, [true, ['me', 'booksHealth']]);
  await sw({ me: { entity: { ledger_on: true } } }, [true, ['me']]);
  const noSave = await sw({ saveThrows: true }, [false, ['me']]);
  assert.ok(noSave.log.quiet.includes('crm: the ledger switch could not be saved on this browser'));
  const noRead = await sw({ ledgerReadThrows: true }, [false, ['me']]);
  assert.ok(noRead.log.quiet.includes('crm: the saved ledger switch could not be read, it stays on'));
  const bad = world({ me: { entity: {} } });
  await tick(); await tick();
  assert.strictEqual(bad.run('SESSION.currency'), undefined);

  // the marketing face
  const mk = world({ face: { title: 'Marketing', brand: 'Brand', app: 'marketing' } });
  await tick();
  same([mk.box.document.title, mk.$('brand-name').textContent, mk.$('nav').attrs['aria-label'], mk.log.frame[0].app, mk.log.here], ['Marketing', 'Brand', 'Brand', 'marketing', ['marketing']]);
  assert.strictEqual(mk.log.attach.label(), 'Brand');
  assert.strictEqual(w.log.attach.label(), 'CRM');

  // sheet and links
  box.openChitPage('c9');
  assert.strictEqual(box.location.hash, '#/chit/c9');
  let sheet = null;
  box.openChitSheet = (id) => { sheet = id; };
  box.openChit('c7');
  box.navTo('zzz');
  same([sheet, log.toast], ['c7', ['Not built outside the workshop yet.']]);
  box.CB_HOMES = { crm: '/crm.html' };
  box.navTo('crm');
  const sh = $('crm_sheet');
  box.modal('<p>x</p>');
  assert.ok(sh.innerHTML.endsWith('✕</button><p>x</p>') && sh.open);
  box.location.hash = '#/party/p1/edit?x=1';
  box.closeModal();
  same([sh.innerHTML, log.replaced], ['', ['#/party/p1']], 'closing an add/log/edit sheet takes its tail off the address');
  box.location.hash = '#/parties';
  box.closeModal();
  assert.strictEqual(log.replaced.length, 1, 'other addresses are left');
  sh.noModal = true;
  box.location.hash = '#/x/add';
  w.run('0');
  box.modal('<p>y</p>');
  assert.strictEqual(sh.attrs.open, '', 'no modal support: the open attribute');
  const h2 = world({ historyThrows: true });
  await tick();
  h2.box.location.hash = '#/x/log';
  h2.box.closeModal();
  assert.ok(h2.log.quiet.includes('crm: an optional read failed, the default applies'));
  let prevented = 0;
  sh.handlers.cancel({ preventDefault: () => { prevented += 1; } });
  assert.strictEqual(prevented, 1);
  sh.noModal = false;
  sh.innerHTML = 'k';
  sh.handlers.click({ target: {} });
  assert.strictEqual(sh.innerHTML, 'k');
  sh.handlers.click({ target: sh });
  assert.strictEqual(sh.innerHTML, '');

  // signed out, closeFirst, start
  box.signedOut('Why <b>');
  same([$('nav').innerHTML, $('crumb').innerHTML], ['', '']);
  assert.ok($('screen').innerHTML.includes('<h2>Why &lt;b></h2>') && $('screen').innerHTML.includes('crm-card'));
  same([log.signin[0].surface, log.signin[0].need, log.signin[0].apiBase], ['crm', 'person', 'https://api.test']);
  box.signedOut('');
  assert.ok(!$('screen').innerHTML.includes('<h2>'), 'no reason: no heading');
  box.cbSessionEndedWords = () => 'Your session ended. Please sign in again.'; /* core.js, which this stand does not load */
  box.go();
  assert.ok($('screen').innerHTML.includes('Your session ended.'));
  const btn = { attrs: { 'data-i': '0' }, disabled: false, textContent: '', getAttribute(k) { return this.attrs[k]; } };
  $('screen').found = () => [btn];
  box.tracesAnswer = () => Promise.resolve({ others: [{ name: 'Other' }] });
  await box.start();
  assert.ok($('screen').innerHTML.includes('Close Other') && $('screen').innerHTML.includes('card bad') && $('nav').innerHTML === '');
  btn.onclick();
  await tick();
  same([btn.disabled, btn.textContent, log.cleared], [true, 'Signing it out…', ['Other', 'Asha']]);
  box.tracesAnswer = () => Promise.reject(new Error('x'));
  await box.start();
  assert.ok(log.quiet.includes('crm: the other shops on this browser could not be read, none are shown'));
  let release;
  box.tracesAnswer = () => new Promise((r) => { release = r; });
  const routes = log.route.length;
  const late = box.start();
  box.CRM.gen += 5;
  release({ others: [] });
  await late;
  assert.strictEqual(log.route.length, routes + 1, 'a stale answer repaints nothing after the first draw');
  w.store.cb_sess = 'null';
  await box.start();
  assert.ok($('screen').innerHTML.includes('signin-host'));
  const s = box.crmSessionOf({ token: 't', role: 'r', name: 'n', entity: 'e', bridgeId: 'b', duty: 'd', hat: 'h', shop: 's' }, { ent: 'x' });
  same(s, { token: 't', entityId: 'x', role: 'r', name: 'n', entity: 'e', bridgeId: 'b', duty: 'd', hat: 'h', shop: 's' });
  assert.strictEqual(box.crmSessionOf({ token: 't' }, null).entityId, null);

  // events
  w.store.cb_sess = JSON.stringify({ token: 'tk' });
  box.tracesAnswer = () => Promise.resolve({ others: [] });
  await box.start();
  const r0 = log.route.length;
  box.winHandlers.hashchange();
  assert.strictEqual(log.route.length, r0 + 1, 'a signed-in page follows the address');
  $('screen').innerHTML = 'kept';
  box.winHandlers.storage({ key: 'zzz' });
  box.nextStored = { ent: 'e1' };
  box.winHandlers.storage({ key: null });
  assert.strictEqual($('screen').innerHTML, 'kept');
  box.nextStored = null;
  box.winHandlers.storage({ key: 'cb_sess' });
  assert.ok($('screen').innerHTML.includes('gone:none'));
  box.winHandlers.hashchange();
  assert.strictEqual(log.route.length, r0 + 1, 'signed out: the address is not followed');
  log.attach.onLeave('by');
  log.attach.onLeave();
  log.attach.onWipe();
  same(log.replace, ['/?left=by', '/?left=', '/?cleaned=1']);
  console.log('crm-page-load-1222: ok');
})().catch((failure) => { console.error(failure); process.exitCode = 1; });
