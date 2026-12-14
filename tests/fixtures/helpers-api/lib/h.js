/* lib/h.js — fixture: an inline require of one member inside a function. OWNS nothing. */
'use strict';
function go() { return require('./core').inlineOnly(1); }
module.exports = { go };
