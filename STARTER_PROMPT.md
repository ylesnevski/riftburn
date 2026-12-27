# Starter prompt for a cross-platform WebXR game

Copy the text inside the block into a new coding session in an empty repository. Replace the bracketed fields if you have a direction in mind. The defaults are enough to begin.

```text
Build a working original single-player 3D first-person game in this repository. Implement, run, test and document it. Start with a playable loop, then complete the capabilities below. Keep the project runnable between milestones.

Game brief
- Title [choose an original name]
- Setting [a storm observatory on a drifting island]
- Player goal [defend three power relays, then open a route to a second island]
- Signature mechanic [intercept an incoming energy orb to overload its source]
- Art direction [weathered copper, pale ceramics, luminous storm clouds and a readable cool/warm palette]
- Audience [Quest Browser, desktop Chrome and mobile browsers]

Treat those as editable defaults. If the brief changes, adapt the enemies, weapon, objectives, scenery and terminology to fit it. Use original assets or assets I provide or license. Do not depend on files from another project, a backend, a paid API or a secret. Inspect the repository before writing. Preserve existing work. Make reasonable choices for unspecified details and tell me what you chose.

Technical baseline
- Use Node.js 24, npm, Vite, plain JavaScript ES modules, HTML and CSS. Supply a package lock and reproducible commands. Build a static website that also works from a nested GitHub Pages path.
- Start from a compatible stack such as Vite 8, three aliased to npm:super-three@^0.185.0, @iwsdk/core 1.2.0, @iwsdk/xr-input 1.2.x, elics 3.4.2, @vitejs/plugin-basic-ssl and playwright-core with installed Chrome. Verify the actual installed exports, peer dependencies and build. Keep one Three.js runtime. Document any necessary version adjustments.
- Own the renderer and use renderer.setAnimationLoop for flat and immersive play. Use WebXR and IWSDK controller profiles. Integrate the IWSDK Havok physics worker through a small adapter and an Elics world. Verify the worker and WASM load in production. Avoid creating a second renderer or XR session.
- Use meters, Y up, seconds, capped frame deltas and frame-rate-independent motion. Keep the tracked camera and controllers under a movable rig. Separate state, input, simulation, rendering, sound, physics, HUD, settings, and world generation into understandable modules.
- Use procedural meshes first. Ship local glTF Binary assets with embedded textures when useful. Document pivots, units, material names and any optional Blender pipeline. Include local font and asset licenses. The normal build must work without Blender.

Milestone 1 — playable from a clean checkout
Create a title screen, one arena, movement, aiming, firing, an enemy with a visible attack, health, ammo, reload, pickups, a wave countdown, victory, defeat and restart. Add an obvious visual identity and readable hit feedback. Give all platforms the same simulation through normalized input actions. Verify the complete loop before adding more content.

Milestone 2 — controls and comfort
- Desktop uses fullscreen and pointer lock on Play, mouse aim, WASD, hold to fire, Space to jump, R to reload and M to pause. Handle lock loss, focus changes and windowed fallback.
- Mobile requests fullscreen and landscape from Play. Support simultaneous left-half movement, right-half aiming and independent fire, reload, jump and pause buttons. Handle touch cancellation, resizing, safe areas and denied browser requests. Keep the game usable in portrait.
- Quest uses immersive VR with tracked aiming, trigger fire, thumbstick locomotion, jump and a controller gesture for reload. Default to two controllers, right gun hand and 30-degree snap turn. Offer either gun hand, one-controller mode and smooth turning. Let the player pause and adjust settings in VR. Handle missing controllers and session exit.
- Give desktop and phone independent vertical FOV settings, initially 72 and 56 degrees. Adjust gun framing and aim sensitivity. Leave XR projection to the headset. Show only settings relevant to the current mode. Offer a shared FPS display and optional invulnerability for testing. Validate saved preferences and tolerate unavailable storage.
- Support pause, resume, settings and return to menu. Freeze combat and timers during pause. Reset stale buttons, touches and triggers. Start audio on a user gesture and handle unsupported features without blocking play.

Milestone 3 — combat, feedback and physics
- Add two distinct enemy types, multiple waves and a second arena. Use swept projectile collision, nearest-hit ordering and explicit shooter ownership. Make the signature mechanic legible with a brief world-space visual connection. Never award duplicate kills.
- Animate weapon parts separately from the aim ray. Show ammo changes, empty-trigger prompts and visible reload progress. Use a compact screen HUD and a depth-tested weapon or wrist display in VR. Make status legible without relying on color alone.
- Add original synthesized effects, directional hit cues, pickup feedback and low-health heartbeat with synchronized subtle edge pulses and optional gun-hand haptics. Give firing, empty trigger, reload, damage and healing distinguishable cues. Avoid camera shake in XR.
- Use static collision for architecture, kinematic proxies for the player and weapon, and dynamic breakable props. Apply explosion damage once at the impact location with distance falloff. Pool debris. Keep gameplay responsive when the worker is busy.

Milestone 4 — a world beyond the arena
- Create a seeded landscape with varied terrain, instanced rocks, distant landmarks and a distinctive sky. Let combat progressively fracture selected walls. Both sides' shots and nearby explosions should affect them. Show cracks, falling fragments and a clear point of collapse.
- Allow exit and re-entry only through fully opened passages. Preserve structural cover. Sample the rendered ground for walking, jumping and landing. Match collision to visible obstacles, keep exits clear, support shots in both directions and bound the playable area naturally.
- Keep damage across waves. Reset the world, physics, timers, projectiles, effects, scoring and progression correctly on retry or level transition. Document what happens to enemies while the player is outside.

Performance and acceptance
- Budget for standalone headsets and phones. Use instancing, reusable geometry, pooled effects, limited dynamic lights, throttled shadows and accelerated raycasts. Avoid per-frame allocations in hot paths. Measure frame time and draw calls where possible. Clearly distinguish simulated input from real device testing.
- Supply npm scripts named dev, build, preview, quest, test and build:pages. Make quest serve a production preview over LAN HTTPS. Configure the Pages build with relative URLs, a dedicated output folder, license notices and .nojekyll. Include a GitHub Actions workflow for Pages and document activation. Do not push or publish without my authorization.
- Add deterministic logic checks plus Playwright browser tests against the production build. Exercise movement, shooting, reload, pause, controls, settings, restart, both levels, worker physics, destructible cover, outdoor traversal and re-entry. Simulate XR poses and controller changes. Keep any test-only state access out of production. Save test screenshots in an ignored output directory.
- Verify npm ci, npm run build, npm test and npm run build:pages. Check the game under a nested URL, including worker, WASM, model and font requests. Inspect screenshots at desktop and mobile sizes. Report browser errors and fix regressions before handoff.
- Deliver source, README.md, AGENTS.md, controls, architecture notes, asset credits and a short manual QA checklist for Quest and phone. State which commands passed, what remains unverified and how to launch the game. If a hardware or environment dependency blocks a check, continue independent work and describe the exact limitation.
```
