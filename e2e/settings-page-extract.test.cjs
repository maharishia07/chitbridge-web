'use strict';
// @type: unit
/**
 * settings-page-extract.test.cjs - the Settings page's own code lives in two files, not in settings.html's inline scripts (20 Dec 2026).
 *
 * OWNS      the proof that app/settings-page-globals.js and app/settings-page.js still do what settings.html's two inline scripts did: the host globals
 *           exist, a signed-out page adds nothing to the sign-in window, the #/new door mounts the register form alone, a signed-in page keeps the session and mounts
 *           the first section (Country) and a section change mounts that section. It is also the page rule: the recorder (toolset/coverage
 *           runrec-reduce.cjs loadedOf) counts a page only when its inline code is a bootstrap (3 functions at most).
 * CALLED BY .github/workflows/ci.yml (the proofs list beside finance-page-extract) · by hand: node e2e/settings-page-extract.test.cjs
 * FLOW      read settings.html → check the tags → run the two files in one vm with stand-ins → assert what they called
 * CARD      28-platform-and-operations/settings
 * ⚠️ NO BROWSER: the stand-ins record calls; the pixels and clicks are the Settings walks (e2e/walk-settings.cjs, e2e/walk-country.cjs, e2e/walk-register.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (c, m) => { console.log((c ? '  ok ' : '  FAIL ') + m); if (!c) failures++; };

/* 1 · the page: the two tags in order, nothing but the EP merge left inline */
const html = read('settings.html');
const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((t) => !/\bsrc\s*=/.test(t[1]) && t[2].trim());
const at = (name) => html.indexOf('/app/' + name);
check(at('settings-page-globals.js') > 0 && at('settings-page-globals.js') < at('core.js'), 'settings-page-globals.js loads before core.js (the files below read EP and CFG when they load)');
check(at('settings-page.js') > at('cap-print.js') && at('settings-page.js') > at('cap-settings.js') && at('settings-page.js') > at('page-frame.js'), "settings-page.js is the page's last script, after the cap files and page-frame.js");
check(inline.length === 1 && inline[0][2].split('\n').length <= 2 && /Object\.assign\(EP,/.test(inline[0][2]), 'settings.html keeps ONE inline script, the one-line EP merge (' + inline.length + ' inline)');
check(!/function (paint|paintNow|secOf|registered|setAddress|val|go)\b/.test(html), "none of the page's functions is back inline");

/* 2 · the files run, with stand-ins that record what the page calls */
function boot(hash, session) {
  const calls = [];
  const rec = (name) => (...a) => { calls.push([name, a]); };
  const classes = {};
  const host = { innerHTML: '', style: {}, classList: { toggle: (c, on) => { classes[c] = !!on; } } };
  const win = { CB_API: 'https://api.example.com', addEventListener: rec('win.addEventListener'), CBShell: { apiBase: () => 'https://api.example.com' }, tx: (s) => s };
  const ctx = vm.createContext({
    CBShell: win.CBShell, window: win, console, location: { hash, href: '' }, history: { replaceState: rec('history.replaceState') },
    document: { getElementById: () => host, querySelector: () => null, title: '' },
    CBFrame: { mount: (o) => { calls.push(['CBFrame.mount', [o]]); return { session, skeleton: { setActive: rec('setActive') } }; }, ended: rec('CBFrame.ended'), session: () => session },
    CBOnePerson: { who: () => ({ ent: 'E1', uid: 'U1' }) },
    CBSettings: { SECTIONS: ['counters', 'connectors', 'policy', 'plan', 'account'], mount: rec('CBSettings.mount') },
    CBRegistration: { mount: rec('CBRegistration.mount') }, CBCountry: { mount: rec('CBCountry.mount') }, CBPrint: { mount: rec('CBPrint.mount') }, CBShop: { mount: rec('CBShop.mount') },
    emptyState: (icon, title) => '<div class="empty"><div class="t">' + title + '</div></div>',
    CBSignin: { keepSession: rec('CBSignin.keepSession'), sessionOf: (r) => r }, tx: (s) => s
  });
  ctx.window.CBFrame = ctx.CBFrame; ctx.window.tx = ctx.tx;
  vm.runInContext(read('app/settings-page-globals.js'), ctx, { filename: 'settings-page-globals.js' });
  vm.runInContext(read('app/settings-page.js'), ctx, { filename: 'settings-page.js' });
  return { ctx, calls, host, classes, names: (n) => calls.filter((c) => c[0] === n) };
}
const out = boot('#/country', null);
check(vm.runInContext('CFG.API_BASE', out.ctx) === 'https://api.example.com' && vm.runInContext('typeof EP === "object" && typeof UI === "object" && SESSION.token === null', out.ctx) && typeof out.ctx.window.val === 'function' && typeof out.ctx.window.go === 'function', 'globals: CFG · EP · SESSION · UI exist, and window.val · window.go (the names the cap files and core.js call)');
const f = out.names('CBFrame.mount');
check(f.length === 1 && f[0][1][0].app === 'settings' && f[0][1][0].skeleton.sections.length === 9 && f[0][1][0].skeleton.active === 'country', 'page: the frame mounts once as Settings with nine sections, Country active');
check(out.host.innerHTML === '', 'page: no session → the page adds nothing of its own; the shell\'s sign-in window stands alone');
check(out.names('CBCountry.mount').length === 0, 'page: signed out mounts no section');

const reg = boot('#/new', null);
const rf = reg.names('CBFrame.mount')[0][1][0];
check(rf.skeleton.off === true &&rf.signin === false && rf.title.name === 'Register', 'new: a visitor at #/new sees the register form with no side menu and no sign-in window');
const regIn = boot('#/new', { token: 't', role: 'owner', name: 'N', entity: 'E', bridgeId: 'B' }).names('CBFrame.mount')[0][1][0];
check(regIn.skeleton.sections.length === 1 && regIn.skeleton.sections[0].k === 'new' && regIn.skeleton.name === 'Register', 'new: signed in, the one New shop section as before');
check(reg.names('CBRegistration.mount').length === 1 && reg.classes.reg === true, 'new: the register form mounts into the host');

const inn = boot('#/country', { token: 't', role: 'owner', name: 'N', entity: 'E', bridgeId: 'B' });
check(vm.runInContext('SESSION.token === "t" && SESSION.entityId === "E1" && SESSION.actorId === null', inn.ctx), 'in: the session is kept on SESSION, with the one-person entity');
check(inn.names('CBCountry.mount').length === 1 && inn.names('win.addEventListener').map((c) => c[1][0]).join() === 'hashchange', 'in: Country mounts first and one hashchange listener is added');
const sk = inn.names('CBFrame.mount')[0][1][0].skeleton;
sk.onSection('counters');
check(inn.names('CBSettings.mount').length === 1 && inn.names('CBSettings.mount')[0][1][1] === 'counters' && inn.classes.wide === true, 'in: a section change to Counters mounts CBSettings for it, wide');
sk.onSection('print');
check(inn.names('CBPrint.mount').length === 1, 'in: Print mounts CBPrint');

console.log(failures ? '\nsettings-page-extract: ' + failures + ' FAIL' : '\nsettings-page-extract: all ok');
process.exit(failures ? 1 : 0);
