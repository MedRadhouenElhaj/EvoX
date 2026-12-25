# EvoX

A 3D slime evolution game for desktop and phone browsers. Hunt, consume, evolve through three branches and beat the Bramble Boar.
The full design is in `Detailed Game and Blender Asset Specification.md`.

## Run

    npm install
    npm run dev

To try it on a phone on the same Wi-Fi, run `npm run dev -- --host` and open the network address it prints.

| | Keyboard and mouse | Touch |
| - | - | - |
| Move | WASD or arrows | Drag on the left side |
| Second ability (hybrids) | R | Second ability button |
| Chomp | Tap Space or click | Tap Attack |
| Inhale and swallow | Hold Space or click | Hold Attack |
| Branch ability | E | Charge, Leap or Venom button |
| Evolve, inside the hollow | Q or the Evolve button | Evolve button |
| Pause | Escape | Pause button |

## Check

    npm test                          # game rules, saves, balance bots
    npm run e2e                       # real Chrome: input, menus, saves, failures
    npm run build                     # typecheck and production build in dist/
    npm run check-assets              # clips, budgets and contract of every GLB
    node tools/measure-frames.mjs     # frame times (needs npm run dev -- --port 5199)
    node tools/playthrough.mjs        # three full runs, about 7 minutes (same server)

## Layout

- `src/data` balance, forms, species, map and asset manifest. All tuning happens here.
- `src/sim` the game rules. No rendering or DOM code.
- `src/save` versioned saves, validation and migration.
- `src/render`, `src/input`, `src/ui` drawing, controls and menus.
- `blender/scripts` builds every model; `blender/source` holds the editable `.blend` files; `public/models` the exports.

## Assets

`npm run assets` rebuilds everything with Blender 5.3 (set `BLENDER` if it is not in Applications), or one group with
`bash tools/build-assets.sh player`. **This overwrites the `.blend` files.** If you edit one by hand, stop running its script.

Export preset: GLB, Y up, one clip per action, vertex colours, no textures. 1 unit is 1 metre, origin on the ground, facing -Y in Blender and +Z in Three.js.
`src/data/map.json` drives both the ground mesh and the game's zones: change it, then rebuild the environment.

## Run structure

Each branch has three steps: Stage I (8 of its prey), Stage II (25) and an Apex form (swallow that branch's Elder). Three hybrids fuse two branches and carry both abilities (12 of each prey, plus both Stage I forms). Eating also teaches six mutations; one to three can be worn, and they are swapped for free at the root hollow.

The Elders are Cinderback (beetle), Old Croaker (frog) and Broodmother (spider). Weaken one, then hold Attack to swallow it. Each removes a layer of the Bramble Boar's damage-blunting brambles. The boar can be attempted at any time.

Tuning lives in `src/data`: `forms.ts` (the tree), `mutations.ts`, `balance.ts` (abilities) and `species.ts` (creatures, Elders, boar).
