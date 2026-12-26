/* app/attach-pick.js — PICK A FILE: choose it, decide whether it may be attached, read it to base64. A small part of attach-ui.js for a page that only needs the picker.
 * OWNS       CBATT.maxBytes (the 6 MB cap) · cbAttachSize · cbAttachAccept (the ONE size and empty-file rule) · cbAttachB64 · cbAttachChoose
 * CALLED BY  attach-ui.js (loaded after this file) · cap-books.js bkAttachToEntry · cap-evidence.js upload · app.html ccAddFiles
 * FLOW       a press → cbAttachChoose (the system's file dialog) → cbAttachAccept (toast and false when refused) → cbAttachB64 → the caller's own send
 * NEEDS      toast (cb-words.js, or the page's own). No api, no session: that is why it stands alone
 * CARD       16-network (the accountant's view) · 14-accounting/ledger-accounts-day-book-entries-reverse
 */
var CBATT = {
  /* Matches MAX_BYTES in routes/attachments.js (6 MB). Kept client-side so an oversized file is refused in the
     picker rather than base64-inflated by ~33% and pushed over the wire only to come back 413. */
  maxBytes: 6 * 1024 * 1024
};

function cbAttachSize(b) {
  b = +b || 0;
  if (b < 1024) return b + ' B';
  if (b < 1048576) return Math.round(b / 1024) + ' KB';
  return (b / 1048576).toFixed(1) + ' MB';
}

/* Read one File to bare base64 (the data: prefix stripped — the server strips it too, but sending it doubles
   nothing and costs bytes). Moved from app.html:5230. */
function cbAttachB64(file) {
  return new Promise(function (resolve, reject) {
    var r = new FileReader();
    r.onload = function () {
      resolve(String(r.result).replace(/^data:[^;]+;base64,/, ''));
    };
    r.onerror = function () {
      reject(new Error('Could not read that file'));
    };
    r.readAsDataURL(file);
  });
}

/**
 * ⭐⭐ cbAttachAccept — THE ONE PLACE THAT DECIDES WHETHER A FILE MAY BE ATTACHED (M13).
 *
 * ⚠️⚠️ THIS RULE WAS WRITTEN THREE TIMES: twice in this file (stage and the immediate upload) and once in
 * compose's `ccAddFiles`. Three copies of one decision, and they had already drifted — **compose never checked
 * for an empty file.** Pick a 0-byte photo in compose and it was accepted, held, sent, and became an
 * attachment row with no bytes behind it: the exact broken promise this codebase keeps refusing.
 *
 * ⭐ AND THE DRIFT WAS INVISIBLE because each copy was correct on the day it was written. Nothing compares
 * them, nothing fails when they disagree, and the one that matters most is on the most-used screen.
 *
 * ⚠️ THE SIZE MESSAGE IS PART OF THE RULE, NOT DECORATION. Compose's copy said "over 6MB — skipped"; this one
 * names the actual size AND the limit, because "your file is too big" without either number leaves a person
 * guessing how much smaller is small enough.
 *
 * ⚠️ REFUSED HERE, NOT AT THE SERVER. base64 inflates by about a third, so a 9 MB file becomes a 12 MB request
 * that is read, encoded and posted in full before the 413 comes back — on a phone connection that is a long
 * wait for a rejection that was knowable before the first byte moved.
 *
 * Returns true if the file may proceed; toasts and returns false if not.
 */
function cbAttachAccept(file) {
  if (!file) return false;
  if (file.size > CBATT.maxBytes) {
    toast('"' + file.name + '" is ' + cbAttachSize(file.size) + ' — the limit is ' + cbAttachSize(CBATT.maxBytes) + '. Send a smaller copy.');
    return false;
  }
  /* ⚠️ A 0-BYTE FILE IS NOT A SMALL FILE. It uploads happily and produces an attachment that opens to nothing —
     worse than a refusal, because it looks like evidence was sent. */
  if (!file.size) {
    toast('"' + file.name + '" is empty');
    return false;
  }
  return true;
}

/**
 * Open a native file picker and resolve with the chosen File (or null).
 *
 * ⚠️ CREATED, CLICKED, AND THROWN AWAY rather than rendered as a hidden <input> beside the button. These screens
 * repaint by replacing innerHTML wholesale; an input living in that markup is destroyed mid-dialogue on any
 * repaint that happens while the picker is open, and its change event never arrives.
 *
 * ⚠️ SINGLE FILE, ON PURPOSE — see "deliberately skipped" in the handover. The 'cancel' event resolves null so
 * the caller is not left holding a promise that never settles; browsers without it simply leave the promise
 * pending, which is harmless (the closure is collected with the page).
 */
function cbAttachChoose() {
  return new Promise(function (resolve) {
    var input = document.createElement('input');
    input.type = 'file';
    input.style.cssText = 'position:fixed;inset-inline-start:-9999px;width:1px;height:1px';
    var done = false;
    function finish(f) {
      if (done) return;
      done = true;
      try {
        input.remove();
      } catch (_) { /* best effort: failing here changes nothing the user sees */ }
      resolve(f || null);
    }
    input.addEventListener('change', function () {
      finish(input.files && input.files[0]);
    });
    input.addEventListener('cancel', function () {
      finish(null);
    });
    (document.body || document.documentElement).appendChild(input);
    input.click(); // inside the button's click handler, so this counts as a user gesture
  });
}
