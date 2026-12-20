#!/usr/bin/env node
// @type: system
/**
 * e2e/walk-leave-shell.cjs - UNSAVED-LEAVE-2 (17 Dec 2026): the shell door of the unsaved-work question is PROVEN in a real browser: a screen or popup that holds typed words asks ONCE on every way out,
 * and one that was only opened, or only searched in, or filled in by the page's own script, NEVER asks (a guard that asks on every move is clicked through within a day: false positives are failures, as in e2e/prof-dirty.cjs).
 *
 * OWNS      the browser proof of three pieces, run against the REAL helper files (public/app/accounts-shell-unsaved.js, modal-leave.js, cb-words.js) on a made-up page that has the shape of app.html
 *           (a #modalhost whose popup is .mover > .modal with a .mx X and a Cancel that calls closeModal(), a side menu whose navTo asks CBUnsaved.leave first, a hash router):
 *             A  a popup of #modalhost: Esc, the X, the dimmed area, Cancel, the browser Back and a refresh each ask once when a person typed; Stay keeps it, Discard closes it; the page's own close after a Save never asks
 *             B  the same popup never asks when it was only opened, when only a search box was typed in, or when the page's script filled a field after painting
 *             C  a screen that registered CBUnsaved.form: the side menu and the browser Back ask (Save · Discard), the router does not paint the other screen while the question is open, and nothing is asked when nothing moved
 *           and, from the TEXT of app.html, that the real page carries what the made-up page stands for (the scripts in this order, navTo asking first, modal() drawing the markup modal-leave.js reads).
 * CALLED BY e2e/run-shard.cjs (walk-*.cjs) - by hand on a box: node e2e/walk-leave-shell.cjs   (never on the laptop)
 * VISUALS   modal-leave.js paints nothing of its own: the only thing it shows is the question of CBConfirm, whose theme (cream and dark, 1366 and 390 widths), AA contrast and locale (every sentence through tx()) belong to that component and its own proofs;
 *           this helper makes no read from a server, so there is no "could not read" case. The cells below prove the behaviour, not the paint.
 * ABSENT    the live app.html boot (it needs the whole stand-in of the shop); the runtime sweep e2e/walk-leave-sweep.cjs stays the measure of the real screens, this file is the proof of the door they all use.
 */
'use strict';
const { chromium } = require('@playwright/test');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PUB = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const MARK = 'zq' + 'Shell9';

/* a page the shape of app.html: the real helper scripts, a made-up router, one registered form screen, one popup drawn the way modal() draws it */
const PAGE = '<!doctype html><title>shell</title><style>.mover{position:fixed;inset:0;background:rgba(0,0,0,.3)}.modal{margin:120px auto;width:420px;background:#fff;padding:12px}</style><button id="menu_a" onclick="navTo(\'a\')">A</button><button id="menu_b" onclick="navTo(\'b\')">B</button><button id="menu_c" onclick="navTo(\'c\')">C</button><button id="open_modal" onclick="openModal(0)">Open</button><button id="open_prefilled" onclick="openModal(1)">Open prefilled</button>'
  + '<div id="main"></div><div id="modalhost"></div>'
  + '<script>function tx(s){return s}function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;")}</script>'
  + '<script src="/app/cb-words.js"></script><script src="/app/accounts-shell-unsaved.js"></script><script src="/app/modal-leave.js"></script>'
  + '<script>var routed=[];window.saved=0;'
  + 'function paint(k){routed.push(k);CBUnsaved.reset();document.getElementById("main").innerHTML=k==="b"?"<input id=\\"sf\\" value=\\"\\">":k==="c"?"<input id=\\"wf\\" value=\\"\\"><input id=\\"ws\\" type=\\"search\\"><input id=\\"wp\\" value=\\"\\">":"<p id=\\"screen\\">"+k+"</p>";'
  + 'if(k==="c"){CBUnsaved.watch("main",{skip:function(i){return i.type==="search"},save:function(){window.saved++;CBUnsaved.settle("main");return Promise.resolve()}});document.getElementById("wp").value="filled by the page"}'
  + 'if(k==="b")CBUnsaved.form({dirty:function(){return CBUnsaved.domDirty("main")},save:function(){window.saved++;return Promise.resolve()}})}'
  + 'function route(){paint((location.hash||"#a").slice(1))}window.addEventListener("hashchange",route);'
  + 'function navTo(k){if(window.CBUnsaved&&CBUnsaved.isDirty())return CBUnsaved.leave(function(){navTo(k)});location.hash="#"+k}'
  + 'function closeModal(){document.getElementById("modalhost").innerHTML=""}function modalBackdrop(){closeModal()}'
  + 'function saveModal(){window.saved++;closeModal()}'
  + 'function openModal(pre){document.getElementById("modalhost").innerHTML="<div class=\\"mover\\" onclick=\\"modalBackdrop()\\"><div class=\\"modal\\" role=\\"dialog\\" onclick=\\"event.stopPropagation()\\"><div class=\\"mhd\\"><b>t</b><button class=\\"mx\\" onclick=\\"closeModal()\\" aria-label=\\"Close\\">x</button></div>'
  + '<input id=\\"mf\\" value=\\"\\"><input id=\\"ms\\" type=\\"search\\" data-testid=\\"search-box\\"><button id=\\"mcancel\\" onclick=\\"closeModal()\\">Cancel</button><button id=\\"msave\\" onclick=\\"saveModal()\\">Save</button></div></div>";'
  + 'if(pre)document.getElementById("mf").value="from the page"}'
  + 'document.addEventListener("keydown",function(e){if(e.key==="Escape")closeModal()});route();</script>';

