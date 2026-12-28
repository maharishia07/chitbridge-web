#!/usr/bin/env node
'use strict';
/**
 * e2e/lib/unsaved-inventory.cjs - the UNSAVED-LEAVE INVENTORY: every place where a person types or chooses something that a Save/OK sends,
 * and whether leaving it by each way out asks first (the owner, 2026-08-20: "if the user edits something and comes out without saving, we have to ask
 * for confirmation"; 17 Dec 2026: "do we have a measure how many such areas there are and how many are closed?").
 *
 * OWNS      the static scan of public/*.html and public/app/*.js: units (a function that paints inputs, selects, textareas or contenteditable AND
 *           reaches a write call), the way each is guarded on each exit, the generated report (--json / --md; the kept copy is PM/UNSAVED-INVENTORY.* of the docs repo), the baseline e2e/fixtures/unsaved-baseline.json, and the numbers.
 * CALLED BY e2e/unsaved-inventory-guard.test.cjs (CI: the ratchet) - by hand: node tools/unsaved-inventory.cjs [--json FILE] [--md FILE] [--baseline] [--summary]
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system   OWNER cb-ux-locale   RISK plain
 *
 * WHAT A UNIT IS. The innermost NAMED function whose text paints a control (not hidden, not a search / filter box) and that writes: its own text
 *   holds a write call (api(key) where key is a POST/PUT/PATCH/DELETE route of the route tables, api(..., {body}), fetch with a method, CBAction.run /
 *   once / ask), or it calls / names (onclick="name(") a function of the same file or a function name defined once in the product that does (two hops).
 *   Static markup of an html page counts as the unit "<page>::markup". A scan cannot see a form assembled only by a helper in another file; the
 *   sweep e2e/walk-leave-sweep.cjs (runtime, five ways out) is the other half of the measure and this file says so in the report.
 * THE EXITS.   screen unit: menu (side menu / rail), back (browser Back), reload (tab close or reload), switch (switching client or shop).
 *              popup unit (paints inside modal(), dialog, sheet): close (Esc, the X, the dimmed area), back, reload; menu and switch are n/a, the popup is modal.
 *   An exit is "yes" only when evidence in the code says so (the evidence is computed below from the helpers' own text, never typed):
 *   M-SHEET  public/app/sheet-dialog.js, on every page that loads it: dialog.sheet / dialog[data-pop] popups ask on Esc, X, backdrop, Back, reload.
 *   M-UNSAVED public/app/accounts-shell-unsaved.js: a screen registers CBUnsaved.form({dirty, save}); reload asks for every page; menu asks only where the page's own
 *            router calls CBUnsaved.leave (settings.html today); Back and switch are not handled.
 *   M-PROF   public/app/cap-admin-guard.js profGuard: Profile and Settings sections ask (Stay / Discard / Save and continue) on section moves, but app.html's side menu
 *            (navTo) does not call it, and nothing asks on reload, Back or switch.
 *   none     modal() popups of app.html are div popups: sheet-dialog.js is not loaded there, so Esc, X, Back and reload drop what was typed.
 * ONE HOME: CBUnsaved (accounts-shell-unsaved.js) + sheet-dialog.js for popups + (on branches p2-setup-1217 and p2scr, not merged) cbConfirmHoldBack in cb-words.js for Back.
 */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..'), PUB = path.join(ROOT, 'public');
const BASE = path.join(ROOT, 'e2e', 'fixtures', 'unsaved-baseline.json');

/* workshop and design pages, tester tools: not the product a shop uses, never counted (the reason is printed in the report) */
const WORKSHOP = /(^|\/)(design-mock|cart-design|screen-gallery|ui-standard|standards|testing|chart-sample|lifecycle-test|shell-lab|signin-lab|conversion-lab|list-lab|product-lab|combo-lab|country-lab|offer-lab|offer-lab-next|network-design|storefront-design|supplier-design|bank-demo|governance-stack|embed|promo|bill-print)\.html$|(^|\/)lab\/|(^|\/)cap-testing\.js$|(^|\/)chit-sheet-sample\.js$|(^|\/)bank-demo-[a-z]+\.js$/;
/* the circle (Athi 2 Dec): circle.json file_regex of the docs repo (toolset/coverage/circle.json, copied here because CI of this repo cannot read the docs repo) + Athi 17 Dec: entries, firm and settings */
const CIRCLE_FILE = /(^|\/)(cap-)?(books?|bank|bas|ledger|recon|party|parties|crm|collections?|payables?|finance|gst|period|voucher|journal|daybook|dues|cheque|entry|entries|register|move-in|opening|settings|shop|admin|country|firm|grant|accounts|statement)[-_.a-z]*$/i;
const CIRCLE_PAGES = /(^|\/)(finance|crm|accounts|settings)\.html$/;
const CIRCLE_FN = /bank|book|\bbas\b|ledger|recon|part(y|ies)|crm|finance|entry|statement|daybook|voucher|journal|period|profile|setting|firm|grant|iam/i;

const read = (p) => fs.readFileSync(p, 'utf8');
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

