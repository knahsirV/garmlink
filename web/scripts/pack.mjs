// One self-contained page out of Parcel's build, in the form the artifact host
// expects: no <html>, <head> or <body>, because the host adds those.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const at = p => new URL('../' + p, import.meta.url);
const built = ext => readFileSync(at('dist/' + readdirSync(at('dist/')).find(f => f.endsWith(ext))), 'utf8');
const page = readFileSync(at('src/head.html'), 'utf8') + '<style>' + built('.css') + '</style>\n<div id="root"></div>\n<script type="module">' +
  built('.js').replaceAll('</script', '<\\/script') + '</script>\n';
writeFileSync(at('dist/training-today.html'), page);
console.log('dist/training-today.html', Math.round(page.length / 1024) + ' KB');
