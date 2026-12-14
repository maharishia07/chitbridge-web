/* lib/e.js — fixture callers of the clone. OWNS nothing. */
'use strict';
const D = require('./d');
const Idx = require('./index');
function go() { return [D.shared(1), Idx.viaIndex(2)]; }
module.exports = { go };
