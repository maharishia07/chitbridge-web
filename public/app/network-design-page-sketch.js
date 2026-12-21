/* app/network-design-page-sketch.js — Network Lab sketch rows: the page's own code.
 * ID        NLB001
 * OWNER     cb-network
 * RISK      plain
 * OWNS      the Network Lab sketch rows (SKETCH_ROWS) and labPaint
 * CALLED BY network-design.html (<script src>, same place the inline script sat)
 * FLOW      page loads → this file runs as the inline script did
 * CARD      network-and-trade/network-design
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
/* the Network Lab sketch — sample rows only; the server's validate answers, this page decides nothing about what would break */
var SKETCH_ROWS = [
  { name: 'Clothing', owned: true, ref: '' },
  { name: 'Shoes', owned: true, ref: '' }
];
/** draw the lab frame around the network sketch */
function labPaint() {
  document.getElementById('labRows').innerHTML = SKETCH_ROWS.map(function (item, index) {
    return (
      '<div class="row"><input data-cbsid="NLB001-I01" class="nm" value="' +
      esc(item.name) +
      '" placeholder="Name" oninput="SKETCH_ROWS[' +
      index +
      '].name=this.value" data-testid="lab-name-' +
      index +
      '">' +
      (item.owned
        ? '<span class="s" style="font-size:12px;color:var(--grey)">your store</span>'
        : '<input data-cbsid="NLB001-I02" value="' +
          esc(item.ref) +
          '" placeholder="their handle, e.g. shop.handle" oninput="SKETCH_ROWS[' +
          index +
          '].ref=this.value" data-testid="lab-ref-' +
          index +
          '">') +
      '<button data-cbsid="NLB001-B01" type="button" onclick="SKETCH_ROWS.splice(' +
      index +
      ',1);labPaint()" aria-label="Remove">✕</button></div>'
    );
  }).join('');
}
function labAdd(own) {
  SKETCH_ROWS.push({ name: '', owned: own, ref: '' });
  labPaint();
}
document.addEventListener('DOMContentLoaded', labPaint);
