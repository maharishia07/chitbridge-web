/**
 * OWNS      CBScreenNotes: the one help note of every screen, filled from ONE table keyed by the screen's register code (screens.js, screen-id.js); the one "?" of a screen opens it
 * CALLED BY public/app/screen-id.js paintHelp (the small apps' header slot) and public/app.html stampScreenHeading (the workshop's heading slot); both ask hasNote(code) and showNote(code)
 * FLOW      a screen is named by its code → hasNote(code) is true → the "?" CMP019 shows (testid help-q-<code>) → a press opens the note (open): a dialog where the page has modal(), else a line under the header
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/screen-id
 * OWNER     cb-ux-locale
 * ID        CMP019
 * RISK      plain
 * screen-notes.js — CBScreenNotes: HELP SLOT, NOTES FILLED PER SCREEN (coverage-map focus, 23 Dec 2026). The sweep found no help control on any of 46 screens: the slot
 * existed (CMP019, dormant until a note exists for the code) and the table was empty. A new screen = one row here; a guard (e2e/screen-notes.test.cjs) fails
 * when a swept screen has no row. The copy budget: a title of up to 5 words, then two lines of up to 12 words each, plain words, no jargon.
 */
(function (root) {
  'use strict';
  /* code: [title, what it is for, what to do here] */
  var NOTES = {
    CTR001: ['Counter', 'Sell to a customer at the counter.', 'Pick items, take money, print the bill.'],
    RAL001: ['Compose', 'Start a new chit.', 'Choose who, add lines, then send.'],
    RAL002: ['Task', 'Work someone asked you to do.', 'Open one to do it.'],
    RAL003: ['Order', 'Orders you sent or got.', 'Open one to see its status.'],
    RAL004: ['Drafts', 'Chits you began but did not send.', 'Open one to finish or delete it.'],
    RAL005: ['Archive', 'Chits that are done and put away.', 'Open one to read it. You cannot change it.'],
    RAL006: ['Trash', 'Chits you removed.', 'Open one to read it or put it back.'],
    WRK001: ['Messages', 'Notes sent to you about work.', 'Open one to read and reply.'],
    WRK002: ['Everyone\u2019s work', 'All the shop\u2019s work, by person.', 'Pick a person to see their work.'],
    WRK003: ['Intake', 'New work that nobody has taken.', 'Take it, or give it to someone.'],
    WRK004: ['Disputes', 'Work where two sides disagree.', 'Open one, read both sides, then settle it.'],
    CAT001: ['Catalogue', 'Everything you sell, with prices.', 'Search an item, or add one.'],
    CAT002: ['Record a sale', 'Write down a sale made away from the till.', 'Pick items and customer, then save.'],
    CAT003: ['Categories', 'The groups your items are in.', 'Add a group, or move an item.'],
    CAT004: ['Catalogue setup', 'Choices for how your catalogue works.', 'Change one, then save. It applies to all items.'],
    CAT005: ['Product', 'One item: name, price, stock.', 'Edit a field, then save.'],
    CTG002: ['Categories', 'The groups your items are in.', 'Add a group, or move an item.'],
    BUS002: ['Suppliers', 'People and firms you buy from.', 'Add one, or open one to see its bills.'],
    BUS003: ['Match', 'Check a supplier bill against what you ordered and got.', 'Pick a bill. Fix any line that differs.'],
    BUS004: ['Network', 'Shops and firms linked with you.', 'Invite one, or open one to see what you share.'],
    BUS005: ['Co-assists', 'Helpers that work on a task with you.', 'Open one to see what it did.'],
    BUS006: ['Connector', 'A link to your other system (ERP).', 'Check it is on. Look at the last run.'],
    BUS007: ['Connector', 'A link to your devices (IoT).', 'Check it is on. Look at the last reading.'],
    BUS008: ['Co-assist', 'One helper and what it did.', 'Read its steps. Stop it if wrong.'],
    BUS009: ['Supplier', 'One supplier: details, bills, what you owe.', 'Edit a detail, or open a bill.'],
    BUS010: ['Customer', 'One customer: details, bills, what they owe.', 'Edit a detail, or open a bill.'],
    BUS011: ['Find a product', 'Search what a supplier sells.', 'Type a name, then add it to an order.'],
    BUS012: ['Certificates', 'Papers a supplier must show you.', 'Check each one. Ask for any that is missing.'],
    BUS013: ['Platform', 'The tools that run your shop.', 'Open one to see its state. Change only what you know.'],
    BUS015: ['Assistant knowledge', 'What the assistant has learned and answers from.', 'Read an answer. Correct it if wrong.'],
    DTL001: ['Chit', 'One chit: who, what, how much, status.', 'Use the buttons to act on it.'],
    DTL006: ['Chit', 'One chit: who, what, how much, status.', 'Use the buttons to act on it.'],
    DTL007: ['Chit input', 'Add or change the lines of a chit.', 'Fill the lines, then save.'],
    MSG001: ['Chit messages', 'Notes about one chit.', 'Write a reply at the bottom, then send.'],
    INS001: ['Shop figures', 'Numbers that show how the shop is doing.', 'Pick a period. Press a number to see why.'],
    INS003: ['Item trail', 'Follow an item from supplier to customer.', 'Search a batch, then read its path.'],
    TSK003: ['Tasks', 'Work to do, and who has it.', 'Open a task to do it.'],
    TSK006: ['Disputes', 'Work where two sides disagree.', 'Open one, read both sides, then settle it.'],
    TSK007: ['Assist', 'Tasks the assistant is doing for you.', 'Open one to see its steps.'],
    EMP001: ['People', 'Everyone who works with you.', 'Add a person, or open one to edit.'],
    DOC001: ['Documents', 'Official forms you may need.', 'Pick a form, fill it, print it.'],
    KYB001: ['Business facts', 'Facts about your business that others ask for.', 'Check each one. Fix any that is old.'],
    STR001: ['Store', 'A shared shop on your network.', 'Browse its items, then order.'],
    NSH001: ['Network shop', 'The shop a network member offers you.', 'Browse its items, then order.'],
    SHP001: ['Shop', 'Your online shop, as customers see it.', 'Look at it, or share the link.'],
    STD001: ['Standards', 'The rules every screen follows.', 'Pick a rule to read it.'],
    PRM001: ['Shop screen', 'The screen customers see at your till.', 'Check it looks right before you show it.']
  };
  function sayWords(s) {
    return typeof root.tx === 'function' ? root.tx(s) : s;
  }
  function hasNote(code) {
    return !!code && Object.prototype.hasOwnProperty.call(NOTES, code);
  }
  /** the note's words, ready to show: { title, lines: [what, do] } */
  function noteWords(code) {
    var n = NOTES[code];
    return n ? { title: sayWords(n[0]), lines: [sayWords(n[1]), sayWords(n[2])] } : null;
  }
  function bodyHTML(note) {
    return '<p style="margin:0 0 8px">' + root.esc(note.lines[0]) + '</p><p style="margin:0">' + root.esc(note.lines[1]) + '</p>';
  }
  /** a page with no dialog host (no modal()) shows the note as one line under the header, closed by the same "?" or Esc */
  function showInlineNote(code, note) {
    var page = root.document;
    var old = page.querySelector('[data-testid="screen-help-note"]');
    var anchor = page.querySelector('[data-testid="help-q-' + code + '"]');
    if (old) {
      old.remove();
      if (old.getAttribute('data-for') === code) return;
    }
    if (!anchor || !anchor.parentNode) return;
    var box = page.createElement('div');
    box.setAttribute('data-testid', 'screen-help-note');
    box.setAttribute('data-for', code);
    box.setAttribute('role', 'note');
    box.style.cssText = 'font-size:var(--fs-2,14px);color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px 12px;margin:6px 0;max-width:46ch';
    box.innerHTML = '<b>' + root.esc(note.title) + '</b>' + bodyHTML(note);
    anchor.parentNode.insertAdjacentElement('afterend', box);
  }
  /** open the note of a screen: a dialog (ui.dialog, the one dialog path) where the page has modal(), else the line under the header */
  function showNote(code) {
    var note = noteWords(code);
    if (!note) return false;
    if (typeof root.modal === 'function' && root.ui && root.ui.dialog) {
      root.ui.dialog({
        mount: code + '-U03',
        pop: 'POP073', /* the register's help popup (showHelp): the same dialog identity, not a new one */
        titleText: note.title,
        body: bodyHTML(note),
        actions: [{ name: 'close', options: { mount: code + '-U04' } }]
      });
    } else if (root.document) showInlineNote(code, note);
    return true;
  }
  root.CBScreenNotes = { NOTES: NOTES, hasNote: hasNote, words: noteWords, showNote: showNote };
})(typeof window !== 'undefined' ? window : this);
