# Choir Studio

A web app for a church choir: play backing stems together, loop sections, change tempo and key, and practise one voice part.
Runs in the browser (laptop, tablet or phone). No accounts, no server, no tracking.

## What it does (version 1)

- **Director (live) mode**: big transport, loop any section with one tap, service setlist, next song.
- **Practice mode**: pick Soprano / Alto / Tenor / Bass, then hear everything, "learn my part" (others quiet) or "sing my part" (it is muted).
- **Mixer**: volume, mute and solo for every stem, level meters, church-hall echo, count-in.
- **Loops**: tap a section, or set A and B at any point. Loops are sample-accurate. Save a loop as a named section for your own songs.
- **Tempo and key** for the built-in songs are re-made exactly (no quality loss). For your own recordings, tempo changes speed and pitch together.
- **Built-in songs** (out of copyright): Joyful, Joyful (Beethoven / van Dyke), Silent Night (Gruber / Mohr), and an original chord loop.
  Band and voice guides are made by a small synthesiser. **The tunes and guide harmonies are simple hand-entered arrangements: check them by ear.**
- **Add your own songs**: one recording, or several stems that line up (piano, backing vocals, each part). Stored in the browser (IndexedDB), never uploaded.

## Run it

```
npm install
npm run dev        # develop
npm test           # unit tests for the music logic
npm run typecheck
npm run build      # static site in dist/ (host anywhere: Vercel, GitHub Pages, a church web space)
```

## Limits and next steps

- Songs added by a member exist only on that member's device. Sharing a library across the choir needs a server and logins,
  which means storing members' personal data (UK GDPR): update the privacy notice and ask Prince before building it.
- Time-stretching uploaded audio without changing pitch, key change for uploaded audio, MIDI foot pedal, and recording a member's
  voice over the track are not in version 1.
- Only add music the church has the right to use (CCLI / PRS / MCPS licences).
