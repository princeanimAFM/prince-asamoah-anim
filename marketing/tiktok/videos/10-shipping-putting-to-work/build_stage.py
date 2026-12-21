"""Builds stage.html for shipping series part 2 from part 1's stage (same brand, helpers and phone frame).
Run from marketing/tiktok: python3 videos/10-shipping-putting-to-work/build_stage.py"""
import os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "..", "09-shipping-thinking", "stage.html")).read()
css = src[src.index("<style>") + 7:src.index("</style>")]
helpers = src[src.index("<script>") + 8:src.index("  // A made-up QR-style pattern")]
qr = src[src.index("  // A made-up QR-style pattern"):src.index("  window.journey")]
cta = src[src.index('<section id="cta"'):src.index("</section>", src.index('<section id="cta"')) + 10]
LOGO = '<svg viewBox="0 0 100 100" width="52" height="52" aria-hidden="true"><rect x="31" y="8" width="38" height="38" rx="10" fill="#9DC0F7"/><rect x="10" y="52" width="38" height="38" rx="10" fill="#2B6CE0"/><rect x="52" y="52" width="38" height="38" rx="10" fill="#5A92EE"/></svg>'

css += """
  /* Part 2 */
  .stepk { position: absolute; left: 0; right: 0; top: 150px; text-align: center; font: 900 13px Nunito; letter-spacing: 4px; color: var(--blue3); }
  .light .stepk { color: var(--blue); }
  .lightbg { background: var(--paper); }
  .flow { position: absolute; left: 40px; right: 40px; top: 200px; display: flex; flex-direction: column; gap: 14px; }
  .fstep { display: grid; grid-template-columns: 64px 1fr; gap: 14px; align-items: center; background: #fff; border-radius: 18px; padding: 14px 16px;
    box-shadow: 0 8px 20px rgba(30,42,68,.1); opacity: 0; transform: translateX(-24px); transition: all .4s ease; }
  .fstep.show { opacity: 1; transform: none; }
  .fstep i { width: 64px; height: 64px; border-radius: 50%; background: #eef4ff; display: grid; place-items: center; font-size: 30px; font-style: normal; }
  .fstep b { font: 800 21px 'Baloo 2'; color: var(--navy); } .fstep small { display: block; font: 700 14px Nunito; color: var(--muted); }
  .fnote { position: absolute; left: 40px; right: 40px; bottom: 96px; text-align: center; font: italic 600 24px/1.3 Newsreader, serif; color: var(--navy); opacity: 0; transition: opacity .5s; }
  .fnote.show { opacity: 1; }
  .fnote em { color: var(--blue); }

  .nb { position: absolute; left: 30px; top: 250px; width: 210px; height: 300px; border-radius: 8px; transform: rotate(-4deg);
    background: repeating-linear-gradient(#fffbeb 0 27px, #bfdbfe 27px 28px); box-shadow: 0 14px 30px rgba(0,0,0,.35); padding: 16px 16px 0 26px;
    font: 17px/28px "Comic Sans MS", cursive; color: #1e3a8a; }
  .nb::before { content: ""; position: absolute; left: 14px; top: 0; bottom: 0; width: 2px; background: #fca5a5; }
  .nb s { color: #b91c1c; }
  .arrow { position: absolute; left: 236px; top: 380px; font-size: 40px; color: #fde047; animation: nudge 1s ease-in-out infinite; }
  @keyframes nudge { 50% { transform: translateX(8px); } }
  .mini { position: absolute; right: 26px; top: 236px; width: 236px; height: 420px; background: #0b0f19; border-radius: 30px; padding: 8px; box-shadow: 0 20px 40px rgba(0,0,0,.45); }
  .mini .scr { width: 100%; height: 100%; border-radius: 23px; overflow: hidden; background: var(--paper); }
  .mini .bar { padding: 18px 12px 8px; } .mini .bar h1 { font-size: 14px; }
  .mrow { display: flex; justify-content: space-between; align-items: center; margin: 6px 8px 0; background: #fff; border-radius: 10px; padding: 7px 9px; font: 800 11px Nunito; color: var(--navy);
    opacity: 0; transform: translateY(8px); transition: all .3s; }
  .mrow.show { opacity: 1; transform: none; }
  .mrow span { font: 700 10px Nunito; color: var(--muted); } .mrow b.owe { color: var(--amber); }
  .counts { position: absolute; left: 30px; right: 30px; bottom: 110px; display: flex; justify-content: space-between; gap: 10px; }
  .cnt2 { flex: 1; background: rgba(255,255,255,.1); border: 1.5px solid rgba(157,192,247,.35); border-radius: 16px; padding: 12px 8px; text-align: center; color: #fff;
    opacity: 0; transform: translateY(12px); transition: all .4s; }
  .cnt2.show { opacity: 1; transform: none; }
  .cnt2 b { display: block; font: 800 34px 'Baloo 2'; color: #fde047; line-height: 1; } .cnt2 small { font: 800 12px Nunito; color: var(--blue3); }

  .sheet { position: absolute; left: 50%; top: 220px; width: 400px; margin-left: -200px; background: #fff; border-radius: 10px; padding: 16px; display: grid;
    grid-template-columns: repeat(3, 1fr); gap: 10px; box-shadow: 0 20px 40px rgba(0,0,0,.35); }
  .lab { border: 1.5px dashed #94a3b8; border-radius: 8px; padding: 8px 6px; text-align: center; opacity: 0; transform: scale(.8); transition: all .3s cubic-bezier(.3,1.5,.6,1); }
  .lab.show { opacity: 1; transform: none; }
  .lab .qr { width: 64px; height: 64px; margin: 0 auto; }
  .lab b { display: block; font: 800 12px 'Baloo 2'; color: var(--navy); margin-top: 4px; letter-spacing: .5px; }
  .printer { position: absolute; left: 50%; bottom: 120px; margin-left: -150px; width: 300px; text-align: center; color: #fff; font: 800 16px Nunito; opacity: .9; }
  .printer span { display: block; font-size: 44px; margin-bottom: 4px; }

  .trio { position: absolute; left: 16px; right: 16px; top: 210px; display: flex; justify-content: space-between; }
  .rp { width: 160px; text-align: center; opacity: 0; transform: translateY(20px); transition: all .45s ease; }
  .rp.show { opacity: 1; transform: none; }
  .rp .ph { height: 330px; background: #0b0f19; border-radius: 24px; padding: 6px; box-shadow: 0 16px 30px rgba(0,0,0,.45); }
  .rp .sc { height: 100%; border-radius: 19px; background: var(--paper); overflow: hidden; }
  .rp .hd2 { background: var(--navy); color: #fff; padding: 16px 8px 8px; font: 800 12px 'Baloo 2'; }
  .rp .hd2 small { display: block; font: 800 8px Nunito; color: var(--blue3); letter-spacing: 1px; }
  .rp .it { margin: 6px 6px 0; background: #fff; border-radius: 8px; padding: 7px 6px; font: 800 10px Nunito; color: var(--navy); text-align: left; }
  .rp .it span { display: block; font: 700 9px Nunito; color: var(--muted); }
  .rp .who { margin-top: 10px; font: 800 18px 'Baloo 2'; color: #fff; } .rp .who small { display: block; font: 700 12px Nunito; color: var(--blue3); }
  .lock { position: absolute; left: 40px; right: 40px; bottom: 110px; text-align: center; color: #fff; font: 800 18px Nunito; opacity: 0; transition: opacity .5s; }
  .lock.show { opacity: 1; }
  .lock span { color: #fde047; }

  .clock { position: absolute; left: 50%; top: 230px; width: 220px; height: 220px; margin-left: -110px; border-radius: 50%; background: #fff; box-shadow: 0 16px 34px rgba(0,0,0,.35); }
  .clock .face { position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(var(--blue) 0deg, var(--blue) var(--a, 0deg), #e3e9f3 var(--a, 0deg)); transition: --a 0s; }
  .clock .in { position: absolute; inset: 22px; border-radius: 50%; background: #fff; display: grid; place-items: center; text-align: center; }
  .clock .in b { font: 800 40px/1 'Baloo 2'; color: var(--navy); } .clock .in small { display: block; font: 800 13px Nunito; color: var(--muted); }
  .lessons { position: absolute; left: 40px; right: 40px; top: 490px; display: flex; flex-direction: column; gap: 12px; }
  .lesson { display: flex; align-items: center; gap: 14px; background: rgba(255,255,255,.1); border: 1.5px solid rgba(157,192,247,.3); border-radius: 16px; padding: 12px 16px; color: #fff;
    font: 800 18px Nunito; opacity: 0; transform: translateX(-20px); transition: all .4s; }
  .lesson.show { opacity: 1; transform: none; }
  .lesson span { font-size: 28px; } .lesson small { display: block; font: 700 13px Nunito; color: var(--blue3); }

  .cal { position: absolute; left: 40px; right: 40px; top: 360px; display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
  .day { aspect-ratio: 1/1; border-radius: 12px; background: #fff; display: grid; place-items: center; font: 800 15px 'Baloo 2'; color: var(--muted); box-shadow: 0 4px 10px rgba(30,42,68,.08); transition: all .25s; }
  .day { position: relative; }
  .day.tick { background: #16a34a; color: transparent; }
  .day.tick::after { content: "✓"; position: absolute; inset: 0; display: grid; place-items: center; color: #fff; font: 800 22px Nunito; }
  .pair { position: absolute; left: 40px; right: 40px; top: 210px; display: flex; justify-content: center; align-items: center; gap: 22px; }
  .pair .nb2 { width: 120px; height: 120px; border-radius: 10px; transform: rotate(-4deg); background: repeating-linear-gradient(#fffbeb 0 19px, #bfdbfe 19px 20px); box-shadow: 0 10px 20px rgba(30,42,68,.25);
    display: grid; place-items: center; font-size: 46px; transition: all .6s; }
  .pair .eq { font: 800 40px 'Baloo 2'; color: var(--green); }
  .pair .ph2 { width: 76px; height: 130px; background: #0b0f19; border-radius: 16px; display: grid; place-items: center; font-size: 34px; }
  .pair .nb2.retire { opacity: .25; transform: rotate(-12deg) translateY(20px) scale(.85); }
  .retired { position: absolute; left: 40px; right: 40px; top: 600px; text-align: center; font: 800 26px 'Baloo 2'; color: var(--navy); opacity: 0; transition: opacity .5s; }
  .retired.show { opacity: 1; } .retired em { font-style: normal; color: var(--green); }

  .chat2 { position: absolute; left: 50%; top: 200px; width: 380px; margin-left: -190px; height: 560px; background: #eef2f7; border-radius: 30px; box-shadow: 0 20px 40px rgba(0,0,0,.35); overflow: hidden; }
  .chat2 .top2 { background: var(--navy); color: #fff; padding: 20px 18px 14px; font: 800 17px 'Baloo 2'; }
  .chat2 .top2 small { display: block; font: 700 11px Nunito; color: var(--blue3); }
  .bub { margin: 16px 16px 0; background: #fff; border-radius: 16px 16px 16px 4px; padding: 12px 14px; font: 700 15px/1.4 Nunito; color: var(--navy); box-shadow: 0 2px 6px rgba(0,0,0,.08);
    opacity: 0; transform: scale(.85); transform-origin: left bottom; transition: all .35s cubic-bezier(.3,1.5,.6,1); }
  .bub.show { opacity: 1; transform: none; }
  .bub a { display: block; margin-top: 8px; background: #e8f0fe; color: var(--blue); border-radius: 10px; padding: 8px 10px; font: 800 13px Nunito; text-decoration: none; }
  .bub.me { margin-left: 90px; background: #dcfce7; border-radius: 16px 16px 4px 16px; }

  .ways { position: absolute; left: 40px; right: 40px; top: 220px; display: flex; flex-direction: column; gap: 14px; }
  .way { display: flex; align-items: center; justify-content: space-between; background: #fff; border-radius: 18px; padding: 16px 18px; box-shadow: 0 8px 20px rgba(30,42,68,.1);
    font: 800 20px Nunito; color: var(--navy); opacity: 0; transform: translateY(12px); transition: all .35s; }
  .way.show { opacity: 1; transform: none; }
  .way span { font-size: 28px; margin-right: 12px; } .way b { font: 900 13px Nunito; color: var(--green); background: #dcfce7; border-radius: 99px; padding: 4px 10px; }
  .recbox { position: absolute; left: 40px; right: 40px; top: 560px; background: var(--navy); color: #fff; border-radius: 18px; padding: 16px 18px; font: 800 17px Nunito;
    opacity: 0; transition: opacity .5s; }
  .recbox.show { opacity: 1; } .recbox small { display: block; color: var(--blue3); font: 700 13px Nunito; margin-top: 4px; }

  .grow { position: absolute; left: 50%; top: 250px; width: 380px; margin-left: -190px; display: flex; align-items: flex-end; justify-content: center; gap: 14px; height: 300px; }
  .gb { width: 70px; background: linear-gradient(var(--blue2), var(--blue)); border-radius: 14px 14px 6px 6px; height: 0; transition: height .7s cubic-bezier(.3,1.2,.6,1); display: flex; align-items: flex-start;
    justify-content: center; padding-top: 10px; font-size: 26px; }
  .gnote { position: absolute; left: 40px; right: 40px; top: 590px; text-align: center; color: #fff; font: italic 600 26px/1.3 Newsreader, serif; opacity: 0; transition: opacity .5s; }
  .gnote.show { opacity: 1; } .gnote em { color: #fde047; }

  .tl2 { position: absolute; left: 34px; right: 34px; top: 200px; }
  .wk { display: grid; grid-template-columns: 86px 1fr; gap: 12px; align-items: center; margin-bottom: 12px; opacity: 0; transform: translateX(-16px); transition: all .35s; }
  .wk.show { opacity: 1; transform: none; }
  .wk b { font: 800 16px 'Baloo 2'; color: #fde047; text-align: right; }
  .wk div { background: rgba(255,255,255,.1); border: 1.5px solid rgba(157,192,247,.3); border-radius: 14px; padding: 10px 14px; color: #fff; font: 800 16px Nunito; }
  .wk div small { display: block; font: 700 12px Nunito; color: var(--blue3); }
  .never { position: absolute; left: 30px; right: 30px; top: 720px; text-align: center; font: 800 26px 'Baloo 2'; color: #fff; opacity: 0; transition: opacity .5s; }
  .never.show { opacity: 1; } .never em { font-style: normal; color: #fde047; }
"""

