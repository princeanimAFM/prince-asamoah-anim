/** Shipping series part 2: putting it to work. Ids from segments.json. */
const gapFor = (d, n, lead = 1.2, tail = 1.0) => Math.max(250, Math.round(((d - lead - tail) * 1000) / n));
export default async function scenes({ segment, js, wait }) {
  await segment("hook", async () => { await js("scene('hook')"); });
  await segment("map", async (d) => { await js("scene('map')"); await wait(1.0); await js(`mapFlow(${gapFor(d, 5)})`); });
  await segment("import", async (d) => { await js("scene('import')"); await wait(1.2); await js(`importRows(${gapFor(d, 9, 1.2, 1.5)})`); });
  await segment("labels", async (d) => { await js("scene('labels')"); await wait(0.8); await js(`labels(${gapFor(d, 12, 0.8, 1.0)})`); });
  await segment("phones", async (d) => { await js("scene('phones')"); await wait(0.8); await js(`phones(${gapFor(d, 4, 0.8, 1.6)})`); });
  await segment("train", async (d) => { await js("scene('train')"); await wait(0.6); await js(`train(${gapFor(d, 3, 1.6, 1.0)})`); });
  await segment("side", async (d) => { await js("scene('side')"); await wait(1.4); await js(`days(${gapFor(d, 16, 1.4, 1.0)})`); });
  await segment("customers", async () => { await js("scene('customers')"); await wait(0.8); await js("chat()"); });
  await segment("pay", async (d) => { await js("scene('pay')"); await wait(1.0); await js(`ways(${gapFor(d, 4, 1.0, 1.8)})`); });
  await segment("grow", async () => { await js("scene('grow')"); await wait(0.8); await js("grow()"); });
  await segment("recap", async (d) => { await js("caption(''); scene('recap')"); await wait(0.6); await js(`recap(${gapFor(d, 5, 0.6, 1.5)})`); });
  await segment("next", async () => { await js("scene('next')"); });
  await segment("cta", async () => { await js("scene('cta')"); });
}
