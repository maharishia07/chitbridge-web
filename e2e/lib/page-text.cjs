'use strict';
/**
 * page-text.cjs - THE ONE WAY a test or guard reads a page's code: the page's html plus its own app/<page>-page*.js scripts.
 *
 * OWNS      pageText(rel): the text of public/<page>.html with the text of every public/app/<page>-page*.js after it (LF line ends, sorted by file name).
 *           A small app's inline code moves out of its html into those files (crm 20 Dec, finance 20 Dec, then accounts and the rest); a reader that asks
 *           for the page through this helper sees the same code before and after the move. pageFiles(rel) names the files that make it up.
 * CALLED BY every e2e/ and tests/ reader of crm, finance, accounts, settings, operations, employees, network and catalogue .html · e2e/page-text-guard.cjs (fails on a direct read)
 * FLOW      rel ('accounts.html' · 'public/accounts.html' · an absolute path) -> the page file -> its own scripts -> one string
 * CARD      qa/readability-guard
 * ⚠️ NO BEHAVIOUR: before a page's code moves, pageText(page) is the html alone. It never reads a script the page does not own (the cap-*.js files are read by name).
 */
const fs = require('fs'), path = require('path');
const PUBLIC = path.join(__dirname, '..', '..', 'public');
/** THE ONE LIST of the small apps whose own code lives in app/<page>-page*.js (crm, finance, accounts have moved; the rest follow, one PR each). dup-functions, guard-static, lab-thin, undeclared and page-text-guard read it: a page joins by being added HERE, once. */
const OWN_PAGES = ['crm', 'finance', 'accounts', 'settings', 'operations', 'employees', 'network', 'catalogue', 'authority-forms', 'intake', 'know-your-business', 'tasks', 'bill-print', 'screen-gallery', 'storefront-design', 'cart-design', 'supplier-design', 'list-lab', 'network-design', 'product-lab', 'country-lab'];
/** the file-name test for a page-own script (the name without its folder): crm-page.js · accounts-page-start.js */
const OWN_JS = new RegExp('^(?:' + OWN_PAGES.join('|') + ')-page[\\w-]*\\.js$');
/** the page's own html name and the public dir it lives in, from any spelling of the path */
function locate(rel) {
  const abs = path.isAbsolute(rel) ? rel : path.join(PUBLIC, String(rel).replace(/^public[\\/]/, ''));
  return { file: abs, dir: path.dirname(abs), name: path.basename(abs, '.html') };
}
/** the files that make the page up: its html first, then app/<name>-page*.js in name order */
function pageFiles(rel) {
  const at = locate(rel), own = path.join(at.dir, 'app');
  const mine = new RegExp('^' + at.name.replace(/[^\w-]/g, '') + '-page[\\w-]*\\.js$');
  const scripts = fs.existsSync(own) ? fs.readdirSync(own).filter((name) => mine.test(name)).sort() : [];
  return [at.file].concat(scripts.map((name) => path.join(own, name)));
}
/** the page's html and its own scripts as one string */
function pageText(rel) {
  return pageFiles(rel).map((file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).join('\n');
}
module.exports = { pageText, pageFiles, OWN_PAGES, OWN_JS };
