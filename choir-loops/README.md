# Choir Loops

Percussion loops that the church band and choir play along to, in the browser (phone, tablet or laptop). Bells, shakers, claps, congas, bongos and
hand drums only. **No drum kit (kick, snare, hi-hat, cymbals) and no instruments that play a tune, because the church has its own drummer and band.**
Keep it that way when adding loops.

- **Tap a loop and it plays** at its own natural speed: praise and worship loops in 4/4 and 12/8.
- **Speed** from 40 to 180 beats per minute. Each loop is re-made at the new speed, so it stays clean.
- **Add a sound** on top (shaker, claps, tambourine, bell, hand drums, bongos, cowbell, click), with a level for each.
- **My loops**: save a loop with its speed and added sounds. Saved in this browser only.

No accounts, no uploads, no tracking.

## Sounds and licences

Everything in `public/sounds/` is public domain (CC0) and listed in `src/credits.ts`, which the app shows under "Credits". Anything added must allow
free use and be added there too.

- `percussion.flac`: every hit, from the Versilian Community Sample Library, several takes and strengths of each. `src/kit.ts` says where each one sits.

`src/matched.ts` holds the grooves matched to the loops Prince uses as a guide: each step's kind of sound, pitch, strength and timing were measured
and are played on our own recorded percussion. The other rhythms are in `src/theory.ts`. The guide recordings belong to someone else, so none of their
audio is in the app or this repository. When adding a loop, measure how close it is to its guide before calling it done: rhythm alone is not enough,
the pitch and dryness of the sounds matter just as much.

## Run it

```
npm install
npm run dev
npm test
npm run typecheck
npm run build     # static site in dist/
```
