'use strict';
// @type: unit
/**
 * crm-page-extract.test.cjs - the CRM page's own code lives in two files, not in crm.html's inline scripts (20 Dec 2026).
 *
 * OWNS      the proof that app/crm-page-globals.js and app/crm-page.js still do what crm.html's two inline scripts did: the host globals exist,
 *           the page boots (frame mounted, router called, one hashchange and one storage listener), a signed-out page paints the sign-in card
 *           for the CRM surface, and crm.html keeps the two tags in the order the files below them need. It is also the page rule: the recorder
 *           (toolset/coverage runrec-reduce.cjs keyOf) keys only .js files, so code left inline in a page can never be confirmed by a run.
 * CALLED BY .github/workflows/ci.yml (the proofs list beside ui-codes-crm) · by hand: node e2e/crm-page-extract.test.cjs
 * FLOW      read crm.html → check the tags → run the two files in one vm with stand-ins → assert what they called
 * CARD      11-crm-and-marketing/cb-crm
 * ⚠️ NO BROWSER: the stand-ins record calls; the pixels and clicks are the CRM walks (e2e/crm.cjs, e2e/circle-tour-cov.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (c, m) => { console.log((c ? '  ok ' : '  FAIL ') + m); if (!c) failures++; };

/* 1 · the page: two tags in order, no inline script bigger than the one EP line */
const html = read('crm.html');
const tags = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
const inline = tags.filter((t) => !/\bsrc\s*=/.test(t[1]) && t[2].trim());
const at = (name) => html.indexOf('/app/' + name);
check(at('crm-page-globals.js') > 0 && at('crm-page-globals.js') < at('core.js'), 'crm-page-globals.js loads before core.js (the files below read EP and CFG when they load)');
check(at('crm-page.js') > at('cap-marketing.js') && at('crm-page.js') > at('cap-crm-calls.js') && at('crm-page.js') > at('kural.js'), 'crm-page.js is the page\'s last script, after every cap-crm file, cap-marketing.js and kural.js');
check(inline.length === 1 && inline[0][2].split('\n').length <= 2 && /Object\.assign\(EP,/.test(inline[0][2]), 'crm.html keeps ONE inline script, the one-line EP merge (' + inline.length + ' inline)');
check(!/function (start|whoPaint|signedOut|modal|closeModal)\b/.test(html), 'none of the page\'s functions is back inline');

/* 2 · the files run, with stand-ins that record what the page calls */
const calls = [];
const rec = (name, ret) => (...a) => { calls.push([name, a]); return typeof ret === 'function' ? ret(...a) : ret; };
const el = () => ({ innerHTML: '', className: '', textContent: '', classList: { toggle: () => true, contains: () => false }, setAttribute() {}, addEventListener: rec('el.addEventListener'), querySelectorAll: () => [], scrollIntoView() {} });
const els = {};
const win = { CB_API: 'https://api.example.com', addEventListener: rec('win.addEventListener'), matchMedia: () => ({ matches: false, addEventListener: rec('mq.addEventListener') }), CBOnePerson: null, CBScreenId: { current: () => null, here: rec('screenId.here') } };
const ctx = vm.createContext({
  window: win,
  document: { getElementById: (id) => els[id] || (els[id] = el()), querySelector: () => el(), title: '' },
  localStorage: { getItem: () => null, setItem() {} },
  location: { hash: '#/parties', href: '', replace: rec('location.replace') }, history: { replaceState() {} }, console,
  CRM_EP: { crm: 1 }, crmFace: () => null, CRM: { gen: 0, ledger: true }, cbGuardNavLinks: rec('cbGuardNavLinks'), CBSheetPop: { set() {} }, CBConfirm: () => {}, CB_HOMES: {}, tx: (s) => s, toast() {}, esc: (s) => String(s), cbQuiet() {},
  chitPageHref: (id) => '/crm.html#/chit/' + id, openChitSheet() {}, crmRoute: rec('crmRoute'), crmRole: () => 'owner', api: () => Promise.resolve({}),
  CBFrame: { mount: (o) => { calls.push(['CBFrame.mount', [o]]); return {}; } }, CBSignin: { mount: rec('CBSignin.mount') }, CBKural: { mount: rec('CBKural.mount') }
});
ctx.CBLive = { attach() {} }; /* page-live.js */
ctx.CBOnePerson = { who: () => null, attach: rec('CBOnePerson.attach'), stored: () => null, traces: () => Promise.resolve({ others: [] }) };
ctx.CBScreenId = win.CBScreenId; ctx.window.CBOnePerson = ctx.CBOnePerson; ctx.window.CBKural = ctx.CBKural;
vm.runInContext(read('app/crm-page-globals.js'), ctx, { filename: 'crm-page-globals.js' });
check(vm.runInContext('CFG.API_BASE', ctx) === 'https://api.example.com', 'globals: CFG.API_BASE reads the one api address (window.CB_API when CBApiBase is absent)');
check(vm.runInContext('typeof EP === "object" && typeof UI === "object" && SESSION.token === null && typeof signedOutHere', ctx) === 'function', 'globals: EP · UI · SESSION · signedOutHere exist');
check(typeof win.go === 'function' && win.go === vm.runInContext('signedOutHere', ctx), 'globals: window.go is the 401 hook core.js api() calls');
vm.runInContext(read('app/crm-page.js'), ctx, { filename: 'crm-page.js' });
const names = (n) => calls.filter((c) => c[0] === n);
check(vm.runInContext('EP.crm', ctx) === 1, 'page: EP carries the CRM rows (Object.assign(EP, CRM_EP, window.MKT_EP))');
check(['start', 'whoPaint', 'signedOut', 'modal', 'closeModal', 'closeFirst', 'crmCard', 'readLedgerSwitch', 'crmSessionOf', 'session', 'navTo', 'openChit', 'openChitPage', 'railFit'].every((f) => vm.runInContext('typeof ' + f, ctx) === 'function'), 'page: its functions are declared at file scope, where the cap files call them');
check(names('win.addEventListener').map((c) => c[1][0]).sort().join() === 'hashchange,storage', 'page: one hashchange and one storage listener');
check(names('CBOnePerson.attach').length === 1 && names('CBKural.mount').length === 1, 'page: the one-person gate is attached and the kural mounted once');
check(names('cbGuardNavLinks').length === 1, 'page: the side menu is guarded (cbGuardNavLinks) once');
const frame = names('CBFrame.mount');
check(frame.length === 1 && frame[0][1][0].app === 'crm' && frame[0][1][0].signin === false, 'page: start() with no session mounts the CRM frame once, sign-in left to the card');
const signin = names('CBSignin.mount');
check(signin.length === 1 && signin[0][1][1].surface === 'crm' && signin[0][1][1].need === 'person' && signin[0][1][1].apiBase === 'https://api.example.com', 'page: signed out → the sign-in window mounts for the CRM surface on the one api address');
check(/data-testid="crm-card"/.test(els.screen.innerHTML) && els.nav.innerHTML === '', 'page: the sign-in card is painted and the menu is empty');
check(vm.runInContext('CRM.gen', ctx) >= 1, 'page: a signed-out start bumps CRM.gen (a late answer of the old session is dropped)');

console.log(failures ? '\ncrm-page-extract: ' + failures + ' FAIL' : '\ncrm-page-extract: all ok');
process.exit(failures ? 1 : 0);
