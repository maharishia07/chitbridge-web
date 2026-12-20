/* screen-gallery-page.js — THE SCREEN LIBRARY PAGE'S OWN CODE: every entry of every screen registry drawn on one page.
 * ID        SGP001
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      the gallery drawing of each registry entry
 * CALLED BY screen-gallery.html (<script src>, the page's last script, after screen.js)
 * FLOW      registries → one drawing per entry → checked by the spec
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/screen-library
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
(function () {
  var screens = window.CBScreen;
  if (!screens) {
    document.body.insertAdjacentHTML('afterbegin', '<p style="color:var(--warn);padding:16px">The screen library did not load.</p>');
    return;
  }
  var node = document.createElement('style');
  node.textContent = screens.CSS;
  document.head.appendChild(node);
  var themeStyle = document.createElement('style');
  document.head.appendChild(themeStyle);
  var state = { theme: 'lightCream', photos: false, preset: 'counterClassic' };
  try {
    state.theme = localStorage.getItem('cb_gal_theme') || state.theme;
  } catch (failure) {
    if (window.cbQuiet) window.cbQuiet('gallery:theme-read', failure); /* a browser that refuses localStorage keeps the theme for this visit only */
  }

  /* the gallery is not a shop: the neutral sample menu, prices as plain numbers (no currency sign is told here) */
  var ITEMS = CBSample.neutral.menu.map(function (item) {
    return { name: item.name, price: bareAmount(item.price), unit: item.unit, group: item.group };
  });
  var GROUPS = [
    { id: 'm', name: 'Morning', from: '06:00', to: '11:30', total: 10, available: 7, on: true },
    { id: 'a', name: 'Afternoon', from: '11:30', to: '15:30', total: 10, available: 10, on: false },
    { id: 'e', name: 'Evening', from: '15:30', to: '19:00', total: 10, available: 9, on: false },
    { id: 'n', name: 'Night', from: '19:00', to: '23:00', total: 10, available: 10, on: true }
  ];
  var noop = function () {
    return '';
  };
  var ATTRS = { group: noop, open: noop, item: noop, all: noop, none: noop, back: noop, close: noop };

  /** paints the chosen theme's colours and remembers the choice in this browser (a refusing browser keeps it for the visit) */
  function applyTheme() {
    themeStyle.textContent = screens.themeCss(state.theme, ':root');
    document.documentElement.style.colorScheme = screens.THEMES[state.theme].dark ? 'dark' : 'light';
    try {
      localStorage.setItem('cb_gal_theme', state.theme);
    } catch (failure) {
      if (window.cbQuiet) window.cbQuiet('gallery:theme-write', failure);
    }
  }
  /** the props one key tile is drawn with: name, price, the group's colour, the photo switch and the hotkey (extra wins) */
  function tileProps(item, index, extra) {
    return Object.assign(
      {
        name: item.name,
        price: item.price,
        unit: item.unit,
        colour: screens.groupColour(item.group),
        showPhoto: state.photos,
        hotkey: index + 1,
        attrs: 'type="button"',
        hideAttrs: '',
        restoreAttrs: 'type="button"'
      },
      extra || {}
    );
  }
  /** the theme select's options, the photos box, and the theme swatches */
  function paintThemes() {
    document.getElementById('g_theme').innerHTML = Object.keys(screens.THEMES)
      .map(function (item) {
        return '<option value="' + item + '"' + (item === state.theme ? ' selected' : '') + '>' + esc(screens.THEMES[item].label) + '</option>';
      })
      .join('');
    document.getElementById('g_photos').checked = state.photos;

    document.getElementById('themes').innerHTML = Object.keys(screens.THEMES)
      .map(function (item) {
        var colours = screens.THEMES[item].vars;
        return (
          '<div data-cbsid="OWN008-B01" class="theme" role="button" tabindex="0" data-testid="gal-theme-' +
          item +
          '" aria-pressed="' +
          (item === state.theme) +
          '" data-gal-theme="' + item + '" onclick="galSet(\'theme\', this.dataset.galTheme)">' +
          '<div class="sw">' +
          ['--paper', '--card', '--ink', '--ok', '--warn', '--accent']
            .map(function (entry) {
              return '<i style="background:' + colours[entry] + '" title="' + entry + ' ' + colours[entry] + '"></i>';
            })
            .join('') +
          '</div>' +
          '<div class="nm"><b>' +
          esc(screens.THEMES[item].label) +
          '</b><small>' +
          (screens.THEMES[item].dark ? 'dark' : 'light') +
          '</small></div></div>'
        );
      })
      .join('');
  }
  /** the preset buttons, each naming its layout, tile, picker and theme */
  function paintPresets() {
    document.getElementById('presets').innerHTML = Object.keys(screens.PRESETS)
      .map(function (item) {
        var preset = screens.PRESETS[item];
        return (
          '<button data-cbsid="OWN008-B02" class="preset" data-testid="gal-preset-' +
          item +
          '" aria-pressed="' +
          (item === state.preset) +
          '" data-gal-preset="' + item + '" onclick="galPreset(this.dataset.galPreset)"><b>' +
          esc(preset.label) +
          '</b><small>' +
          esc(preset.note) +
          ' · ' +
          esc(screens.LAYOUTS[preset.layout].label) +
          ' · ' +
          esc(screens.TILES[preset.tile].label) +
          ' · ' +
          esc(screens.PICKERS[preset.picker].label) +
          ' · ' +
          esc(screens.THEMES[preset.theme].label) +
          '</small></button>'
        );
      })
      .join('');
  }
  /** the live preview grid of the chosen preset, then every tile style in its three states */
  function paintTiles() {
    var config = screens.resolve({ preset: state.preset });
    var perRow = Math.min(config.keysPerRow || 6, 6);
    document.getElementById('preview').innerHTML =
      '<div class="sk-grid" style="--sk-per-row:' +
      perRow +
      '">' +
      ITEMS.map(function (item, index) {
        return screens.tile(config.tile, tileProps(item, index, { showPhoto: config.photos || state.photos, qty: index === 0 ? 2 : 0, soldOut: index === 4 }));
      }).join('') +
      '</div>';

    document.getElementById('tiles').innerHTML = Object.keys(screens.TILES)
      .map(function (item) {
        var plain = ITEMS[0],
          counted = ITEMS[2],
          soldOut = ITEMS[4];
        return (
          '<div class="row" data-testid="gal-tile-' +
          item +
          '"><b>' +
          esc(screens.TILES[item].label) +
          '</b><div class="states">' +
          screens.tile(item, tileProps(plain, 0)) +
          screens.tile(item, tileProps(counted, 1, { qty: 3 })) +
          screens.tile(item, tileProps(soldOut, 2, { soldOut: true })) +
          '</div></div>'
        );
      })
      .join('');
  }
  /** the group chips in each group's colour, and every picker style (the ones that open to items also drawn open on Morning) */
  function paintGroupsAndPickers() {
    document.getElementById('groups').innerHTML = GROUPS.concat([{ name: 'Specials' }])
      .map(function (item) {
        var colour = screens.groupColour(item.name);
        return (
          '<span class="gchip" style="background:' + colour.tint + ';color:' + colour.ink + ';border-inline-start:6px solid ' + colour.bar + '">' + esc(item.name) + '</span>'
        );
      })
      .join('');

    document.getElementById('pickers').innerHTML = Object.keys(screens.PICKERS)
      .map(function (item) {
        var html = screens.picker(item, { groups: GROUPS, attrs: ATTRS });
        if (!screens.PICKERS[item].inline)
          html +=
            '<div style="margin-top:8px">' +
            screens.picker(item, {
              groups: GROUPS,
              attrs: ATTRS,
              openId: 'm',
              items: ITEMS.filter(function (entry) {
                return entry.group === 'Morning';
              }).map(function (entry, index) {
                return { id: 'i' + index, name: entry.name, on: index !== 2 };
              })
            }) +
            '</div>';
        return (
          '<figure data-testid="gal-picker-' +
          item +
          '"><figcaption>' +
          esc(screens.PICKERS[item].label) +
          (screens.PICKERS[item].inline ? ' · always on screen' : ' · groups, then items') +
          '</figcaption>' +
          html +
          '</figure>'
        );
      })
      .join('');
  }
  /** the layout matrix: which part sits where in each layout, and its keys per row */
  function paintMatrix() {
    var layouts = Object.keys(screens.LAYOUTS);
    document.getElementById('matrix').innerHTML =
      '<thead><tr><th>Part</th>' +
      layouts
        .map(function (item) {
          return '<th data-testid="gal-layout-' + item + '">' + esc(screens.LAYOUTS[item].label) + '</th>';
        })
        .join('') +
      '</tr></thead><tbody>' +
      screens.SLOTS.map(function (item) {
        return (
          '<tr><td>' +
          esc(item) +
          '</td>' +
          layouts
            .map(function (layout) {
              var place = screens.LAYOUTS[layout].slots[item];
              return '<td class="' + place + '">' + esc(place) + '</td>';
            })
            .join('') +
          '</tr>'
        );
      }).join('') +
      '<tr><td>keys per row</td>' +
      layouts
        .map(function (item) {
          return '<td>' + (screens.LAYOUTS[item].keysPerRow || 'auto') + '</td>';
        })
        .join('') +
      '</tr></tbody>';
  }
  /** draws the whole gallery: themes, presets, tiles, groups, pickers and the matrix */
  function paint() {
    paintThemes();
    paintPresets();
    paintTiles();
    paintGroupsAndPickers();
    paintMatrix();
  }
  window.galSet = function (key, value) {
    state[key] = value;
    applyTheme();
    paint();
  };
  window.galPreset = function (key) {
    state.preset = key;
    state.theme = screens.PRESETS[key].theme;
    applyTheme();
    paint();
  };
  document.getElementById('g_theme').addEventListener('change', function (event) {
    galSet('theme', event.target.value);
  });
  document.getElementById('g_photos').addEventListener('change', function (event) {
    state.photos = event.target.checked;
    paint();
  });
  applyTheme();
  paint();
})();
