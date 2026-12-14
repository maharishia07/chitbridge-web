/**
 * tools/money-codemod-tree.cjs — the tree and scope helpers of the money codemod: what a node reads, and which currency name is in scope
 * OWNER     cb-maintainability
 * OWNS      the rules for "is this operand a plain *_minor figure" and "which currency identifier does the code already have at this node", shared by every shape the matcher knows
 * FLOW      acorn node ──▶ parent map ──▶ scope names (parameters at -1, variables where their declarator ends) ──▶ nearest currency name, refused when it is read with a guard
 * CARD      qa/guards
 * CALLED BY tools/money-codemod-match.cjs
 *
 * The operand rule is the web guard's own (e2e/guard-browser-sum.cjs operandIs with the _minor test): a name or dotted property through Number(), parens, unary minus, || ?? ?:, nested arithmetic,
 * never the argument of some other call. Spec: docs/critique/MONEY-STD-SWAP-PLAN.md section 1.
 */
'use strict';

const CURRENCY_NAMES = ['currency', 'cur', 'currencyCode', 'currency_code', 'ccy'];
const NUMERIC_OPS = /^[-+*\/%]$/;
const SKIP_KEYS = new Set(['type', 'loc', 'start', 'end']);
const endsMinor = (name) => /_minor$/i.test(name || '');

/** the child nodes of a node, in source order */
function kidsOf(node) {
  const found = [];
  Object.keys(node).forEach((key) => {
    if (SKIP_KEYS.has(key)) return;
    const value = node[key];
    (Array.isArray(value) ? value : [value]).forEach((child) => { if (child && typeof child.type === 'string') found.push(child); });
  });
  return found;
}
const isFunction = (node) => !!node && /Function/.test(node.type);
/** a parent map of the whole tree */
function indexTree(root) {
  const parents = new WeakMap();
  /** record each child's parent, depth first */
  (function walk(node) { kidsOf(node).forEach((child) => { parents.set(child, node); walk(child); }); })(root);
  return parents;
}
/** every name a binding pattern declares */
function patternNames(pattern, names) {
  if (!pattern) return names;
  if (pattern.type === 'Identifier') names.push(pattern.name);
  else if (pattern.type === 'ObjectPattern') pattern.properties.forEach((property) => patternNames(property.type === 'Property' ? property.value : property, names));
  else if (pattern.type === 'ArrayPattern') pattern.elements.forEach((element) => patternNames(element, names));
  else patternNames(pattern.left || pattern.argument, names);
  return names;
}
const containsKind = (node, test) => !!node && (test(node) || kidsOf(node).some((child) => containsKind(child, test)));
/** does a name ending _minor appear anywhere under the node (not inside a nested function) */
function readsMinor(node) {
  if (!node || isFunction(node)) return false;
  if (node.type === 'Identifier') return endsMinor(node.name);
  if (node.type === 'MemberExpression' && !node.computed && endsMinor(node.property.name)) return true;
  return kidsOf(node).some(readsMinor);
}
const hasDefault = (node) => containsKind(node, (child) => child.type === 'LogicalExpression' || child.type === 'ConditionalExpression');
const isStringy = (node) => !!node && ((node.type === 'Literal' && typeof node.value === 'string') || node.type === 'TemplateLiteral' || (node.type === 'BinaryExpression' && node.operator === '+' && (isStringy(node.left) || isStringy(node.right))));
const isNumber = (node) => !!node && ((node.type === 'Literal' && typeof node.value === 'number') || (node.type === 'UnaryExpression' && node.operator === '-' && isNumber(node.argument)));
const isZeroLiteral = (node) => !!node && node.type === 'Literal' && node.value === 0;
const isPresence = (node) => !!node && ((node.type === 'Literal' && (node.value === null || typeof node.value === 'string')) || (node.type === 'Identifier' && node.name === 'undefined') || (node.type === 'UnaryExpression' && /^(typeof|void)$/.test(node.operator)));
const oneLine = (text) => text.replace(/\s+/g, ' ').trim().slice(0, 220);

