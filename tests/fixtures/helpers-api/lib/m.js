/* lib/m.js — fixture: an alias required inside a function. OWNS nothing. */
'use strict';
function go() { const Core = require('./core'); return Core.aliasInFn(3); }
module.exports = { go };
