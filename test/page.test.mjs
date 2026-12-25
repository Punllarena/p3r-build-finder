// Drives the built page in headless Chrome over CDP and walks the acceptance checks. Usage: node test/page.test.mjs <shots dir>
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const shots = process.argv[2] || os.tmpdir(), root = path.join(import.meta.dirname, '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'p3r-'));
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--remote-debugging-port=9377', '--no-first-run', '--hide-scrollbars', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tab;
for (let i = 0; i < 60 && !tab; i++) { await sleep(150); try { tab = (await (await fetch('http://127.0.0.1:9377/json')).json()).find(t => t.type === 'page'); } catch { /* starting */ } }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const waiting = new Map(), errors = [], requests = [];
ws.addEventListener('message', m => {
  const d = JSON.parse(m.data);
  if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id); }
  else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  else if (d.method === 'Network.requestWillBeSent' && !/^(data|file|blob):/.test(d.params.request.url)) requests.push(d.params.request.url);
});
const send = (method, params = {}) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async js => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
const size = (width, height, mobile) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: !!mobile });
const shot = async (name, full) => { const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!full }); fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(r.result.data, 'base64')); };
let failed = 0;
const ok = (c, label, extra = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + label + (c ? '' : '  ' + extra)); };

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await size(1440, 1000);
await send('Page.navigate', { url: pathToFileURL(path.join(root, 'p3r-build-finder.html')).href });
await sleep(1200);
await run(`window.set = async (id, v) => { const e = document.getElementById(id); if (e.type === 'checkbox' || e.type === 'radio') { if (e.checked !== v) e.click(); } else { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } await new Promise(r => setTimeout(r, 750)); };
  window.names = () => [...document.querySelectorAll('#personas .nm')].map(x => x.textContent);
  window.pickP = async n => { while (!names().includes(n) && document.getElementById('more-p')) document.getElementById('more-p').click(); [...document.querySelectorAll('.pc')].find(b => b.querySelector('.nm').textContent === n).click(); await new Promise(r => setTimeout(r, 400)); };
  window.row = n => { const i = document.querySelector('[data-s="' + n + '"]'); return i && { text: i.closest('li').innerText.replace(/\\s+/g, ' '), disabled: i.disabled, checked: i.checked }; };
  window.tick = async n => { document.querySelector('[data-s="' + n + '"]').click(); await new Promise(r => setTimeout(r, 300)); };
  window.load = () => document.getElementById('loadout').innerText.replace(/\\s+/g, ' ');
  window.expand = () => { document.querySelectorAll('[data-all]').forEach(b => b.click()); }; 0`);
const fits = () => run(`document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('body *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline' && e.clientWidth > 1).length === 0`);

console.log(await run(`document.getElementById('checks').innerText.replace(/\\n/g, ' ')`));
ok(await run(`document.querySelectorAll('#checks .mark-bad').length === 0 && document.querySelectorAll('#checks li').length === 6`), 'validation strip passes');
await shot('desktop');
let top = await run('names()'); console.log('Lv20 phys boss:', top.join(', '));
ok(['Rakshasa', 'Zouchouten', 'Neko Shogun'].every(n => top.slice(0, 4).includes(n)), 'Lv 20 Physical picks', top.join());
ok(/Legal at Lv 20/.test(await run('load()')), 'opens on a legal build');
await run(`pickP('Rakshasa')`);
let apt = await run(`row('Apt Pupil')`); ok(apt && !apt.disabled && /Archangel Lv 15/.test(apt.text), 'Apt Pupil from Archangel Lv 15 at Lv 20', JSON.stringify(apt));
let bossOrder = await run(`[...document.querySelectorAll('.sk .name')].slice(0, 10).map(x => x.firstChild.textContent)`);
await run(`set('mode-block', true)`);
let blockOrder = await run(`[...document.querySelectorAll('.sk .name')].slice(0, 10).map(x => x.firstChild.textContent)`);
ok(bossOrder.join() !== blockOrder.join(), 'best list changes with the target'); console.log(' boss ', bossOrder.join(', ')); console.log(' block', blockOrder.join(', '));
await run(`set('mode-boss', true)`);

