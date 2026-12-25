# Purpose and approval boundary

Specify the first playable 3D slime evolution game for computer and phone browsers. The player hunts, consumes creatures, unlocks branching forms, evolves twice, and defeats an apex predator in a colorful compact wilderness.

The concept choices in the main brief are agreed. All new quantities, names, mechanics, implementation choices, and budgets below are proposed defaults for review. This document authorizes no implementation or Blender asset production.

# Player experience

A short opening introduces movement and feeding near a safe hollow. Nearby beetles, frogs, and spiders reveal the three diets. Predators encourage retreat and evolution. Ponds, rocky passages, and dangerous hunting grounds give each branch a useful specialty. The apex lair is visible early and reachable through a general route; no branch is mandatory for finishing.

Proposed first completion target: 20–35 minutes. This is a pacing goal to validate through playtesting, not a promised duration. Single player is proposed. Multiplayer, accounts, cross-device saves, additional biomes, crafting, and a larger evolution tree are proposed exclusions for this first version.

# Core loop and resources

Move → attack prey → consume remains → heal and gain biomass/diet knowledge → return to the safe hollow → choose an unlocked evolution → explore stronger hunting grounds → reach an enhanced form → defeat the apex.

Use one spendable resource, biomass, alongside permanent lifetime diet counts. Consuming a defeated creature grants rewards once, restores health up to its maximum, and advances its diet category. Healing never resurrects a dead player. Proposed consumption: automatic after 0.6 seconds within 1.5 units of edible remains, with visible progress; cancel when out of range or dead. Remains expire after 45 seconds. Living creatures cannot be consumed.

Evolution requires diet thresholds and a biomass payment at safety. Unlocks remain recorded even after changing forms. Spending biomass never reduces lifetime diet knowledge. No hunger meter. Ordinary populations respawn away from the player, with population caps so resources cannot become permanently unavailable.

# Evolution definitions

| Form | Permanent unlock requirement | Proposed purchase | Features and effect |
| - | - | - | - |
| Armored I | Consume 5 beetles | 15 biomass | Shell plates; 25% damage reduction; charge |
| Armored II | Own Armored I unlock; consume 15 beetles total | 40 biomass | Larger layered shell; 40% reduction; stronger charge |
| Amphibious I | Consume 5 frogs | 15 biomass | Fins/webbed feet; swim and leap |
| Amphibious II | Own Amphibious I unlock; consume 15 frogs total | 40 biomass | Larger fins and crest; faster swim and longer leap |
| Venomous I | Consume 5 spiders | 15 biomass | Fangs/markings; venom projectile |
| Venomous II | Own Venomous I unlock; consume 15 spiders total | 40 biomass | Larger fangs and dorsal sacs; stronger venom |

A player may unlock diets while in any form. After initial purchase, returning to a previously purchased form costs 10 biomass at the safe hollow; first purchases use the price above. Stage II requires the corresponding Stage I to have been purchased once. Switching preserves current health percentage and cannot heal for free. Starting slime remains selectable at safety without a fee. The menu shows locked requirements, unlocked choices, current form, price, and expected abilities; insufficient resources leave state unchanged.

These thresholds and prices are tuning defaults. The game must distinguish an unlocked form from a purchased form in the save record.

# Movement, camera, and combat

Proposed world units use meters. Base slime moves at 4 units/second on land. Use a fixed-step simulation with frame interpolation, simple terrain/circle colliders, and explicit water zones. Movement follows screen directions under an elevated camera with a stable heading. Camera obstruction fades foliage or shifts the camera rather than hiding the player. There is no manual camera requirement.

Computer: WASD/arrows move, click or Space attacks, E activates the branch ability, Escape pauses, and an on-screen prompt opens evolution at safety. Phone: left virtual joystick, right attack/ability buttons, and contextual evolution button. Allow movement plus attack using multiple touches. On touch release, cancellation, focus loss, or pause, clear held inputs. Buttons have text/icon labels and proposed minimum 48 CSS-pixel touch areas. Support resizing and portrait/landscape with a landscape suggestion rather than a hard orientation lock.

Base attack: 12 damage, 0.55-second cooldown, 1.5-unit reach, nearest valid enemy in a forward arc. If stationary, face the nearest enemy within reach. Give damage, hit, cooldown, and range feedback. Attack hit timing comes from game rules; animation reflects it.

Charge: a short forward dash and impact damage; stop at solid terrain. Leap: a targeted forward arc with a landing marker and bounded distance; reject invalid landing positions without spending cooldown. Venom: a visible aimed projectile toward the nearest valid target in the facing cone; damage over time and movement slow. Repeated venom refreshes duration rather than stacking without limit. Stage II strengthens the same ability, retaining one active ability button. Exact damage, cooldowns, distances, and poison duration are tuned during the first combat milestone.

Non-amphibious forms may cross shallow water; deep water blocks entry with clear feedback. Amphibious forms swim through deep water. No drowning system is proposed. Every branch retains a viable land route to the apex.