body = f"""
<section id="hook" class="scene navybg on">
  <div class="logo">{LOGO}<div><b>RMR <span>Dev Works</span></b><small>Where ideas take shape</small></div></div>
  <div class="kick">HOW WE BUILD · PART 2</div>
  <div class="big">Putting it<br><em>to work.</em></div>
  <div class="box">🚢</div>
  <div class="sub">How a shipping business brings<br>the app in, without stopping a day</div>
</section>

<section id="map" class="scene lightbg light">
  <div class="stepk">STEP 1 · HOW YOU WORK TODAY</div>
  <div class="flow">
    <div class="fstep" id="f1"><i>🧾</i><div><b>The front desk</b><small>Takes bookings and payments</small></div></div>
    <div class="fstep" id="f2"><i>🚐</i><div><b>The driver</b><small>Collects boxes from customers</small></div></div>
    <div class="fstep" id="f3"><i>🏬</i><div><b>The warehouse</b><small>Stores, weighs and loads</small></div></div>
    <div class="fstep" id="f4"><i>⚓</i><div><b>The other end</b><small>Hands boxes over</small></div></div>
  </div>
  <div class="fnote" id="fnote">The app follows <em>your</em> way of working,<br>not the other way round.</div>
</section>

<section id="import" class="scene navybg">
  <div class="stepk">STEP 2 · BRING THE NOTEBOOK IN</div>
  <div class="nb">Grace M. · large · <s>40</s> 25 owed<br>Peter A. · barrel · paid<br>Ruth K. · 2 medium<br>Daniel O. · collected?<br>Sam T. · owes 30<br>...</div>
  <div class="arrow">➜</div>
  <div class="mini"><div class="scr">
    <div class="bar"><h1>🚢 <span>Bridgeway</span></h1><span class="demo">DEMO</span></div>
    <div class="mrow" id="m1">Grace M.<span>Large · BW-2417</span><b class="owe">25</b></div>
    <div class="mrow" id="m2">Peter A.<span>Barrel · BW-2418</span><b>✓</b></div>
    <div class="mrow" id="m3">Ruth K.<span>2 medium · BW-2419</span><b>✓</b></div>
    <div class="mrow" id="m4">Daniel O.<span>Large · BW-2420</span><b>✓</b></div>
    <div class="mrow" id="m5">Sam T.<span>Small · BW-2421</span><b class="owe">30</b></div>
    <div class="mrow" id="m6">+ 207 more<span>all in one place</span><b>✓</b></div>
  </div></div>
  <div class="counts"><div class="cnt2" id="c1"><b>212</b><small>customers</small></div><div class="cnt2" id="c2"><b>37</b><small>boxes on their way</small></div><div class="cnt2" id="c3"><b>14</b><small>balances owed</small></div></div>
</section>

<section id="labels" class="scene navybg">
  <div class="stepk">STEP 3 · A CODE ON EVERY BOX</div>
  <div class="sheet" id="sheet"></div>
  <div class="printer"><span>🖨️</span>A sheet of labels, or a small label printer</div>
</section>

<section id="phones" class="scene navybg">
  <div class="stepk">STEP 4 · THE PHONES YOU ALREADY HAVE</div>
  <div class="trio">
    <div class="rp" id="r1"><div class="ph"><div class="sc"><div class="hd2">Front desk<small>BOOKINGS · PAYMENTS</small></div>
      <div class="it">New booking<span>Grace M. · Large</span></div><div class="it">Payment 30<span>BW-2417 · cash</span></div><div class="it">Balances<span>14 owed</span></div></div></div>
      <div class="who">The desk<small>Bookings and money</small></div></div>
    <div class="rp" id="r2"><div class="ph"><div class="sc"><div class="hd2">Driver<small>TODAY'S PICKUPS</small></div>
      <div class="it">09:00 Grace M.<span>12 Elm Road</span></div><div class="it">09:40 Peter A.<span>3 Mill Lane</span></div><div class="it">10:30 Ruth K.<span>48 Park View</span></div></div></div>
      <div class="who">The driver<small>Pickups only</small></div></div>
    <div class="rp" id="r3"><div class="ph"><div class="sc"><div class="hd2">Loading<small>CONTAINER C-07</small></div>
      <div class="it">Scan a label<span>📷 camera</span></div><div class="it">Loaded<span>214 of 214</span></div><div class="it">Packing list<span>ready</span></div></div></div>
      <div class="who">The loader<small>Scanning only</small></div></div>
  </div>
  <div class="lock" id="lock">🔒 Everyone has their own login, and <span>only sees what their job needs</span></div>
</section>

<section id="train" class="scene navybg">
  <div class="stepk">TRAINING</div>
  <div class="clock"><div class="face" id="face"></div><div class="in"><div><b>1 hr</b><small>about</small></div></div></div>
  <div class="lessons">
    <div class="lesson" id="ls1"><span>🚐</span><div>The driver<small>Pickups and scanning</small></div></div>
    <div class="lesson" id="ls2"><span>🧾</span><div>The desk<small>Bookings and payments</small></div></div>
    <div class="lesson" id="ls3"><span>✅</span><div>Short, simple, done<small>On their own phones</small></div></div>
  </div>
</section>

<section id="side" class="scene lightbg light">
  <div class="stepk">STEP 5 · TWO WEEKS SIDE BY SIDE</div>
  <div class="pair"><div class="nb2" id="nb2">📒</div><div class="eq">=</div><div class="ph2">📱</div></div>
  <div class="cal" id="cal"></div>
  <div class="retired" id="retired">Always match? The notebook can <em>retire</em>. 📒➜🗄️</div>
</section>

<section id="customers" class="scene navybg">
  <div class="stepk">STEP 6 · TELL YOUR CUSTOMERS</div>
  <div class="chat2"><div class="top2">Bridgeway Shipping<small>MESSAGE · DEMO</small></div>
    <div class="bub" id="b1">Hi Grace, thank you for booking with us! 📦<br>Your box is <b>BW-2417</b>. You can now check it any time, right here:<a>📍 Track your box · BW-2417</a></div>
    <div class="bub me" id="b2">Oh nice, no more calling! 🙌</div>
  </div>
</section>

<section id="pay" class="scene lightbg light">
  <div class="stepk">PAYMENTS · NOTHING CHANGES FOR CUSTOMERS</div>
  <div class="ways">
    <div class="way" id="w1"><div><span>💵</span>Cash at the office</div><b>✓ as now</b></div>
    <div class="way" id="w2"><div><span>🏦</span>Bank transfer</div><b>✓ as now</b></div>
    <div class="way" id="w3"><div><span>💳</span>However they pay today</div><b>✓ as now</b></div>
  </div>
  <div class="recbox" id="rec">You just record each payment on the box<small>So the balance is always right</small></div>
</section>

<section id="grow" class="scene navybg">
  <div class="stepk">WE STAY WITH YOU</div>
  <div class="grow"><div class="gb" data-h="90">🌱</div><div class="gb" data-h="150">🌿</div><div class="gb" data-h="215">🌳</div><div class="gb" data-h="285">🚢</div></div>
  <div class="gnote" id="gnote">Something doesn't fit? <em>We change it.</em><br>The app grows with your business.</div>
</section>

<section id="recap" class="scene navybg">
  <div class="tl2">
    <div class="wk" id="k1"><b>Week 1</b><div>Map how you work<small>and bring the notebook in</small></div></div>
    <div class="wk" id="k2"><b>Week 2</b><div>Labels, phones, training<small>about an hour</small></div></div>
    <div class="wk" id="k3"><b>Weeks 2–4</b><div>Side by side with the notebook<small>check it matches every day</small></div></div>
    <div class="wk" id="k4"><b>Week 4</b><div>Customers get tracking links<small>the notebook retires</small></div></div>
  </div>
  <div class="never" id="never">About a month.<br>And your business <em>never stops</em> for a day.</div>
</section>

<section id="next" class="scene navybg">
  <div class="pill">NEXT · PART 3</div>
  <div class="nt">Payment<br><em>plans</em></div>
  <div class="ns">Ways to help your business get started</div>
</section>

{cta}

<div id="cap"></div>
<div id="finger"></div>
<div id="mk" style="position:absolute;right:0;bottom:0;width:4px;height:4px;background:#000;z-index:99"></div>
"""

