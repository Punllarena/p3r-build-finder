// Ranking layer. The weights are this app's opinion; every number they act on comes from the bundled data.
function createRanker(E, DATA) {
  const PHYS = ['sla', 'str', 'pie', 'phy', 'gun'], MAGIC = DATA.config.resistElems.filter(e => !PHYS.includes(e) && e !== 'alm');
  const ELEM = { sla: 'Slash', str: 'Strike', pie: 'Pierce', fir: 'Fire', ice: 'Ice', ele: 'Elec', win: 'Wind', lig: 'Light', dar: 'Dark',
    phy: 'Phys', gun: 'Gun', psy: 'Psy', nuk: 'Nuke', ble: 'Bless', cur: 'Curse', alm: 'Almighty', ail: 'Ailment', rec: 'Recovery', sup: 'Support', pas: 'Passive' };
  const CODE = Object.fromEntries(Object.entries(ELEM).map(([k, v]) => [v, k]));

  /* Weights are 0 to 100. */
  const BASE = {
    phys: 22, mag: 25, alm: 30, insta: 15, frac: 10, drainHP: 12, drainSP: 33, ail: 14, foul: 12,
    kaja1: 24, kajaM: 32, heat: 36, nda1: 22, ndaM: 34, debil: 39, dekaja: 16, dekunda: 17,
    charge: 5, conc: 11, bcharge: 4, rebel: 9, revol: 9, karn: 16, brk: 10,
    heal1: 24, healM: 32, salv: 40, cure1: 15, cureM: 22, revive: 24,
    resist: 23, ailres: 13, dodge: 13, counter: 12, regen: 25, invig: 42, boost: 24, amp: 30,
    ailboost: 8, instaboost: 9, auto1: 37, autoM: 51, autoReb: 19, apt: 12, critB: 9, critA: 11,
    sharp: 13, endure: 34, endSoul: 43, lifeaid: 34, victory: 51, divine: 6, growth: 9, ali: 31,
    firm: 25, surv: 11, arms: 11, spell: 38, almboost: 8, magab: 24, fastheal: 11, anti: 12,
    soul: 19, shift: 18, drainab: 5, single: 17, multi: 18, raging: 3, other: 5
  };
  const ARCHETYPES = {
    autosup: { label: 'Auto-Starter & Support', focus: 'Agility', stats: [0, 0, .25, 1, 0], w: {
      auto1: 90, autoM: 99, autoReb: 63, kaja1: 48, kajaM: 64, heat: 64, dekaja: 31, dekunda: 35,
      nda1: 27, ndaM: 41, debil: 46, endure: 48, endSoul: 54, invig: 57, ali: 50, spell: 49, anti: 44,
      healM: 43, dodge: 23, soul: 36, shift: 26 } },
    phys: { label: 'Physical / Crit Carry', focus: 'Strength and Luck', stats: [1, 0, 0, 0, .45], w: {
      phys: 90, mag: 9, alm: 15, charge: 71, bcharge: 60, conc: 2, apt: 90, critA: 86, critB: 76, boost: 79,
      amp: 87, auto1: 27, autoM: 37, autoAtk: 76, autoReb: 68, rebel: 45, revol: 43, arms: 80,
      single: 55, multi: 56, endure: 50, endSoul: 58, spell: 2, magab: 2, invig: 13, drainSP: 8,
      regen: 35, heal1: 10, healM: 12, kajaAtk: 42 } },
    healer: { label: 'Healer', focus: 'Endurance', stats: [0, .35, 1, 0, 0], w: {
      heal1: 75, healM: 93, salv: 96, cure1: 54, cureM: 69, revive: 69, divine: 82, endure: 57,
      endSoul: 66, regen: 50, invig: 74, lifeaid: 59, victory: 78, spell: 67, auto1: 44, autoM: 57,
      dekunda: 31, resist: 29, phys: 10 } },
    elemutil: { label: 'Elemental Utility', focus: 'Magic', stats: [0, 1, 0, .2, 0], w: {
      mag: 89, brk: 60, conc: 53, spell: 69, invig: 65, insta: 23, magab: 80, boost: 46, amp: 52,
      single: 39, multi: 44, phys: 12, endure: 37 } },
    elemspec: { label: 'Elemental Specialty', focus: 'Magic', stats: [0, 1, 0, 0, 0], w: {
      mag: 96, boost: 89, amp: 97, conc: 72, brk: 47, magab: 87, single: 49, multi: 51, spell: 68,
      invig: 62, phys: 8, alm: 23, endure: 40 } },
    debuff: { label: 'Debuffer', focus: 'Agility and Luck', stats: [0, 0, 0, .6, .6], w: {
      nda1: 58, ndaM: 81, debil: 82, ail: 70, ailboost: 62, foul: 60, dekaja: 47, brk: 34,
      invig: 57, spell: 58, endure: 41, phys: 12, insta: 20, auto1: 40 } },
    sp: { label: 'SP / Sustain', focus: 'Endurance and Magic', stats: [0, .5, .8, 0, 0], w: {
      invig: 97, drainSP: 87, lifeaid: 90, victory: 99, spell: 90, regen: 77, soul: 66, drainab: 48,
      arms: 52, endure: 38, drainHP: 43, growth: 13, divine: 13 } },
    almighty: { label: 'Almighty / Nuke', focus: 'Magic', stats: [0, 1, 0, 0, 0], w: {
      alm: 97, almboost: 95, conc: 72, spell: 80, invig: 73, single: 18, multi: 79, drainSP: 55,
      victory: 74, mag: 31, phys: 8, endure: 43, magab: 6 } },
    custom: { label: 'Custom', custom: true } // the player picks the stats and skills; nothing is suggested
  };

  /* ---------- skill categories, read from each skill's own data row ---------- */
  const NAMED = { 'Heat Riser': 'heat', Debilitate: 'debil', Dekaja: 'dekaja', Dekunda: 'dekunda', Charge: 'charge', Concentrate: 'conc',
    'Bloody Charge': 'bcharge', Rebellion: 'rebel', Revolution: 'revol', Salvation: 'salv', 'Life Drain': 'drainHP', 'Spirit Drain': 'drainSP',
    'Foul Breath': 'foul', 'Stagnant Air': 'foul', 'Ghastly Wail': 'ail', 'Auto Rebellion': 'autoReb', 'Apt Pupil': 'apt', 'Crit Rate Boost': 'critB',
    'Crit Rate Amp': 'critA', 'Sharp Student': 'sharp', Endure: 'endure', 'Enduring Soul': 'endSoul', 'Life Aid': 'lifeaid', 'Victory Cry': 'victory',
    'Divine Grace': 'divine', 'Ali Dance': 'ali', 'Firm Stance': 'firm', 'Arms Master': 'arms', 'Spell Master': 'spell', 'Almighty Boost': 'almboost',
    'Magic Ability': 'magab', 'Drain Ability': 'drainab', 'Single-Target Boost': 'single', 'Multi-Target Boost': 'multi', 'Raging Tiger': 'raging',
    'Fast Heal': 'fastheal', 'Insta-Heal': 'fastheal', 'Unshaken Will': 'ailres', 'Resist Ailments': 'ailres', 'Hama Boost': 'instaboost', 'Mudo Boost': 'instaboost',
    'Fortified Moxy': 'critB', 'Adverse Resolve': 'critB', 'Trigger Happy': 'critB', 'Heat Up': 'lifeaid', 'Ambient Aid': 'ailboost', Tetraja: 'surv', Thermopylae: 'other' };
  function category(s) {
    if (NAMED[s.name]) return NAMED[s.name];
    const all = /^All/.test(s.target);
    if (PHYS.includes(s.elem)) return 'phys';
    if (MAGIC.includes(s.elem)) return s.power ? 'mag' : s.cond === 'FMTFracDamage' ? 'frac' : 'insta';
    if (s.elem === 'alm') return 'alm';
    if (s.elem === 'ail') return 'ail';
    if (s.elem === 'rec') return s.cond === 'FMTRecarm' || /^Recarm/.test(s.name) ? 'revive' : /^(Patra|Me Patra|Baisudi|Mabaisudi|Amrita|Energy)/.test(s.name)
      ? (all ? 'cureM' : 'cure1') : all ? 'healM' : 'heal1';
    if (s.elem === 'sup') return /kaja$/.test(s.name) ? (all ? 'kajaM' : 'kaja1') : /unda$/.test(s.name) ? (all ? 'ndaM' : 'nda1')
      : /karn$| Wall$/.test(s.name) ? 'karn' : / Break$/.test(s.name) && CODE[s.effect] ? 'brk' : 'other';
    const c = s.cond;
    if (c === 'FMTAutoSkill') return /kaja$/.test(s.effect) ? (/^Ma/.test(s.effect) ? 'autoM' : 'auto1') : 'anti';
    if (c === 'FMTElemBoost') return / Boost$/.test(s.name) ? 'boost' : 'amp';
    if (c === 'FMTAilmentBoost') return 'ailboost';
    if (/^FMT(Resist|Null|Repel|Drain)Elem$/.test(c)) return 'resist';
    if (/^FMT(Resist|Null)Ailment$/.test(c)) return 'ailres';
    if (c === 'FMTDodgeElem') return 'dodge';
    if (c === 'FMTPersonaCounterN') return 'counter';
    if (c === 'FMTRegenerateN') return 'regen';
    if (c === 'FMTInvigorateN') return 'invig';
    if (c === 'FMTGrowthN') return 'growth';
    if (/^Soul /.test(s.name)) return 'soul';
    if (/^Shift /.test(s.name)) return 'shift';
    if (/^(Survive|Endure|Survival) /.test(s.name)) return 'surv';
    return 'other';
  }
  const ATTACK = new Set(['phys', 'mag', 'alm']);
  const TIERED = new Set(['heal1', 'healM', 'cure1', 'cureM', 'revive', 'regen', 'invig', 'resist', 'dodge', 'counter', 'growth', 'soul', 'shift', 'ailres', 'ail', 'insta']);
  const info = {};
  for (const s of E.learnable) {
    const cat = category(s);
    info[s.name] = { cat, aoe: /^(All|Universal)/.test(s.target), eff: s.power * (s.minHits + s.maxHits) / 2,
      el: cat === 'boost' || cat === 'amp' || cat === 'brk' ? CODE[s.effect] : s.elem };
  }

  /* Best attack power and tier on offer at a level, so "strong" means strong for that level. */
  const peakCache = {};
  function peaks(P, dlc) {
    const key = P + '|' + +dlc;
    if (peakCache[key]) return peakCache[key];
    const out = {};
    for (const s of E.learnable) {
      if (s.unique || !E.sourcesOf[s.name].some(x => x.lv <= P && (dlc || !x.p.dlc))) continue;
      const i = info[s.name], k = ATTACK.has(i.cat) ? i.cat + i.aoe : i.cat;
      out[k] = Math.max(out[k] || 1, ATTACK.has(i.cat) ? i.eff : s.rank);
    }
    return (peakCache[key] = out);
  }

  /** Element an Elemental Specialty build commits to. */
  function specialty(p, env) {
    if (env.element && env.element !== 'auto') return env.element;
    const can = MAGIC.filter(e => E.typeAllows(p, { elem: e }));
    const score = e => {
      let t = 0;
      for (const l of p.learn) { const s = E.skills[l.skill], i = info[l.skill]; if (i.el === e) t += i.cat === 'mag' ? 2 : i.cat === 'boost' || i.cat === 'amp' ? 3 : .5; }
      return t;
    };
    return (can.length ? can : MAGIC).slice().sort((a, b) => score(b) - score(a))[0];
  }

  const AILMENT = /Freeze|Shock|Dizzy|Poison|Charm|Distress|Confuse|Fear|Rage|Burn|Sleep|Forget|Brainwash|Despair/;
  const inflicts = (k, effect) => /^ailments?$/.test(effect) ? AILMENT.test(E.skills[k].effect) && !E.skills[k].passive
    : E.skills[k].effect.includes(effect) && !E.skills[k].passive && !['rec', 'sup'].includes(E.skills[k].elem);

  /** True when known skill k already does what stat skill s does (Matarukaja covers Tarukaja, Auto Mataru covers both). */
  function statSkill(name) {
    const s = E.skills[name], auto = s.cond === 'FMTAutoSkill', m = (auto ? s.effect : name).match(/^(Ma)?(taru|raku|suku)(kaja|nda)$/i);
    return m && { auto, all: !!m[1], stat: m[2].toLowerCase(), down: m[3] === 'nda' };
  }
  function covers(k, name) {
    const b = statSkill(name);
    if (!b) return false;
    if (k === 'Debilitate') return b.down;
    if (k === 'Heat Riser') return !b.down && !b.auto && !b.all;
    const a = statSkill(k);
    return !!a && a.stat === b.stat && a.down === b.down && a.all >= b.all && a.auto >= b.auto;
  }

  /** env: { arch, P, dlc, element, stats, want }. known = skills already on the build. */
  function skillScore(s, env, known, focusEl) {
    if (env.arch === 'custom') return s.rank * 10 + (env.want.includes(s.name) ? 1000 : 0);
    const i = info[s.name], A = ARCHETYPES[env.arch].w, peak = peaks(env.P, env.dlc);
    let cat = i.cat;
    const buff = statSkill(s.name);
    if (A.autoAtk && buff && buff.stat === 'taru' && !buff.down) cat = buff.auto ? 'autoAtk' : 'kajaAtk';
    let v = A[cat] || BASE[cat] || BASE.other;
    if (ATTACK.has(i.cat)) v *= .35 + .65 * Math.sqrt(Math.min(1, i.eff / (peak[i.cat + i.aoe] || 1)));
    else if (TIERED.has(i.cat)) v *= .55 + .45 * Math.min(1, s.rank / (peak[i.cat] || 1));

    const elemental = i.cat === 'mag' || i.cat === 'phys' || i.cat === 'boost' || i.cat === 'amp' || i.cat === 'brk';
    const uses = new Set(known.filter(k => ATTACK.has(info[k].cat)).map(k => info[k].el));
    if (env.arch === 'elemspec' && elemental && i.el !== focusEl) v *= .22;
    else if (env.arch === 'phys' && elemental && !PHYS.includes(i.el)) v *= .15;
    else if ((i.cat === 'boost' || i.cat === 'amp') && !uses.has(i.el) && i.el !== focusEl) v *= .3;
    if (env.arch === 'elemutil' && i.cat === 'mag' && uses.has(i.el)) v *= .8; // coverage first
    if (i.cat === 'brk' && !uses.has(i.el) && i.el !== focusEl) v *= .7;
    if (i.cat === 'ailboost' && !known.some(k => inflicts(k, s.effect))) v *= .3;
    if (i.cat === 'almboost' && !known.some(k => info[k].cat === 'alm')) v *= .7;

    // A weaker copy of something the build already has is worth little.
    for (const k of known) {
      const o = info[k];
      if (k !== s.name && covers(k, s.name)) v *= .3;
      if (k === s.name || o.cat !== i.cat) continue;
      if (ATTACK.has(i.cat)) { if (o.aoe === i.aoe && (i.cat !== 'mag' || o.el === i.el)) v *= o.eff >= i.eff ? .25 : .8; }
      else if ((i.cat === 'heal1' || i.cat === 'healM' || i.cat === 'cure1' || i.cat === 'cureM' || i.cat === 'revive') && E.skills[k].rank >= s.rank) v *= .25;
      else if ((i.cat === 'resist' || i.cat === 'dodge' || i.cat === 'ailres' || i.cat === 'counter' || i.cat === 'growth')) v *= .6;
    }
    return Math.max(0, Math.min(100, v));
  }

  const STAT = ['Strength', 'Magic', 'Endurance', 'Agility', 'Luck'];
  const join = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

  /** The skills an archetype cannot do without. */
  const CORE = { autosup: ['auto1', 'autoM', 'kajaM', 'kaja1'], phys: ['phys'], healer: ['heal1', 'healM', 'salv'], elemutil: ['mag'], elemspec: ['mag'],
    debuff: ['nda1', 'ndaM', 'debil', 'ail'], sp: ['invig', 'drainSP', 'lifeaid', 'regen', 'spell', 'victory'], almighty: ['alm'] };
  const isCore = (n, arch, focusEl) => CORE[arch].includes(info[n].cat) && (arch !== 'elemspec' || info[n].el === focusEl);

  /** Earliest level any persona learns a core skill, when nothing on offer has one yet. */
  function coreNote(env) {
    if (env.arch === 'custom') return '';
    const at = E.learnable.filter(s => isCore(s.name, env.arch, info[s.name].el) && !s.unique)
      .flatMap(s => E.sourcesOf[s.name].filter(x => env.dlc || !x.p.dlc).map(x => ({ s, x }))).sort((a, b) => a.x.lv - b.x.lv)[0];
    return at && at.x.lv > env.P ? 'No ' + ARCHETYPES[env.arch].label + ' core skill exists at Lv ' + env.P + '. The first is ' + at.s.name + ' from ' +
      at.x.p.name + ' at Lv ' + at.x.lv + '.' : '';
  }

  /** Stats an archetype looks at, as indexes into St Ma En Ag Lu. */
  const focusStats = env => env.arch === 'custom' ? env.stats : [0, 1, 2, 3, 4].filter(i => ARCHETYPES[env.arch].stats[i] >= .4);

  const available = env => E.usable(env.dlc).filter(p => p.lvl <= env.P && !p.treasure); // treasure demons are ingredients only

  /** Custom: Personas that can hold most of the wanted skills come first, then the best favoured stats, then level. */
  function rankCustom(env) {
    const pool = available(env);
    const fit = p => env.stats.reduce((t, i) => t + p.stats[i], 0), top = Math.max(1, ...pool.map(fit));
    return pool.map(p => {
      const native = E.knownAt(p, env.P);
      const missing = env.want.filter(s => !native.includes(s) && E.reachLevel(p, s, 3, env.dlc) > env.P);
      const have = env.want.length - missing.length;
      const why = missing.map(s => s + (E.typeAllows(p, E.skills[s]) ? ' is out of reach at Lv ' + env.P : ' is blocked by its inherit type')).join('. ');
      return { p, native, free: Math.max(0, E.MAX_SLOTS - native.length), have, why: env.want.length ? 'Can hold ' + have + ' of your ' + env.want.length + ' skills.' + (why ? ' ' + why + '.' : '') : '',
        score: have * 1000 + (env.stats.length ? 100 * fit(p) / top + 8 * p.lvl / env.P : p.lvl) };
    }).sort((x, y) => y.score - x.score || y.p.lvl - x.p.lvl);
  }

  function rankPersonas(env) {
    if (env.arch === 'custom') return rankCustom(env);
    const pool = available(env), W = ARCHETYPES[env.arch].stats;
    const wSum = W.reduce((a, b) => a + b, 0), fit = p => p.stats.reduce((t, v, i) => t + v * W[i], 0) / wSum;
    const topFit = Math.max(...pool.map(fit)), main = W.indexOf(Math.max(...W));
    const rows = pool.map(p => {
      const native = E.knownAt(p, env.P), focusEl = env.arch === 'elemspec' ? specialty(p, env) : null;
      const nat = native.map(n => ({ n, v: skillScore(E.skills[n], env, native.filter(k => k !== n), focusEl) })).sort((a, b) => b.v - a.v);
      const free = Math.max(0, E.MAX_SLOTS - native.length);
      const inh = E.learnable.filter(s => !s.unique && !native.includes(s.name) && E.reachLevel(p, s.name, 3, env.dlc) <= env.P)
        .map(s => ({ n: s.name, v: skillScore(s, env, native, focusEl) })).sort((a, b) => b.v - a.v);
      const picks = Math.min(4, E.MAX_SLOTS - E.knownAt(p, p.lvl).length); // later natives can be replaced, so only fusion slots limit this
      const kit = nat.slice(0, 5).reduce((t, x) => t + x.v, 0) + .55 * inh.slice(0, picks).reduce((t, x) => t + x.v, 0);
      const growth = p.growth.reduce((t, v, i) => t + v * W[i], 0) / wSum;
      const core = native.some(n => isCore(n, env.arch, focusEl)) || inh.some(x => isCore(x.n, env.arch, focusEl));
      const score = 50 * fit(p) / topFit + 32 * Math.min(1, kit / 420) + 10 * Math.min(1, growth / 30) + 8 * p.lvl / env.P;
      return { p, native, free, focusEl, nat, inh, core, score };
    });
    if (rows.some(r => r.core)) for (const r of rows) if (!r.core) r.score *= .6; // cannot do the job at all
    for (const r of rows) if (!E.fusable(r.p, env.P, env.dlc)) r.score *= .6; // no recipe to show yet
    rows.sort((a, b) => b.score - a.score || b.p.lvl - a.p.lvl);
    for (const r of rows) {
      const p = r.p, place = pool.filter(q => q.stats[main] > p.stats[main]).length + 1;
      const good = r.nat.filter(x => x.v >= 45).slice(0, 2).map(x => x.n), gain = r.inh.filter(x => x.v >= 45).slice(0, 2).map(x => x.n);
      const bits = [];
      bits.push(STAT[main] + ' ' + p.stats[main] + (place <= 10 && pool.length > 1 ? ', ' + (place === 1 ? 'highest' : nth(place) + ' highest') + ' of ' + pool.length + ' available.'
        : pool.length === 1 ? ', the only Persona available.' : '.'));
      if (r.focusEl) bits.push(ELEM[r.focusEl] + ' specialist.');
      if (good.length) bits.push('Knows ' + join(good) + '.');
      if (gain.length) bits.push('Can inherit ' + join(gain) + '.');
      r.why = bits.join(' ');
    }
    return rows;
  }

  /** Inheritable skills for one persona, best first. */
  function rankSkills(p, env, keepLv) {
    const native = E.knownAt(p, keepLv), focusEl = env.arch === 'elemspec' ? specialty(p, env) : null;
    const { options, blocked } = E.skillOptions(p, env.P, env.dlc, keepLv);
    for (const o of options) o.score = skillScore(o.skill, env, native, focusEl);
    options.sort((a, b) => b.score - a.score || b.skill.rank - a.skill.rank || (a.skill.name < b.skill.name ? -1 : 1));
    return { options, blocked, focusEl, native };
  }

  /** Which skill to forget when all 8 slots are full: the least useful one, sparing the chosen inherited skills. */
  const forgetter = (env, focusEl, spare) => (cur, incoming) => {
    const all = cur.concat(incoming);
    const worth = s => skillScore(E.skills[s], env, all.filter(k => k !== s), focusEl) + (spare.includes(s) ? 1000 : 0);
    return all.map(s => [s, worth(s)]).reduce((a, b) => b[1] <= a[1] ? b : a)[0];
  };
  /** Total worth of the build after levelling to keepLv, and whether anything had to go. */
  function outcome(p, env, S, keepLv, focusEl) {
    const { skills, events } = E.levelUps(p, S, keepLv, forgetter(env, focusEl, S));
    return { full: events.length > 0, worth: skills.reduce((t, s) => t + skillScore(E.skills[s], env, skills.filter(k => k !== s), focusEl), 0) };
  }

  /** Greedy pick of the best set that still has a verified recipe. */
  function suggest(p, env, ranked, keepLv) {
    if (env.arch === 'custom') return env.want.filter(s => !ranked.native.includes(s));
    const room = Math.min(E.MAX_SLOTS - E.knownAt(p, p.lvl).length, p.special ? 6 : 4), S = [];
    const open = ranked.options.filter(o => o.state === 'open' && o.score >= 12).slice(0, 60);
    const tried = new Set();
    for (let tries = 0; S.length < room && tries < 14; tries++) {
      let best = null, top = 40; // no filler: a weak skill is not worth suggesting
      for (const o of open) {
        if (tried.has(o.skill.name)) continue;
        const v = skillScore(o.skill, env, ranked.native.concat(S), ranked.focusEl) - (o.fusions - 1) * 3;
        if (v > top) { top = v; best = o.skill.name; }
      }
      if (!best) break;
      tried.add(best);
      const next = outcome(p, env, S.concat(best), keepLv, ranked.focusEl);
      if (next.full && next.worth <= outcome(p, env, S, keepLv, ranked.focusEl).worth) continue; // would push out something better
      const route = E.solver(env.P, env.dlc).solve(p, S.concat(best));
      if (route && route.fusions < 3) S.push(best); // a suggestion should not need a long chain
    }
    return S;
  }

  return { ARCHETYPES, ELEM, MAGIC, STAT, info, focusStats, coreNote, rankPersonas, rankSkills, suggest, forgetter, skillScore };
}
if (typeof module !== 'undefined') module.exports = { createRanker };
