'use strict';
// @type: unit
/**
 * ui-action-widen.test.cjs — the shared button's other shapes (public/app/ui-shape.js over public/app/ui.js).
 *
 * Cases: a caller that gives none of the new properties gets the same bytes as before (strings recorded from develop 36f2dc17f);
 * surface 'own' with cls wears the module's classes and nothing else; code keeps the screen's register code; face + says draws a
 * glyph or a data word under a full name; lead puts a decorative glyph before the words; pressed, switched and unshown write
 * aria-pressed, role=switch with aria-checked, and hidden; the refusals; without ui-shape.js the new properties are refused.
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/design-system
 * Run: node e2e/ui-action-widen.test.cjs
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
let failures = 0;
const check = (condition, message) => { console.log((condition ? '  ok ' : '  FAIL ') + message); if (!condition) failures++; };
const same = (made, wanted, message) => { check(made === wanted, message); if (made !== wanted) console.log('     made   ' + made + '\n     wanted ' + wanted); };
const refused = (call) => { try { call(); return false; } catch (error) { return /ui\.action/.test(error.message); } };

function load(files) {
  const sandbox = {
    console,
    tx: (text) => text,
    esc: (text) => String(text).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])),
    document: { addEventListener: () => {}, querySelectorAll: () => [], querySelector: () => null },
    setTimeout, clearTimeout,
  };
  vm.createContext(sandbox);
  sandbox.window = sandbox;
  files.forEach((file) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'app', file), 'utf8'), sandbox));
  return sandbox.ui;
}
const ui = load(['ui.js', 'ui-shape.js']);
const mount = 'TST001-U01';
const command = (more) => ui.action('command', Object.assign({ mount, verb: 'CHANGE', effect: 'none', surface: 'own' }, more));
const head = (element, name) => 'data-cbsid="' + element + '" data-cbname="' + name + '" data-cbmount="TST001-U01"';

console.log('a caller of before gets the same button');
same(ui.action('cancel', { mount }), '<button ' + head('CMP003-B01', 'cancel') + ' type="button" class="act ghost">Cancel</button>', 'a page Cancel');
same(ui.action('cancel', { mount, surface: 'dialog', testid: 'no', data: { close: '' } }),
  '<button ' + head('CMP003-B01', 'cancel') + ' type="button" data-testid="no" data-close="">Cancel</button>', 'a dialog Cancel');
same(ui.action('command', { mount, label: 'Tick all', verb: 'TICK', effect: 'none', key: 'a', size: 'compact' }),
  '<button ' + head('CMP057-B01', 'command') + ' type="button" class="act ghost" data-key="a" data-size="compact" data-cbverb="TICK">Tick all</button>', 'a command');

console.log('the module keeps its own look and its register code');
same(command({ label: 'Forget', cls: 'btn', code: 'BKS029-B03', testid: 'bkw-forget', data: { id: 'r1' } }),
  '<button data-cbsid="BKS029-B03" data-cbname="command" data-cbmount="TST001-U01" type="button" class="btn" data-testid="bkw-forget" data-cbverb="CHANGE" data-id="r1">Forget</button>', 'surface own + cls + code');
check(ui.action('cancel', { mount, surface: 'own', cls: 'en-btn' }).includes(' class="en-btn">'), 'a fixed component takes the module look too');
check(!command({ label: 'x y' }).includes(' class='), 'surface own with no cls writes no class');
const greyed = command({ label: 'Save it', cls: 'btn', disabled: 'Needs the owner' });
check(greyed.includes('aria-disabled="true"') && greyed.includes('title="Needs the owner"') && greyed.includes('>Needs the owner</span>'), 'greyed with its sentence, as before');

console.log('glyphs, data words and a leading glyph');
same(command({ face: '⠿', says: 'Move this rule', cls: 'bkp-grip', verb: 'MOVE' }),
  '<button ' + head('CMP057-B01', 'command') + ' type="button" class="bkp-grip" data-cbverb="MOVE" aria-label="Move this rule" title="Move this rule">⠿</button>', 'a drag handle has its name read and on hover');
/* cb-ux-locale, 31 Dec: icon alone stays close, search, add, menu, back, edit and help (DECISIONS, 10 Nov); a ✕ that dismisses a chip or an unsaved row is "close" */
check(refused(() => command({ face: '✕', says: 'Remove box 2', verb: 'REMOVE' })) && refused(() => command({ face: '×', says: 'Remove word', verb: 'CHANGE' })), 'a glyph is not a command of its own');
const dismiss = ui.action('close', { mount, display: 'icon', says: 'Remove box 2', surface: 'own', cls: 'bkw-x' });
check(dismiss.includes('aria-label="Remove box 2"') && dismiss.includes('title="Remove box 2"') && dismiss.includes('class="bkw-x"') && !dismiss.includes('"Close"'), 'a dismissing ✕ is close, icon alone, named for what it takes away');
check(refused(() => ui.action('close', { mount, says: 'Remove box 2' })), 'says on close goes with the icon alone');
/* Athi, 31 Dec, of the rules list: "instead of copy, show the icon, so it would be simpler": copy, for repeating one line in a list, may be its drawing, named (elsewhere the word stays) */
const copy = () => command({ face: '⧉', says: 'Copy the rule fuel', verb: 'ADD', cls: 'bkw-t' });
check(!refused(copy) && copy().includes('aria-label="Copy the rule fuel"') && copy().includes('title="Copy the rule fuel"') && copy().includes('>⧉</button>'), 'copy: its drawing, named and on hover');
check(refused(() => command({ face: '⧉' })) && refused(() => command({ face: '⧉', says: 'Copy', effect: 'commit', confirmedBy: 'page' })), 'copy with no spoken name, or on a commit');
check(refused(() => command({ face: '❐', says: 'Copy the rule', verb: 'ADD' })), 'one drawing only');
const dropped = () => command({ face: '×', says: 'Remove word fuel', verb: 'CLOSE', cls: 'bkw-chip-x' });
check(!refused(dropped) && dropped().includes('>×</button>') && !refused(() => command({ face: '✕', says: 'Remove box 2', verb: 'CLOSE' })), 'a cross that dismisses is close, said by its verb');
check(refused(() => command({ face: '★', says: 'Keep', verb: 'CLOSE' })), 'close draws a cross, nothing else');
/* a word of the person's own data may have no letter or digit (a rule that looks for "***"): it is in the name, and it is not a symbol */
check(!refused(() => command({ face: '***', says: 'Change ***' })) && !refused(() => command({ face: '&', says: 'Change &' })), 'a data word of punctuation is still their word');
check(refused(() => command({ face: '‹', says: 'Back' })) && refused(() => command({ face: '★', says: 'Keep ★' })), 'a glyph is not made a word by naming it');
/* a commit that asks nothing says why that is safe: it can be undone, and how, in words; never without them */
const post = (more) => ui.action('command', Object.assign({ mount, key: 'post', label: 'Post', verb: 'POST', effect: 'commit' }, more));
const undoable = 'a posted line is taken back with Undo';
check(!refused(() => post({ undoable })) && post({ undoable }).includes('data-effect="commit"') && post({ undoable }).includes('data-cbundo="' + undoable + '"') && post({ undoable }).includes('>Post</button>'), 'commit, no question, it can be undone');
check(refused(() => post({})) && refused(() => post({ undoable: '' })) && refused(() => post({ undoable: '  ' })) && refused(() => post({ undoable: true })), 'the reason is required, in words');
check(refused(() => post({ undoable, effect: 'preference' })) && refused(() => post({ undoable, confirmedBy: 'page' })) && refused(() => post({ undoable, confirm: { title: 'Post?', body: 'b', yes: 'Post' } })), 'undoable is for a commit that asks nothing, and nothing else');
/* a button that starts off: the real disabled attribute, with its reason on hover */
const off = () => post({ undoable, off: 'Posting now.', data: { 'bno-post': '' } });
check(!refused(off) && /data-bno-post[^>]* disabled/.test(off()) && off().includes('title="Posting now."'), 'off: disabled, and says why');
check(!/ disabled/.test(post({ undoable, off: undefined })) && refused(() => post({ undoable, off: '' })) && refused(() => post({ undoable, off: true })), 'off needs its reason');
const word = command({ face: 'ACME <1>', says: 'Change ACME <1>', cls: 'bkw-chip-word' });
check(word.includes('>ACME &lt;1&gt;</button>') && word.includes('aria-label="Change ACME &lt;1&gt;"') && !word.includes('title='), 'a data word is escaped, named, with no hover text');
same(command({ lead: '＋', leadClass: 'ic', label: 'Sale', cls: 'en-tile', verb: 'CHOOSE' }),
  '<button ' + head('CMP057-B01', 'command') + ' type="button" class="en-tile" data-cbverb="CHOOSE"><span class="ic" aria-hidden="true">＋</span><span>Sale</span></button>', 'a tile: the glyph is not read');