script = helpers + """
  const qrPattern = (el) => { let s = Math.floor(Math.random() * 1000) + 7; for (let i = 0; i < 81; i++) { s = (s * 9301 + 49297) % 233280; const d = document.createElement("div");
    const r = Math.floor(i / 9), c = i % 9, corner = (r < 3 && c < 3) || (r < 3 && c > 5) || (r > 5 && c < 3);
    if (corner ? !((r === 1 || r === 7) && (c === 1 || c === 7)) : s / 233280 > .45) {} else d.className = "w"; el.appendChild(d); } };
  for (let i = 0; i < 12; i++) { const l = document.createElement("div"); l.className = "lab"; const q = document.createElement("div"); q.className = "qr"; qrPattern(q);
    const b = document.createElement("b"); b.textContent = "BW-" + (2422 + i); l.append(q, b); $("#sheet").appendChild(l); }
  for (let i = 1; i <= 14; i++) { const d = document.createElement("div"); d.className = "day"; d.textContent = i; $("#cal").appendChild(d); }
  const seq = async (ids, gap) => { for (const id of ids) { $(id).classList.add("show"); await sleep(gap); } };
  window.mapFlow = (gap) => seq(["#f1", "#f2", "#f3", "#f4", "#fnote"], gap);
  window.importRows = async (gap) => { await seq(["#m1", "#m2", "#m3", "#m4", "#m5", "#m6"], gap); await seq(["#c1", "#c2", "#c3"], 350); };
  window.labels = async (gap) => { for (const l of document.querySelectorAll(".lab")) { l.classList.add("show"); await sleep(gap); } };
  window.phones = async (gap) => { await seq(["#r1", "#r2", "#r3"], gap); await sleep(gap); $("#lock").classList.add("show"); };
  window.train = async (gap) => { let a = 0; const f = $("#face"); const t = setInterval(() => { a = Math.min(360, a + 6); f.style.background = `conic-gradient(#2b6ce0 0deg, #2b6ce0 ${a}deg, #e3e9f3 ${a}deg)`; if (a >= 360) clearInterval(t); }, 30);
    await seq(["#ls1", "#ls2", "#ls3"], gap); };
  window.days = async (gap) => { for (const d of document.querySelectorAll(".day")) { d.classList.add("tick"); await sleep(gap); } $("#nb2").classList.add("retire"); $("#retired").classList.add("show"); };
  window.chat = async () => { $("#b1").classList.add("show"); await sleep(2600); $("#b2").classList.add("show"); };
  window.ways = async (gap) => { await seq(["#w1", "#w2", "#w3"], gap); $("#rec").classList.add("show"); };
  window.grow = async () => { for (const g of document.querySelectorAll(".gb")) { g.style.height = g.dataset.h + "px"; await sleep(450); } $("#gnote").classList.add("show"); };
  window.recap = async (gap) => { await seq(["#k1", "#k2", "#k3", "#k4"], gap); $("#never").classList.add("show"); };
"""
html = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>How we build, part 2: putting it to work</title>\n<style>' + css +
        '</style>\n</head>\n<body>\n<div id="root">\n' + body + '</div>\n<script>\n' + script + '</script>\n</body>\n</html>\n')
open(os.path.join(here, "stage.html"), "w").write(html)
print("stage.html written")
