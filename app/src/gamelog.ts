// Game.log : destination choisie sur la carte du jeu et blueprints reçus, que l'API ne donne pas.
// La lecture se fait dans src-tauri/src/gamelog.rs. Pour la retirer : ces deux fichiers et leurs appels.

import { noteBlueprints } from "./journal";
import { BODY_CODES } from "./starmap";
import type { TelemetryFrame } from "./types";

interface Reading { chosen: { at: string; body: string | null; name: string | null } | null; blueprints: { at: string; name: string }[]; }
type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

const EVERY_MS = 1000, LOCAL = /^(https?:\/\/)?(127\.0\.0\.1|localhost|\[::1\])(:|$)/i;
let chosen: Reading["chosen"] = null, spent = "", busy = false, readAt = -EVERY_MS;

export function gamelogStop(): void { chosen = null; }

/** À chaque trame reçue du jeu. Le fichier n'est lu que si le jeu tourne sur ce PC, une fois par seconde. */
export function gamelogFrame(f: TelemetryFrame, address: string, dir: string, invoke: Invoke): void {
  // Un saut lancé clôt le choix : le jeu ne l'écrit pas toujours, et la destination suivante peut être tout autre.
  if (chosen && f.vehicle.state.quantum_travel?.state === "traveling") spent = chosen.at;
  const now = performance.now();
  if (busy || now - readAt < EVERY_MS || !LOCAL.test(address)) return;
  busy = true; readAt = now;
  invoke<Reading>("gamelog_read", { dir })
    .then((r) => { chosen = r.chosen; noteBlueprints(r.blueprints); })
    .catch(() => { chosen = null; })
    .finally(() => { busy = false; });
}

/** Dernier lieu choisi sur la carte du jeu, si son nom est connu. Ce n'est pas forcément la cible du vaisseau : une cible
 *  prise directement dans le viseur n'est pas écrite dans le fichier. À afficher comme tel. */
export function chosenOnMap(): string | null {
  if (!chosen || chosen.at === spent) return null;
  return chosen.name ?? (chosen.body && BODY_CODES[chosen.body]) ?? null;
}
