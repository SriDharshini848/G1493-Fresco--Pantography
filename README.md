# G1493: Fresco Pantograph

A browser-based Renaissance fresco tracing puzzle made with HTML5 Canvas, CSS, and vanilla JavaScript. No build step, framework, or game engine is required.

## Run the game

Open `index.html` in a modern browser, or serve this folder with any static web server. For example, from this directory run `python -m http.server 8000` and visit `http://localhost:8000`.

The interface uses local system serif and sans-serif fonts and requires no network assets. All artwork and sound effects are drawn or synthesized by the game.

## Controls

- **WASD / arrow keys:** move the stylus while tracing
- **Mouse / touch:** begin at the green seal and drag along the gilded path
- **Pantograph slider, `+` / `-`:** align the instrument to the blueprint's transfer scale; focus the slider and use the arrow keys for fine adjustment
- **Space / Pause:** pause and resume
- **R / Restart phase:** restart the current movement immediately
- **Sound:** toggle synthesized sound effects and the quiet studio music

## The restoration

There are exactly **5 levels**, with **6 phases in each level** (30 playable phases total):

1. Beginner Fresco
2. Dual Target Challenge
3. Tide Current Trials
4. Master Fresco Challenge
5. Grand Master Fresco Finale

Trace the blueprint's gilded route on the dome after matching its scale. A movement starts its plaster timer on the first tracing attempt. Moving scaffold obstacles can break a run; tide currents drift the stylus and reverse during the later, stronger-current phases. Dual-target movements include two guided lanes. Score rewards combine completion, time remaining, and tracing accuracy. Finish a phase to unlock and advance through the restoration.

Unlocked levels, completed movements, and scores are saved in browser `localStorage` under `g1493-fresco-pantograph-v1`. Clearing this browser's site data clears that saved progress.

## Project files

- `index.html` — accessible page structure and game controls
- `style.css` — responsive Renaissance-inspired interface
- `game.js` — Canvas rendering, phase data, input, physics, scoring, audio, and persistence

## Compatibility

The game uses standard Canvas 2D, Pointer Events, Web Audio, and `localStorage`. Sound starts after the player interacts with the page, as required by browser autoplay policies.
