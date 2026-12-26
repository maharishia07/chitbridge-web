/* app/cap-readiness-renew.js — Trade readiness, the upload box's helpers: the evidence a save records, what it takes away, and the link "?renew=".
 * ID        LIB103
 * OWNER     cb-compliance
 * OWNS      rdPaper · rdKeptRef · rdEvidence · rdSave · rdRenewAsked, and the sentence in the box when a save would take "Verified at source" away
 * CALLED BY app/cap-readiness.js (readinessScreen · gatherReadiness · submitGather); loaded first through CAP_WITH.readiness (app.html)
 * FLOW      box filled ──▶ a verified paper with no file and no other number keeps its stored reference, so the server keeps the check (CMP-62);
 *           anything else makes a new evidence record. /app.html?renew=standard|doc|title ──▶ the paper is read ──▶ its box ──▶ the address forgets it
 * CARD      21-compliance-attestation-and-trade/README
 * RISK      a kept check must stay on the same number only
 */
'use strict';
/** the paper as the page holds it, from the lane's list or the shop's own */
function rdPaper(standard, doc) {
  var held = [].concat((UI.laneRd && UI.laneRd.clearances) || [], (UI.readiness && UI.readiness.clearances) || []);
  return held.filter(function (item) { return item.standard === standard && item.doc === doc; })[0];
}
/** the stored reference to send back, or null when this save is a new record: kept for a verified paper with no file chosen and no number typed, or the stored one */
function rdKeptRef(paper, file, typed) {
  if (!paper || !paper.verified_at || !paper.evidence_ref || file) return null;
  var plain = function (text) { return String(text).replace(/\s+/g, '').toUpperCase(); };
  return !typed || plain(typed) === plain(paper.evidence_ref) ? paper.evidence_ref : null;
}
/** the evidence this save records: the stored reference when nothing changed, else a new chit of the shop's own carrying the file */
async function rdEvidence(gathering, typed, file) {
  var kept = rdKeptRef(rdPaper(gathering.standard, gathering.doc), file, typed);
  if (kept) return { ref: kept, attached: false };
  // a SELF-CHIT is the evidence record on the rail (governed + provenanced like any chit); the file is put on it, best effort
  var subject = 'Clearance — ' + (gathering.title || gathering.doc) + (typed ? ' (' + typed + ')' : '');
  var reply = await api('createChit', { body: { recipients: [{ name: 'self', role: 'to' }], manual_subject: subject, subject: subject, purpose: 'general', line_items: [] } });
  var chitId = reply && reply.chit_id;
  return { ref: chitId || typed || 'recorded', attached: await gatherAttach(chitId, file) };
}
/** the save: the evidence, then the clearance. What is said after is the server's own answer; only a file that did not go is the page's to add. A refusal is thrown to the box */
async function rdSave(gathering, typed, file, validUntil) {
  var evidence = await rdEvidence(gathering, typed, file);
  var said = await api('readinessGather', { body: { standard_key: gathering.standard, doc_key: gathering.doc, evidence_ref: evidence.ref, valid_until: validUntil, status: 'gathered' } });
  var words = (said && said.message) || '';
  if (file && !evidence.attached) words = words + '. The document did not go. Attach it again from the clearance.';
  if (words && typeof toast === 'function') toast(words);
}
/** says, before the save, that what is filled in takes "Verified at source" away; nothing when it does not */
function rdShowLoss() {
  var slot = document.getElementById('gd_lose'), gathering = UI.rdGather;
  if (!slot || !gathering) return;
  var paper = rdPaper(gathering.standard, gathering.doc), chooser = document.getElementById('gd_file');
  var file = chooser && chooser.files && chooser.files[0], typed = ((document.getElementById('gd_ref') || {}).value || '').trim();
  slot.textContent = paper && paper.verified_at && !rdKeptRef(paper, file, typed) ? 'Saving this takes "Verified at source" away until it is verified again.' : '';
}
if (typeof document !== 'undefined' && document.addEventListener) {
  ['input', 'change'].forEach(function (kind) {
    document.addEventListener(kind, function (event) { if (/^gd_(ref|file)$/.test((event.target || {}).id || '')) rdShowLoss(); });
  });
}
/** ?renew=standard|doc|title (To do and Risk & Compliance): the paper is read, then its upload box opens, once; a paper that cannot be read opens no box */
async function rdRenewAsked() {
  var asked = /[?&]renew=([^&#]+)/.exec(location.search);
  if (!asked) return;
  var paper = decodeURIComponent(asked[1]).split('|');
  history.replaceState(null, '', location.pathname + location.hash);
  try {
    UI.readiness = await api('readinessOwn');
  } catch (failure) {
    var words = 'The paper could not be read. Open it again from Trade ready.';
    if (typeof toast === 'function') toast(typeof cbRefusalSaid === 'function' ? cbRefusalSaid(failure, words) : words);
    return;
  }
  if (!rdPaper(paper[0], paper[1])) UI.readiness.clearances = (UI.readiness.clearances || []).concat({ standard: paper[0], doc: paper[1], title: paper[2] });
  gatherReadiness(paper[0], paper[1]);
}
