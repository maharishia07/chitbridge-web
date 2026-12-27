#!/usr/bin/env node
/**
 * list-defaults.cjs — THE GUARD: a list with more than three columns says which of them it starts with.
 *
 * app/list-ctl.js once showed only the three highest-priority columns of a list that named none, and a table moved onto it lost
 * columns with no error ("Left after it" and its warning, "You sell at"). A list that names none now shows them all; this guard
 * makes the choice written at the mount: defaultCols as a list of keys, or 'top3'.
 *
 * It reads the source (Node's own parser), so it sees a mount wherever it is written: any object with `columns` beside `key`,
 * `rows` or `id`, under public/. Columns built in a way it cannot count are not judged.
 *
 * Run: node e2e/list-defaults.cjs [web folder]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

if (!process.execArgv.includes('--expose-internals')) {
  const again = spawnSync(process.execPath, ['--expose-internals', __filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  process.exit(again.status === null ? 1 : again.status);
}
const parser = require('internal/deps/acorn/acorn/dist/acorn');

const MOST_UNNAMED = 3;
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const isNode = (value) => value && typeof value.type === 'string';
const isFunction = (node) => /Function/.test(node.type);

function walk(node, visit, parents = []) {
  if (!isNode(node)) return;
  visit(node, parents);
  parents.push(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit, parents));
    else if (isNode(value)) walk(value, visit, parents);
  }
  parents.pop();
}

const sources = fs.readdirSync(path.join(root, 'public'), { recursive: true })
  .map((name) => 'public/' + String(name).replace(/\\/g, '/'))
  .filter((name) => name.endsWith('.js') && !/\/list-ctl[^/]*\.js$/.test(name) && !/vendor|\.min\./.test(name));
const trees = new Map();
const functions = new Map(); /* name → [{ file, node }] */
for (const file of sources) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const tree = parser.parse(source, { ecmaVersion: 'latest', sourceType: /^\s*(import|export)\s/m.test(source) ? 'module' : 'script', locations: true });
  trees.set(file, tree);
  walk(tree, (node) => {
    const named = node.type === 'FunctionDeclaration' ? node : node.type === 'VariableDeclarator' && node.init && isFunction(node.init) ? node.init : null;
    if (!named) return;
    if (!functions.has(node.id.name)) functions.set(node.id.name, []);
    functions.get(node.id.name).push({ file, node: named });
  });
}

/* ── the most columns an expression can give; null when it cannot be read ── */
const largest = (counts) => {
  const read = counts.filter((count) => count !== null);
  return read.length ? Math.max(...read) : null;
};
function ofFunction(name, at, depth) {
  const all = functions.get(name);
  if (!all) return null;
  const found = all.find((one) => one.file === at.file) || all[0];
  return ofReturns(found.node, { file: found.file, parents: [] }, depth);
}
function ofReturns(fn, at, depth) {
  if (fn.body.type !== 'BlockStatement') return most(fn.body, { file: at.file, parents: [...at.parents, fn] }, depth + 1);
  const counts = [];
  walk(fn.body, (node, parents) => {
    if (node.type !== 'ReturnStatement' || !node.argument || parents.some(isFunction)) return;
    counts.push(most(node.argument, { file: at.file, parents: [...at.parents, fn, ...parents] }, depth + 1));
  });
  return largest(counts);
}
function ofName(name, at, depth) {
  for (let i = at.parents.length - 1; i >= 0; i--) {
    const scope = at.parents[i];
    if (scope.type !== 'Program' && !isFunction(scope)) continue;
    let declared = null;
    let pushed = 0;
    walk(scope, (node, parents) => {
      if (!declared && node.type === 'VariableDeclarator' && node.id.name === name) declared = { node: node.init, parents: [...at.parents.slice(0, i), ...parents] };
      if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && node.callee.object.name === name && /^(push|unshift)$/.test(node.callee.property.name)) pushed += node.arguments.length;
    });
    if (!declared) continue;
    const base = most(declared.node, { file: at.file, parents: declared.parents }, depth + 1);
    return base === null ? null : base + pushed;
  }
  return ofFunction(name, at, depth);
}
function ofCall(node, at, depth) {
  const callee = node.callee;
  if (callee.type === 'Identifier') return ofFunction(callee.name, at, depth);
  if (callee.type !== 'MemberExpression') return null;
  const method = callee.property.name;
  if (!/^(concat|filter|slice|map)$/.test(method)) return ofFunction(method, at, depth);
  const base = most(callee.object, at, depth + 1);
  if (method !== 'concat' || base === null) return base;
  return node.arguments.reduce((total, argument) => total + (most(argument, at, depth + 1) || 1), base);
}
function ofArray(node, at, depth) {
  let total = 0;
  for (const element of node.elements) {
    const count = element && element.type === 'SpreadElement' ? most(element.argument, at, depth + 1) : 1;
    if (count === null) return null;
    total += count;
  }
  return total;
}
function most(node, at, depth = 0) {
  if (!node || depth > 8) return null;
  if (node.type === 'ArrayExpression') return ofArray(node, at, depth);
  if (node.type === 'ConditionalExpression') return largest([most(node.consequent, at, depth + 1), most(node.alternate, at, depth + 1)]);
  if (node.type === 'LogicalExpression') return largest([most(node.left, at, depth + 1), most(node.right, at, depth + 1)]);
  if (isFunction(node)) return ofReturns(node, at, depth);
  if (node.type === 'Identifier') return ofName(node.name, at, depth);
  if (node.type === 'CallExpression') return ofCall(node, at, depth);
  return null;
}

/* ── every mount ── */
const nameOf = (property) => property.key && (property.key.name || property.key.value);
const unnamed = [];
let judged = 0;
for (const [file, tree] of trees) {
  walk(tree, (node, parents) => {
    if (node.type !== 'ObjectExpression') return;
    const names = node.properties.map(nameOf);
    const columns = node.properties.find((property) => nameOf(property) === 'columns');
    if (!columns || !names.some((name) => name === 'key' || name === 'rows' || name === 'id')) return;
    const count = most(columns.value, { file, parents: parents.slice() });
    if (count === null || count <= MOST_UNNAMED) return;
    judged++;
    if (!names.includes('defaultCols')) unnamed.push(file + ':' + node.loc.start.line + ' (' + count + ' columns)');
  });
}

if (!judged) {
  console.log('  FAIL list-defaults looked at no list: its reading of the source is wrong');
  process.exit(1);
}
unnamed.forEach((where) => console.log('  FAIL ' + where + ' names no defaultCols'));
console.log(unnamed.length ? unnamed.length + ' of ' + judged + ' lists with more than three columns name no defaults' : 'list-defaults: ' + judged + ' lists with more than three columns, each names its defaults');
process.exit(unnamed.length ? 1 : 0);
