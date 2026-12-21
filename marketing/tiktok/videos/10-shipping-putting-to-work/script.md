# Shipping series, part 2: putting it to work (RMR Dev Works)

Length: about 2 minutes 8 seconds, vertical 1080×1920. AI voice (Kokoro, `am_michael`).
Shows how a shipping business brings the app in without stopping for a day:
1. Map how they work today.
2. Bring the notebook in (customers, boxes on their way, balances owed).
3. A code on every box.
4. The phones they already have, with a login per person.
5. About an hour of training.
6. Two weeks side by side with the notebook, then tracking links for customers.

Payments don't change for customers, and RMR stays with them. About a month from start to fully running.
Same made-up "Bridgeway Shipping" demo as part 1, marked DEMO, with plain numbers and no currency.

## Build
```
python3 videos/10-shipping-putting-to-work/build_stage.py   # writes stage.html from part 1's stage
tools/make.sh videos/10-shipping-putting-to-work rmr-shipping-part2-putting-to-work
```

## Post caption (TikTok)
> Part 2: how a shipping business brings the app in, without stopping for a day 🚢
> Map how you work, bring the notebook in, label the boxes, use the phones you already have, run side by side for two weeks, then switch your customers to tracking links. About a month, start to finish.
> Part 3: payment plans to help your business get started.
> Want this for your business? Send me a message or email (in my bio)
> #shippingbusiness #cargo #freightforwarding #logistics #businessapp #appdeveloper #howwebuild

## Promises to keep
The video says training takes about an hour and setup takes about a month. Keep to these with real clients, or change the video.
Bringing a client's customer list into the app means RMR handles their customers' personal data: agree a short data-processing
agreement with each client (UK GDPR), and keep logins per person, as the video shows.
