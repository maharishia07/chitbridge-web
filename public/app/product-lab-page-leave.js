/* app/product-lab-page-leave.js — Product Lab leave rule: the page's own code.
 * ID        PLB001
 * OWNER     cb-catalogue
 * RISK      plain
 * OWNS      the one-browser-one-shop leave rule of the page
 * CALLED BY product-lab.html (<script src>, same place the inline script sat)
 * FLOW      page loads → this file runs as the inline script did
 * CARD      29-qa-test-tooling-ux-locale-and-design-system/product-lab
 * ⚠️ A CLASSIC SCRIPT, NOT A MODULE: its top-level names are the page's shared globals, exactly as when they sat inline.
 */
CBOnePerson.attach({
  quiet: true,
  who: (function () {
    var w = CBOnePerson.stored();
    return function () {
      return w;
    };
  })(),
  label: function () {
    return 'The Product Lab';
  },
  onLeave: function (by) {
    location.replace('/?left=' + encodeURIComponent(by || ''));
  },
  onWipe: function () {
    location.replace('/?cleaned=1');
  }
});
