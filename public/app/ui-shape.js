/**
 * ui-shape.js — THE SHARED BUTTON'S OTHER SHAPES (the owner, 31 Dec 2026: "if you are touching a module which has the buttons in it, correct them as well").
 * ui.action draws the button (ui.js); a caller that gives one of the properties below gets the same button reshaped here, and a caller that gives none goes straight
 * through to ui.js. Loaded right after app/ui.js.
 *
 * PROPERTIES  surface: 'own' + cls  the module's own look (only where no surface fits; counted apart, not as done)
 *             code                  the screen's register code (BKS029-B02) stays on the button
 *             face + says           a glyph or a word of the person's own data is seen, says is the name read; command only, never a commit
 *             lead + leadClass      a decorative glyph before the words
 *             pressed · switched · unshown   aria-pressed · role=switch with aria-checked · the hidden attribute
 * OWNS        ui.action's handling of those properties and their refusals; the drawing, the press and every other rule stay in ui.js.
 * CALLED BY   every page that loads app/ui.js (the next script), through ui.action.
 * FLOW        options ──▶ none of the properties: ui.js unchanged ──▶ else checked, the rest drawn by ui.js, the tag's attributes and words set here.
 * CARD        29-qa-test-tooling-ux-locale-and-design-system/ui-action-set
 * ID          CMP057-B01
 * OWNER       cb-ux-locale
 * RISK        plain
 */
(function (root) {
  var library = root.CBUi;
  if (!library) return;
  var plain = library.action;
  var SHAPES = ['cls', 'code', 'face', 'says', 'lead', 'leadClass', 'pressed', 'switched', 'unshown'];
  var TAG = /^<(button|a) ((?:[^">]|"[^"]*")*)>/;
  var SCREEN_CODE = /^[A-Z]{3}\d{3}(?:-U\d{2,3})?-[A-Z]\d{2,3}$/;
  var WORDS = /[\p{L}\p{N}]/u;

  function refuse(reason) {
    throw new Error('ui.action: ' + reason);
  }
  function isShaped(options) {
    return options.surface === 'own' || SHAPES.some(function (property) { return options[property] !== undefined; });
  }
  function checkShape(name, options) {
    if (options.cls !== undefined && options.surface !== 'own') refuse(name + ': cls goes with surface "own" (an existing surface already has its look)');
    if (options.code && !SCREEN_CODE.test(options.code)) refuse(name + ': code must be a register code like BKS029-B02');
    if (options.face !== undefined) checkFace(name, options);
    else if (options.says !== undefined) refuse(name + ': says goes with face');
  }
  function checkFace(name, options) {
    var says = String(options.says || '').trim();
    if (name !== 'command' || options.effect === 'commit' || !says) refuse(name + ': face is for command, never a commit, with says (the name a reader hears)');
    if (WORDS.test(options.face) && says.indexOf(options.face) < 0) refuse(name + ': the words seen must be in says');
    if (!String(options.face).trim() && options.switched === undefined) refuse(name + ': an empty face is for a switch only');
  }
  /** what ui.js is asked to draw: the caller's options without the shapes; "list" stands in for "own", its class is replaced below */
  function asked(options) {
    var base = Object.assign({}, options);
    SHAPES.forEach(function (property) { delete base[property]; });
    if (base.surface === 'own') base.surface = 'list';
    if (options.face !== undefined) base.label = options.says;
    return base;
  }
  /** one attribute of the tag set, replaced or added; null takes it off; true writes the bare name */
  function set(attributes, name, value) {
    var pattern = new RegExp('(^| )' + name + '="[^"]*"');
    var text = value === true ? name : name + '="' + library.escape(value) + '"';
    if (value === null) return attributes.replace(pattern, '').trim();
    return pattern.test(attributes) ? attributes.replace(pattern, function (whole, lead) { return lead + text; }) : attributes + ' ' + text;
  }
  /** the tone's class is kept (dropped for "own"), then the module's own; neither: no class attribute */
  function classOf(attributes, options) {
    var found = /(?:^| )class="([^"]*)"/.exec(attributes);
    var kept = options.surface === 'own' || !found ? '' : found[1];
    return [kept, options.cls].filter(Boolean).join(' ') || null;
  }
  function flag(value) {
    return value === undefined ? null : String(!!value);
  }
  /** the attributes the shapes add or replace, as [name, value]; a value of undefined leaves the tag's own */
  function changes(attributes, options) {
    var greyed = attributes.indexOf('aria-disabled="true"') >= 0;
    var glyph = options.face !== undefined && !WORDS.test(options.face);
    var list = [['data-cbsid', options.code || undefined], ['aria-label', options.says], ['title', glyph && !greyed ? options.says : undefined],
      ['aria-pressed', flag(options.pressed)], ['role', options.switched === undefined ? undefined : 'switch'], ['aria-checked', flag(options.switched)],
      ['hidden', options.unshown ? true : undefined]];
    return list.filter(function (pair) { return pair[1] !== undefined && pair[1] !== null; });
  }
  function reshape(attributes, options) {
    var start = set(attributes, 'class', classOf(attributes, options));
    return changes(attributes, options).reduce(function (tag, pair) { return set(tag, pair[0], pair[1]); }, start); /* sum-ok: the tag's attributes set one by one, no figure */
  }
  function inside(words, options) {
    if (options.face !== undefined) return library.escape(options.face);
    if (!options.lead) return words;
    var cls = options.leadClass ? ' class="' + library.escape(options.leadClass) + '"' : '';
    return '<span' + cls + ' aria-hidden="true">' + library.escape(options.lead) + '</span><span>' + words + '</span>';
  }
  function shaped(name, options) {
    checkShape(name, options);
    var html = plain(name, asked(options));
    var head = TAG.exec(html);
    var rest = html.slice(head[0].length);
    var end = rest.indexOf('</' + head[1] + '>');
    return '<' + head[1] + ' ' + reshape(head[2], options) + '>' + inside(rest.slice(0, end), options) + rest.slice(end);
  }
  library.action = function (name, options) {
    return options && isShaped(options) ? shaped(name, options) : plain(name, options);
  };
})(typeof window !== 'undefined' ? window : globalThis);
