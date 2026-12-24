/* public/app/shop-time.js — CBShopTime: the one way a screen writes a day, a moment or a length of time, in the shop's tag and zone
 * ID        LIB001
 * OWNER     cb-ux-locale
 * OWNS      THE ONE WAY a screen writes a day or a moment: the person's UI language (English until a language choice exists), the shop country's
 *           order and Latin digits (AU 21/11/2026, AE 21/11/2026, IN 21/11/2026), and the SHOP's own zone (an IANA name, window.CB_SHOP_TZ <- /me
 *           entity.timezone), never the browser's. Also the shop's ISO day (today) and the ISO parts of a moment. A LENGTH OF TIME in whole
 *           minutes: written (lengthText, '17 h 33 min') and read from two boxes (lengthOf).
 * FLOW      engine/locale.js (CBLocale, adopted, read only) -> this file replaces CBLocale.date / .datetime / .time with the shop's tag + zone ->
 *           every CBLocale.date caller and CBShopTime.* caller gets the same answer. e2e/guard-static.cjs fails on any toLocale*String /
 *           Intl.DateTimeFormat date call outside this file, engine/ and vendor/ (AE-F-05/10/20, WALK-AE 2026-11-21).
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/locale
 * RISK      stored text never holds a formatted date: store the ISO day (today()) and format at display (dayText / date).
 */
