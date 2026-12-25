import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadData } from '../src/data.mjs';
const { createEngine } = createRequire(import.meta.url)('../src/engine.js');
const GAMES = loadData(), ENGINES = Object.fromEntries(Object.entries(GAMES).map(([id, d]) => [id, createEngine(d)]));
const DATA = GAMES.p3r, E = ENGINES.p3r, N = E.byName; // E and N are Persona 3 Reload unless a test loops over the games

for (const [id, X] of Object.entries(ENGINES)) test(id + ' load validation passes', () => { for (const r of X.validate()) assert.ok(r.ok, r.label + ' ' + r.value); });

test('fusion rules', () => {
  const f = E.fuse(N['Take-Minakata'], 20, N.Omoikane, 7, false);
  assert.equal(f.T, 14); assert.equal(f.result.name, 'Rakshasa'); assert.equal(f.kind, 'cross');
  const g = E.fuse(N.Matador, 22, N.Valkyrie, 10, false);
  assert.equal(g.result.name, 'Rakshasa'); assert.equal(g.kind, 'same');
  for (let i = 0; i < DATA.chart.races.length; i++) for (let j = 0; j < i; j++) { // mirrored lookup
    const pick = r => E.personas.find(p => p.race === r && !p.dlc);
    const a = pick(DATA.chart.races[i]), b = pick(DATA.chart.races[j]);
    assert.equal((E.fuse(a, a.lvl, b, b.lvl, false).result || {}).name, (E.fuse(b, b.lvl, a, a.lvl, false).result || {}).name);
  }
});

for (const [id, X] of Object.entries(ENGINES)) test(id + ' edge index agrees with fuse() at sampled levels', () => {
  for (const dlc of [false, true]) {
    const ed = X.edges(dlc), U = X.usable(dlc), seen = new Map();
    ed.forEach((l, r) => l.forEach(e => {
      const k = Math.min(e.a.idx, e.b.idx) + '|' + Math.max(e.a.idx, e.b.idx);
      if (!seen.has(k)) seen.set(k, []);
      seen.get(k).push([r, e]);
    }));
    for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
      const a = U[i], b = U[j], list = seen.get(a.idx + '|' + b.idx) || [];
      for (let s = a.lvl + b.lvl; s <= 198; s += 3) for (const la of [Math.min(99, s - b.lvl), Math.max(a.lvl, s - 99)]) {
        const lb = s - la, f = X.fuse(a, la, b, lb, dlc);
        if (f.kind === 'special') continue;
        const hit = list.filter(([, e]) => { const n = e.a === a ? la : lb; return e.lo <= s && s <= e.hi && e.amin <= n && n <= e.amax; }).map(h => h[0]);
        assert.deepEqual(hit, f.result ? [f.result.idx] : [], a.name + la + ' ' + b.name + lb);
      }
    }
  }
});

for (const [id, E] of Object.entries(ENGINES)) test(id + ' single-skill reach table agrees with the solver, and every recipe verifies', () => {
  let n = 0, none = 0;
  for (const P of [10, 20, 33, 50, 75, 99]) for (let i = P % 4; i < E.usable(false).length; i += 4) {
    const p = E.usable(false)[i];
    if (p.lvl > P) continue;
    for (const o of E.skillOptions(p, P, false, p.lvl).options.filter((_, k) => k % 7 === 0)) {
      const r = E.solver(P, false).solve(p, [o.skill.name]);
      assert.equal(r ? r.fusions : 0, o.fusions, `${p.name} ${o.skill.name} P${P}`);
      if (!r) { none++; continue; }
      for (const t of r.list) assert.ok(E.verify(t, P, false).ok, `${p.name} ${o.skill.name}`);
      n++;
    }
  }
  console.log('single-skill recipes verified', n, 'unreachable', none);
});

