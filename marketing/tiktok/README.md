# RMR Dev Works TikTok videos

Short vertical videos (about 40 seconds, 1080×1920). Each one shows a common business problem and a
demo app that fixes it. The demo apps are for made-up businesses with sample data, marked DEMO.

## Rules
- Brand and contact rules are in the repo's `CLAUDE.md` (RMR Dev Works brand): blue blocks logo, Baloo 2
  and Nunito, no country or nationality. Customers contact Prince by TikTok messages or email only, so
  never show WhatsApp or a phone number. Demo apps send "messages" or "texts".
- Never use real clients, AFM HUB, Church Care or real people in the videos.
- Hooks are broad, from video 3 on: open with the result ("This one link ends order chaos for food
  businesses") rather than a narrow question ("Run a shipping business?"), so more people stop scrolling.
- Demo app screens follow the polished style of video 3 (`videos/03-church`), modelled on the AFM HUB's
  design: a big welcome banner, Newsreader serif headings, white rounded cards and tiles with thin line icons,
  a warm off-white background, one strong colour plus a gold-style accent, and a bottom tab bar. Pick colours
  that suit each made-up business, never AFM's green and gold, name, logo or photos.
- Don't say "small business" or "small businesses" in videos, on screen or in the voice-over. Say "your business",
  "businesses" or name the type (food sellers, churches).
- Prince doesn't appear on camera: use the AI voice-over or captions and music, never a face-to-camera script.

## Making a video
One-time setup (Python venv with the free Kokoro voice and its model files, ~350 MB):

```
tools/setup.sh
```

Then for a video folder `videos/<nn-name>/`:

```
tools/make.sh videos/02-clothing rmr-video-2-clothing
```

This writes `videos/<name>/build/<output>.mp4` and `<output>-no-voice.mp4`. `build/` is not committed.

With someone's own voice-over (read in one take, 2-second pauses between sections):

```
RECORDING=/path/to/voice.m4a tools/make.sh videos/05-church-full rmr-church-full
```

A video folder has:
- `segments.json`: the voice-over, one segment per scene: `id`, `text` (what's said) and `cap`
  (the on-screen caption; `<mark>` highlights words, empty for none).
- `stage.html`: the scenes and the demo app, drawn at 540×960 and scaled ×2. It must keep the helper
  functions `scene`, `caption`, `mark`, `tap` and the `#mk` corner marker that `record.mjs` uses.
- `scenes.mjs`: what happens on screen during each segment.
- `script.md`: the script with timings, the post caption and posting notes.
- Optional `prep.sh`: run by `make.sh` first, for anything the stage needs (e.g. a clip converted to WebM,
  since the recording browser can't play H.264). A segment with empty `text` is silent for its `dur`.

How it works: `tts.py` voices each segment. `record.mjs` plays the stage in Chromium in time with the
voice and records it. The recording runs slightly slow, so `sync.py` finds each segment's start from
a colour marker in the corner. `mux.py` then speeds the video back up, covers the marker and lays the
voice clips at those starts.

The voice is Kokoro (Apache-2.0 model, MIT `kokoro-onnx`), which allows commercial use. Default voice
`am_michael`; pass another as the third argument to `make.sh`.

## Short clips
Cut a 10 to 16 second clip from a finished video, with its own voice and caption, plus a 2-second RMR end card:

```
tools/clip.sh videos/<name>/build/<video>.mp4 <start> <end> <end-card-time> out.mp4
```

The segment start times are printed when a video is built (`make.sh`). Short clips get watched to the end more often, so post
them between the full videos.

## Video plan
- ✅ Shipping series part 1, how we think before we build (`videos/09-shipping-thinking`): about 2½ minutes; follow one box, the wall of problems, the root idea, seven ideas in a chain
- ✅ Shipping series part 2, putting it to work (`videos/10-shipping-putting-to-work`): about 2 minutes; map, notebook in, labels, phones and logins, training, side by side, tracking links, about a month
- Shipping series part 3: payment plans
- ✅ Café / coffee shop, full version (`videos/08-cafe-full`): about 2¼ minutes, polished style; order ahead, milk and extras, bar screen, busy mode, digital stamp card
- ✅ Barber / salon, full version (`videos/07-barber-full`): about 2 minutes, polished style; booking page, slots, reminders, no-shows
- ✅ Food business, full version (`videos/06-food-full`): about 2 minutes, polished style; replaces the short `04-food`
- ✅ Church app, full version (`videos/05-church-full`): about 2½ minutes, made for a person's own voice-over
0. ✅ Announcement for the personal account (`videos/00-announcement`)
1. ✅ Shipping / freight: chasing payments, "where's my parcel?" (`videos/01-shipping`)
2. ✅ Clothing brand / tailor (`videos/02-clothing`): re-posting every item; an online catalogue customers order from with their size
3. ✅ Church app (`videos/03-church`): a longer, about one-minute walkthrough of what a church app gives back each week
4. ✅ Restaurant / food vendor (`videos/04-food`): orders by voice note; menu link and neat orders, sold-out items hidden
5. ✅ Salon / barber (`videos/07-barber-full`): everyone arrives at once, no-shows; booking page with time slots and reminders
6. Landlord / rentals: forgetting who paid rent; tenant list, due dates, reminders, receipts
7. School / lesson teacher: fees owed, results sent one by one; a parents' page
8. Perfume / cosmetics: "how much?" for every item; catalogue with prices and an order button
9. Event planner: guest lists on paper; RSVP page with QR check-in
10. Car rental: who has which car, deposits; bookings calendar and agreements
11. Pharmacy / shop: running out of stock; stock list with low-stock alerts
12. Photographer: sending photos one by one; a private gallery link per client
13. Cleaning / delivery teams: not knowing who's where; job list and status updates

Every 4th post: "day in my life building an app". Post 3 a week, 7 to 9 pm.
