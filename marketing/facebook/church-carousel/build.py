import sys
F = sys.argv[1]; OUT = sys.argv[2]
LOGO = '<svg viewBox="0 0 100 100" width="46" height="46"><rect x="31" y="8" width="38" height="38" rx="10" fill="#9DC0F7"/><rect x="10" y="52" width="38" height="38" rx="10" fill="#2B6CE0"/><rect x="52" y="52" width="38" height="38" rx="10" fill="#5A92EE"/></svg>'
GLOWS = ["#2b6ce0", "#3b7be8", "#2f64d4", "#4a86ec", "#2b6ce0", "#3570dc", "#2b6ce0", "#4a86ec", "#3b7be8", "#2b6ce0"]
css = f"""
@font-face{{font-family:'Baloo 2';src:url({F}/baloo-800.woff2);font-weight:800}}
@font-face{{font-family:Nunito;src:url({F}/nunito.woff2);font-weight:200 1000}}
*{{margin:0;padding:0;box-sizing:border-box}} body{{background:#111}}
.s{{width:1080px;height:1350px;position:relative;overflow:hidden;font-family:Nunito,sans-serif;color:#fff;margin-bottom:10px}}
.dots{{position:absolute;inset:0;background-image:radial-gradient(rgba(157,192,247,.13) 2px,transparent 2px);background-size:34px 34px}}
.hdr{{position:absolute;left:52px;right:52px;top:44px;display:flex;justify-content:space-between;align-items:center}}
.brand{{display:flex;align-items:center;gap:10px;font:800 27px 'Baloo 2'}} .brand span{{color:#9dc0f7}}
.num{{font:800 18px Nunito;letter-spacing:3px;color:#9fb3d9}}
.kick{{position:absolute;left:56px;top:150px;font:800 22px Nunito;letter-spacing:5px;color:#fde047}}
h2{{position:absolute;left:52px;right:52px;top:186px;font:800 92px/.95 'Baloo 2';letter-spacing:-1px}}
h2 em{{font-style:normal;color:#9dc0f7}}
.pts{{position:absolute;left:56px;top:470px;width:500px;display:flex;flex-direction:column;gap:40px}}
.pt{{display:grid;grid-template-columns:56px 1fr;gap:16px;align-items:start}}
.pt i{{width:56px;height:56px;border-radius:50%;background:linear-gradient(150deg,#5a92ee,#2b6ce0);display:grid;place-items:center;font:900 26px Nunito;font-style:normal;box-shadow:0 8px 18px rgba(0,0,0,.3)}}
.pt b{{display:block;font:800 35px/1.15 Nunito}} .pt span{{display:block;font:500 25px/1.35 Nunito;color:#c9daf8;margin-top:6px}}
.glow{{position:absolute;width:640px;height:640px;border-radius:50%;filter:blur(90px);opacity:.55}}
.ph{{position:absolute;border-radius:52px;background:#0b0f1a;padding:13px;box-shadow:0 40px 80px rgba(0,0,0,.55),0 0 0 2px rgba(157,192,247,.25)}}
.ph img{{width:100%;height:100%;border-radius:40px;display:block;object-fit:cover;object-position:top}}
.ftr{{position:absolute;left:56px;right:56px;bottom:46px;display:flex;justify-content:space-between;align-items:center}}
.pg{{display:flex;gap:8px}} .pg i{{width:10px;height:10px;border-radius:99px;background:rgba(157,192,247,.35)}} .pg i.on{{width:34px;background:#fde047}}
.sw{{font:800 22px Nunito;letter-spacing:2px;color:#fde047}}
.demo{{position:absolute;font:700 14px Nunito;color:#9fb3d9}}
.fg{{position:absolute;left:52px;right:52px;top:560px;display:grid;grid-template-columns:1fr 1fr;gap:14px}}
.fg div{{display:flex;align-items:center;gap:14px;background:rgba(255,255,255,.08);border:1.5px solid rgba(157,192,247,.25);border-radius:18px;padding:14px 16px;font:800 25px Nunito}}
.fg div i{{font-style:normal;font-size:30px}}
.cta{{position:absolute;left:52px;right:52px;top:1010px;background:#fff;border-radius:28px;padding:30px 34px;color:#1e2a44;box-shadow:0 18px 40px rgba(0,0,0,.35)}}
.cta b{{display:block;font:800 40px/1.1 'Baloo 2';color:#2b6ce0}} .cta p{{font:700 22px/1.4 Nunito;color:#4a5878;margin-top:6px}}
.cta .m{{margin-top:14px;font:800 32px Nunito;color:#1e2a44}}
"""
def bg(n): return f"background:radial-gradient(70% 50% at 80% 70%,{GLOWS[n]} 0%,rgba(43,108,224,0) 70%),linear-gradient(165deg,#1e3a78 0%,#1e2a44 52%,#121a2e 100%)"
def chrome(n, total=10, swipe=True):
    pg = "".join(f'<i class="{"on" if i == n else ""}"></i>' for i in range(total))
    return (f'<div class="dots"></div><div class="hdr"><div class="brand">{LOGO}<div>RMR <span>Dev Works</span></div></div><div class="num">{n+1:02d} / {total:02d}</div></div>'
            f'<div class="ftr"><div class="pg">{pg}</div><div class="sw">{"SWIPE →" if swipe else "SHARE WITH YOUR PASTOR 🙏"}</div></div>')
