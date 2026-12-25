// node build.mjs -> p3r-build-finder.html (open directly) and dist/artifact.html (same page without the document shell).
import fs from 'node:fs';
import path from 'node:path';
import { loadData } from './src/data.mjs';
const root = import.meta.dirname, src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');

const DATA = loadData();
DATA.meta = { tool: '69a512555d3e1454b729085d83e81d84cdab3818', fetched: '2026-12-25' };

const faces = [['Barlow', 400, 'normal'], ['Barlow', 600, 'normal'], ['Barlow Condensed', 600, 'normal'], ['Barlow Condensed', 700, 'italic']].map(([f, w, s]) =>
  `@font-face{font-family:"${f}";font-weight:${w};font-style:${s};font-display:swap;src:url(data:font/woff2;base64,${
    fs.readFileSync(path.join(root, 'fonts', `${f.replace(' ', '')}-${w}-${s}.woff2`)).toString('base64')}) format("woff2")}`).join('\n');
const strip = js => js.replace(/^if \(typeof module.*$/m, '');
const json = JSON.stringify(DATA).replace(/</g, '\\u003c');

const head = `<title>P3R Build Finder</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="Fusion-legal Persona 3 Reload builds for a given player level.">
<style>
${src('style.css')}
[hidden]{display:none!important}
/* Barlow and Barlow Condensed, SIL Open Font License 1.1 */
${faces}
</style>`;
const body = `${src('page.html')}
<script>
const DATA = ${json};
${strip(src('engine.js'))}
${strip(src('rank.js'))}
${src('ui.js')}
</script>`;

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'artifact.html'), head + '\n' + body);
fs.writeFileSync(path.join(root, 'p3r-build-finder.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${head}
</head>
<body>
${body}
</body>
</html>
`);
console.log('built', (fs.statSync(path.join(root, 'p3r-build-finder.html')).size / 1024).toFixed(0) + ' KB');
