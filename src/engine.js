// Fusion engine: pure logic over the bundled aqiu384 data. No DOM access.
function createEngine(DATA) {
  const MAX_SLOTS = 8;
  const CAP_TABLE = DATA.capTable; // [[minTotalSkills, maxInherited], ...] ascending
  const ELEMS = DATA.config.inheritElems;
  const RACES = DATA.chart.races;
  // P3R fuses by the ingredients' current levels, P5R by their base levels.
  const byBase = DATA.levelRule === 'base';
  const TREASURE = DATA.treasure || null; // P5R treasure demons: { elems, races, table of rank shifts }

  /* ---------- indexes ---------- */
  const skills = {};
  for (const [id, row] of Object.entries(DATA.skills)) {
    const [name, elem, target] = row.a;
    if (skills[name]) continue;
    const [rank, cost, power, minHits, maxHits, acc, crit, mod] = row.b;
    skills[name] = {
      id: +id, name, elem, target, rank, power, minHits, maxHits, acc, crit, mod,
      effect: row.c[0], cond: row.c[1],
      cost: cost >= 2000 ? 'Theurgy' : cost > 1000 ? (cost - 1000) + ' SP' : cost > 0 ? cost + '% HP' : '—',
      passive: elem === 'pas',
      unique: rank === 0 || rank >= 90, // unranked rows are exclusive skills; the reference tool never offers them for inheritance
      desc: DATA.descriptions[name] || ''
    };
  }

  const dlcNames = new Set();
  const unlocks = {};
  for (const group of DATA.unlocks) {
    for (const [name, cond] of Object.entries(group.conditions)) {
      for (const n of name.split(',')) {
        if (group.category === 'Downloadable Content') dlcNames.add(n);
        else unlocks[n] = cond;
      }
    }
  }
  Object.assign(unlocks, DATA.prereqs);

  const names = Object.keys(DATA.personas).sort((a, b) =>
    DATA.personas[a].lvl - DATA.personas[b].lvl || (a < b ? -1 : 1));
  const personas = names.map((name, idx) => {
    const d = DATA.personas[name];
    // Learn values below 1 are initial skills. 5217 marks Theurgy releases, which are not slot skills.
    // P5R traits sit outside the 8 slots, so they are left out too.
    const learn = Object.entries(d.skills).filter(([skill, lv]) => lv <= 99 && skills[skill].elem !== 'tra')
      .map(([skill, lv]) => ({ skill, lv: lv < 1 ? d.lvl : lv, order: lv < 1 ? lv : lv + 1 }))
      .sort((a, b) => a.order - b.order);
    return {
      idx, name, race: d.race, lvl: d.lvl, inherits: d.inherits, resists: d.resists,
      stats: d.stats, growth: d.steps, learn, dlc: dlcNames.has(name),
      special: (DATA.specials[name] || []).length ? DATA.specials[name] : null, unlock: unlocks[name] || null,
      treasure: !!TREASURE && TREASURE.elems.includes(name), trait: d.trait || null
    };
  });
  const byName = {};
  for (const p of personas) byName[p.name] = p;

  const learnLv = personas.map(p => new Map(p.learn.map(l => [l.skill, l.lv])));
  const sourcesOf = {};
  for (const p of personas) for (const l of p.learn) (sourcesOf[l.skill] = sourcesOf[l.skill] || []).push({ p, lv: l.lv });
  for (const list of Object.values(sourcesOf)) list.sort((a, b) => a.lv - b.lv || a.p.lvl - b.p.lvl);
  const learnable = Object.keys(sourcesOf).map(n => skills[n]);

  /* ---------- basic rules ---------- */
  const knownAt = (p, lv) => p.learn.filter(l => l.lv <= lv).map(l => l.skill);
  const threshold = (la, lb) => Math.floor((la + lb) / 2) + 1;
  function capFor(total) {
    let cap = 0;
    for (const [min, max] of CAP_TABLE) if (total >= min) cap = max;
    return cap;
  }
  function skillsNeededFor(count) {
    for (const [min, max] of CAP_TABLE) if (max >= count) return min;
    return Infinity;
  }
  function typeAllows(p, skill) {
    if (skill.passive) return true;
    const i = ELEMS.indexOf(skill.elem);
    if (i < 0) return p.inherits !== 'none'; // Almighty, and Support in P5R, are not restricted by any type but None
    return DATA.config.inheritTypes[p.inherits][i] === '1';
  }
  function chartRace(r1, r2) {
    let i = RACES.indexOf(r1), j = RACES.indexOf(r2);
    if (i < 0 || j < 0 || i === j) return null;
    if (i < j) [i, j] = [j, i];
    const race = DATA.chart.table[i][j];
    return race === '-' ? null : race;
  }

  /* ---------- per-DLC fusion context ---------- */
  const pairKey = (a, b) => a.idx < b.idx ? a.idx * 1000 + b.idx : b.idx * 1000 + a.idx;
  const ctxCache = {};
  function ctx(dlc) {
    if (ctxCache[+dlc]) return ctxCache[+dlc];
    const usable = personas.filter(p => dlc || !p.dlc);
    const pool = {};
    for (const r of RACES) pool[r] = usable.filter(p => p.race === r && !p.special && !p.treasure).sort((a, b) => a.lvl - b.lvl);
    const specialPairs = new Map();
    for (const p of usable) if (p.special && p.special.length === 2) specialPairs.set(pairKey(byName[p.special[0]], byName[p.special[1]]), p);
    return (ctxCache[+dlc] = { usable, usableSet: new Set(usable), pool, specialPairs });
  }

  /** Rank shift a treasure demon applies to a normal Persona's arcana, or 0 when the pair is not one of each. */
  const shiftOf = (normal, treasure) => normal.treasure || !treasure.treasure ? 0
    : TREASURE.table[TREASURE.races.indexOf(normal.race)][TREASURE.elems.indexOf(treasure.name)];
  /** Move a Persona at level lv up or down its arcana, never landing on itself. */
  function shiftRank(p, lv, shift, dlc) {
    const list = ctx(dlc).pool[p.race].filter(q => q !== p && (shift > 0 ? q.lvl > lv : q.lvl < lv));
    return (shift > 0 ? list[shift - 1] : list[list.length + shift]) || null;
  }

  /** Result of fusing two personas at their current levels, or a null result with a reason. */
  function fuse(a, la, b, lb, dlc) {
    const c = ctx(dlc);
    const levels = byBase ? [a.lvl, b.lvl] : [la, lb], T = threshold(...levels);
    if (a === b) return { result: null, T, reason: 'Both ingredients are the same species.' };
    const sp = c.specialPairs.get(pairKey(a, b));
    if (sp) return { result: sp, T, kind: 'special' };
    const up = shiftOf(a, b), shift = up || shiftOf(b, a);
    if (shift) {
      const normal = up ? a : b, lv = up ? la : lb, result = shiftRank(normal, lv, shift, dlc);
      return result ? { result, kind: 'treasure', shift, normal, lv }
        : { result: null, reason: 'No ' + normal.race + ' Persona that far from Lv ' + lv + '.' };
    }
    if (a.race === b.race) {
      const list = c.pool[a.race].filter(p => p.lvl <= T && p !== a && p !== b);
      return list.length ? { result: list[list.length - 1], T, levels, kind: 'same' }
        : { result: null, T, reason: 'No other ' + a.race + ' Persona at or below Lv ' + T + '.' };
    }
    const race = chartRace(a.race, b.race);
    if (!race) return { result: null, T, reason: a.race + ' × ' + b.race + ' has no result on the fusion chart.' };
    const hit = c.pool[race].find(p => p.lvl >= T);
    if (!hit) return { result: null, T, reason: 'No normal ' + race + ' Persona at Lv ' + T + ' or above.' };
    if (hit === a || hit === b) return { result: null, T, reason: 'The result would be one of the ingredients.' };
    return { result: hit, T, levels, kind: 'cross' };
  }

  /** edges[resultIdx] = [{a, b, lo, hi, amin, amax}]: a + b makes the result whenever lo <= la + lb <= hi and amin <= la <= amax. */
  function edges(dlc) {
    const c = ctx(dlc);
    if (c.edges) return c.edges;
    const out = personas.map(() => []);
    const U = c.usable;
    for (let i = 0; i < U.length; i++) for (let j = i + 1; j < U.length; j++) {
      const a = U[i], b = U[j], floorSum = a.lvl + b.lvl;
      if (c.specialPairs.has(pairKey(a, b))) continue;
      if (a.treasure !== b.treasure) { // only the normal Persona's level matters
        const [n, t] = a.treasure ? [b, a] : [a, b], k = shiftOf(n, t), list = c.pool[n.race].filter(p => p !== n);
        const at = i => i < 0 ? 0 : i < list.length ? list[i].lvl : 99;
        list.forEach((r, j) => {
          if (k > 0 ? j - k < -1 : j - k > list.length) return;
          const amin = Math.max(n.lvl, k > 0 ? at(j - k) : at(j - k - 1) + 1), amax = k > 0 ? at(j - k + 1) - 1 : at(j - k);
          if (amin <= amax) out[r.idx].push({ a: n, b: t, lo: amin + t.lvl, hi: 198, amin, amax });
        });
        continue;
      }
      const same = a.race === b.race;
      const race = same ? a.race : chartRace(a.race, b.race);
      if (!race) continue;
      const list = same ? c.pool[race].filter(p => p !== a && p !== b) : c.pool[race];
      for (let k = 0; k < list.length; k++) {
        const r = list[k];
        let lo = same ? 2 * r.lvl - 2 : k ? 2 * list[k - 1].lvl : 0;
        let hi = same ? (k + 1 < list.length ? 2 * list[k + 1].lvl - 3 : 198) : 2 * r.lvl - 1;
        if (r === a || r === b || hi < floorSum || lo > 198) continue;
        if (byBase) { if (floorSum < lo) continue; lo = 0; hi = 198; } // training never changes the result
        out[r.idx].push({ a, b, lo: Math.max(lo, floorSum), hi, amin: a.lvl, amax: 99 });
      }
    }
    return (c.edges = out);
  }

  /**
   * minP(dlc)[k][persona * nS + skill] = lowest player level at which the persona can be fused
   * holding that skill in at most k + 1 fusions. 255 = never. Exact for a single skill.
   */
  const skillIdx = {};
  learnable.forEach((s, i) => { skillIdx[s.name] = i; });
  const nS = learnable.length;
  function minP(dlc) {
    const c = ctx(dlc);
    if (c.minP) return c.minP;
    const E = edges(dlc), nP = personas.length;
    const allowed = new Uint8Array(nP * nS);
    for (const p of c.usable) learnable.forEach((s, i) => {
      const at = learnLv[p.idx].get(s.name);
      allowed[p.idx * nS + i] = +(!s.unique && typeAllows(p, s) && !(at !== undefined && at <= p.lvl));
    });
    const first = new Uint8Array(nP * nS).fill(255);
    const put = (r, skill, v) => {
      const at = r * nS + skillIdx[skill];
      if (allowed[at] && v < first[at]) first[at] = v;
    };
    const carry = []; // [result, [[carrier, lowest player level for that hand-over]]]
    for (const r of c.usable) {
      const best = new Map();
      if (r.special) {
        const ings = r.special.map(n => byName[n]);
        if (ings.some(p => !c.usableSet.has(p))) continue;
        const floor = Math.max(r.lvl, ...ings.map(p => p.lvl));
        for (const p of ings) {
          for (const l of p.learn) put(r.idx, l.skill, Math.max(floor, l.lv));
          best.set(p.idx, floor);
        }
      } else {
        for (const e of E[r.idx]) for (const [x, xmin, xmax, ymin] of [[e.a, e.amin, e.amax, e.b.lvl], [e.b, e.b.lvl, 99, e.amin]]) {
          const v = Math.max(r.lvl, xmin, ymin, Math.ceil(e.lo / 2));
          for (const l of x.learn) if (l.lv <= xmax && Math.max(l.lv, xmin) + ymin <= e.hi) put(r.idx, l.skill, Math.max(v, l.lv));
          if (v < (best.get(x.idx) || 255)) best.set(x.idx, v);
        }
      }
      carry.push([r.idx, [...best]]);
    }
    const levels = [first];
    for (let k = 1; k < 3; k++) {
      const prev = levels[k - 1], cur = prev.slice();
      for (const [r, list] of carry) for (const [x, floor] of list) {
        const ro = r * nS, xo = x * nS;
        for (let i = 0; i < nS; i++) {
          const v = prev[xo + i] > floor ? prev[xo + i] : floor;
          if (v < cur[ro + i] && allowed[ro + i]) cur[ro + i] = v;
        }
      }
      levels.push(cur);
    }
    return (c.minP = levels);
  }
  const reachLevel = (p, skillName, fusions, dlc) => minP(dlc)[fusions - 1][p.idx * nS + skillIdx[skillName]];

  function canPassDirect(r, src, P, dlc) {
    if (r.special) return r.special.includes(src.p.name);
    return edges(dlc)[r.idx].some(e => {
      const isA = e.a === src.p;
      if (!isA && e.b !== src.p) return false;
      const x = isA ? Math.max(src.lv, e.amin) : src.lv, y = isA ? e.b.lvl : e.amin;
      return x <= P && y <= P && (!isA || x <= e.amax) && x + y <= e.hi && e.lo <= 2 * P;
    });
  }

  /** Every inheritable skill for a persona, with sources, route and lock state at a player level. */
  function skillOptions(p, P, dlc, keepLv) {
    const own = learnLv[p.idx], options = [], blocked = [];
    for (const s of learnable) {
      if (s.unique) continue;
      const at = own.get(s.name);
      if (at !== undefined && at <= keepLv) continue;
      const sources = sourcesOf[s.name].filter(x => dlc || !x.p.dlc);
      if (!sources.length) continue;
      if (!typeAllows(p, s)) { blocked.push(s); continue; }
      const open = sources.filter(x => x.lv <= P);
      const mins = [1, 2, 3].map(k => reachLevel(p, s.name, k, dlc));
      const fusions = mins.findIndex(v => v <= P) + 1;
      options.push({
        skill: s, sources, open, fusions,
        directFrom: fusions === 1 ? open.filter(x => canPassDirect(p, x, P, dlc)) : [],
        state: !open.length ? 'locked' : fusions ? 'open' : 'noroute',
        sourceLevel: sources[0].lv, routeLevel: mins[2] === 255 ? null : mins[2],
        nativeLater: at || null
      });
    }
    return { options, blocked };
  }

  /**
   * Levels a fused persona from base to lv. With 8 skills known, each new skill either replaces one or is skipped:
   * choose(current, incoming) returns the skill to forget, or the incoming skill itself to skip learning it.
   */
  function levelUps(p, inherited, lv, choose) {
    const cur = knownAt(p, p.lvl), events = [];
    for (const s of inherited) if (!cur.includes(s)) cur.push(s);
    for (const l of p.learn) {
      if (l.lv <= p.lvl || l.lv > lv || cur.includes(l.skill)) continue;
      if (cur.length < MAX_SLOTS) { cur.push(l.skill); continue; }
      const drop = choose(cur, l.skill);
      events.push({ skill: l.skill, lv: l.lv, from: cur.slice(), drop });
      if (drop !== l.skill) cur[cur.indexOf(drop)] = l.skill;
    }
    return { skills: cur, events };
  }
  /** Chooser for ingredients: never lose a skill the recipe passes on. */
  const keeping = need => (cur, incoming) => need.includes(incoming) ? cur.find(s => !need.includes(s)) || incoming : incoming;

  /* ---------- recipe tree ----------
     leaf:   { p, lv, need }
     fusion: { p, lv, inherited: [skill names], ings: [nodes], need }
     lv = level it is used at after fusing; need = skills it must still know then */
  const nodeUps = n => levelUps(n.p, n.inherited || [], n.lv, keeping(n.need || []));
  const nodeSkills = n => nodeUps(n).skills;

  /** Forward check of a finished recipe tree. Uses only fuse() and the raw tables, not the solver. */
  function verify(root, P, dlc) {
    const steps = [];
    (function walk(n) {
      if (!n.ings) return;
      n.ings.forEach(walk);
      const checks = [];
      const add = (id, label, ok, text) => checks.push({ id, label, ok, text });
      const list = n.ings.map(i => i.p);
      let made;
      if (n.p.special && n.p.special.length > 2) {
        const same = [...n.p.special].sort().join('|') === list.map(p => p.name).sort().join('|');
        made = { result: same ? n.p : null, kind: 'special', reason: 'Ingredients do not match the special recipe.' };
      } else if (n.ings.length === 2) made = fuse(list[0], n.ings[0].lv, list[1], n.ings[1].lv, dlc);
      else made = { result: null, reason: 'A normal fusion takes two ingredients.' };
      const T = made.kind === 'cross' || made.kind === 'same' ? made.T : null;
      add('result', 'Result', made.result === n.p, made.result === n.p
        ? (made.kind === 'special' ? 'Special recipe' : made.kind === 'treasure'
          ? 'Treasure demon: ' + Math.abs(made.shift) + (made.shift > 0 ? ' above' : ' below') + ' Lv ' + made.lv + ' among normal ' + n.p.race + ' Personas' : made.kind === 'same'
          ? 'Same arcana: highest ' + n.p.race + ' at or below Lv ' + T
          : 'Lowest ' + n.p.race + ' at or above Lv ' + T)
        : made.result ? 'Makes ' + made.result.name + ' instead' : made.reason);
      const over = n.ings.concat([n]).filter(i => i.p.lvl > P || i.lv > P || i.lv < i.p.lvl);
      add('level', 'Levels', !over.length, over.length
        ? over.map(i => i.p.name + ' needs Lv ' + Math.max(i.p.lvl, i.lv)).join(', ') + ' (you are Lv ' + P + ')'
        : 'All at or below Lv ' + P);
      const total = n.ings.reduce((t, i) => t + nodeSkills(i).length, 0), cap = capFor(total);
      add('cap', 'Inherit cap', n.inherited.length <= cap,
        total + ' ingredient skills allow ' + cap + '; passing ' + n.inherited.length);
      const initial = knownAt(n.p, n.p.lvl);
      const atFuse = initial.length + n.inherited.length, ups = nodeUps(n);
      add('slots', 'Slots', atFuse <= MAX_SLOTS && ups.skills.length <= MAX_SLOTS,
        initial.length + ' native + ' + n.inherited.length + ' inherited = ' + atFuse + ' of ' + MAX_SLOTS +
        (n.lv > n.p.lvl ? '; ' + ups.skills.length + ' at Lv ' + n.lv + (ups.events.length ? ' after replacing or skipping ' + ups.events.length : '') : ''));
      const bad = n.inherited.filter(s => skills[s].unique || !typeAllows(n.p, skills[s]));
      add('type', 'Inherit type', !bad.length, bad.length ? n.p.name + ' cannot inherit ' + bad.join(', ') : 'All allowed');
      const missing = n.inherited.filter(s => initial.includes(s) || !n.ings.some(i => nodeSkills(i).includes(s)));
      const alien = n.ings.concat([n]).filter(i => i.p.dlc && !dlc).map(i => i.p.name);
      add('source', 'Sources', !missing.length && !alien.length, alien.length ? alien.join(', ') + ' is DLC'
        : missing.length ? 'No ingredient passes ' + missing.join(', ')
        : n.inherited.length ? 'Each skill is known by an ingredient' : 'Nothing inherited');
      steps.push({ node: n, T, levels: made.levels, kind: made.kind, total, cap, checks, ok: checks.every(c => c.ok) });
    })(root);
    return { steps, ok: steps.length > 0 && steps.every(s => s.ok) };
  }

  /* ---------- solver ---------- */
  function nodeCost(n) {
    let cost = n.lv - n.p.lvl;
    if (n.ings) for (const i of n.ings) cost += nodeCost(i);
    else if (n.p.unlock) cost += 25; // prefer ingredients with no story or link condition
    else if (n.p.special) cost += 12;
    return cost;
  }
  const TOP = 6;
  function keepBest(list, tree, byCount) {
    const cost = nodeCost(tree) - (byCount ? 100 * tree.ings.reduce((t, i) => t + nodeSkills(i).length, 0) : 0);
    if (list.length === TOP && cost >= list[TOP - 1].cost) return;
    list.push({ tree, cost });
    list.sort((x, y) => x.cost - y.cost);
    if (list.length > TOP) list.pop();
  }
  const subsets = list => Array.from({ length: 1 << list.length }, (_, mask) => list.filter((_, i) => mask >> i & 1))
    .sort((a, b) => a.length - b.length);

  function createSolver(P, dlc, ignoreCap) {
    const E = edges(dlc), usableSet = ctx(dlc).usableSet, memo = new Map(), breakCache = new Map();

    /** Levels worth considering for an ingredient: its base level, then each level that teaches a skill. */
    function breaks(p) {
      let b = breakCache.get(p);
      if (!b) breakCache.set(p, (b = [...new Set([p.lvl, ...p.learn.map(l => l.lv)])].filter(l => l <= P).sort((x, y) => x - y)));
      return b;
    }
    const natural = (p, s) => { const lv = learnLv[p.idx].get(s); return lv !== undefined && lv <= P ? lv : 0; };
    function holdCount(p, lv, inh) {
      let n = 0;
      for (const l of p.learn) if (l.lv <= lv) n++;
      for (const s of inh) { const at = learnLv[p.idx].get(s); if (at === undefined || at > lv) n++; }
      return Math.min(MAX_SLOTS, n); // past 8, a new skill replaces an old one
    }
    function acceptable(p, S) {
      if (p.lvl > P) return false;
      let init = 0;
      for (const l of p.learn) if (l.lv <= p.lvl) { init++; if (S.includes(l.skill)) return false; }
      return init + S.length <= MAX_SLOTS && S.every(s => !skills[s].unique && typeAllows(p, skills[s]));
    }
    const within = (p, S, f) => acceptable(p, S) && S.every(s => reachLevel(p, s, f, dlc) <= P);

    /** Cheapest levels for a pair so the sum fits, every skill is present and the cap holds. */
    function fitPair(e, S, ia, ib) {
      const { a, b, lo, hi, amin, amax } = e;
      const loose = S.filter(s => !ia.includes(s) && !ib.includes(s)).map(s => [natural(a, s) || 999, natural(b, s) || 999]);
      let best = null;
      for (const raw of breaks(a)) {
        const la = Math.max(raw, amin);
        if (la + b.lvl > hi || la > amax || la > P) break;
        for (const lb of breaks(b)) {
          if (la + lb > hi) break;
          if (loose.some(([x, y]) => x > la && y > lb)) continue;
          const gap = Math.max(0, lo - la - lb);
          const upB = Math.min(gap, P - lb), upA = Math.min(gap, P - la);
          for (const [xa, xb] of gap ? [[la + gap - upB, lb + upB], [la + upA, lb + gap - upA]] : [[la, lb]]) {
            if (xa > P || xb > P || xa > amax) continue;
            let cost = xa - a.lvl + xb - b.lvl;
            if (!ignoreCap && best && cost >= best.cost) continue;
            const na = holdCount(a, xa, ia), nb = holdCount(b, xb, ib);
            if (ignoreCap) cost -= 100 * (na + nb); // looking for the fusion that comes closest to the cap
            if (best && cost >= best.cost) continue;
            if (!ignoreCap && capFor(na + nb) < S.length) continue;
            best = { la: xa, lb: xb, cost };
          }
        }
      }
      return best;
    }

    /** Recipes that put S on p using exactly f fusions (f = 1..3), cheapest first. */
    function recipes(p, S, f) {
      S = [...S].sort();
      const key = p.idx + '|' + f + '|' + S.join('|');
      if (memo.has(key)) return memo.get(key);
      const out = [];
      memo.set(key, out);
      if (!within(p, S, f)) return out;
      if (p.special) solveSpecial(p, S, f, out);
      else if (ignoreCap || S.length <= capFor(2 * MAX_SLOTS)) solvePair(p, S, f, out);
      return out;
    }

    function solvePair(p, S, f, out) {
      const add = ings => keepBest(out, { p, lv: p.lvl, inherited: S, ings }, ignoreCap);
      const at = (tree, lv) => Object.assign({}, tree, { lv, need: S });
      for (const e of E[p.idx]) {
        const { a, b } = e;
        if (e.amin > P || b.lvl > P || e.lo > 2 * P) continue;
        const M = S.filter(s => !natural(a, s) && !natural(b, s)); // neither ingredient learns these
        if (f === 1) {
          const fit = M.length ? null : fitPair(e, S, [], []);
          if (fit) add([{ p: a, lv: fit.la, need: S }, { p: b, lv: fit.lb, need: S }]);
          continue;
        }
        // One fused ingredient carries M, plus more of S when the levels would not fit otherwise.
        for (const side of [0, 1]) {
          const x = side ? b : a, y = side ? a : b;
          if (M.length && !within(x, M, f - 1)) continue;
          for (const more of subsets(S.filter(s => !M.includes(s)))) {
            const I = M.concat(more);
            if (!I.length || !within(x, I, f - 1)) continue;
            const fit = side ? fitPair(e, S, [], I) : fitPair(e, S, I, []);
            if (!fit) continue;
            const sub = recipes(x, I, f - 1)[0];
            if (!sub) continue;
            const fused = at(sub.tree, side ? fit.lb : fit.la), other = { p: y, lv: side ? fit.la : fit.lb, need: S };
            add(side ? [other, fused] : [fused, other]);
            break;
          }
        }
        if (f === 3 && M.length > 1) for (const ia of subsets(M)) { // both ingredients are fused
          const ib = M.filter(s => !ia.includes(s));
          if (!ia.length || !ib.length || !within(a, ia, 1) || !within(b, ib, 1)) continue;
          const fit = fitPair(e, S, ia, ib);
          if (!fit) continue;
          const ra = recipes(a, ia, 1)[0], rb = ra && recipes(b, ib, 1)[0];
          if (rb) add([at(ra.tree, fit.la), at(rb.tree, fit.lb)]);
        }
      }
    }

    function solveSpecial(p, S, f, out) {
      const ings = p.special.map(n => byName[n]);
      if (ings.some(q => q.lvl > P || !usableSet.has(q))) return;
      /** Levels for every ingredient, given what the fused ones already carry. */
      function place(inh) {
        const lv = ings.map(q => q.lvl), carried = [...inh.values()].flat();
        const raise = next => {
          let pick = -1, up = Infinity;
          ings.forEach((q, i) => {
            const to = next(q, i);
            if (to && Math.max(0, to - lv[i]) < up) { up = Math.max(0, to - lv[i]); pick = i; }
          });
          if (pick < 0) return false;
          lv[pick] += up;
          return true;
        };
        for (const s of S) if (!carried.includes(s) && !raise(q => natural(q, s))) return null;
        const total = () => ings.reduce((t, q, i) => t + holdCount(q, lv[i], inh.get(q) || []), 0);
        while (!ignoreCap && capFor(total()) < S.length) {
          if (!raise((q, i) => breaks(q).find(l => l > lv[i]))) return null;
        }
        return lv;
      }
      const build = fused => {
        const lv = place(new Map([...fused].map(([q, tree]) => [q, tree.inherited])));
        if (lv) keepBest(out, { p, lv: p.lvl, inherited: S, ings: ings.map((q, i) => Object.assign({ p: q }, fused.get(q), { lv: lv[i], need: S })) });
      };
      const M = S.filter(s => !ings.some(q => natural(q, s)));
      if (f === 1) { if (!M.length) build(new Map()); return; }
      const tryFuse = (q, I, k) => within(q, I, k) ? recipes(q, I, k)[0] : null;
      for (const q of ings) for (const I of M.length ? [M] : S.map(s => [s])) {
        const sub = tryFuse(q, I, f - 1);
        if (sub) build(new Map([[q, sub.tree]]));
      }
      if (f === 3 && M.length > 1) for (const q of ings) for (const r of ings) if (q.idx < r.idx) for (const iq of subsets(M)) {
        const ir = M.filter(s => !iq.includes(s));
        if (!iq.length || !ir.length) continue;
        const sq = tryFuse(q, iq, 1), sr = sq && tryFuse(r, ir, 1);
        if (sr) build(new Map([[q, sq.tree], [r, sr.tree]]));
      }
    }

    /** Fewest fusions first: direct, then two steps, then three. */
    function solve(p, S) {
      for (let f = 1; f <= 3; f++) {
        const list = recipes(p, S, f);
        if (list.length) return { fusions: f, list: list.map(x => x.tree) };
      }
      return null;
    }
    return { solve };
  }

  const solverCache = new Map();
  function solver(P, dlc, ignoreCap) {
    const key = P + '|' + +dlc + '|' + +!!ignoreCap;
    if (!solverCache.has(key)) {
      if (solverCache.size > 12) solverCache.delete(solverCache.keys().next().value);
      solverCache.set(key, createSolver(P, dlc, !!ignoreCap));
    }
    return solverCache.get(key);
  }

  /** Whether any single fusion makes the persona at this player level. */
  const fusable = (p, P, dlc) => p.lvl <= P && (p.special ? p.special.every(n => byName[n].lvl <= P && (dlc || !byName[n].dlc))
    : edges(dlc)[p.idx].some(e => e.amin <= P && e.b.lvl <= P && e.lo <= 2 * P));

  /** Cheapest recipes for the persona itself, with nothing inherited. */
  function plainRecipes(p, P, dlc) {
    const out = [];
    if (p.lvl > P) return out;
    const add = ings => keepBest(out, { p, lv: p.lvl, inherited: [], ings });
    if (p.special) {
      const ings = p.special.map(n => byName[n]);
      if (ings.every(q => q.lvl <= P && (dlc || !q.dlc))) add(ings.map(q => ({ p: q, lv: q.lvl })));
    } else for (const { a, b, lo, amin } of edges(dlc)[p.idx]) {
      if (amin > P || b.lvl > P || lo > 2 * P) continue;
      const gap = Math.max(0, lo - amin - b.lvl), upB = Math.min(gap, P - b.lvl);
      add([{ p: a, lv: amin + gap - upB }, { p: b, lv: b.lvl + upB }]);
    }
    return out.map(x => x.tree);
  }

  /** Lowest player level at which the whole set works. A higher level never removes a route, so bisect. */
  function cheapestLevel(p, S, P, dlc) {
    let lo = Math.max(P + 1, p.lvl, ...S.map(s => reachLevel(p, s, 3, dlc))), hi = 99;
    if (lo > 99 || !solver(99, dlc).solve(p, S)) return null;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (solver(mid, dlc).solve(p, S)) hi = mid; else lo = mid + 1;
    }
    return lo;
  }

  /** Verdict on a build: verified recipes when legal, otherwise the reasons it fails. */
  function evaluate(p, S, P, keepLv, dlc, deferCheapest, choose) {
    const native = knownAt(p, p.lvl); // what it knows the moment it is fused
    const inherited = S.filter(s => !native.includes(s));
    const total = native.length + inherited.length;
    const ups = levelUps(p, inherited, keepLv, choose || keeping(inherited));
    const problems = [];
    const list = l => l.join(', ');
    let trees = [], nearest = null, cheapest = null;
    const lowest = () => deferCheapest ? 'pending' : cheapestLevel(p, S, P, dlc);
    if (p.lvl > P) problems.push({ id: 'level', text: p.name + ' is base Lv ' + p.lvl + '. You are Lv ' + P + '.' });
    if (p.dlc && !dlc) problems.push({ id: 'dlc', text: p.name + ' is DLC and DLC is off.' });
    if (total > MAX_SLOTS) problems.push({ id: 'slots', text: native.length + ' native skills at fusion plus ' + inherited.length + ' inherited makes ' + total + '. A Persona holds ' + MAX_SLOTS + '.' });
    const blocked = S.filter(s => skills[s].unique || !typeAllows(p, skills[s]));
    if (blocked.length) problems.push({ id: 'type', text: p.name + "'s inherit type blocks " + list(blocked) + '.' });
    let sourceless = false;
    for (const s of S) {
      const src = sourcesOf[s].filter(x => dlc || !x.p.dlc);
      if (!src.length) { sourceless = true; problems.push({ id: 'source', text: s + ' has no source while DLC is off.' }); }
      else if (src[0].lv > P) problems.push({ id: 'source', text: s + ' unlocks at Lv ' + src[0].lv + ' (' + src[0].p.name + ').' });
    }
    if (p.dlc && !dlc) return { native, inherited, total, ups, problems, recipes: [], nearest, cheapest, ok: false };

    if (!S.length) trees = plainRecipes(p, P, dlc);
    else if (p.lvl <= P && !blocked.length && !sourceless) {
      const found = solver(P, dlc).solve(p, S);
      if (found) trees = found.list;
      else {
        const initial = knownAt(p, p.lvl).length;
        const normalCap = p.special ? capFor(p.special.length * MAX_SLOTS) : capFor(2 * MAX_SLOTS);
        const never = S.filter(s => reachLevel(p, s, 3, dlc) === 255);
        const late = S.filter(s => reachLevel(p, s, 3, dlc) > P && !never.includes(s));
        if (S.length > normalCap) problems.push({ id: 'cap', text: S.length + ' inherited skills need ingredients that know ' + skillsNeededFor(S.length) +
          ' skills combined. ' + (p.special ? 'This special recipe' : 'Two ingredients') + ' can hold at most ' + (p.special ? p.special.length : 2) * MAX_SLOTS +
          ', so ' + normalCap + ' is the limit.' });
        else if (never.length) problems.push({ id: 'route', text: 'No chain of up to three fusions carries ' + list(never) + ' onto ' + p.name + ' at any level.' });
        else if (initial + S.length <= MAX_SLOTS) {
          const loose = solver(P, dlc, true).solve(p, S);
          if (loose) {
            const check = loose.list.map(tree => ({ tree, check: verify(tree, P, dlc) }))
              .sort((x, y) => y.check.steps[y.check.steps.length - 1].total - x.check.steps[x.check.steps.length - 1].total)[0];
            nearest = check;
            const broken = check.check.steps.find(s => !s.ok);
            problems.push({ id: 'cap', text: broken.node.inherited.length + ' inherited skills need ingredients that know ' +
              skillsNeededFor(broken.node.inherited.length) + ' skills combined. The shortest route at Lv ' + P + ' has ' + broken.total +
              ', which allows ' + broken.cap + '.' });
          } else if (problems.some(x => x.id === 'source')) { /* already explained */ }
          else if (late.length) problems.push({ id: 'route', text: 'No chain of up to three fusions carries ' + list(late) + ' onto ' + p.name + ' at Lv ' + P + '.' });
          else problems.push({ id: 'route', text: 'Each skill has a route alone, but no chain of up to three fusions carries ' + list(S) + ' together at Lv ' + P + '.' });
        }
        if (S.length <= normalCap && !never.length && initial + S.length <= MAX_SLOTS) cheapest = lowest();
      }
    } else if (p.lvl > P && !blocked.length && !sourceless) cheapest = lowest();

    const recipes = trees.map(tree => ({ tree, check: verify(tree, P, dlc) })).filter(r => r.check.ok);
    return { native, inherited, total, ups, problems, recipes, nearest, cheapest, ok: !problems.length && recipes.length > 0 };
  }

  /* ---------- load-time validation ---------- */
  function validate() {
    const want = DATA.expected;
    const brokenSkills = personas.some(p => p.learn.some(l => !skills[l.skill]));
    const brokenSpecials = Object.entries(DATA.specials).some(([r, l]) => !byName[r] || l.some(i => !byName[i]));
    const brokenRows = DATA.chart.table.some((row, i) => row.length !== i + 1 || row.some(r => r !== '-' && !RACES.includes(r)));
    const recipeRows = Object.values(DATA.specials).filter(l => l.length).length; // treasure demons have empty rows
    const row = (label, value, target, ok) => ({ label, value, ok: value === target && ok });
    const rules = DATA.samples.map(([a, la, b, lb, made]) => ((fuse(byName[a], la, byName[b], lb, false).result || {}).name || null) === made).concat([
      DATA.capTable.every(([min, max]) => capFor(min) === max && (!min || capFor(min - 1) < max)),
      Object.keys(DATA.party).every(n => !byName[n]),
      !TREASURE || TREASURE.table.length === TREASURE.races.length && TREASURE.elems.every(n => byName[n])
    ]);
    const pass = rules.filter(Boolean).length;
    return [
      row('Personas', names.length, want.personas, !brokenSkills),
      row('Skills', Object.keys(DATA.skills).length, want.skills, true),
      row('Chart rows', DATA.chart.table.length, want.chartRows, !brokenRows),
      row('Special recipes', recipeRows, want.specials, !brokenSpecials),
      row('DLC Personas', dlcNames.size, want.dlc, [...dlcNames].every(n => byName[n])),
      { label: 'Rule tests', value: pass + '/' + rules.length, ok: pass === rules.length }
    ];
  }

  return { MAX_SLOTS, skills, personas, byName, learnable, sourcesOf, knownAt, capFor, skillsNeededFor, typeAllows, fuse, threshold,
    edges, reachLevel, skillOptions, verify, solver, fusable, plainRecipes, evaluate, cheapestLevel, validate, nodeSkills, nodeUps, levelUps,
    usable: dlc => ctx(dlc).usable };
}
if (typeof module !== 'undefined') module.exports = { createEngine };
