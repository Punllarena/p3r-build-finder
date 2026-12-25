// node build.mjs -> p3r-build-finder.html (open directly) and dist/artifact.html (same page without the document shell).
import fs from 'node:fs';
import path from 'node:path';
import { loadData } from './src/data.mjs';
const root = import.meta.dirname, src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');

const GAMES = loadData();
const META = { tool: '69a512555d3e1454b729085d83e81d84cdab3818', fetched: '2026-12-25' };

// Episode Aigis shares its chart, recipes and rules with Persona 3 Reload, so ship those once.
const shared = Object.keys(GAMES.p3e).filter(k => JSON.stringify(GAMES.p3e[k]) === JSON.stringify(GAMES.p3r[k]));
const aigis = Object.fromEntries(Object.entries(GAMES.p3e).filter(([k]) => !shared.includes(k)));

// Element icons: the fusion tool's sprite sheet, with the same element-to-sprite mapping as its stylesheet.
const SPRITE = { sla: 'swo', str: 'phy', pie: 'gun', phy: 'phy', gun: 'gun', fir: 'fir', ice: 'ice', ele: 'ele', win: 'win', psy: 'psy', nuk: 'nuk', lig: 'lig', ble: 'lig', dar: 'per-dar', cur: 'per-dar',
  alm: 'per-alm', ail: 'per-ail', rec: 'per-rec', sup: 'per-sup', pas: 'per-pas', tra: 'per-tra' };
const LIGHTER = { blueviolet: '#b27bff', royalblue: '#7d9bff', teal: '#3fb8b0' }; // too dark on this background
const sheet = src('icons/elem-sprites.svg');
const icons = Object.entries(SPRITE).map(([elem, id]) => {
  const [, color, symbol] = sheet.match(new RegExp(`<use id="${id}" color="([^"]+)" href="#([^"]+)"`));
  const [, shape] = sheet.match(new RegExp(`<symbol id="${symbol}">([\\s\\S]*?)</symbol>`));
  return { symbol: `<symbol id="e-${elem}" viewBox="0 0 256 256">${shape.trim()}</symbol>`, rule: `.e-${elem}{color:${LIGHTER[color] || color}}` };
});

const faces = [['Barlow', 400, 'normal'], ['Barlow', 600, 'normal'], ['Barlow Condensed', 600, 'normal'], ['Barlow Condensed', 700, 'italic']].map(([f, w, s]) =>
  `@font-face{font-family:"${f}";font-weight:${w};font-style:${s};font-display:swap;src:url(data:font/woff2;base64,${
    fs.readFileSync(path.join(root, 'fonts', `${f.replace(' ', '')}-${w}-${s}.woff2`)).toString('base64')}) format("woff2")}`).join('\n');
const strip = js => js.replace(/^if \(typeof module.*$/m, '');
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');

const head = `<title>P3R Build Finder</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="Fusion-legal builds for Persona 3 Reload, Episode Aigis and Persona 5 Royal.">
<style>
${src('style.css')}
${icons.map(i => i.rule).join('\n')}
[hidden]{display:none!important}
/* Barlow and Barlow Condensed, SIL Open Font License 1.1 */
${faces}
</style>`;
const body = `${src('page.html').replace('<!--ELEMENT ICONS-->', () => icons.map(i => i.symbol).join('\n'))}
<script>
const META = ${json(META)};
const GAMES = ${json({ p3r: GAMES.p3r, p3e: aigis, p5r: GAMES.p5r })};
for (const k of ${json(shared)}) GAMES.p3e[k] = GAMES.p3r[k];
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
