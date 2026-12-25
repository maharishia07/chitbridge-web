/* app/product-lab-page-views.js — Product Lab: the two steps (choose, then price and shelf), the controls and the adopt call: the page's own code, second half.
 * ID        PLB001
 * OWNER     cb-catalogue
 * RISK      plain
 * OWNS      the two steps' drawing (choose, review, footer), the controls (pick, shelf, units, languages) and adopt; it ends by calling load() once all of the page's code is in
 * CALLED BY product-lab.html (<script src>, right after app/product-lab-page.js, which holds the state, the readers and the filters)
 * FLOW      page loads → app/product-lab-page.js → this file → load() reads the lists and paints step 1
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/product-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
/* ───────────────────────────── the two steps ───────────────────────────── */

/**
 * ⚠️⚠️⚠️ THE CONTROLS ARE BUILT ONCE, THE ROWS REPAINT — and the first cut of this page got it wrong in
 * exactly the way till.html's expense sheet did the same morning. paint() rebuilt the whole stage, so the
 * <select> reset itself the moment it was used, and every keystroke in the search box destroyed the box
 * being typed into. pendPrice() in till.html says it plainly: *"NOT a full paint — that would rebuild the
 * box the operator is typing in and lose the caret. Only the things that depend on the pending state are
 * touched."* Twice in one day is a pattern, not an accident.
 *
 * So BUILT remembers what the stage was built FOR. A different list or a different step rebuilds it; a
 * filter, a search, a tick only repaints the rows, the pill states and the footer.
 */
var BUILT = null;
/** draw the step the page is on: its list, its pills and its footer */
function paint() {
  var want = STEP + ':' + (LIST && LIST.key);
  if (STEP === 2) {
    paintReview();
    BUILT = want;
    paintSteps();
    return;
  }
  if (BUILT !== want) {
    buildChoose();
    BUILT = want;
  }
  paintRows();
  paintPills();
  paintFoot();
  paintSteps();
}
/** ⭐ the state of the filter pills, without touching the boxes beside them */
function paintPills() {
  var each = function (sel, on) {
    Array.prototype.forEach.call(document.querySelectorAll(sel), on);
  };
  each('#lists .pill', function (node) {
    node.classList.toggle('on', node.getAttribute('data-testid') === 'pl-list-' + LIST.key);
  });
  each('#langs .pill', function (node) {
    node.classList.toggle('on', LANGS.indexOf((node.getAttribute('data-testid') || '').replace('pl-lang-', '')) >= 0);
  });
  each('#own .pill', function (node) {
    node.classList.toggle('on', (node.getAttribute('data-own') || '') === OWNERSHIP);
  });
  each('#units .pill', function (node) {
    node.classList.toggle('on', !OFFUNITS[node.getAttribute('data-unit')]);
  });
}
function goStep(n) {
  if (n === 2 && !nPicked()) return;
  STEP = n;
  showSay('');
  paint();
}

