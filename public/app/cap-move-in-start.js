/* app/cap-move-in-start.js — Move in's START-MY-BOOKS-EARLIER row (MOVEIN-PAST-YEAR-1, web twin of api #1874). Split out of cap-move-in.js (file size).
 * OWNS      miLetGo (the focused field let go before a repaint) · miNothingWhy (why Import is greyed when every row is held or skipped) · the one row "Start my books on <day>" under the preview counts (miStartHTML) · the tick that asks the server again (miStartTick) · the refusal under it (miStartRefusedHTML) · "Your books now start on <day>" after the import (miStartMovedHTML)
 * CALLED BY cap-move-in.js (miPreviewStepHTML paints the row; miBody asks miAsksEarlierStart; miImport adds the confirm; miDoneHTML says the new day; a changed file or field clears the ask); loaded beside it by accounts.html (the movein late group)
 * FLOW      preview answer books_start { current, to, moves, may, why, code, sentence, earliest } → row (tick + the server's sentence, or greyed with its why) → tick → preview again with books_start 'earliest' → Import sends books_start_confirmed:true
 * CARD      14-accounting/move-in-from-xero-quickbooks
 * ID        BKS024
 * OWNER     cb-accounting
 * RISK      money
 * ⭐ NOTHING HERE DECIDES: may / why / the confirm sentence / the new first day are the api's (api lib/books-backfill moveInStartAnswer); a refused day is greyed with the server's reason, never hidden.
 */
