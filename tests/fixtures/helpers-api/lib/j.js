/* lib/j.js — fixture: a destructured require inside a function. OWNS nothing. */
'use strict';
function go() { const { localDestructure } = require('./core'); return localDestructure(2); }
module.exports = { go };