# Creatures, world, and encounter

Proposed biome: woodland clearing with a safe root hollow, beetle grove, pond, spider thicket, rocky loop, and apex clearing. Use an approximately 100 × 100-unit bounded map, adjusted for traversal time. Boundaries are visible natural obstacles. No invisible progression wall should leave the player guessing.

Proposed species: beetle (diet prey), frog (diet prey), spider (diet prey that retaliates), hunting mantis (roaming predator), and bramble boar (apex). Diet prey gives 3 biomass and 10 health on consumption; mantis gives 8 biomass and 20 health. Beetles wander/flee, frogs leap toward pond cover, spiders defend a small territory, and mantises pursue within bounded ranges. A defeated creature transitions to remains once; it cannot attack or grant duplicate rewards. Creature navigation must handle water, obstacles, spawn safety, and return-to-territory behavior.

Proposed apex: bramble boar with clearly signaled charge, close stomp, and recovery windows. Its attacks must be avoidable by base movement. Armor permits more mistakes, amphibious leap helps reposition, and venom allows damage between openings. Stage II is the intended power level; an arbitrary form lock does not prevent attempts. If the player dies or retreats beyond the arena, reset the encounter cleanly without restoring spent player resources. On victory, record completion once, show a result panel, and offer continued exploration. Do not respawn the apex automatically after recorded victory.

# Health, death, and safe area

Proposed base maximum health: 100. At zero health, stop combat input and consumption, show a short defeat transition, remove 20% of carried biomass rounded down, and respawn at safety with full health. Keep current form, purchased/unlocked forms, diet counts, and victory state. Persist the penalty and respawn state together.

The safe hollow excludes hostile spawns and interrupts pursuit at its boundary. Evolution is only available while inside it, alive, and out of combat. Pause simulation while the evolution menu is open. Changing forms is an atomic transaction: validate requirements, deduct the cost once, update form and health, then save. Repeated taps must not double-purchase.

# Blender asset production specification

Blender is the authoring tool for modeling, UV work, rigging, and animation. Deliver editable .blend sources and browser-ready .glb exports. Separate source assets from runtime exports. Preserve organized collections, named meshes/materials, rigs, actions, and a documented export preset. No asset production starts during planning.

| Asset group | Required deliverables |
| - | - |
| Player | One shared jelly core, face, basic rig, six branch feature sets, and seven assembled form previews |
| Armored features | Stage I shell plates; Stage II layered plates and charge silhouette |
| Amphibious features | Stage I fins/webbed feet; Stage II expanded fins and crest |
| Venomous features | Stage I fangs/markings; Stage II dorsal sacs and larger fangs |
| Wildlife | Beetle, frog, spider, hunting mantis, and bramble boar models with required clips |
| Environment | Three tree variants, three rocks, two shrubs, grass/flower clumps, pond reeds, root hollow, ground/path pieces, and apex arena props |

Maintain the slime silhouette and visible face in every form. Features must remain recognizable from the gameplay camera at phone size; color alone cannot identify a branch. Make a neutral turnaround and camera-distance preview of each form before polishing detail. Proposed palette: green/cyan jelly core, warm shell plates, blue aquatic accents, purple venom markings, readable hostile accents.

Use a common player rig and attachment locations: shell_root, fin_L, fin_R, crest_root, jaw_root, and back_root. Author attachments against the same rest pose. Export a complete assembled GLB for each form initially; share source meshes/rigs in Blender to keep revisions consistent. Optimize runtime duplication after profiling. Use bones or exported morph targets for squash and stretch; Blender simulation and arbitrary shader nodes are not a runtime contract.

Required player clips: idle, move, attack, hurt, consume, evolve, death; branch clips: charge, leap, venom. Required wildlife clips: idle, move, attack where applicable, hurt, death. Frog needs a hop; boar needs charge windup, charge, stomp, and recovery. Animation names and root nodes must be stable. Keep locomotion in place; gameplay determines position and collision. Bake supported deformation, include all intended clips, and inspect them in the browser after export.

Coordinate contract: 1 Blender unit = 1 meter, origin at ground center, +Z up and -Y forward in Blender; export glTF Y-up and verify facing in the Three.js importer. Apply object scale before rigging/export and verify no negative scale, missing normals, detached features, or external texture paths. Collider shapes are defined by gameplay data, not detailed render meshes.

Use export-compatible physically based materials. The slime should read as glossy jelly through shape, highlights, and controlled translucency; provide an opaque glossy low-quality fallback. Bake procedural texture work where needed. Pack exports and textures consistently. Blender exports glTF/GLB with supported meshes, materials, and animation; GLB packages assets into one binary file. See [Blender glTF export documentation](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html).

# Proposed asset and rendering budgets

These are initial budgets to measure, not confirmed device limits. Player: at most 8,000 triangles per assembled form and three material slots. Ordinary creature: at most 4,000 triangles and two materials. Apex: at most 12,000 triangles and three materials. Use 512–1024-pixel textures for ordinary assets and at most 2048 for an atlas/apex when justified. Reuse shared palettes and materials. Keep decorative foliage inexpensive and collisions simple.

