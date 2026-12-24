/**
 * ui-date-face.js — THE DATE BOX IN THE SHOP'S FORMAT (W-31/W-51, the owner 3 Dec 2026). A native date input draws itself in the BROWSER's order (03-12-2026) while every label says
 * 03 Dec 2026; a box marked data-cbdate becomes a text box that shows the day in the shop's words (the Region setting changes it with every label), with a native date input kept
 * beside it to open the picker. The page keeps its element, id, class, aria-label and onchange; its .value is still the ISO day (YYYY-MM-DD) that the API takes.
 *
 * OWNS       ui.field.dateFace(box) · ui.field.dateFaceAll(scope) · ui.field.dateFromTyped(text) (typed text to an ISO day) · the one observer that faces a date box a page adds later.
 * CALLED BY  every page that loads app/ui-field.js (accounts, app, catalogue, crm, employees, finance, network, settings, shop, tasks), AFTER it; a page marks a box with data-cbdate.
 * FLOW       a date input marked data-cbdate ──▶ dateFace ──▶ a text box showing CBShopTime.day(iso) + a hidden native picker; typed text is read first (ISO, the shop's numeric order, or "3 Dec 2026").
 * CARD       29-qa-test-tooling-ux-locale-and-design-system/locale
 * ID         CMP055-I02
 * OWNER      cb-ux-locale
 * RISK       plain
 */
