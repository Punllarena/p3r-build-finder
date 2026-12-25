// Page wiring: reads the controls, asks the engine and ranker, and renders.
(function () {
  const E = createEngine(DATA), R = createRanker(E, DATA);
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const STATS = ['St', 'Ma', 'En', 'Ag', 'Lu'];
  const COLOR = { sla: '#d9c7a3', str: '#c9a27c', pie: '#b7c4a0', fir: '#ff8a5c', ice: '#8fd8ff', ele: '#ffe066', win: '#7fe0a0', lig: '#fff2b8', dar: '#b08cff',
    alm: '#e6e6f5', ail: '#e58bd0', rec: '#8af0c4', sup: '#7fb0ff', pas: '#9fb2c8' };
  const elTag = e => '<span class="el" style="--c:' + COLOR[e] + '">' + R.ELEM[e] + '</span>';
  const mark = ok => '<span class="' + (ok ? 'mark-ok' : 'mark-bad') + '"><span aria-hidden="true">' + (ok ? '✓' : '✕') + '</span><span class="sr">' + (ok ? 'pass' : 'fail') + '</span></span>';

  /* ---------- state ---------- */
  const state = { level: 20, arch: 'phys', mode: 'boss', boss: '', block: '', dlc: false, element: 'auto',
    persona: null, pinned: false, keep: null, S: [], auto: true, shown: matchMedia('(max-width: 760px)').matches ? 3 : 8, recipe: 0, q: '', el: '', locked: true, open: false };
  const KEYS = ['level', 'arch', 'mode', 'boss', 'block', 'dlc'];
  try {
    const old = JSON.parse(localStorage.getItem('p3r-build-finder') || '{}');
    if (old.level >= 1 && old.level <= 99 && R.ARCHETYPES[old.arch] && /^(boss|block)$/.test(old.mode)) for (const k of KEYS) if (typeof old[k] === typeof state[k]) state[k] = old[k];
  } catch (e) { /* storage is a convenience only */ }
  const save = () => { try { localStorage.setItem('p3r-build-finder', JSON.stringify(Object.fromEntries(KEYS.map(k => [k, state[k]])))); } catch (e) { /* same */ } };

  let env, rows, skillsView, verdict, timer;
  const keepLevel = () => Math.min(state.level, Math.max(state.persona.lvl, state.keep === null ? state.level : state.keep));

  /* ---------- update stages ---------- */
  function updateAll() {
    save();
    env = { arch: state.arch, mode: state.mode, P: state.level, dlc: state.dlc, element: state.element, target: R.readTarget(state[state.mode], state.mode) };
    rows = R.rankPersonas(env);
    if (!state.pinned || !rows.some(r => r.p === state.persona)) choose(rows[0].p, false);
    $('target-note').textContent = env.target.note;
    $('element-row').hidden = state.arch !== 'elemspec';
    renderPersonas();
    updateSkills();
  }
  function choose(p, pinned) {
    if (p !== state.persona) { state.S = []; state.auto = true; state.keep = null; state.open = false; }
    state.persona = p; state.pinned = pinned;
  }
  function updateSkills() {
    const p = state.persona;
    skillsView = R.rankSkills(p, env, keepLevel());
    state.S = state.auto ? R.suggest(p, env, skillsView, keepLevel()) : state.S.filter(s => !skillsView.native.includes(s));
    state.recipe = 0;
    renderSkills();
    updateLoadout();
  }
  function updateLoadout() {
    clearTimeout(timer);
    const p = state.persona, S = state.S.slice(), P = state.level, dlc = state.dlc;
    verdict = E.evaluate(p, S, P, keepLevel(), dlc, true);
    renderLoadout();
    if (verdict.cheapest === 'pending') timer = setTimeout(() => { verdict.cheapest = E.cheapestLevel(p, S, P, dlc); renderLoadout(); }, 30);
  }

  /** Swap a region's HTML without losing keyboard focus or scroll. */
  function paint(el, html) {
    const id = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : null, top = el.scrollTop;
    const caret = id && document.activeElement.type === 'search' ? document.activeElement.selectionStart : null;
    el.innerHTML = html;
    el.scrollTop = top;
    const back = id && $(id);
    if (back) { back.focus({ preventScroll: true }); if (caret !== null) back.setSelectionRange(caret, caret); }
  }

  /* ---------- personas ---------- */
  const statCells = p => '<span class="stats">' + STATS.map((s, i) => '<span class="st' + (R.ARCHETYPES[state.arch].stats[i] >= .4 ? ' focus' : '') + '">' + s + '<b class="num">' +
    p.stats[i] + '</b><small class="num"><span aria-hidden="true">▲ </span><span class="sr">growth </span>' + p.growth[i] + '</small></span>').join('') + '</span>';
  const typeLabel = p => p.inherits.replace(/([A-Z])$/, ' $1').replace(/^./, c => c.toUpperCase());
  function renderPersonas() {
    const core = R.coreNote(env);
    paint($('personas'), '<div class="head"><h2 id="personas-h">Personas</h2><span class="dim">' + rows.length + ' at or below Lv ' + state.level + '</span></div>' +
      '<p class="note" style="margin:0 0 10px">Ranked for ' + esc(R.ARCHETYPES[state.arch].label) + ' (' + R.ARCHETYPES[state.arch].focus + '). Stats are at base level. ▲ is growth weight.</p>' +
      (core ? '<p class="note" style="margin:0 0 10px">' + esc(core) + '</p>' : '') +
      '<ul>' + rows.slice(0, state.shown).map(r => '<li><button type="button" class="pc" id="p-' + r.p.idx + '" data-p="' + r.p.idx + '" aria-pressed="' + (r.p === state.persona) + '">' +
        '<span class="pc-top"><span class="nm">' + esc(r.p.name) + '</span><span class="lv num">Lv ' + r.p.lvl + '</span></span>' +
        '<span class="meta">' + r.p.race + ' · ' + typeLabel(r.p) + ' inherit type · ' + plural(r.free, 'free slot') + (r.p.dlc ? ' · DLC' : '') + (r.p.special ? ' · special recipe' : '') + '</span>' +
        statCells(r.p) + '<span class="why">' + esc(r.why) + '</span>' +
        '<span class="nat">At Lv ' + state.level + ' knows ' + esc(r.native.join(', ')) + '.' + (r.p.unlock ? ' Unlock: ' + esc(r.p.unlock) + '.' : '') + '</span></button></li>').join('') + '</ul>' +
      (rows.length > state.shown ? '<button type="button" class="btn wide" id="more-p">Show ' + Math.min(12, rows.length - state.shown) + ' more</button>' : ''));
  }

  /* ---------- skills ---------- */
  const RES = { w: 'Weak', z: 'Weak', s: 'Resists', t: 'Resists', n: 'Nulls', r: 'Repels', d: 'Drains' };
  function facts(p) {
    const groups = {};
    [...p.resists].forEach((c, i) => { if (RES[c]) (groups[RES[c]] = groups[RES[c]] || []).push(R.ELEM[DATA.config.resistElems[i]]); });
    const blocked = DATA.config.inheritElems.filter(e => !E.typeAllows(p, { elem: e })).map(e => R.ELEM[e]);
    return [['Arcana', p.race], ['Base level', p.lvl], ['Inherit type', typeLabel(p) + (blocked.length ? ' (blocks ' + blocked.join(', ') + ')' : ' (blocks nothing)')]]
      .concat(Object.entries(groups).map(([k, v]) => [k, v.join(', ')])).concat(p.unlock ? [['Unlock', p.unlock]] : [])
      .map(([k, v]) => '<div><dt>' + k + '</dt> <dd>' + esc(v) + '</dd></div>').join('');
  }
  const sourceText = (list, max) => list.slice(0, max).map(x => esc(x.p.name) + ' Lv ' + x.lv).join(', ') + (list.length > max ? ' and ' + (list.length - max) + ' more' : '');
  function skillRow(o) {
    const s = o.skill, on = state.S.includes(s.name), usable = o.state === 'open';
    let route;
    if (o.state === 'locked') route = '<span class="lock">Unlocks at Lv ' + o.sourceLevel + '</span> from ' + sourceText(o.sources, 2) +
      (o.routeLevel === null ? '. No route onto ' + esc(state.persona.name) + ' in three fusions.' : o.routeLevel > o.sourceLevel ? '. Route opens at Lv ' + o.routeLevel + '.' : '.');
    else if (o.state === 'noroute') route = '<span class="lock">' + (o.routeLevel === null ? 'No route in three fusions' : 'Route opens at Lv ' + o.routeLevel) + '</span>. Known by ' + sourceText(o.open, 2) + '.';
    else if (o.fusions === 1) {
      const rest = o.open.filter(x => !o.directFrom.includes(x));
      route = '<span class="route direct">Direct</span> from ' + sourceText(o.directFrom, 3) + (rest.length ? '. Also known by ' + sourceText(rest, 2) : '');
    } else route = '<span class="route chain">' + o.fusions + '-fusion chain</span> from ' + sourceText(o.open, 3);
    return '<li class="sk' + (on ? ' on' : '') + (usable ? '' : ' off') + '"><label for="s-' + s.id + '"><input type="checkbox" id="s-' + s.id + '" data-s="' + esc(s.name) + '"' + (on ? ' checked' : '') +
      (usable || on ? '' : ' disabled') + '><span class="name">' + esc(s.name) + elTag(s.elem) + '</span><span class="cost num">' + (s.passive ? 'No cost · Self' : s.cost + ' · ' + esc(s.target)) + '</span>' +
      '<span class="more"><span>' + esc(s.desc) + '</span><span class="dim">' + route + (route.endsWith('.') ? '' : '.') + (o.nativeLater ? ' Learned natively at Lv ' + o.nativeLater + '.' : '') + '</span></span></label></li>';
  }
  function renderSkills() {
    const p = state.persona, q = state.q.trim().toLowerCase();
    const hit = o => (!state.el || o.skill.elem === state.el) && (!q || (o.skill.name + ' ' + o.skill.desc + ' ' + o.sources.map(x => x.p.name).join(' ')).toLowerCase().includes(q));
    const all = skillsView.options.filter(hit), open = all.filter(o => o.state === 'open');
    const shut = all.filter(o => o.state !== 'open').sort((a, b) => (a.state === 'locked' ? a.sourceLevel : a.routeLevel || 200) - (b.state === 'locked' ? b.sourceLevel : b.routeLevel || 200) || b.score - a.score);
    const kept = shut.filter(o => state.S.includes(o.skill.name)), rest = shut.filter(o => !kept.includes(o));
    const cut = state.open || q || state.el ? 999 : 12;
    const group = (title, list, max, id) => list.length ? '<div class="group"><h3>' + title + '</h3><ul>' + list.slice(0, max).map(skillRow).join('') + '</ul>' +
      (list.length > max ? '<button type="button" class="btn wide" id="' + id + '" data-all>Show ' + (list.length - max) + ' more</button>' : '') + '</div>' : '';
    const target = state.mode === 'boss' ? 'a boss' : 'a Tartarus block';
    const elems = ['pas', 'sla', 'str', 'pie', 'fir', 'ice', 'ele', 'win', 'lig', 'dar', 'alm', 'ail', 'rec', 'sup'];
    paint($('skills'), '<div class="who"><span class="nm">' + esc(p.name) + '</span><dl class="facts">' + facts(p) + '</dl></div>' +
      '<div class="head"><h2>Inherit by fusion</h2><span class="dim" id="picked"></span></div>' +
      '<div class="filters"><label class="sr" for="q">Search skills or source Personas</label><input type="search" id="q" placeholder="Search skill or source" value="' + esc(state.q) + '">' +
      '<label class="sr" for="el">Filter by element</label><select id="el"><option value="">All types</option>' + elems.map(e => '<option value="' + e + '"' + (state.el === e ? ' selected' : '') + '>' + R.ELEM[e] + '</option>').join('') + '</select>' +
      '<label class="toggle"><input type="checkbox" id="show-locked"' + (state.locked ? ' checked' : '') + '> Show locked</label></div>' +
      (all.length ? '' : '<p>No inheritable skill matches. Clear the search or pick another type.</p>') +
      group('Selected, but not legal at Lv ' + state.level, kept, 99, '') +
      group('Best for ' + target + (skillsView.focusEl ? ', ' + R.ELEM[skillsView.focusEl] + ' build' : ''), open.slice(0, 10), 10, '') +
      group('Also available at Lv ' + state.level, open.slice(10), cut, 'all-open') +
      (state.locked ? group('Locked for now', rest, cut, 'all-locked') : '') +
      (skillsView.blocked.length ? '<p class="note">' + plural(skillsView.blocked.length, 'skill') + ' left out because the ' + typeLabel(p) + ' inherit type blocks them.</p>' : ''));
    renderPicked();
  }
  function renderPicked() { const n = $('picked'); if (n) n.textContent = plural(state.S.length, 'skill') + ' selected'; }

  /* ---------- loadout ---------- */
  function ingredient(n, passed, stepOf) {
    const known = E.nodeSkills(n), up = n.lv - n.p.lvl;
    return '<div class="ing"><div class="line"><span>' + esc(n.p.name) + '</span><span class="num">Lv ' + n.lv + '</span></div><span class="dim">' + n.p.race + ', base ' + n.p.lvl +
      (n.ings ? ', from step ' + stepOf.get(n) : '') + (up ? ', raise ' + plural(up, 'level') : '') + (n.p.unlock ? '. Needs ' + esc(n.p.unlock) : '') + '</span>' +
      '<span class="dim">Knows ' + known.map(s => passed.includes(s) ? '<em>' + esc(s) + '</em>' : esc(s)).join(', ') + '</span></div>';
  }
  function recipeHtml(r) {
    const stepOf = new Map(r.check.steps.map((s, i) => [s.node, i + 1]));
    return '<ol class="steps">' + r.check.steps.map((s, i) => {
      const n = s.node, [a, b] = n.ings;
      return '<li class="step"><h3>' + (r.check.steps.length > 1 ? 'Step ' + (i + 1) + ': ' : '') + esc(n.p.name) + '</h3><div class="fuse">' +
        n.ings.map(x => ingredient(x, n.inherited, stepOf)).join('<span class="op" aria-label="plus">+</span>') + '<span class="op" aria-label="makes">=</span>' +
        '<div class="ing res"><div class="line"><span>' + esc(n.p.name) + '</span><span class="num">Lv ' + n.p.lvl + '</span></div><span class="dim">' + n.p.race + (s.T !== null ? ', from level ' + s.T +
          ': (' + a.lv + ' + ' + b.lv + ') ÷ 2, rounded down, + 1' : '') + '</span>' + (n.inherited.length ? '<span>Inherits <em>' + n.inherited.map(esc).join('</em>, <em>') + '</em></span>' : '<span class="dim">Nothing inherited</span>') + '</div></div>' +
        '<ul class="audit">' + s.checks.map(c => '<li>' + mark(c.ok) + '<b>' + c.label + '</b><span>' + esc(c.text) + '</span></li>').join('') + '</ul></li>';
    }).join('') + '</ol>';
  }
  function warnings(tree) {
    const out = new Set(), p = state.persona;
    if (p.unlock) out.add(p.name + ' must be unlocked first: ' + p.unlock + '.');
    if (tree) (function walk(n) { (n.ings || []).forEach(i => { if (i.p.unlock) out.add(i.p.name + ' must be unlocked first: ' + i.p.unlock + '.'); if (i.p.dlc) out.add(i.p.name + ' is DLC.'); walk(i); }); })(tree);
    if (p.dlc) out.add(p.name + ' is DLC.');
    if (keepLevel() < state.level) out.add('Keeping ' + p.name + ' at Lv ' + keepLevel() + ' means later native skills are not learned.');
    return [...out];
  }
  function renderLoadout() {
    const p = state.persona, v = verdict, keep = keepLevel(), max = E.MAX_SLOTS;
    const list = v.native.map(s => ['native', s]).concat(v.inherited.map(s => ['inh', s]));
    const cells = Array.from({ length: Math.max(max, list.length) }, (_, i) => list[i] ? [i >= max ? 'over' : list[i][0], list[i][1]] : ['empty', '']);
    const TAG = { native: 'Native', inh: 'Inherited', over: 'Over the limit' };
    const pick = v.recipes[Math.min(state.recipe, v.recipes.length - 1)], shown = pick || v.nearest;
    const last = shown && shown.check.steps[shown.check.steps.length - 1];
    const bad = id => v.problems.filter(x => x.id === id);
    const typed = v.inherited.filter(s => !E.skills[s].passive);
    const lone = !v.recipes.length && !v.problems.length; // e.g. Orpheus at Lv 1
    const title = v.ok ? 'Legal at Lv ' + state.level : lone ? 'No fusion makes ' + p.name + ' at Lv ' + state.level : 'Not legal at Lv ' + state.level;
    const audit = [
      ['Slots', !bad('slots').length, v.native.length + ' native + ' + v.inherited.length + ' inherited = ' + v.total + ' of ' + max],
      ['Inherit cap', !bad('cap').length && (!!pick || !v.inherited.length), last ? (last.ok || !v.nearest ? last.total + ' ingredient skills allow ' + last.cap + '; you picked ' + v.inherited.length : 'You picked ' + v.inherited.length + '; see below')
        : v.inherited.length ? 'You picked ' + v.inherited.length + '; no route to check against' : 'Nothing inherited'],
      ['Inherit type', !bad('type').length, bad('type').length ? bad('type')[0].text : typed.length ? typeLabel(p) + ' allows ' + [...new Set(typed.map(s => R.ELEM[E.skills[s].elem]))].join(', ') : 'Passives ignore inherit type'],
      ['Levels', !bad('source').length && !bad('level').length, bad('source').length || bad('level').length ? 'See below' : 'Everything is at or below Lv ' + state.level]
    ];
    if (!v.inherited.length) audit[2][2] = 'Nothing inherited';
    const cheap = v.cheapest === 'pending' ? '<p class="dim">Looking for the lowest level that works…</p>'
      : v.cheapest ? '<p>This set becomes possible at <b>Lv ' + v.cheapest + '</b>.</p>' : '';
    const slotFix = bad('slots')[0];
    const warn = warnings(pick && pick.tree);
    const range = p.lvl < state.level ? '<div class="keep"><div class="head"><label for="keep">Keep ' + esc(p.name) + ' at level</label><b class="num" id="keep-out">' + keep + '</b></div>' +
      '<input type="range" id="keep" min="' + p.lvl + '" max="' + state.level + '" value="' + keep + '"></div>' : '';
    paint($('loadout'), '<div class="head" style="margin:0"><h2 id="loadout-h">Final loadout</h2><span class="num">' + esc(p.name) + ' Lv ' + keep + '</span></div>' +
      '<div class="meter" style="--n:' + cells.length + '" role="img" aria-label="' + v.total + ' of ' + max + ' skill slots used">' + cells.map(c => '<i class="' + c[0] + '"></i>').join('') + '</div>' +
      '<ol class="slots">' + cells.map(([k, s]) => '<li class="' + k + '">' + (s ? esc(s) + '<small>' + TAG[k] + '</small>' : 'Free slot') + '</li>').join('') + '</ol>' + range +
      '<div class="row"><button type="button" class="btn main" id="suggest">Use suggested skills</button><button type="button" class="btn" id="clear"' + (state.S.length ? '' : ' disabled') + '>Clear skills</button></div>' +
      '<p class="verdict ' + (v.ok ? 'mark-ok' : lone ? '' : 'mark-bad') + '">' + esc(title) + '</p>' +
      '<ul class="audit">' + audit.map(a => '<li>' + mark(a[1]) + '<b>' + a[0] + '</b><span>' + esc(a[2]) + '</span></li>').join('') + '</ul>' +
      (v.problems.length ? '<div class="problems">' + v.problems.map(x => '<p>' + esc(x.text) + '</p>').join('') + cheap +
        (slotFix && slotFix.keep ? '<button type="button" class="btn" id="fix-slots" data-lv="' + slotFix.keep + '">Keep it at Lv ' + slotFix.keep + ' to fit</button>' : '') + '</div>' : '') +
      (lone ? '<p>' + (state.level === 1 ? 'Orpheus is the only Persona at Lv 1, so there is nothing to fuse yet.' : 'You need to obtain it another way at this level.') + '</p>' : '') +
      (warn.length ? '<ul class="warn">' + warn.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul>' : '') +
      (shown ? '<div><div class="head"><h2>' + (pick ? 'Fusion recipe' : 'Closest fusion') + '</h2>' + (v.recipes.length > 1 ? '<button type="button" class="btn" id="next-recipe">Another recipe (' + (state.recipe + 1) + ' of ' + v.recipes.length + ')</button>' : '') + '</div>' +
        (pick ? '' : '<p class="note" style="margin:0 0 10px">This route brings the skills together but fails a check.</p>') + recipeHtml(shown) + '</div>' : ''));
    $('jump').innerHTML = '<span>' + esc(p.name) + ': ' + v.total + ' of ' + max + ' slots</span><span class="' + (v.ok ? 'mark-ok' : 'mark-bad') + '">' + (v.ok ? 'Legal build' : lone ? 'No fusion' : 'Not legal') + '</span>';
    $('live').textContent = p.name + '. ' + title + '. ' + v.problems.map(x => x.text).join(' ');
  }

  /* ---------- static parts ---------- */
  function renderStatic() {
    $('checks').innerHTML = E.validate().map(c => '<li>' + mark(c.ok) + ' ' + c.label + ' <b class="num">' + c.value + '</b></li>').join('');
    $('archetypes').innerHTML = Object.entries(R.ARCHETYPES).map(([k, a]) => '<label class="chip"><input type="radio" name="arch" value="' + k + '" id="arch-' + k + '"><span>' + esc(a.label) + '</span></label>').join('');
    $('element').innerHTML = '<option value="auto">Best for each Persona</option>' + R.MAGIC.map(e => '<option value="' + e + '">' + R.ELEM[e] + '</option>').join('');
    const m = DATA.meta, e = DATA.expected, n = o => Object.keys(o).length;
    const files = [['demon-data.json', e.personas + ' Personas'], ['party-data.json', n(DATA.party) + ' party Personas, never fused'], ['skill-data.json', e.skills + ' skill rows'],
      ['fusion-chart.json', e.chartRows + ' arcana rows'], ['special-recipes.json', e.specials + ' recipes'], ['demon-unlocks.json', e.dlc + ' DLC names, plus unlock conditions'],
      ['comp-config.json', n(DATA.config.inheritTypes) + ' inherit types'], ['enemy-data.json', n(DATA.enemies) + ' enemies, for the target field only']];
    $('info-body').innerHTML = '<div class="scroll"><h3>Data files</h3><table><thead><tr><th>File</th><th>Count at build</th></tr></thead><tbody>' + files.map(f => '<tr><td><code>' + f[0] + '</code></td><td>' + esc(f[1]) + '</td></tr>').join('') +
      '<tr><td><code>docs/p3r/combat.md</code></td><td>' + n(DATA.descriptions) + ' skill descriptions, inherit cap table</td></tr></tbody></table>' +
      '<p class="note">From <a href="https://github.com/aqiu384/megaten-fusion-tool" target="_blank" rel="noopener">megaten-fusion-tool</a> commit <code>' + m.tool.slice(0, 7) + '</code> and <a href="https://github.com/aqiu384/megaten-database" target="_blank" rel="noopener">megaten-database</a>, fetched ' + m.fetched + '. Fan-made data, not official. Base game only.</p></div>' +
      '<div><h3>Rules used</h3><ul>' + [
        'Level reached is (a + b) ÷ 2, rounded down, plus 1, using the ingredients’ current levels.',
        'Different arcana: the chart gives the arcana, and the result is its lowest normal Persona at or above that level.',
        'Same arcana: the result is the highest normal Persona of that arcana at or below that level, excluding both ingredients.',
        'Special-recipe Personas never appear as normal results.',
        'Inherit cap by combined ingredient skills: ' + DATA.capTable.map(c => c[0] + '+ gives ' + c[1]).join(', ') + '.',
        'Passives ignore inherit type. Almighty skills are open to every type except None.',
        'A Persona holds 8 skills. No skill cards, no fusion accidents, no skill changes.'].map(x => '<li>' + x + '</li>').join('') + '</ul></div>' +
      '<div><h3>Limits to know about</h3><ul>' + [
        'Starting ingredients are assumed to be in your compendium. Raising one means training it to the level shown.',
        'When the level reached is above every Persona of the result arcana, or the result would be one of the ingredients, no recipe is shown. The stated rules do not cover those cases.',
        'Exclusive skills with rank 0 in the data (Theurgy and DLC signature skills) are never offered, as in the reference tool.',
        'Chains stop at three fusions.',
        'The ranking and “best” lists are this app’s judgement. Levels, stats, skills and recipes come from the data.'].map(x => '<li>' + x + '</li>').join('') + '</ul></div>';
    syncControls();
  }
  function syncControls() {
    $('level').value = $('level-range').value = state.level;
    $('dlc').checked = state.dlc;
    $('arch-' + state.arch).checked = true;
    $('mode-' + state.mode).checked = true;
    $('element').value = state.element;
    syncTarget();
  }
  function syncTarget() {
    const boss = state.mode === 'boss', t = $('target');
    t.value = state[state.mode];
    t.placeholder = boss ? 'Boss name or weak element' : 'Block or floor, such as Arqa II';
    $('target-label').textContent = (boss ? 'Boss name or weak element' : 'Block or floor') + ', optional';
    const blocks = [...new Set(R.enemyList.map(e => (e.area.match(/^(\w+ I{1,2}|Thebel)(?= \d)/) || [])[1]).filter(Boolean))].sort();
    $('target-list').innerHTML = (boss ? R.enemyList.filter(e => e.boss).map(e => e.name).sort() : blocks).map(x => '<option value="' + esc(x) + '">').join('');
  }

  /* ---------- events ---------- */
  let wait;
  const soon = ms => { clearTimeout(wait); wait = setTimeout(updateAll, ms || 60); };
  function setLevel(raw, from) {
    const n = Number(raw), ok = raw !== '' && Number.isInteger(n) && n >= 1 && n <= 99;
    $('level-err').textContent = ok ? '' : 'Enter a whole number from 1 to 99.';
    $('level').setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    state.level = n;
    if (from !== 'level') $('level').value = n;
    if (from !== 'level-range') $('level-range').value = n;
    soon(from === 'level' ? 350 : 60); // let a two-digit level be typed before acting on it
  }
  $('controls').addEventListener('submit', e => e.preventDefault());
  $('controls').addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'level' || t.id === 'level-range') return setLevel(t.value, t.id);
    if (t.name === 'arch') { state.arch = t.value; state.pinned = false; state.auto = true; }
    else if (t.name === 'mode') { state.mode = t.value; syncTarget(); }
    else if (t.id === 'target') state[state.mode] = t.value;
    else if (t.id === 'dlc') state.dlc = t.checked;
    else if (t.id === 'element') state.element = t.value;
    soon();
  });
  $('personas').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'more-p') { state.shown += 12; return renderPersonas(); }
    choose(E.personas[+b.dataset.p], true);
    renderPersonas();
    updateSkills();
    if (matchMedia('(max-width: 760px)').matches) $('skills').scrollIntoView();
  });
  $('skills').addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.s) {
      state.auto = false; state.pinned = true;
      state.S = t.checked ? state.S.concat(t.dataset.s) : state.S.filter(s => s !== t.dataset.s);
      state.recipe = 0;
      t.closest('.sk').classList.toggle('on', t.checked);
      renderPicked();
      updateLoadout();
    } else if (t.id === 'el') { state.el = t.value; renderSkills(); }
    else if (t.id === 'show-locked') { state.locked = t.checked; renderSkills(); }
  });
  $('skills').addEventListener('input', e => { if (e.target.id === 'q') { state.q = e.target.value; renderSkills(); } });
  $('skills').addEventListener('click', e => { if (e.target.closest('[data-all]')) { state.open = true; renderSkills(); } });
  $('loadout').addEventListener('input', e => {
    if (e.target.id !== 'keep') return;
    state.keep = +e.target.value; state.pinned = true;
    $('keep-out').textContent = state.keep;
    clearTimeout(wait); wait = setTimeout(updateSkills, 60);
  });
  $('loadout').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'suggest') { state.auto = true; updateSkills(); }
    else if (b.id === 'clear') { state.auto = false; state.S = []; updateSkills(); }
    else if (b.id === 'fix-slots') { state.keep = +b.dataset.lv; state.pinned = true; updateSkills(); }
    else if (b.id === 'next-recipe') { state.recipe = (state.recipe + 1) % verdict.recipes.length; renderLoadout(); }
  });

  renderStatic();
  updateAll();
})();
