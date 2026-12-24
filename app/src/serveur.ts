// Ajout « serveur » : détails du serveur et des performances, sous les FPS de la barre du haut.
// Le jeu ne les envoie que si l'option « Statistiques FPS et ping » (user.cfg) est activée.

import { $, escapeHtml } from "./dom";
import { has } from "./ajouts";
import { locale, percent, t, type Key } from "./i18n";
import type { GameFrame } from "./types";

const n = (v: number, d = 0) => v.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
let last = "";

/** Complément de la ligne FPS · ping ; vide si l'ajout est retiré. */
export function serveurTop(g: GameFrame): string {
  if (!has("serveur") || !g.debug) return "";
  const net = g.debug.network, sv = g.debug.server;
  return (net ? ` · ${t("perte {0}", percent(n(net.packet_loss_percent, net.packet_loss_percent > 0 && net.packet_loss_percent < 10 ? 1 : 0)))}` : "") + (sv ? ` · ${t("serveur {0} FPS", n(sv.fps))}` : "");
}
export function renderServeur(g: GameFrame): void {
  if (!has("serveur") || $("srv").hidden) return;
  const d = g.debug, rows: [Key, string, string?][] = [];
  if (d) {
    if (d.shard_name || d.shard_id) rows.push(["Shard", d.shard_name || d.shard_id!]);
    if (d.server) rows.push(["Serveur", `${n(d.server.fps, 1)} FPS · ${t("pire image {0} ms", n(d.server.max_frame_time_ms))}`, d.server.fps < 10 ? "warn" : "on"], ["À-coups du serveur", n(d.server.hitch_count)]);
    if (d.network) rows.push(["Ping", `${n(d.network.ping_ms)} ms`, d.network.ping_ms > 150 ? "warn" : "on"], ["Paquets perdus", percent(n(d.network.packet_loss_percent, 1)), d.network.packet_loss_percent >= 1 ? "warn" : "on"],
      ["Réseau", `↓ ${n(d.network.bits_per_second_in / 1000)} · ↑ ${n(d.network.bits_per_second_out / 1000)} kbit/s`]);
    rows.push(["Ton PC", `${n(d.fps)} FPS · ${n(d.frame_time_ms, 1)} ms`], ["Calcul", [`${t("jeu")} ${n(d.main_thread_ms, 1)}`, `${t("rendu")} ${n(d.render_thread_ms, 1)}`, d.gpu_ms == null ? "" : `GPU ${n(d.gpu_ms, 1)} ms`].filter(Boolean).join(" · ")]);
    if (d.vram) rows.push(["Mémoire vidéo", `${n(d.vram.used_mb / 1024, 1)} / ${n(d.vram.budget_mb / 1024, 1)} ${t("Go")}`, d.vram.used_mb > d.vram.budget_mb * 0.95 ? "warn" : ""]);
  }
  const html = rows.length ? `<dl>${rows.map(([l, v, s]) => `<dt>${t(l)}</dt><dd data-s="${s ?? ""}">${escapeHtml(v)}</dd>`).join("")}</dl>` : "";
  if (html !== last) { last = html; $("srv").innerHTML = html; }
}
export function setupServeur(): void {
  if (!has("serveur")) return;
  const b = $("top-perf");
  b.classList.add("more"); b.tabIndex = 0; b.setAttribute("role", "button");
  const place = () => { const r = b.getBoundingClientRect(); $("srv").style.left = `${Math.max(8, r.left)}px`; $("srv").style.top = `${r.bottom + 8}px`; };
  const toggle = () => { if (b.textContent) { $("srv").hidden = !$("srv").hidden; place(); last = ""; } };
  b.addEventListener("click", toggle);
  b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  window.addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest("#srv, #top-perf")) $("srv").hidden = true; });
}
