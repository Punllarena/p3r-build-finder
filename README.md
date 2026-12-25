# P3R Build Finder

Finds fusion-legal Persona builds for *Persona 3 Reload* at your current level. Pick a level and an archetype, or build your own with Custom. The page ranks Personas, lists the skills you can inherit right now, and shows a fusion recipe with every rule checked.

![P3R Build Finder at level 20](docs/screenshot.png)

## Use it

Open `p3r-build-finder.html` in a browser. It is one self-contained file and works offline.

- **Personas** are limited to your level. DLC Personas are off by default. Hover or focus one for its stats, growth and native skills.
- **Custom** lets you choose the stats to favour and the skills you want. Personas that can hold most of them come first, and nothing is suggested for you.
- **Skills** show whether the route is direct or a chain. Hover or focus one for its description and source Personas. Locked skills show the level that unlocks them.
- **The centre panel** shows the fusion recipe first, then the 8 slots. Each step shows its cap, slot and type checks, with the full working in a tooltip. If a build is not legal, it says why, and gives the lowest level at which the set works when there is one.
- **Skills to forget** appears when a Persona with 8 skills levels into another one. Choose which skill it replaces, or skip the new one. The app suggests the least useful skill and spares the ones you inherited.
- **Keep at level** holds a Persona below your own level, so it never learns its later skills.

## Credits

All game data comes from **[aqiu384](https://github.com/aqiu384)**'s work. This project would not exist without it.

| Source | Used for | Commit |
| --- | --- | --- |
| [megaten-fusion-tool](https://github.com/aqiu384/megaten-fusion-tool) (The Unlicense) | Personas, skills, fusion chart, special recipes, unlocks, inherit types. Also the reference for fusion behaviour. | [`69a5125`](https://github.com/aqiu384/megaten-fusion-tool/tree/69a512555d3e1454b729085d83e81d84cdab3818/src/app/p3r/data) |
| [megaten-database](https://github.com/aqiu384/megaten-database) (no licence stated) | Skill descriptions, the inherit cap table, and raw tables used for cross-checks. | [`e55f1e6`](https://github.com/aqiu384/megaten-database/tree/e55f1e6ca3bb58c2754573d3a43f5a702165161f) |

For a full fusion calculator, use the original: [Persona 3 Reload fusion tool](https://aqiu384.github.io/megaten-fusion-tool/p3r/personas).

The [Barlow](https://github.com/jpt/barlow) fonts are by The Barlow Project Authors, under the [SIL Open Font License 1.1](fonts/OFL.txt).

This is an unofficial fan project, not affiliated with Atlus or Sega. *Persona 3 Reload* and its content belong to their owners.

## Fusion rules

- Level reached: `T = floor((a + b) / 2) + 1`, using the ingredients' current levels.
- **Different arcana:** the chart gives the arcana. The result is its lowest normal Persona at or above `T`.
- **Same arcana:** the result is the highest normal Persona of that arcana at or below `T`, excluding both ingredients.
- Special-recipe Personas never appear as normal results.
- Inherit cap, by combined ingredient skills:

  | Skills | 0–5 | 6–8 | 9–11 | 12–23 | 24–31 | 32–41 | 42+ |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Can inherit | 1 | 2 | 3 | 4 | 5 | 6 | 8 |

- A Persona holds 8 skills. Native plus inherited skills must fit when it is fused. After that, a skill learned with all 8 slots full replaces an old one or is skipped. This applies to leveled ingredients too.
- Passives ignore inherit type. Other skills must be allowed by the result's type.

### Limits

- Recipes use at most three fusions.
- Starting ingredients are assumed to be in your compendium.
- No recipe is shown when `T` is above every Persona of the result arcana, or when the result would be one of the ingredients.
- Theurgy and DLC signature skills are never offered for inheritance.
- Skill cards, fusion accidents and skill changes are ignored.
- The Persona ranking and the "best" skill lists are this project's own weighting, not game data.

## Development

Requires Node.js 22 or later. There are no packages to install.

```sh
node build.mjs                    # writes p3r-build-finder.html
node --test test/engine.test.mjs  # fusion rules and solver
node test/page.test.mjs           # page checks in headless Chrome
```

`page.test.mjs` looks for Chrome in its default Windows location. Set `CHROME` to use another path. Run the build first, because it tests the built file.

| Path | Contents |
| --- | --- |
| `data/` | Unmodified files from the source repositories |
| `src/data.mjs` | Loads the data and cross-checks it at build time |
| `src/engine.js` | Fusion rules, recipe solver and an independent recipe checker |
| `src/rank.js` | Archetype weights |
| `src/ui.js`, `src/page.html`, `src/style.css` | The page |
