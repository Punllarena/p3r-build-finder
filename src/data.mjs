// Turns the downloaded repo files in data/ into the object the app bundles, cross-checking them on the way.
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(import.meta.dirname, '..', 'data');
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const json = f => JSON.parse(read(f));
const must = (ok, msg) => { if (!ok) throw new Error('Data check failed: ' + msg); };

export function loadData() {
  const personas = json('demon-data.json'), skills = json('skill-data.json'), chart = json('fusion-chart.json');
  const specials = json('special-recipes.json'), unlocks = json('demon-unlocks.json'), party = json('party-data.json');
  const comp = json('comp-config.json'), enemies = json('enemy-data.json'), md = read('combat.md').split(/\r?\n/);
  const cells = l => l.split('|').slice(1, -1).map(s => s.trim());
  const section = title => {
    const i = md.findIndex(l => l.trim() === title);
    must(i >= 0, title);
    const rows = [];
    for (let j = i + 1; j < md.length && !md[j].startsWith('#'); j++) if (md[j].startsWith('|')) rows.push(cells(md[j]));
    return rows;
  };

  const capTable = section('#### Inheritable Skill Count').slice(2).map(r => r.map(Number));
  const tsvCaps = read('SkillLimitDataAsset.tsv').trim().split(/\r?\n/).slice(1).map(l => l.split('\t').map(Number)).filter(r => r[1]);
  const capOf = (t, n) => t.reduce((c, [min, max]) => n >= min ? max : c, 0);
  for (let n = 1; n < 60; n++) must(capOf(capTable, n) === capOf(tsvCaps, n), 'inherit cap at ' + n);

  // Skill descriptions: every "#### Xxx Skills" table in combat.md.
  const descriptions = {};
  for (const l of md) {
    if (!/^#### \w+ Skills$/.test(l.trim())) continue;
    const rows = section(l.trim()), at = rows[0].indexOf('Description'), nm = rows[0].indexOf('Name');
    if (at >= 0) for (const r of rows.slice(2)) descriptions[r[nm]] = r[at];
  }
  const known = new Set(Object.values(skills).map(s => s.a[0]));
  const used = new Set(Object.values(personas).flatMap(p => Object.keys(p.skills)));
  for (const s of used) { must(known.has(s), 'skill row for ' + s); must(descriptions[s], 'description for ' + s); }
  for (const s of Object.keys(descriptions)) if (!used.has(s)) delete descriptions[s];

  // Inherit types: comp-config.json against the table in combat.md.
  const types = section('#### Inheritance Types'), head = types[0];
  const col = { sla: 'Sl', str: 'St', pie: 'Pi', fir: 'Fi', ice: 'Ic', ele: 'El', win: 'Wi', lig: 'Li', dar: 'Da', ail: 'Ch', rec: 'Re', sup: 'Su' };
  const typeDiffs = [];
  for (const r of types.slice(2)) {
    const key = r[0].replace(' ', ''), code = comp.inheritTypes[key[0].toLowerCase() + key.slice(1)];
    must(code, 'inherit type ' + r[0]);
    comp.inheritElems.forEach((e, i) => { if ((r[head.indexOf(col[e])] === 'O') !== (code[i] === '1')) typeDiffs.push(r[0] + ' / ' + e); });
    if ((r[head.indexOf('Al')] === 'O') !== (r[0] !== 'None')) typeDiffs.push('Almighty column for ' + r[0]);
  }
  must(!typeDiffs.length, 'inherit types differ: ' + typeDiffs.join(', '));
  for (const [n, p] of Object.entries(personas)) must(comp.inheritTypes[p.inherits], n + ' inherit type');

  // Fusion chart against the raw NormalSpread table.
  const spread = read('NormalSpreadDataAsset.tsv').trim().split(/\r?\n/).slice(1).map(l => l.split('\t').map(Number));
  const ids = {}, chartDiffs = [];
  chart.table.forEach((row, i) => row.forEach((r, j) => {
    if (i === j) return;
    const raw = spread[j][i] || 0;
    if (!(raw in ids)) ids[raw] = r;
    if (ids[raw] !== r) chartDiffs.push(chart.races[i] + ' x ' + chart.races[j] + ': json ' + r + ', raw ' + ids[raw]);
  }));
  must(!chartDiffs.length, 'chart differs: ' + chartDiffs.join('; '));

  const slim = {};
  for (const [n, e] of Object.entries(enemies)) if (e.lvl) slim[n] = [e.lvl, e.area, e.resists, e.boss || / (B|P)$/.test(e.race) ? 1 : 0];
  const count = o => Object.keys(o).length;
  return {
    personas, skills, chart, specials, unlocks, party, descriptions, capTable, enemies: slim,
    config: { inheritElems: comp.inheritElems, inheritTypes: comp.inheritTypes, resistElems: comp.resistElems },
    expected: { personas: count(personas), skills: count(skills), chartRows: chart.table.length, specials: count(specials),
      dlc: count(unlocks.find(u => u.category === 'Downloadable Content').conditions) }
  };
}
