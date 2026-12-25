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
await size(1440, 900);
await send('Page.navigate', { url: pathToFileURL(path.join(root, 'p3r-build-finder.html')).href });
await sleep(1200);
const helpers = `window.w = ms => new Promise(r => setTimeout(r, ms)); window.$$ = s => [...document.querySelectorAll(s)]; window.flat = s => s.replace(/\\s+/g, ' ').trim();
  window.set = async (id, v) => { const e = document.getElementById(id); if (e.type === 'checkbox' || e.type === 'radio') { if (e.checked !== v) e.click(); } else { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } await w(700); };
  window.names = () => $$('#personas .nm').map(x => x.firstChild.textContent.trim());
  window.pickP = async n => { while (!names().includes(n) && document.getElementById('more-p')) document.getElementById('more-p').click(); $$('.pc')[names().indexOf(n)].click(); await w(350); };
  window.tipText = e => { const d = document.createElement('div'); d.innerHTML = e.closest('[data-tip]').dataset.tip; return flat(d.innerText || d.textContent); };
  window.row = n => { const i = document.querySelector('[data-s="' + n + '"]'); return i && { text: flat(i.closest('li').innerText), tip: tipText(i), disabled: i.disabled, checked: i.checked }; };
  window.expand = () => { for (const id of ['more', 'locked']) { const d = document.getElementById(id); if (d && !d.open) d.querySelector('summary').click(); } };
  window.tick = async n => { document.querySelector('[data-s="' + n + '"]').click(); await w(300); };
  window.build = () => flat(document.getElementById('build').innerText); 0`;
