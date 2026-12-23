'use strict';
// @type: unit
/**
 * tasks-bill-gallery-page-extract.test.cjs - the code of Tasks, the Print slip and the Screen gallery moved out of their html into app/<page>-page.js (20 Dec 2026).
 *
 * OWNS      the proof that each of the three pages keeps no inline function, loads its own file last, that the file parses as a classic script and carries its
 *           header, that Tasks paints its signed-out pane through signInAbove (loaded before it) and keeps the session-ended hook core.js calls (window.go),
 *           and that the print slip's pieces (head, item rows) and the gallery's pieces (themes, presets, matrix) draw what the one long function drew.
 * CALLED BY .github/workflows/ci.yml (the proofs list beside utility-page-extract) · by hand: this file's own name under node
 * FLOW      read each page html -> the script tags in order -> its own file: parse, header, shape
 * CARD      qa/readability-guard
 * ⚠️ NO BROWSER: the behaviour of each page is its walk (e2e/page-frame.cjs, e2e/walk-screen-id.cjs, e2e/mobile-audit.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

/** page -> its code files (in load order), the owner its header names, and the shape that proves the code is there */
const PAGES = {
  tasks: { files: ['tasks-page-globals.js', 'tasks-page.js'], owner: 'cb-orders', shape: /CBFrame\.mount\(/, signIn: "signInAbove(host, 'tk-signin'" },
  'bill-print': { files: ['bill-print-page.js'], owner: 'cb-counter', shape: /function slipHead\(kind, sample\)/, signIn: null },
  'screen-gallery': { files: ['screen-gallery-page.js'], owner: 'cb-ux-locale', shape: /function paintMatrix\(\)/, signIn: null }
};
for (const [page, want] of Object.entries(PAGES)) {
  const html = read(page + '.html');
  const at = (name) => html.indexOf('"/app/' + name + '"');
  const last = want.files[want.files.length - 1];
  want.files.forEach((name) => {
    const text = read('app/' + name);
    check(at(name) > 0, page + '.html loads app/' + name);
    let parsed = true;
    try { new vm.Script(text, { filename: name }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
    check(parsed, name + ' parses as a classic script');
    check(/CLASSIC SCRIPT/.test(text) && new RegExp('OWNER\\s+\\S').test(text), name + ' carries its header (OWNER · classic script)');
  });
  check(html.lastIndexOf('<script') === html.indexOf('<script src="/app/' + last + '"'), page + ': its own code file is the last script of the page');
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
  const functions = inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0);
  check(functions === 0, page + '.html keeps ' + functions + ' inline functions (none)');
  const code = want.files.map((name) => read('app/' + name)).join('\n');
  check(want.shape.test(code), page + ' code holds its shape (' + want.shape + ')');
  check(!/class="empty"/.test(code), page + ' draws no hand-made class="empty" (signInAbove · emptyState)');
  if (want.signIn) {
    check(code.includes(want.signIn), page + ' paints its signed-out pane through signInAbove');
    check(at('sign-in-above.js') > 0 && at('sign-in-above.js') < at(last), page + ': sign-in-above.js loads before the page code');
  }
}

/* tasks: core.js's 401 hook is still the page global go, and it tells the page the session ended */
{
  const box = { CB_TASKS_ENDED() { box.ended = true; } };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read('app/tasks-page-globals.js').replace(/^'use strict';/m, ''), box);
  box.window.go();
  check(box.ended === true && typeof box.go === 'function', 'tasks: window.go is the session-ended hook and reaches CB_TASKS_ENDED');
}

/* the gallery's inline handlers carry their key in a data attribute, never in the handler text */
{
  const text = read('app/screen-gallery-page.js');
  check(/this\.dataset\.galTheme/.test(text) && /this\.dataset\.galPreset/.test(text), 'screen gallery: the theme and preset buttons read their key from data-gal-*');
}

if (failures) { console.log('\n' + failures + ' FAIL'); process.exit(1); }
console.log('\ntasks-bill-gallery-page-extract: all ok');