/** the language pills: which local names to carry, or the note that this list has none */
function langPillsHTML() {
  return (
    (!tableFits()
      ? ''
      : LIST.languages.length
        ? '<span class="note">Also carry the local name:</span> ' +
          LIST.languages
            .map(function (item) {
              return (
                '<button data-cbsid="PLB001-B03" class="pill ' +
                (LANGS.indexOf(item) >= 0 ? 'on' : '') +
                '" data-testid="pl-lang-' +
                esc(item) +
                '" onclick="toggleLang(\'' +
                escJs(item) +
                '\')">' +
                esc((DATA.language_names || {})[item] || item) +
                '</button>'
              );
            })
            .join('')
        : '<span class="note">No local names on this list yet.</span>')
  );
}
/** the three-state pills: everything, what I already have, what I do not have yet */
function ownPillsHTML() {
  return (
    ['', 'mine', 'new']
      .map(function (item, index) {
        return (
          '<button data-cbsid="PLB001-B06" class="pill ' +
          (OWNERSHIP === item ? 'on' : '') +
          '" data-own="' +
          item +
          '"' +
          (item ? ' data-testid="pl-own-' + item + '"' : '') +
          ' onclick="setOwn(\'' +
          escJs(item) +
          '\')">' +
          ['Everything', '✓ In my catalogue', 'Not yet'][index] +
          '</button>'
        );
      })
      .join('')
  );
}
/** the unit pills with their counts: one row per unit is what makes a list long */
function unitPillsHTML(units, counts) {
  return (
    (units.length < 2
      ? ''
      : '<span class="note">Sold by:</span> ' +
        units
          .map(function (item) {
            return (
              '<button data-cbsid="PLB001-B07" class="pill ' +
              (OFFUNITS[item] ? '' : 'on') +
              '" data-unit="' +
              esc(item) +
              '"' +
              ' data-testid="pl-unit-' +
              esc(item) +
              '" onclick="toggleUnit(\'' +
              escJs(item) +
              '\')">' +
              esc(item) +
              ' <b>' +
              counts[item] +
              '</b></button>'
            );
          })
          .join(''))
  );
}
/** step 1: the list pills, language pills, search, shelf and ownership filters, unit pills and the table */
function buildChoose() {
  var counts = unitCounts(),
    units = Object.keys(counts).sort(function (first, second) {
      return counts[second] - counts[first];
    });
  document.getElementById('stage').innerHTML =
    '<div class="row" id="lists" data-testid="pl-lists">' +
    DATA.lists.map(listPill).join('') +
    '</div>' +
    '<div class="row" id="langs" data-testid="pl-langs">' +
    langPillsHTML() +
    '</div>' +
    '<div class="row">' +
    '<input data-cbsid="PLB001-I01" type="search" id="q" placeholder="Search a product…" oninput="paint()" data-testid="pl-search">' +
    shelfSelect() +
    ui.action('command', { mount: 'PLB001-U01', label: 'Tick all shown', verb: 'TICK', effect: 'none', surface: 'pill', size: 'compact', testid: 'pl-all', onPress: function () { pickAll(true); } }) +
    '<button data-cbsid="PLB001-B05" class="pill" onclick="pickAll(false)">Clear</button>' +
    '</div>' +
    /* ⭐ three states, because "show me only what I do NOT have" is the question somebody adding products has */
    '<div class="row" id="own" data-testid="pl-own">' +
    ownPillsHTML() +
    '</div>' +
    /* ⭐ one row per unit is what makes a list long, so the unit is the sharpest way to shorten one */
    '<div class="row" id="units" data-testid="pl-units">' +
    unitPillsHTML(units, counts) +
    '</div>' +
    '<div id="tablewrap"></div>' +
    '<p class="note">Choosing does not set a price or put anything on the shelf — that is the next step.</p>';
}

/** one unit of a product: its tick, the unit word, the GST unit code (when the engine holds one), the price and whose it is */
function unitLine(product, entry) {
  var row = { name: product.name, unit: entry.unit, price: entry.price },
    youSell = have(row),
    priced = priceOf(row);
  return (
    '<div class="ul ' +
    (youSell ? 'got' : '') +
    '" data-testid="pl-unit-line"><input data-cbsid="PLB001-I02" type="checkbox" data-testid="pl-unit-tick" ' +
    (PICKED[keyOf(row)] ? 'checked' : '') +
    (youSell ? ' disabled' : '') +
    ' data-name="' +
    esc(product.name) +
    '" data-unit="' +
    esc(entry.unit) +
    '" aria-label="' +
    esc(product.name + ' by ' + entry.unit) +
    '" onchange="pick(this.checked, this.dataset.name, this.dataset.unit)"> <b>' +
    esc(entry.unit) +
    '</b>' +
    (entry.uqc ? ' <span class="uqc" data-testid="pl-uqc" title="GST unit code">' + esc(entry.uqc) + '</span>' : '') +
    ' <span class="num">' +
    (DATA.currency ? fmtMoneyWhole(priced.n, DATA.currency, '—') : '—') +
    '</span>' +
    (priced.whose ? ' <span class="whose">' + (priced.whose === 'yours' ? 'yours' : 'suggested') + '</span>' : '') +
    (youSell ? ' <span class="note">· you sell this</span>' : '') +
    '</div>'
  );
}
/**
 * ⭐ ONE ROW PER PRODUCT, ITS UNITS AS CHOICES (CAT-218). The list still holds one row per name AND unit — that is what a tick and an
 * adoption are keyed on — but the page shows "Tomato · kg · box" as ONE product, each unit its own tick with its own price.
 * ⚠️ DATA ATTRIBUTES, NOT STRINGS IN THE HANDLER (found 2026-09-27: JSON.stringify's double quotes ended the attribute early and every
 * tick threw). esc() is built for attribute values, so the identity goes THERE.
 */
