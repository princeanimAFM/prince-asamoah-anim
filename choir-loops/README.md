# Choir Loops

A loop station for the choir, in the browser (laptop, tablet or phone). Layer piano, organ, pads, guitar, bass, drums and percussion
loops, speed them up or slow them down, change the key, and save your mixes. For rehearsal and worship.

- **240+ loops** in three feels: steady 4/4, gospel swing 12/8 and waltz 3/4. Search and filter by type.
- **Loops stay together**: every loop starts on the next bar, and keeps its place when you change speed or key.
- **Speed (40 to 160 bpm) and key** are re-made exactly, so there is no chipmunk sound.
- **Mixer**: on/off, volume, mute, solo and level bar for each layer, church-hall echo, count-in.
- **Starter mixes** and your own **saved mixes** (kept in this browser only).
- **Vocal warm-ups**: scales and arpeggios to go up a key each round.

All sounds are made by the app itself. No internet, no accounts, no uploads, no tracking, nothing personal stored.

## Recorded loops

Three recordings can be layered in too (Ariaria praise, Woro praise, a 4/4 worship loop). Their files live in `public/loops/` on Prince's computer
only and are not in this public repo until permission is confirmed (see `public/loops/README.md`). Speed changes keep their pitch (time-stretch);
key changes don't affect them. All three rhythms are also built in as patterns ("Nigeria Ariaria praise", "Woro praise", "4/4 worship groove"),
transcribed by measuring the recordings, so they work without the files and stay clean at any speed.

## Run it

```
npm install
npm run dev
npm test
npm run typecheck
npm run build     # static site in dist/ to host anywhere
```

## Notes

- The instruments are simple synthesised sounds, not recordings. Real recorded loops could be added later as audio files.
- Adding logins or a shared online library would store personal data (UK GDPR): update the privacy notice and ask first.
