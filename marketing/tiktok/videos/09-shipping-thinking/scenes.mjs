/** How we think before we build: a shipping app, problem by problem. Ids from segments.json. */
export default async function scenes({ segment, js, wait }) {
  await segment("hook", async () => { await js("scene('hook')"); });
  await segment("journey", async (d) => { await js("scene('journey')"); await wait(0.5); await js(`journey(${Math.round(((d - 1.2) * 1000) / 6)})`); });
  await segment("wall", async (d) => { await js("scene('wall')"); await wait(1.6); await js(`problems(${Math.round(((d - 2.6) * 1000) / 7)})`); });
  await segment("why", async () => { await js("why()"); });
  await segment("i1", async () => {
    await js("scene('ideas'); node(1); view('v-book')"); await wait(0.8);
    await js("typeIn('#f-s', 'Grace M.', 45)"); await wait(0.6); await js("typeIn('#f-r', 'Daniel O.', 45)"); await wait(0.7);
    await js("typeIn('#f-i', 'Rice ×2, clothes, shoes, oil', 35)"); await wait(1.4);
    await js("tap('#sz-l')"); await wait(0.7); await js("hideFinger(); size('sz-l')"); await wait(0.5); await js("showLabel()");
  });
  await segment("i2", async () => { await js("node(2); view('v-price')"); await wait(1.4); await js("price()"); });
  await segment("i3", async (d) => { await js("node(3); view('v-pay')"); await wait(Math.min(3.5, d / 3)); await js("payCash()"); });
  await segment("i4", async () => { await js("node(4); view('v-lists')"); await wait(1.6); await js("lists()"); });
  await segment("i5", async () => { await js("node(5); view('v-scan')"); await wait(2.2); await js("scanned()"); });
  await segment("i6", async () => { await js("node(6); view('v-track')"); await wait(1.0); await js("track(900)"); });
  await segment("i7", async () => { await js("node(7); view('v-release')"); await wait(3.0); await js("pin()"); });
  await segment("chain", async (d) => {
    await js("scene('wall'); chainView(); document.querySelectorAll('.pc').forEach(p => p.classList.add('show'))"); await wait(1.2);
    await js(`solve(${Math.round(((d - 2.5) * 1000) / 7)})`);
  });
  await segment("reflect", async (d) => { await js("caption(''); scene('reflect')"); await wait(Math.max(1, d / 2)); await js("reflectLine()"); });
  await segment("next", async () => { await js("scene('next')"); });
  await segment("cta", async () => { await js("scene('cta')"); });
}
