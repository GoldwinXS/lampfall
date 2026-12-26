# Lampfall

You're at the top of a closed mountain pass, it's snowing hard, and the slope above you has started to slide. Drive down before it catches you.

**Play it: https://goldwinxs.github.io/lampfall/** (phone or computer, nothing to install)

![The red sports car on a snowy bend](img/share.jpg)

## Two ways to play

- **To the village:** a drive with an end, on three roads: dusk storm, moonlit ice and dawn blizzard. Go off the road and you start again a short way back.
- **Into the storm:** a road with no end, new every run but always made to the same recipe, so distances can be compared. It starts dry under a clear sky and gets worse with every kilometre, with a few calm stretches to breathe in. One crash ends the run.

In both, the avalanche is behind you all the way. Drive well and you earn a lead. Dawdle and you lose it. You can see it in the mirror and on the map on the dashboard.

Read the snow. Some of it is trodden, some is fresh and deep, and some lies on only half the road. Ploughs work the pass both ways: behind one there is a lane of bare road, ahead of it a night's snow, and it soon builds up again.

Knocks leave their mark: a headlight can go out, the windscreen can crack, a side window can break and let the wind and snow in, and a bent wheel makes the car pull to one side. The car keeps going until you wreck it.

Now and then the storm goes further, with lightning and thunder. The bolt button on the pause screen turns the flashes into a slow, dim glow. It starts switched on if your device asks for less motion.

Pick a station wagon, a sports car or a pickup truck. The sports car is quickest on bare road, the pickup is best in deep snow, and the wagon is the easiest to keep on the road.

![The road from the driver's seat](img/seat.jpg)

## Controls

| | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Steer | ← → or A D | left stick | wheel, left thumb |
| Gas | ↑ or W | right trigger | Gas |
| Brake | ↓ or S | left trigger | Brake |
| Reverse | hold ↓ or S once stopped | hold left trigger once stopped | Reverse, shown when you're slow |
| Handbrake | Space | A | (P) |
| Inside or outside view | C | Y | camera |
| Back to the last marker | R | pause menu | pause menu |
| Pause | P or Esc | Start | pause |
| Sound on or off | M | | pause menu |
| Full screen | F | | pause menu |

If a browser won't allow full screen, the button says so and offers another way. If the view makes you queasy, tap **Shake** in the pause menu for a gentler one.

Best runs are kept in your own browser. The game sends nothing anywhere.

## Running it yourself

It's plain JavaScript and WebGL 2, with no libraries and no build step. Serve the folder with any web server and open it:

```
python3 -m http.server
```

## Changing it

GitHub Pages serves this folder as it is, so a push to the main branch updates the game within a few minutes. Before you push, run this, so that browsers don't mix old scripts with new ones:

```
node tools/stamp.js
```

| Where | What |
| --- | --- |
| `js/road.js`, `js/far.js` | the mountain and the two kinds of road |
| `js/car.js`, `js/cars.js` | the driving, and the numbers for each vehicle |
| `js/slide.js`, `js/haz.js` | the avalanche, and what lies on the road |
| `js/game.js`, `js/main.js` | the rules, controls and saving |
| `js/view.js`, `js/gfx.js`, `js/shaders.js` | camera, weather and drawing |
| `js/world.js`, `js/places.js`, `js/signs.js` | land, trees, village and road signs |
| `js/body.js`, `js/bodies.js`, `js/cabin.js` | the vehicles, outside and in |
| `js/bank.js`, `js/audio.js` | every sound, made in code |
| `js/ui.js` | signs, menus and the map |
| `js/shapes.js` | cabin models, made from `tools/cab.js` by `node tools/bake.js` |

## Credits

The fonts are [Barlow](https://github.com/jpt/barlow) and Barlow Semi Condensed, by the Barlow Project Authors, under the SIL Open Font License 1.1. The licence is in [`fonts/OFL.txt`](fonts/OFL.txt). Everything else, models, pictures and sounds included, was made for this game in code.