for (const [id, E] of Object.entries(ENGINES)) test(id + ' multi-skill solver: direct answers match brute force; all recipes verify', () => {
  let rnd = 7;
  const R = n => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) % n;
  let found = 0, fail = 0, slow = 0;
  for (let k = 0; k < 300; k++) {
    const P = 12 + R(70), U = E.usable(false).filter(p => p.lvl <= P && !p.special && !p.treasure), p = U[R(U.length)];
    const opts = E.skillOptions(p, P, false, p.lvl).options.filter(o => o.fusions === 1);
    if (opts.length < 3) continue;
    const S = [...new Set(Array.from({ length: 2 + R(3) }, () => opts[R(opts.length)].skill.name))];
    const t0 = performance.now(), r = E.solver(P, false).solve(p, S);
    slow = Math.max(slow, performance.now() - t0);
    let brute = false; // every pair at every legal level combination
    outer: for (const e of E.edges(false)[p.idx]) for (let la = e.a.lvl; la <= P; la++) for (let lb = e.b.lvl; lb <= P; lb++) {
      if (la + lb < e.lo || la + lb > e.hi || la < e.amin || la > e.amax) continue;
      const ka = E.knownAt(e.a, la), kb = E.knownAt(e.b, lb);
      if (E.capFor(Math.min(8, ka.length) + Math.min(8, kb.length)) >= S.length && S.every(s => ka.includes(s) || kb.includes(s))) { brute = true; break outer; }
    }
    assert.equal(!!r && r.fusions === 1, brute, p.name + ' ' + S + ' P' + P);
    if (r) { found++; for (const t of r.list) assert.ok(E.verify(t, P, false).ok, p.name + ' ' + S); } else fail++;
  }
  console.log('sets solved', found, 'unsolved', fail, 'slowest ms', slow.toFixed(0));
});

for (const [id, E] of Object.entries(ENGINES)) test(id + ' special recipes with inherited skills verify', () => {
  let n = 0;
  for (const p of E.personas.filter(x => x.special)) for (const P of [p.lvl, 99]) {
    const opts = E.skillOptions(p, P, true, p.lvl).options.filter(o => o.fusions);
    for (const S of [[0], [1, 5], [2, 9, 14], [3, 8, 20, 30]]) {
      const pick = [...new Set(S.map(i => opts[i % opts.length]).filter(Boolean).map(o => o.skill.name))];
      if (!pick.length) continue;
      const r = E.solver(P, true).solve(p, pick);
      if (r) for (const t of r.list) { assert.ok(E.verify(t, P, true).ok, p.name + ' ' + pick); n++; }
    }
  }
  console.log('special recipes verified', n);
});

test('p5r rules: base levels, treasure demons, traits', () => {
  const X = ENGINES.p5r, M = X.byName, pair = X.edges(false).flatMap((l, r) => l.filter(e => !e.b.treasure).slice(0, 1).map(e => [X.personas[r], e]));
  for (const [r, e] of pair) for (const lv of [e.a.lvl, 99]) assert.equal(X.fuse(e.a, lv, e.b, 99, false).result, r, 'training must not change ' + r.name);
  assert.ok(M.Regent.treasure && !X.plainRecipes(M.Regent, 99, false).length);
  assert.deepEqual([5, 6, 8, 9, 12, 13, 23, 24].map(X.capFor), [1, 2, 2, 3, 3, 4, 4, 5]);
  assert.equal(M.Regent.learn.length, 8); assert.equal(M.Abaddon.trait, 'Mouth of Savoring');
  assert.ok(X.personas.every(p => p.learn.every(l => X.skills[l.skill].elem !== 'tra')));
  assert.equal(M.Loa.unlock, 'Unlocked Third Semester'); assert.ok(!X.usable(false).some(p => p.name === 'Izanagi Picaro'));
  let used = 0;
  for (const p of X.usable(false).filter(p => !p.special && !p.treasure)) for (const t of X.plainRecipes(p, 99, false)) if (t.ings.some(i => i.p.treasure)) { used++; assert.ok(X.verify(t, 99, false).ok); }
  console.log('plain recipes that use a treasure demon', used);
});