function paintRows() {
  var products = CBProductLabRows.groupRows(shown()),
    out = [],
    lastCat = null;
  products.forEach(function (product) {
    if (product.category !== lastCat) {
      lastCat = product.category;
      out.push('<tr class="catrow"><td colspan="4">' + esc(product.category || 'Everything else') + '</td></tr>');
    }
    var allHad = product.units.every(function (entry) {
      return have({ name: product.name, unit: entry.unit });
    });
    out.push(
      '<tr class="' +
        (allHad ? 'has' : '') +
        '"><td>' +
        esc(product.name) +
        '</td><td class="loc">' +
        esc(localOf(product)) +
        '</td><td>' +
        product.units
          .map(function (entry) {
            return unitLine(product, entry);
          })
          .join('') +
        '</td><td class="loc">' +
        esc(product.category || '') +
        '</td></tr>'
    );
  });
  document.getElementById('tablewrap').innerHTML = products.length
    ? '<table data-testid="pl-table"><thead><tr><th>Product</th><th>Local name</th><th>Sold by · price</th><th>Shelf</th></tr></thead><tbody>' +
      out.join('') +
      '</tbody></table>'
    : '<p class="note">Nothing matches that.</p>';
}

/** the two shelf choices: not yet, or sell them now */
function shelfPillsHTML() {
  return (
    [
      ['unavailable', 'Not yet — set tax and offers first'],
      ['available', 'Yes, sell them now']
    ]
      .map(function (item) {
        return (
          '<button data-cbsid="PLB001-B08" class="pill ' +
          (SHELF === item[0] ? 'on' : '') +
          '" data-testid="pl-shelf-' +
          item[0] +
          '"' +
          ' onclick="setShelf(\'' +
          escJs(item[0]) +
          '\')">' +
          item[1] +
          '</button>'
        );
      })
      .join('')
  );
}
/** one row of the review table: the product, its unit and unit code, the price box, the shelf and the remove button */
function reviewRowHTML(key) {
  var picked = PICKED[key];
  return (
    '<tr><td>' +
    esc(picked.name) +
    '</td><td>' +
    esc(picked.unit) +
    (CBProductLabRows.uqcOf(picked.unit) ? ' <span class="uqc" data-testid="pl-review-uqc" title="GST unit code">' + esc(CBProductLabRows.uqcOf(picked.unit)) + '</span>' : '') +
    '</td>' +
    '<td class="num"><input data-cbsid="PLB001-I03" type="number" min="0" step="0.01" value="' +
    (picked.price == null ? '' : picked.price) +
    '" data-testid="pl-price-' +
    esc(picked.name) +
    '"' +
    ' data-name="' +
    esc(picked.name) +
    '" data-unit="' +
    esc(picked.unit) +
    '"' +
    ' oninput="setPrice(this.dataset.name, this.dataset.unit, this.value)"></td>' +
    '<td class="loc">' +
    esc(picked.category || '') +
    '</td>' +
    '<td><button data-cbsid="PLB001-B09" class="pill" data-name="' +
    esc(picked.name) +
    '" data-unit="' +
    esc(picked.unit) +
    '"' +
    ' onclick="drop(this.dataset.name, this.dataset.unit)">remove</button></td></tr>'
  );
}
/**
 * ⭐⭐⭐ STEP 2 — THE CONSCIOUS DECISION. Only what was ticked, each with its price to amend, and one
 * choice about whether any of it goes on the shelf today. Athi: *"then update price and make it available
 * like the flow of cart, so it is a conscious decision, otherwise it just getting added."*
 */
