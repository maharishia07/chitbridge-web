/* app/books-places.js — A PLACE FOR EACH NEW BOOKS PAGE (26 Dec 2026): one table says which word puts which new page where an old one stands.
 * OWNS      BOOKS_PLACES (word -> the views it stands on -> the menu entries it replaces -> its files) · CBPlaces.add(word, paint) · placeHides(id)
 * CALLED BY public/accounts.html (after accounts-page-views.js) · accounts-page-chrome.js navIdsShown · a new page's own file (CBPlaces.add)
 * FLOW      a word on (app/books-form.js) ──▶ its row's files are fetched (else /app/place-<word>.js and .css) ──▶ its views paint the new page
 *           no file, a file that says nothing, or a page that fails ──▶ the old page. A word off ──▶ nothing fetched, nothing changed.
 *           The new page is painted as paint(body, view). The menu loses the replaced entries only with the further word "shortmenu".
 * CARD      16-finance/cb-accounts
 * ID        BKS001
 * OWNER     cb-accounting
 * RISK      ui
 */
'use strict';
/* views: the views the new page stands on; menu: the entries it replaces (shortmenu). Period end is a frame whose steps open the old pages, so it stands on its own view only. A row with no page of its own name is app/place-<word>.js and .css,
   which hands its painter to CBPlaces.add; a row may name its own files and painter (dueslist). A word with no view hooks itself in from its own file */
