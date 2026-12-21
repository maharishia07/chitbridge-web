/* app/product-lab-page.js — Product Lab: the page's own code.
 * ID        PLB001
 * OWNER     cb-catalogue
 * RISK      plain
 * OWNS      the Product Lab page: load, pick, price and save
 * CALLED BY product-lab.html (<script src>, same place the inline script sat)
 * FLOW      page loads → this file runs as the inline script did
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/product-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
var API = cbApiParam(new URLSearchParams(location.search).get('api')) || window.CB_API;
var STEP = 1,
  DATA = null,
  LIST = null,
  LANGS = [],
  OWNERSHIP = '',
  OFFUNITS = {},
  BUSY = false;
/* ⭐ PICKED holds the DECISION, not just the tick: {key: {name, unit, price}} — so a price typed in step 2
   survives going back to step 1 and returning, which is what makes it a flow rather than two forms. */
/**
 * ⭐⭐⭐ OFF THE SHELF IS THE DEFAULT, AND THAT IS THE POINT. Athi: *"it is just the first step of adding
 * the product, then there may be tax, there may be offer and combo etc, so we should not directly make it
 * available i guess."*
 *
 * Adopting is step ONE of several. A product that lands sellable the instant it is adopted is a product a
 * customer can buy before its tax slab is set, before an offer is attached, before anyone has looked at
 * the price. The recoverable mistake is a shop finding its new products switched off; the expensive one is
 * a bill charging the wrong tax on goods nobody meant to sell yet.
 */
var PICKED = {},
  SHELF = 'unavailable';
var KEY_SEPARATOR = String.fromCharCode(1);

function token() {
  try {
    return (JSON.parse(localStorage.getItem('cb_sess') || 'null') || {}).token || null;
  } catch (failure) {
    if (typeof cbQuiet === 'function') cbQuiet('product lab: the saved sign-in could not be read, so the page asks to sign in', failure);
    return null;
  }
}
function showSay(t, bad) {
  var el = document.getElementById('say');
  el.innerHTML = t ? '<div class="say ' + (bad ? 'bad' : 'ok') + '">' + esc(t) + '</div>' : '';
}
/** ⚠️ name AND unit — one row per unit is the whole shape of these lists, so the key must carry both */
function keyOf(r) {
  return r.name + KEY_SEPARATOR + r.unit;
}
/**
 * ⭐⭐ A NUMBER WITH ITS CURRENCY, ALWAYS. Athi: *"just the number doesn't make sense."*
 * ⭐ ONE CURRENCY ON THIS SCREEN, AND IT IS THE SHOP'S. A list carries no currency of its own — what is
 * inherited is the NAME, the unit, the shelf and the local words, the same tomato in Chennai and in New
 * Jersey. The figure is an indicative starting number, stamped with the entity's currency when written.
 */
async function load(keepStep) {
  if (!token()) {
    document.getElementById('who').textContent = 'not signed in';
    showSay('Sign in to ChitBridge in this browser first — adopting products writes to your catalogue, so it asks who you are.', true);
    return;
  }
  try {
    var reply = await fetch(API + '/api/products/lists', { headers: { Authorization: 'Bearer ' + token() } });
    if (!reply.ok) {
      showSay('Could not read the product lists (' + reply.status + ').', true);
      return;
    }
    DATA = await reply.json();
  } catch (e) {
    showSay('Could not reach ChitBridge. ' + e.message, true);
    return;
  }

  document.getElementById('who').textContent = DATA.have + ' products in your catalogue today' + (DATA.currency ? ' · prices in ' + DATA.currency : '');
  paintNoMoney();
  DATA._have = {};
  DATA._mine = {};
  (DATA.mine || []).forEach(function (item) {
    var k = keyOf({ name: item.name, unit: item.unit });
    DATA._have[k] = 1;
    DATA._mine[k] = item;
  });
  if (!keepStep) STEP = 1;
  /* VERT-8: open on the list the shop's trade names (server: govresolve.verticalOf → pick); a restaurant opens on the hotel list */
  pickList((LIST && LIST.key) || DATA.pick || DATA.lists[0].key, keepStep);
}

/** CAT-124 C2: each list is a card of its own reference store; the store's name (store_name; null = the built-in list, nothing shown) is a visible line inside the tile, so keyboard and touch users read it too. */
function storeLine(item) {
  return item.store_name ? '<span class="sub" data-testid="pl-store-' + esc(item.key) + '">' + esc(item.store_name) + '</span>' : '';
}
/** One list's tile: its name, its size, and (CAT-124) the reference store it comes from, written under the name. */
function listPill(item) {
  return (
    '<button data-cbsid="PLB001-B02" class="pill ' + (item.key === LIST.key ? 'on' : '') + (item.store_name ? ' has-sub' : '') + '" data-testid="pl-list-' + esc(item.key) + '"' +
    ' onclick="pickList(\'' + escJs(item.key) + '\')">' + esc(item.label) + ' <b>' + item.count + '</b>' + storeLine(item) + '</button>'
  );
}
/** open one list: reset the filters and the ticks, unless the same list is kept */
function pickList(k, keep) {
  LIST =
    DATA.lists.filter(function (item) {
      return item.key === k;
    })[0] || DATA.lists[0];
  BUILT = null; /* a different list has different shelves and units — those controls must be rebuilt */
  if (!keep) {
    PICKED = {};
    LANGS = [];
    OFFUNITS = {};
    OWNERSHIP = '';
  }
  paint();
}

