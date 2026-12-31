# Riftburn and Explorer

The home page links to **Riftburn** at `./riftburn/` and **Explorer** at `./explorer/`. Both work as direct links under a GitHub Pages repository path. Each game loads its own entry point. The chooser loads no game code. The [Riftburn archive](https://github.com/ylesnevski/riftburn/tree/archive/riftburn) preserves the standalone game.

## Explorer

Select **Play Desktop**, **Play Mobile** or **Enter VR** on the Explorer title screen. Start **The Glass Tide** in Skipper beside the lander. Survey the Jade, Cobalt and Amber seams in any order by approaching within five meters on foot or in Skipper. The floating diamond disappears when a seam is logged. After all three scans, return to the lander’s blinking mast to finish.

Skipper carries **Corona**, a continuous-fire plasma cannon with unlimited ammunition. The cyan dot shows the barrel’s aim. Turn the rover to reach targets outside the gun’s arc. On foot Vesper starts with **Marrow** (12 rounds) and **Breacher** (six arcing grenades). Both are available immediately. Each keeps its ammunition through swaps and rides. Switching or boarding cancels an unfinished reload. The survey has impact effects and grenade explosions. Wildlife, mission sites and the player take no damage.

| Action | Desktop | Phone | Quest |
| --- | --- | --- | --- |
| Drive or walk | WASD | Drive or Walk | Left stick or single controller stick |
| Aim and fire | Mouse and left click | Look and Fire | Point gun controller and pull trigger |
| Exit or board nearby | E | Exit or Drive | A or X |
| Change driving view | C | View | Grip + A or X |
| Switch on foot | Q, wheel, 1 or 2 | Swap or flick the weapon vertically | Click gun stick or squeeze grip near shoulder or hip |
| Reload | R | Reload | Raise the gun for 0.45 seconds |
| Jump on foot | Space or right click | Jump away from Skipper | A or X away from Skipper |
| Pause or resume | M or Esc | Pause or Resume | B or Y |

Play requests fullscreen and mouse capture on desktop. If capture is denied, move the mouse over the game and click to retry. Pause releases the pointer. Mobile requests landscape and supports the current orientation if rotation is unavailable. Quest uses the right gun hand with two controllers or the available hand with one. While paused or after completion in VR, trigger restarts and X or A exits VR.

Restart clears all discoveries. Use **Games** to return to the chooser. This first assignment runs on a gently rolling test field with steep ridges beyond the driving boundary.

This prototype reuses the basin, Skipper, driving camera, touch input and controller support. The [Glass Tide expedition plan](GLASS_TIDE.md) describes the proposed larger world, photography, sampling and combat.

## Riftburn

An original single-player arena FPS for Quest, desktop and mobile browsers. Three.js (Meta's super-three distribution) renders the scene. The Meta Immersive Web SDK's @iwsdk/xr-input package reads the controller profile and gamepad through WebXR. This is a browser game, not a native APK. No AI service or API key is required.

![Riftburn arena with enemies, health kits and physics-enabled vases](arena.png)

## Play on Quest

Open [GitHub Pages](https://ylesnevski.github.io/riftburn/) in Quest Browser. If the chooser appears, select **Riftburn**. Choose **Enter VR**, then release and pull the trigger on your gun hand (right by default). The game runs directly in the browser. You can turn off your PC.

## Local setup

Install Node.js 24 with npm, then run these commands from the project directory.

```sh
npm ci
npm run build
```

The game models and textures are included. Blender is only needed to edit or regenerate them.

## Play

- Run Desktop.cmd to open the built game locally. Click Play Desktop to enter fullscreen and capture the mouse. If fullscreen is unavailable, the game stays in the browser window. Use WASD to move or hold Mouse 5 to move forward and Mouse 6 to move backward. Standard browser Forward and Back buttons also work. Aim with the mouse, hold left click to fire and tap R to reload an empty or partially spent magazine. Shift + A/D tests smooth turning. Press M to pause or resume. Esc returns to the main menu during gameplay.
- On a phone, tap Play Mobile to request fullscreen landscape mode. If the browser blocks rotation, turn the phone manually. Drag anywhere on the left half to move and swipe on the right half to aim. The visible sticks also work, with continuous turning on the Aim stick. Tap the play area or the Aim stick to shoot once. Hold Fire for repeated shots and drag it to aim while firing. Use Jump and Reload above the sticks. Tap the menu button at the top left to pause. Both orientations work, with more room in landscape.
- Run Quest.cmd on a trusted private network. It serves the built dist folder over HTTPS on all interfaces. Open the printed Network URL in Quest Browser on the same Wi-Fi. Stop the server with Ctrl+C when finished. The development certificate is self-signed and the headset may reject it.
- Alternatively use a developer-enabled Quest with USB debugging authorized and Android platform tools installed. Start the desktop server, run `adb reverse tcp:4173 tcp:4173` and open http://localhost:4173 on Quest. Match the port to the printed address if it differs. A trusted HTTPS static host serving dist at the domain root also works.

## Finding Breacher

You start each run with the Marrow pistol. In the Ossuary, walk through the open arch on the left as you face the gate. Continue about seven meters into the rocks and look for a glowing cyan diamond. Walk within 1.35 meters of the launcher to pick it up and equip it. If you miss it, look beyond Frostspire’s open arch. Breacher stays unlocked through the gate and level retries. Starting a new run resets the pickup.

On desktop, scroll the **mouse wheel** in either direction or press **Q** to switch weapons. One continuous scroll switches once. You can also select **1** for Marrow and **2** for Breacher. Each weapon keeps its own ammunition. Switching cancels an unfinished reload.

- **Mobile** — Flick up or down directly on the visible weapon to switch. Start outside the Aim, Fire and Reload controls. Taps still fire, and horizontal drags or swipes elsewhere still aim.
- **Quest** — Squeeze the grip over your gun-side shoulder to draw the Breacher grenade launcher or at your gun-side hip to draw the Marrow pistol. The other weapon is stowed automatically. Release the grip before drawing again. The controller vibrates on a swap if supported. Clicking the gun controller’s stick also switches weapons. Keep the gun in front of you when pointing up to reload.

Breacher holds six ivory Reliquary grenades. Each lit diamond represents one grenade. Shots arc under gravity, so aim above distant targets. Grenades explode on contact or after three seconds in flight. They deal up to ten damage within a six-meter blast radius, damage nearby wall panels and can hurt you within three meters. A direct hit or a blast within one meter kills a full-health Warden. Nearby blasts can knock vases over. The push weakens with distance, and only direct hits count toward breaking vases. Grenades leave black scorch marks on solid surfaces and surviving vases. The marks fade away after 12 seconds. You can intercept enemy fireballs with either weapon.

Use the same reload controls as Marrow. The launcher swings sideways for a 1.4-second reload on desktop and mobile unless reduced motion is enabled. In VR, point up for 0.45 seconds. Both weapons refill when you enter a level or retry.

## Driving the Skipper

You play as Vesper, a language model that printed itself a human body. In third person, look for the gold contacts and cyan core of Vesper’s processor between the shoulder blades.

In level one, go through the open arch on the left and look beside Breacher’s cyan diamond for the ivory buggy with the brass roll hoop. Walk up to the Skipper to see the boarding prompt. You can drive it even after clearing the Ossuary.

| Platform | Board or exit | Drive and steer | Switch view while seated |
| --- | --- | --- | --- |
| Desktop | E | W/S for forward and reverse, A/D to steer | C |
| Mobile | Jump | Push the Move stick forward or back and steer left or right | Tap View beside Pause |
| Quest | A or X | Use the left stick, or the gun-hand stick in one-controller mode | Hold the gun-hand grip and tap A or X |

Desktop and mobile start in third person. Use the mouse or Aim stick to look around the rover. Quest starts in first person. Switching to third person centers the rover in the direction you’re facing. You can then turn your head to look around freely. To recenter, switch to the cockpit and back. The game remembers your choice between rides until you reload the page. Stepping out always returns you to first person.

Boarding equips **Corona**, the plasma gun on the right side of the cockpit. Aim with the mouse, the Aim stick or your gun controller. Hold left click, Fire or the trigger for continuous fire. The cyan dot follows the barrel to the edge of its forward arc. Turn the Skipper to reach targets farther to either side. Corona needs no reload. Stepping out restores your handheld weapon and its remaining ammunition.

You can pivot in place. Release the movement controls to brake. On mobile and Quest the boarding prompt takes priority over jumping. The Skipper stays outside the arena, so park and step out to return through an arch. Restarting level one parks it beside the original pickup spot.

## Settings

Open **Settings** on the title screen or from the pause menu. On desktop and mobile, choose **Done** to return to the pause menu, then **Resume** to continue or **Quit to main menu** to end the run. Changes are saved in this browser when local storage is available. The **FPS counter** shows rendered frames per second during play. **God mode** prevents damage from enemies and explosions. Both are off by default.

**Vertical field of view** shows just the slider for the current platform. Desktop (50–95°, default 72°) and mobile (45–80°, default 56°) save separate angles. Lower values make distant enemies appear larger. The gun framing adjusts with the view, and mobile aiming slows down for narrower angles. Changes take effect when you start or resume play. VR shows controller settings instead and uses the headset's projection.

In VR, press **B** or **Y** to pause and open settings. Move either stick up or down to highlight a row. Push left or right to choose an option, or pull a trigger to toggle it. Press B or Y again or select **Done** to return.

- **Two hands** (default) uses the left stick to move and strafe and the right stick to turn. A or X jumps.
- **One hand** uses the gun controller for movement. Hold grip and tilt the stick sideways to turn. This also works if only the gun controller is connected.
- **Gun hand** defaults to right. Switching to left transfers aiming, firing, reloading, vibrations and the wrist display to the left controller.
- **Snap** (default) turns 30 degrees per stick deflection. Return to center before turning again. **Smooth** turns continuously while the stick is tilted.

## Playing in VR

Hold the trigger to fire up to 12 Marrow rounds or six Breacher grenades. The gun controller gives a short kick for each shot, a lighter click for each fresh trigger pull on empty, and a longer, softer pulse when reloading finishes. The green arc around the rear crystals shows health. Gold diamonds indicate the wave. Roll your gun wrist about 30 degrees in either direction to see health, wave and kills beside the gun. Roll back below 20 degrees to hide them. Looking down keeps the view clear. Emptying the gun or pulling the trigger while empty briefly shows a reload hint. Taking damage triggers a sharp vibration and red edges. Collecting a health pack gives a longer, gentle pulse with green edges and a +HP message. A two-second LOW HEALTH warning appears when you drop to 25 HP or less. The red edges pulse with a heartbeat that speeds up from 72 BPM at 25 HP to 144 BPM at 1 HP. On supported controllers, the gun hand gets a light vibration with each thump. All three cues stop when health rises above 25 HP. Point the gun at least 50 degrees up for 0.45 seconds to reload. Release the trigger to top up a partial magazine. Spare magazines are unlimited. Release and pull again after a win or loss to restart. There is no teleportation. Start centered in a clear play area and stop if smooth motion causes discomfort.

The HUD counts down five seconds before each wave. You can move during the countdown. Each of the two arenas has waves of 3, 5 and 7 enemies. Each wave starts at least 9 meters from you. Imps take four hits and Wardens take ten. Shoot an incoming fireball to explode it in midair and instantly kill the monster that fired it, even a full-health Warden. Each new wave restores up to 25 health. Walk within 1.15 meters of either green kit for up to 40 HP. Each kit is single-use per level and stays available at full health.

Clear the Ossuary and follow the glowing arrows through the blue gate. You enter Frostspire with full health and ammo, fresh kits and a new arrangement of pillars and vases. After a defeat, click or pull the trigger to retry that level. Clear Frostspire to seal the rift. Clicking or pulling the trigger after victory starts a new run in the Ossuary.

Tap **A** on the right controller, **X** on the left, **Jump** on mobile, or **right click** or **Space** on desktop to jump. Release before jumping again. The cyan dot shows the current line of fire. Bolts travel at 24 meters per second and stop at cover, so aim slightly ahead of a moving target.

Each arena starts with one open window and one half-broken window. Both player shots and enemy fireballs crack the dark stone between the pale arches. Ten hits clear a fresh panel. The half-broken window needs five more. Damage lasts across waves and resets when you restart or change levels.

Walk through the center of any fully cleared arch to explore the crater basin. You can also use the opening on the left as soon as the level starts. Walk around large rocks and return through any open arch. The playable basin extends 45 meters from the arena center. Enemies stay inside, but shots can travel through openings in both directions. The glowing gate still leads to Frostspire.

The sun casts shadows through a single 1536 px shadow map refreshed at most 24 times per second in VR. The portal and weapon use two unshadowed point lights. In VR, a soft light downrange replaces the desktop muzzle burst and the projectile fades in away from the headset. The wall and column halos use one instanced draw instead of a full-screen bloom pass.

## Havok physics

Shoot the turquoise vases during the countdown or in combat. A high or off-center hit makes them spin. Enemy fireballs can also knock them aside. Walk into a vase or push it with the pistol barrel or grip. Contact moves the vase without counting toward the four hits needed to break it. All six reset when you restart a run.

The Meta IWSDK PhysicsSystem runs Havok in a dedicated worker at 60 Hz with interpolation. The existing Three.js loop updates a small Elics world. The physics-only import in physics.js uses the file layout of the pinned @iwsdk/core 1.2.0 package. Check that path and run the worker tests when upgrading. The production build includes the worker and the WebAssembly binary.

Havok simulates six dynamic convex hulls against simple static boxes for the floor, walls, portal and columns, and a kinematic capsule that follows the player. The existing movement, jump, enemy steering and swept projectile tests remain in game code.

Four amber diamonds on each face show the hits remaining. Each projectile extinguishes a diamond on both faces. The fourth hit shatters the vase. Both player bolts and enemy fireballs count. The gold shockwave reaches enemies, dark wall panels and other vases within 10 meters. It can topple nearby vases without extinguishing their diamonds. The push weakens with distance. A vase blast damages each nearby panel by the equivalent of up to five shots, decreasing with distance. It can finish breaking a weakened wall. Monsters take 2 HP of damage closer than 5.5 meters and 1 HP from 5.5 to just under 10 meters. The HUD briefly shows how many enemies were hit. You take up to 30 HP of damage within one meter, dropping to zero at three meters. Each burst uses 15 Havok box bodies and three instanced draws. Pieces fade out by 2.6 seconds. If more than three bursts overlap, the game recycles the oldest to cap the simulation at 45 active shards.

## Develop

Pushing to `main` triggers the [Pages workflow](https://github.com/ylesnevski/riftburn/actions/workflows/pages.yml). It runs `npm ci` and `npm run build:pages` and publishes only `dist-pages/`. Relative URLs keep the models, fonts, worker and Havok WebAssembly binary under the repository path. Wait for the deploy job to finish before refreshing the headset.

Run `npm ci` after cloning or when the lockfile changes.

- `npm run dev` starts Vite with live updates.
- `npm run build` refreshes dist after changes. Both launchers use dist.
- `npm test` checks the built game, controls and rounds in headless Chrome. It exercises player and enemy shots against the real worker, including landing and reset. It refreshes menu.png, shooting.png and arena.png.
- `npm run quest` runs the headset preview.

The six source files in art were generated with Blender 5.3. To regenerate, run `blender -b --factory-startup --python-exit-code 1 -P art/build.py` from the project folder. This replaces the .blend files, assets/*.glb and cover.json. Preserve manual edits before regenerating. To use manual edits directly, export glTF Binary with +Y up to the corresponding GLB and rebuild. The pistol points along Blender +Y. Enemy faces point toward -Y. Keep cover.json in sync with column centers in Three.js X/Z coordinates.

## Surface maps

Run `blender -b --factory-startup --python-exit-code 1 -P art/skipper.py` with Blender 5.3 to rebuild `art/Skipper.blend` and `assets/Skipper.glb`. Back up manual edits first. The model faces Blender +Y. Preserve the active Enamel color layer, the FrontLeft, FrontRight, RearLeft and RearRight pivots, and their matching Tire and Fender children. Each pivot’s height sets the rolling radius. Keep the Yoke origin at the base of the steering column so it can lower when boarding. The script combines the fixed chassis parts only for export.

Run `blender -b --factory-startup --python-exit-code 1 -P art/corona.py` in Blender 5.3 to rebuild `art/Corona.blend` and `assets/Corona.glb`. The gun uses Skipper coordinates. Keep CoronaClamp, CoronaYaw, CoronaBarrel and CoronaMuzzle in parent-to-child order so aiming and shot origin follow the model.

Both scripts regenerate the 256 px Skipper enamel, alloy and brass color and normal maps in `art/textures`. Skipper also regenerates the rubber and leather maps. Back up painted maps first. Use Material Preview in Blender to see the textures over the Enamel vertex colors. The lower half of the rubber map follows each chevron tread and the upper half covers the sidewalls. Rebuild both GLBs after changing a shared finish.

Run `blender -b --factory-startup --python-exit-code 1 -P art/vesper.py` to regenerate the standing model in `art/Vesper.blend` and `art/Vesper.glb`. Both poses share the same source. Rebuild Skipper after changing Vesper to update the seated model in the game. Keep VesperCPU parented to Driver and Saddle separate so the backrest can retract. Driver and VesperCPU are hidden in the parked Blender scene. Select them in the Outliner and unhide them to inspect the seated pose.

The Blender build calls art/surfaces.py for the arena, pickups and pistol. Back up hand-painted changes before running it. Color maps use sRGB. Normal maps use tangent space, OpenGL +Y and Non-Color sampling.

The Ossuary uses the Kiln asset slot. Run `blender -b --factory-startup --python-exit-code 1 -P art/ossuary.py` to rebuild the arena, its 512 px maps and assets/cover.json. Keep vertex colors enabled on export for the baked crevice shading. The single-sided floor and brass inlays share a separate mesh. The cloud and eclipse shader lives in game.js.

Run `blender -b --factory-startup --python-exit-code 1 -P art/grenades.py` to rebuild art/Grenades.blend and assets/Grenades.glb. The Blender file displays the three designs side by side. The game export includes only Reliquary, centered at the origin with Blender +Y forward and uses 128 px maps. Back up any manual edits first.

Run `blender -b --factory-startup --python-exit-code 1 -P art/breacher.py` to rebuild art/Breacher.blend and assets/Breacher.glb using the materials in art/Volt.blend. This also regenerates the Breacher leather, cuff and skin maps in art/textures. Back up manual edits first. Preserve active vertex colors for the shadows between the fingers. Keep Drum and Barrel pivots, Charge0 through Charge5, Pod0 through Pod5, Support and TriggerHand for breacher.js.

Marrow occupies the Volt slot. Run `blender -b --factory-startup --python-exit-code 1 -P art/marrow.py` to rebuild only art/Volt.blend, assets/Volt.glb, the four pairs of 512 px material maps and the 256 px crystal emission map. Preserve the local pivots and node names used by marrow.js. Cell0 through Cell5 rotate with Rotor. Pip0 through Pip5 repeat their charge on the back of the pistol. Each star holds two rounds. The first shot dims it and the second empties it. On desktop and mobile, the pistol lifts and rolls to expose the spinning cylinder during the 0.9-second reload. The six lights fill as you reload and turn back off if the headset reload is interrupted. The glTF stores the rest pose. The game drives the animation from the magazine and shot timers.

Predator occupies the Imp slot and Bloom occupies the Warden slot. Run `blender -b --factory-startup --python-exit-code 1 -P art/predators.py` to rebuild only these two Blender files, their GLBs and their 1024 px color, normal and emission maps. Keep art/concepts/shear.png and art/concepts/bloom.png at their original dimensions because the mesh sections and UVs use pixel coordinates from the front views. The older Demon maps are unused. Bloom's UpperL, UpperR, LowerL and LowerR meshes rotate around their local origins in game.js. Preserve these names and pivots when editing.

Run `blender -b --factory-startup --python-exit-code 1 -P art/pickups.py` to rebuild only the Ossuary vase and health shrine in the Vase and Aid slots. The two props share the Relic material family. Keep the four paired Seal0 through Seal3 material names for the hit indicators. The shard profiles in vase-shards.js follow the turned body of the urn.

To change an individual map, edit its PNG, reload the image in Blender and export the corresponding GLB with UVs, normals, tangents and materials enabled. Run the production build again. All game textures are embedded in the GLBs.

Headset performance, tracking and comfort still need on-device verification.
