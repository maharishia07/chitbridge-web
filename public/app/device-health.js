/* app/device-health.js — how a connector or a device is doing, written one way (moved out of helpers.js, unchanged).
 * ID        CMP103
 * OWNER     cb-ux-locale
 * RISK      plain
 * OWNS      healthColor(health) · healthDot(health) · sigLabel(signal) · timeAgo(moment)
 * CALLED BY cap-connector.js · cap-workforce.js (both loaded by app.html when first used)
 * FLOW      a health or signal word → the dot, colour or label shown beside the connector; a moment → "2m ago"
 */
/* R5: connector/device health — ONE source (colour · dot · signal), was duplicated across cap-connector + cap-workforce. */
function healthColor(h) {
  return { live: 'var(--ok-3)', slow: 'var(--warn-2)', offline: 'var(--disp)' }[h] || 'var(--grey-4)';
}
function healthDot(h) {
  return '<span title="' + esc(h || '') + '" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + healthColor(h) + '"></span>';
}
function sigLabel(s) {
  if (s === 'no_signal') return '<span style="color:var(--disp);font-weight:700;font-size:var(--fs-1)">○ no signal</span>';
  if (s === 'live') return '<span style="color:var(--ok-3);font-weight:700;font-size:var(--fs-1)">● live</span>';
  if (s === 'slow') return '<span style="color:#c9962a;font-weight:700;font-size:var(--fs-1)">◐ slow</span>';
  return '<span style="color:var(--grey-4);font-weight:700;font-size:var(--fs-1)">○ silent</span>';
}
/* R6: relative time ("2m ago") — was cap-workforce._ago; a generic leaf now (reusable in folders/inbox/etc). */
function timeAgo(ts) {
  if (!ts) return '';
  var seconds = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (seconds < 0) seconds = 0;
  if (seconds < 60) return seconds + 's ago';
  var minutes = Math.floor(seconds / 60);
  if (minutes < 60) return minutes + 'm ago';
  var hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + 'h ago';
  return Math.floor(hours / 24) + 'd ago';
}
