// Turns the downloaded repo files in data/ into one object per game, cross-checking them on the way.
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(import.meta.dirname, '..', 'data');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const json = f => JSON.parse(read(f));
const must = (ok, msg) => { if (!ok) throw new Error('Data check failed: ' + msg); };
const count = o => Object.keys(o).length;
const tsv = f => read(f).trim().split(/\r?\n/).slice(1).map(l => l.split('\t').map(Number));

/** Rows of the markdown table under a heading, header row first. */
function table(md, title) {
  const i = md.findIndex(l => l.trim() === title);
  must(i >= 0, title);
  const rows = [];
  for (let j = i + 1; j < md.length && !md[j].startsWith('#'); j++) if (md[j].startsWith('|')) rows.push(md[j].split('|').slice(1, -1).map(s => s.trim()));
  return rows;
}
/** Later files override earlier ones by skill name, as the fusion tool does. */
function mergeSkills(...files) {
  const byName = {};
  for (const f of files) for (const row of Object.values(f)) byName[row.a[0]] = row;
  return Object.fromEntries(Object.values(byName).map((row, i) => [i, row]));
}

/** Effect text the way the fusion tool builds it (skill-importer.ts), spelled out a little more. */
const EFFECTS = json('skill-effects.json');
function effectText({ b, c }) {
  const [, , power, min, max, acc, crit, mod] = b, [effect, cond] = c;
  const amount = String(mod < 1000 ? mod : +((mod - 1000) / 100).toFixed(2));
  const parts = [power ? power + ' power' : '', min !== max ? min + '-' + max + ' hits' : max > 1 ? max + ' hits' : '',
    acc === 0 || (acc >= 90 && acc <= 110) ? '' : acc + '% accuracy', crit > 5 ? crit + '% crit' : '',
    cond === '-' ? '' : (cond.startsWith('FMT') ? EFFECTS[cond.slice(3)] : cond).replace('$1', amount).replace('$2', effect)].filter(Boolean).join(', ');
  return parts ? parts[0].toUpperCase() + parts.slice(1) + '.' : 'No effect listed.';
}

/** Checks shared by every game, then the common shape the engine reads. */
function pack(game) {
  const { personas, skills, chart, specials, unlocks, config, capTable } = game;
  const known = new Map(Object.values(skills).map(s => [s.a[0], s]));
  const used = new Set(Object.values(personas).flatMap(p => Object.keys(p.skills).concat(p.trait || [])));
  const descriptions = {};
  for (const s of used) {
    must(known.has(s), game.id + ' skill row for ' + s);
    const cond = known.get(s).c[1];
    must(!cond.startsWith('FMT') || EFFECTS[cond.slice(3)], game.id + ' effect format ' + cond);
    descriptions[s] = (game.descriptions || {})[s] || effectText(known.get(s));
  }
  for (const [n, p] of Object.entries(personas)) {
    must(config.inheritTypes[p.inherits], game.id + ' inherit type of ' + n);
    must(chart.races.includes(p.race), game.id + ' arcana of ' + n);
  }
  for (const [r, l] of Object.entries(specials)) must(personas[r] && l.every(i => personas[i]), game.id + ' special recipe ' + r);
  chart.table.forEach((row, i) => must(row.length === i + 1 && row.every(r => r === '-' || chart.races.includes(r)), game.id + ' chart row ' + chart.races[i]));
  const dlc = unlocks.filter(u => u.category === 'Downloadable Content').flatMap(u => Object.keys(u.conditions)).flatMap(k => k.split(','));
  for (const n of unlocks.flatMap(u => Object.keys(u.conditions)).flatMap(k => k.split(','))) must(personas[n], game.id + ' unlock name ' + n);
  return { ...game, descriptions, prereqs: game.prereqs || {}, capTable,
    expected: { personas: count(personas), skills: count(skills), chartRows: chart.table.length, specials: Object.values(specials).filter(l => l.length).length, dlc: dlc.length } };
}
const pickConfig = c => ({ inheritElems: c.inheritElems, inheritTypes: c.inheritTypes, resistElems: c.resistElems });

