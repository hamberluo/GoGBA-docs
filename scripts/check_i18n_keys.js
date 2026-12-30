// Every language dictionary must carry the same keys.
//
// A missing key throws nothing: the page keeps the text written in its HTML,
// visible only by switching to that language and opening that page.
const fs = require('fs');
const vm = require('vm');

const supported = fs.readFileSync('js/i18n.js', 'utf8').match(/SUPPORTED = \[([^\]]+)\]/)[1]
  .split(',').map((s) => s.trim().replace(/'/g, ''));

const window = {};
for (const lang of supported) {
  vm.runInNewContext(fs.readFileSync(`js/i18n/${lang}.js`, 'utf8'), { window });
}
const dicts = window.GoGBADict;

const [base, ...rest] = supported;
let bad = false;
for (const lang of rest) {
  const missing = Object.keys(dicts[base]).filter((k) => !(k in dicts[lang]));
  const extra = Object.keys(dicts[lang]).filter((k) => !(k in dicts[base]));
  if (missing.length) {
    console.error(`✗ i18n/${lang}.js missing keys: ${missing.slice(0, 5).join(', ')}`);
    bad = true;
  }
  if (extra.length) {
    console.error(`✗ i18n/${lang}.js extra keys: ${extra.slice(0, 5).join(', ')}`);
    bad = true;
  }
}
process.exit(bad ? 1 : 0);