(function (root) {
  'use strict';
  function localeEngine() {
    return root.CBLocale || null;
  }
  /** a failed read is logged (when the page has cbQuiet) and the caller keeps its safe answer: a date is never blanked by a logging problem */
  function quiet(what, failure) {
    if (typeof root.cbQuiet === 'function') root.cbQuiet('shop-time: ' + what, failure);
  }
  /** a sentence or a unit in the person's language, when the page has words */
  function spoken(text) { return typeof root.tx === 'function' ? root.tx(text) : text; }
  /** is this a zone Intl knows (an unknown one must never blank a date) */
  function zoneOk(zone) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: zone });
      return true;
    } catch (failure) {
      quiet('a zone name Intl does not know: ' + zone, failure);
      return false;
    }
  }
  /** the SHOP's zone: the entity's own, else the person's (CBLocale), else '' (the browser's) */
  function zone() {
    var shopZone = root.CB_SHOP_TZ ? String(root.CB_SHOP_TZ) : '';
    if (shopZone && zoneOk(shopZone)) return shopZone;
    try {
      var person = localeEngine() && localeEngine().timezone ? localeEngine().timezone() : '';
      if (person && zoneOk(person)) return person;
    } catch (failure) {
      quiet('the person zone could not be read, the browser zone is used', failure);
    }
    return '';
  }
  /** an English tag with the country's region and any explicit nu/ca/hc choice kept: "ar-AE-u-nu-latn" becomes "en-AE-u-nu-latn" */
  function englishTagOf(base) {
    var parts = base.split('-u-'),
      region = /^[A-Za-z]{2,3}(?:-[A-Za-z]{4})?-([A-Z]{2})(?:-|$)/.exec(parts[0]);
    return 'en' + (region ? '-' + region[1] : '') + (parts[1] ? '-u-' + parts[1] : '');
  }
  /** W-36 · the packs' own locale tags ({ <country code>: <its locale tag> }), fed from the server's pack list (usePacks): a country the adopted engine has no region row for still writes its dates in its pack's order, never the browser's (en-US) */
  var PACK_TAGS = {},
    packsLoading = null;
  function packTagOf(country) {
    return PACK_TAGS[String(country || '').toUpperCase()] || '';
  }
  /** the shop's country the pack tag is read for ('' until /me has landed) */
  function shopCountryNow() {
    return root.CBAvatar && root.CBAvatar.booksCountry ? root.CBAvatar.booksCountry() || '' : '';
  }
  /** the pack's own tag when the engine knows no region row for the shop's country; '' otherwise */
  function packTagWhenNoRegion(engine) {
    return engine && engine.regionInfo && !engine.regionInfo() ? packTagOf(shopCountryNow()) : '';
  }
  /** is the person's UI language English (the default until a language choice exists)? */
  function uiLanguageIsEnglish(engine) {
    var lang = (engine && engine.lang && engine.lang()) || 'en';
    return String(lang).split('-')[0] === 'en';
  }
  var TAG_READ = {}, DAY_SAID = {}, DAY_COUNT = 0;
  /** the tag a date is written in: the UI language's words (English) + the country's region for the order, Latin digits; an explicit nu/ca/hc choice stays */
  function tag() {
    var engine = localeEngine(),
      base = 'en';
    try {
      base = (engine && engine.tag && engine.tag()) || 'en';
      base = packTagWhenNoRegion(engine) || base; /* the engine knows no region for this country: the pack's tag, from pack data */
      if (uiLanguageIsEnglish(engine)) base = englishTagOf(base);
      if (!TAG_READ[base]) { new Intl.DateTimeFormat(base); TAG_READ[base] = true; } /* SPD-1223: a tag read once is a tag read (it cost 0.4 ms a call, 2,000 times a statement) */
    } catch (failure) {
      quiet('the format tag was not readable, English is used', failure);
      base = 'en';
    }
    return base;
  }
  function moment(ts) {
    var localeLib = localeEngine();
    if (localeLib && localeLib._d) return localeLib._d(ts);
    if (ts === null || ts === undefined || ts === '') return null;
    var parsed = new Date(ts);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  function withZone(opts) {
    var zoned = {};
    for (var key in opts || {}) if (Object.prototype.hasOwnProperty.call(opts, key)) zoned[key] = opts[key];
    if (!zoned.timeZone) {
      var shopZone = zone();
      if (shopZone) zoned.timeZone = shopZone;
    }
    return zoned;
  }
  /** a moment through one of Date's formatters in the shop's tag and zone; '' when absent or unreadable */
  function through(method, ts, opts) {
    var when = moment(ts);
    if (!when) return '';
    try {
      var out = when[method](tag(), withZone(opts));
      return localeEngine() && localeEngine().ltr ? localeEngine().ltr(out) : out;
    } catch (failure) {
      quiet('a moment could not be written (' + method + ')', failure);
      return '';
    }
  }
  /** the one short day: 02 Dec 2026 (day 2-digit, month word, year) — what date() writes by default and what a format sample shows (W-31) */
  var DAY_SHORT = { day: '2-digit', month: 'short', year: 'numeric' };
  /** W-27 · THE ONE NAME of a time zone a person reads: the common name for the zones people know by city and state (AU), else the zone's city (Asia/Kolkata → Kolkata). The value kept is always the IANA id. */
  var ZONE_NAMES = {
    'Australia/Sydney': 'Sydney (NSW, ACT)',
    'Australia/Melbourne': 'Melbourne (VIC)',
    'Australia/Brisbane': 'Brisbane (QLD)',
    'Australia/Adelaide': 'Adelaide (SA)',
    'Australia/Perth': 'Perth (WA)',
    'Australia/Darwin': 'Darwin (NT)',
    'Australia/Hobart': 'Hobart (TAS)'
  };
  /** a bare day written through the shop's tag, read in UTC (the one writer behind day()) */
  function dayWritten(iso, opts) {
    var m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(iso == null ? '' : iso));
    if (!m) return '';
    var o = Object.assign({ day: 'numeric', month: 'short', year: 'numeric' }, opts || {});
    if (!m[3]) delete o.day;
    o.timeZone = 'UTC';
    return through('toLocaleDateString', Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1, 12), o);
  }
  var node = {
    tag: tag,
    /** W-36 · usePacks(countries) — remembers each pack's locale tag (the server's countries[].locale); a pack with none is left out, never guessed */
    usePacks: function (list) {
      (Array.isArray(list) ? list : []).forEach(function (row) {
        if (row && row.code && row.locale) PACK_TAGS[String(row.code).toUpperCase()] = String(row.locale);
        if (row && row.code && row.locale && localeEngine() && localeEngine().learnRegion) localeEngine().learnRegion(row.code, { format: row.locale, langs: row.languages, cur: row.currency ? [row.currency] : [] }); /* engines v1.114.0: the engine's REGIONS are taught from the same pack list */
      });
    },
    packTag: packTagOf,
    /** loadPacks() → the page's one read of the server's pack list (the existing countries call, api('countrySetup')), kept once, teaching usePacks; false when the page has no api or the read fails (no table comes back) */
    loadPacks: function () {
      if (packsLoading) return packsLoading;
      if (typeof root.api !== 'function') return Promise.resolve(false);
      packsLoading = Promise.resolve()
        .then(function () {
          return root.api('countrySetup');
        })
        .then(function (answer) {
          node.usePacks(answer && answer.countries);
          return Array.isArray(answer && answer.countries); /* a firm seat's cut answer (ACC-449) has no pack list: nothing was taught, so the page is not repainted for it */
        })
        .catch(function (failure) {
          packsLoading = null;
          quiet('the pack list was not read', failure);
          return false;
        });
      return packsLoading;
    },
    /** teachRegions() — engines v1.114.0: REGIONS are the packs'; a page that has not been taught them reads the pack list once (loadPacks), then paints again (the page's bgRenderApp) */
    teachRegions: function () {
      var regions = localeEngine() && localeEngine().REGIONS;
      if (!regions || Object.keys(regions).length) return;
      node.loadPacks().then(function (taught) {
        if (taught && typeof root.bgRenderApp === 'function') root.bgRenderApp();
      });
    },
    zoneNames: ZONE_NAMES,
    zoneName: function (zoneId) {
      return (
        ZONE_NAMES[zoneId] ||
        String(zoneId || '')
          .split('/')
          .pop()
          .replace(/_/g, ' ')
      );
    },
    /** how a country's own locale writes today's day (the register panel's Format row): the same words and options as date(), in the pack's order */
    sampleDay: function (aLocale, ts) {
      return node.sample(englishTagOf(String(aLocale || 'en')), ts === undefined ? new Date() : ts, DAY_SHORT);
    },
    /** the zone this device's clock sits in (M196's reading); '' when it cannot be read */
    deviceZone: function () {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      } catch (failure) {
        quiet('the device zone could not be read', failure);
        return '';
      }
    },
    zone: zone,
    zoneOk: zoneOk,
    date: function (ts, opts) {
      return through('toLocaleDateString', ts, opts || DAY_SHORT);
    },
    datetime: function (ts, opts) {
      return through('toLocaleString', ts, opts || { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    },
    time: function (ts, opts) {
      return through('toLocaleTimeString', ts, opts || { hour: '2-digit', minute: '2-digit' });
    },
    /** a bare calendar day ('YYYY-MM-DD', or a 'YYYY-MM' month) is not a moment: read in UTC so no zone moves it */
    day: function (iso, opts) {
      if (typeof iso !== 'string') return dayWritten(iso, opts);
      var key = iso + '|' + JSON.stringify(opts || null, function (name, value) { return value === undefined ? '~' : value; }) + '|' + tag(), said = DAY_SAID[key]; /* SPD-1223: a day's words kept per shape and tag (2,000 lines write ~365 days), let go at 4,000 */
      if (said !== undefined) return said;
      said = dayWritten(iso, opts);
      if (DAY_COUNT++ >= 4000) { DAY_SAID = {}; DAY_COUNT = 0; }
      DAY_SAID[key] = said;
      return said;
    },
    /** a LENGTH of time from whole minutes: '17 h 33 min' (the number and its unit never part at a line end); a dash when there is no whole number */
    lengthText: function (total) {
      if (!Number.isSafeInteger(total)) return '\u2014';
      var whole = Math.abs(total), hours = Math.floor(whole / 60), rest = whole % 60;
      var pieces = [];
      if (hours) pieces.push(hours + '\u00a0' + spoken('h'));
      if (rest || !hours) pieces.push(rest + '\u00a0' + spoken('min'));
      return (total < 0 ? '\u2212' : '') + pieces.join(' ');
    },
    /** two typed boxes, hours and minutes → { minutes } or { refuse } in words; an empty box is none */
    lengthOf: function (hoursTyped, minutesTyped) {
      var hours = String(hoursTyped == null ? '' : hoursTyped).trim() || '0', rest = String(minutesTyped == null ? '' : minutesTyped).trim() || '0';
      if (!/^\d{1,5}$/.test(hours) || !/^\d{1,2}$/.test(rest) || Number(rest) > 59) return { refuse: spoken('Type whole hours, and minutes from 0 to 59.') };
      var minutes = Number(hours) * 60 + Number(rest);
      return minutes ? { minutes: minutes } : { refuse: spoken('Type how long, in hours and minutes.') };
    },
    /** the month word of 0-11 (UI language), short or long */
    month: function (index, form) {
      return node.day(String(2000) + '-' + ('0' + (index + 1)).slice(-2) + '-15', { month: form === 'long' ? 'long' : 'short', day: undefined, year: undefined });
    },
    /** the shop's ISO day (YYYY-MM-DD) for a moment (default now): the one place a stored day is made */
    today: function (ts) {
      var p = node.parts(ts === undefined ? new Date() : ts);
      return p ? p.day : '';
    },
    /** { day: 'YYYY-MM-DD', year, month, dd, hour (0-23), minute, weekday (short) } of a moment in the shop's zone; null when unreadable */
    parts: function (ts) {
      var when = moment(ts);
      if (!when) return null;
      var options = withZone({ year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
        pieces = {};
      function read() {
        new Intl.DateTimeFormat('en-CA', options).formatToParts(when).forEach(function (piece) {
          pieces[piece.type] = piece.value;
        });
      }
      try {
        read();
      } catch (failure) {
        quiet('the shop zone failed in formatToParts, the browser zone is used', failure);
        delete options.timeZone;
        read();
      }
      return { day: pieces.year + '-' + pieces.month + '-' + pieces.day, year: pieces.year, month: pieces.month, dd: pieces.day, hour: Number(pieces.hour) % 24, minute: Number(pieces.minute), weekday: pieces.weekday };
    },
    /** a SAMPLE of how a given tag writes a moment (the format pickers show each choice in its own tag): never for a real record */
    sample: function (aTag, ts, opts, aZone) {
      try {
        var written = Object.assign({}, opts || {});
        if (aZone) written.timeZone = aZone;
        return new Intl.DateTimeFormat(aTag, written).format(moment(ts) || new Date());
      } catch (failure) {
        quiet('a sample for ' + aTag + ' could not be written', failure);
        return '';
      }
    },
    /** how two zones read the same instant (true when the clocks differ): Settings shows the zone hint only then */
    zonesDiffer: function (zoneA, zoneB) {
      if (!zoneA || !zoneB || zoneA === zoneB) return false;
      try {
        var instant = Date.now();
        return node.sample('en-GB', instant, { dateStyle: 'short', timeStyle: 'short' }, zoneA) !== node.sample('en-GB', instant, { dateStyle: 'short', timeStyle: 'short' }, zoneB);
      } catch (failure) {
        quiet('two zones could not be compared', failure);
        return false;
      }
    }
  };
  root.CBShopTime = node;
  /* the engine's own date methods now answer through this file (one formatter; the adopted engine is read-only here) */
  var engine = localeEngine();
  if (engine) {
    engine.date = node.date;
    engine.datetime = node.datetime;
    engine.time = node.time;
  }
})(typeof window !== 'undefined' ? window : globalThis);