test('acceptance: level gates and DLC', () => {
  assert.deepEqual(E.usable(false).filter(p => p.lvl <= 1).map(p => p.name), ['Orpheus']);
  const apt = P => E.skillOptions(N.Rakshasa, P, false, 15).options.find(o => o.skill.name === 'Apt Pupil');
  assert.equal(apt(10).state, 'locked'); assert.equal(apt(10).sourceLevel, 15);
  assert.equal(apt(20).state, 'open'); assert.equal(apt(20).open[0].p.name, 'Archangel');
  assert.ok(!E.usable(false).some(p => p.name === 'Izanagi')); assert.ok(E.usable(true).some(p => p.name === 'Izanagi'));
  assert.equal(E.usable(true).length - E.usable(false).length, 21);
});

test('level-ups replace skills once all 8 slots are full', () => {
  const S = ['Apt Pupil', 'Auto Tarukaja', 'Crit Rate Boost']; // Rakshasa: 3 at fusion, then Lv 16, 18 and 20
  const run = choose => E.levelUps(N.Rakshasa, S, 20, choose);
  const at19 = E.levelUps(N.Rakshasa, S, 19, () => assert.fail('not full yet'));
  assert.equal(at19.skills.length, 8); assert.equal(at19.events.length, 0);
  const swap = run(() => 'Vacuum Slash');
  assert.deepEqual(swap.events.map(e => [e.lv, e.skill, e.drop]), [[20, 'Getsu-ei', 'Vacuum Slash']]);
  assert.equal(swap.skills.length, 8); assert.ok(swap.skills.includes('Getsu-ei') && !swap.skills.includes('Vacuum Slash'));
  const skip = run((cur, incoming) => incoming);
  assert.deepEqual(skip.skills, at19.skills);
  assert.ok(E.evaluate(N.Rakshasa, S, 20, 20, false).ok);
  let n = 0; // ingredients that overflow still hold what the recipe needs
  for (const p of E.usable(false).filter(x => x.lvl > 30 && !x.special).slice(0, 40)) {
    const o = E.skillOptions(p, 70, false, p.lvl).options.filter(x => x.fusions === 2).map(x => x.skill.name);
    for (let i = 0; i + 3 < o.length; i += 9) {
      const r = p.lvl <= 70 && E.solver(70, false).solve(p, o.slice(i, i + 4));
      for (const t of r ? r.list : []) {
        assert.ok(E.verify(t, 70, false).ok, p.name + ' ' + o.slice(i, i + 4));
        (function walk(x) { if (x.ings) { if (x !== t) n += E.nodeUps(x).events.length; x.ings.forEach(walk); } })(t);
      }
    }
  }
  console.log('ingredient replacements exercised', n);
});

test('acceptance: failures give a reason', () => {
  const say = r => console.log(r.ok, r.problems.map(p => p.text), 'cheapest', r.cheapest);
  const many = E.skillOptions(N.Asura, 99, false, 85).options.filter(o => o.fusions === 1).slice(0, 6).map(o => o.skill.name);
  const slots = E.evaluate(N.Asura, many, 99, 85, false);
  assert.ok(!slots.ok && slots.problems.some(p => p.id === 'slots')); say(slots);
  const five = E.evaluate(N.Rakshasa, ['Apt Pupil', 'Auto Tarukaja', 'Crit Rate Boost', 'Auto Rakukaja', 'Sharp Student'], 20, 15, false);
  assert.ok(!five.ok && five.problems.some(p => p.id === 'cap')); say(five);
  let capped = null; // three skills that two ingredients hold but with fewer than nine skills combined
  for (const P of [8, 10, 12, 14]) for (const p of E.usable(false).filter(x => x.lvl <= P)) {
    const o = E.skillOptions(p, P, false, p.lvl).options.filter(x => x.fusions === 1).slice(0, 7).map(x => x.skill.name);
    for (let i = 0; i < o.length && !capped; i++) for (let j = i + 1; j < o.length && !capped; j++) for (let k = j + 1; k < o.length && !capped; k++) {
      const r = E.evaluate(p, [o[i], o[j], o[k]], P, p.lvl, false);
      if (r.nearest) capped = [p.name, P, o[i], o[j], o[k], r];
    }
  }
  assert.ok(capped); console.log(capped.slice(0, 5)); say(capped[5]);
  assert.ok(capped[5].problems.some(p => p.id === 'cap'));
});
