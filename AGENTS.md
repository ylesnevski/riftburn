# Working on Riftburn

This file applies to the whole repository. Read [README.md](README.md) for controls, gameplay, asset regeneration and setup. For an independent project with similar capabilities, use [STARTER_PROMPT.md](STARTER_PROMPT.md).

## Start with the requested change

- Inspect the current branch, working tree and relevant code before editing. Keep unrelated work, untracked files and hand-edited assets intact. Stage specific paths and inspect the staged diff.
- For a PR based on main, fetch the remote and branch from the current origin/main. Push that branch and target main. Leave merging to the maintainer unless asked. A push to main publishes the game.
- Match the existing JavaScript ES modules, two-space indentation, single quotes and semicolon-free style. Use small functions in the existing subsystem. Keep game behavior shared unless the request is platform-specific.
- Treat the values below as current behavior. When changing a rule deliberately, update the implementation, affected tests and player-facing documentation together.

## Local workflow

Use Node.js 24, npm, and installed Google Chrome for Playwright. Run commands at the repository root.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the locked dependencies after cloning or a lockfile change. Replaces node_modules. |
| `npm run dev` | Vite development server with live updates. |
| `npm run build` | Refresh dist before previewing or testing the production game. |
| `npm test` | Run check.js against dist, then check-rounds.js against an instrumented source server. |
| `npm run quest` | Serve the built game over HTTPS on the LAN for WebXR. Use the network URL on a trusted network. |
| `npm run build:pages` | Build dist-pages with relative paths, license notices and .nojekyll. |

Desktop.cmd and Quest.cmd serve the last build. If npm is unavailable but dependencies are installed, use `node node_modules/vite/bin/vite.js build`, then `node check.js` and `node check-rounds.js`. Avoid embedding machine-specific runtime paths in new scripts.

**Screenshot side effect.** check.js writes menu.png, arena.png and shooting.png in the repository root. Inspect existing changes first. Run in an isolated checkout if those files contain work to preserve. Only include intentional screenshot updates. Keep generated builds, dependencies, local certificates, secrets and temporary captures out of commits.

## Code map and contracts

| Area | Where to work | What to preserve |
| --- | --- | --- |
| Runtime | game.js | One renderer, scene, camera rig and animation loop. Follow start, menu, pauseGame, resumeGame, finish, update and combat. Keep simulation time in seconds and world distances in meters. |
| Browser UI | index.html, style.css, settings.js, touch.js | Accessible dialogs, touch targets, platform-filtered settings and validated local storage with fallback. |
| XR and feedback | input.js, vr-feedback.js, pistol-hud.js, heartbeat.js, crown.js | Tracked poses, handedness, haptic fallbacks, depth-tested world displays, shared health and ammo state. |
| Combat | marrow.js, projectiles.js, enemy-effects.js, balance.js | Shared ammo math, swept projectile hits, shooter ownership, death and score bookkeeping, bounded effects. |
| World | arenas.js, walls.js, basin.js, gate.js | Both layouts, pier transforms, fracture geometry, walkable openings, terrain and rock collision, level transition. |
| Physics | physics.js, vase-shards.js | Elics world, IWSDK Havok worker, kinematic proxies, dynamic vases and pooled fragments. |
| Delivery | package.json, package-lock.json, vite.config.js, .github/workflows/pages.yml | Static hosting under a repository subpath, bundled GLBs, fonts, worker, WASM and licenses. |

### Simulation and state

