/* lib/c.js — fixture caller two. OWNS nothing. */
'use strict';
const { shared, renamed } = require('./core');
function list() { return 1; }
function other() { return [shared(1), renamed(2), list()]; }
module.exports = { other };
