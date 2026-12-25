// Ranking layer. The weights are this app's opinion; every number they act on comes from the bundled data.
function createRanker(E, DATA) {
  const PHYS = ['sla', 'str', 'pie'], MAGIC = ['fir', 'ice', 'ele', 'win', 'lig', 'dar'];
  const ELEM = { sla: 'Slash', str: 'Strike', pie: 'Pierce', fir: 'Fire', ice: 'Ice', ele: 'Elec', win: 'Wind', lig: 'Light', dar: 'Dark',
    alm: 'Almighty', ail: 'Ailment', rec: 'Recovery', sup: 'Support', pas: 'Passive' };
  const CODE = Object.fromEntries(Object.entries(ELEM).map(([k, v]) => [v, k]));

  /* Weights are [Boss Battle, Tartarus Block], 0 to 100. */
  const BASE = {
    phys: [22, 22], mag: [25, 25], alm: [30, 30], insta: [4, 26], frac: [6, 14], drainHP: [10, 14], drainSP: [26, 40], ail: [8, 20], foul: [10, 14],
    kaja1: [34, 14], kajaM: [44, 20], heat: [52, 20], nda1: [34, 10], ndaM: [46, 22], debil: [58, 20], dekaja: [26, 6], dekunda: [26, 8],
    charge: [6, 3], conc: [16, 6], bcharge: [5, 3], rebel: [12, 6], revol: [12, 6], karn: [26, 6], brk: [14, 6],
    heal1: [26, 22], healM: [34, 30], salv: [46, 34], cure1: [16, 14], cureM: [24, 20], revive: [28, 20],
    resist: [26, 20], ailres: [14, 12], dodge: [14, 12], counter: [10, 14], regen: [22, 28], invig: [34, 50], boost: [24, 24], amp: [30, 30],
    ailboost: [6, 10], instaboost: [3, 14], auto1: [40, 34], autoM: [52, 50], autoReb: [20, 18], apt: [12, 12], critB: [9, 9], critA: [11, 11],
    sharp: [16, 10], endure: [46, 22], endSoul: [56, 30], lifeaid: [26, 42], victory: [40, 62], divine: [6, 5], growth: [4, 14], ali: [34, 28],
    firm: [30, 20], surv: [8, 14], arms: [10, 12], spell: [34, 42], almboost: [8, 8], magab: [24, 24], fastheal: [12, 9], anti: [18, 6],
    soul: [16, 22], shift: [14, 22], drainab: [4, 6], single: [26, 8], multi: [8, 28], raging: [3, 3], other: [5, 5]
  };
  const ARCHETYPES = {
    autosup: { label: 'Auto-Starter & Support', focus: 'Agility', stats: [0, 0, .25, 1, 0], w: {
      auto1: [92, 88], autoM: [100, 97], autoReb: [66, 60], kaja1: [62, 34], kajaM: [80, 48], heat: [86, 42], dekaja: [48, 14], dekunda: [54, 16],
      nda1: [40, 14], ndaM: [54, 28], debil: [64, 28], endure: [62, 34], endSoul: [68, 40], invig: [50, 64], ali: [54, 46], spell: [48, 50], anti: [58, 30],
      healM: [44, 42], dodge: [24, 22], soul: [30, 42], shift: [22, 30] } },
    phys: { label: 'Physical / Crit Carry', focus: 'Strength and Luck', stats: [1, 0, 0, 0, .45], w: {
      phys: [90, 90], mag: [8, 10], alm: [14, 16], charge: [96, 46], bcharge: [84, 36], conc: [2, 2], apt: [94, 86], critA: [89, 82], critB: [79, 72], boost: [80, 78],
      amp: [88, 86], auto1: [30, 24], autoM: [40, 34], autoAtk: [85, 66], autoReb: [74, 62], rebel: [60, 30], revol: [58, 28], arms: [76, 84],
      single: [82, 28], multi: [28, 84], endure: [66, 34], endSoul: [74, 42], spell: [2, 2], magab: [2, 2], invig: [10, 16], drainSP: [6, 10],
      regen: [30, 40], heal1: [10, 10], healM: [12, 12], kajaAtk: [58, 26] } },
    healer: { label: 'Healer', focus: 'Endurance', stats: [0, .35, 1, 0, 0], w: {
      heal1: [80, 70], healM: [92, 94], salv: [100, 92], cure1: [58, 50], cureM: [72, 66], revive: [82, 56], divine: [86, 78], endure: [72, 42],
      endSoul: [82, 50], regen: [48, 52], invig: [66, 82], lifeaid: [50, 68], victory: [70, 86], spell: [62, 72], auto1: [48, 40], autoM: [60, 54],
      dekunda: [48, 14], resist: [32, 26], phys: [10, 10] } },
    elemutil: { label: 'Elemental Utility', focus: 'Magic', stats: [0, 1, 0, .2, 0], w: {
      mag: [86, 92], brk: [78, 42], conc: [74, 32], spell: [64, 74], invig: [58, 72], insta: [6, 40], magab: [80, 80], boost: [46, 46], amp: [52, 52],
      single: [62, 16], multi: [16, 72], phys: [12, 12], endure: [50, 24] } },
    elemspec: { label: 'Elemental Specialty', focus: 'Magic', stats: [0, 1, 0, 0, 0], w: {
      mag: [96, 95], boost: [90, 88], amp: [98, 96], conc: [95, 48], brk: [66, 28], magab: [88, 86], single: [78, 20], multi: [20, 82], spell: [62, 74],
      invig: [54, 70], phys: [8, 8], alm: [22, 24], endure: [54, 26] } },
    debuff: { label: 'Debuffer', focus: 'Agility and Luck', stats: [0, 0, 0, .6, .6], w: {
      nda1: [76, 40], ndaM: [90, 72], debil: [100, 64], ail: [54, 86], ailboost: [50, 74], foul: [58, 62], dekaja: [70, 24], brk: [48, 20],
      invig: [52, 62], spell: [56, 60], endure: [54, 28], phys: [12, 12], insta: [4, 36], auto1: [44, 36] } },
    sp: { label: 'SP / Sustain', focus: 'Endurance and Magic', stats: [0, .5, .8, 0, 0], w: {
      invig: [96, 98], drainSP: [84, 89], lifeaid: [86, 93], victory: [98, 100], spell: [88, 91], regen: [74, 80], soul: [58, 74], drainab: [44, 52],
      arms: [48, 56], endure: [50, 26], drainHP: [40, 46], growth: [6, 20], divine: [14, 12] } },
    almighty: { label: 'Almighty / Nuke', focus: 'Magic', stats: [0, 1, 0, 0, 0], w: {
      alm: [97, 97], almboost: [96, 94], conc: [94, 50], spell: [76, 84], invig: [66, 80], single: [30, 6], multi: [72, 85], drainSP: [48, 62],
      victory: [66, 82], mag: [30, 32], phys: [8, 8], endure: [58, 28], magab: [6, 6] } }
  };

  /* ---------- skill categories, read from each skill's own data row ---------- */
  const NAMED = { 'Heat Riser': 'heat', Debilitate: 'debil', Dekaja: 'dekaja', Dekunda: 'dekunda', Charge: 'charge', Concentrate: 'conc',
    'Bloody Charge': 'bcharge', Rebellion: 'rebel', Revolution: 'revol', Salvation: 'salv', 'Life Drain': 'drainHP', 'Spirit Drain': 'drainSP',
    'Foul Breath': 'foul', 'Stagnant Air': 'foul', 'Ghastly Wail': 'ail', 'Auto Rebellion': 'autoReb', 'Apt Pupil': 'apt', 'Crit Rate Boost': 'critB',
    'Crit Rate Amp': 'critA', 'Sharp Student': 'sharp', Endure: 'endure', 'Enduring Soul': 'endSoul', 'Life Aid': 'lifeaid', 'Victory Cry': 'victory',
    'Divine Grace': 'divine', 'Ali Dance': 'ali', 'Firm Stance': 'firm', 'Arms Master': 'arms', 'Spell Master': 'spell', 'Almighty Boost': 'almboost',
    'Magic Ability': 'magab', 'Drain Ability': 'drainab', 'Single-Target Boost': 'single', 'Multi-Target Boost': 'multi', 'Raging Tiger': 'raging',
    'Fast Heal': 'fastheal', 'Insta-Heal': 'fastheal', 'Unshaken Will': 'ailres', 'Resist Ailments': 'ailres', 'Hama Boost': 'instaboost', 'Mudo Boost': 'instaboost' };
  function category(s) {
    if (NAMED[s.name]) return NAMED[s.name];
    const all = /^All/.test(s.target);
    if (PHYS.includes(s.elem)) return 'phys';
    if (MAGIC.includes(s.elem)) return s.power ? 'mag' : s.cond === 'FMTFracDamage' ? 'frac' : 'insta';
    if (s.elem === 'alm') return 'alm';
    if (s.elem === 'ail') return 'ail';
    if (s.elem === 'rec') return s.cond === 'FMTRecarm' || /^Recarm/.test(s.name) ? 'revive' : /^(Patra|Me Patra|Baisudi|Mabaisudi|Amrita)/.test(s.name)
      ? (all ? 'cureM' : 'cure1') : all ? 'healM' : 'heal1';
    if (s.elem === 'sup') return /kaja$/.test(s.name) ? (all ? 'kajaM' : 'kaja1') : /unda$/.test(s.name) ? (all ? 'ndaM' : 'nda1')
      : /karn$/.test(s.name) ? 'karn' : / Break$/.test(s.name) ? 'brk' : 'other';
    const c = s.cond;
    if (c === 'FMTAutoSkill') return /^Auto /.test(s.name) ? (/ Ma/.test(s.name) ? 'autoM' : 'auto1') : 'anti';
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

  /** What the free-text target field says. Names and floors are looked up in enemy-data.json. */
  const WORDS = { slash: 'sla', strike: 'str', pierce: 'pie', fire: 'fir', agi: 'fir', ice: 'ice', bufu: 'ice', elec: 'ele', electric: 'ele', electricity: 'ele',
    zio: 'ele', wind: 'win', garu: 'win', light: 'lig', hama: 'lig', kouha: 'lig', dark: 'dar', mudo: 'dar', eiha: 'dar' };
  const FILLER = new Set(['weak', 'weakness', 'to', 'against', 'and', 'or', 'vs', 'element']);
  const enemyList = Object.entries(DATA.enemies).map(([name, [lvl, area, resists, boss]]) => ({ name, lvl, area, resists, boss: !!boss }));
  function readTarget(text, mode) {
    const q = text.trim().toLowerCase().replace(/\s+/g, ' ');
    const none = { weak: {}, resist: {}, note: '', matched: [] };
    if (!q) return none;
    const words = q.split(/[^a-z]+/).filter(Boolean);
    const els = [...new Set(words.map(w => WORDS[w]).filter(Boolean))];
    if (els.length && words.every(w => WORDS[w] || FILLER.has(w))) {
      return { weak: Object.fromEntries(els.map(e => [e, 1])), resist: {}, matched: [], note: 'Favouring ' + els.map(e => ELEM[e]).join(', ') + '.' };
    }
    let hits = [], what = '';
    if (mode === 'boss') {
      hits = enemyList.filter(e => e.name.toLowerCase() === q);
      if (!hits.length && q.length > 2) hits = enemyList.filter(e => e.name.toLowerCase().includes(q));
      if (hits.some(e => e.boss)) hits = hits.filter(e => e.boss);
      what = hits.length > 3 ? hits.slice(0, 3).map(e => e.name).join(', ') + ' and ' + (hits.length - 3) + ' more' : hits.map(e => e.name).join(', ');
    } else {
      const floor = +(q.match(/\d+/) || [0])[0], block = q.replace(/[\d-]+f?/g, '').replace(/\b(floor|block|tartarus)\b/g, '').trim();
      const inBlock = e => !block || (e.area.toLowerCase() + ' ').startsWith(block + ' ');
      hits = enemyList.filter(e => {
        const m = e.area.match(/(\d+)(?:-(\d+))?$/);
        return m && inBlock(e) && (!floor || (floor >= +m[1] && floor <= +(m[2] || m[1])));
      });
      if (!floor && !block) hits = [];
      what = hits.length + ' enemies';
    }
    if (!hits.length) return Object.assign(none, { note: mode === 'boss'
      ? 'No match in the enemy data. Try a boss name or an element such as Fire.' : 'No match in the enemy data. Try Arqa II or a floor number.' });
    const weak = {}, resist = {};
    DATA.config.resistElems.forEach((e, i) => {
      const w = hits.filter(h => /[wz]/.test(h.resists[i])).length, r = hits.filter(h => /[nrd]/.test(h.resists[i])).length;
      if (w) weak[e] = w / hits.length;
      if (r) resist[e] = r / hits.length;
    });
    const top = Object.entries(weak).sort((a, b) => b[1] - a[1]);
    const names = top.slice(0, 4).map(([e]) => ELEM[e] + (hits.length > 1 ? ' (' + hits.filter(h => /[wz]/.test(h.resists[DATA.config.resistElems.indexOf(e)])).length + ')' : ''));
    return { weak, resist, matched: hits, note: what + ': ' + (names.length ? 'weak to ' + names.join(', ') : 'no weakness listed') + '.' };
  }

  /** Element an Elemental Specialty build commits to. */
  function specialty(p, env) {
    if (env.element && env.element !== 'auto') return env.element;
    const can = MAGIC.filter(e => E.typeAllows(p, { elem: e }));
    const score = e => {
      let t = 0;
      for (const l of p.learn) { const s = E.skills[l.skill], i = info[l.skill]; if (i.el === e) t += i.cat === 'mag' ? 2 : i.cat === 'boost' || i.cat === 'amp' ? 3 : .5; }
      return t + (env.target.weak[e] || 0) * 6 - (env.target.resist[e] || 0) * 6;
    };
    return (can.length ? can : MAGIC).slice().sort((a, b) => score(b) - score(a))[0];
  }

  const AILMENT = /Freeze|Shock|Dizzy|Poison|Charm|Distress|Confuse|Fear|Rage/;
  const inflicts = (k, effect) => effect === 'ailments' ? AILMENT.test(E.skills[k].effect) && !E.skills[k].passive
    : E.skills[k].effect.includes(effect) && !E.skills[k].passive && !['rec', 'sup'].includes(E.skills[k].elem);

  /** True when known skill k already does what stat skill s does (Matarukaja covers Tarukaja, Auto Mataru covers both). */
  function statSkill(name) {
    const m = name.match(/^(Auto )?(Ma)?(taru|raku|suku)(kaja|nda)?$/i);
    return m && { auto: !!m[1], all: !!m[2], stat: m[3].toLowerCase(), down: m[4] === 'nda' };
  }
  function covers(k, name) {
    const b = statSkill(name);
    if (!b) return false;
    if (k === 'Debilitate') return b.down;
    if (k === 'Heat Riser') return !b.down && !b.auto && !b.all;
    const a = statSkill(k);
    return !!a && a.stat === b.stat && a.down === b.down && a.all >= b.all && a.auto >= b.auto;
  }

  /** env: { arch, mode: 'boss'|'block', target, P, dlc, element }. known = skills already on the build. */
  function skillScore(s, env, known, focusEl) {
    const i = info[s.name], A = ARCHETYPES[env.arch].w, t = env.mode === 'boss' ? 0 : 1, peak = peaks(env.P, env.dlc);
    let cat = i.cat;
    if (A.autoAtk && (s.name === 'Auto Tarukaja' || s.name === 'Auto Mataru')) cat = 'autoAtk';
    else if (A.kajaAtk && /tarukaja$/i.test(s.name)) cat = 'kajaAtk';
    let v = (A[cat] || BASE[cat] || BASE.other)[t];
    if (ATTACK.has(i.cat)) {
      v *= .35 + .65 * Math.sqrt(Math.min(1, i.eff / (peak[i.cat + i.aoe] || 1)));
      v *= t ? (i.aoe ? 1 : .62) : (i.aoe && i.cat !== 'alm' ? .72 : 1);
    } else if (TIERED.has(i.cat)) v *= .55 + .45 * Math.min(1, s.rank / (peak[i.cat] || 1));
    if (i.cat === 'ail' || i.cat === 'insta') v *= t === (i.aoe ? 1 : 0) ? 1 : .75;

    const elemental = i.cat === 'mag' || i.cat === 'phys' || i.cat === 'boost' || i.cat === 'amp' || i.cat === 'brk';
    if (elemental) v *= 1 + .25 * (env.target.weak[i.el] || 0) - .6 * (env.target.resist[i.el] || 0);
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
    const at = E.learnable.filter(s => isCore(s.name, env.arch, info[s.name].el) && !s.unique)
      .flatMap(s => E.sourcesOf[s.name].filter(x => env.dlc || !x.p.dlc).map(x => ({ s, x }))).sort((a, b) => a.x.lv - b.x.lv)[0];
    return at && at.x.lv > env.P ? 'No ' + ARCHETYPES[env.arch].label + ' core skill exists at Lv ' + env.P + '. The first is ' + at.s.name + ' from ' +
      at.x.p.name + ' at Lv ' + at.x.lv + '.' : '';
  }

  function rankPersonas(env) {
    const pool = E.usable(env.dlc).filter(p => p.lvl <= env.P), W = ARCHETYPES[env.arch].stats;
    const wSum = W.reduce((a, b) => a + b, 0), fit = p => p.stats.reduce((t, v, i) => t + v * W[i], 0) / wSum;
    const topFit = Math.max(...pool.map(fit)), main = W.indexOf(Math.max(...W));
    const rows = pool.map(p => {
      const native = E.knownAt(p, env.P), focusEl = env.arch === 'elemspec' ? specialty(p, env) : null;
      const nat = native.map(n => ({ n, v: skillScore(E.skills[n], env, native.filter(k => k !== n), focusEl) })).sort((a, b) => b.v - a.v);
      const free = Math.max(0, E.MAX_SLOTS - native.length);
      const inh = E.learnable.filter(s => !s.unique && !native.includes(s.name) && E.reachLevel(p, s.name, 3, env.dlc) <= env.P)
        .map(s => ({ n: s.name, v: skillScore(s, env, native, focusEl) })).sort((a, b) => b.v - a.v);
      const picks = Math.min(4, free);
      const kit = nat.slice(0, 5).reduce((t, x) => t + x.v, 0) + .55 * inh.slice(0, picks).reduce((t, x) => t + x.v, 0);
      const growth = p.growth.reduce((t, v, i) => t + v * W[i], 0) / wSum;
      const core = native.some(n => isCore(n, env.arch, focusEl)) || inh.some(x => isCore(x.n, env.arch, focusEl));
      const score = 50 * fit(p) / topFit + 32 * Math.min(1, kit / 420) + 10 * Math.min(1, growth / 30) + 8 * p.lvl / env.P;
      return { p, native, free, focusEl, nat, inh, core, score };
    });
    if (rows.some(r => r.core)) for (const r of rows) if (!r.core) r.score *= .6; // cannot do the job at all
    rows.sort((a, b) => b.score - a.score || b.p.lvl - a.p.lvl);
    for (const r of rows) {
      const p = r.p, place = pool.filter(q => q.stats[main] > p.stats[main]).length + 1;
      const good = r.nat.filter(x => x.v >= 45).slice(0, 2).map(x => x.n), gain = r.inh.filter(x => x.v >= 45).slice(0, r.free > 1 ? 2 : r.free).map(x => x.n);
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

  /** Greedy pick of the best set that still has a verified recipe. */
  function suggest(p, env, ranked, keepLv) {
    const room = Math.min(E.MAX_SLOTS - ranked.native.length, p.special ? 6 : 4), S = [];
    const open = ranked.options.filter(o => o.state === 'open' && o.score >= 12).slice(0, 60);
    const tried = new Set();
    for (let tries = 0; S.length < room && tries < 14; tries++) {
      let best = null, top = 0;
      for (const o of open) {
        if (tried.has(o.skill.name)) continue;
        const v = skillScore(o.skill, env, ranked.native.concat(S), ranked.focusEl) - (o.fusions - 1) * 3;
        if (v > top) { top = v; best = o.skill.name; }
      }
      if (!best) break;
      tried.add(best);
      if (E.solver(env.P, env.dlc).solve(p, S.concat(best))) S.push(best);
    }
    return S;
  }

  return { ARCHETYPES, ELEM, MAGIC, STAT, info, readTarget, coreNote, rankPersonas, rankSkills, suggest, skillScore, enemyList };
}
if (typeof module !== 'undefined') module.exports = { createRanker };