function paintReview() {
  var keys = Object.keys(PICKED);
  document.getElementById('stage').innerHTML =
    '<div class="card"><h3>' +
    keys.length +
    ' product' +
    (keys.length === 1 ? '' : 's') +
    ' from ' +
    esc(LIST.label) +
    '</h3>' +
    '<div class="note">Set what you will charge. These are suggestions — nothing is on your shelf yet.</div></div>' +
    '<div class="card"><h3>Sell them straight away?</h3>' +
    '<div class="note" style="margin-bottom:8px">Adding to the catalogue is the first step. Tax, offers ' +
    'and combos are set afterwards — so by default these go in <b>off the shelf</b>, and you switch each ' +
    'on at the counter when it is ready to sell.</div>' +
    '<div class="row" style="margin:0" data-testid="pl-shelf">' +
    shelfPillsHTML() +
    '</div></div>' +
    '<table data-testid="pl-review"><thead><tr><th>Product</th><th>Unit</th>' +
    '<th class="num">Your price</th><th>Shelf</th><th></th></tr></thead><tbody>' +
    keys.map(reviewRowHTML).join('') +
    '</tbody></table>';
  paintFoot();
}

/** the footer on step 1: how many are ticked, why Next is off, and Next */
function chooseFootHTML(count) {
  return (
    '<span class="note" id="count">' +
    (count ? count + ' product' + (count === 1 ? '' : 's') + ' chosen' : 'Tick what this shop sells. Add more later.') +
    '</span>' +
    '<span class="why" id="nextwhy" data-testid="pl-next-why" role="status">' +
    esc(CBProductLabRows.nextWhy(count)) +
    '</span>' +
    '<button data-cbsid="PLB001-B10" class="go" id="next" data-testid="pl-next" onclick="toReview()" aria-describedby="nextwhy"' +
    (count ? '' : ' disabled title="' + esc(CBProductLabRows.nextWhy(count)) + '"') +
    '>' +
    (count ? 'Next — price ' + count + ' product' + (count === 1 ? '' : 's') : 'Next') +
    '</button>'
  );
}
/** the footer on step 2: Back, how many go on or off the shelf, and Add to my catalogue */
function reviewFootHTML(count) {
  return (
    '<button data-cbsid="PLB001-B11" class="back" data-testid="pl-back" onclick="toChoose()">← Back to the list</button>' +
    '<span class="note" id="count">' +
    count +
    ' product' +
    (count === 1 ? '' : 's') +
    ' · ' +
    (SHELF === 'available' ? 'on sale immediately' : 'off the shelf until you switch them on') +
    '</span>' +
    '<button data-cbsid="PLB001-B12" class="go" id="adopt" data-testid="pl-adopt" onclick="adopt()"' +
    (count && !BUSY ? '' : ' disabled') +
    '>' +
    (BUSY ? 'Adding…' : 'Add ' + count + ' to my catalogue') +
    '</button>'
  );
}
/** the footer for the current step */
function paintFoot() {
  var count = nPicked();
  document.getElementById('foot').innerHTML = STEP === 1 ? chooseFootHTML(count) : reviewFootHTML(count);
}

/* ───────────────────────────── the controls ───────────────────────────── */