await run(helpers);
const spill = `$$('body *').filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && !/inline$/.test(getComputedStyle(e).display) && e.clientWidth > 1 && !e.closest('.sr, svg'))`;
const fits = () => run(`document.documentElement.scrollWidth <= innerWidth && ${spill}.length === 0`);
const inView = s => run(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`);

ok(await run(`$$('#checks .bad').length === 0 && $$('#checks li').length === 6`), 'data checks pass'); console.log(' ', await run(`flat(document.getElementById('checks').textContent)`));
await shot('desktop');
ok(!/Boss|Tartarus/.test(await run('document.body.innerText')), 'no "Preparing for" control left');
let top = await run('names()'); console.log(' Lv 20 Physical:', top.slice(0, 8).join(', '));
ok(['Rakshasa', 'Zouchouten', 'Neko Shogun'].every(n => top.slice(0, 5).includes(n)), 'Lv 20 Physical picks', top.join());
ok(await run(`document.getElementById('verdict').innerText.trim() === 'Legal'`), 'opens on a legal build');
ok(await inView('.steps') && await inView('.slots'), 'recipe and all slots are visible at 1440 x 900 without scrolling');
await size(1280, 720); ok(await inView('.steps') && await inView('.slots'), 'recipe and all slots are visible at 1280 x 720', await run(`JSON.stringify([document.querySelector('.steps').getBoundingClientRect().bottom, document.querySelector('.slots').getBoundingClientRect().bottom])`)); await shot('laptop'); await size(1440, 900);
await run(`pickP('Rakshasa')`);
let apt = await run(`row('Apt Pupil')`); ok(apt && !apt.disabled && /Archangel Lv 15/.test(apt.tip) && /chance of dealing a critical/.test(apt.tip), 'skill tooltip has description and source', JSON.stringify(apt)); console.log(' ', apt.text, '|', apt.tip);

// a full Persona that learns another skill
await run(`document.getElementById('clear').click()`);
await run(`(async () => { expand(); for (const n of ['Apt Pupil', 'Auto Tarukaja', 'Crit Rate Boost']) await tick(n); })()`);
const slotNames = `$$('.slots li').map(x => (x.querySelector('button > span') || x).textContent)`;
let l = await run('build()'), has8 = await run(slotNames);
ok(/Legal/.test(l) && /learns Getsu-ei/.test(l) && has8.length === 8, 'a full Persona offers a skill to forget', l);
const swapTo = v => run(`(async () => { const s = document.querySelector('.swap select'); s.focus(); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); await w(300); return document.activeElement === document.querySelector('.swap select'); })()`);
ok(await swapTo('Counter'), 'choosing keeps keyboard focus'); has8 = await run(slotNames);
ok(has8.includes('Getsu-ei') && !has8.includes('Counter'), 'forgetting Counter puts Getsu-ei in its slot', has8.join());
await swapTo('Getsu-ei'); has8 = await run(slotNames); ok(!has8.includes('Getsu-ei') && has8.includes('Counter'), 'the new skill can be skipped', has8.join());
await swapTo('Apt Pupil'); ok(/inherit Apt Pupil, then forget it/.test(await run('build()')), 'forgetting an inherited skill warns'); await swapTo('Counter');
const steps = await run(`$$('.step').map(s => [flat(s.querySelector('.audit').innerText), tipText(s.querySelector('.audit')), $$('.ing').length])`);
ok(steps.length && steps.every(s => /Inherits \d of \d.*Slots \d of 8.*Type/.test(s[0]) && ['Result', 'Levels', 'Inherit cap', 'Slots', 'Inherit type', 'Sources'].every(k => s[1].includes(k))), 'each step shows cap, slots and type, with all checks in its tooltip', JSON.stringify(steps)); console.log(' ', steps[0][1]);
await shot('forget');

// tooltips: hover, keyboard, tap, Escape
const at = async (s, type) => { const [x, y] = await run(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); if (type) for (const t of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: t, x, y, button: 'left', clickCount: 1 }); await sleep(450); };
const tipOpen = () => run(`!document.getElementById('tip').hidden`), key = async (k, c) => { for (const t of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: t, key: k, code: k, windowsVirtualKeyCode: c }); await sleep(150); };
await at('.pc'); ok(await tipOpen(), 'hovering a Persona opens its tooltip'); await shot('tip-persona');
ok(await run(`(() => { const r = document.getElementById('tip').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()`), 'tooltip stays on screen');
await key('Escape', 27); ok(!await tipOpen(), 'Escape closes it');
await at('.sk:nth-child(4)'); await shot('tip-skill'); await at('h1'); ok(!await tipOpen(), 'leaving closes it');
await at('#verdict', 'click'); await at('h1'); ok(await tipOpen(), 'a clicked tooltip stays open'); await at('h1', 'click'); ok(!await tipOpen(), 'clicking elsewhere closes it');
await run(`document.querySelector('.ing').focus()`); await key('Tab', 9); ok(await tipOpen() && await run(`document.activeElement.getAttribute('aria-describedby') === 'tip'`), 'keyboard focus opens and describes'); await shot('tip-recipe'); await key('Escape', 27);

// custom archetype
await run(`set('arch-custom', true)`);
ok(await run(`$$('#want-list button').length`) === 3 && await run(`document.querySelector('#build h2').textContent`) === 'Rakshasa', 'Custom starts from the current build');
await run(`document.getElementById('clear').click()`); await sleep(400); ok(await run(`$$('.slots .inh').length`) === 0 && !await run(`document.getElementById('suggest')`), 'Clear empties it, and nothing is suggested');
await run(`set('want', 'Media')`); await run(`set('want', 'tarukaja')`); await run(`(async () => { for (const i of [0, 4]) if (document.getElementById('fav-' + i).checked) document.getElementById('fav-' + i).click(); document.getElementById('fav-3').click(); await w(300); })()`);
const first = await run(`flat(document.querySelector('.pc').innerText)`); ok(/2 of 2 · Ag/.test(first), 'Personas that hold every wanted skill come first', first); console.log(' ', first);
await run(`document.querySelector('.pc').click()`); await sleep(400); ok(/Legal/.test(await run(`document.getElementById('verdict').innerText`)) && await run(`$$('.slots button > span:first-of-type').map(b => b.textContent).filter(s => ['Media', 'Tarukaja'].includes(s)).length`) === 2, 'the build holds the wanted skills', await run('build()'));
await run(`set('want', 'Debilitate')`); l = await run('build()'); ok(/Not legal/.test(l) && /Debilitate unlocks at Lv/.test(l), 'an impossible wish says why', l); await shot('custom');
await run(`(() => { const i = document.getElementById('want'); i.focus(); i.value = 'Nope'; })()`); await key('Enter', 13); await run(`document.getElementById('controls').requestSubmit()`); ok(/No inheritable skill/.test(await run(`document.getElementById('want-err').textContent`)), 'an unknown skill name explains itself');
await run(`document.querySelector('[data-drop="Debilitate"]').click()`); await sleep(300); ok(/Legal/.test(await run(`document.getElementById('verdict').innerText`)), 'removing it makes the build legal again');

// caps, locks, levels, DLC
await run(`set('arch-phys', true)`); await run(`set('level', 8)`); await run(`pickP('Nekomata')`); await run(`document.getElementById('clear').click()`);
await run(`(async () => { expand(); for (const n of ['Dia', 'Bufu', 'Baisudi']) await tick(n); await w(900); })()`);
l = await run('build()'); ok(/3 inherited skills need ingredients that know 9 skills combined/.test(l) && /becomes possible at Lv 15/.test(l), 'too few ingredient skills fails with a reason and cheapest level', l); await shot('cap-fail');
await run(`set('level', 10)`); await run(`pickP('Valkyrie')`); await run('expand()');
apt = await run(`row('Apt Pupil')`); ok(apt && apt.disabled && /Lv 15/.test(apt.text) && /Unlocks at Lv 15 from Archangel/.test(apt.tip), 'Lv 10 locks Apt Pupil until Lv 15', JSON.stringify(apt)); console.log(' ', apt.text);
await run(`set('level', 1)`); ok((await run('names()')).join() === 'Orpheus', 'Lv 1 shows only Orpheus'); console.log(' ', await run('build()'));
await run(`set('level', 60)`); const has = n => run(`(async () => { while (document.getElementById('more-p')) document.getElementById('more-p').click(); return names().includes('${n}'); })()`);
ok(!await has('Izanagi'), 'DLC off hides Izanagi'); await run(`set('dlc', true)`); ok(await has('Izanagi'), 'DLC on shows Izanagi'); await run(`set('dlc', false)`);
await run(`set('level', '')`); ok(/1 to 99/.test(await run(`document.getElementById('level-err').textContent`)), 'empty level explains itself');
await run(`document.getElementById('about-open').click()`); await sleep(200); await shot('about'); ok(await run(`document.getElementById('about').open`), 'data and rules open'); await run(`document.getElementById('about-close').click()`);

// the other two games
await run(`set('game-p3e', true)`); await run(`set('arch-phys', true)`);
ok(await run(`document.title === 'P3R Build Finder' && $$('#checks .bad').length === 0`), 'Episode Aigis loads and its data checks pass'); console.log(' ', (await run('names()')).slice(0, 6).join(', ')); await shot('aigis');
await run(`set('level', 1)`); ok(/from 2 to 99/.test(await run(`document.getElementById('level-err').textContent`)), 'Episode Aigis explains that no Persona exists at Lv 1');
await run(`set('game-p5r', true)`); await run(`set('arch-phys', true)`); await run(`set('level', 30)`);
ok(await run(`document.title === 'P5R Build Finder' && document.querySelector('h1').textContent === 'P5R Build Finder' && $$('#checks .bad').length === 0`), 'Persona 5 Royal loads and its data checks pass'); console.log(' ', (await run('names()')).slice(0, 6).join(', ')); await shot('p5r');
ok(await run(`['Psy', 'Nuke', 'Gun', 'Bless', 'Curse'].every(x => $$('#el option').some(o => o.textContent === x)) && !$$('#el option').some(o => o.textContent === 'Slash')`), 'type filter lists P5R types only');
await run(`pickP('Orthrus')`); ok(/Trait/.test(await run(`tipText(document.getElementById('about-p'))`)), 'P5R tooltips show the trait'); ok(!(await run('names()')).includes('Regent'), 'treasure demons are not listed as builds');
ok(await run(`$$('.audit').every(a => !/Level reached/.test(tipText(a)) || /base levels/.test(tipText(a)))`), 'P5R working uses base levels');
ok(await run(`$$('.ei').length > 20 && $$('.ei').every(i => { const u = i.querySelector('use'), t = document.querySelector(u.getAttribute('href')); return t && t.innerHTML.length > 40 && getComputedStyle(i).color !== getComputedStyle(document.body).color; })`), 'every element icon resolves and has its own colour');
await run(`document.getElementById('clear').click()`); await run(`set('q', 'Regent')`); await sleep(200); const byRegent = await run(`$$('.sk:not(.off) input').map(i => i.dataset.s)`); console.log(' ', 'inheritable from Regent:', byRegent.join(', ')); await run(`set('q', '')`);
await run(`set('game-p3r', true)`); ok(await run(`document.getElementById('level').value !== '30'`), 'each game keeps its own level');

let combos = 0, legal = 0, deep = 0; const wrong = [];
for (const game of ['p3e', 'p5r', 'p3r']) { await run(`set('game-${game}', true)`); for (const lv of [5, 23, 47, 71, 99]) for (const a of ['autosup', 'phys', 'healer', 'elemutil', 'elemspec', 'debuff', 'sp', 'almighty']) {
  const r = await run(`(async () => { const a = document.getElementById('arch-${a}'); if (!a.checked) a.click(); await set('level', ${lv}); const b = document.querySelector('.steps') ? document.querySelector('.steps').getBoundingClientRect().bottom : 0; return [document.getElementById('verdict').innerText.trim(), $$('.step .bad').length, b <= innerHeight, build()]; })()`);
  combos++; if (r[0] === 'Legal' && !r[1]) legal++; else wrong.push([game, lv, a, r[3].slice(0, 200)]); if (r[2]) deep++;
} }
ok(legal === combos, `suggested build legal for ${legal} of ${combos} settings`, JSON.stringify(wrong.slice(0, 4))); console.log(` whole recipe on screen without scrolling at 1440 x 900 in ${deep} of ${combos}`);

await run(`set('arch-custom', true)`);
for (const [ww, h] of [[1920, 1080], [1440, 900], [1180, 800], [1000, 800], [780, 1000], [390, 844], [330, 700]]) { await size(ww, h, ww < 500); await sleep(250); ok(await fits(), 'no overflow at ' + ww + 'px', await run(`JSON.stringify(${spill}.slice(0, 5).map(e => e.className + '|' + e.id + '|' + e.tagName + '|' + e.scrollWidth + '>' + e.clientWidth))`)); if (ww === 1000) await shot('medium'); }
await size(390, 844, true); await run('localStorage.clear()'); await send('Page.reload'); await sleep(1200); await run(helpers); await shot('phone1');
await run(`document.getElementById('jump').click()`); await sleep(300); await shot('phone2');
await run(`document.getElementById('skills').scrollIntoView()`); await sleep(200); await shot('phone3');
ok(!errors.length, 'no page errors', errors.join('\n')); ok(!requests.length, 'no network requests', requests.join());
console.log(failed ? failed + ' failed' : 'all passed');
ws.close(); chrome.kill(); process.exit(failed ? 1 : 0);
