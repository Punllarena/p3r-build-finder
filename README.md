# P3R Build Finder

Finds fusion-legal Persona builds at your current level for:

- *Persona 3 Reload*
- *Persona 3 Reload: Episode Aigis*
- *Persona 5 Royal*

Pick a game, a level and an archetype, or build your own with Custom. The page ranks Personas, lists the skills you can inherit right now, and shows a fusion recipe with every rule checked.

![P3R Build Finder at level 20](docs/screenshot.png)

## Use it

Open `p3r-build-finder.html` in a browser. It is one self-contained file and works offline.

- **Personas** are limited to your level. DLC Personas are off by default. Hover or focus one for its stats, growth and native skills.
- **Custom** lets you choose the stats to favour and the skills you want. Personas that can hold most of them come first, and nothing is suggested for you.
- **Skills** show whether the route is direct or a chain. Hover or focus one for its description and source Personas. Locked skills show the level that unlocks them.
- **The centre panel** shows the fusion recipe first, then the 8 slots. Each step shows its cap, slot and type checks, with the full working in a tooltip. If a build is not legal, it says why, and gives the lowest level at which the set works when there is one.
- **Skills to forget** appears when a Persona with 8 skills levels into another one. Choose which skill it replaces, or skip the new one. The app suggests the least useful skill and spares the ones you inherited.
- **Keep at level** holds a Persona below your own level, so it never learns its later skills.

Each game remembers its own level, archetype and wish list.

## Credits

All game data and the element icons come from **[aqiu384](https://github.com/aqiu384)**'s work. This project would not exist without it.

| Source | Used for | Commit |
| --- | --- | --- |
| [megaten-fusion-tool](https://github.com/aqiu384/megaten-fusion-tool) (The Unlicense) | Personas, skills, fusion charts, special recipes, unlocks, inherit types and element icons. Also the reference for fusion behaviour. | [`69a5125`](https://github.com/aqiu384/megaten-fusion-tool/tree/69a512555d3e1454b729085d83e81d84cdab3818/src/app) |
| [megaten-database](https://github.com/aqiu384/megaten-database) (no licence stated) | Skill descriptions for Persona 3 Reload, the inherit cap tables, the Persona 5 Royal fusion rules, and raw tables used for cross-checks. | [`e55f1e6`](https://github.com/aqiu384/megaten-database/tree/e55f1e6ca3bb58c2754573d3a43f5a702165161f) |

For a full fusion calculator, use the originals: [Persona 3 Reload](https://aqiu384.github.io/megaten-fusion-tool/p3r/personas), [Episode Aigis](https://aqiu384.github.io/megaten-fusion-tool/p3e/personas), [Persona 5 Royal](https://aqiu384.github.io/megaten-fusion-tool/p5r/personas).

The [Barlow](https://github.com/jpt/barlow) fonts are by The Barlow Project Authors, under the [SIL Open Font License 1.1](fonts/OFL.txt).

This is an unofficial fan project, not affiliated with Atlus or Sega. The games and their content belong to their owners.

## Fusion rules

- Level reached: `T = floor((a + b) / 2) + 1`.
  - **Persona 3 Reload and Episode Aigis** use the ingredients' current levels.
  - **Persona 5 Royal** uses their base levels, so training an ingredient teaches it skills but does not change the result.
- **Different arcana:** the chart gives the arcana. The result is its lowest normal Persona at or above `T`.
- **Same arcana:** the result is the highest normal Persona of that arcana at or below `T`, excluding both ingredients.
- **Treasure demons (Persona 5 Royal):** fused with a normal Persona, they move it one or two ranks up or down its arcana, counted from its current level. Fusion never makes them.
- Special-recipe Personas never appear as normal results.
- Inherit cap, by combined ingredient skills:

  | Can inherit | 1 | 2 | 3 | 4 | 5 | 6 | 8 |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Persona 3 Reload, Episode Aigis | 0–5 | 6–8 | 9–11 | 12–23 | 24–31 | 32–41 | 42+ |
  | Persona 5 Royal | 0–5 | 6–8 | 9–12 | 13–23 | 24–31 | 32–41 | 42+ |

- A Persona holds 8 skills. Native plus inherited skills must fit when it is fused. After that, a skill learned with all 8 slots full replaces an old one or is skipped. This applies to leveled ingredients too.
- Passives ignore inherit type. Other skills must be allowed by the result's type.

### Limits

- Recipes use at most three fusions.
- Starting ingredients are assumed to be in your compendium.
- No recipe is shown when `T` is above every Persona of the result arcana, or when the result would be one of the ingredients.
- Theurgy, DLC and other signature skills are never offered for inheritance.
- Skill cards, fusion accidents and skill changes are ignored. For Persona 5 Royal, so are trait inheritance, Fusion Alarms, the electric chair and Confidant bonuses.
- The source repositories list no separate fusion rules for Episode Aigis, so it uses the Persona 3 Reload ones.
- The Persona ranking and the "best" skill lists are this project's own weighting, not game data.

## Development

Requires Node.js 22.13 or later. There are no packages to install.

```sh
node build.mjs                       # writes p3r-build-finder.html
node --test test/engine.test.mjs     # fusion rules and solver, for every game
node --test test/reference.test.mjs  # fusion results against the fusion tool's own code
node test/page.test.mjs              # page checks in headless Chrome
```

`page.test.mjs` looks for Chrome in its default Windows location. Set `CHROME` to use another path. Run the build first, because it tests the built file.

| Path | Contents |
| --- | --- |
| `data/` | Unmodified files from the source repositories, one folder per game |
| `src/data.mjs` | Loads each game's data and cross-checks it at build time |
| `src/engine.js` | Fusion rules, recipe solver and an independent recipe checker |
| `src/rank.js` | Archetype weights |
| `src/ui.js`, `src/page.html`, `src/style.css` | The page |
| `src/icons/`, `test/reference/` | Unmodified files from megaten-fusion-tool |
