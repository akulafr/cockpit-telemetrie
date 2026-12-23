// Langue de l'interface : français (textes du code) ou anglais (lang-en.json).
// La clé d'une traduction est le texte français lui-même. Un texte passé à t() sans traduction ne compile pas ;
// ceux de index.html sont vérifiés par verif-langues.mjs. Les noms de lieux du jeu ne sont jamais traduits.

import EN from "./lang-en.json";

export type Lang = "fr" | "en";
export type Key = keyof typeof EN;

const LANG_KEY = "cockpit.lang";
const dict: Record<string, string | undefined> = EN;

/** Choix mémorisé, sinon langue de Windows (ou du téléphone) : français si elle est en français, anglais sinon. */
function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "fr" || saved === "en") return saved;
  } catch { /* stockage indisponible */ }
  return /^fr\b/i.test(navigator.language) ? "fr" : "en";
}
let current = initialLang();

export const lang = (): Lang => current;
export const locale = (): string => (current === "fr" ? "fr-FR" : "en-US");

/** Traduit un texte ; {0}, {1}… sont remplacés par les arguments. */
export function t(key: Key, ...args: (string | number)[]): string {
  return tAny(key).replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ""));
}
/** Traduit un texte venu d'une donnée gardée en cache ; inconnu, il reste tel quel. */
export function tAny(s: string): string { return current === "fr" ? s : dict[s] ?? s; }

/** Nombre en pourcentage : « 62 % » en français, « 62% » en anglais. */
export const percent = (n: string): string => (current === "fr" ? `${n} %` : `${n}%`);

// ───────────────────────── Textes affichés, retraduits au changement de langue ─────────────────────────

const said = new Map<string, () => string>();
/** Affiche un texte traduit dans l'élément `id` et le retraduira si la langue change. Clé vide = effacer. */
export function say(id: string, key: Key | "", ...args: (string | number)[]): void {
  const make = () => (key ? t(key, ...args) : "");
  said.set(id, make);
  document.getElementById(id)!.textContent = make();
}
/** Affiche un texte déjà rédigé (message reçu du programme). */
export function sayRaw(id: string, text: string): void {
  said.delete(id);
  document.getElementById(id)!.textContent = text;
}

/** Textes fixes de index.html, relevés avant toute modification de la page. */
const fixed: (() => void)[] = [];
export function collectPage(): void {
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const node = n as Text, src = node.data, key = clean(src);
    if (!dict[key]) continue;
    const [, before, after] = /^(\s*)[^]*?(\s*)$/.exec(src)!;
    fixed.push(() => { node.data = current === "fr" ? src : before + tAny(key) + after; });
  }
  for (const e of document.querySelectorAll<HTMLElement>("[title]")) {
    const src = e.title;
    if (dict[src]) fixed.push(() => { e.title = tAny(src); });
  }
  const title = document.title;
  fixed.push(() => { document.title = tAny(title); });
}

/** Remet toute la page fixe dans la langue courante. */
export function translatePage(): void {
  document.documentElement.lang = current;
  for (const f of fixed) f();
  for (const [id, make] of said) document.getElementById(id)!.textContent = make();
}

export function setLang(l: Lang): void {
  current = l;
  try { localStorage.setItem(LANG_KEY, l); } catch { /* choix non gardé */ }
}
