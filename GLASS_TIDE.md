# The Glass Tide

**Explorer · Expedition 01 · Mission design · 8–12 minutes on a first visit**

Every evening, hundreds of luminous animals drift inland against the wind. Where are they going? Take one photograph that proves the connection between the animals and the crystals. Follow the evidence underground and bring it home.

![The expedition loop around a Martian salt flat, with the lander in the south and the quarry in the northeast](art/concepts/explorer-map.png)

## Color as a field clue

Keep most of the valley in iron red, buff sand and dusty ochre. Follow the turquoise brine to find violet colonies and the blue-green prisms. Cobalt and green streaks border the amber deposits. The Eye and its drones share a red core. Pair each color with a shape or pulse so the clues survive glare or limited color vision.

## Plan the drive

Start with a 480 × 360 m valley. At Skipper’s current top speed of 8 m/s, a 1 km lap takes just over two minutes without stops. Leave most of the play time for looking around, picking a route and doing fieldwork. North is up on the map. Numbers identify landmarks, not mandatory checkpoints.

| Landmark | What the player sees and does | Choice |
| --- | --- | --- |
| 01 · Lander | A white hull and blinking mast mark home. A short ramp teaches the jump over a dry ditch. | Follow the drifting animals west or scout the eastern rim first. |
| 02 · Wind Arch | The arch frames a distant crystal. A sheltered shelf gives a steady camera position. | Time a dash over the exposed ridge or take the longer tunnel below it. |
| 03 · Prism Grove | Native floaters pulse in time with a crystal. A close approach reveals filaments reaching into the brine. | Get the required shot here or from the arch. Record a close-up for an optional field note. |
| 04 · Amber Cut | Three bright seams lie on different quarry terraces. Only one pulses in the same pattern as the animal. | Climb the outer switchback or jump a collapsed section. Both reach the sample. |
| 05 · The Eye | A black ribbed structure sits silent until the sample is lifted. The shortest road home runs right past it. | Fight through the east road, jump across the brine channels or retrace the sheltered western route. |

Keep the lander mast, tallest prism and Eye visible above ordinary cover. Give the main roads 10–14 m of width. Widen the quarry shelves for turning. Build the causeway shortcut as two playable jumps with broad landing pads. The smaller stones in the illustration are scenery. Keep a continuous wheel-only route around the salt flat.

## One expedition

![Camera framing a floater, a sampling drill in the quarry and the flight back to the lander](art/concepts/explorer-mission.png)

1. **Start at the lander.** Launch Explorer directly from the game chooser. Vesper starts seated in Skipper beside the lander. A field card shows the first photographic assignment.
2. **Photograph a resonance.** The field card asks for “A floater with its bell lit against a living prism.” In survey mode, frame the whole bell against the blue-green crystal during its two-second glow. Allow any viewpoint. Test visible geometry, projected overlap and the pulse state. Show a checkmark when ready and specific hints such as “Move left to line up the prism” or “Wait for the glow.” A nearby floater repeats the pass every 12 seconds. Keep the actual picture in the journal and allow retakes.
3. **Read the clue.** The photo reveals three bright bands inside the bell. The journal plays their short–short–long rhythm and sketches the same pattern on a quarry seam. If the player visited the quarry first, mark the seams they already surveyed. Let them compare the pattern visually or by sound.
4. **Take a core.** Park within 3 m of a vein and tap the sampling prompt. A wrong vein yields a mineral note and a comparison with the target. At the matching seam, the drill needs four seconds. Moving retracts it and saves partial progress. The arm is a proposed attachment. Vesper stays seated throughout. Store the core and checkpoint on the safe quarry shelf.
5. **Make the discovery.** The core contains a transmitter. Its first pulse lights the Eye across the salt flat. The floaters flee into the grove. Give the player six seconds to see the invasion and pick a way home before the first shot. The animals remain harmless.
6. **Bring the evidence home.** The Eye launches two Wraiths. One telegraphs a straight strafing run while the other circles. A Burrower blocks the east road with a low sweeping shockwave. Jump it, dodge behind rock or shoot its exposed core. Corona can intercept incoming fire. No reinforcements or kill quota. Reaching the lander with the photo and core ends the chase. Show the player’s photo, core cross-section and optional discoveries in the lander journal.

## Make each danger readable

| Danger | Warning | Response and recovery |
| --- | --- | --- |
| Crosswind | Violet fronds bend and sand streams sideways two seconds before a gust. | Steer into it or shelter behind stone. A gust moves a stationary rover at most one rover width. Never force headset rotation. |
| Rockfall | Pebbles bounce, a crack sounds and a moving shadow crosses the shelf. | Back into a marked recess or wait out the fall. Give at least eight clear seconds between falls for drilling. |
| Broken causeway | Paired posts mark takeoff. A broad striped shelf marks landing. | Start with 4–5 m gaps and about one second of airtime at speed. A miss returns Skipper to the last safe bank with evidence intact. |
| Wraith attack | A thin red line sweeps the ground, then locks before firing. | Change course after lock, use a pillar or fire back. Limit attacks to one active strafe at a time. |

Keep the opening free of hostile fire. On the escape, stop the quarry rockfalls and leave the sheltered route open. If the rover is destroyed, restart from the latest discovery with enough health to try a different path. Never make the player repeat a good photograph.

## Controls to prototype

Keep driving, aiming and view switching familiar. Vesper can exit Skipper and survey on foot. Preserve the [current boarding and weapon controls](README.md#explorer) when adding the proposed survey tools. Reserve a separate action for rover jumps on touch and Quest so jumping cannot dismount the pilot. At the lander, use the survey interaction to return.

| Action | Desktop | Touch | Quest |
| --- | --- | --- | --- |
| Jump | Space | Jump | A or X |
| Toggle survey view | F | Camera | Press gun-hand stick |
| Shutter in survey view, Corona in drive view | Left click | Shutter or Fire | Trigger |
| Drill or return while parked at a prompt | F | Context button | Press gun-hand stick |

Show the active tool on the reticle. At a parked prompt, give the interaction priority only in drive view. Keep the Quest viewfinder on a world-space display and test the stick press with one controller. Use a single tap for sampling so steering can always cancel it.

## Build and playtest

1. **Drive the terrain first.** Block out the loop, three return routes, sightlines and recovery points. Verify that every required destination is reachable without jumping. Try a full lap in cockpit and chase views.
2. **Test curiosity.** Add the glow cycle, shutter, journal and matching seam. Watch whether a new player can explain why they chose that seam. If they only follow a marker, strengthen the visual clue.
3. **Add pressure.** Introduce wind and falling rock separately, then the Eye and pursuit. Complete one run without firing and one using Corona. Verify that an early quarry visit, a missed jump and a failed escape all preserve discoveries correctly.
4. **Tune for replay.** After the first successful return, offer a field assignment to photograph the open Eye during a strafe or document the grove up close. Let players revisit the peaceful valley to fill the journal. Future planets can reuse the camera, drill and journal with a different ecological mystery.
