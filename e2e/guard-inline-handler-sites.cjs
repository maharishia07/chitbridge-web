// e2e/guard-inline-handler-sites.cjs — AV-F-02 (2026-11-22): NO USER TEXT IN AN INLINE on*= HANDLER, by an allowlist that only shrinks.
// esc() writes ' as &#39;, which the HTML parser turns back into ' BEFORE the JS runs; so  onclick="f('${esc(name)}')"  with name = ');alert(1);//
// runs the payload (OWASP XSS Prevention Cheat Sheet rule #3: JS-escape data placed in a JS value; an attribute holding JS is two nested contexts).
// The safe shape needs no escaping decision: data-x="${esc(text)}" onclick="f(this.dataset.x)" — a CONSTANT handler reading a plain attribute.
// WHAT FAILS: any interpolation inside an on*= value of public/app.html and public/app/*.js that is neither escJs(...) nor already listed in
// e2e/fixtures/inline-handler-sites.json (the 2026-11-22 census: developer-written function names, counters and our own ids). The shipped census has
// every user-text site removed (parties' and suppliers' names, categories, bill numbers); a new site must use data-* or justify its row in review.
// The till (public/till.html) is a vendored copy of the api master; its guard is chitbridge-api tests/till-inline-handler-xss.test.cjs.
// Run: node e2e/guard-inline-handler-sites.cjs   (offline; reads source). Regenerate the census only after review: GEN_SITES=1 node e2e/guard-inline-handler-sites.cjs
'use strict';
const fs = require('fs'), path = require('path');
const pub = path.join(__dirname, '..', 'public');
const FIX = path.join(__dirname, 'fixtures', 'inline-handler-sites.json');
const files = ['app.html'].concat(fs.readdirSync(path.join(pub, 'app')).filter((f) => f.endsWith('.js')).map((f) => 'app/' + f));
/* the value of an on*= attribute: up to its own closing quote (an escaped \" , or the first bare ' or "), so a string
   concatenation AFTER the attribute is not read as inside it */
const EVENTS = /^on(?:click|dblclick|change|input|submit|keydown|keyup|keypress|focus|blur|load|error|paste|scroll|toggle|drop|dragstart|dragover|mouse[a-z]+|touch[a-z]+)$/i;
function attrValue(seg, q) {
  if (q.length === 2) { const k = seg.indexOf(q); return k < 0 ? seg : seg.slice(0, k); }
  for (let k = 0; k < seg.length; k++) if (seg[k] === q && seg[k - 1] !== '\\') return seg.slice(0, k);
  return seg;
}
/** where the handler's value ends: the first `quote` that is not inside a ${...} (-1 when the line ends first) */
function closingQuote(seg, quote) {
  let depth = 0;
  for (let at = 0; at < seg.length; at++) {
    if (seg.startsWith('${', at)) { depth++; at++; } else if (seg[at] === '}' && depth > 0) depth--;
    else if (depth === 0 && seg.startsWith(quote, at)) return at;
  }
  return -1;
}
function sites(src) {
  const found = [];
  src.split('\n').forEach((ln, i) => {
    const re = /\b(on[a-z]+|href(?=\s*=\s*\\?["']javascript:))(?:\s*=\s*(\\?["'])|=(?![\\"'`\s=]))/gi;   /* quoted (also a \" inside a JS string, spaces round = allowed, any case, href=\"javascript:) or UNQUOTED: onclick=foo(${x}) */
    let m;
    while ((m = re.exec(ln))) {
      const seg = ln.slice(m.index + m[0].length);
      const unquoted = m[2] === undefined;
      if ((unquoted || /\s/.test(m[0])) && /^on/i.test(m[1]) && !EVENTS.test(m[1])) continue;   /* a spaced or bare = needs a real event name: never  var one = '...'  or  only= */
      const close = unquoted ? -1 : closingQuote(seg, m[2]); /* a quote inside an open ${...} is the expression's own, not the handler's end (cb-security 18 Dec) */
      /* the handler value ends at its own closing quote: words after it (a title, a label) are not in the handler */
      const end = unquoted ? seg.search(/>/) : close >= 0 ? close : seg.search(/>\s*['"`+<]|>$|\sdata-/);
      const s = end < 0 ? seg : seg.slice(0, end);
      const handler = (s.match(/^[^'"(]*\(?/) || [''])[0].replace(/[^A-Za-z0-9_.;(]/g, '').slice(0, 40);
      const inner = unquoted ? s : attrValue(seg, m[2]);
      const exprs = [...s.matchAll(/'\s*\+\s*(.+?)\s*\+\s*'/g)].map((x) => x[1].trim()).concat([...s.matchAll(/\$\{([^}]+)\}/g)].map((x) => '${' + x[1] + '}'))
        .concat([...inner.matchAll(/"\s*\+\s*(.+?)\s*\+\s*"/g)].map((x) => x[1].trim()));
      for (const e of exprs) if (!/^(\$\{)?escJs\(/.test(e)) found.push({ line: i + 1, key: handler + '|' + e });
    }
  });
  return found;
}
/* THE GUARD BITES: one hostile line per shape the parser once missed, plus the shapes it always read. Runs first. */
function selfTest() {
  const hostile = {
    'a " attribute inside a " JS string': '"<b onclick=\\"go(\'" + name + "\')\\">x</b>"',
    'a \' attribute inside a " JS string': '"<b onclick=\'go(\\"" + name + "\\")\'>x</b>"',
    'an unquoted attribute': 'return `<b onclick=go(${name})>x</b>`;',
    'spaces round the =': 'return `<b onclick = "go(\'${name}\')">x</b>`;',
    'upper-case ONCLICK': 'return `<b ONCLICK="go(\'${name}\')">x</b>`;',
    'a javascript: href': 'return `<a href="javascript:go(\'${name}\')">x</a>`;',
  };
  for (const k of Object.keys(hostile)) if (!sites(hostile[k]).length) { console.log('  FAIL self-test: the parser misses ' + k); process.exit(2); }
  const quiet = {
    'a constant handler': '`<b onclick="go(this.dataset.x)" data-x="${esc(n)}">`',
    'an escJs value': '`<b onclick="go(\'${escJs(n)}\')">`',
    'a concat AFTER the attribute': '"<b onclick=\\"go()\\" class=\\"" + cls + "\\">"',
  };
  for (const k of Object.keys(quiet)) if (sites(quiet[k]).length) { console.log('  FAIL self-test: the parser flags ' + k); process.exit(2); }
}
selfTest();
const census = {};
for (const f of files) census[f] = [...new Set(sites(fs.readFileSync(path.join(pub, f), 'utf8')).map((s) => s.key))].sort();
if (process.env.GEN_SITES) { fs.mkdirSync(path.dirname(FIX), { recursive: true }); fs.writeFileSync(FIX, JSON.stringify(census, null, 1) + '\n'); }
const allow = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const bad = [];
for (const f of files) {
  const have = new Set(allow[f] || []);
  for (const s of sites(fs.readFileSync(path.join(pub, f), 'utf8'))) if (!have.has(s.key)) bad.push(f + ':' + s.line + '  ' + s.key);
}
if (bad.length) { console.log('  FAIL new interpolation inside an inline handler (use data-x + this.dataset.x, or escJs):\n   ' + bad.join('\n   ')); process.exit(1); }
console.log('  ok   every interpolation inside an inline handler in the app is escJs or in the census (' + Object.values(census).reduce((n, a) => n + a.length, 0) + ' signatures)');
