/* lib/f.js — fixture second clone caller. OWNS nothing. */
'use strict';
const { shared } = require('./d');
module.exports = { f: () => shared(2) };
