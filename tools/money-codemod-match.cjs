/**
 * tools/money-codemod-match.cjs — the matcher of the money codemod: the three shapes it may rewrite, and a reason for everything else it meets
 * OWNER     cb-maintainability
 * OWNS      shapes A1 (a sum of one *_minor field from 0), A2 (a.x_minor plus or minus b.y_minor) and A3 (*_minor compared with *_minor) and the refusal rules of docs/critique/MONEY-STD-SWAP-PLAN.md section 1 and 4
 * FLOW      source text ──▶ acorn parse (a page's inline scripts one by one) ──▶ candidates (any + - * / % compare, reduce or += that reads a *_minor figure) ──▶ REWRITE with the exact new text, or REFUSE with a reason
 * CARD      qa/guards
 * CALLED BY tools/money-codemod.cjs
 *
 * A site is { file, line, shape, status, before, after | reason, currency, helper, imports }. Nothing is written here: the caller applies the REWRITE sites.
 * One matcher for the web and the api; the file list and the copy test are the web guard's (e2e/guard-browser-sum.cjs).
 */
'use strict';
const path = require('path');
const acorn = require('./vendor/acorn.cjs');
const guard = require('../e2e/guard-browser-sum.cjs');
const tree = require('./money-codemod-tree.cjs');

const { kidsOf, isFunction, readsMinor, hasDefault, isStringy, isNumber, isZeroLiteral, isPresence, oneLine, containsKind, operandIsMinor, minorRead, rootIs, currencyFor, NUMERIC_OPS } = tree;
const NEVER_FILE = [
  [/(^|\/)(reg-[^/]*|pack-kit|tax|tax-engine\.browser|bookpack|tax-packs)\.js$/, 'file: tax pack or country rule (cb-country)'],
  [/(^|\/)(books-fx-[^/]*|convert|fx-rates|network-[^/]*|home-facts-network)\.js$/, 'file: mixed-currency or FX path (never in a batch)'],
  [/(^|\/)[^/]*(cap-testing|list-lab|offer-lab)[^/]*$/, 'file: lab page'],
  [/(^|\/)books-money-ops\.js$/, 'file: the money door itself'],
];
const WEB_OPTIONS = ", { blank: 'zero' }"; // the hand sum read a blank as 0; the engines' operators are strict by default (to confirm with cb-accounting)
const COMPARE_OPS = /^(<|>|<=|>=|===|!==|==|!=)$/;
const ARRAY_MAKERS = /^(filter|map|slice|concat|flat|flatMap|sort|reverse)$/;
const ARRAY_STATICS = { Object: 'values', Array: 'from' };
const LONGER_EXPRESSION = 'inside a longer arithmetic expression';
const NO_LOOP = 'not a plain forEach or for-of sum loop';
const HELPER_NAMES = ['sumMinor', 'diffMinor', 'addMinor', 'compareMinor'];

// ---- how the helper is reached in one file ------------------------------------------------------------------------------------------------------------
const OPS_REQUIRE = String.raw`require\(\s*['"][^'"]*books-money-ops['"]\s*\)`;
const declaresName = (source, name) => new RegExp('(?:function\\s+|(?:const|let|var)\\s+)' + name + '\\b').test(source);
/** the api door as this file already reaches it: a namespace variable, a destructure, or neither (a new line is needed); web reaches the global CBMoney */
function importInfo(repo, relPath, source) {
  if (repo === 'web') return { kind: 'web', usable: /\bCBMoney\b/.test(source) };
  const lead = '(?:^|;[ \\t]*)(?:const|let|var)';
  const space = source.match(new RegExp(lead + '\\s+(\\w+)\\s*=\\s*' + OPS_REQUIRE, 'm'));
  const braces = source.match(new RegExp(lead + '\\s*\\{([^}]*)\\}\\s*=\\s*' + OPS_REQUIRE, 'm'));
  const names = braces ? braces[1].split(',').map((part) => part.trim().split(/\s*:\s*/)[0]).filter(Boolean) : [];
  const clash = HELPER_NAMES.filter((name) => declaresName(source, name) && !names.includes(name));
  const toDoor = path.posix.relative(path.posix.dirname(relPath), 'lib/books-money-ops');
  return { kind: 'api', space: space ? space[1] : null, braces: braces || null, names, clash, usable: !clash.length, door: toDoor.startsWith('.') ? toDoor : './' + toDoor };
}
/** the call text for a helper in this file, and the name it needs imported (or null) */
function accessFor(info, name) {
  if (info.kind === 'web') return { call: 'CBMoney.' + name, imports: null };
  if (info.space) return { call: info.space + '.' + name, imports: null };
  return { call: name, imports: info.names.includes(name) ? null : name };
}

