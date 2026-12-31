# Explorer build plan

**First release · The Glass Tide · One 8–12 minute expedition on desktop, phone and Quest**

Drive out from the lander, photograph a glowing animal, use the photograph to identify a mineral seam, drill a core and bring both discoveries home while alien machines pursue you. A player who never fires a shot should be able to finish.

**Build the first complete outing in the small test basin.** The most important question is whether a player can look at their photograph and work out where to drill. Test that before spending time on the full valley or combat.

[Mission design](GLASS_TIDE.md) · [World map](art/concepts/explorer-map.png) · [Player views](art/concepts/explorer-mission.png) · [Setup and controls](README.md)

## Starting point

The local `explorer` branch has a game chooser and a playable [field survey](explorer/main.js). Skipper starts beside the lander, logs three mineral seams by proximity and returns home. The art boards show the intended world. The current build uses a flatter Explorer variant of the small basin.

Keep Explorer independently launchable from the chooser. Start seated beside the lander. The old ten-second transfer from Riftburn is retired. Preserve the [standalone Riftburn archive](https://github.com/ylesnevski/riftburn/tree/archive/riftburn) and keep the playable Riftburn entry working throughout development.

| Milestone | Steps | What to put in a player’s hands |
| --- | --- | --- |
| First playable expedition | 1–3 | A short, peaceful field assignment with a real photograph and a sample |
| Full valley | 4–5 | A navigable world with optional jumps, hazards and three ways home |
| Complete mission | 6–7 | An invasion, a recoverable escape and a journal of discoveries |
| Release candidate | 8 | Both games accessible from one tested Pages build |

## 1. Give the prototype a beginning and an end

- [x] Keep one renderer, camera rig and animation loop in `explorer/main.js`. Move the three scan targets into a temporary test scene. Keep the existing driving test passing until the new mission replaces it.
- [x] Add `explorer/mission.js` for the current objective, discoveries, photo, drill progress, core, checkpoint and completion. Let the HUD, journal and prompts read the same state.
- [x] Place a simple lander, a prism, a floating creature and three sample seams in the existing basin. Use temporary geometry. Give the lander a visible mast so players can find home.
- [x] Add pause, resume, restart and return to Games. Clear held inputs on transitions. Freeze mission timers while paused.

**Pass when** a new run begins with a field card, the player can drive to every site, and restarting clears every discovery without duplicating objects or input handlers.

## 2. Make the camera the first tool

- [ ] Give the player one assignment. “Photograph a floater with its bell glowing against a living prism.”
- [ ] Animate a repeating 12-second pass with a two-second glow. Let players approach from any angle. Offer a sheltered viewpoint with a reliable sightline.
- [ ] In `explorer/survey.js`, check that the bell fits in the frame, is visible, overlaps the prism in the image and is glowing. Give one useful hint for the first unmet condition. Never require a particular parking spot.
- [ ] Capture a small image from the survey camera on shutter press. Save the accepted image in the journal and allow retakes. Render a separate flat viewfinder in VR without moving the headset camera.

**Pass when** the shot works from two different locations. A hidden, clipped or unlit subject fails with a helpful hint. A bad retake cannot erase a successful photo.

## 3. Turn the photograph into a clue

- [ ] Show the floater’s short–short–long pulse in the journal using a visual pattern and optional audio. Give only one of the three seams that rhythm.
- [ ] Let players inspect the quarry early. Record those observations so they can compare them with the photo later. A wrong sample adds a field note.
- [ ] In `explorer/sampler.js`, require a stop within 3 m. One press starts four seconds of drilling. Moving retracts the arm and preserves partial progress at that seam.
- [ ] Award the core once. For this first build, let the player drive home in peace. Show the actual photo and core together at the lander.

**Playtest before expanding the map.** Ask three first-time players why they chose their seam. If fewer than two can explain the connection unaided, revise the photo and seam cues. Avoid solving the puzzle with a waypoint.

## 4. Build the full valley with simple shapes

![Glass Tide route and landmark map](art/concepts/explorer-map.png)

- [ ] Create `explorer/valley.js` with its own terrain and collision data. Match the elevation, blocking, wheel-contact, shadow and camera-ray interfaces used by [Skipper](skipper.js) and the [driving camera](driving-view.js). Keep the original [basin](basin.js) available to Riftburn.
- [ ] Start at 480 × 360 m with 10–14 m roads. Use the same terrain triangles for drawing and wheel height. Test the far horizon, fog and camera clipping at valley scale.
- [ ] Put the lander south, Wind Arch west, Prism Grove northwest, Amber Cut northeast and the Eye east. From the arch, line up the creature and tallest prism before placing cliffs.
- [ ] Drive the long sheltered western route, the direct eastern road and the broken central causeway. Mark the takeoff and landing banks. Leave a continuous road to every required destination.

**Pass when** a player can navigate by the mast, prism and Eye from either camera. Time a lap at the current 8 m/s top speed. A 1 km lap takes about 125 seconds before stops. Shorten empty stretches before increasing speed.

## 5. Add one driving hazard at a time

| Order | Implementation | Acceptance test |
| --- | --- | --- |
| Jump | Add vertical motion above sampled terrain. Preserve forward speed and allow one jump per landing. Teach it over a dry ditch. | Clear a 4–5 m gap at speed. A miss returns the rover to the last safe bank with evidence intact. |
| Wind | Bend violet fronds and blow dust sideways two seconds ahead of a gust. Give the arch a sheltered side. | A driver can anticipate the push or take the tunnel. Wind never rotates the headset. |
| Rockfall | Warn with loose pebbles, sound and a moving shadow. Leave at least eight clear seconds for a four-second drill. | A player can back away, wait and finish the same sample. Rocks clear the road and stop on extraction. |

Keep these rules in Explorer. Preserve Riftburn’s default driving behavior if a shared module needs an extension.

## 6. Make the return trip a shooter

- [ ] Save a safe quarry checkpoint with the accepted photo and core. Wake the Eye once, send the floaters to shelter and give the player six seconds to choose a route before the first shot.
- [ ] Connect Corona to the existing aiming and projectile code. Keep the camera and gun mutually exclusive. Test that rocks intercept shots and native animals remain harmless.
- [ ] Add one Wraith with a visible targeting line. Then add a second that circles while the first attacks. Place one Burrower on the eastern road with a shockwave the player can jump or evade.
- [ ] End the pursuit on arrival with both discoveries. On destruction, restore the quarry checkpoint, clear projectiles and enemies, and restart the warning period.

**Pass when** one player can escape without shooting and another can fight through the east road. Neither needs a kill quota or a repeat photograph.

## 7. Finish the world and the field journal

- [ ] Replace temporary geometry with the lander, eroded arch, faceted mineral seams, articulated drill, creatures and weathered Eye. Keep iron-red soil and pale sand dominant. Reserve turquoise, violet, amber and red for discoveries and threats. Pair each color with a recognizable shape or motion.
- [ ] Add tire dust, rock impacts, wind shelter, shutter feedback, drill vibration and a distinct invasion warning. Provide visual equivalents for important sounds.
- [ ] Save progress locally under an Explorer-only key. Store the photo separately from small progress records. Handle unavailable storage by keeping the current session playable. Test reload, retry and starting fresh.
- [ ] Measure a complete first visit against the 8–12 minute target. Keep the journal available after extraction. Defer additional planets, upgrades and optional assignments until this expedition works end to end.

## 8. Verify and publish both games together

Use the [current controls](README.md#explorer) as the baseline. Grip plus X or A already switches driving view. Keep X or A for boarding and exiting. Test the following additions without triggering a dismount, weapon swap or unintended shot.

| Action | Desktop | Phone | Quest |
| --- | --- | --- | --- |
| Drive | WASD | Left thumb | Movement stick |
| Switch view | C | View | Grip + X or A |
| Rover jump | Space | Separate Jump button | Choose a free binding after headset testing |
| Camera or parked interaction | F | Camera or context button | Press controller stick while mounted |
| Shutter or fire | Left click | Shutter or Fire | Trigger |

- [ ] After each gameplay step, add a regression in [check.js](check.js) or an Explorer-specific test harness. Keep test hooks out of the shipped game. Retain the Riftburn checks in [check-rounds.js](check-rounds.js).
- [ ] On desktop, test keyboard, mouse, focus loss and both cameras. On a real phone, test simultaneous drive and aim, touch cancellation, rotation and safe areas.
- [ ] On Quest, test one and two controllers, both hands, tracking loss, camera comfort and performance during the busiest attack. Record measured frame times on the target hardware.
- [ ] Verify the chooser, both direct game links and return navigation under the repository subpath. Check models, fonts, licenses, physics worker and WASM. Confirm loading the chooser starts neither game.
- [ ] Review the release branch before merging. A push to `main` publishes both games. After deployment, verify the Pages run and open each published game directly.

### Commands from the repository root

Use Node.js 24 and installed Chrome. Run `npm ci` after cloning or a lockfile change. It replaces installed dependencies. Use `npm run dev` for iteration and `npm run quest` after building for a trusted LAN headset test.

```sh
npm run build
npm test
npm run build:pages
git diff --check
```

Check the working tree before tests. The browser checks overwrite `menu.png`, `arena.png` and `shooting.png`. Preserve any existing edits and keep incidental captures out of commits.

If npm is unavailable and dependencies are already installed, use the equivalent Node commands.

```sh
node node_modules/vite/bin/vite.js build
node check.js
node check-rounds.js
node node_modules/vite/bin/vite.js build --mode pages --base ./ --outDir dist-pages
```
