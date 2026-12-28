// Navigation sur la carte : liste des points personnels et bande de cap vers le point choisi.

import { ABOUT, drawTape } from "./compass";
import { distance } from "./distance";
import { escapeHtml, store, stored } from "./dom";
import { t } from "./i18n";
import { addPoint, MAX_NAME, margin, parsePoints, steer, turn, vague, type GroundPos, type Margin, type Point, type Spot } from "./points";
import { apparence, theme } from "./theme";

const KEY = "starpit.points.v1";
const km = (v: number): string => distance(v * 1000);
const degrees = (h: number): string => `${String(Math.round(h) % 360).padStart(3, "0")}°`;

/** But suivi : un point personnel (id) ou un lieu de la carte. */
export interface Goal extends Spot, Partial<Margin> { n: string; id?: number; }

export class Navigation {
  /** Gardés à la surface, dans le repère de l'astre : si les données de la carte changent d'orientation (microTech), ils restent en place. */
  private saved: Point[] = parsePoints(stored(KEY));
  /** Points dans le repère des lieux de la carte. */
  get points(): Point[] { return this.saved.map((p) => ({ ...p, ...this.place(p) })); }
  goal: Goal | null = null;
  open = false;
  private pos: GroundPos | null = null;
  private heading: number | null = null;
  private listHtml = ""; private tapeKey = "";

  /** `hud` : calque au-dessus de la carte. `changed` : la carte est à redessiner. `frame` : passe du repère de l'astre à celui de la carte,
      et inversement. `radius` : rayon d'un astre (km), 0 si inconnu. */
  constructor(private hud: HTMLElement, private changed: () => void,
    private frame: (body: string, v: [number, number, number]) => [number, number, number], private radius: (body: string) => number) {
    hud.addEventListener("click", (e) => this.click(e));
    hud.addEventListener("submit", (e) => { if ((e.target as HTMLElement).closest(".map-points")) { e.preventDefault(); this.save(); } });
  }

  /** Contenu à placer dans le calque, retraduit avec lui. */
  markup(): string {
    this.listHtml = this.tapeKey = "";
    return `<div class="map-points" hidden>
        <form><input type="text" maxlength="${MAX_NAME}" autocomplete="off" aria-label="${t("Nom du point")}" placeholder="${t("Nom du point")}"><button class="map-btn" type="submit">${t("Enregistrer ma position")}</button></form>
        <p class="why"></p><div class="list"></div>
      </div>
      <div class="map-nav" hidden><b></b><button class="map-x" data-nav="stop" title="${t("Arrêter le guidage")}" aria-label="${t("Arrêter le guidage")}">×</button>
        <div class="nums"><span>${t("Cap")} <strong data-n="cap"></strong></span><span><strong data-n="km"></strong></span></div>
        <canvas width="560" height="64"></canvas><p data-n="turn"></p><p class="loose" hidden></p></div>`;
  }

  /** Cap à suivre, ou null sans but, sans position, une fois arrivé, ou quand la marge d'erreur le rend sans valeur. */
  get wanted(): number | null {
    const g = this.goal, p = this.near();
    if (!g || !p) return null;
    const s = steer(p, g), err = margin(p, g);
    return s.km <= err || vague(p, g, err) ? null : s.heading; // le but est dans la marge d'erreur : un cap serait faux
  }
  private place(p: Spot): { x: number; y: number; z: number } {
    const [x, y, z] = this.frame(p.body, [p.x, p.y, p.z]);
    return { x, y, z };
  }
  private near(): GroundPos | null {
    const p = this.pos, g = this.goal;
    return p && (!g || (p.sys === g.sys && p.body === g.body)) ? p : null;
  }
  update(pos: GroundPos | null, heading: number | null): void { this.pos = pos; this.heading = heading; this.draw(); }
  to(g: Goal): void { this.goal = g; this.changed(); this.draw(); }