// ---- sites ---------------------------------------------------------------------------------------------------------------------------------------------------
/** a refusal or a rewrite, recorded with where and what */
function record(context, node, shape, fields) {
  const start = node.start + context.base, end = node.end + context.base;
  context.sites.push(Object.assign({ file: context.relPath, line: node.loc.start.line + context.lineBase, shape, start, end, before: oneLine(context.code.slice(node.start, node.end)) }, fields));
}
const refuse = (context, node, shape, reason) => record(context, node, shape, { status: 'REFUSE', reason });
/** record a rewrite: the helper call text built from the currency name, plus an optional prefix and suffix around it */
function rewrite(context, node, shape, helper, argsText, currency, extra) {
  const access = accessFor(context.info, helper), around = extra || {};
  const call = access.call + '(' + argsText(currency.name) + (context.info.kind === 'web' ? WEB_OPTIONS : '') + ')';
  const also = currency.also.length ? ' (also in scope: ' + currency.also.join(', ') + ')' : '';
  record(context, node, shape, { status: 'REWRITE', after: (around.prefix || '') + call + (around.suffix || ''), helper, currency: currency.name + ' (' + currency.from + ')' + also, imports: access.imports });
}
const covered = (context, node) => context.cover.some(([from, to]) => node.start >= from && node.end <= to);
const isSortCall = (call, child) => call.type === 'CallExpression' && call.arguments.includes(child) && call.callee.type === 'MemberExpression' && /^(sort|toSorted)$/.test(call.callee.property.name || '');
/** a context a codemod never rewrites in: a sort comparator or a template string */
function contextRefusal(node, context) {
  for (let ancestor = context.parents.get(node), child = node; ancestor; child = ancestor, ancestor = context.parents.get(ancestor)) {
    if (isSortCall(ancestor, child)) return 'sort comparator';
    if (ancestor.type === 'TemplateLiteral' || ancestor.type === 'TaggedTemplateExpression') return 'inside a template string or SQL';
  }
  return null;
}

// ---- A1: reduce ---------------------------------------------------------------------------------------------------------------------------------------------
/** the one expression a callback returns, or null */
function returnedExpression(callback) {
  if (callback.body.type !== 'BlockStatement') return callback.body;
  const only = callback.body.body.length === 1 ? callback.body.body[0] : null;
  return only && only.type === 'ReturnStatement' ? only.argument : null;
}
/** the *_minor read of `acc + item.f_minor` (either order), or null */
function itemRead(expression, params, code) {
  if (expression.type !== 'BinaryExpression' || expression.operator !== '+') return null;
  const isAccumulator = (node) => node.type === 'Identifier' && node.name === params[0].name;
  const side = isAccumulator(expression.left) ? expression.right : isAccumulator(expression.right) ? expression.left : null;
  const read = side && minorRead(side, code);
  return rootIs(read, params[1].name) ? read : null;
}
const arePlainNames = (params) => params.length >= 2 && params[0].type === 'Identifier' && params[1].type === 'Identifier';
/** the callback of acc + item.f_minor: { item, operand } or { problem } */
function sumCallbackShape(callback, context) {
  if (!arePlainNames(callback.params)) return { problem: 'callback parameters are not plain names' };
  const expression = returnedExpression(callback);
  if (!expression) return { problem: 'callback is not a single return' };
  if (hasDefault(expression)) return { problem: 'B4 default (|| 0, ?? or ?:)' };
  const read = itemRead(expression, callback.params, context.code);
  return read ? { item: callback.params[1].name, operand: read.text } : { problem: 'not a plain acc + item.f_minor sum' };
}
/** the callback of a reduce that reads a *_minor figure, or null when this reduce is none of our business */
function reduceCallback(call) {
  const callback = call.arguments[0];
  return callback && /^(Arrow)?FunctionExpression$/.test(callback.type) && readsMinor(callback.body) ? callback : null;
}
/** why a reduce call cannot be a sum from 0, or null */
function reduceProblem(call, context) {
  const noStart = call.arguments.length !== 2 ? 'no initial value' : isZeroLiteral(call.arguments[1]) ? null : 'accumulator is not the literal 0';
  return contextRefusal(call, context) || (call.callee.optional ? 'optional chain' : null) || noStart;
}
/** the callback of the new call, in the style of the old one */
const pickerText = (callback, shape) => (callback.type === 'ArrowFunctionExpression' ? '(' + shape.item + ') => ' + shape.operand : 'function (' + shape.item + ') { return ' + shape.operand + '; }');
/** A1 on `list.reduce((acc, item) => acc + item.f_minor, 0)` */
function onReduce(call, context) {
  const callback = reduceCallback(call);
  if (!callback) return;
  context.cover.push([callback.start, callback.end]);
  const problem = reduceProblem(call, context);
  if (problem) return refuse(context, call, 'A1', problem);
  const shape = sumCallbackShape(callback, context);
  if (shape.problem) return refuse(context, call, 'A1', shape.problem);
  const picked = currencyFor(call, context);
  if (picked.problem) return refuse(context, call, 'A1', picked.problem);
  const list = context.code.slice(call.callee.object.start, call.callee.object.end);
  rewrite(context, call, 'A1', 'sumMinor', (currency) => list + ', ' + currency + ', ' + pickerText(callback, shape), picked.found);
}

