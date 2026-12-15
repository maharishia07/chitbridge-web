/* lib/b.js — fixture caller one. OWNS nothing. */
'use strict';
const { shared, renamed: twice } = require('./core');
const Core = require('./core');
const table = { keyOnly: 1, other: Core.oneCaller };
function run() { const dyn = require('./' + 'core'); return [shared(1), twice(2), Core.oneCaller(3), table, dyn]; }
module.exports = { run };
