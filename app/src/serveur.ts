// Détails du serveur et des performances, en touchant les FPS (ou le ping) de la barre du haut.
// Le jeu ne les envoie que si l'option « Statistiques FPS et ping » (user.cfg) est activée.

import { $, escapeHtml } from "./dom";
import { locale, percent, t, type Key } from "./i18n";
import type { GameFrame } from "./types";

const n = (v: number, d = 0) => v.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
let last = "";

let top = "";
/** Barre du haut : FPS, ping, pertes et serveur ; sur un écran étroit, le ping et le serveur seulement. */
function renderTop(g: GameFrame): void {
  const d = g.debug, net = d?.network, sv = d?.server;
  const ping = net ? `${n(net.ping_ms)} ms` : "", srv = sv ? t("serveur {0} FPS", n(sv.fps)) : "";
  const loss = net ? t("perte {0}", percent(n(net.packet_loss_percent, net.packet_loss_percent > 0 && net.packet_loss_percent < 10 ? 1 : 0))) : "";
  const html = d ? `<span class="long">${[`${n(d.fps)} FPS`, ping, loss, srv].filter(Boolean).join(" · ")}</span><span class="court">${ping || `${n(d.fps)} FPS`}</span>` : "";
  if (html === top) return;
  top = html; $("top-perf").innerHTML = html;
  if (!html) $("srv").hidden = true;
}
export function renderServeur(g: GameFrame): void {
  renderTop(g);
  if ($("srv").hidden) return;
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
  if (html !== last) { last = html; $("srv").innerHTML = html; replace(); }
}
let replace = (): void => {};
export function setupServeur(): void {
  const b = $("top-perf");
  b.classList.add("more"); b.tabIndex = 0; b.setAttribute("role", "button");
  const place = () => { const r = b.getBoundingClientRect(); $("srv").style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - $("srv").offsetWidth - 8))}px`; $("srv").style.top = `${r.bottom + 8}px`; };
  replace = place;
  const toggle = () => { if (b.textContent) { $("srv").hidden = !$("srv").hidden; place(); } };
  b.addEventListener("click", toggle);
  b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  window.addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest("#srv, #top-perf")) $("srv").hidden = true; });
}
