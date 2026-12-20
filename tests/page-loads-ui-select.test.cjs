/* tests/page-loads-ui-select.test.cjs: every page whose code draws a ui.select loads app/ui-select.js (FIN-168).
 * OWNS      the page-scripts guard: for each public/*.html, the scripts it loads (its own tags, plus the ones those files add at run time with tag.src = '/app/x.js', followed all the way down)
 *           are searched for a call of ui.select( or root.ui.select(; such a page must carry <script src="/app/ui-select.js"> or reach app/books-start.js, whose one loader fetches it when it is missing.
 * CALLED BY the web test run (node tests/page-loads-ui-select.test.cjs); a failure names the page and the file that calls ui.select.
 * FLOW      read each page -> collect loaded files (static, then dynamic) -> find callers -> require the tag or the books-start loader.
 * CARD      16-finance/receivables
 * WHY       Receivables (accounts.html) never loaded ui-select.js, so New sales invoice threw "ui.select is not a function"; the Day book page (app.html) loaded it by its own tag.
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const pub = path.join(__dirname, '..', 'public');
const read = (rel) => { try { return fs.readFileSync(path.join(pub, rel.replace(/^\//, '')), 'utf8'); } catch (e) { return ''; } };
const callsSelect = (text) => /(?:^|[^\w.])(?:root\.)?ui\.select\(/m.test(text.split('\n').filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line)).join('\n'));
/** the files a page loads: its tags, then what each of them adds at run time */
function loadedBy(html) {
  const seen = new Set();
  const add = (src) => { if (!src || seen.has(src)) return; seen.add(src); for (const m of read(src).matchAll(/\.src\s*=\s*'(\/app\/[^']+\.js)'/g)) add(m[1]); };
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+\.js)"/g)) add(m[1]);
  return seen;
}
const loader = /\.src\s*=\s*'\/app\/ui-select\.js'/.test(read('/app/books-start.js'));
let pages = 0, drawers = 0;
for (const page of fs.readdirSync(pub).filter((name) => name.endsWith('.html'))) {
  const html = read(page), files = loadedBy(html);
  const callers = [...files].filter((src) => src !== '/app/ui-select.js' && callsSelect(read(src)));
  if (!callers.length) continue;
  drawers++;
  const tagged = /<script[^>]*\ssrc="\/app\/ui-select\.js"/.test(html), viaStart = files.has('/app/books-start.js') && loader;
  assert(tagged || viaStart, page + ' runs ' + callers.join(', ') + ' (calls ui.select) but never loads /app/ui-select.js');
  pages++;
}
assert(drawers >= 4 && pages === drawers, 'the scan found the pages that draw a select (accounts, app, network, settings, ...)');
assert(loadedBy(pageText('accounts.html')).has('/app/books-doc.js'), 'accounts.html reaches the invoice form through the shell');
console.log('page-loads-ui-select.test: ok (' + pages + ' pages draw a select)');

/* the race (FIN-168): ui.select missing, the form is opened at once -> it waits for the ONE shared load, then paints */
const vm = require('vm');
function raceWith(startText) {
  const body = /var cbSelectLoad[\s\S]*?\n\}\n/.exec(startText);
  assert(body, 'books-start.js holds the one shared loader (cbSelectReady)');
  const tags = [], win = { ui: {} };
  const sandbox = { Promise, ui: win.ui, document: { head: { appendChild: (tag) => tags.push(tag) }, createElement: () => ({}) } };
  vm.createContext(sandbox);
  vm.runInContext(body[0], sandbox);
  const first = sandbox.cbSelectReady(), second = sandbox.cbSelectReady();
  assert.strictEqual(tags.length, 1, 'two quick presses share ONE load');
  let settled = false;
  first.then(() => { settled = true; });
  return Promise.resolve().then(() => {
    assert(!settled, 'the form waits while ui-select.js is still loading');
    sandbox.ui.select = () => '';
    tags[0].onload();
    return Promise.all([first, second]);
  }).then(() => assert(sandbox.ui.select, 'then ui.select exists and the form paints'));
}
const docText = read('/app/books-doc.js');
assert(/async function open\([^)]*\) \{\s*if \(typeof cbSelectReady === 'function'\) await cbSelectReady\(\)/.test(docText), 'books-doc.open awaits the shared load before anything is drawn');
raceWith(read('/app/books-start.js')).then(() => console.log('page-loads-ui-select.test: race ok'), (e) => { console.error(e); process.exit(1); });