const BOOKS_PLACES = {
  dueslist: { views: ['dues', 'receivables'], menu: ['receivables'], js: ['cb-tile-list', 'dues-side', 'dues-list'], css: ['cb-tile-list'], page: 'duesListPage' },
  paylist: { views: ['payables'], menu: [], js: ['cb-tile-list', 'dues-side', 'place-paylist'], css: ['cb-tile-list', 'place-paylist'] },
  duesrow: { views: ['dues', 'receivables', 'payables'], menu: ['receivables', 'payables'], always: true, js: ['cb-tile-list', 'duesrow-rows', 'place-duesrow'], css: ['cb-tile-list', 'place-duesrow'] },
  plmonths: { views: ['pl'], menu: [] },
  todolist: { views: ['todo'], menu: [], js: ['return-words', 'place-todolist'], css: ['place-todolist'] },
  doing: { views: ['overview'], menu: [], js: ['figure-page', 'place-doing'], css: ['figure-page', 'place-doing'] },
  newentry: { views: [], menu: [] },
  periodend: { views: ['periodend'], menu: ['lock', 'closingstock', 'assets', 'accruals', 'gstclose', 'yearclose'] },
  'risk-credit': { views: [], menu: [], js: ['figure-page', 'place-risk-credit'], css: ['figure-page', 'place-risk-credit'] },
  'risk-cash': { views: [], menu: [], js: ['figure-page', 'place-risk-cash'], css: ['figure-page', 'place-risk-cash'] },
  'risk-operations': { views: [], menu: [], js: ['figure-page', 'place-risk-operations'], css: ['figure-page', 'place-risk-operations'] },
  'risk-market': { views: [], menu: [], js: ['figure-page', 'place-risk-market'], css: ['figure-page', 'place-risk-market'] },
  'risk-compliance': { views: [], menu: [], js: ['figure-page', 'place-risk-compliance'], css: ['figure-page', 'place-risk-compliance'] }
};
/** is the word on for this device (no switch on the page: off) */
const placeOn = (word) => typeof bookForm === 'function' && bookForm(word);
/** does a new page that is on, with the short menu on, take this entry out of the menu; Receivables stays while its twin, Dues, is not drawn */
function placeHides(id) {
  if (id === 'receivables' && window.cbDuesNavHid && !placeOn('duesrow')) return false;
  return Object.keys(BOOKS_PLACES).some((word) => placeOn(word) && (BOOKS_PLACES[word].always || placeOn('shortmenu')) && BOOKS_PLACES[word].menu.indexOf(id) >= 0);
}
const PLACE_PAINTS = {};
const PLACE_LOADS = {};
const PLACE_FILES = {};
window.CBPlaces = {
  /** a page file hands over its painter */
  add: (word, paint) => { PLACE_PAINTS[word] = paint; },
  /** one home for words two places say (they do not load each other) */
  paidHiddenWords: () => tx('Amounts paid to suppliers are hidden for you'),
  leftAfterWords: () => tx('Left after it: cheques written and the bills above taken off; money coming in, tax and pay not counted.')
};
/** fetch the word's styles and scripts once, the scripts in the order written; settles whether or not the files are there */
function placeLoad(word) {
  if (PLACE_LOADS[word]) return PLACE_LOADS[word];
  const row = BOOKS_PLACES[word];
  (row.css || ['place-' + word]).forEach(placeStyle);
  PLACE_LOADS[word] = Promise.all((row.js || ['place-' + word]).map(placeScript));
  return PLACE_LOADS[word];
}
/** one style, asked for once whichever word names it */
function placeStyle(name) {
  if (PLACE_FILES[name + '.css']) return;
  PLACE_FILES[name + '.css'] = true;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/app/' + name + '.css';
  document.head.appendChild(style);
}
/** one script, run once whichever word names it; settles whether or not the file is there, and a file that did not come is asked again by the next word that names it */
function placeScript(name) {
  return PLACE_FILES[name] || (PLACE_FILES[name] = new Promise((settled) => {
    const script = document.createElement('script');
    script.async = false;
    script.src = '/app/' + name + '.js';
    script.onload = () => settled();
    script.onerror = () => {
      delete PLACE_FILES[name];
      settled();
    };
    document.head.appendChild(script);
  }));
}
/** the painter of a word: the one its row names, else the one its file added */
const placePainter = (word) => (BOOKS_PLACES[word].page ? window[BOOKS_PLACES[word].page] : PLACE_PAINTS[word]);
/** the new page if its file gave one and it works, else the old page: never an empty one */
async function placePaint(word, view, body, old) {
  try {
    await placeLoad(word);
    if (window.CBLate && !CBLate.isReady()) await CBLate.ready();
    if (globalThis.BK.tab !== view || !body.isConnected) return;
    if (placePainter(word)) return await placePainter(word)(body, view);
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('books places: the new page of "' + word + '" failed, the old one is shown', failure);
    if (globalThis.BK.tab !== view || !body.isConnected) return;
  }
  return old(body);
}
/** the painter cap-books.js would have used for a view this page does not name in BK.views */
const PLACE_OLD = { dues: (body) => bkDues(body), pl: (body) => bkPL(body), lock: (body) => bkLockView(body), periodend: (body) => bkLockView(body) };
/** Period end is a view of its own: its menu row, its group and its guards stand only with its word on */
function placePeriodEntry() {
  MENU_VIEWS.push(['periodend', 'Period end', 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4']);
  NAV_GROUPS.find((group) => group[0] === 'Period end')[1].unshift('periodend');
  KURAL_OF.periodend = 'period-close';
  VIEW_ONLY_SHUT.periodend = 'money';
}
/** put every word that is on in its place */
function placesStand() {
  if (placeOn('periodend')) placePeriodEntry();
  const words = Object.keys(BOOKS_PLACES).filter(placeOn);
  words.forEach((word, at) => {
    const views = BOOKS_PLACES[word].views;
    /* a row whose every view a later word takes is only its fallback: placePaint fetches it when that is needed */
    const fallbackOnly = views.length && views.every((view) => words.slice(at + 1).some((later) => BOOKS_PLACES[later].views.indexOf(view) >= 0));
    if (!fallbackOnly) placeLoad(word);
    views.forEach((view) => {
      const old = globalThis.BK.views[view] || PLACE_OLD[view];
      globalThis.BK.views[view] = (body) => placePaint(word, view, body, old);
    });
  });
}
placesStand();
