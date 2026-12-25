// Page wiring: reads the controls, asks the engine and ranker, and renders.
(function () {
  let DATA, E, R, state; // the game in use; see setGame()
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const STATS = ['St', 'Ma', 'En', 'Ag', 'Lu'];
  const icon = (n, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
  const mark = ok => icon(ok ? 'ok' : 'no', ok ? 'ok' : 'bad') + '<span class="sr">' + (ok ? 'pass' : 'fail') + '</span>';
  const elIcon = (e, quiet) => '<svg class="ei e-' + e + '" ' + (quiet ? 'aria-hidden="true"' : 'role="img" aria-label="' + R.ELEM[e] + '"') + '><use href="#e-' + e + '"/></svg>';
  const elWord = e => elIcon(e, true) + ' ' + R.ELEM[e];
  const tipAttr = (html, side) => ' data-tip="' + esc(html) + '"' + (side ? ' data-side="' + side + '"' : '');
  const line = (label, text) => '<div><span class="dim">' + label + '</span> ' + text + '</div>';
  const phone = matchMedia('(max-width: 759px)');

  /* ---------- state ---------- */
  const START = { p3r: 20, p3e: 30, p5r: 20 };
  const fresh = id => ({ game: id, level: START[id], arch: 'phys', dlc: false, element: 'auto', favour: [], want: [],
    persona: null, pinned: false, keep: null, forget: {}, S: [], auto: true, shown: phone.matches ? 4 : 20, recipe: 0, q: '', el: '', open: {} });
  const KEYS = ['level', 'arch', 'dlc', 'favour', 'want'], slot = id => id + '-build-finder';
  const lowest = () => E.usable(false)[0].lvl;
  function restore() {
    try {
      const old = JSON.parse(localStorage.getItem(slot(state.game)) || '{}');
      if (old.level >= lowest() && old.level <= 99 && R.ARCHETYPES[old.arch]) for (const k of KEYS) if (typeof old[k] === typeof state[k]) state[k] = old[k];
      state.want = [].concat(state.want).filter(s => E.sourcesOf[s] && !E.skills[s].unique).slice(0, E.MAX_SLOTS);
      state.favour = [].concat(state.favour).filter(i => STATS[i]);
    } catch (e) { /* storage is a convenience only */ }
  }
  const save = () => { try { localStorage.setItem(slot(state.game), JSON.stringify(Object.fromEntries(KEYS.map(k => [k, state[k]])))); localStorage.setItem('build-finder-game', state.game); } catch (e) { /* same */ } };

  /** Switch game. Each game keeps its own engine, and its own level, archetype and wishes. */
  const engines = {};
  function setGame(id) {
    clearTimeout(timer); clearTimeout(wait);
    DATA = GAMES[id];
    if (!engines[id]) { const e = createEngine(DATA); engines[id] = [e, createRanker(e, DATA)]; }
    [E, R] = engines[id];
    state = fresh(id);
    restore();
    document.documentElement.dataset.game = id;
    document.title = DATA.short + ' Build Finder';
    renderStatic();
    updateAll();
  }

  let env, rows, skillsView, verdict, timer, wait;
  const custom = () => state.arch === 'custom';
  const keepLevel = () => Math.min(state.level, Math.max(state.persona.lvl, state.keep === null ? state.level : state.keep));

  /* ---------- update stages ---------- */
  function updateAll() {
    save();
    env = { arch: state.arch, P: state.level, dlc: state.dlc, element: state.element, stats: state.favour, want: state.want };
    rows = R.rankPersonas(env);
    if (!state.pinned || !rows.some(r => r.p === state.persona)) choose(rows[0].p, false);
    $('element-row').hidden = state.arch !== 'elemspec';
    renderCustom();
    renderPersonas();
    updateSkills();
  }
  function choose(p, pinned) {
    if (p !== state.persona) { state.S = []; state.auto = true; state.keep = null; state.forget = {}; }
    state.persona = p; state.pinned = pinned;
  }
  function updateSkills() {
    const p = state.persona;
    skillsView = R.rankSkills(p, env, keepLevel());
    state.S = state.auto || custom() ? R.suggest(p, env, skillsView, keepLevel()) : state.S.filter(s => !skillsView.native.includes(s));
    state.recipe = 0;
    renderSkills();
    updateBuild();
  }
  function updateBuild() {
    clearTimeout(timer);
    const p = state.persona, S = state.S.slice(), P = state.level, dlc = state.dlc;
    const auto = R.forgetter(env, skillsView.focusEl, S);
    const pick = (cur, incoming) => { // the player's own pick wins while it is still possible
      const mine = state.forget[incoming];
      return mine && (mine === incoming || cur.includes(mine)) ? mine : auto(cur, incoming);
    };
    verdict = E.evaluate(p, S, P, keepLevel(), dlc, true, pick);
    renderBuild();
    if (verdict.cheapest === 'pending') timer = setTimeout(() => { verdict.cheapest = E.cheapestLevel(p, S, P, dlc); renderBuild(); }, 30);
  }

  /** Swap a region's HTML without losing keyboard focus or scroll. */
  function paint(el, html) {
    const active = document.activeElement, id = active && el.contains(active) ? active.id : null, top = el.scrollTop;
    const caret = id && active.type === 'search' ? active.selectionStart : null;
    el.innerHTML = html;
    el.scrollTop = top;
    const back = id && $(id);
    if (back) { back.focus({ preventScroll: true }); if (caret !== null) back.setSelectionRange(caret, caret); }
    if (tipHost && !tipHost.isConnected) hideTip();
  }

  /* ---------- custom ---------- */
  function renderCustom() {
    $('custom').hidden = !custom();
    if (!custom()) return;
    paint($('favour'), '<span class="cap">Favour</span>' + STATS.map((s, i) => '<label class="chip"><input type="checkbox" id="fav-' + i + '" data-stat="' + i + '" aria-label="' + R.STAT[i] + '"' +
      (state.favour.includes(i) ? ' checked' : '') + '><span>' + s + '</span></label>').join(''));
    paint($('want-list'), state.want.map(s => '<li><button type="button" data-drop="' + esc(s) + '" aria-label="Remove ' + esc(s) + '">' + esc(s) + icon('no') + '</button></li>').join(''));
    $('want').disabled = state.want.length >= E.MAX_SLOTS;
  }
  function addWant(text, final) {
    const q = text.trim().toLowerCase(), hit = E.learnable.find(s => !s.unique && s.name.toLowerCase() === q);
    $('want-err').textContent = final && q && !hit ? 'No inheritable skill has that name.' : '';
    if (!hit) return;
    $('want').value = '';
    if (!state.want.includes(hit.name) && state.want.length < E.MAX_SLOTS) state.want = state.want.concat(hit.name);
    updateAll();
  }

  /* ---------- personas ---------- */
  const typeLabel = p => p.inherits.replace(/([A-Z])$/, ' $1').replace(/^./, c => c.toUpperCase());
  const RES = { w: 'Weak to', z: 'Weak to', s: 'Resists', t: 'Resists', n: 'Nulls', r: 'Repels', d: 'Drains' };
  function personaTip(p, row) {
    const res = {}, native = E.knownAt(p, state.level), blocked = DATA.config.inheritElems.filter(e => !E.typeAllows(p, { elem: e })).map(elWord);
    [...p.resists].forEach((c, i) => { if (RES[c]) (res[RES[c]] = res[RES[c]] || []).push(elWord(DATA.config.resistElems[i])); });
    return '<div class="stats">' + STATS.map((s, i) => '<span>' + s + '<b>' + p.stats[i] + '</b>+' + p.growth[i] + '</span>').join('') + '</div><div class="dim">Base stats, with growth weight below</div>' +
      (row && row.why ? '<div>' + esc(row.why) + '</div>' : '') +
      line('Knows at Lv ' + state.level, esc(native.join(', ')) + ' (' + plural(Math.max(0, E.MAX_SLOTS - native.length), 'free slot') + ')') +
      line('Inherit type', typeLabel(p) + (blocked.length ? ', blocks ' + blocked.join(', ') : ', blocks nothing')) +
      Object.entries(res).map(([k, v]) => line(k, v.join(', '))).join('') + (p.trait ? line('Trait', esc(p.trait) + '. ' + esc(E.skills[p.trait].desc)) : '') + (p.special ? line('Made by', 'special recipe') : '') + (p.unlock ? line('Unlock', esc(p.unlock)) : '') + (p.dlc ? line('From', 'DLC') : '');
  }
  function renderPersonas() {
    const core = R.coreNote(env), focus = R.focusStats(env);
    paint($('personas'), '<div class="head"><h2>Personas</h2><span class="dim num">' + rows.length + '</span></div>' + (core ? '<p class="dim">' + esc(core) + '</p>' : '') +
      '<ul>' + rows.slice(0, state.shown).map(r => '<li><button type="button" class="pc" id="p-' + r.p.idx + '" data-p="' + r.p.idx + '" aria-pressed="' + (r.p === state.persona) + '"' + tipAttr(personaTip(r.p, r), 'right') + '>' +
        '<span class="nm">' + esc(r.p.name) + (r.p.unlock ? ' ' + icon('lock') + '<span class="sr">needs an unlock</span>' : '') + '</span><span class="lv num">Lv ' + r.p.lvl + '</span>' +
        '<small>' + r.p.race + '</small><small class="num">' + (custom() && state.want.length ? r.have + ' of ' + state.want.length + (focus.length ? ' · ' : '') : '') + focus.map(i => STATS[i] + ' ' + r.p.stats[i]).join(' ') + '</small></button></li>').join('') + '</ul>' +
      (rows.length > state.shown ? '<button type="button" class="btn wide" id="more-p">Show ' + Math.min(20, rows.length - state.shown) + ' more</button>' : ''));
  }

  /* ---------- skills ---------- */
  const sourceText = (list, max) => list.slice(0, max).map(x => esc(x.p.name) + ' Lv ' + x.lv).join(', ') + (list.length > max ? ' and ' + (list.length - max) + ' more' : '');
  const skillLine = s => '<div class="dim">' + elWord(s.elem) + (s.passive ? ', no cost' : ', ' + s.cost + ', ' + esc(s.target.toLowerCase())) + '</div><div>' + esc(s.desc) + '</div>';
  function skillTip(o) {
    const from = o.fusions === 1 ? o.directFrom : o.open, rest = o.open.filter(x => !from.includes(x));
    return '<b>' + esc(o.skill.name) + '</b>' + skillLine(o.skill) + (o.state === 'locked' ? line('Unlocks at Lv ' + o.sourceLevel + ' from', sourceText(o.sources, 3))
      : line(o.state === 'noroute' ? 'Known by' : o.fusions === 1 ? 'Direct from' : o.fusions + '-fusion chain from', sourceText(from, 4)) + (o.fusions === 1 && rest.length ? line('Also known by', sourceText(rest, 3)) : '')) +
      (o.routeLevel === null ? '<div>No route onto ' + esc(state.persona.name) + ' in three fusions.</div>' : o.routeLevel > state.level && o.routeLevel > o.sourceLevel ? '<div>Route opens at Lv ' + o.routeLevel + '.</div>' : '') +
      (o.nativeLater ? line('Learned natively at', 'Lv ' + o.nativeLater) : '');
  }
  function skillRow(o) {
    const s = o.skill, on = state.S.includes(s.name), usable = o.state === 'open';
    const lv = o.state === 'locked' ? o.sourceLevel : o.routeLevel;
    const route = usable ? (o.fusions === 1 ? '<span class="route direct">Direct</span>' : '<span class="route chain">' + o.fusions + ' steps</span>')
      : '<span class="route lock">' + icon('lock') + '<span class="sr">unlocks at </span> ' + (lv === null ? 'None' : 'Lv ' + lv) + '</span>';
    return '<li class="sk' + (on ? ' on' : '') + (usable ? '' : ' off') + '"' + tipAttr(skillTip(o), 'left') + '><label for="s-' + s.id + '"><input type="checkbox" id="s-' + s.id + '" data-s="' + esc(s.name) + '"' + (on ? ' checked' : '') +
      (usable || on || custom() ? '' : ' disabled') + '>' + elIcon(s.elem) + '<span class="name">' + esc(s.name) + '</span><small class="cost num">' + (s.passive ? '' : s.cost) + '</small>' + route + '</label>' +
      '<button type="button" class="i tt" aria-label="About ' + esc(s.name) + '">' + icon('info') + '</button></li>';
  }
  function renderSkills() {
    const q = state.q.trim().toLowerCase(), search = !!(q || state.el);
    const hit = o => (!state.el || o.skill.elem === state.el) && (!q || (o.skill.name + ' ' + o.skill.desc + ' ' + o.sources.map(x => x.p.name).join(' ')).toLowerCase().includes(q));
    const all = skillsView.options.filter(hit), open = all.filter(o => o.state === 'open'), level = o => o.state === 'locked' ? o.sourceLevel : o.routeLevel || 200;
    const shut = all.filter(o => o.state !== 'open').sort((a, b) => level(a) - level(b) || b.score - a.score);
    const kept = shut.filter(o => state.S.includes(o.skill.name)), rest = shut.filter(o => !kept.includes(o));
    const best = custom() || search ? open : open.filter((o, i) => i < 12 || state.S.includes(o.skill.name)), more = open.filter(o => !best.includes(o));
    const list = l => '<ul>' + l.map(skillRow).join('') + '</ul>';
    const fold = (id, title, l) => { const on = search || state.open[id]; return l.length ? '<details id="' + id + '"' + (on ? ' open' : '') + '><summary>' + title + ' (' + l.length + ')</summary>' + (on ? list(l) : '') + '</details>' : ''; };
    const elems = ['pas'].concat(DATA.config.resistElems.filter(e => e !== 'alm'), ['alm', 'ail', 'rec', 'sup']);
    paint($('skills'), '<div class="head"><h2>Inherit</h2><span class="row">' + (custom() ? '' : '<button type="button" class="btn" id="suggest">Suggest</button>') + '<button type="button" class="btn" id="clear">Clear</button></span></div>' +
      '<div class="filters"><label class="sr" for="q">Search skills or source Personas</label><input type="search" id="q" placeholder="Search skill or source" value="' + esc(state.q) + '">' +
      '<label class="sr" for="el">Filter by type</label><select id="el"><option value="">All types</option>' + elems.map(e => '<option value="' + e + '"' + (state.el === e ? ' selected' : '') + '>' + R.ELEM[e] + '</option>').join('') + '</select></div>' +
      (all.length ? '' : '<p>No inheritable skill matches. Clear the search or pick another type.</p>') +
      list(kept.concat(best)) + fold('more', 'More available', more) + fold('locked', 'Locked for now', rest));
  }

  /* ---------- build ---------- */
  const checkList = (checks, first) => '<ul>' + (first || '') + checks.map(c => '<li>' + mark(c.ok) + '<span><b>' + c.label + '</b> ' + esc(c.text) + '</span></li>').join('') + '</ul>';
  function ingredient(n, passed, stepOf) {
    const { skills: known, events } = E.nodeUps(n), up = n.lv - n.p.lvl, give = passed.filter(s => known.includes(s));
    const tip = '<b>' + esc(n.p.name) + '</b>' + line(n.p.race + ', base', 'Lv ' + n.p.lvl) + (up ? '<div>Train ' + plural(up, 'level') + ' to Lv ' + n.lv + '.</div>' : '') + line('Knows', esc(known.join(', '))) +
      events.map(e => '<div>At Lv ' + e.lv + (e.drop === e.skill ? ', skip learning ' + esc(e.skill) : ', forget ' + esc(e.drop) + ' for ' + esc(e.skill)) + '.</div>').join('') + (n.p.unlock ? line('Unlock', esc(n.p.unlock)) : '');
    return '<button type="button" class="ing tt"' + tipAttr(tip) + '><b>' + esc(n.p.name) + (n.p.unlock ? ' ' + icon('lock') + '<span class="sr">needs an unlock</span>' : '') + '</b><span class="lvl num"><strong>Lv ' + n.lv + '</strong>' +
      (up ? '<span>' + icon('up') + '<span class="sr">train</span> ' + up + '</span>' : '') + (n.ings ? '<span>step ' + stepOf.get(n) + '</span>' : '') + '</span>' + (give.length ? '<em>' + give.map(esc).join(', ') + '</em>' : '') + '</button>';
  }
  function recipeHtml(r) {
    const stepOf = new Map(r.check.steps.map((s, i) => [s.node, i + 1]));
    return '<ol class="steps">' + r.check.steps.map(s => {
      const n = s.node, check = id => s.checks.find(c => c.id === id), initial = E.knownAt(n.p, n.p.lvl).length;
      const math = s.T === null ? '' : '<li><span class="dim">Level reached is (' + s.levels.join(' + ') + ') ÷ 2, rounded down, + 1 = ' + s.T + (DATA.levelRule === 'base' ? ', from base levels' : '') + '.</span></li>';
      const others = s.checks.filter(c => !['cap', 'slots', 'type'].includes(c.id));
      return '<li class="step' + (n.ings.length > 2 ? ' many' : '') + '">' + n.ings.map(x => ingredient(x, n.inherited, stepOf)).join(icon('plus', 'plus')) + icon('makes', 'arrow') +
        '<button type="button" class="ing res tt"' + tipAttr('<b>' + esc(n.p.name) + '</b>' + line(n.p.race + ', fused at', 'Lv ' + n.p.lvl) + line('Knows', esc(E.knownAt(n.p, n.p.lvl).concat(n.inherited).join(', ')))) + '><b>' + esc(n.p.name) + '</b><span class="lvl num"><strong>Lv ' + n.p.lvl + '</strong></span></button>' +
        '<button type="button" class="audit tt num"' + tipAttr(checkList(s.checks, math)) + '><span>' + mark(check('cap').ok) + 'Inherits ' + n.inherited.length + ' of ' + s.cap + '</span><span>' + mark(check('slots').ok) + 'Slots ' + (initial + n.inherited.length) + ' of ' + E.MAX_SLOTS +
        '</span><span>' + mark(check('type').ok) + 'Type</span>' + (others.every(c => c.ok) ? '' : '<span>' + mark(false) + others.filter(c => !c.ok).map(c => c.label).join(', ') + '</span>') + '</button></li>';
    }).join('') + '</ol>';
  }
  function unlockNotes(tree) {
    const out = new Set(), add = p => { if (p.unlock) out.add(p.name + ': ' + p.unlock); if (p.dlc) out.add(p.name + ': DLC'); };
    add(state.persona);
    if (tree) (function walk(n) { (n.ings || []).forEach(i => { add(i.p); walk(i); }); })(tree);
    return [...out];
  }
  function renderBuild() {
    const p = state.persona, v = verdict, keep = keepLevel(), max = E.MAX_SLOTS, list = v.ups.skills, events = v.ups.events;
    const row = rows.find(r => r.p === p), bad = id => v.problems.filter(x => x.id === id);
    const pick = v.recipes[Math.min(state.recipe, v.recipes.length - 1)], shown = pick || v.nearest, last = shown && shown.check.steps[shown.check.steps.length - 1];
    const lone = !v.recipes.length && !v.problems.length; // e.g. Orpheus at Lv 1
    const word = v.ok ? 'Legal' : lone ? 'No fusion' : 'Not legal';
    const audit = [
      { label: 'Slots', ok: !bad('slots').length, text: v.native.length + ' native + ' + v.inherited.length + ' inherited = ' + v.total + ' of ' + max + ' at fusion' + (keep > p.lvl && v.total <= max ? ', then ' + list.length + ' at Lv ' + keep : '') },
      { label: 'Inherit cap', ok: !bad('cap').length && (!!pick || !v.inherited.length), text: last && v.inherited.length ? last.total + ' ingredient skills allow ' + last.cap + ', you picked ' + v.inherited.length : 'You picked ' + v.inherited.length },
      { label: 'Inherit type', ok: !bad('type').length, text: bad('type').length ? bad('type')[0].text : 'Nothing blocked' },
      { label: 'Levels', ok: !bad('source').length && !bad('level').length, text: bad('source').concat(bad('level')).map(x => x.text).join(' ') || 'All at or below Lv ' + state.level }
    ];
    const slot = (s, i) => {
      const inh = v.inherited.includes(s), swap = events.find(e => e.skill === s && e.drop !== s), at = p.learn.find(l => l.skill === s);
      const how = i >= max ? 'Over the limit' : inh ? 'Inherited' : 'Native from Lv ' + at.lv + (swap ? ', replaced ' + esc(swap.drop) : '');
      return '<li><button type="button" class="tt ' + (i >= max ? 'over' : inh ? 'inh' : 'native') + '"' + tipAttr('<b>' + esc(s) + '</b><div class="dim">' + how + '</div>' + skillLine(E.skills[s])) + '>' + elIcon(E.skills[s].elem) + '<span>' + esc(s) + '</span>' + '<span class="sr">, ' + how + '</span></button></li>';
    };
    const lost = events.filter(e => v.inherited.includes(e.drop)).map(e => e.drop), notes = unlockNotes(pick && pick.tree);
    const pager = v.recipes.length > 1 ? '<span class="row"><button type="button" class="btn square" id="prev-recipe" aria-label="Previous recipe">' + icon('prev') + '</button><span class="num">' + (state.recipe + 1) + ' of ' + v.recipes.length +
      '</span><button type="button" class="btn square" id="next-recipe" aria-label="Next recipe">' + icon('next') + '</button></span>' : '';
    paint($('build'), '<div class="title"><h2>' + esc(p.name) + '</h2><span class="dim num">' + p.race + ', base Lv ' + p.lvl + '</span><button type="button" class="i tt" id="about-p" aria-label="About ' + esc(p.name) + '"' + tipAttr(personaTip(p, row)) + '>' + icon('info') + '</button>' +
        (notes.length ? '<button type="button" class="btn quiet tt" id="notes"' + tipAttr('<b>Needs unlocking</b>' + notes.map(n => '<div>' + esc(n) + '</div>').join('')) + '>' + icon('lock') + plural(notes.length, 'unlock') + '</button>' : '') +
        '<button type="button" class="btn verdict tt ' + (v.ok ? 'ok' : lone ? '' : 'bad') + '" id="verdict"' + tipAttr(checkList(audit)) + '>' + (lone ? '' : icon(v.ok ? 'ok' : 'no')) + word + '</button></div>' +
      (v.problems.length ? '<div class="problems">' + v.problems.map(x => '<p>' + esc(x.text) + '</p>').join('') +
        (v.cheapest === 'pending' ? '<p class="fix">Looking for the lowest level that works…</p>' : v.cheapest ? '<p class="fix">This set becomes possible at <b>Lv ' + v.cheapest + '</b>.</p>' : '') + '</div>' : '') +
      (lone ? '<p>' + (rows.length === 1 ? esc(p.name) + ' is the only Persona at Lv ' + state.level + ', so there is nothing to fuse yet.' : 'No fusion makes ' + esc(p.name) + ' at Lv ' + state.level + '.') + '</p>' : '') +
      (shown ? '<div><div class="head"><h3>' + (pick ? 'Fusion recipe' : 'Closest route, which fails a check') + '</h3>' + pager + '</div>' + recipeHtml(shown) + '</div>' : '') +
      '<div><div class="head"><h3>Skills at Lv ' + keep + '</h3><span class="num">' + list.length + ' of ' + max + '</span></div><ol class="slots">' + list.map(slot).join('') +
        Array.from({ length: Math.max(0, max - list.length) }, () => '<li><span class="empty">Free</span></li>').join('') + '</ol></div>' +
      (p.lvl < state.level ? '<div class="keep"><label for="keep">Keep at Lv</label><input type="range" id="keep" min="' + p.lvl + '" max="' + state.level + '" value="' + keep + '"><b class="num" id="keep-out">' + keep + '</b></div>' : '') +
      (events.length ? '<div class="swaps"><h3>Skills to forget</h3>' + events.map(e => { const id = 'f-' + E.skills[e.skill].id; return '<div class="swap"><label for="' + id + '"><span class="dim num">Lv ' + e.lv + '</span> learns <b>' + esc(e.skill) + '</b></label>' +
        '<select id="' + id + '" data-new="' + esc(e.skill) + '">' + e.from.map(s => '<option value="' + esc(s) + '"' + (s === e.drop ? ' selected' : '') + '>Forget ' + esc(s) + (v.inherited.includes(s) ? ' (inherited)' : '') + '</option>').join('') +
        '<option value="' + esc(e.skill) + '"' + (e.drop === e.skill ? ' selected' : '') + '>Do not learn ' + esc(e.skill) + '</option></select></div>'; }).join('') +
        (lost.length ? '<p class="bad">You chose to inherit ' + esc(lost.join(', ')) + ', then forget it.</p>' : '') + '</div>' : ''));
    $('jump').innerHTML = '<span>' + esc(p.name) + ' recipe</span><span class="' + (v.ok ? 'ok' : 'bad') + '">' + word + '</span>';
    $('live').textContent = p.name + '. ' + word + '. ' + v.problems.map(x => x.text).join(' ');
  }

  /* ---------- tooltips: one shared element, shown on hover, keyboard focus, or a tap on a .tt button ---------- */
  const tip = $('tip');
  let tipHost = null, tipFor = null, pinned = false, tipWait;
  function showTip(host, focusable) {
    if (tipHost !== host) hideTip();
    tipHost = host;
    tip.innerHTML = host.dataset.tip;
    tip.hidden = false;
    if (focusable) { tipFor = focusable; focusable.setAttribute('aria-describedby', 'tip'); }
    const r = host.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, side = host.dataset.side, gap = 8;
    const clamp = (x, most) => Math.max(12, Math.min(x, most - 12));
    let x = clamp(r.left, innerWidth - w), y = r.bottom + gap + h < innerHeight ? r.bottom + gap : r.top - gap - h;
    if (side === 'right' && r.right + gap + w < innerWidth) { x = r.right + gap; y = r.top; }
    if (side === 'left' && r.left - gap - w > 0) { x = r.left - gap - w; y = r.top; }
    tip.style.left = x + 'px';
    tip.style.top = clamp(y, innerHeight - h) + 'px';
  }
  function hideTip() {
    clearTimeout(tipWait);
    if (tipFor) tipFor.removeAttribute('aria-describedby');
    tip.hidden = true; tipHost = tipFor = null; pinned = false;
  }
  const hostOf = t => t.closest && t.closest('[data-tip]');
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch' || pinned) return;
    clearTimeout(tipWait);
    if (tip.contains(e.target)) return;
    const host = hostOf(e.target);
    if (host === tipHost) return;
    tipWait = setTimeout(() => host && host.isConnected ? showTip(host) : hideTip(), host ? (tipHost ? 60 : 250) : 160);
  });
  document.addEventListener('focusin', e => { const host = hostOf(e.target); if (host && e.target.matches(':focus-visible')) showTip(host, e.target); });
  document.addEventListener('focusout', e => { if (e.target === tipFor) hideTip(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('.tt');
    if (b) { const again = pinned && tipHost === hostOf(b); hideTip(); if (!again) { showTip(hostOf(b), b); pinned = true; } }
    else if (pinned && !tip.contains(e.target)) hideTip();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !tip.hidden) { hideTip(); e.preventDefault(); } });
  document.addEventListener('scroll', e => { if (!tip.hidden && !tip.contains(e.target)) hideTip(); }, true);

  /* ---------- static parts ---------- */
  function renderStatic() {
    const checks = E.validate(), good = checks.every(c => c.ok), n = o => Object.keys(o).length, m = META, x = DATA.expected, base = DATA.levelRule === 'base', F = DATA.files;
    $('game-short').textContent = DATA.short;
    paint($('games'), '<legend class="sr">Game</legend>' + Object.values(GAMES).map(g => '<label class="chip"><input type="radio" name="game" value="' + g.id + '" id="game-' + g.id + '"' + (g.id === state.game ? ' checked' : '') + '><span>' + esc(g.name) + '</span></label>').join(''));
    $('about-open').innerHTML = icon(good ? 'ok' : 'no', good ? 'ok' : 'bad') + (good ? 'Data and rules' : 'Data check failed');
    $('archetypes').innerHTML = '<legend class="sr">Archetype</legend>' + Object.entries(R.ARCHETYPES).map(([k, a]) => '<label class="chip"><input type="radio" name="arch" value="' + k + '" id="arch-' + k + '"><span>' + esc(a.label) + '</span></label>').join('');
    $('element').innerHTML = '<option value="auto">Best for each Persona</option>' + R.MAGIC.map(e => '<option value="' + e + '">' + R.ELEM[e] + '</option>').join('');
    $('want-options').innerHTML = E.learnable.filter(s => !s.unique).map(s => s.name).sort().map(s => '<option value="' + esc(s) + '">').join('');
    const files = [[F.personas, x.personas + ' Personas'], [F.party, n(DATA.party) + ' party Personas, never fused'], [F.skills, x.skills + ' skills'], [F.chart, x.chartRows + ' arcana rows'],
      [F.specials, x.specials + ' recipes'], [F.unlocks, x.dlc + ' DLC names, plus unlock conditions'], ['comp-config.json', n(DATA.config.inheritTypes) + ' inherit types']]
      .concat(F.treasure ? [[F.treasure, DATA.treasure.elems.length + ' treasure demons']] : [], [[F.rules, base ? 'Fusion rules, inherit cap table' : 'Skill descriptions, inherit cap table']]);
    const bullets = l => '<ul>' + l.map(t => '<li>' + t + '</li>').join('') + '</ul>';
    $('about-body').innerHTML = '<div><h3>Checks run when this page loaded</h3><ul class="data-checks" id="checks">' + checks.map(c => '<li>' + mark(c.ok) + ' ' + c.label + ' <b class="num">' + c.value + '</b></li>').join('') + '</ul></div>' +
      '<div class="scroll"><h3>Data files</h3><table><tbody>' + files.map(f => '<tr><td><code>' + f[0] + '</code></td><td>' + esc(f[1]) + '</td></tr>').join('') + '</tbody></table>' +
      '<p class="dim">Derived from aqiu384’s <a href="https://github.com/aqiu384/megaten-fusion-tool" target="_blank" rel="noopener">megaten-fusion-tool</a> (commit ' + m.tool.slice(0, 7) + ') and <a href="https://github.com/aqiu384/megaten-database" target="_blank" rel="noopener">megaten-database</a>, fetched ' + m.fetched + '. Element icons are from the same tool. ' + (base ? 'Skill descriptions are generated from the skill rows. ' : '') + 'Fan-made, not official.</p></div>' +
      '<div><h3>Rules used</h3>' + bullets([
        'Level reached is (a + b) ÷ 2, rounded down, plus 1, using the ingredients’ ' + (base ? 'base levels. Training an ingredient teaches it skills but does not change the result.' : 'current levels.'),
        'Different arcana: the chart gives the arcana, and the result is its lowest normal Persona at or above that level.',
        'Same arcana: the result is the highest normal Persona of that arcana at or below that level, excluding both ingredients.',
        'Special-recipe Personas never appear as normal results.',
        'Inherit cap by combined ingredient skills: ' + DATA.capTable.map(c => c[0] + '+ gives ' + c[1]).join(', ') + '.',
        base ? 'Passive, Support and Almighty skills ignore inherit type.' : 'Passives ignore inherit type. Almighty skills are open to every type except None.',
        'A Persona holds 8 skills. When it is full and learns another, it forgets one or skips the new one. Forgetting never frees a slot during the fusion itself.',
        base ? 'A normal Persona fused with a treasure demon moves up or down its arcana, counted from its current level. Treasure demons can never be made by fusion.' : '',
        'No skill cards, no fusion accidents, no skill changes.'].filter(Boolean)) + '</div>' +
      '<div><h3>Limits</h3>' + bullets([
        'Starting ingredients are assumed to be in your compendium.',
        'No recipe is shown when the level reached is above every Persona of the result arcana, or when the result would be one of the ingredients. The stated rules do not cover those cases.',
        'Exclusive skills with rank 0 in the data (Theurgy and DLC signature skills) are never offered, as in the reference tool.',
        'Chains stop at three fusions.',
        state.game === 'p3e' ? 'The current-level rule and the inherit cap are the ones used for Persona 3 Reload. The repo lists no separate rules for Episode Aigis.' : '',
        base ? 'Traits are shown but not planned. Fusion Alarms, the electric chair and Confidant bonuses are ignored, including the one that allows Personas above your level.' : '',
        'Archetype rankings are this app’s judgement. Levels, stats, skills and recipes come from the data.'].filter(Boolean)) + '</div>';
    $('level').min = $('level-range').min = lowest();
    $('level-err').textContent = ''; $('level').removeAttribute('aria-invalid');
    $('want').value = $('want-err').textContent = '';
    $('level').value = $('level-range').value = state.level;
    $('dlc').checked = state.dlc;
    $('arch-' + state.arch).checked = true;
    $('element').value = state.element;
  }

  /* ---------- events ---------- */
  const soon = ms => { clearTimeout(wait); wait = setTimeout(updateAll, ms || 60); };
  function setLevel(raw, from) {
    const n = Number(raw), ok = raw !== '' && Number.isInteger(n) && n >= lowest() && n <= 99;
    $('level-err').textContent = ok ? '' : 'Enter a whole number from ' + lowest() + ' to 99.';
    $('level').setAttribute('aria-invalid', String(!ok));
    if (!ok) return;
    state.level = n;
    if (from !== 'level') $('level').value = n;
    if (from !== 'level-range') $('level-range').value = n;
    soon(from === 'level' ? 350 : 60); // let a two-digit level be typed before acting on it
  }
  function setArch(arch) {
    if (arch === 'custom' && !state.want.length && !state.favour.length) { // start from what is on screen
      state.want = state.S.slice(); state.favour = R.focusStats(env).slice(); state.pinned = true;
    } else { state.pinned = false; state.auto = true; }
    state.arch = arch;
  }
  $('controls').addEventListener('submit', e => { e.preventDefault(); if (document.activeElement === $('want')) addWant($('want').value, true); });
  $('controls').addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'level' || t.id === 'level-range') return setLevel(t.value, t.id);
    if (t.id === 'want') return addWant(t.value, false);
    if (t.name === 'game') return setGame(t.value);
    if (t.name === 'arch') setArch(t.value);
    else if (t.id === 'dlc') state.dlc = t.checked;
    else if (t.id === 'element') state.element = t.value;
    else if (t.dataset.stat) { const i = +t.dataset.stat; state.favour = t.checked ? state.favour.concat(i).sort() : state.favour.filter(x => x !== i); }
    soon();
  });
  $('controls').addEventListener('click', e => {
    const b = e.target.closest('[data-drop]');
    if (!b) return;
    state.want = state.want.filter(s => s !== b.dataset.drop);
    updateAll();
    $('want').focus();
  });
  $('about-open').addEventListener('click', () => $('about').showModal());
  $('about-close').addEventListener('click', () => $('about').close());
  if (!('closedBy' in HTMLDialogElement.prototype)) $('about').addEventListener('click', e => { // light dismiss where closedby is missing
    if (e.target !== $('about')) return;
    const r = $('about').getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) $('about').close();
  });
  $('personas').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'more-p') { state.shown += 20; return renderPersonas(); }
    choose(E.personas[+b.dataset.p], true);
    renderPersonas();
    updateSkills();
    $('build').scrollTop = 0;
    if (phone.matches) $('build').scrollIntoView();
  });
  $('skills').addEventListener('change', e => {
    const t = e.target, s = t.dataset.s;
    if (t.id === 'el') { state.el = t.value; return renderSkills(); }
    if (!s) return;
    state.pinned = true;
    const toggle = l => t.checked ? l.concat(s) : l.filter(x => x !== s);
    if (custom()) {
      if (t.checked && state.want.length >= E.MAX_SLOTS) { t.checked = false; $('want-err').textContent = 'That is 8 skills already. Remove one first.'; return; }
      state.want = toggle(state.want);
      return updateAll();
    }
    state.auto = false; state.recipe = 0;
    state.S = toggle(state.S);
    t.closest('.sk').classList.toggle('on', t.checked);
    updateBuild();
  });
  $('skills').addEventListener('input', e => { if (e.target.id === 'q') { state.q = e.target.value; renderSkills(); } });
  $('skills').addEventListener('click', e => {
    const b = e.target.closest('button, summary');
    if (!b) return;
    if (b.id === 'suggest') { state.auto = true; state.forget = {}; updateSkills(); }
    else if (b.id === 'clear') { state.auto = false; state.S = []; if (custom()) { state.want = []; updateAll(); } else updateSkills(); }
    else if (b.tagName === 'SUMMARY') { // lists are only built once opened
      e.preventDefault();
      const id = b.parentNode.id;
      state.open[id] = !b.parentNode.open;
      renderSkills();
      const s = $(id) && $(id).querySelector('summary');
      if (s) s.focus({ preventScroll: true });
    }
  });
  $('build').addEventListener('input', e => {
    if (e.target.id !== 'keep') return;
    state.keep = +e.target.value; state.pinned = true;
    $('keep-out').textContent = state.keep;
    clearTimeout(wait); wait = setTimeout(updateSkills, 60);
  });
  $('build').addEventListener('change', e => {
    if (!e.target.dataset.new) return;
    state.forget[e.target.dataset.new] = e.target.value; state.pinned = true;
    updateBuild();
  });
  $('build').addEventListener('click', e => {
    const b = e.target.closest('#prev-recipe, #next-recipe'), n = verdict.recipes.length;
    if (!b) return;
    state.recipe = (state.recipe + (b.id === 'next-recipe' ? 1 : n - 1)) % n;
    renderBuild();
  });

  let first = 'p3r';
  try { first = localStorage.getItem('build-finder-game') || first; } catch (e) { /* storage is a convenience only */ }
  setGame(GAMES[first] ? first : 'p3r');
})();
