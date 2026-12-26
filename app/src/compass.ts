// Boussole en bande, graduée comme celle du jeu. Orange : ton cap. Vert (couleur « actif » du thème) : le cap à suivre.

import { t, type Key } from "./i18n";
import { turn } from "./points";
import { pal } from "./theme";

/** À partir de cet écart (degrés), le côté où tourner n'a plus d'importance et changerait sans cesse. */
export const ABOUT = 175;

export function drawTape(c: HTMLCanvasElement, heading: number, want: number | null, onMap = false): void {
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const p = onMap ? { tick: pal.tick, big: pal.mapTxt, small: pal.mapDim, mark: pal.warn, goal: pal.goal } // la carte reste sombre dans les deux apparences
    : { tick: pal.compassTick, big: pal.compass, small: pal.compass2, mark: pal.compassMark, goal: pal.compassGoal };
  const w = c.width, h = c.height, pxPerDeg = 4;
  ctx.clearRect(0, 0, w, h);
  ctx.font = "600 20px 'Saira Condensed', sans-serif";
  ctx.textAlign = "center";
  const cards: Record<number, Key> = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SO", 270: "O", 315: "NO" };
  const start = Math.floor(heading - w / 2 / pxPerDeg);
  for (let d = start; d <= heading + w / 2 / pxPerDeg; d++) {
    const deg = ((d % 360) + 360) % 360;
    const x = w / 2 + (d - heading) * pxPerDeg;
    if (deg % 5 !== 0) continue;
    const major = deg % 15 === 0;
    ctx.strokeStyle = major ? `rgba(${p.tick},.9)` : `rgba(${p.tick},.35)`;
    ctx.beginPath(); ctx.moveTo(x, h - 4); ctx.lineTo(x, h - (major ? 22 : 12)); ctx.stroke();
    if (deg % 45 === 0) { ctx.fillStyle = p.big; ctx.fillText(t(cards[deg]), x, 26); }
    else if (major) { ctx.fillStyle = p.small; ctx.fillText(String(deg), x, 26); }
  }
  ctx.fillStyle = p.mark;
  ctx.beginPath(); ctx.moveTo(w / 2 - 9, 0); ctx.lineTo(w / 2 + 9, 0); ctx.lineTo(w / 2, 12); ctx.fill();
  ctx.fillRect(w / 2 - 1, 34, 2, h - 34);
  if (want == null) return;
  // Hors de la bande, le repère reste au bord, du côté où tourner ; pour un demi-tour, aux deux bords.
  const off = turn(heading, want), m = Math.max(12, Math.min(w - 12, w / 2 + off * pxPerDeg));
  ctx.fillStyle = p.goal;
  for (const x of Math.abs(off) >= ABOUT ? [12, w - 12] : [m]) { ctx.beginPath(); ctx.moveTo(x, h - 26); ctx.lineTo(x + 11, h); ctx.lineTo(x - 11, h); ctx.fill(); }
}
