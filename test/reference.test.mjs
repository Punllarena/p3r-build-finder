// Compares our fusion results with the fusion tool's own code, vendored unmodified in test/reference/ (The Unlicense).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, stripTypeScriptTypes } from 'node:module';
import { loadData } from '../src/data.mjs';
const { createEngine } = createRequire(import.meta.url)('../src/engine.js');
const GAMES = loadData();

const load = async f => {
  const ts = fs.readFileSync(path.join(import.meta.dirname, 'reference', f + '.ts'), 'utf8').replace(/^import .*$/gm, ''); // imports are types only
  return import('data:text/javascript,' + encodeURIComponent(stripTypeScriptTypes(ts)));
};
const { fuseWithDiffRace, fuseWithElement } = await load('smt-nonelem-fusions');
const { fuseWithSameRace } = await load('per-nonelem-fusions');
const { splitWithTreasure } = await load('per-nonelem-fissions');

/** The slice of the tool's Compendium and FusionChart that those functions call. */
function mock(DATA, E, dlc) {
  const U = E.usable(dlc), elems = DATA.treasure ? DATA.treasure.elems : [], at = {};
  for (const p of U) at[p.race + p.lvl] = p.name;
  const lvls = (race, ok) => U.filter(p => p.race === race && ok(p)).map(p => p.lvl).sort((a, b) => a - b);
  const isResult = p => !(p.name in DATA.specials), isIngredient = p => !elems.includes(p.name);
  const { races, table } = DATA.chart, fusions = Object.fromEntries(races.map(r => [r, {}]));
  table.forEach((row, i) => row.forEach((r, j) => { if (i !== j && r !== '-') { fusions[races[i]][races[j]] = r; fusions[races[j]][races[i]] = r; } }));
  return [{
    getDemon: n => E.byName[n], getResultDemonLvls: r => lvls(r, isResult), getIngredientDemonLvls: r => lvls(r, isIngredient), reverseLookupDemon: (r, l) => at[r + l],
    reverseLookupSpecial: n => Object.keys(DATA.specials).filter(k => DATA.specials[k].includes(n) && U.includes(E.byName[k])), getSpecialNameEntries: n => DATA.specials[n] || []
  }, {
    lvlModifier: .5, getRaceFusions: r => fusions[r],
    getElemModifiers: r => elems.reduce((o, e, i) => { const k = DATA.treasure.table[DATA.treasure.races.indexOf(r)][i]; (o[k] = o[k] || []).push(e); return o; }, {})
  }];
}

for (const [id, DATA] of Object.entries(GAMES)) for (const dlc of [false, true]) test(id + (dlc ? ' with DLC' : '') + ' matches the fusion tool at base levels', () => {
  const E = createEngine(DATA), [comp, chart] = mock(DATA, E, dlc);
  let same = 0, clamped = 0, self = 0, checked = 0;
  for (const a of E.usable(dlc)) {
    if (a.treasure) continue;
    const theirs = new Map();
    for (const f of [fuseWithDiffRace, fuseWithSameRace, fuseWithElement]) for (const r of f(a.name, comp, chart)) if (r.name1 && r.name2) theirs.set(r.name1, r.name2);
    for (const b of E.usable(dlc)) {
      if (a === b) continue;
      const mine = E.fuse(a, a.lvl, b, b.lvl, dlc), want = theirs.get(b.name) || null;
      checked++;
      if (mine.kind === 'special') { // the tool only applies two-Persona recipes across arcana; a listed recipe always wins here
        assert.ok(DATA.specials[mine.result.name].includes(a.name) && DATA.specials[mine.result.name].includes(b.name)); same++;
      } else if (mine.result) { assert.equal(mine.result.name, want, a.name + ' x ' + b.name); same++; }
      else if (want && /at Lv \d+ or above/.test(mine.reason)) clamped++; // the tool falls back to the arcana's highest Persona
      else if (want && /one of the ingredients/.test(mine.reason)) self++;
      else assert.equal(want, null, a.name + ' x ' + b.name + ': ' + mine.reason);
    }
  }
  assert.ok(same > 10000);
  console.log(id, dlc ? 'dlc' : '', 'pairs', checked, 'same result', same, 'left out on purpose', clamped, '+', self);
});

test('p5r treasure demons match the level ranges in the fusion tool', () => {
  const DATA = GAMES.p5r, E = createEngine(DATA), [comp, chart] = mock(DATA, E, false);
  let n = 0;
  for (const r of E.usable(false)) for (const row of splitWithTreasure(r.name, comp, chart)) for (const name of row.names1) for (const t of row.names2) {
    const p = E.byName[name];
    for (let lv = Math.max(p.lvl, row.lvl1); lv <= Math.min(99, row.lvl2); lv++, n++) {
      const got = E.fuse(p, lv, E.byName[t], E.byName[t].lvl, false).result;
      assert.equal(got && got.name, r.name, name + ' Lv ' + lv + ' + ' + t);
    }
  }
  assert.ok(n > 5000); console.log('treasure level ranges checked', n);
});