console.log('states, on any surface');
check(command({ label: 'Money in', pressed: false }).includes('aria-pressed="false"') && command({ label: 'Money in', pressed: true }).includes('aria-pressed="true"'), 'pressed');
check(ui.action('command', { mount, label: 'Money in', verb: 'CHOOSE', effect: 'none', pressed: true }).includes('class="act ghost"'), 'a state keeps the surface look');
const knob = command({ face: '', says: 'On', switched: true, cls: 'bkp-sw' });
check(knob.includes('role="switch"') && knob.includes('aria-checked="true"') && knob.includes('aria-label="On"') && knob.endsWith('></button>'), 'a switch with no words of its own');
check(/ hidden[ >]/.test(command({ label: 'Take it out', unshown: true })), 'unshown writes the hidden attribute');
check(!/aria-pressed|role=|aria-checked| hidden/.test(command({ label: 'Plain' })), 'none of them unless asked');

console.log('refused');
check(refused(() => command({ face: '✕' })), 'a face with no says');
check(refused(() => command({ face: '✕', says: 'Remove', effect: 'commit', confirmedBy: 'page' })), 'a glyph on a commit: an icon alone never commits');
check(refused(() => command({ face: 'Delete', says: 'Keep it' })), 'words seen that are not in the name');
check(refused(() => command({ face: '', says: 'On' })), 'an empty face that is not a switch');
check(refused(() => command({ label: 'x', says: 'y' })), 'says without face');
check(refused(() => ui.action('cancel', { mount, face: 'x', says: 'x' })), 'a face on a fixed component');
check(refused(() => command({ label: 'x', code: 'CMP005' })), 'a code that is not a screen code');
check(refused(() => command({})), 'no label and no face');
check(refused(() => command({ label: 'x', className: 'btn' })), 'an unknown property');
check(refused(() => command({ label: 'x', surface: 'page', cls: 'wide' })), 'cls on an existing surface (it would restyle without counting)');
check(refused(() => load(['ui.js']).action('command', { mount, label: 'x', verb: 'OPEN', effect: 'none', pressed: true })), 'without ui-shape.js the new properties are refused, never dropped');

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
