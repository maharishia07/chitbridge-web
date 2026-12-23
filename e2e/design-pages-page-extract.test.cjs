'use strict';
// @type: unit
/**
 * design-pages-page-extract.test.cjs - the code of the three paper-design pages (Storefront order, Compose cart, Suppliers order) moved out of their html into app/<page>-page.js (21 Dec 2026).
 *
 * OWNS      the proof that each page keeps no inline function, loads its own file last, that the file parses as a classic script and carries its header,
 *           that the handlers it writes carry their number in a data attribute (no interpolated handler), that the smoke test still runs on load, and that the footer
 *           button of each page reads its action from data attributes (the page's old built-up onclick text is gone).
 * CALLED BY .github/workflows/ci.yml (the proofs list beside tasks-bill-gallery-page-extract) · by hand: this file's own name under node
 * FLOW      read each page html -> the script tags in order -> its own file: parse, header, shape -> run the footer action in a vm
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * ⚠️ NO BROWSER: the behaviour of each page is its walk (e2e/mobile-audit.cjs, e2e/walk-keyboard-fixes.cjs).
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const PUB = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').split('\r\n').join('\n');
let failures = 0;
const check = (ok, words) => { console.log((ok ? '  ok ' : '  FAIL ') + words); if (!ok) failures++; };

/** page -> the footer function that carries the last-step or next-step action, and what the last step says */
const PAGES = {
  'storefront-design': { foot: 'footAction', shape: /function nextButtonHTML\(/ },
  'cart-design': { foot: 'footNext', shape: /function reviewDetailsHTML\(/ },
  'supplier-design': { foot: 'footNext', shape: /function reviewItemsHTML\(/ }
};
for (const [page, want] of Object.entries(PAGES)) {
  const html = read(page + '.html'), file = 'app/' + page + '-page.js', text = read(file);
  check(html.includes('<script src="/' + file + '"'), page + '.html loads ' + file);
  check(html.lastIndexOf('<script') === html.indexOf('<script src="/' + file + '"'), page + ': its own file is the last script of the page');
  let parsed = true;
  try { new vm.Script(text, { filename: file }); } catch (failure) { parsed = false; console.log('    ' + failure.message); }
  check(parsed, file + ' parses as a classic script');
  check(/OWNER\s+cb-/.test(text) && /CLASSIC SCRIPT/.test(text), file + ' carries its header (OWNER · classic script)');
  check(want.shape.test(text), file + ' holds its split functions (' + want.shape + ')');
  const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter((tag) => !/\bsrc\s*=/.test(tag[1]) && tag[2].trim());
  const functions = inline.reduce((sum, tag) => sum + (tag[2].match(/\bfunction\b|=>/g) || []).length, 0);
  check(functions === 0, page + '.html keeps ' + functions + ' inline functions (none)');
  check(!/onclick="[^"]*'\s*\+/.test(text.replace(/onclick="goToStep\(\+this\.dataset\.step\)"/g, '')), file + ' writes no onclick with a value joined into its text');
  check(/smoke|SMOKE/.test(text) && /all passed/.test(text), file + ' still runs its smoke test on load');
  const at = text.indexOf('function ' + want.foot + '(');
  const end = text.indexOf('\n}\n', at) + 2;
  const box = { calls: [], alert: (words) => box.calls.push('alert:' + words), goToStep: (n) => box.calls.push('step:' + n), placeOrder: () => box.calls.push('place'), sendCode: () => box.calls.push('send') };
  vm.createContext(box);
  vm.runInContext(text.slice(at, end), box);
  const press = (data) => { box.calls.length = 0; box[want.foot]({ dataset: data }); return box.calls.join(','); };
  if (want.foot === 'footAction') {
    check(press({ action: 'step', step: '2' }) === 'step:2' && press({ action: 'send' }) === 'send' && press({ action: 'place' }) === 'place', page + ': the footer button goes to a step, sends the code, or places the order by its data-action');
  } else {
    check(press({ last: 'false', step: '3' }) === 'step:3' && /^alert:\(mock\)/.test(press({ last: 'true', step: '4' })), page + ': the footer button goes to the next step, or says the mock sent on the last step');
  }
}

if (failures) { console.log('\n' + failures + ' FAIL'); process.exit(1); }
console.log('\ndesign-pages-page-extract: all ok');