function toReview() {
  if (!nPicked()) return;
  STEP = 2;
  showSay('');
  paint();
}
function toChoose() {
  STEP = 1;
  paint();
}
function setShelf(v) {
  SHELF = v;
  paint();
}
function setOwn(v) {
  OWNERSHIP = v;
  paint();
}
function toggleLang(l) {
  var i = LANGS.indexOf(l);
  if (i < 0) LANGS.push(l);
  else LANGS.splice(i, 1);
  paint();
}
/** ⚠️ turning a unit off also UNTICKS its rows — adopting what you cannot see is the worst outcome here */
function toggleUnit(u) {
  if (OFFUNITS[u]) delete OFFUNITS[u];
  else {
    OFFUNITS[u] = 1;
    Object.keys(PICKED).forEach(function (item) {
      if (PICKED[item].unit === u) delete PICKED[item];
    });
  }
  paint();
}
/** tick or untick one product-unit, remembering its suggested price and shelf */
function pick(on, name, unit) {
  var k = name + KEY_SEPARATOR + unit;
  if (on) {
    /* ⭐ the ROW is the source of the price and shelf — not the handler, which now carries only identity */
    var row =
      (LIST.rows || []).filter(function (item) {
        return item.name === name && item.unit === unit;
      })[0] || {};
    PICKED[k] = { name: name, unit: unit, price: suggestedOf(row), category: row.category || null };
  } else delete PICKED[k];
  paintFoot();
  paintSteps();
}
/** the shelf filter (CMP056): a name from the data is shown as written, the one fixed word goes through the catalogue */
function shelfSelect() {
  var shelves = [{ value: '', label: 'Every shelf', words: true }].concat(LIST.categories);
  return ui.select({ mount: 'PLB001-U02', id: 'cat', label: 'Shelf', bare: true, testid: 'pl-cat', options: shelves, onChange: function () { paint(); } });
}
function pickAll(on) {
  shown().forEach(function (item) {
    if (have(item)) return;
    var k = keyOf(item);
    if (on) PICKED[k] = { name: item.name, unit: item.unit, price: suggestedOf(item), category: item.category || null };
    else delete PICKED[k];
  });
  paint();
}
/** ⚠️ a blank is not zero — it means "leave the suggestion", and the server falls back the same way */
function setPrice(name, unit, v) {
  var k = name + KEY_SEPARATOR + unit;
  if (!PICKED[k]) return;
  var s = String(v == null ? '' : v).trim();
  var n = Number(s);
  PICKED[k].price = s === '' || !isFinite(n) || n < 0 ? null : n;
}
function drop(name, unit) {
  delete PICKED[name + KEY_SEPARATOR + unit];
  if (!nPicked()) STEP = 1;
  BUILT = null;
  paint();
}

/** send the ticked products to the catalogue, then re-read the lists and say the answer */
async function adopt() {
  var keys = Object.keys(PICKED);
  if (!keys.length || BUSY) return;
  BUSY = true;
  paintFoot();
  showSay('');
  var names = keys.map(function (item) {
    var entry = PICKED[item];
    return entry.price == null ? { name: entry.name, unit: entry.unit } : { name: entry.name, unit: entry.unit, price: entry.price };
  });
  var answer = null;
  try {
    var res = await fetch(API + '/api/products/lists/adopt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
      body: JSON.stringify({ list: LIST.key, names: names, languages: LANGS, status: SHELF })
    });
    answer = await res.json();
    if (!res.ok) {
      showSay((answer && answer.message) || 'That could not be added.', true);
      BUSY = false;
      paintFoot();
      return;
    }
  } catch (e) {
    showSay('Could not reach ChitBridge. Nothing was added. ' + e.message, true);
    BUSY = false;
    paintFoot();
    return;
  }

  BUSY = false;
  PICKED = {};
  STEP = 1;
  var said = (answer.message || 'Added.') + (SHELF === 'unavailable' ? ' They are off the shelf — set tax and any offers, then switch each on at the counter.' : '');
  /* ⚠️ RE-READ rather than assume: the next adoption must grey out what this one just added, and the
     message is said AFTER the reload because the reload repaints over it. */
  await load(true);
  showSay(said);
}

load();
