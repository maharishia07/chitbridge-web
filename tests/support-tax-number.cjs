/* the one tax-number formatter (app/helpers.js) for a test that loads one screen file alone: shown(shopReg) -> taxNumberShown(country, number) */
'use strict';
const fs = require('fs');
const path = require('path');
module.exports = (shopReg) => {
  const helpers = fs.readFileSync(path.join(__dirname, '..', 'public/app/helpers.js'), 'utf8');
  const from = helpers.indexOf('function taxNumberReader(');
  const to = helpers.indexOf('\n}', helpers.indexOf('function taxNumberShown(')) + 2;
  return new Function('shopReg', helpers.slice(from, to) + '\nreturn taxNumberShown;')(shopReg);
};
