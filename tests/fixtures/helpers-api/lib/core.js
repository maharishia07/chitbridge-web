/* lib/core.js — fixture for tools/helpers.cjs.
 * OWNS      six helpers that exercise the hostile cases.
 */
'use strict';
function shared(x) { return x + 1; }
function renamed(x) { return x * 2; }
function oneCaller(x) { return x; }
function keyOnly(x) { return x; }
function viaIndex(x) { return x; }
function testOnly(x) { return x; }
function list(x) { return x; }
function inlineOnly(x) { return x; }
function localDestructure(x) { return x; }
function aliasInFn(x) { return x; }
function inner() { function nested() { return 1; } return nested(); }
module.exports = { inlineOnly, localDestructure, aliasInFn, shared, renamed, oneCaller, keyOnly, viaIndex, testOnly, list, inner };
