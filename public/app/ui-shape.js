/**
 * ui-shape.js — THE SHARED BUTTON'S OTHER SHAPES (the owner, 31 Dec 2026: "if you are touching a module which has the buttons in it, correct them as well").
 * ui.action draws the button (ui.js); a caller that gives one of the properties below gets the same button reshaped here, and a caller that gives none goes straight
 * through to ui.js. Loaded right after app/ui.js.
 *
 * FIELD, SELECT  ui.field and ui.select take code too; ui.select takes groups: options: [{ group, words?, options: [...] }] (never ready-made markup).
 *
 * PROPERTIES  surface: 'own' + cls  the module's own look (only where no surface fits; counted apart, not as done)
 *             code                  the screen's register code (BKS029-B02) stays on the button
 *             face + says           a word of the person's own data is seen, says is the name read; command only, never a commit
 * GLYPH ALONE  an icon alone is close, search, add, menu, back, edit, help or copy (DECISIONS 10 Nov; copy since 31 Dec, the owner, of the rules list: "instead of copy, show
 *             the icon, so it would be simpler"). copy is for repeating one line in a list only (the face ⧉; elsewhere the word stays); a ✕ or × that dismisses is verb CLOSE
 *             (or ui.action close with display "icon" and says); a drag handle is verb MOVE; a switch has no face. Every one has its spoken name. Anything else is refused.
 *             undoable              for a commit that asks nothing: why that is safe, as words (how it is undone). Required in words; kept as data-cbundo. Never with confirm
 *                                   or confirmedBy: a press that asks says confirmedBy "page" instead
 *             off                   the button starts disabled (the real attribute, which the page may lift), with its reason as the help text; never without one
 *             lead + leadClass      a decorative glyph before the words
 *             pressed · switched · unshown   aria-pressed · role=switch with aria-checked · the hidden attribute
 * OWNS        the handling of those properties and their refusals; the drawing, the press and every other rule stay in ui.js, ui-field.js and ui-select.js.
 * CALLED BY   every page that loads app/ui.js (the next script), through ui.action, ui.field and ui.select.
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
  var SHAPES = ['cls', 'code', 'face', 'says', 'lead', 'leadClass', 'pressed', 'switched', 'unshown', 'undoable', 'off'];
  var TAG = /^<(button|a) ((?:[^">]|"[^"]*")*)>/;
  var SCREEN_CODE = /^[A-Z]{3}\d{3}(?:-U\d{2,3})?-[A-Z]\d{2,3}$/;
  var WORDS = /[\p{L}\p{N}]/u;
  var SYMBOL = /\p{S}/u;
  var COPY = '⧉'; /* the one drawing of copy, on the icon list */
  var CROSSES = ['✕', '×'];

  function refuse(reason, control) {
    throw new Error((control || 'ui.action') + ': ' + reason);
  }
  function checkCode(code, name, control) {
    if (!SCREEN_CODE.test(String(code))) refuse(name + ': code must be a register code like BKS029-B02', control);
  }
  function isShaped(options) {
    return options.surface === 'own' || SHAPES.some(function (property) { return options[property] !== undefined; });
  }
  function isWords(value) {
    return typeof value === 'string' && !!value.trim();
  }
  function checkStates(name, options) {
    if (options.off !== undefined && !isWords(options.off)) refuse(name + ': off is the reason, as words: a disabled button always says why');
    if (options.undoable === undefined) return;
    if (!isWords(options.undoable)) refuse(name + ': undoable is the reason no question is asked, as words (how it is undone)');
    var asks = options.confirm !== undefined || options.confirmedBy !== undefined;
    if (options.effect !== 'commit' || asks) refuse(name + ': undoable is for effect "commit" that asks nothing (no confirm, no confirmedBy)');
  }
  function checkShape(name, options) {
    checkStates(name, options);
    if (options.cls !== undefined && options.surface !== 'own') refuse(name + ': cls goes with surface "own" (an existing surface already has its look)');
    if (options.code !== undefined) checkCode(options.code, name);
    if (options.face !== undefined) checkFace(name, options);
    else if (options.says !== undefined && !(name === 'close' && options.display === 'icon')) refuse(name + ': says goes with face, or with close shown as its icon');
  }
  function checkFace(name, options) {
    var says = String(options.says || '').trim();
    if (name !== 'command' || options.effect === 'commit' || !says) refuse(name + ': face is for command, never a commit, with says (the name a reader hears)');
    if (WORDS.test(options.face) && says.indexOf(options.face) < 0) refuse(name + ': the words seen must be in says');
    checkGlyph(name, options);
  }
  /** a face with no letter or digit is a glyph: only the icons of GLYPH ALONE above may stand as one */
  function checkGlyph(name, options) {
    if (WORDS.test(options.face) || options.switched !== undefined) return;
    if (!String(options.face).trim()) refuse(name + ': an empty face is for a switch only');
    var dismisses = options.verb === 'CLOSE' && CROSSES.indexOf(options.face) >= 0;
    if (!SYMBOL.test(options.face) && String(options.says).indexOf(options.face) >= 0) return; /* the person's own word, of punctuation only */
    if (options.face !== COPY && options.verb !== 'MOVE' && !dismisses) refuse(name + ': an icon alone is close, search, add, menu, back, edit, help or copy: use that action with display "icon"');
  }
  /** what ui.js is asked to draw: the caller's options without the shapes; "list" stands in for "own", its class is replaced below */
  function asked(options) {
    var base = Object.assign({}, options);
    SHAPES.forEach(function (property) { delete base[property]; });
    if (options.undoable !== undefined) base.confirmedBy = 'page'; /* ui.js asks nothing; the reason is on the tag */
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
    var glyph = options.says !== undefined && (options.face === undefined || !WORDS.test(options.face)); /* says alone: close, icon alone */
    var list = [['data-cbsid', options.code], ['aria-label', options.says], ['title', options.off || (glyph && !greyed ? options.says : undefined)],
      ['data-cbundo', options.undoable], ['disabled', options.off ? true : undefined],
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

  /* FIELD AND SELECT: ui-field.js and ui-select.js put themselves on ui later, so each is wrapped as it arrives. A Proxy: read, set, dateFace stay the original's. */
  function withoutCode(options) {
    var base = Object.assign({}, options);
    delete base.code;
    return base;
  }
  /** the control's own register code swapped for the screen's; said aloud if the control's cannot be found (never dropped) */
  function coded(html, own, code, control) {
    if (!own.test(html)) refuse('code: this control writes no code to replace', control);
    return html.replace(own, 'data-cbsid="' + code + '"');
  }
  function drawField(field, self, args) {
    var options = args[0];
    if (!options || options.code === undefined) return field.apply(self, args);
    checkCode(options.code, 'field', 'ui.field');
    return coded(field.call(self, withoutCode(options)), /data-cbsid="CMP055-[IT]\d\d"/, options.code, 'ui.field');
  }
  function isGroup(item) {
    return !!item && item.group !== undefined;
  }
  function membersOf(item) {
    if (!isGroup(item)) return [item];
    if (!String(item.group).trim() || !Array.isArray(item.options) || !item.options.length) refuse('options: a group has a name and at least one option', 'ui.select');
    return item.options;
  }
  /** the options ui.select drew, in order, put back into their groups */
  function regroup(html, list) {
    var drawn = html.match(/<option value="[^"]*"(?: selected)?>[^<]*<\/option>/g);
    var start = html.indexOf(drawn[0]), end = html.indexOf('</select>'), at = 0;
    var parts = list.map(function (item) {
      var mine = drawn.slice(at, at += membersOf(item).length).join('');
      if (!isGroup(item)) return mine;
      return '<optgroup label="' + library.escape(item.words ? library.words(item.group) : item.group) + '">' + mine + '</optgroup>';
    });
    return html.slice(0, start) + parts.join('') + html.slice(end);
  }
  function drawSelect(select, self, args) {
    var options = args[0];
    var list = options && Array.isArray(options.options) ? options.options : [];
    var grouped = list.some(isGroup);
    if (!options || (options.code === undefined && !grouped)) return select.apply(self, args);
    if (options.code !== undefined) checkCode(options.code, 'select', 'ui.select');
    var base = withoutCode(options);
    if (grouped) base.options = [].concat.apply([], list.map(membersOf));
    var html = select.call(self, base);
    if (grouped) html = regroup(html, list);
    return options.code === undefined ? html : coded(html, /data-cbsid="CMP056-S01"/, options.code, 'ui.select');
  }
  function wrapAsItArrives(name, draw) {
    var held;
    var wrap = function (control) {
      return new Proxy(control, { apply: function (target, self, args) { return draw(target, self, args); } });
    };
    var already = library[name];
    Object.defineProperty(library, name, { configurable: true, enumerable: true, get: function () { return held; }, set: function (control) { held = wrap(control); } });
    if (already) library[name] = already;
  }
  wrapAsItArrives('field', drawField);
  wrapAsItArrives('select', drawSelect);
})(typeof window !== 'undefined' ? window : globalThis);