/**
 * ⚠️⚠️ NAME AND UNIT, EXACTLY — never a bare-name fallback ([found 2026-09-27, by adding bulk rows]).
 * Matching on the name alone looked harmless while every product had one unit. The moment veg@3 added
 * "Tomato · box" beside "Tomato · kg", a shop selling tomatoes by the kilo had the BOX row greyed out as
 * already-sold — and the box row is precisely what a wholesale buyer came for. (Athi, on the bulk units:
 * *"if it is b2b, those only would help"*.) A looser match does not save a mistake; it hides a product.
 */
function have(r) {
  return !!DATA._have[keyOf(r)];
}
/**
 * ⭐⭐ WHOSE PRICE. A row this shop already sells shows THE SHOP'S price, because that is the true one and
 * because this page will never change it — adopting SKIPS what the shop has, it does not overwrite.
 * (Athi: *"as per the stores catalogue, not from here, because we don't update the price."*)
 */
/* ⚠️ THE STARTER TABLES ARE PRICED IN RUPEES (the lists are Chennai's) and carry no currency of their own. A suggestion is shown only on a
   shop of the table's own money; any other shop gets a blank — a rupee figure under "AED" is a wrong price, not a hint. The local-name
   languages (Tamil, Hindi…) belong to the same table: no list exists for another country, so that control is hidden there. */
var TABLE_CURRENCY = 'INR';
function tableFits() {
  return !DATA || DATA.currency === TABLE_CURRENCY; /* CTRY-72: a shop with no money (no country) gets no rupee suggestion either - it is told why (paintNoMoney) */
}
/** CTRY-72: a shop with no stated money sees the api's one sentence (money_why.why) and the way to fix it, where the prices would be. */
function paintNoMoney() {
  var box = document.getElementById('nomoney');
  if (!box) return;
  var show = !!DATA && !DATA.currency;
  box.hidden = !show;
  if (!show) return;
  var moneyWords = (DATA.money_why && DATA.money_why.why) || ''; /* an api older than money_why says nothing but the link */
  box.innerHTML = esc(moneyWords) + ' <a href="/settings.html#/country" data-testid="pl-country-link">Country setup</a>';
}
function suggestedOf(row) {
  return tableFits() ? row.price : null;
}
function priceOf(r) {
  if (!have(r)) return { n: suggestedOf(r), whose: tableFits() ? 'suggested' : '' };
  var m = DATA._mine[keyOf(r)];
  return { n: m && m.price != null ? m.price : null, whose: 'yours' };
}
/** ⭐ the units this list actually uses, counted — asked of the ROWS, never the declared list */
function unitCounts() {
  var out = {};
  (LIST.rows || []).forEach(function (item) {
    out[item.unit] = (out[item.unit] || 0) + 1;
  });
  return out;
}
/** does the search text appear in the row's name, its shelf or any of its names in another language? (no text = every row) */
function rowMatchesWords(item, words) {
  if (!words) return true;
  if (item.name.toLowerCase().indexOf(words) >= 0) return true;
  if ((item.category || '').toLowerCase().indexOf(words) >= 0) return true;
  var names = item.names || {};
  for (var language in names) if (names[language].join(' ').toLowerCase().indexOf(words) >= 0) return true;
  return false;
}
/** the rows the filters let through: the shelf, mine or new, no unit the offer hides, then the search words */
function shown() {
  var words = ((document.getElementById('q') || {}).value || '').trim().toLowerCase();
  var category = (document.getElementById('cat') || {}).value || '';
  return (LIST.rows || []).filter(function (item) {
    if (category && item.category !== category) return false;
    if (OWNERSHIP === 'mine' && !have(item)) return false;
    if (OWNERSHIP === 'new' && have(item)) return false;
    if (OFFUNITS[item.unit]) return false;
    return rowMatchesWords(item, words);
  });
}
function localOf(r) {
  var n = tableFits() ? r.names || {} : {},
    out = [];
  (LANGS.length ? LANGS : Object.keys(n)).forEach(function (item) {
    (n[item] || []).forEach(function (entry) {
      if (out.indexOf(entry) < 0) out.push(entry);
    });
  });
  return out.join(', ');
}
function nPicked() {
  return Object.keys(PICKED).length;
}
