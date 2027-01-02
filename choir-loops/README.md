# Choir Loops

Percussion loops that the church band and choir play along to, in the browser (phone, tablet or laptop). Bells, shakers, claps, congas, bongos and
hand drums only. **No drum kit (kick, snare, hi-hat, cymbals) and no instruments that play a tune, because the church has its own drummer and band.**
Keep it that way when adding loops.

- **Tap a loop and it plays** at its own natural speed: praise and worship loops in 4/4, 12/8 and 3/4.
- **Speed** from 40 to 180 beats per minute. Our own loops are re-made at the new speed; recorded ones keep every hit intact (`stretchDrums`).
- **Add a sound** on top (shaker, claps, tambourine, bell, hand drums, bongos, cowbell, click), with a level for each.
- **My loops**: save a loop with its speed and added sounds. Saved in this browser only.

No accounts, no uploads, no tracking.

## Sounds and licences

Everything in `public/sounds/` is public domain (CC0) and listed in `src/credits.ts`, which the app shows under "Credits". Anything added must allow
free use and be added there too.

- `percussion.flac`: every hit, from the Versilian Community Sample Library, several takes and strengths of each. `src/kit.ts` says where each one sits.
- `african-drums.flac`, `percussion-126.flac`: loops from Freesound, cut to 8 bars.

The rhythms are in `src/theory.ts`: our own, built on traditional bell patterns. Prince's recordings belong to someone else and were only a guide to
rhythm and speed, so they are not in the app or this repository.

## Run it

```
npm install
npm run dev
npm test
npm run typecheck
npm run build     # static site in dist/
```
