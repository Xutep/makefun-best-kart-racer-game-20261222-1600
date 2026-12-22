# Neon Harbor Kart GP

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Xutep/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Xutep/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original 8-kart racer around a neon harbour circuit, built for the
[make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
Pure static files under `game/` — no build step, no network requests, no
external assets. Open `game/index.html` in desktop Chrome, or run
`node serve.ts` and visit http://localhost:8080.

## The race

- **8 karts on a grid**, 3 laps of a harbour loop past container yards,
  lighthouse point, warehouse S-bends and the home quay.
- **Drift with intent**: hold Shift while steering to slide and charge a
  mini-turbo; release to fire it. The charge bar turns orange when ready.
- **Item boxes** (`?`) hand out comeback-weighted items: **Turbo** boost,
  **Bubble** shield (blocks one hit), **Oil** slick dropped behind you, and
  **Seeker Spark**, which homes to the kart ahead and spins it exactly once.
- **A dock shortcut**: a narrow plank pier cuts the S-bend, lined with boost
  pads and guarded item boxes — fast if you're brave, slow if you swim.
- Boost pads, checkpoint gates, wrong-way warning, live standings, minimap,
  lap timer with best lap, synthesized engine and effects (WebAudio, no files).

## Controls

| Action | Keys |
| --- | --- |
| Drive | W A S D or arrow keys |
| Drift | hold Shift while steering |
| Use item | Space |
| Pause / mute / restart | P / M / R |
| Start | Enter or click the button |

Touch works too: hold a side to steer, tap the item slot to fire.

## Layout

- `game/index.html` — page shell
- `game/src/track.js` — circuit spline, checkpoints, shortcut, scenery
- `game/src/karts.js` — kart physics, drift/boost/spin, AI drivers, ranking
- `game/src/items.js` — item boxes, the four items, hit resolution
- `game/src/render.js` — harbour, karts, HUD, minimap, overlays
- `game/src/audio.js` — generated engine and sound effects
- `game/src/main.js` — input, race loop, collisions, phases, staged scenes
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (`?shot=grid|race|items|finish`)

## License

MIT — see [LICENSE](LICENSE).
