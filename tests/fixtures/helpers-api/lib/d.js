/* lib/d.js — fixture: the same body as core.shared, a clone in another file, called from two files. OWNS the clone. */
'use strict';
function shared(x) { return x + 1; }
module.exports = { shared };
