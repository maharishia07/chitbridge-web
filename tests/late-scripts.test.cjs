/* batch 1128 fixSpeed: a page that writes <script type="cb-late"> tags must load app/late-scripts.js BEFORE the first of them (the browser never fetches a type it does not know),
   every late tag carries a group, and a screen that waits on CBLate (cap-finance.js, chit-sheet.js) only waits on what the page defers. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const { pageText } = require('../e2e/lib/page-text.cjs');
const pub = path.join(__dirname, '..', 'public');
let n = 0;
for (const page of ['accounts.html', 'finance.html']) {
  const html = fs.readFileSync(path.join(pub, page), 'utf8');
  const loader = html.indexOf('<script src="/app/late-scripts.js">'), firstLate = html.indexOf('type="cb-late"');
  assert(loader > 0 && firstLate > loader, page + ': late-scripts.js loads before the first late tag');
  const tags = html.match(/<script type="cb-late"[^>]*>/g) || [];
  assert(tags.length > 5, page + ': late tags present');
  for (const t of tags) {
    assert(/data-late-group="[a-z]+"/.test(t), page + ': a group on ' + t);
    const src = (/src="([^"]+)"/.exec(t) || [])[1];
    assert(fs.existsSync(path.join(pub, src)), page + ': ' + src + ' exists');
  }
  n += tags.length;
}
/* the first screen's own code stays blocking: shell, core, cap-books / cap-finance and the Collect tab */
const acc = pageText('accounts.html'), fin = pageText('finance.html');
for (const must of ['/app/core.js', '/app/cap-books.js', '/app/shell.js', '/app/accounts-shell.js']) assert(!new RegExp('type="cb-late"[^>]*src="' + must + '"').test(acc), must + ' stays blocking');
assert(!/cb-late"[^>]*src="\/app\/cap-finance(-terms)?\.js"/.test(fin), 'Finance: the Collect tab and the tab switch stay blocking');
/* whenLoaded waits and never starts: nothing is fetched before the load event, and its answer comes with the group's last script */
const made = [], heard = [];
const root = {
  Promise, setTimeout: (run) => setImmediate(run), addEventListener: (name, run) => heard.push(run),
  document: {
    readyState: 'interactive', head: { appendChild: (node) => { made.push(node.src); setImmediate(node.onload); } }, createElement: () => ({}),
    querySelectorAll: () => [{ getAttribute: (name) => (name === 'src' ? '/engine/tax.js' : 'tax') }],
  },
};
require('vm').runInNewContext(fs.readFileSync(path.join(pub, 'app/late-scripts.js'), 'utf8'), { window: root });
let answered = null;
root.CBLate.whenLoaded('tax').then((answer) => { answered = answer; });
setImmediate(() => {
  assert.strictEqual(made.length, 0, 'whenLoaded started the late scripts before the load event');
  heard.forEach((run) => run());
  setTimeout(() => {
    assert.strictEqual(made.join(), '/engine/tax.js', 'the late script runs after the load event');
    assert(answered && answered.failed.length === 0, 'whenLoaded answers once the group has run');
    console.log('late-scripts.test: ok (' + n + ' late tags)');
  }, 20);
});
