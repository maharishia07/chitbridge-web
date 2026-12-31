'use strict';
/* NO FUNCTION NAME IS DECLARED TWICE among the scripts one page loads, or inside one of them: in a browser the later silently takes the earlier one's place (29 Dec: two bnoTick, and the Bank's tax tick
   read "undefined"). page-global-collision looks only at `window.X =` assignments, so it could not see this.
   Every public/*.html: its local <script src> files, parsed; the declarations at the top of each file (function, and const / let / var, which share the same names). Run: node tests/page-function-collision-1229.test.cjs */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const acorn = require('../tools/vendor/acorn.cjs');

const PUBLIC = path.join(__dirname, '..', 'public');

/** `var X = globalThis.X || …` keeps what already stands: it takes nothing's place, so it is not a second declaration */
function keeps(one) {
  const left = one.init && one.init.type === 'LogicalExpression' && one.init.left;
  return !!left && left.type === 'MemberExpression' && ['globalThis', 'window', 'root'].includes(left.object.name) && left.property.name === one.id.name;
}
/** the names a script declares at its top, once for each declaration */
function declared(source) {
  const names = [];
  for (const node of acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'script' }).body) {
    if (node.type === 'FunctionDeclaration') names.push(node.id.name);
    else if (node.type === 'VariableDeclaration') node.declarations.forEach((one) => { if (one.id.type === 'Identifier' && !keeps(one)) names.push(one.id.name); });
  }
  return names;
}
/** every name declared more than once over these scripts, as "name <- file + file" */
function twice(scripts) {
  const seen = {};
  scripts.forEach(([file, source]) => declared(source).forEach((name) => { (seen[name] = seen[name] || []).push(file); }));
  return Object.entries(seen).filter(([, files]) => files.length > 1).map(([name, files]) => name + ' <- ' + files.join(' + '));
}

assert.deepStrictEqual(twice([['a.js', 'function pick(a) {} function pick(a, b) {}']]), ['pick <- a.js + a.js'], 'twice in one file is seen');
assert.deepStrictEqual(twice([['a.js', 'const pick = 1; (function () { function other() {} })();'], ['b.js', 'function pick() {} function other() {}']]), ['pick <- a.js + b.js'], 'across two files; a name inside a closure is its own');

const found = [];
for (const page of fs.readdirSync(PUBLIC).filter((name) => name.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(PUBLIC, page), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const scripts = [...new Set([...html.matchAll(/<script[^>]*\ssrc="(\/[^"?]+)[^"]*"/g)].map((hit) => hit[1]))]
    .filter((src) => fs.existsSync(path.join(PUBLIC, src))).map((src) => [src, fs.readFileSync(path.join(PUBLIC, src), 'utf8')]);
  twice(scripts).forEach((one) => found.push(page + ': ' + one));
}
assert.deepStrictEqual(found, [], 'declared twice:\n' + found.join('\n'));
console.log('page-function-collision-1229: ok');
