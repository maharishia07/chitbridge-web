'use strict';
/**
 * joined-default.cjs - an OPTION of the walk runner: every walk runs with NOTHING chosen under cb_books_form, so the joined default stands.
 * OWNS      why: a walk that names its own words proves one part alone, with every other default off; nobody then proves that the parts stand together.
 * HOW       each browser context and page gets a first script that clears the key and ignores any later write of it. No walk file is changed.
 *           A red under this option is read, not assumed: the walk may expect another part to be off, or two parts may clash on one page.
 * CALLED BY e2e/run-shard.cjs when CB_WALK_JOINED=1 (node -r ./e2e/lib/joined-default.cjs <walk>); without it nothing changes.
 */
const Module = require('module');

/** runs in the page before the walk's own scripts: the device never chose */
function neverChose() {
  const write = Storage.prototype.setItem;
  try { window.localStorage.removeItem('cb_books_form'); } catch (_) { /* a blank page has no storage */ }
  Storage.prototype.setItem = function (key) {
    if (key === 'cb_books_form') return undefined;
    return write.apply(this, arguments);
  };
}

/** the context or page made by `make` gets the first script before the walk sees it */
const primed = (make) => async (...given) => {
  const made = await make(...given);
  await made.addInitScript(neverChose);
  return made;
};

/** every browser this engine opens from now on hands out primed contexts and pages */
function prime(engine) {
  if (!engine || engine.cbJoined) return;
  const launch = engine.launch.bind(engine);
  engine.cbJoined = true;
  engine.launch = async (...given) => {
    const browser = await launch(...given);
    browser.newContext = primed(browser.newContext.bind(browser));
    browser.newPage = primed(browser.newPage.bind(browser));
    console.log('joined default: the walk’s own cb_books_form is ignored');
    return browser;
  };
}

const load = Module._load;
Module._load = function (request) {
  const found = load.apply(this, arguments);
  if (/^playwright(-core)?$/.test(request)) prime(found.chromium);
  return found;
};