let pass = 0, fail = 0;
const say = (ok, name, more) => { if (ok) pass++; else fail++; console.log((ok ? '  ok  ' : '  XX  ') + name + (ok || !more ? '' : '   [' + more + ']')); };

(async () => {
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (rel === 'shell.html') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(PAGE); }
    const file = path.join(PUB, rel);
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();

  /** a fresh page; seen.unload counts beforeunload prompts (accepted, so the page leaves) */
  async function open(hash) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, serviceWorkers: 'block' });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    const page = await ctx.newPage(), seen = { unload: 0, errors: [] };
    page.on('dialog', (dlg) => { if (dlg.type() === 'beforeunload') seen.unload++; dlg.accept().catch(() => {}); });
    page.on('pageerror', (err) => seen.errors.push(String(err.message || err)));
    await page.goto(base + '/shell.html' + (hash || ''));
    return { ctx, page, seen };
  }
  const questions = (page) => page.locator('#cb_confirm[open]').count();
  const modalOpen = (page) => page.evaluate(() => !!document.querySelector('#modalhost .modal'));
  const value = (page, sel) => page.evaluate((s) => (document.querySelector(s) || {}).value, sel);
  const settle = (page) => page.waitForTimeout(700);
  /** open the popup and type the marker (a real keystroke, so the person's touch is recorded) */
  async function popupTyped(opts) {
    const h = await open();
    await h.page.click('#open_modal');
    await h.page.click('#mf'); await h.page.keyboard.type(MARK);
    return h;
  }
  const ways = {
    esc: (p) => p.keyboard.press('Escape'),
    x: (p) => p.click('#modalhost .mx'),
    backdrop: (p) => p.mouse.click(5, 5),
    cancel: (p) => p.click('#mcancel'),
  };

  /* ---- A: typed words in a popup ask once on each way out; Stay keeps, Discard closes ---- */
  for (const [name, press] of Object.entries(ways)) {
    const h = await popupTyped();
    await press(h.page); await settle(h.page);
    const asked = await questions(h.page), kept = await value(h.page, '#mf');
    say(asked === 1 && await modalOpen(h.page) && kept === MARK, 'A popup · ' + name + ' · asks once, the popup stays with the words', 'questions=' + asked + ' kept=' + kept);
    await h.page.click('[data-testid="confirm-cancel"]'); await settle(h.page);
    say(await modalOpen(h.page) && await value(h.page, '#mf') === MARK && await questions(h.page) === 0, 'A popup · ' + name + ' · Stay keeps the words and the question goes');
    await press(h.page); await settle(h.page); await h.page.click('[data-testid="confirm-ok"]'); await settle(h.page);
    say(!(await modalOpen(h.page)) && await questions(h.page) === 0, 'A popup · ' + name + ' · Discard closes it');
    say(h.seen.errors.length === 0, 'A popup · ' + name + ' · no script error', h.seen.errors.join(' | '));
    await h.ctx.close();
  }
  { /* the browser Back: the question comes, the popup stays; Stay keeps it; the page does not move */
    const h = await open(); await h.page.click('#menu_b'); await settle(h.page);
    await h.page.click('#open_modal'); await h.page.click('#mf'); await h.page.keyboard.type(MARK);
    await h.page.goBack(); await settle(h.page);
    say(await questions(h.page) === 1 && await modalOpen(h.page) && await value(h.page, '#mf') === MARK, 'A popup · browser Back · asks once and the popup stays', 'questions=' + await questions(h.page));
    await h.page.click('[data-testid="confirm-cancel"]'); await settle(h.page);
    say(await modalOpen(h.page) && await h.page.evaluate(() => location.hash) === '#b', 'A popup · browser Back · Stay leaves the page where it was');
    await h.ctx.close();
  }
  { /* a refresh: the browser's own question */
    const h = await popupTyped(); await h.page.reload(); await settle(h.page);
    say(h.seen.unload >= 1, 'A popup · refresh · the browser asks (beforeunload)', 'prompts=' + h.seen.unload);
    await h.ctx.close();
  }
  { /* the page's own close after a Save is not a way out */
    const h = await popupTyped(); await h.page.click('#msave'); await settle(h.page);
    say(!(await modalOpen(h.page)) && await questions(h.page) === 0, 'A popup · Save then the page closes it · never asks');
    await h.ctx.close();
  }

  /* ---- B: no words moved, no question: the false positives ---- */
  for (const [name, press] of Object.entries(ways)) {
    const h = await open(); await h.page.click('#open_modal'); await press(h.page); await settle(h.page);
    say(!(await modalOpen(h.page)) && await questions(h.page) === 0, 'B popup only opened · ' + name + ' · closes with no question');
    await h.ctx.close();
  }
  for (const [name, press] of Object.entries(ways)) {
    const h = await open(); await h.page.click('#open_modal'); await h.page.click('#ms'); await h.page.keyboard.type('find me'); await press(h.page); await settle(h.page);
    say(!(await modalOpen(h.page)) && await questions(h.page) === 0, 'B only a search box typed · ' + name + ' · closes with no question');
    await h.ctx.close();
  }
  for (const [name, press] of Object.entries(ways)) {
    const h = await open(); await h.page.click('#open_prefilled'); await press(h.page); await settle(h.page);
    say(!(await modalOpen(h.page)) && await questions(h.page) === 0, 'B a field the page filled by script · ' + name + ' · closes with no question');
    await h.ctx.close();
  }
  { const h = await open(); await h.page.click('#open_modal'); await h.page.reload(); await settle(h.page);
    say(h.seen.unload === 0, 'B popup only opened · refresh · the browser is not asked', 'prompts=' + h.seen.unload); await h.ctx.close(); }
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.click('#open_modal'); await h.page.goBack(); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => location.hash) !== '#b', 'B popup only opened · browser Back · goes back with no question'); await h.ctx.close(); }

  /* ---- C: a registered screen: the side menu and Back ask (Save · Discard); untouched asks nothing ---- */
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'C screen untouched · side menu · moves with no question'); await h.ctx.close(); }
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.goBack(); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'C screen untouched · browser Back · goes back with no question'); await h.ctx.close(); }
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.click('#sf'); await h.page.keyboard.type(MARK); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 1 && await h.page.evaluate(() => routed[routed.length - 1]) === 'b' && await value(h.page, '#sf') === MARK, 'C screen typed · side menu · asks once, still on the screen with the words');
    await h.page.click('[data-testid="confirm-ok"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 1 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'C screen typed · side menu · Save saves, then goes on');
    await h.ctx.close(); }
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.click('#sf'); await h.page.keyboard.type(MARK); await h.page.click('#menu_a'); await settle(h.page);
    await h.page.click('[data-testid="confirm-discard"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a' && await questions(h.page) === 0, 'C screen typed · side menu · Discard goes on without saving'); await h.ctx.close(); }
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.click('#sf'); await h.page.keyboard.type(MARK);
    const before = await h.page.evaluate(() => routed.length);
    await h.page.goBack(); await settle(h.page);
    say(await questions(h.page) === 1 && await h.page.evaluate((from) => routed.slice(from).indexOf('a'), before) === -1 && await value(h.page, '#sf') === MARK, 'C screen typed · browser Back · asks once, the router does not paint the other screen, the words stay', 'questions=' + await questions(h.page) + ' routed=' + await h.page.evaluate(() => routed.join()));
    await h.page.click('[data-testid="confirm-ok"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 1 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'C screen typed · browser Back · Save saves and then goes back');
    await h.ctx.close(); }
  { const h = await open(); await h.page.click('#menu_b'); await settle(h.page); await h.page.click('#sf'); await h.page.keyboard.type(MARK); await h.page.reload(); await settle(h.page);
    say(h.seen.unload >= 1, 'C screen typed · refresh · the browser asks (beforeunload)', 'prompts=' + h.seen.unload); await h.ctx.close(); }

  /* ---- D: what already worked keeps working (false positives): a dialog drawn over a typed popup answers its own Escape; a question answered No never reaches a sheet's or router's Back ---- */
  { const h = await popupTyped();
    await h.page.evaluate(() => { window.ownCancel = 0; var d = document.createElement('dialog'); d.id = 'over'; d.innerHTML = '<button>ok</button>'; d.addEventListener('cancel', function (e) { e.preventDefault(); window.ownCancel++; d.close(); }); document.body.appendChild(d); d.showModal(); });
    await h.page.keyboard.press('Escape'); await settle(h.page);
    say(await h.page.evaluate(() => window.ownCancel) === 1 && await questions(h.page) === 0, 'D dialog over a typed popup · Escape answers the dialog (no leave question, the popup stays)', 'own=' + await h.page.evaluate(() => window.ownCancel) + ' questions=' + await questions(h.page)); await h.ctx.close(); }
  for (const answer of ['confirm-cancel', 'confirm-ok']) {
    const h = await open();
    await h.page.evaluate(() => { window.pops = 0; window.trail = []; window.addEventListener('popstate', function () { window.trail.push('bubble'); }); window.addEventListener('popstate', function (e) { window.trail.push('capture ' + e.eventPhase); }, true); window.addEventListener('popstate', function () { window.pops++; }); CBConfirm('Sure?', 'x', 'Yes', function () {}, false, function () {}); });
    await h.page.click('[data-testid="' + answer + '"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.pops) === 0 && await questions(h.page) === 0, 'D a question answered ' + (answer === 'confirm-ok' ? 'Yes' : 'No') + ' · no Back reaches the sheet or router listening for popstate', 'pops=' + await h.page.evaluate(() => window.pops) + ' trail=' + await h.page.evaluate(() => (window.trail || []).join('|') + ' swallow=' + typeof cbSwallowOwnBack)); await h.ctx.close();
  }
  { const h = await open();
    await h.page.evaluate(() => { window.pops = 0; window.addEventListener('popstate', function () { window.pops++; }); CBConfirm('Sure?', 'x', 'Yes', function () {}, false, function () {}); });
    await h.page.keyboard.press('Escape'); await settle(h.page);
    say(await h.page.evaluate(() => window.pops) === 0 && await questions(h.page) === 0, 'D a question answered by Escape · no Back reaches the sheet or router', 'pops=' + await h.page.evaluate(() => window.pops)); await h.ctx.close(); }
  { const h = await open();
    await h.page.evaluate(() => { window.pops = 0; window.addEventListener('popstate', function () { window.pops++; }); CBConfirm('Sure?', 'x', 'Yes', function () {}, false, function () {}); });
    await h.page.goBack(); await settle(h.page);
    say(await h.page.evaluate(() => window.pops) >= 1 && await questions(h.page) === 0, "D a question and the person's own Back · Back still answers No and is seen once", 'pops=' + await h.page.evaluate(() => window.pops)); await h.ctx.close(); }

  /* ---- E: a plain form registered with CBUnsaved.watch (the circle screens: no model of their own, a host element): asks on every exit once a person typed; never for a search box, a page-filled field, nothing typed, or after Save ---- */
  const toC = async (h) => { await h.page.click('#menu_c'); await settle(h.page); };
  { const h = await open(); await toC(h); await h.page.click('#wf'); await h.page.keyboard.type(MARK); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 1 && await h.page.evaluate(() => routed[routed.length - 1]) === 'c' && await value(h.page, '#wf') === MARK, 'E watched form typed · side menu · asks once and stays with the words', 'questions=' + await questions(h.page));
    await h.page.click('[data-testid="confirm-ok"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 1 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'E watched form typed · side menu · Save saves, then goes on');
    await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.click('#wf'); await h.page.keyboard.type(MARK); await h.page.click('#menu_a'); await settle(h.page);
    await h.page.click('[data-testid="confirm-discard"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a' && await questions(h.page) === 0, 'E watched form typed · side menu · Discard goes on without saving'); await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.click('#wf'); await h.page.keyboard.type(MARK);
    const before = await h.page.evaluate(() => routed.length); await h.page.goBack(); await settle(h.page);
    say(await questions(h.page) === 1 && await h.page.evaluate((from) => routed.slice(from).indexOf('a'), before) === -1 && await value(h.page, '#wf') === MARK, 'E watched form typed · browser Back · asks once, the screen stays with the words'); await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.click('#wf'); await h.page.keyboard.type(MARK); await h.page.reload(); await settle(h.page);
    say(h.seen.unload >= 1, 'E watched form typed · refresh · the browser asks (beforeunload)', 'prompts=' + h.seen.unload); await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'E watched form only opened (one field filled by the page) · side menu · no question'); await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.click('#ws'); await h.page.keyboard.type('find me'); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'E watched form, only a search box typed · side menu · no question'); await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.click('#wf'); await h.page.keyboard.type(MARK); await h.page.evaluate(() => CBUnsaved.settle('main')); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'E watched form typed, then saved (settled) · side menu · no question'); await h.ctx.close(); }
  { const h = await open(); await toC(h); await h.page.evaluate(() => { CBUnsaved.watch('main', { save: function () { return Promise.resolve(); } }); CBUnsaved.watch('main', { save: function () { return Promise.resolve(); } }); });
    await h.page.click('#wf'); await h.page.keyboard.type(MARK); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 1, 'E watched twice (a repaint registers again) · one question, never two', 'questions=' + await questions(h.page)); await h.ctx.close(); }

  /* ---- F: the small apps' side menu (finance.html, crm.html: <a href="#/..."> links) runs the REAL cbGuardNavLinks of accounts-shell.js: typed words ask once, nothing typed moves at once ---- */
  const shellSrc = fs.readFileSync(path.join(PUB, 'app', 'accounts-shell.js'), 'utf8');
  const navFn = (shellSrc.match(/function cbGuardNavLinks\(nav\) \{[^\n]*\n/) || [''])[0];
  const withNav = async () => { const h = await open(); await h.page.evaluate((src) => { document.getElementById('main').innerHTML = '<nav id="nav"><a id="lk" href="#/parties">Parties</a></nav><div id="host"><input id="nf" value=""></div>'; (0, eval)(src + '\ncbGuardNavLinks(document.getElementById("nav"));'); CBUnsaved.reset(); CBUnsaved.watch("host", { save: function () { window.saved++; CBUnsaved.settle("host"); return Promise.resolve(); } }); }, navFn); return h; };
  say(navFn.length > 0 && /CBUnsaved\.leave\(/.test(navFn), 'F accounts-shell.js has cbGuardNavLinks and it asks through CBUnsaved.leave');
  say(/cbGuardNavLinks\(\$\('nav'\)\)/.test(fs.readFileSync(path.join(PUB, 'app', 'finance-page.js'), 'utf8')), 'F finance.html guards its side menu (cbGuardNavLinks)');
  say(/cbGuardNavLinks\(\$\('nav'\)\)/.test(fs.readFileSync(path.join(PUB, 'app', 'crm-page.js'), 'utf8')), 'F crm.html guards its side menu (cbGuardNavLinks)');
  { const h = await withNav(); await h.page.click('#nf'); await h.page.keyboard.type(MARK); await h.page.click('#lk'); await settle(h.page);
    say(await questions(h.page) === 1 && await h.page.evaluate(() => location.hash) !== '#/parties' && await value(h.page, '#nf') === MARK, 'F small-app menu link · typed · asks once and stays with the words');
    await h.page.click('[data-testid="confirm-ok"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 1 && await h.page.evaluate(() => location.hash) === '#/parties', 'F small-app menu link · typed · Save saves, then the link goes');
    await h.ctx.close(); }
  { const h = await withNav(); await h.page.click('#nf'); await h.page.keyboard.type(MARK); await h.page.click('#lk'); await settle(h.page); await h.page.click('[data-testid="confirm-discard"]'); await settle(h.page);
    say(await h.page.evaluate(() => window.saved) === 0 && await h.page.evaluate(() => location.hash) === '#/parties', 'F small-app menu link · typed · Discard goes without saving'); await h.ctx.close(); }
  { const h = await withNav(); await h.page.click('#lk'); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => location.hash) === '#/parties', 'F small-app menu link · nothing typed · goes at once, no question'); await h.ctx.close(); }

  /* ---- G: each circle area registers its typed fields on the host that holds them (finance: the menu above; CRM: the consent reason; Settings: counter, key, rule rows; Register): the host id in the code is a real element of its own markup ---- */
  const code = (f) => fs.readFileSync(path.join(PUB, 'app', f), 'utf8');
  const hostOf = (src, host) => src.includes("CBUnsaved.watch('" + host + "'") && src.includes('id="' + host + '"') || src.includes("CBUnsaved.watch('" + host + "'") && src.includes("'" + host + "'");
  say(hostOf(code('cap-crm-privacy.js'), 'crm_consent_ask') && /id="crm_consent_ask"/.test(code('cap-crm.js') + code('cap-crm-privacy.js') + fs.readFileSync(path.join(PUB, 'crm.html'), 'utf8')), 'G CRM: the consent reason box is watched on #crm_consent_ask, an element of the record');
  say(hostOf(code('cap-settings.js'), 'sx_ctr_bar') && hostOf(code('cap-settings.js'), 'sx_key_bar') && /CBUnsaved\.watch\(listEl\)/.test(code('cap-settings.js')), 'G Settings: the counter bar, the key bar and the rules list are each watched');
  say(/CBUnsaved\.form\(\{ key: 'register-form', dirty: regMoved \}\)/.test(code('register-form.js')), 'G Settings > New shop: the register form is registered');
  say(/CBUnsaved\.watch\(node\)/.test(code('cap-admin.js')), 'G Help desk: the knowledge-base answer is watched');
  say(/CBUnsaved\.watch\(body\)/.test(code('cap-books-waiting-view.js')), 'G Books: the add-account form (bkAccounts) is watched');
  say(/CBUnsaved\.leave\(function \(\) \{ pane\(k\); \}/.test(fs.readFileSync(path.join(PUB, 'tasks.html'), 'utf8')), 'G Tasks: the side menu asks through CBUnsaved.leave before it moves a section');
  say(/OPENING\.edited = true; OPENING\.rows\[i\]\.bills\.splice/.test(code('cap-opening-bills.js')), 'G Books: removing an opening bill counts as an unsaved change');
  { const h = await open(); await h.page.evaluate(() => { document.getElementById('main').innerHTML = '<div id="crm_consent_ask"><input id="why" value=""></div>'; CBUnsaved.reset(); CBUnsaved.watch('crm_consent_ask'); });
    await h.page.click('#why'); await h.page.keyboard.type(MARK); await h.page.click('#menu_a'); await settle(h.page);
    say(await questions(h.page) === 1 && await value(h.page, '#why') === MARK, 'G CRM consent reason typed (watched exactly as the code does) · side menu · asks once, Discard or Stay (no Save)');
    await h.page.click('[data-testid="confirm-ok"]'); await settle(h.page);
    say(await questions(h.page) === 0 && await h.page.evaluate(() => routed[routed.length - 1]) === 'a', 'G CRM consent reason · Discard goes on'); await h.ctx.close(); }

  /* ---- H: a question (CBConfirm) with a typed box (Reverse's reason, Hold's note): Esc, the dimmed area, Back and a refresh do not drop it silently ---- */
  const askTyped = async (h, typed) => {
    await h.page.addScriptTag({ url: '/app/sheet-dialog.js' });
    await h.page.evaluate(() => { window.said = { yes: 0, no: 0 }; CBConfirm('Reverse this entry?', '<input id="en_reason" name="en_reason" class="inp">', 'Reverse', function () { window.said.yes++; }, true, function () { window.said.no++; }); });
    if (typed) { await h.page.click('#en_reason'); await h.page.keyboard.type(MARK); }
  };
  const said = (h) => h.page.evaluate(() => window.said);
  const hinted = (h) => h.page.locator('#cb_confirm [data-testid="confirm-typed"]').count();
  { const h = await open(); await askTyped(h, false); await h.page.keyboard.press('Escape'); await settle(h.page);
    say(await questions(h.page) === 0 && (await said(h)).no === 1, 'H confirm, nothing typed · Esc · closes as No at once, no extra question'); await h.ctx.close(); }
  { const h = await open(); await askTyped(h, true); await h.page.keyboard.press('Escape'); await settle(h.page);
    say(await questions(h.page) === 1 && await hinted(h) === 1 && await value(h.page, '#en_reason') === MARK && (await said(h)).no === 0, 'H confirm, reason typed · Esc · stays open with the words and says what is lost');
    await h.page.keyboard.press('Escape'); await settle(h.page);
    say(await questions(h.page) === 0 && (await said(h)).no === 1, 'H confirm, reason typed · second Esc · closes as No'); await h.ctx.close(); }
  { const h = await open(); await askTyped(h, true); await h.page.mouse.click(5, 5); await settle(h.page);
    say(await questions(h.page) === 1 && await hinted(h) === 1 && await value(h.page, '#en_reason') === MARK, 'H confirm, reason typed · the dimmed area · stays open with the words'); await h.ctx.close(); }
  { const h = await open(); await askTyped(h, true); await h.page.goBack(); await settle(h.page);
    say(await questions(h.page) === 1 && await hinted(h) === 1 && await value(h.page, '#en_reason') === MARK && (await said(h)).no === 0, 'H confirm, reason typed · browser Back · stays open with the words'); await h.ctx.close(); }
  { const h = await open(); await askTyped(h, true); await h.page.reload(); await settle(h.page);
    say(h.seen.unload >= 1, 'H confirm, reason typed · refresh · the browser asks (beforeunload)', 'prompts=' + h.seen.unload); await h.ctx.close(); }
  { const h = await open(); await askTyped(h, true); await h.page.click('[data-testid="confirm-cancel"]'); await settle(h.page);
    say(await questions(h.page) === 0 && (await said(h)).no === 1, 'H confirm, reason typed · its own Cancel button · closes as No (the person chose it)'); await h.ctx.close(); }

  /* ---- the real app.html carries what the made-up page stands for ---- */
  const app = fs.readFileSync(path.join(PUB, 'app.html'), 'utf8');
  const at = (needle) => app.indexOf(needle);
  say(at('accounts-shell-unsaved.js') > 0 && at('cb-words.js') > 0 && at('/app/sheet-dialog.js') > at('/app/ui-field.js') && at('/app/modal-leave.js') > at('accounts-shell-unsaved.js') && at('/app/modal-leave.js') > at('cb-words.js'), 'app.html loads cb-words.js, accounts-shell-unsaved.js, sheet-dialog.js (after ui-field.js) and modal-leave.js in that order');
  say(/function navTo\(k\) \{\s*(?:\/\*[\s\S]*?\*\/\s*)?if \(window\.CBUnsaved && CBUnsaved\.isDirty\(\)\) return CBUnsaved\.leave\(/.test(app), 'app.html navTo asks CBUnsaved.leave first');
  say(/id="modalhost"/.test(app) && /class="mover" onclick="modalBackdrop\(\)"/.test(app) && /class="modal\$\{wide/.test(app) && /class="mx" onclick="closeModal\(\)"/.test(app), 'app.html modal() draws #modalhost > .mover > .modal with its .mx X: the markup modal-leave.js reads');

  await browser.close(); srv.close();
  console.log('\nwalk-leave-shell: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((err) => { console.log('  XX  the walk stopped: ' + String(err && err.stack || err).slice(0, 500)); process.exit(1); });