// too many skills for the slots, then for the cap
await run(`document.getElementById('clear').click()`);
await run(`(async () => { expand(); for (const n of ['Apt Pupil', 'Auto Tarukaja', 'Crit Rate Boost']) await tick(n); })()`);
let l = await run('load()'); ok(/Not legal/.test(l) && /makes 9\. A Persona holds 8/.test(l), 'over 8 slots fails with a reason', l.slice(0, 600));
await shot('slots-fail');
await run(`(async () => { document.getElementById('fix-slots').click(); await new Promise(r => setTimeout(r, 500)); })()`);
l = await run('load()'); console.log(' after Keep button:', l.match(/(Legal|Not legal) at Lv \d+/)[0], (l.match(/Step 1.*/) || [''])[0].slice(0, 200));
ok(/Legal at Lv 20/.test(l), 'lowering the kept level fixes the slots', l.slice(0, 900));
const steps = await run(`[...document.querySelectorAll('.step')].map(s => [...s.querySelectorAll('.audit b')].map(b => b.textContent).join())`);
ok(steps.length && steps.every(s => s === 'Result,Levels,Inherit cap,Slots,Inherit type,Sources'), 'every recipe step lists all checks', steps.join(' | '));
await shot('recipe');

await run(`set('level', 8)`); await run(`pickP('Nekomata')`); await run(`document.getElementById('clear').click()`);
await run(`(async () => { expand(); for (const n of ['Dia', 'Bufu', 'Baisudi']) await tick(n); await new Promise(r => setTimeout(r, 900)); })()`);
l = await run('load()'); ok(/3 inherited skills need ingredients that know 9 skills combined/.test(l) && /becomes possible at Lv 15/.test(l), 'too few ingredient skills fails with a reason and cheapest level', l.slice(0, 900));

await run(`set('level', 10)`); await run(`pickP('Valkyrie')`); await run('expand()');
apt = await run(`row('Apt Pupil')`); ok(apt && apt.disabled && /Unlocks at Lv 15/.test(apt.text), 'Lv 10 shows Apt Pupil as unlocks at Lv 15', JSON.stringify(apt)); console.log(' ', apt && apt.text);

await run(`set('level', 1)`); ok((await run('names()')).join() === 'Orpheus', 'Lv 1 shows only Orpheus'); console.log(' ', (await run('load()')).slice(-260)); await shot('level1');
await run(`set('level', 60)`); const has = n => run(`(async () => { while (document.getElementById('more-p')) document.getElementById('more-p').click(); return names().includes('${n}'); })()`);
ok(!await has('Izanagi'), 'DLC off hides Izanagi'); await run(`set('dlc', true)`); ok(await has('Izanagi'), 'DLC on shows Izanagi'); await run(`set('dlc', false)`);
await run(`set('level', '')`); ok(/1 to 99/.test(await run(`document.getElementById('level-err').textContent`)), 'empty level explains itself');

// every archetype, target and a spread of levels: suggested build is verified, nothing throws or overflows
let combos = 0, legal = 0; const bad = [];
for (const lv of [5, 23, 47, 71, 99]) for (const a of ['autosup', 'phys', 'healer', 'elemutil', 'elemspec', 'debuff', 'sp', 'almighty']) for (const m of ['boss', 'block']) {
  const r = await run(`(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); for (const [i, v] of [['arch-${a}'], ['mode-${m}']]) { const e = document.getElementById(i); if (!e.checked) e.click(); } const e = document.getElementById('level'); e.value = ${lv}; e.dispatchEvent(new Event('input', { bubbles: true })); await w(600); return [document.querySelector('.verdict').textContent, document.querySelectorAll('.step .mark-bad').length, document.querySelector('.who .nm').textContent, load()]; })()`);
  combos++; if (/^Legal/.test(r[0]) && !r[1]) legal++; else bad.push([lv, a, m, r[2], r[0], r[3].slice(0, 300)]);
}
ok(legal === combos, `suggested build legal for ${legal} of ${combos} settings`, JSON.stringify(bad.slice(0, 4)));

for (const [w, h, n] of [[1440, 1000, 'wide'], [1100, 900, 'medium'], [820, 1000, 'tablet'], [390, 844, 'phone'], [330, 700, 'small']]) { await size(w, h, w < 500); await sleep(250); ok(await fits(), 'no overflow at ' + w + 'px', await run(`JSON.stringify([...document.querySelectorAll('body *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && getComputedStyle(e).display !== 'inline' && e.clientWidth > 1).slice(0, 5).map(e => e.className + '|' + e.id + '|' + e.tagName + '|' + e.scrollWidth + '>' + e.clientWidth))`)); if (n !== 'small') await shot(n); }
await size(390, 844, true); await run('localStorage.clear()'); await send('Page.reload'); await sleep(1200); await shot('phone1');
await run(`document.getElementById('skills').scrollIntoView()`); await sleep(200); await shot('phone2');
await run(`document.getElementById('jump').click()`); await sleep(300); await shot('phone3');
await run(`document.querySelector('.steps').scrollIntoView()`); await sleep(200); await shot('phone4');
ok(!errors.length, 'no page errors', errors.join('\n')); ok(!requests.length, 'no network requests', requests.join());
console.log(failed ? failed + ' failed' : 'all passed');
ws.close(); chrome.kill(); process.exit(failed ? 1 : 0);