'use strict';
/* ── start my books earlier (MOVEIN-PAST-YEAR-1): the SERVER says may / why / the sentence; the page only shows it and sends what was ticked ── */
/** a day written out in full ("1 July 2025"), in the reader's language; the ISO day itself when no shop clock is on the page */
function miDayLong(iso) {
  try {
    var long = { day: 'numeric', month: 'long', year: 'numeric' };
    return typeof CBLocale !== 'undefined' && CBLocale.date ? CBLocale.date(iso, long) || String(iso) : CBShopTime.day(iso, long); /* the locale date helper first (the same one bkDate speaks through), in words */
  } catch (_) {
    return String(iso);
  }
}
/** a sentence from the server with its ISO days (2025-07-01) written out in the reader's words (1 July 2025); the rest of the sentence is left as the server said it */
function miSaid(text) {
  return String(text == null ? '' : text).replace(/\b\d{4}-\d\d-\d\d\b/g, miDayLong);
}
/** the line a file that did not import leaves: WHICH file, that the books are incomplete until it loads, then the server's own reason (its code is painted beside it) */
function miNotLoadedWords(words, failure) {
  var name = (MOVE_IN_VIEW.f && MOVE_IN_VIEW.f.name) || tx('This file');
  var head = txf('{f} did not load. Your books are incomplete until it does.', { f: name });
  return head + (failure && failure.code === 'MOVE_IN_NOT_LOADED' ? ' ' + tx('Try the same file again.') : ' ' + miSaid(words));
}
/** does the preview answer offer an earlier start? — the server's words: it moves, or it was refused, and the file's earliest day is before the current start */
function miStartOffered(offer) {
  return !!(offer && offer.earliest && offer.current && offer.earliest < offer.current && (offer.moves || offer.may === false));
}
/** a refused start day, through the ONE failure card when the page has it (its code in data-cb-error-code), else the same facts bare */
function miStartRefusedHTML(failure) {
  var data = (failure && failure.data) || {};
  if (typeof scrErr === 'function') return '<div data-testid="mi-start-refused">' + scrErr(failure, tx('moving your books start')) + '</div>';
  return (
    '<div data-testid="mi-start-refused" role="alert" data-cb-error-code="' + esc(data.code || '') + '" style="color:var(--warn-2);font-weight:600">' + esc(data.message || (failure && failure.message) || '') + '</div>'
  );
}
/** the tick and its words: "Start my books on <day>" (greyed and disabled when the server refused) */
function miStartTickHTML(offer, allowed) {
  var dayWords = offer && offer.earliest ? miDayLong(offer.earliest) : '';
  return (
    '<label style="display:inline-flex;flex-direction:row;gap:8px;align-items:center;margin:0;' + (allowed ? '' : 'color:var(--grey);') + '"><input data-cbsid="BKS024-I03" type="checkbox" id="mi-start-ask" data-testid="mi-start-ask"' +
    (MOVE_IN_VIEW.startAsk ? ' checked' : '') + (allowed ? '' : ' disabled') + ' onchange="miStartTick(this.checked)"> ' +
    esc(txf('Start my books on {day}', { day: dayWords })) + '</label>'
  );
}
/** under the tick: the server's confirm sentence when it may, else the server's reason with its code */
function miStartUnderHTML(offer, allowed) {
  if (allowed) return offer && offer.sentence ? '<div data-testid="mi-start-sentence" style="font-size:var(--fs-1);margin-top:4px">' + esc(offer.sentence) + '</div>' : '';
  return '<div data-testid="mi-start-why" data-code="' + esc(offer.code || '') + '" style="color:var(--grey);font-size:var(--fs-1);margin-top:4px">' + esc(offer.why || '') + '</div>';
}
/** the one row "Start my books on <day>": a tick with the server's sentence; refused, it is greyed with the server's reason */
function miStartHTML(plan) { /* unsaved-exempt: its only field is the "start my books on the earliest day" tick, which only re-reads the plan preview; nothing is written until the import itself is confirmed */
  var offer = plan.books_start;
  if (!miStartOffered(offer) && !MOVE_IN_VIEW.startErr) return '';
  var allowed = !offer || offer.may !== false;
  return (
    '<div data-testid="mi-start" data-may="' + (allowed ? 'yes' : 'no') + '" style="max-width:640px;margin:8px 0 12px">' +
    miStartTickHTML(offer, allowed) +
    miStartUnderHTML(offer || {}, allowed) +
    (MOVE_IN_VIEW.startErr ? '<div style="margin-top:6px">' + miStartRefusedHTML(MOVE_IN_VIEW.startErr) + '</div>' : '') +
    '</div>'
  );
}
/** the tick: asks the server again, with books_start 'earliest' while ticked, so the plan shows the journals the earlier start now holds */
function miStartTick(on) {
  MOVE_IN_VIEW.startAsk = !!on;
  MOVE_IN_VIEW.startErr = null;
  miRead('booksMoveInPreview', Object.assign(miBody(), { decisions: miDecisions() }), function (plan) {
    MOVE_IN_VIEW.plan = plan;
  });
}
/** after the import: the new first day in words, from the server's books_start_moved */
function miStartMovedHTML(done) {
  var moved = done.books_start_moved;
  if (!moved || !moved.to) return '';
  return '<div data-testid="mi-start-moved" style="font-weight:600;margin-bottom:6px">' + esc(txf('Your books now start on {day}', { day: miDayLong(moved.to) })) + '</div>';
}
/** true when this is a general-ledger file and the owner ticked "Start my books on <earliest day>" */
function miAsksEarlierStart(form) {
  return form.kind === 'general_ledger' && !!MOVE_IN_VIEW.startAsk;
}
/** a refused asked start day (422 BOOKS_START_*): the tick clears, the plan stays, the refusal is painted; true when it was one */
function miStartRefused(failure) {
  if (!/^BOOKS_START_/.test(String(((failure && failure.data) || {}).code || ''))) return false;
  MOVE_IN_VIEW.startAsk = false;
  MOVE_IN_VIEW.startErr = failure;
  miRefresh();
  return true;
}
/** a focused field inside the Move in body or foot is let go BEFORE they are repainted: its focusout (ui-field settle) then runs on a live node, not inside the innerHTML swap ("Failed to set the 'innerHTML' property ... blur handler") */
function miLetGo() {
  var held = typeof document !== 'undefined' && document.activeElement;
  if (held && held.blur && held.closest && held.closest('#mi_body,#mi_foot')) held.blur();
}
/** why Import is greyed when nothing would be written: every row held (with the way out) or every row skipped */
function miNothingWhy(counts) {
  if (Number(counts.hold) > 0 && !Number(counts.skip)) return tx(MOVE_IN_VIEW.f && MOVE_IN_VIEW.f.kind === 'general_ledger' ? 'Every journal is held, so nothing can be imported. Start your books earlier or fix the reasons shown in the list.' : 'Every row is held, so nothing can be imported. Fix the reasons shown in the list.');
  return tx('Nothing to import — every row is skipped');
}