/** the text with the insides of comments and of '...' / "..." literals blanked (same length, so offsets keep): a word followed by ( inside a CSS string or a comment is not a call */
const maskCache = new Map(); /* no ceiling: the functions alone filled the 5000 it had, and every whole file asked for after that was masked again for each unit (325 of 431 s on a box, 28 Dec 2026) */
function maskText(src) {
  if (maskCache.has(src)) return maskCache.get(src);
  const res = maskRaw(src); maskCache.set(src, res); return res;
}
function maskRaw(src) {
  const out = src.split(''); const n = src.length; let i = 0;
  const blank = (from, to) => { for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' '; };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { let e = src.indexOf('\n', i); if (e < 0) e = n; blank(i, e); i = e; continue; }
    if (c === '/' && d === '*') { let e = src.indexOf('*/', i + 2); e = e < 0 ? n : e + 2; blank(i, e); i = e; continue; }
    if (c === '"' || c === "'") { let k = i + 1; while (k < n && src[k] !== c && src[k] !== '\n') { if (src[k] === '\\') k++; k++; } blank(i + 1, k); i = k + 1; continue; }
    if (c === '`') { i++; while (i < n && src[i] !== '`') { if (src[i] === '\\') i++; i++; } i++; continue; }
    i++;
  }
  return out.join('');
}
/* ---------------------------------------------------------------- scanner: function ranges, string / template / comment / regex aware */
function scanFunctions(src) {
  const fns = []; const stack = []; let i = 0, line = 1; const n = src.length;
  let pending = null, parenDepth = 0, inParams = false, last = '', tplStack = [];
  const ident = /[A-Za-z_$][\w$]*/y;
  const regexOk = () => /[(,=:\[!&|?{};+\-*%<>~^]$|^$|\breturn$|\btypeof$/.test(last);
  const push = (kind, extra) => stack.push(Object.assign({ kind }, extra || {}));
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { line++; i++; continue; }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2; for (let k = i; k < end; k++) if (src[k] === '\n') line++; i = end; continue; }
    if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c && src[i] !== '\n') { if (src[i] === '\\') i++; i++; } i++; last = '"'; continue; }
    if (c === '`') {
      i++;
      while (i < n) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '\n') line++;
        if (src[i] === '`') { i++; break; }
        if (src[i] === '$' && src[i + 1] === '{') { tplStack.push(stack.length); push('tpl'); i += 2; last = '{'; break; }
        i++;
      }
      if (src[i - 1] === '`') last = '"';
      continue;
    }
    if (c === '/' && regexOk()) {
      let k = i + 1, cls = false, ok = false;
      while (k < n && src[k] !== '\n') { if (src[k] === '\\') { k += 2; continue; } if (src[k] === '[') cls = true; else if (src[k] === ']') cls = false; else if (src[k] === '/' && !cls) { ok = true; break; } k++; }
      if (ok) { i = k + 1; while (/[a-z]/.test(src[i] || '')) i++; last = '"'; continue; }
    }
    if (/[A-Za-z_$]/.test(c)) {
      ident.lastIndex = i; const w = ident.exec(src)[0];
      if (w === 'function') {
        let k = i + w.length; while (/\s|\*/.test(src[k] || '')) k++;
        ident.lastIndex = k; const m = ident.exec(src);
        let name = m && m.index === k ? m[0] : null;
        if (!name) { const back = src.slice(Math.max(0, i - 90), i); const bm = back.match(/([A-Za-z_$][\w$.]*)\s*[=:]\s*(?:async\s+)?$/); name = bm ? bm[1].split('.').pop() : null; }
        pending = { name, start: i, line }; inParams = false; parenDepth = 0;
      }
      i += w.length; last = w; continue;
    }
    if (c === '=' && d === '>') {
      const back = src.slice(Math.max(0, i - 160), i);
      const bm = back.match(/([A-Za-z_$][\w$.]*)\s*[=:]\s*(?:async\s*)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*$/);
      let k = i + 2; while (/\s/.test(src[k] || '')) k++;
      if (src[k] === '{') { pending = { name: bm ? bm[1].split('.').pop() : null, start: i, line, arrow: true }; inParams = false; parenDepth = 0; }
      i += 2; last = '>'; continue;
    }
    if (c === '(') { if (pending && !pending.arrow) { parenDepth++; inParams = true; } i++; last = '('; continue; }
    if (c === ')') { if (pending && !pending.arrow && inParams) parenDepth--; i++; last = ')'; continue; }
    if (c === '{') {
      if (pending && (pending.arrow || (inParams && parenDepth === 0) || (!inParams && pending.name === null && false))) {
        push('fn', { rec: { name: pending.name, start: pending.start, bodyStart: i, line: pending.line } }); pending = null; inParams = false;
      } else push('blk');
      i++; last = '{'; continue;
    }
    if (c === '}') {
      const top = stack.pop();
      if (top && top.kind === 'fn') { top.rec.end = i + 1; fns.push(top.rec); }
      if (top && top.kind === 'tpl') { tplStack.pop(); /* back inside the template text */
        i++; while (i < n) { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '\n') line++; if (src[i] === '`') { i++; break; }
          if (src[i] === '$' && src[i + 1] === '{') { tplStack.push(stack.length); push('tpl'); i += 2; break; } i++; }
        last = '"'; continue; }
      i++; last = '}'; continue;
    }
    if (c === ';' && pending && !inParams && !pending.arrow) pending = null;
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return fns;
}
const lineOf = (src, off) => { let l = 1; for (let k = 0; k < off; k++) if (src.charCodeAt(k) === 10) l++; return l; };

