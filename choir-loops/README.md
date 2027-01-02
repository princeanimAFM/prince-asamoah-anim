# Choir Loops

Percussion loops that the church band and choir play along to, in the browser (phone, tablet or laptop). Bells, shakers, claps, congas, bongos and
hand drums only. **No drum kit (kick, snare, hi-hat, cymbals) and no instruments that play a tune, because the church has its own drummer and band.**
Keep it that way when adding loops.

- **Tap a loop and it plays** at its own natural speed: praise and worship loops in 4/4 and 12/8.
- **Speed** from 40 to 180 beats per minute, also shown as playback speed (1.00× is the original). Each loop is re-made at the new speed, so it stays clean.
- **Add a sound** on top (shaker, claps, tambourine, bell, hand drums, bongos, cowbell, click), with a level for each.
- **Add my own loop**: choose a recording (mp3, m4a, wav). The app finds the speed, the feel and where it repeats, cuts it so it goes round without a
  trip, and plays the actual recording, slower or faster. From a very long mp3 ("1 hour loop") it
  only reads a piece near the start. Every guess can be corrected on the screen. Kept in this browser only (IndexedDB).
- **Make a loop on the pads**: 16 recorded percussion sounds and four pads for your own. Taps are recorded in time with a click while the loop goes round;
  each sound can be turned down, switched off or deleted, and timing can be left as played, tidied a little or made exact. Saved with the other own loops, can
  be edited later, and is played again (not stretched) at other speeds. "Fix the delay" measures how late the device is.
- **Plays with the screen off**: `src/awake.ts` on the web page, `PlayService` in the Android app.
- **Saved mixes**: save a loop with its speed and added sounds. Saved in this browser only.

No accounts, no tracking, and nothing is uploaded: recordings people add never leave their device. They are responsible for having permission to use them.

The pads: `src/pattern.ts` (timing, no audio), `src/sounds.ts` (playing the hits), `src/pads.ts` (the screen).

How it works: `src/own.ts` (finding the repeat and cutting), `src/ownstore.ts` (storage), `src/addloop.ts` (the screen), `src/stretch.ts` (`stretchDrums`, which
changes the speed without touching the hits). At its own speed a loop plays exactly as recorded.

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

## Android app

`android/` wraps the built web app in an APK. It has no internet permission, keeps the screen on while a loop plays, carries on when the phone locks, and can be
paused and started again from the lock screen or a headset button (`PlayService`).

```
npm run build
cd android
CHOIR_KEYSTORE=/path/choir-loops.jks CHOIR_KEYSTORE_PASSWORD=... gradle assembleRelease    # needs the Android SDK (ANDROID_HOME)
```

- **Keep the signing key safe and out of this repository.** An update signed with a different key won't install over the old app, and removing the old app
  deletes the loops people added.
- Raise `versionCode` in `app/build.gradle` for every new APK.
- `CHOIR_PACKED=/folder` puts someone's own recordings inside a private APK (`/folder/packed/index.json`: `[{"file":"a.mp3","name":"A"}]`). Those belong to
  other people: never commit them, and never share or publish such an APK without permission.
