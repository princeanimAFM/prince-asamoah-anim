// The screen is built with textContent and properties only (never innerHTML).
type Kids = (Node | string | null | false)[];
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style" | "dataset">> & { class?: string; style?: string; title?: string } = {}, kids: Kids = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    if (k === "class") e.className = String(v); else if (k === "style") e.style.cssText = String(v);
    else if (k.startsWith("aria") && k.length > 4) e.setAttribute("aria-" + k.slice(4).toLowerCase(), String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
  }
  for (const kid of kids) if (kid) e.append(kid);
  return e;
}