function loadP3() {
  const d = f => json('p3r/' + f), chart = d('fusion-chart.json'), comp = d('comp-config.json'), md = read('p3r/combat.md').split(/\r?\n/);

  const capTable = table(md, '#### Inheritable Skill Count').slice(2).map(r => r.map(Number));
  const tsvCaps = tsv('p3r/SkillLimitDataAsset.tsv').filter(r => r[1]);
  const capOf = (t, n) => t.reduce((c, [min, max]) => n >= min ? max : c, 0);
  for (let n = 1; n < 60; n++) must(capOf(capTable, n) === capOf(tsvCaps, n), 'inherit cap at ' + n);

  // Skill descriptions: every "#### Xxx Skills" table in combat.md.
  const descriptions = {};
  for (const l of md) {
    if (!/^#### \w+ Skills$/.test(l.trim())) continue;
    const rows = table(md, l.trim()), at = rows[0].indexOf('Description'), nm = rows[0].indexOf('Name');
    if (at >= 0) for (const r of rows.slice(2)) descriptions[r[nm]] = r[at];
  }

  // Inherit types: comp-config.json against the table in combat.md.
  const types = table(md, '#### Inheritance Types'), head = types[0], typeDiffs = [];
  const col = { sla: 'Sl', str: 'St', pie: 'Pi', fir: 'Fi', ice: 'Ic', ele: 'El', win: 'Wi', lig: 'Li', dar: 'Da', ail: 'Ch', rec: 'Re', sup: 'Su' };
  for (const r of types.slice(2)) {
    const key = r[0].replace(' ', ''), code = comp.inheritTypes[key[0].toLowerCase() + key.slice(1)];
    must(code, 'inherit type ' + r[0]);
    comp.inheritElems.forEach((e, i) => { if ((r[head.indexOf(col[e])] === 'O') !== (code[i] === '1')) typeDiffs.push(r[0] + ' / ' + e); });
    if ((r[head.indexOf('Al')] === 'O') !== (r[0] !== 'None')) typeDiffs.push('Almighty column for ' + r[0]);
  }
  must(!typeDiffs.length, 'inherit types differ: ' + typeDiffs.join(', '));

  // Fusion chart against the raw NormalSpread table.
  const spread = tsv('p3r/NormalSpreadDataAsset.tsv'), ids = {}, chartDiffs = [];
  chart.table.forEach((row, i) => row.forEach((r, j) => {
    if (i === j) return;
    const raw = spread[j][i] || 0;
    if (!(raw in ids)) ids[raw] = r;
    if (ids[raw] !== r) chartDiffs.push(chart.races[i] + ' x ' + chart.races[j] + ': json ' + r + ', raw ' + ids[raw]);
  }));
  must(!chartDiffs.length, 'chart differs: ' + chartDiffs.join('; '));

  const shared = { short: 'P3R', levelRule: 'current', chart, specials: d('special-recipes.json'), config: pickConfig(comp), capTable, descriptions };
  const samples = [['Take-Minakata', 20, 'Omoikane', 7, 'Rakshasa'], ['Matador', 22, 'Valkyrie', 10, 'Rakshasa'], ['Rangda', 50, 'Barong', 63, 'Shiva'], ['Pixie', 2, 'Pixie', 9, null]];
  const base = d('skill-data.json'), aeg = f => json('p3e/aeg-' + f + '.json');
  return {
    p3r: pack({ ...shared, id: 'p3r', name: 'Persona 3 Reload', personas: d('demon-data.json'), skills: mergeSkills(base), unlocks: d('demon-unlocks.json'), party: d('party-data.json'), samples,
      folder: 'p3r', files: { personas: 'demon-data.json', skills: 'skill-data.json', unlocks: 'demon-unlocks.json', party: 'party-data.json', chart: 'fusion-chart.json', specials: 'special-recipes.json', rules: 'docs/p3r/combat.md' } }),
    p3e: pack({ ...shared, id: 'p3e', name: 'Episode Aigis', personas: aeg('demon-data'), skills: mergeSkills(base, aeg('skill-data')), unlocks: aeg('demon-unlocks'), party: aeg('party-data'), samples,
      folder: 'p3r', files: { personas: 'aeg-demon-data.json', skills: 'skill-data.json, aeg-skill-data.json', unlocks: 'aeg-demon-unlocks.json', party: 'aeg-party-data.json', chart: 'fusion-chart.json', specials: 'special-recipes.json', rules: 'docs/p3r/combat.md' } })
  };
}

function loadP5R() {
  const d = f => json('p5r/' + f), md = read('p5r/metaverse.md').split(/\r?\n/);
  must(md.some(l => l.includes('Result determined by ingredient arcana combo and average base level')), 'P5R base level rule');
  must(md.some(l => l.includes('Rank up or down normal ingredient based on current level')), 'P5R treasure demon rule');
  const capTable = table(md, '##### Inherited Skill Slots').slice(2).map(([range, max]) => [parseInt(range, 10), +max]);
  const treasure = d('roy-element-chart.json');
  must(treasure.table.length === treasure.races.length && treasure.table.every(r => r.length === treasure.elems.length), 'treasure chart size');
  return { p5r: pack({ id: 'p5r', short: 'P5R', name: 'Persona 5 Royal', levelRule: 'base', capTable, treasure,
    personas: d('roy-demon-data.json'), skills: mergeSkills(d('skill-data.json'), d('roy-skill-data.json')), chart: d('roy-fusion-chart.json'), specials: d('roy-special-recipes.json'),
    unlocks: d('roy-demon-unlocks.json'), prereqs: d('roy-fusion-prereqs.json'), party: d('roy-party-data.json'), config: pickConfig(d('comp-config.json')),
    // Cross arcana, the same pair trained, same arcana, treasure up, treasure down, special pair. test/engine.test.mjs checks the rules behind them against the fusion tool's own code.
    samples: [['Pixie', 2, 'Agathion', 3, 'Genbu'], ['Pixie', 50, 'Agathion', 50, 'Genbu'], ['Eligor', 16, 'Thoth', 36, 'Setanta'], ['Berith', 9, 'Regent', 10, 'Orobas'],
      ['Orthrus', 21, 'Stone of Scone', 20, 'Inugami'], ['Belial', 82, 'Nebiros', 74, 'Alice']],
    folder: 'p5', files: { personas: 'roy-demon-data.json', skills: 'skill-data.json, roy-skill-data.json', unlocks: 'roy-demon-unlocks.json', party: 'roy-party-data.json', chart: 'roy-fusion-chart.json',
      specials: 'roy-special-recipes.json', treasure: 'roy-element-chart.json', rules: 'docs/p5r/metaverse.md' } }) };
}

export const loadData = () => ({ ...loadP3(), ...loadP5R() });