  private save(): void {
    const input = this.hud.querySelector<HTMLInputElement>(".map-points input")!;
    if (!this.pos) return;
    const n = input.value.trim() || t("Point {0}", this.saved.reduce((m, p) => Math.max(m, p.id), 0) + 1);
    const k = (this.radius(this.pos.body) || Math.hypot(this.pos.x, this.pos.y, this.pos.z)) / Math.hypot(this.pos.x, this.pos.y, this.pos.z);
    const { x, y, z } = this.place(this.pos);
    this.saved = addPoint(this.saved, n, { ...this.pos, x: x * k, y: y * k, z: z * k });
    input.value = ""; store(KEY, { points: this.saved }); this.changed(); this.draw();
  }
  private click(e: Event): void {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-nav]");
    if (!b) return;
    const p = this.points.find((o) => o.id === Number(b.dataset.id));
    if (b.dataset.nav === "stop") this.goal = null;
    if (b.dataset.nav === "go" && p) this.goal = this.goal?.id === p.id ? null : p;
    if (b.dataset.nav === "del" && p) {
      this.saved = this.saved.filter((o) => o.id !== p.id); store(KEY, { points: this.saved });
      if (this.goal?.id === p.id) this.goal = null;
    }
    this.changed(); this.draw();
  }

  draw(): void {
    const $ = <T extends HTMLElement>(q: string) => this.hud.querySelector<T>(q)!;
    const set = (q: string, v: string) => { const n = $(q); if (n.textContent !== v) n.textContent = v; };
    $(".map-points").hidden = !this.open;
    if (this.open) {
      $<HTMLButtonElement>(".map-points form button").disabled = !this.pos;
      set(".map-points .why", !this.pos ? t("Position inconnue près d'un astre : tape /showlocation dans le chat du jeu, puis clique sur « Ma position ».")
        : t("Position connue à {0} près, sur {1}.", km(this.pos.errKm), this.pos.body));
      const row = (p: Point) => {
        const d = this.pos && this.pos.sys === p.sys && this.pos.body === p.body ? km(steer(this.pos, p).km) : p.body;
        return `<div class="${this.goal?.id === p.id ? "on" : ""}"><button data-nav="go" data-id="${p.id}" aria-pressed="${this.goal?.id === p.id}"><span>${escapeHtml(p.n)}</span><i>${escapeHtml(d)}</i></button><button data-nav="del" data-id="${p.id}" title="${t("Supprimer")}" aria-label="${escapeHtml(`${t("Supprimer")} ${p.n}`)}">×</button></div>`;
      };
      const html = this.saved.length ? this.points.map(row).join("") : `<p>${t("Aucun point enregistré.")}</p>`;
      if (html !== this.listHtml) this.listHtml = $(".map-points .list").innerHTML = html;
    }
    const g = this.goal, p = this.near();
    $(".map-nav").hidden = !g;
    if (!g) return;
    const s = p && steer(p, g), want = this.wanted, off = want != null && this.heading != null ? turn(this.heading, want) : null, a = Math.round(Math.abs(off ?? 0)), err = p ? margin(p, g) : 0;
    set(".map-nav > b", g.n);
    set('[data-n="cap"]', want == null ? "–" : degrees(want));
    set('[data-n="km"]', s ? `${err >= 0.1 ? "≈ " : ""}${km(s.km)}` : "–");
    set('[data-n="turn"]', !this.pos ? t("Position inconnue : tape /showlocation, puis « Ma position ».")
      : !p ? t("Ce point est sur {0}.", g.body)
      : s!.km <= err ? t("Dans la marge d'erreur ({0}) : refais /showlocation pour finir.", km(err))
      : want == null ? t("Direction indéterminée : trop près d'un pôle, ou point à l'opposé de l'astre.")
      : off == null ? t("Le jeu n'envoie pas ton cap ici.")
      : a < 2 ? t("Tout droit") : a >= ABOUT ? t("Fais demi-tour") : t(off > 0 ? "Tourne de {0}° à droite" : "Tourne de {0}° à gauche", a));
    $(".map-nav .loose").hidden = !p?.loose;
    set(".map-nav .loose", t("Vol découplé : position peu sûre. Refais /showlocation."));
    const c = $<HTMLCanvasElement>(".map-nav canvas");
    c.hidden = this.heading == null;
    const key = `${this.heading?.toFixed(1)}|${want?.toFixed(1)}|${document.fonts?.status}|${theme()}|${apparence()}`;
    if (this.heading != null && key !== this.tapeKey) { this.tapeKey = key; drawTape(c, this.heading, want, true); }
  }
}