/* ---------------------------------------------------------------- patterns */
const NOT_A_NAME = /^(on[a-z]+|run|leave|html|paint|init|render|show|open|load|go|done|then|fn|cb|handler|click)$/i; /* a property name, not a screen */
const CONTROL = /<(input|select|textarea)\b([^>]*)>|contenteditable/gi;
const isRealControl = (attrs) => !/type\s*=\s*["']?(hidden|button|submit|reset|image)/i.test(attrs || '') && !/(search|filter|find|sort|q_|_q\b|pager|page-size|pagesize)/i.test(attrs || '');
const WRITE_FN = /\bfetch\s*\([^)]*method\s*:\s*['"](POST|PUT|PATCH|DELETE)|\bCBAction\.(run|once|ask)\s*\(|\bapi\s*\([^)]*\bbody\s*:|\bapiSend\s*\(|\bapi\s*\(\s*['"][A-Za-z0-9_]+['"]\s*,\s*\{[^}]*\bbody\b/;
const COVERED_BY = /unsaved-covered-by:\s*([\w./-]+)::([\w$]+)/, POPUP_IN = /unsaved-popup-in:\s*([\w./-]+)::([\w$]+)/, EXEMPT = /unsaved-exempt:\s*([^\n*]+)/; /* a unit may NAME the function that guards it (checked: that function must hold the registration / the dialog), or say in words why it holds no unsaved work (listed in the report, never counted as guarded) */
const REGISTER = /\bCBUnsaved\.(form|watch)\s*\(/; /* the ONE helper: a screen registers a form (form) or a plain form by its host id, once per mount (watch) */
const regTest = (text) => REGISTER.test(maskText(text)); /* a registration inside a comment or a string is no registration */
const POPUP_USE = /\bui\.dialog\s*\(|\.sheet\s*\(|\bmodal\s*\(|\bshowModal\s*\(|<dialog\b|class\s*=\s*["'][^"']*\bsheet\b|data-pop\b|\bopenSheet\s*\(|\bCBFocusPop\b|\bsheetOpen\s*\(|\bCBSheet/;
const DIALOG_TECH = /\bui\.dialog\s*\(|\.sheet\s*\(|<dialog\b|class\s*=\s*["'][^"']*\bsheet\b|showModal\s*\(|\bCBSheet|\bopenSheet\s*\(|\bsheetOpen\s*\(/;

/* route keys that write: { m: 'POST', p: '/api/..' } in the route tables of public/app */
function writeKeys(files) {
  const keys = new Set();
  for (const f of files) { const s = f.text; const re = /([A-Za-z0-9_]+)\s*:\s*\{\s*m\s*:\s*['"](POST|PUT|PATCH|DELETE)['"]/g; let m; while ((m = re.exec(s))) keys.add(m[1]); }
  return keys;
}

/* ---------------------------------------------------------------- the scan */
function loadFiles() {
  const out = [];
  const walk = (dir, depth) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < 2 && !/vendor|data|fonts|pics|illustrations|docs|guides|cmdb|engine/.test(e.name)) walk(p, depth + 1); continue; }
    if (/\.(js|html)$/.test(e.name) && !/\.min\.js$/.test(e.name) && !/^strings-|^screens\.js$|^locale/.test(e.name)) out.push({ path: p, rel: rel(p), text: read(p) });
  } };
  walk(PUB, 0); return out;
}
/** [{ code, offset }]: the JS of a file (a .js file whole; an html page: each inline <script> block, offset kept so lines match) */
function jsBlocks(f) {
  if (f.rel.endsWith('.js')) return [{ code: f.text, offset: 0 }];
  const blocks = []; const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi; let m;
  while ((m = re.exec(f.text))) if (!/\bsrc\s*=/.test(m[1]) && m[2].trim()) blocks.push({ code: m[2], offset: m.index + m[0].indexOf('>') + 1 });
  return blocks;
}

function evidence(files) {
  const by = (r) => (files.find((f) => f.rel === r) || { text: '' }).text;
  const un = by('public/app/accounts-shell-unsaved.js'), sd = by('public/app/sheet-dialog.js'), app = by('public/app.html');
  const nav = (app.match(/function navTo\(k\)\s*\{[\s\S]{0,2500}?\n\}/) || [''])[0];
  const pages = {}; for (const f of files) if (f.rel.endsWith('.html') && f.rel.split('/').length === 2) {
    const pt = f.text + (/^public\/[a-z-]+\.html$/.test(f.rel) ? files.filter((own) => own.rel.indexOf('public/app/' + f.rel.slice(7, -5) + '-page') === 0 && /\.js$/.test(own.rel)).map((own) => own.text).join('') : ''); /* a page's own scripts (app/<page>-page*.js, moved out of line 20 Dec; the same files e2e/lib/page-text.cjs joins): the page is read with them */ pages[f.rel] = { sheetDialog: /sheet-dialog\.js/.test(pt), unsavedJs: /accounts-shell-unsaved\.js/.test(pt), leaveCall: /CBUnsaved\.leave\s*\(|\bcbGuardNavLinks\s*\(/.test(pt) && /function cbGuardNavLinks[\s\S]{0,600}CBUnsaved\.leave/.test(by('public/app/accounts-shell.js')), popstate: /popstate/.test(pt), modalLeave: /modal-leave\.js/.test(pt), switchSurface: /books-acting\.js/.test(pt) };
  }
  return {
    unsavedBeforeunload: /addEventListener\(\s*['"]beforeunload/.test(un),
    sheetClose: /['"]cancel['"]/.test(sd) && /onClosePress/.test(sd), sheetBack: /popstate/.test(sd), sheetReload: /beforeunload/.test(sd),
    appNavGuarded: /profGuard\(|setGuard\(/.test(nav), unsavedPopstate: /addEventListener\(\s*['"]popstate/.test(un), switchGuard: /CBUnsaved\.leave/.test(by('public/app/books-acting.js')),
    modalLeaveOk: ((t) => /beforeunload/.test(t) && /backWhen/.test(t) && /Escape/.test(t) && /'click'/.test(t))(by('public/app/modal-leave.js')), holdBackMerged: /cbConfirmHoldBack/.test(by('public/app/cb-words.js')),
    profGuardReload: /beforeunload/.test(by('public/app/cap-admin-guard.js')), pages,
  };
}

/** one exit of one unit: yes = every host page of the unit has the helper, part = some do, no = none (or the helper's own source does not do it) */
function hostCell(unit, haveIt, evidenceOk) {
  if (!evidenceOk) return 'no';
  if (unit.hosts.length && unit.hosts.every(haveIt)) return 'yes';
  return unit.hosts.some(haveIt) ? 'part' : 'no';
}
/** the exits that apply, and what each reads, from the evidence of the helpers' own source (nothing typed in) */
function setExits(unit, ev) {
  const page = (name) => ev.pages[name] || {};
  const popup = unit.kind === 'popup';
  const names = popup ? ['close', 'back', 'reload'] : ['menu', 'back', 'reload', 'switch'];
  /* switching client exists only on pages that load books-acting.js (the acting-for band): elsewhere that exit does not exist */
  const hasSwitch = unit.hosts.some((name) => page(name).switchSurface);
  unit.exits = {}; unit.mechanism = 'none'; unit.note = '';
  for (const name of names) if (name !== 'switch' || hasSwitch) unit.exits[name] = 'no';
  if (popup) return popupExits(unit, ev, page);
  if (unit.registers) {
    unit.mechanism = 'M-UNSAVED';
    unit.exits.reload = hostCell(unit, (name) => page(name).unsavedJs, ev.unsavedBeforeunload);
    unit.exits.back = hostCell(unit, (name) => page(name).unsavedJs, ev.unsavedPopstate);
    unit.exits.menu = hostCell(unit, (name) => page(name).leaveCall, true);
    if (hasSwitch) unit.exits.switch = ev.switchGuard ? 'yes' : 'no';
  } else if (unit.profFile) {
    unit.mechanism = 'M-PROF'; unit.note = 'asks on a Profile / Settings section move only; the side menu, Back, reload and switch do not';
    if (ev.appNavGuarded) unit.exits.menu = 'yes';
    if (ev.profGuardReload) unit.exits.reload = 'yes';
  }
  finishUnit(unit);
}
/** a popup: asks on its close, Back and reload where the host page loads sheet-dialog.js (a native dialog) or modal-leave.js (the div popups of app.html) */
function popupExits(unit, ev, page) {
  const covered = (name) => (name === 'public/app.html' ? page(name).modalLeave : page(name).sheetDialog && unit.dialogTech);
  const evidenceOk = (name) => (name === 'public/app.html' ? ev.modalLeaveOk : ev.sheetClose && ev.sheetBack && ev.sheetReload);
  const have = (name) => !!covered(name) && !!evidenceOk(name);
  if (unit.hosts.some(have)) unit.mechanism = 'M-POPUP';
  for (const name of Object.keys(unit.exits)) unit.exits[name] = hostCell(unit, have, true);
  const missing = unit.hosts.filter((name) => !have(name));
  if (unit.mechanism === 'M-POPUP' && missing.length) unit.note = 'not asked on: ' + missing.join(', ');
  if (unit.mechanism === 'none') unit.note = 'no host page of this popup loads sheet-dialog.js or modal-leave.js';
  finishUnit(unit);
}
function finishUnit(unit) {
  const values = Object.values(unit.exits);
  unit.guarded = values.length > 0 && values.every((value) => value === 'yes');
  unit.guardedAny = values.some((value) => value === 'yes' || value === 'part');
}
function scan(files) {
  const ev = evidence(files), wkeys = writeKeys(files);
  const writeRe = (src) => WRITE_FN.test(src) || [...src.matchAll(/\bapi\s*\(\s*['"]([A-Za-z0-9_]+)['"]/g)].some((m) => wkeys.has(m[1]));
  /* every function of the product: name -> { file, text, ownWrite, calls } for the two-hop link */
  const defs = Object.create(null), perFile = Object.create(null);
  for (const f of files) {
    const list = [];
    for (const b of jsBlocks(f)) for (const fn of scanFunctions(b.code)) {
      const start = fn.start + b.offset, end = fn.end + b.offset; const text = f.text.slice(start, end);
      list.push({ name: fn.name, start, end, line: lineOf(f.text, start), text, bodyStart: fn.bodyStart + b.offset });
    }
    perFile[f.rel] = list;
    for (const fn of list) if (fn.name) { (defs[fn.name] = defs[fn.name] || []).push({ file: f.rel, fn }); }
  }
  const writes = (fn, file, depth, seen) => {
    if (writeRe(fn.text)) return 'own';
    if (depth <= 0) return null;
    const names = new Set([...fn.text.matchAll(/\b([A-Za-z_$][\w$]{3,})\s*\(/g)].map((m) => m[1]));
    for (const m of fn.text.matchAll(/\b([A-Za-z_$][\w$]{5,})\b/g)) if (defs[m[1]] && defs[m[1]].some((x) => x.file === file)) names.add(m[1]); /* a function named without a call: onclick: save, actions: [{ run: save }] */
    for (const nm of names) {
      if (seen.has(nm) || !defs[nm]) continue; seen.add(nm);
      const d = defs[nm]; const mine = d.filter((x) => x.file === file); const pick = mine.length ? mine : d.length === 1 ? d : [];
      for (const x of pick) { const w = writes(x.fn, x.file, depth - (mine.length ? 1 : 2), seen); if (w) return 'via ' + nm; }
    }
    return null;
  };
  /** does a callee (same file, or a name defined once in the product; two hops) hold text the pattern finds? (a popup opened through a helper: bkReasonDialog, confirmAsk) */
  const reaches = (fn, file, pattern) => {
    for (const nm of new Set([...fn.text.matchAll(/\b([A-Za-z_$][\w$]{3,})\s*\(/g)].map((m) => m[1]))) {
      if (!emitters.has(nm) || !defs[nm]) continue; /* only the helper that paints the typed control decides what the control sits in */
      const mine = defs[nm].filter((x) => x.file === file); const pick = mine.length ? mine : defs[nm].length === 1 ? defs[nm] : [];
      if (pick.some((x) => pattern.test(x.fn.text))) return true;
    }
    return false;
  };
  /** a form painted by a part is registered where its caller registers: a function that names it (same file, or a file that names this file) and registers itself, or has a caller that does (three hops up) */
  /** does this function call, directly, one that holds the registration (a name of its own file, or a name defined once in the product)? */
  const callsRegistrar = (fn, file) => [...fn.text.matchAll(/\b([A-Za-z_$][\w$]{3,})\s*\(/g)].some((m) => {
    const all = defs[m[1]] || []; const mine = all.filter((d) => d.file === file); const pick = mine.length ? mine : all.length === 1 ? all : [];
    return pick.some((d) => d.fn !== fn && regTest(d.fn.text));
  });
  /** registers itself, or calls the registrar directly, or does so through a function of its own file (two hops); a dispatcher in another file is not believed (it reaches every screen) */
  const registeredByCallee = (fn, file, depth = 2, seen = new Set()) => {
    if (regTest(fn.text) || callsRegistrar(fn, file)) return true;
    if (depth <= 1) return false;
    for (const nm of new Set([...fn.text.matchAll(/\b([A-Za-z_$][\w$]{3,})\s*\(/g)].map((m) => m[1]))) {
      if (seen.has(nm)) continue; seen.add(nm);
      for (const x of (defs[nm] || []).filter((d) => d.file === file)) if (x.fn !== fn && registeredByCallee(x.fn, file, depth - 1, seen)) return true;
    }
    return false;
  };
  const aliasOf = new Map(); /* var renderX = onePaint(paintX): a call to renderX is a call to paintX */
  for (const f of files) for (const m of f.text.matchAll(/\b(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*[A-Za-z_$][\w$]*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*;/g)) { if (!aliasOf.has(m[2])) aliasOf.set(m[2], []); aliasOf.get(m[2]).push(m[1]); }
  const namedIn = new Map(); /* word -> the functions whose text holds it (built once) */
  const indexWords = () => { for (const g of files) for (const c of perFile[g.rel] || []) for (const w of new Set(c.text.match(/[A-Za-z_$][\w$]{3,}/g) || [])) { if (!namedIn.has(w)) namedIn.set(w, []); namedIn.get(w).push({ file: g.rel, fn: c }); } };
  const registeredByCaller = (fn, file, depth = 5, seen = new Set(), first = true) => {
    if (!fn.name || fn.name.length < 4 || seen.has(file + '::' + fn.name)) return false; seen.add(file + '::' + fn.name);
    if (!namedIn.size) indexWords();
    const stem = path.basename(file).replace(/\.(js|html)$/, '');
    for (const { file: callerFile, fn: c } of [fn.name, ...(aliasOf.get(fn.name) || [])].flatMap((word) => namedIn.get(word) || [])) {
      if (c === fn || !c.name || (callerFile !== file && (!first || fn.name.length < 5 || !files.find((g) => g.rel === callerFile).text.includes(stem)))) continue; /* a short word is only believed inside its own file; another file counts for the first hop only (a dispatcher names every screen) */
      if (registeredByCallee(c, callerFile) || (depth > 1 && registeredByCaller(c, callerFile, depth - 1, seen, false))) return true;
    }
    return false;
  };
  /* EMITTERS: a named function that paints a real control and writes nothing, called by another function (a field helper): a call to it paints a control too */
  const emitters = new Set();
  for (const f of files) { if (WORKSHOP.test(f.rel)) continue; for (const fn of perFile[f.rel]) { if (!fn.name || fn.name.length < 4 || NOT_A_NAME.test(fn.name) || writeRe(fn.text)) continue; CONTROL.lastIndex = 0; let mm, hit = false; while ((mm = CONTROL.exec(fn.text))) if (mm[1] && isRealControl(mm[2]) || !mm[1]) { hit = true; break; } if (hit && !/^(render|paint|show|open|load|init)$/i.test(fn.name)) emitters.add(fn.name); } }
  const emitRe = emitters.size ? new RegExp('\\b(' + [...emitters].join('|').replace(/[$]/g, (c) => '\\' + c) + ')\\s*\\(', 'g') : null;
  const units = [], exempted = [];
  const hostPages = (f) => {
    if (f.rel.endsWith('.html')) return [f.rel];
    const base = path.basename(f.rel); const hosts = [];
    for (const f2 of files) if (f2.rel.endsWith('.html') && f2.rel.split('/').length === 2 && !WORKSHOP.test(f2.rel) && f2.text.includes('/app/' + base)) hosts.push(f2.rel);
    if (/^cap-/.test(base) && !hosts.includes('public/app.html')) hosts.push('public/app.html'); /* the workshop app lazy-loads every cap-*.js (CAP_WITH / ensureCap) */
    return hosts;
  };
  for (const f of files) {
    if (WORKSHOP.test(f.rel)) continue;
    const list = perFile[f.rel];
    const buckets = new Map();
    const add = (key, unit) => { if (!buckets.has(key)) buckets.set(key, unit); const u = buckets.get(key); u.controls++; };
    CONTROL.lastIndex = 0; let m;
    while ((m = CONTROL.exec(f.text))) {
      if (m[1] && !isRealControl(m[2])) continue;
      const off = m.index;
      let best = null; for (const fn of list) if (fn.name && fn.start <= off && off < fn.end && (!best || fn.end - fn.start < best.end - best.start)) best = fn;
      if (!best && f.rel.endsWith('.html')) {
        /* inside an inline script but in no named function, or in plain markup */
        add(f.rel + '::markup', { id: f.rel + '::markup', file: f.rel, fn: 'markup', line: lineOf(f.text, off), controls: 0, fnObj: { text: f.text.replace(/<script[\s\S]*?<\/script>/gi, ''), name: 'markup' } });
        continue;
      }
      if (!best) continue;
      add(f.rel + '::' + best.name, { id: f.rel + '::' + best.name, file: f.rel, fn: best.name, line: best.line, controls: 0, fnObj: best });
    }
    /* controls painted by a helper: ui.field / ui.select / ui.choice, a call to an emitter, and a CBUnsaved.form registration (that function holds a form by its own word) */
    const extra = [/\bui\.(field|select|choice)\s*\(/g, /CBUnsaved\.(form|watch)\s*\(/g]; if (emitRe) extra.push(new RegExp(emitRe.source, 'g'));
    const masked = maskText(f.text);
    for (const re of extra) {
      let mm; re.lastIndex = 0;
      while ((mm = re.exec(masked))) {
        const off = mm.index; let best = null;
        for (const fn of list) if (fn.name && fn.start <= off && off < fn.end && (!best || fn.end - fn.start < best.end - best.start)) best = fn;
        if (best && best.name !== mm[1]) add(f.rel + '::' + best.name, { id: f.rel + '::' + best.name, file: f.rel, fn: best.name, line: best.line, controls: 0, fnObj: best });
      }
    }
    /** a painter of typed boxes that reaches no write itself (ftForm paints the boxes; its caller wires Save by name): the unit is the nearest caller in this file that does reach one, so a form whose Save sits in a sibling is still counted (UNS-REAL-1: the Terms form was invisible) */
    /* the caller wires a handler by name in a string ('ftSaveShop(this)', onclick="save(this)") and that function, in this file, reaches a write: the real Save of the painted form */
    const handlerWrites = (caller) => { for (const m of caller.text.matchAll(/['"]\s*([A-Za-z_$][\w$]{3,})\s*\((?:this|event|[^)'"]{0,40})\)\s*['"]/g)) { const d = list.find((x) => x.name === m[1] && x !== caller); if (d && writes(d, f.rel, 4, new Set())) return true; } return false; };
    const liftToWriter = (fn, depth) => { if (depth <= 0 || !fn.name) return null; const callRe = new RegExp('\\b' + fn.name.replace(/[$]/g, '\\$&') + '\\s*\\('); for (const caller of list) { if (!caller.name || caller === fn || !callRe.test(caller.text)) continue; if (handlerWrites(caller)) return caller; const up = liftToWriter(caller, depth - 1); if (up) return up; } return null; };
    const done = new Set();
    for (let u of [...buckets.values()]) {
      let w = u.fn === 'markup' ? (writeRe(f.text) ? 'own' : null) : writes(u.fnObj, f.rel, 4, new Set());
      if (!w && u.fn !== 'markup') { const up = liftToWriter(u.fnObj, 2); if (up) { u = Object.assign({}, u, { id: f.rel + '::' + up.name, fn: up.name, line: up.line, fnObj: up }); w = 'via caller'; } }
      if (!w || done.has(u.id)) continue; done.add(u.id);
      const text = u.fnObj.text;
      const exempt = (text.match(EXEMPT) || [])[1];
      /* a named guard counts only when it is on this unit's path: the same file, or a file that names both; and every host page of the unit loads the guard's file (an unrelated function that happens to register proves nothing) */
      const wordIn = (word, g) => new RegExp('\\b' + word.replace(/[$]/g, '\\$&') + '\\b').test(maskText(g.text));
      const loadsFile = (host, file) => host === file || ((files.find((g) => g.rel === host) || { text: '' }).text.includes('/app/' + path.basename(file))) || (/^cap-/.test(path.basename(file)) && host === 'public/app.html');
      const asksViaAction = /\bCBAction\.run\s*\(/.test(text) && /\bconfirm\s*:/.test(text); /* CBAction.run({confirm}) opens the page's confirm (actAsk → CBConfirm): that edge is real though the unit never names it */
      const onPath = (hit) => (hit.file === f.rel || (asksViaAction && hit.fn.name === 'CBConfirm') || files.some((g) => wordIn(u.fn, g) && wordIn(hit.fn.name, g))) && hostPages(f).every((host) => loadsFile(host, hit.file));
      const named = (marker) => { const m = text.match(marker); const ownOf = (page) => files.filter((g) => /\.js$/.test(g.rel) && g.rel.indexOf('public/app/' + path.basename(page, '.html') + '-page') === 0).map((g) => g.rel); /* a marker naming a page also names the page's own scripts (e2e/lib/page-text.cjs) */
      const hit = m && (defs[m[2]] || []).find((d) => d.file === m[1] || (/\.html$/.test(m[1]) && ownOf(m[1]).includes(d.file))); return hit && onPath(hit) ? hit.fn.text : ''; };
      const popupIn = named(POPUP_IN), coveredBy = named(COVERED_BY);
      const isPopup = POPUP_USE.test(text) || reaches(u.fnObj, f.rel, POPUP_USE) || POPUP_USE.test(popupIn);
      const dialogTech = DIALOG_TECH.test(text) || reaches(u.fnObj, f.rel, DIALOG_TECH) || DIALOG_TECH.test(popupIn);
      const hosts = hostPages(f);
      const registers = regTest(text) || regTest(coveredBy) || registeredByCallee(u.fnObj, f.rel) || registeredByCaller(u.fnObj, f.rel);
      const profFile = /cap-admin\.js$/.test(f.rel);
      const circle = CIRCLE_FILE.test(f.rel) || CIRCLE_PAGES.test(f.rel) || (/app\.html$/.test(f.rel) && CIRCLE_FN.test(u.fn));
      units.push({ exemptReason: exempt ? exempt.trim() : '', _text: text, id: u.id, file: u.file, fn: u.fn, line: u.line, kind: isPopup ? 'popup' : 'screen', controls: u.controls, write: w, hosts, circle, dialogTech, registers, profFile });
    }
  }
  /* ROOTS ONLY: a candidate that another candidate of the same file calls or names (and that does not call it back) is a part of that form - a field painter, a footer - not a screen of its own */
  const named = (a, b) => a.fn !== 'markup' && new RegExp('\\b' + a.fn.replace(/[$]/g, '\\$&') + '\\b').test(b._text);
  const kept = units.filter((a) => !units.some((b) => b !== a && b.file === a.file && named(a, b) && !named(b, a)));
  units.length = 0; kept.forEach((k) => (k.exemptReason ? exempted.push({ id: k.id, reason: k.exemptReason }) : units.push(k)));
  /* guard evidence per unit and exit */
  for (const unit of units) setExits(unit, ev);
  return { units, ev, exempt: exempted };
}

/* the tests: which e2e files name the unit's function or file AND are about leaving */
function attachTests(units) {
  const dir = path.join(ROOT, 'e2e'); const tests = [];
  /* a test about leaving: its file name says so (unsaved, dirty, leave, dropout, discard, holdback) and it names the unit's function; not this scanner's own guard */
  for (const e of fs.readdirSync(dir)) if (/\.(cjs|js)$/.test(e) && /unsaved|dirty|leave|dropout|discard|hold-?back/i.test(e) && e !== 'unsaved-inventory-guard.test.cjs') tests.push({ e, t: read(path.join(dir, e)) });
  for (const u of units) {
    
    u.tests = tests.filter((x) => (u.fn !== 'markup' && u.fn.length > 6 && new RegExp('\\b' + u.fn.replace(/[$]/g, '\\$&') + '\\b').test(x.t))).map((x) => 'e2e/' + x.e).slice(0, 6);
  }
}

const EXITS = ['menu', 'back', 'reload', 'switch', 'close'];
function summarize(units) {
  const mk = (list) => {
    const s = { total: list.length, all_exits_guarded: list.filter((u) => u.guarded).length, any_exit_guarded: list.filter((u) => u.guardedAny).length, with_test: list.filter((u) => u.tests.length).length, exits: {} };
    for (const e of EXITS) { const rel = list.filter((u) => u.exits[e] !== undefined); s.exits[e] = { yes: rel.filter((u) => u.exits[e] === 'yes').length, part: rel.filter((u) => u.exits[e] === 'part').length, of: rel.length }; }
    return s;
  };
  const circle = units.filter((u) => u.circle);
  return { circle: mk(circle), whole: mk(units), circle_screens: mk(circle.filter((u) => u.kind === 'screen')), circle_popups: mk(circle.filter((u) => u.kind === 'popup')) };
}
const gitHead = () => { try { return cp.execSync('git rev-parse --short HEAD', { cwd: ROOT, windowsHide: true }).toString().trim(); } catch (_) { return null; } };

function build() {
  const files = loadFiles(); const { units, ev, exempt } = scan(files);
  attachTests(units);
  units.sort((a, b) => (b.circle - a.circle) || a.id.localeCompare(b.id));
  const clean = units.map((u) => ({ id: u.id, file: u.file, fn: u.fn, line: u.line, kind: u.kind, circle: u.circle, controls: u.controls, write: u.write, mechanism: u.mechanism, exits: u.exits, guarded: u.guarded, guarded_any: u.guardedAny, tests: u.tests, hosts: u.hosts, note: u.note }));
  const unguardedCircle = clean.filter((u) => u.circle && !u.guarded).sort((a, b) => (b.controls * (b.kind === 'screen' ? 2 : 1)) - (a.controls * (a.kind === 'screen' ? 2 : 1)));
  return {
    schema: 'unsaved-inventory/1', commit: gitHead(),
    definition: 'unit = innermost named function that paints a real input/select/textarea/contenteditable and reaches a write call (own text or two hops); guarded = every exit that applies says yes by evidence in the helper source',
    evidence: ev, summary: summarize(clean), units: clean, exempt: exempt.sort((a, b) => a.id.localeCompare(b.id)),
    top_unguarded_circle: unguardedCircle.slice(0, 10).map((u) => u.id),
    helper_tests: fs.readdirSync(path.join(ROOT, 'e2e')).filter((e) => e !== 'unsaved-inventory-guard.test.cjs' && /unsaved|dirty|leave|dropout|discard|hold-?back/i.test(e) && /\.(cjs|js)$/.test(e)).map((e) => 'e2e/' + e),
    helpers: { home: 'CBUnsaved (public/app/accounts-shell-unsaved.js) + sheet-dialog.js (popups)', also: ['profGuard (cap-admin-guard.js: Profile/Settings sections)', 'cbConfirmHoldBack (cb-words.js, branches p2-setup-1217 and p2scr, not merged)', 'ui.js guardLeaving (a running batch, not a form)', 'cap-network.js _netIsDirty (a draft flush, not a question)'] },
  };
}

function main(argv) {
  const arg = (a) => argv.includes(a);
  const inv = build();
  const jsonAt = argv.indexOf('--json'); if (jsonAt > 0) { fs.writeFileSync(argv[jsonAt + 1], JSON.stringify(inv, null, 1) + '\n'); console.log('wrote ' + argv[jsonAt + 1]); }
  const mdAt = argv.indexOf('--md'); if (mdAt > 0) { fs.writeFileSync(argv[mdAt + 1], renderMd(inv)); console.log('wrote ' + argv[mdAt + 1]); }
  if (arg('--baseline')) {
    const b = { schema: 'unsaved-baseline/1', note: 'RATCHET (only shrinks / only rises): guarded counts per exit may not fall; a unit not listed in unguarded_ids and not guarded is a NEW form screen without the helper and fails. After closing screens: node e2e/lib/unsaved-inventory.cjs --baseline', commit: inv.commit, summary: { circle: inv.summary.circle, whole: inv.summary.whole }, guarded_ids: inv.units.filter((u) => u.guarded).map((u) => u.id), yes_exits: inv.units.flatMap((u) => Object.keys(u.exits).filter((e) => u.exits[e] === 'yes').map((e) => u.id + '|' + e)), unguarded_ids: inv.units.filter((u) => !u.guarded).map((u) => u.id), exempt_ids: inv.exempt.map((x) => x.id) };
    fs.writeFileSync(BASE, JSON.stringify(b, null, 1) + '\n'); console.log('wrote ' + rel(BASE));
  }
  const S = inv.summary; const line = (n, s) => n + ': ' + s.all_exits_guarded + '/' + s.total + ' all exits; per exit ' + EXITS.filter((e) => s.exits[e].of).map((e) => e + ' ' + s.exits[e].yes + (s.exits[e].part ? '(+' + s.exits[e].part + ' part)' : '') + '/' + s.exits[e].of).join(' · ') + '; with a test ' + s.with_test;
  console.log(line('circle', S.circle)); console.log(line('whole', S.whole));
  const exemptCircle = inv.exempt.filter((x) => CIRCLE_FILE.test(x.id.split('::')[0]) || CIRCLE_PAGES.test(x.id.split('::')[0]));
  console.log('circle: guarded ' + S.circle.all_exits_guarded + ' / needs-guard ' + S.circle.total + ' / exempt ' + exemptCircle.length + ' (' + (exemptCircle.map((x) => x.id.replace('public/app/', '') + ': ' + x.reason).join(' | ') || 'none') + ')');
  const real = realCells(inv); console.log('real screens: ' + real.proven + ' of ' + S.circle.total + ' circle units proven by a real-screen cell + ' + real.shared + ' more through a shared dialog cell (' + real.cells + ' cells in e2e/circle-leave.cjs)' + (real.problems.length ? ' · PROBLEMS: ' + real.problems.join('; ') : ''));
  if (arg('--summary')) inv.top_unguarded_circle.forEach((id, i) => console.log((i + 1) + '. ' + id));
}
/** the link between the code's registrations and the real screens: every unit a cell names must be a unit of the scan, every cell must exist in circle-leave.cjs (a name that drifts is a problem, never a silent zero) */
function realCells(inv) {
  const fsx = require('fs'), pathx = require('path'); const root = pathx.join(__dirname, '..', '..'); const problems = []; let proven = 0, cells = 0, shared = 0;
  try {
    const doc = JSON.parse(fsx.readFileSync(pathx.join(root, 'e2e', 'fixtures', 'unsaved-real-cells.json'), 'utf8')), map = doc.cells; const walk = fsx.readFileSync(pathx.join(root, 'e2e', 'circle-leave.cjs'), 'utf8'); const ids = new Map(inv.units.map((u) => [u.id, u]));
    for (const name of Object.keys(map)) { cells++; if (!walk.includes("area('" + name + "'") && !walk.includes("popup('" + name + "'")) problems.push('cell ' + name + ' is not in circle-leave.cjs'); for (const id of map[name]) { const u = ids.get(id); if (!u) problems.push(name + ' names ' + id + ' which is not a unit'); else if (u.circle) proven++; } }
    for (const name of Object.keys(doc.shared || {})) { if (!map[name]) problems.push('shared cell ' + name + ' is not a cell'); for (const id of doc.shared[name]) { const u = ids.get(id); if (!u) problems.push(name + ' shares ' + id + ' which is not a unit'); else if (u.circle) shared++; } }
  } catch (err) { problems.push('unsaved-real-cells.json unreadable: ' + err.message); }
  return { proven, shared, cells, problems };
}
/** the report, for PM/UNSAVED-INVENTORY.md in the docs repo */
function renderMd(inv) {
  const S = inv.summary, cell = (s, e) => (s.exits[e].of ? s.exits[e].yes + (s.exits[e].part ? ' (+' + s.exits[e].part + ' part)' : '') + ' / ' + s.exits[e].of : 'n/a');
  const row = (n, s) => '| ' + n + ' | ' + s.all_exits_guarded + ' / ' + s.total + ' | ' + ['menu', 'back', 'reload', 'switch', 'close'].map((e) => cell(s, e)).join(' | ') + ' | ' + s.with_test + ' / ' + s.total + ' |';
  const out = ['# Unsaved-leave inventory (generated)', '', 'Generated by web e2e/lib/unsaved-inventory.cjs at web commit ' + inv.commit + '. **Do not edit by hand.** Definition: ' + inv.definition + '.', '',
    '| Set | Guarded on every exit | Side menu | Back | Reload / close tab | Switch client or shop | Popup close (Esc, X) | With a leave test |', '|---|---|---|---|---|---|---|---|',
    row('Circle (all)', S.circle), row('Circle screens', S.circle_screens), row('Circle popups', S.circle_popups), row('Whole product', S.whole), '',
    '"part" = asked on the pages that load the helper, not on the other host pages of the same file. Exits that cannot apply (a popup is modal: no side menu, no switch) are left out of the denominator.', '',
    '## Helpers', '', '- Home: ' + inv.helpers.home, ...inv.helpers.also.map((x) => '- Also: ' + x), '', '## Top unguarded circle units', '', ...inv.top_unguarded_circle.map((id, i) => (i + 1) + '. `' + id + '`'), '',
    '## Exempt (a screen that holds no unsaved work; named in its own code with the reason, never counted as guarded)', '', ...(inv.exempt.length ? inv.exempt.map((x) => '- `' + x.id.replace('public/', '') + '`: ' + x.reason) : ['- none']), '', '## Every unit', '', '| Unit | Kind | Circle | Mechanism | menu | close | back | reload | switch | Test |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const u of inv.units) out.push('| `' + u.id.replace('public/', '') + '` | ' + u.kind + ' | ' + (u.circle ? 'circle' : '') + ' | ' + u.mechanism + ' | ' + ['menu', 'close', 'back', 'reload', 'switch'].map((e) => u.exits[e] || '-').join(' | ') + ' | ' + (u.tests.length ? u.tests.join(', ') : '-') + ' |');
  return out.join('\n') + '\n';
}
module.exports = { main, renderMd, build, scan, realCells, scanFunctions, loadFiles, EXITS, BASE };