// ---- A1: a plain sum loop ------------------------------------------------------------------------------------------------------------------------------
/** what a lone statement is the whole body of: { callback } (an arrow or function) or { forOf }, or null */
function soleBodyOf(assign, parents) {
  const direct = parents.get(assign);
  if (direct.type === 'ArrowFunctionExpression' && direct.body === assign) return { callback: direct };
  if (direct.type !== 'ExpressionStatement') return null;
  const holder = parents.get(direct);
  if (holder.type === 'ForOfStatement') return { forOf: holder };
  const owner = holder.type === 'BlockStatement' && holder.body.length === 1 ? parents.get(holder) : null;
  if (!owner) return null;
  return owner.type === 'ForOfStatement' ? { forOf: owner } : isFunction(owner) ? { callback: owner } : null;
}
const isForEachCall = (call, callback) => !!call && call.type === 'CallExpression' && call.arguments[0] === callback && call.callee.type === 'MemberExpression' && call.callee.property.name === 'forEach';
/** `list.forEach((item) => ...)` as a statement: { loop, list, item } or null */
function eachLoopOf(callback, parents) {
  const call = parents.get(callback), loop = call && parents.get(call), param = callback.params[0];
  const plain = !!loop && loop.type === 'ExpressionStatement' && !!param && param.type === 'Identifier';
  return isForEachCall(call, callback) && plain ? { loop, list: call.callee.object, item: param.name } : null;
}
/** `for (const item of list)`: { loop, list, item } or null */
function forOfLoopOf(loop) {
  const declared = loop.left.type === 'VariableDeclaration' && loop.left.declarations.length === 1 ? loop.left.declarations[0].id : null;
  return declared && declared.type === 'Identifier' ? { loop, list: loop.right, item: declared.name } : null;
}
/** the loop that holds a lone `acc += item.f_minor`: { loop, list, item } or { problem } */
function loopAround(assign, context) {
  const body = soleBodyOf(assign, context.parents);
  const found = body && (body.callback ? eachLoopOf(body.callback, context.parents) : forOfLoopOf(body.forOf));
  return found || { problem: NO_LOOP };
}
/** a list that is surely an array: a name, a dotted name, or a call that returns one (filter, map, Object.values ...); a Map or a Set would break sumMinor */
function arrayLike(list) {
  if (list.type === 'Identifier' || (list.type === 'MemberExpression' && !list.optional)) return true;
  if (list.type !== 'CallExpression' || list.callee.type !== 'MemberExpression') return false;
  const { object, property } = list.callee;
  return ARRAY_MAKERS.test(property.name || '') || (object.type === 'Identifier' && ARRAY_STATICS[object.name] === property.name);
}
const isMemberKey = (id, parent) => !!parent && ((parent.type === 'MemberExpression' && parent.property === id && !parent.computed) || (parent.type === 'Property' && parent.key === id && !parent.computed && !parent.shorthand));
/** every use of a name under a scope, not counting a property key, its declaration or the one skipped node */
function usesOf(scope, name, skipped) {
  const uses = [];
  /** collect the uses, depth first */
  (function look(node) {
    kidsOf(node).forEach((child) => {
      const isUse = child.type === 'Identifier' && child.name === name && !isMemberKey(child, node) && child !== skipped && !(node.type === 'VariableDeclarator' && node.id === child);
      if (isUse) uses.push({ child, parent: node });
      look(child);
    });
  })(scope);
  return uses;
}
const isWrite = (use) => (use.parent.type === 'AssignmentExpression' && use.parent.left === use.child) || use.parent.type === 'UpdateExpression';
const declaresZero = (statement, name) => statement.type === 'VariableDeclaration' && statement.declarations.some((declarator) => declarator.id.type === 'Identifier' && declarator.id.name === name && isZeroLiteral(declarator.init));
const zeroDeclaredBefore = (holder, name, loop) => !!holder && Array.isArray(holder.body) && holder.body.some((statement) => statement.end <= loop.start && declaresZero(statement, name));
/** the function (or program) a node sits in */
function enclosingScope(node, parents) {
  let scope = node;
  while (scope && !isFunction(scope) && scope.type !== 'Program') scope = parents.get(scope);
  return scope;
}
/** why a variable may not be replaced by a sum, or null: declared = 0 just before the loop, every other use after it, and none a write */
function accumulatorProblem(assign, loop, context) {
  const name = assign.left.name, holder = context.parents.get(loop);
  if (!zeroDeclaredBefore(holder, name, loop)) return 'accumulator is not declared = 0 as a sibling statement before the loop';
  const uses = usesOf(enclosingScope(holder, context.parents), name, assign.left);
  if (uses.some((use) => use.child.start < loop.start || use.child.end <= loop.end)) return 'accumulator is used before or inside the loop';
  return uses.some(isWrite) ? 'accumulator is written after the loop' : null;
}
/** why this loop cannot become one sum, or null */
function sumLoopProblem(assign, around, context) {
  const itemRoot = rootIs(minorRead(assign.right, context.code), around.item) ? null : 'not a plain acc += item.f_minor';
  const source = arrayLike(around.list) ? null : 'loop source may not be an array (Map, Set or iterator)';
  return contextRefusal(around.loop, context) || itemRoot || source || accumulatorProblem(assign, around.loop, context);
}
/** A1 on `let acc = 0; list.forEach((item) => { acc += item.f_minor; })` */
function onSumLoop(assign, context) {
  if (assign.left.type !== 'Identifier') return refuse(context, assign, 'A1', 'accumulator is a field of an object, not a plain variable');
  const around = loopAround(assign, context);
  if (around.problem) return refuse(context, assign, 'A1', around.problem);
  context.cover.push([around.loop.start, around.loop.end]);
  const problem = sumLoopProblem(assign, around, context);
  if (problem) return refuse(context, around.loop, 'A1', problem);
  const picked = currencyFor(around.loop, context);
  if (picked.problem) return refuse(context, around.loop, 'A1', picked.problem);
  const list = context.code.slice(around.list.start, around.list.end), operand = context.code.slice(assign.right.start, assign.right.end);
  rewrite(context, around.loop, 'A1', 'sumMinor', (currency) => list + ', ' + currency + ', (' + around.item + ') => ' + operand, picked.found, { prefix: assign.left.name + ' = ', suffix: ';' });
}
/** a compound assignment on a *_minor figure: only `+=` in a plain sum loop is a site, the rest is refused */
function onCompound(node, context) {
  const involved = operandIsMinor(node.left) || operandIsMinor(node.right);
  if (!/^[-+*\/%]=$/.test(node.operator) || !involved) return;
  if (node.operator === '+=') return onSumLoop(node, context);
  refuse(context, node, node.operator === '-=' ? 'A2' : 'B3', 'compound assignment outside a plain sum loop');
}