def phone(img, x, y, w, rot):
    h = int(w * 3058 / 1768) + 26
    return f'<div class="ph" style="left:{x}px;top:{y}px;width:{w+26}px;height:{h}px;transform:rotate({rot}deg)"><img src="{img}"></div>'
def feature(n, kick, head, pts, img):
    p = "".join(f'<div class="pt"><i>✓</i><div><b>{a}</b><span>{b}</span></div></div>' for a, b in pts)
    return (f'<section class="s" id="s{n+1}" style="{bg(n)}">{chrome(n)}<div class="kick">{kick}</div><h2>{head}</h2>'
            f'<div class="glow" style="left:540px;top:560px;background:{GLOWS[n]}"></div><div class="pts">{p}</div>'
            f'{phone(img, 596, 430, 410, 3)}<div class="demo" style="left:640px;top:1236px">Demo app · sample data</div></section>')
slides = []
slides.append(f'''<section class="s" id="s1" style="{bg(0)}">{chrome(0)}
<div class="kick">FOR CHURCHES</div><h2>What if your church had its <em>own app?</em></h2>
<div class="glow" style="left:220px;top:620px;background:#2b6ce0"></div>
{phone("v-events.png", 70, 520, 330, -9)}{phone("v-care.png", 680, 520, 330, 9)}{phone("v-home.png", 355, 440, 370, 0)}
<div class="demo" style="left:430px;top:1236px">Demo app · sample data</div></section>''')
data = [
 ("ANNOUNCEMENTS", "Reach every member <em>in one tap.</em>", [("One message, everyone", "A notification on every member's phone"), ("No more group chats", "Nothing copied and pasted, nothing missed"), ("Right on time", "Everyone sees it in their own time zone")], "v-post.png"),
 ("SERMONS & LIVE", "Never miss <em>a sermon.</em>", [("Watch live", "Join the service from anywhere"), ("Saved automatically", "Every sermon added after the service"), ("Listen any time", "On the bus, at work, at home")], "v-sermons.png"),
 ("PRAYER REQUESTS", "Prayer, <em>kept private.</em>", [("Straight to the prayer team", "Only the people who should see it"), ("Anonymous if they want", "Members share without worry"), ("Know someone is praying", "They see when the team has prayed")], "v-prayer.png"),
 ("EVENTS", "Know who's <em>coming.</em>", [("RSVPs in one tap", "Coming, maybe, or can't make it"), ("Plan with real numbers", "Chairs, food and lifts, sorted early"), ("Reminders", "Sent before the day, automatically")], "v-events.png"),
 ("MEMBER CARE", "Nobody slips <em>through.</em>", [("See who's been missing", "Members not seen for three weeks or more"), ("Reach out in one tap", "A call or message from a leader"), ("Weekly reminders", "Leaders reminded every Monday")], "v-care.png"),
 ("SERVING ROTAS", "Every team, <em>every Sunday.</em>", [("Rotas for every team", "Ushers, worship, children, media"), ("Spot the gaps early", "See where a helper is needed"), ("Reminders the day before", "No more last-minute calls")], "v-serve.png"),
 ("FIRST-TIMERS", "Welcome every <em>visitor.</em>", [("A welcome card", "Visitors share their name in seconds"), ("Prayer from day one", "They can ask for prayer straight away"), ("Followed up", "Every new visitor gets a call back")], "v-visit.png"),
 ("THIS WEEK", "Your church, <em>at a glance.</em>", [("Real numbers", "Members reached, prayers, visitors"), ("Who needs care", "Members reached before they drift"), ("Time back", "For people, not paperwork")], "v-week.png"),
]
for k, (kick, head, pts, img) in enumerate(data, start=1): slides.append(feature(k, kick, head, pts, img))
extra = [("👥", "Member management"), ("✅", "Attendance tracking"), ("💰", "Tithes &amp; offerings"), ("📒", "Financial records"),
         ("🏛️", "Departments &amp; ministries"), ("📊", "Church reports"), ("🪑", "Church assets"), ("🔒", "Secure records")]
fg = "".join(f"<div><i>{a}</i>{b}</div>" for a, b in extra)
slides.append(f'''<section class="s" id="s10" style="{bg(9)}">{chrome(9, swipe=False)}
<div class="kick">AND THERE'S MORE</div><h2>Built for <em>your church.</em></h2>
<div style="position:absolute;left:56px;top:400px;width:900px;font:700 30px/1.35 Nunito;color:#dbe6fb">Your name, your colours, your logo, with only the features you need. On phone, tablet and computer.</div>
<div class="fg">{fg}</div>
<div class="cta"><b>Want this for your church?</b><p>Tell me about your church and I'll show you what it could look like.</p><div class="m">✉ animasamoahprince@gmail.com</div></div></section>''')
open(OUT, "w").write(f"<!doctype html><html><head><meta charset='utf-8'><style>{css}</style></head><body>{''.join(slides)}</body></html>")
print(len(slides), "slides")
