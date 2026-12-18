// One self-contained page out of Parcel's build: a complete document with its
// own head, so the host serves it as it is instead of inside a base shell.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const at = p => new URL('../' + p, import.meta.url);
const built = ext => readFileSync(at('dist/' + readdirSync(at('dist/')).find(f => f.endsWith(ext))), 'utf8');
const page = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' + readFileSync(at('src/head.html'), 'utf8') +
  '<style>' + built('.css') + '</style>\n</head>\n<body>\n<div id="root"></div>\n<script type="module">' +
  built('.js').replaceAll('</script', '<\\/script') + '</script>\n</body>\n</html>\n';
writeFileSync(at('dist/training-today.html'), page);
console.log('dist/training-today.html', Math.round(page.length / 1024) + ' KB');
