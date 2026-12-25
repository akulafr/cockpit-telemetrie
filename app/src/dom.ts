// Petits outils d'affichage communs. Les éléments mis à jour à chaque trame portent un attribut data-k.

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const nodes = new Map<string, HTMLElement[]>();
/** À appeler quand les panneaux sont reconstruits. */
export const forgetNodes = (): void => nodes.clear();
export function el(k: string): HTMLElement[] {
  let n = nodes.get(k);
  if (!n) { n = Array.from(document.querySelectorAll<HTMLElement>(`[data-k="${k}"]`)); nodes.set(k, n); }
  return n;
}
export function text(k: string, v: string): void { for (const n of el(k)) if (n.textContent !== v) n.textContent = v; }
export function state(k: string, v: string): void { for (const n of el(k)) if (n.dataset.s !== v) n.dataset.s = v; }
export function show(k: string, on: boolean): void { for (const n of el(k)) n.hidden = !on; }
export function html(k: string, v: string): void { for (const n of el(k)) if (n.dataset.h !== v) { n.innerHTML = v; n.dataset.h = v; } }
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
export function duration(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
/** Lecture d'un réglage JSON gardé par cet appareil ; `{}` si absent ou illisible. */
export function stored(key: string): Record<string, unknown> {
  try { const v = JSON.parse(localStorage.getItem(key) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}
export function store(key: string, v: unknown): void { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* stockage indisponible */ } }
