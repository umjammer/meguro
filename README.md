# Meguro River Drone Race

<a href="https://youtu.be/qiarZtDiC1o?si=Vap3bZhM6N_d4YRy"><img alt="thumbnail" src="meguro-river-drone-race-thumbnail.jpg" width="320" /></a> ← click to open PV on  YouTube

A time-attack drone race down the real Meguro River in Tokyo, from Ikejiri-Ohashi to the bay, in cherry blossom season.

## Run

```sh
npm install
npm run dev        # then open http://localhost:5199
```

Use Chrome. `npm run build` followed by `npm run preview` serves an optimised build.

Connect a DualShock 4 by USB or Bluetooth and press any button.

| | DualShock 4 | Keyboard |
|---|---|---|
| Throttle / brake | R2 / L2 | W / S |
| Steer | Left stick ← → | A D or ← → |
| Climb and dive | Left stick ↑ ↓ | ↑ ↓ |
| Sidestep | Right stick ← → | Q E |
| Boost | ✕ or R1 | Space |
| Camera | △ | C |
| Back to checkpoint | ○ | Backspace |
| Restart / pause | Share / Options | T / Esc |
| Music volume | D-pad ↑ ↓ | − = |
| Mute | | M |

## Rules

- Pick a direction on the title screen: down to the sea, or upstream from the bay to Ikejiri-Ohashi, where a net across the river catches you.
- Fly through all 42 gates. The last one is the finish, out on the bay or at the net. A missed ring adds 2 seconds.
- Some bridges have two rings. The blue one underneath refills most boost, the gold one above is safer.
- Flying under any road or foot bridge gives a little boost.
- Your best run in each direction is saved in the browser and returns as a ghost.

## What is real

| Element | Source |
|---|---|
| River line, bridges, rail lines, cherry rows | OpenStreetMap |
| Buildings, with photo textures where published | Project PLATEAU 2025, LOD2 |
| Underside height of eight Shinagawa bridges | Project PLATEAU bridge models |
| Ground height and aerial photos | GSI Japan (DEM5A, seamlessphoto) |

What is estimated: bridge heights elsewhere (from bank height), channel width on the first 1.7 km (no mapped outline), water level (set to low tide), trees outside mapped rows, windows on buildings without photo textures, and some romanised bridge names in `tools/bridge-names.json`.

## Rebuild the course data

`npm run data` downloads the sources to `data/raw` (about 350 MB, not committed) and writes `public/world`.

## Checks

All of these are silent.

```sh
node tools/sim.mjs            # flies the course both ways with the real physics
node tools/scan.mjs           # looks for buildings intruding into the channel
node tools/check-music.mjs    # analyses the soundtrack samples
node tools/e2e.mjs ui         # menus, controller, volume (needs npm run dev)
node tools/e2e.mjs race       # full race in Chrome
node tools/e2e.mjs reverse    # full upstream race into the net
node tools/net.mjs            # upstream finish: impact and hang in the net (needs npm run dev)
node tools/crash.mjs          # crash break-up, both cameras (needs npm run dev)
```

## Credits

Buildings: Project PLATEAU, MLIT Japan (CC BY 4.0). Aerial photos and elevation: Geospatial Information Authority of Japan. Map data © OpenStreetMap contributors (ODbL). Sky and materials: Poly Haven (CC0). Music is original and synthesised by `src/music.js`.

## TODO

- acrobatic: need to loop the bridge