// ---- A2 and A3: binary expressions --------------------------------------------------------------------------------------------------------------------
/** why two operands are not two plain *_minor reads */
function operandProblem(left, right) {
  if (hasDefault(left) || hasDefault(right)) return 'B4 default (|| 0, ?? or ?:)';
  if (isStringy(left) || isStringy(right)) return 'string join';
  if (!operandIsMinor(left) || !operandIsMinor(right)) return 'mixed units: one operand is not a *_minor figure';
  return 'an operand is an expression (call, optional chain or arithmetic), not a plain *_minor read';
}
const isArithmeticAssign = (node) => node.type === 'AssignmentExpression' && /^[-+*\/%]=$/.test(node.operator);
const isComparedWithFigure = (parent, sibling) => parent.type === 'BinaryExpression' && COMPARE_OPS.test(parent.operator) && !isNumber(sibling);
/** a refusal for the parent of an A2 site: more arithmetic around it, or a compare with something that is not a number */
function parentProblem(node, context) {
  const parent = context.parents.get(node);
  if (!parent) return null;
  const sibling = parent.left === node ? parent.right : parent.left;
  const isNumeric = parent.type === 'BinaryExpression' && NUMERIC_OPS.test(parent.operator);
  if (isNumeric) return parent.operator === '+' && isStringy(sibling) ? null : LONGER_EXPRESSION;
  if (isArithmeticAssign(parent)) return LONGER_EXPRESSION;
  return isComparedWithFigure(parent, sibling) ? 'compared with a figure that is not a number literal' : null;
}
/** A2 on a.x_minor plus or minus b.y_minor; a multiply or divide is B3 and is refused */
function onArithmetic(node, context, left, right) {
  if (!/^[-+]$/.test(node.operator)) return refuse(context, node, 'B3', 'B3 multiply or divide');
  const problem = contextRefusal(node, context) || (left && right ? parentProblem(node, context) : operandProblem(node.left, node.right));
  if (problem) return refuse(context, node, 'A2', problem);
  const picked = currencyFor(node, context);
  if (picked.problem) return refuse(context, node, 'A2', picked.problem);
  const helper = node.operator === '+' ? 'addMinor' : 'diffMinor';
  rewrite(context, node, 'A2', helper, (currency) => left.text + ', ' + right.text + ', ' + currency, picked.found);
}
/** is the compare the right side of an && whose left side already checked the two rows share a currency */
function currencyProven(node, left, right, context) {
  const wanted = [left.root + '.currency', right.root + '.currency'].sort().join('|');
  const plain = (operand) => context.code.slice(operand.start, operand.end).replace(/^(?:String|Number)\((.*)\)$/, '$1');
  const proves = (check) => containsKind(check, (inner) => inner.type === 'BinaryExpression' && /^===?$/.test(inner.operator) && [plain(inner.left), plain(inner.right)].sort().join('|') === wanted);
  for (let child = node, ancestor = context.parents.get(node); ancestor; child = ancestor, ancestor = context.parents.get(ancestor)) {
    if (ancestor.type === 'LogicalExpression' && ancestor.operator === '&&' && ancestor.right === child && proves(ancestor.left)) return true;
  }
  return false;
}
const isSignTestOnDifference = (node) => (node.left.type === 'BinaryExpression' && isNumber(node.right)) || (node.right.type === 'BinaryExpression' && isNumber(node.left));
/** why a compare of two *_minor reads cannot be rewritten, or null: operands that are not plain reads, or two rows with no currency proven first */
function compareProblem(node, left, right, context) {
  const blocked = contextRefusal(node, context) || (left && right ? null : operandProblem(node.left, node.right));
  if (blocked) return blocked;
  return left.root === right.root || currencyProven(node, left, right, context) ? null : 'two different rows and the line does not prove one currency first';
}
/** A3 on a.x_minor compared with b.y_minor; a compare with a number is Q1 (a sign test) and is left alone */
function onCompare(node, context, left, right) {
  if (isSignTestOnDifference(node)) return;
  if (isNumber(node.left) || isNumber(node.right)) return refuse(context, node, 'Q1', 'Q1 sign or zero test (left to the guard owner)');
  const problem = compareProblem(node, left, right, context);
  if (problem) return refuse(context, node, 'A3', problem);
  const picked = currencyFor(node, context);
  if (picked.problem) return refuse(context, node, 'A3', picked.problem);
  rewrite(context, node, 'A3', 'compareMinor', (currency) => left.text + ', ' + right.text + ', ' + currency, picked.found, { suffix: ' ' + node.operator + ' 0' });
}
/** a + - * / % or a compare that reads a *_minor figure: sent to A2 or A3 */
function onBinary(node, context) {
  const numeric = NUMERIC_OPS.test(node.operator);
  if ((!numeric && !COMPARE_OPS.test(node.operator)) || !(operandIsMinor(node.left) || operandIsMinor(node.right))) return;
  if (!numeric && (isPresence(node.left) || isPresence(node.right))) return;
  const left = minorRead(node.left, context.code), right = minorRead(node.right, context.code);
  (numeric ? onArithmetic : onCompare)(node, context, left, right);
}
const HANDLERS = {
  CallExpression: (node, context) => { if (node.callee.type === 'MemberExpression' && /^reduce(Right)?$/.test(node.callee.property.name || '')) onReduce(node, context); },
  BinaryExpression: onBinary,
  AssignmentExpression: onCompound,
};
/** walk the tree, handing each node to its handler unless an earlier site already covers it */
function visit(node, context) {
  const handler = HANDLERS[node.type];
  if (handler && !covered(context, node)) handler(node, context);
  kidsOf(node).forEach((child) => visit(child, context));
}

