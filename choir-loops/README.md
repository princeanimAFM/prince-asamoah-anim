# Choir Loops

Percussion loops that keep a live band and choir in time, in the browser (phone, tablet or laptop). Drums, bells, claps and shakers only:
**no piano, bass, guitar or other instruments, because the church's own band plays those on top.** Keep it that way when adding loops.

- **Tap a loop and it plays** at its own natural speed: praise, worship and drum kit grooves in 4/4, 12/8 and 3/4.
- **Speed** from 40 to 180 beats per minute. Each loop is re-made at the new speed, so it stays clean.
- **Add a sound** on top (shaker, claps, tambourine, congas, cowbell, big drum, click), with a level for each.
- **My loops**: save a loop with its speed and added sounds. Saved in this browser only.

Praise loop, Nigeria Ariaria praise, Woro praise and the 4/4 worship groove were transcribed by measuring Prince's recordings (rhythm only,
no audio is copied). The other grooves are new, in the same style. All sounds are made by the app (`src/render.ts`); the rhythms are in `src/theory.ts`.
No accounts, no uploads, no tracking. Original recordings can also be played on Prince's computer only, see `public/loops/README.md`.

## Run it

```
npm install
npm run dev
npm test
npm run typecheck
npm run build     # static site in dist/ (recordings are left out)
```
