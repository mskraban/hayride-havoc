# Hayride Havoc

**Barnyard kart racing in the browser. Pies fly. Cushions honk.**

A fast 3D kart racer with real-time shadows, six themed tracks, drifting, jumps, shortcuts and silly power-ups. Race seven computer rivals, or up to seven friends online with a room code. Runs on desktop and phones, no install.

### ▶ [Play it now: hayride-havoc.vercel.app](https://hayride-havoc.vercel.app)

![Hayride Havoc title screen](docs/screenshots/menu.jpg)

## Tracks

| | |
|---|---|
| ![Turnip Valley](docs/screenshots/turnip-valley.jpg) **Turnip Valley**: up and over Windmill Hill, through a tunnel, past a steam train and a tractor, and through the barn shortcut. | ![Frostbite Peaks](docs/screenshots/frostbite-peaks.jpg) **Frostbite Peaks**: a 30 m climb through pine forest under a ski lift and a gondola, snow sheds, a crevasse jump and an ice cave. |
| ![Coconut Cove](docs/screenshots/coconut-cove.jpg) **Coconut Cove**: jungle S-bends, a cliff road over the sea, a rock arch, jet-skis and a seaplane, and the old pier shortcut. | ![Pharaoh's Folly](docs/screenshots/pharaohs-folly.jpg) **Pharaoh's Folly**: dune whoops, obelisks and pyramids, a camel caravan, two Nile canal jumps and a temple passage shortcut. |
| ![Gatorbelly Bayou](docs/screenshots/gatorbelly-bayou.jpg) **Gatorbelly Bayou**: mossy cypress tunnels, an old water mill, a paddle steamer, gators in the water and a boardwalk shortcut. | ![Rush Hour Heights](docs/screenshots/rush-hour-heights.jpg) **Rush Hour Heights**: square city corners between skyscrapers, Hill Street, an elevated train, a drawbridge jump and a car park shortcut. |
| ![Online lobby](docs/screenshots/online-lobby.jpg) **Race online**: share a 5-letter room code, pick your racers, the host picks the track. | |

## Features

- **Eight racers:** Pip the Pig, Gruff the Goat, Moolah the Cow, Fleece the Sheep, Ribbit the Frog, Bandit the Raccoon, Prickles the Hedgehog and Digby the Mole, each with their own top speed, acceleration, handling and weight.
- **Fast arcade racing:** hills that slow you on the way up and fling you on the way down, crests you can fly off, tight hairpins marked with arrow boards, and computer racers that don't wait for you.
- **Driving with depth:** drift for three levels of mini-turbo (blue, orange, purple sparks), a rocket start on the countdown, tricks in the air for a landing boost, boost pads, and a fall-and-respawn if you miss a jump.
- **Four power-ups** from the rainbow `?` boxes, with better ones for racers at the back:
  - **Cream Pie**: thrown forward, follows the road and homes in. Hold brake to lob it backwards.
  - **Whoopee Cushion**: dropped behind. Drive over it and you're launched with a rude noise.
  - **Hot Pepper**: a big speed boost that also blasts through grass.
  - **Bubble Gum**: a shield that pops instead of you.
- **Online multiplayer:** up to 8 players. The host sees everyone who joins and can add 0 to 6 bots to fill the grid.
- **Plays anywhere:** keyboard, gamepad or touch, with phone layouts for portrait and landscape.
- **Polish:** a minimap, a wrong-way warning, best laps saved in your browser, race tips for new players, a tooltip on every button, and music and sound made live with Web Audio (no audio files).

## Controls

| | Keyboard | Gamepad | Touch |
|---|---|---|---|
| Steer | ← → / A D | Left stick, D-pad | ◀ ▶ |
| Gas | ↑ / W | A, RT | Automatic (can be turned off) |
| Brake / reverse | ↓ / S | B, LT | Brake |
| Drift, hop, trick | Space, Shift | RB, X | Drift |
| Use item | E, X, Ctrl | LB, Y | Item |
| Pause | Esc, P | Start | ❚❚ |

## Race your friends online

1. Press **Race online**, then **Create room**. You get a code like `D9YWE`.
2. Send the code to your friends. They press **Race online**, type it in and press **Join**.
3. The lobby lists everyone who joined. Everyone picks a racer. The host picks the track, laps, how many bots and how good they are, then presses **Start race** (it unlocks once at least one friend has joined).

Players connect directly to each other over WebRTC, using [PeerJS](https://peerjs.com). The free PeerJS service only introduces players to each other; the race data then goes straight between browsers. Some strict work or school networks block this kind of connection.

<details>
<summary>How the netcode works</summary>

- **The host's browser runs the real race.** Guests send their controls every step (60 a second), tagged with a step number. The host uses one command per guest per step and sends the whole race state 20 times a second (about 7 KB as JSON for 8 karts).
- **Guests predict their own kart.** A guest keeps running the race between updates with its own controls, so steering reacts at once. When a host update arrives, the guest takes the host's race and replays the controls the host hasn't used yet. The view hides the small correction by gliding karts to their new positions (`View.correct`).
- If a guest leaves mid-race, a computer driver takes over their kart. If the host leaves, guests go back to the menu with a message.
- Online, the pause menu doesn't stop the race, and Restart is hidden.

The code is in `src/net.js` and the online section of `src/main.js`.
</details>

## Run it yourself

No build step and no install: plain JavaScript modules, with pinned copies of Three.js and PeerJS in `vendor/`.

```
node serve.mjs
```

Then open http://localhost:5178. Any static file server works; the page just needs to be served over http, not opened as a file.

Handy test links:

- `?race=farm` (or `snow`, `beach`, `egypt`, `swamp`, `city`) jumps straight into a race
- `?race=city&char=bandit` picks the racer too
- `?autopilot` lets the computer drive your kart
- `?warp=12` fast-forwards the race 12 seconds, `?shot` turns off tips (both used for screenshots)

### Tests

```
node tests/sim-test.mjs
```

Runs a full 8-kart computer race on every track at two difficulties and checks that everyone finishes, the road never crosses itself, shortcuts fork and merge smoothly, few karts fall into pits, the state survives a JSON round trip, and the same inputs always give the same race.

### Settings

Master, music and effects volume, interface size (S to XL), graphics quality (Auto, Low, Medium, High), touch buttons, auto-accelerate, camera shake, race tips and a frame-rate counter, all saved in the browser. Auto quality starts on Medium for touch devices and High otherwise, and steps down by itself if the frame rate stays below about 38 fps.

## Project layout

```
index.html          page, screens and HUD markup
css/style.css       all styling, phone layouts for portrait and landscape
src/main.js         screens, main loop, HUD, tips, results, online lobby
src/net.js          online rooms: host, join, room codes (PeerJS)
src/sim/            the race simulation (no graphics, no DOM, runs in Node)
  race.js           karts, physics, items, laps, positions
  ai.js             computer drivers
  track.js          track queries: where am I, ground height, pits, ice
  path.js           spline maths for the road centre line
  tracks.js         the five track layouts
  characters.js     the eight racers
  rng.js            seeded random numbers
src/render/         Three.js drawing
  view.js           karts, camera, effects, smoothing
  world.js          terrain, roads, ramps, scenery per theme
  models.js         karts, critter drivers, items
  fx.js             particles
  toon.js           shared materials, detail textures and helpers
src/audio.js        sound effects, engine and music
src/input.js        keyboard, gamepad, touch
src/storage.js      settings and best times
src/ui.js           item icons, tooltips, time formatting
tests/sim-test.mjs  headless checks of every track
vendor/             Three.js 0.176.0 and PeerJS 1.5.5 (both MIT)
docs/screenshots/   the pictures in this README
```

The simulation runs on a fixed 1/60 s step with seeded random numbers, and the whole race state is plain JSON. That is what makes the online play simple: the host just sends the race, and guests can run the same code to predict ahead.

## Credits

Code, characters, tracks, music and sounds made for this project. [Three.js](https://threejs.org) by the Three.js authors, MIT licence (`vendor/LICENSE`). [PeerJS](https://peerjs.com) by Michelle Bu, Eric Zhang and contributors, MIT licence (`vendor/PEERJS-LICENSE`). Fonts: Russo One and Titillium Web from Google Fonts. Hosted on Vercel, with Vercel Web Analytics (cookieless page views).
