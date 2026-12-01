# Church app carousel (Facebook multi-photo post)

Ten 1080×1350 slides (`slide-01.png` to `slide-10.png`) to post together so people swipe through:
cover, announcements, sermons and live, prayer requests, events, member care, serving rotas, first-timers,
this week, and a final "Built for your church" slide with the other features and the email.

Rebuild:
```
python3 build.py ../../../rmr-hub/src/app/fonts carousel.html   # in this folder
node shootslides.mjs carousel.html . 10
```
App screens are screenshots of the church demo app (`marketing/tiktok/videos/05-church-full/stage.html`) taken with
`shots2.mjs`, which swaps two sample names for neutral ones (no country hints) and fills the announcement box.