// ---- files and chunks ---------------------------------------------------------------------------------------------------------------------------------
/** parse as a script, then as a module; { ast } or { error } */
function parseChunk(code) {
  const options = { ecmaVersion: 'latest', locations: true, allowHashBang: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true };
  try { return { ast: acorn.parse(code, Object.assign({ sourceType: 'script' }, options)) }; } catch (scriptError) {
    try { return { ast: acorn.parse(code, Object.assign({ sourceType: 'module' }, options)) }; } catch (moduleError) { return { error: scriptError.message }; }
  }
}
const isJsScript = (attributes) => !/\ssrc\s*=/i.test(attributes) && (!/\stype\s*=/i.test(attributes) || /\stype\s*=\s*["']?(?:text\/javascript|module|application\/javascript)/i.test(attributes));
/** the inline scripts of a page, each with where it starts in the page and its line */
function htmlChunks(html) {
  const chunks = [], tag = /<script(?=[\s>])([^>]*)>([\s\S]*?)<\/script>/gi;
  for (let match = tag.exec(html); match; match = tag.exec(html)) {
    const base = match.index + match[0].indexOf('>') + 1;
    if (isJsScript(' ' + match[1])) chunks.push({ code: match[2], base, lineBase: html.slice(0, base).split('\n').length - 1 });
  }
  return chunks;
}
/** the reason a whole file is never touched, or null */
function fileRefusal(relPath, source) {
  const never = NEVER_FILE.find(([pattern]) => pattern.test(relPath));
  return never ? never[1] : (guard.isCopyFile(relPath, source) ? 'file: adopted or vendored copy' : null);
}
/** two rewrites that overlap cannot both apply: keep the first, refuse the other */
function dropOverlaps(sites) {
  let edge = -1;
  sites.filter((site) => site.status === 'REWRITE').sort((first, second) => first.start - second.start).forEach((site) => {
    if (site.start < edge) Object.assign(site, { status: 'REFUSE', reason: 'overlaps another rewrite', after: undefined }); else edge = site.end;
  });
}
/** every site of one file; a file the codemod never touches still lists its candidates, refused with the file reason */
function planFile(relPath, source, repo) {
  const info = importInfo(repo, relPath, source), fileReason = fileRefusal(relPath, source);
  const chunks = /\.html$/.test(relPath) ? htmlChunks(source) : [{ code: source, base: 0, lineBase: 0 }];
  const sites = []; let errors = 0;
  chunks.forEach((chunk) => {
    const parsed = parseChunk(chunk.code);
    if (parsed.error) { errors++; return; }
    const context = { relPath, code: chunk.code, base: chunk.base, lineBase: chunk.lineBase, parents: tree.indexTree(parsed.ast), scopes: new Map(), cover: [], sites: [], info };
    visit(parsed.ast, context);
    context.sites.forEach((site) => sites.push(site));
  });
  const unusable = repo === 'web' ? 'web file never mentions CBMoney (engine not known loaded)' : 'file already declares ' + (info.clash || []).join(', ');
  sites.forEach((site) => {
    const reason = fileReason || (site.status === 'REWRITE' && !info.usable ? unusable : null);
    if (reason) Object.assign(site, { status: 'REFUSE', reason, after: undefined });
  });
  dropOverlaps(sites);
  return { sites, errors, info };
}

module.exports = { planFile, parseChunk, HELPER_NAMES };
