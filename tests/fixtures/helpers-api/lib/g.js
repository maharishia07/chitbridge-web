/* lib/g.js — fixture: second caller through the index re-export. OWNS nothing. */
'use strict';
const { viaIndex } = require('./index');
module.exports = { g: () => viaIndex(3) };