Start with at most 20 active ordinary creatures and one apex, about 150 visible draw calls, capped pixel ratio, one primary light, and adjustable shadow quality. Proposed compressed initial transfer target: 15 MB, with full content under 30 MB. Measure transfer, decoded textures, frame time, and memory; reduce foliage, shadows, render scale, and active population before reducing input responsiveness. Target 30 FPS on tested phones and 60 FPS on tested computers. No target is considered verified until hardware is named and measured.

# Architecture and data contracts

Proposed stack: TypeScript, Three.js, a lightweight development/build tool, and HTML/CSS UI. Three.js renders the scene; independent systems own input, movement, collision, AI, combat, consumption, progression, saving, and UI state. Keep balance values in data files. Load Blender GLB files through [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html).

Entity state includes unique ID, species/form ID, position, facing, health, behavior state, and alive/remains/consumed lifecycle. Form data includes branch, stage, diet threshold, purchase cost, maximum health/modifiers, ability ID, model path, and clip names. Species data includes diet category, rewards, movement, attacks, sensing ranges, and asset references. An asset manifest maps stable IDs to exports and required clips; missing assets show a recoverable loading error.

Use a fixed simulation step, cap catch-up after interruptions, and pause when hidden. Rendering and input must not award gameplay rewards. Evolution and reward changes pass through authoritative local game transactions. No backend or account service is proposed.

# Saving and recovery

Use a versioned local save with current form, purchased/unlocked forms, diet counts, biomass, health, safe resume position, apex victory, settings, and save timestamp. Save after rewards, purchases, death resolution, and victory; checkpoint other state periodically and on page hiding when possible. Resume at the safe hollow rather than mid-combat. Ordinary wildlife populations reset on load; player progress persists.

Validate types, known IDs, and sane numeric ranges. Migrate known older schema versions; preserve an unreadable save and show a clear recovery choice instead of silently wiping it. Handle blocked storage and quota failures with an in-game indication that progress cannot be saved. Do not promise data survival after browser storage is cleared or private browsing ends. No cross-device synchronization.

# Interface and feedback

HUD: health, biomass, current branch/stage, ability cooldown, and a concise current objective. Diet discovery feedback explains what a creature contributes. Evolution menu shows all branches, stage links, missing requirements, price, preview, and current selection. Victory panel allows continued play. Include pause/settings, sound controls if audio is added, quality options, and an explicit new-game action with a confirmation before clearing progress.

Onboarding teaches movement, attack, consuming, and first evolution through short contextual prompts. Differentiate damage and poison through shape/icon feedback as well as color. Reduce screen shake and avoid rapid flashes. Any sound or music is optional proposed polish and needs a separate original-asset production step; it is not required for the first gameplay milestone.

# Milestones and acceptance checks

| Milestone | Deliverable | Acceptance evidence |
| - | - | - |
| 1. Foundation and Blender pipeline | Shared core exported from Blender, idle/move/attack, camera, keyboard/touch, sample terrain | Inspect GLB orientation, scale, material and clips; move/attack simultaneously on desktop and phone; no stuck inputs after interruptions |
| 2. First full loop | Beetle prey, predator, consuming, health, biomass, first armored form, safety, death | Rewards once; health capped; diet unlock reliable; death keeps form/unlocks and applies one penalty; form purchase charged once |
| 3. Complete evolution and biome | Five species, six evolved forms, environment kit, branch changes, water and routes | Each branch reaches Stage II; features/animations correct; invalid leaps rejected; venom bounded; resources remain obtainable |
| 4. Apex and saves | All encounter phases, victory/free exploration, versioned autosave | Win with each enhanced branch; reload after rewards, purchases, branch changes, death, and victory; blocked/invalid saves handled visibly |
| 5. Polish and compatibility | Onboarding, HUD, quality options, final art integration | Full keyboard/mouse and touch playthrough; check orientation changes, tab hiding, audio defaults if used, and measured frame times |

Test relevant game rules with automated checks: reward idempotency, unlock predicates, purchase transactions, health/death transitions, venom timing, and save validation/migration. Use browser-level tests for loading, input, menus, save/reload, and absence of runtime errors. Record actual desktop browsers and actual iOS/Android devices tested; viewport emulation alone does not establish phone compatibility. Report untested coverage explicitly.

The implementation is done when a new player can start, hunt, consume, evolve through two stages in any branch, pay to change branches, survive death with the stated penalty, defeat the apex, continue exploring, and resume saved progress using both desktop and touch controls.

# Review points

Confirm or change the proposed single-player boundary, automatic consumption, biomass economy, six-form unlock thresholds, woodland species roster, and safe-area resume behavior. Asset budgets and performance targets require measurement. Balance values and working names can be tuned without changing the agreed game concept.

After specification approval, the next action is an explicit implementation request. Producing Blender files, source code, assets, or a playable build belongs to implementation.