(function (root) {
  var field = root.CBUiField;
  if (!field || !field.dateWords) return;
  var DATE_BOX_CHARS = 12; /* wide enough for "Dec 13, 2026": a text box would otherwise keep its 20-character width and wrap a From → To pair onto two lines (the books reports at 390 px) */
  var BOX_SELECTOR = 'input[type="date"][data-cbdate]:not([data-cbdf])';

  /** is this text a calendar-shaped ISO day (YYYY-MM-DD with a month 1-12 and a day 1-31) */
  function isoOk(text) {
    var part = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(text == null ? '' : text));
    return !!part && +part[2] >= 1 && +part[2] <= 12 && +part[3] >= 1 && +part[3] <= 31;
  }
  /** does this shop write the month before the day (the Region's order): read from how 3 Dec 2026 is written in numbers */
  function monthFirst() {
    try {
      var probe = root.CBShopTime.date(Date.UTC(2026, 11, 3, 12), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
      return probe.indexOf('12') >= 0 && probe.indexOf('12') < probe.indexOf('03');
    } catch (failure) {
      if (typeof cbQuiet === 'function') cbQuiet('date box: the shop order could not be read, day first is used', failure);
      return false;
    }
  }
  /** 1-12 for a month name or its 3-letter start in the UI language, 0 when none */
  function monthNamed(word) {
    var start = String(word).toLowerCase().slice(0, 3);
    for (var index = 0; index < 12; index++) if (String(root.CBShopTime.month(index, 'short')).toLowerCase().slice(0, 3) === start) return index + 1;
    return 0;
  }
  /** year, month and day as an ISO day, or null when they are not a real calendar day */
  function isoDay(year, month, day) {
    var real = new Date(Date.UTC(year, month - 1, day, 12));
    if (!(month >= 1 && month <= 12) || real.getUTCMonth() !== month - 1 || real.getUTCDate() !== day) return null;
    return year + '-' + ('0' + month).slice(-2) + '-' + ('0' + day).slice(-2);
  }
  /** the year, month and day typed in ISO form, in the shop's numeric order, or as "day month-name year"; null when it is none of those */
  function typedParts(have) {
    var iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(have);
    if (iso) return { year: +iso[1], month: +iso[2], day: +iso[3] };
    var numeric = /^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{4})$/.exec(have);
    if (numeric) return monthFirst() ? { year: +numeric[3], month: +numeric[1], day: +numeric[2] } : { year: +numeric[3], month: +numeric[2], day: +numeric[1] };
    var named = /^(\d{1,2})[\/.\- ]+([A-Za-z]{3,9})\.?,?[\/.\- ]+(\d{4})$/.exec(have);
    var month = named ? monthNamed(named[2]) : 0;
    return month > 0 ? { year: +named[3], month: month, day: +named[1] } : null;
  }
  /** typed text to an ISO day, null when blank or unreadable: ISO, numeric in the shop's own order (the Region), or day-month-name-year */
  function dateFromTyped(text) {
    var have = String(text == null ? '' : text).trim();
    var parts = have ? typedParts(have) : null;
    return parts ? isoDay(parts.year, parts.month, parts.day) : null;
  }
  /** the browser's own value property of an input, which the box's overridden .value must still reach */
  function nativeValue() {
    return Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  }
  /** write the held day into the box in the shop's words and into the hidden picker */
  function showFace(face) {
    nativeValue().set.call(face.box, face.iso ? field.dateWords(face.iso) : '');
    face.picker.value = face.iso;
  }
  /** hold a day (an ISO day, or '' for none) and show it */
  function putDay(face, next) {
    face.iso = isoOk(next) ? String(next) : dateFromTyped(next) || ''; /* a day assigned in words ("1 July 2026") is read like a typed one */
    showFace(face);
  }
  /** the hidden native date input beside the box: it opens the picker and carries the box's min and max */
  function makePicker(box) {
    var picker = box.ownerDocument.createElement('input');
    picker.type = 'date';
    picker.tabIndex = -1;
    picker.setAttribute('aria-hidden', 'true');
    picker.setAttribute('data-cbdf-picker', '1');
    picker.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;padding:0';
    ['min', 'max'].forEach(function (name) { if (box.hasAttribute(name)) picker.setAttribute(name, box.getAttribute(name)); });
    return picker;
  }
  /** the day the box holds NOW: what is typed in it, read as on input (ISO, the shop's numeric order, or day-month-name-year); text that reads as no day leaves the day last held. So a value read before any input event still sees the typed day */
  function currentDay(face) {
    var raw = nativeValue().get.call(face.box).trim(), typed = raw ? dateFromTyped(raw) : '';
    return typed === null ? face.iso : typed;
  }
  /** the box's .value and .valueAsDate keep speaking in ISO days whatever the box shows */
  function defineBoxValue(face) {
    Object.defineProperty(face.box, 'value', { configurable: true, get: function () { return currentDay(face); }, set: function (next) { putDay(face, next); } });
    Object.defineProperty(face.box, 'valueAsDate', {
      configurable: true,
      get: function () { var day = currentDay(face); return day ? new Date(day + 'T12:00:00Z') : null; },
      set: function (when) { putDay(face, when ? when.toISOString().slice(0, 10) : ''); }
    });
  }
  /** open the native picker (a browser without showPicker gives the hidden input the focus) */
  function openPicker(face) {
    if (face.box.disabled) return;
    try {
      face.picker.showPicker();
    } catch (failure) {
      face.picker.focus();
      if (typeof cbQuiet === 'function') cbQuiet('date box: the picker would not open, the hidden date input took focus', failure);
    }
  }
  /** typed text is read first (capture phase, so the page's own onchange sees the new ISO day): anything unreadable leaves the day as it was */
  function readTyped(face, event) {
    var raw = nativeValue().get.call(face.box), read = raw.trim() ? dateFromTyped(raw) : '';
    if (read !== null) face.iso = read;
    if (event.type === 'change') showFace(face);
  }
  /** the box's clicks and keys, the typed-text reader and the picker's change all go through the one held day */
  function wireFace(face) {
    var box = face.box, picker = face.picker;
    box.addEventListener('click', function () { openPicker(face); });
    box.addEventListener('keydown', function (event) { if (event.key === 'ArrowDown' || event.key === 'F4') { event.preventDefault(); openPicker(face); } });
    box.addEventListener('input', function (event) { readTyped(face, event); }, true);
    box.addEventListener('change', function (event) { readTyped(face, event); }, true);
    picker.addEventListener('change', function (event) {
      event.stopPropagation();
      putDay(face, picker.value);
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new Event('change', { bubbles: true }));
    });
    picker.addEventListener('input', function (event) { event.stopPropagation(); });
  }
  /* payui-1224: the box says it opens a calendar. A mark inside its own right edge (the left in a right-to-left page); mid grey, above 3:1 on the light and dark grounds (WCAG 2.2 non-text contrast) */
  var MARK = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23817868' stroke-width='2' stroke-linecap='round'%3E%3Crect x='3' y='5' width='18' height='16' rx='2'/%3E%3Cpath d='M3 10h18M8 3v4M16 3v4'/%3E%3C/svg%3E\")";
  var MARK_CSS = 'input[data-cbdf]{background-image:' + MARK + '!important;background-repeat:no-repeat!important;background-position:right 6px center!important;background-size:14px 14px!important;padding-right:24px!important}input[data-cbdf]:not(:disabled){cursor:pointer}' +
    '[dir="rtl"] input[data-cbdf]{background-position:left 6px center!important;padding-right:8px!important;padding-left:24px!important}';
  function markStyle(page) {
    if (!page.head || page.getElementById('cbdf_css')) return;
    var tag = page.createElement('style');
    tag.id = 'cbdf_css';
    tag.textContent = MARK_CSS;
    page.head.appendChild(tag);
  }
  /** turn one date box into the shop-format face with its hidden picker; once only (data-cbdf), and the same element comes back */
  function dateFace(box) {
    if (!box || box.getAttribute('data-cbdf') || !box.ownerDocument) return box;
    var face = { box: box, picker: makePicker(box), iso: isoOk(box.getAttribute('value')) ? box.getAttribute('value') : '' };
    if (box.ownerDocument.getElementById) markStyle(box.ownerDocument);
    box.setAttribute('data-cbdf', '1');
    box.type = 'text';
    box.setAttribute('inputmode', 'numeric');
    box.size = DATE_BOX_CHARS;
    box.placeholder = root.tx ? root.tx('Pick a day') : 'Pick a day'; /* a hint, never an example day: "3 Dec 2026" greyed in the box read as a value (Athi 10 Dec, the books-start dialog) */
    defineBoxValue(face);
    wireFace(face);
    box.insertAdjacentElement('afterend', face.picker);
    putDay(face, face.iso);
    return box;
  }
  /** face every date box at or under this node */
  function dateFaceAll(scope) {
    var found = scope && scope.querySelectorAll ? scope.querySelectorAll(BOX_SELECTOR) : [];
    for (var index = 0; index < found.length; index++) dateFace(found[index]);
    if (scope && scope.matches && scope.matches(BOX_SELECTOR)) dateFace(scope);
  }
  /** face the date boxes a page adds after it loaded */
  function watchAdded() {
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        for (var index = 0; index < record.addedNodes.length; index++) if (record.addedNodes[index].nodeType === 1) dateFaceAll(record.addedNodes[index]);
      });
    }).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (typeof document !== 'undefined' && document.documentElement && typeof MutationObserver !== 'undefined') {
    watchAdded();
    dateFaceAll(document);
  }
  field.dateFace = dateFace;
  field.dateFaceAll = dateFaceAll;
  field.dateFromTyped = dateFromTyped;
})(typeof window !== 'undefined' ? window : this);
