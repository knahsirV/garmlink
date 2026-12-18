// One self-contained page out of Vite's build: a complete document with its
// own head, so the host serves it as it is instead of inside a base shell.
import { readFileSync, writeFileSync } from 'node:fs';
const at = p => new URL('../' + p, import.meta.url);
const built = readFileSync(at('dist/index.html'), 'utf8');
const one = (re, what) => { const m = built.match(re); if (!m) throw new Error('No inlined ' + what + ' in dist/index.html'); return m[1]; };
const css = one(/<style[^>]*>([\s\S]*?)<\/style>/, 'stylesheet');
const js = one(/<script type="module"[^>]*>([\s\S]*?)<\/script>/, 'script');
const page = '<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' + readFileSync(at('src/head.html'), 'utf8') +
  '<style>' + css + '</style>\n</head>\n<body>\n<div id="root"></div>\n<script type="module">' +
  js.replaceAll('</script', '<\\/script') + '</script>\n</body>\n</html>\n';
writeFileSync(at('dist/training-today.html'), page);
console.log('dist/training-today.html', Math.round(page.length / 1024) + ' KB');