- Keep one source of truth per mechanic. Follow input through the simulation to the HUD, sound and haptics. Keep visual recoil and reload poses separate from the aim ray.
- Preserve the capped frame delta. On pause, suspend gameplay and shift real-time deadlines on resume. Check trigger release, held keys, touches and pointer lock across transitions. On restart or level change, clean up projectiles, effects, debris, physics bodies, prompts and timers. Preserve damage and ammo between waves.
- Use the nearest valid hit. Keep static geometry, moving targets, props and enemy fireballs in collision order. Interception destroys the shot and kills its living shooter once. A stray shot from a dead shooter cannot award another kill.
- Use shared magazine constants and fractional star charge. Six stars represent 12 rounds. Keep the crown, pistol cells, rear indicators and numeric ammo in sync. Test partial reload, empty trigger, interrupted VR reload and held fire after refill.
- Resolve vase explosions once at the vase position, including enemy-triggered breaks. Preserve distance falloff, multiple targets, wall damage and the separate player damage radius.
- The player can cross fully open arches from either side. Keep partially damaged panels, jambs and cover solid. Preserve the walkable start opening, the half-damaged panel, and the gate. Apply jump displacement above the sampled terrain and keep the physics proxy aligned. Enemies stay inside. Fire passes through open arches.
- Wall extraction and crossbars depend on the Kiln mesh, coordinates and material names. Update collision trees after geometry changes. Test exterior shots, re-entry and reset in both levels. Keep procedural generation reproducible.

### Platform behavior

- **Desktop** uses mouse aim, pointer lock, keyboard movement, R to reload and M to pause. Request fullscreen on Play and support a windowed fallback. Default vertical FOV is 72°.
- **Mobile** requests fullscreen and landscape on Play. Preserve playability when either request fails. Keep independent move and aim touches across the two screen halves, simultaneous firing, touch cancellation, safe areas and a reachable pause button. Default vertical FOV is 56°. Check weapon framing and sensitivity at slider limits.
- **Quest** uses the headset projection. Keep head and controller poses local to the rig. Default to two controllers, right gun hand and 30° snap turn. Preserve one-controller play, left gun hand and smooth turn. B or Y opens settings. Re-arm snap turn at center.
- In VR, roll the gun wrist either way for stats and point up for reload. Keep start/end prompts, low-health feedback and the empty-ammo hint legible. Route haptics to the selected gun hand. Handle absent controllers, missing poses and rejected haptic promises. Avoid forcing camera pitch, recoil or screen-space overlays onto the headset.
- Share FPS and god mode settings. Keep desktop and mobile FOV independent. Show only relevant controls. Unlock audio and request privileged browser features from user gestures.

### Performance and assets

- Import from `three`, which resolves to super-three. Keep a single compatible Three.js instance. physics.js uses the IWSDK 1.2 physics-only entry to avoid another renderer and input system. Recheck that import, Elics compatibility and worker loading on upgrades.
- Prefer pooled objects, instancing, reusable vectors and bounded particle counts. Avoid per-frame scene scans or GPU resource creation. Preserve throttled shadows, spatial acceleration and near-eye effect suppression. Review the 64-entity physics capacity before adding bodies.
- Blender is optional for normal development. Follow the targeted recipes in README.md. Full regeneration overwrites source art and exports. Preserve manual work. Keep named nodes, pivots, UVs, vertex colors, embedded maps, material names and assets/cover.json aligned with code. Check both arena variants.
- Use original or appropriately licensed assets. Keep required notices, including the bundled font licenses. Avoid external runtime services and credentials.

## Verify and deliver

1. For gameplay changes, build before running both checks. Add a regression near the relevant scenario. check.js covers built assets and browser interactions. check-rounds.js injects tests only into its in-memory Vite server and exercises real game logic and worker physics. Keep test hooks out of the shipped game.
2. For visible changes, inspect real gameplay at desktop and phone sizes. For XR changes, exercise simulated inputs and report any untested physical headset behavior. Browser tests cannot establish Quest frame rate, comfort, alignment or vibration strength.
3. For packaging changes, build the Pages target and check relative asset, worker and WASM URLs. For documentation-only changes, verify commands, links and claims against the source, then run `git diff --check` and inspect new files too.
4. Report what changed, test results, assumptions and remaining device checks. When asked for a PR, include its URL, base, scope and verification. When asked to deploy, verify the Pages run or the published bundle at [the live game](https://ylesnevski.github.io/riftburn/). Distinguish a pushed commit from a verified deployment.