/** Number(x), parseFloat(x) or Math.abs / max / min / round ... of a *_minor figure */
function callIsMinor(call) {
  const callee = call.callee;
  if (callee.type === 'Identifier') return /^(Number|parseFloat|parseInt)$/.test(callee.name) && call.arguments.length > 0 && operandIsMinor(call.arguments[0]);
  return callee.type === 'MemberExpression' && callee.object.name === 'Math' && call.arguments.some(operandIsMinor);
}
const MINOR_OPERAND_RULES = {
  Identifier: (node) => endsMinor(node.name),
  MemberExpression: (node) => (node.computed ? operandIsMinor(node.object) : node.property.name !== 'length' && endsMinor(node.property.name)),
  ChainExpression: (node) => operandIsMinor(node.expression),
  UnaryExpression: (node) => /^[-+]$/.test(node.operator) && operandIsMinor(node.argument),
  LogicalExpression: (node) => operandIsMinor(node.left) || operandIsMinor(node.right),
  ConditionalExpression: (node) => operandIsMinor(node.consequent) || operandIsMinor(node.alternate),
  BinaryExpression: (node) => NUMERIC_OPS.test(node.operator) && !isStringy(node) && (operandIsMinor(node.left) || operandIsMinor(node.right)),
  CallExpression: callIsMinor,
};
/** the guard's rule for an operand that IS a *_minor figure; never the argument of some other call */
function operandIsMinor(node) {
  const rule = node && MINOR_OPERAND_RULES[node.type];
  return rule ? rule(node) : false;
}
const isNumberCall = (node) => node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === 'Number' && node.arguments.length === 1;
/** an operand that is a plain *_minor read: x_minor or a.b.x_minor, optionally inside Number(); { text, root, rootNode } or null */
function minorRead(node, code) {
  const inner = isNumberCall(node) ? node.arguments[0] : node;
  const text = code.slice(node.start, node.end);
  if (inner.type === 'Identifier') return endsMinor(inner.name) ? { text, root: null, rootNode: null } : null;
  const isMember = inner.type === 'MemberExpression' && !inner.computed && inner.property.type === 'Identifier' && endsMinor(inner.property.name);
  return isMember ? { text, root: code.slice(inner.object.start, inner.object.end), rootNode: inner.object } : null;
}
/** is the read a member of this plain variable (the item of a callback or loop) */
const rootIs = (read, name) => !!read && !!read.rootNode && read.rootNode.type === 'Identifier' && read.rootNode.name === name;

// ---- scope: which currency identifier is in scope at a node ---------------------------------------------------------------------------------------------
/** the names a function (or the program) declares: parameters at position -1, variables where their declarator ends; an inline callback's parameters are flagged */
function scopeNames(scope, context) {
  const names = new Map();
  const declare = (name, position, extra) => { if (!names.has(name)) names.set(name, Object.assign({ position }, extra)); };
  const parent = context.parents.get(scope);
  const isInlineCallback = isFunction(scope) && !!parent && parent.type === 'CallExpression' && parent.arguments.includes(scope);
  (scope.params || []).forEach((param) => patternNames(param, []).forEach((name) => declare(name, -1, { callbackParam: isInlineCallback, from: 'a parameter' })));
  /** variables of this scope, never those of a nested function */
  (function look(node) {
    kidsOf(node).forEach((child) => {
      if (isFunction(child)) return;
      if (child.type === 'VariableDeclarator') patternNames(child.id, []).forEach((name) => declare(name, child.end, { from: originOf(child, context.code) }));
      look(child);
    });
  })(scope);
  return names;
}
/** where a declared name's value comes from, for the site list: its initialiser text, or a destructure */
const originOf = (declarator, code) => (declarator.id.type === 'Identifier' && declarator.init ? '= ' + oneLine(code.slice(declarator.init.start, declarator.init.end)).slice(0, 60) : 'a destructured name');
/** the currency identifier in scope at a node: { name, also, from } or null; an inline callback's `cur` is a current element, not a currency */
function resolveCurrency(node, context) {
  const blocked = new Set();
  for (let ancestor = context.parents.get(node); ancestor; ancestor = context.parents.get(ancestor)) {
    if (!isFunction(ancestor) && ancestor.type !== 'Program') continue;
    if (!context.scopes.has(ancestor)) context.scopes.set(ancestor, scopeNames(ancestor, context));
    const names = context.scopes.get(ancestor), found = [];
    CURRENCY_NAMES.forEach((name) => {
      const declared = names.get(name);
      if (!declared || blocked.has(name)) return;
      if ((declared.callbackParam && name === 'cur') || declared.position > node.start) blocked.add(name); else found.push(name);
    });
    if (found.length) return { name: found[0], also: found.slice(1), from: names.get(found[0]).from };
  }
  return null;
}
/** the currency to pass, or why none: a name read with a guard (&&, || or ?) is one the author knew may be missing, and the engine refuses a missing currency where the hand code never did */
function currencyFor(node, context) {
  const found = resolveCurrency(node, context);
  if (!found) return { problem: 'no currency identifier in scope' };
  if (/&&|\|\||\?/.test(found.from)) return { problem: 'the currency in scope is read with a guard (&& || ?) and may be undefined' };
  return { found };
}

module.exports = { kidsOf, isFunction, indexTree, readsMinor, hasDefault, isStringy, isNumber, isZeroLiteral, isPresence, oneLine, containsKind, operandIsMinor, minorRead, rootIs, currencyFor, NUMERIC_OPS };
