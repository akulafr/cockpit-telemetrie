// Depuis app/ : node catalogue-armes.mjs [commit scunpacked-data]
// Mise à jour manuelle uniquement. Aucun accès réseau au lancement du tableau de bord.
import { writeFile } from "node:fs/promises";
const revision = process.argv[2] ?? "997c6a2e221c432ab8dfd43cbbca640b4e2e8494";
if (!/^[0-9a-f]{40}$/i.test(revision)) throw Error("Commit GitHub attendu");
const source = "https://raw.githubusercontent.com/StarCitizenWiki/scunpacked-data/" + revision + "/ship-items.json";
const response = await fetch(source);
if (!response.ok) throw Error(String(response.status));
const items = await response.json();

function catalogue(items) {
  const types = new Set(["WeaponGun", "WeaponMining", "WeaponDefensive", "EMP", "Missile", "MissileLauncher", "GroundVehicleMissileLauncher", "Bomb", "BombLauncher"]);
  const entries = new Map();
  for (const {className, type, name, size} of items) {
    if (!types.has(type) || !className || !name || /placeholder|^[@<]/i.test(name.trim())) continue;
    const key = className.toLowerCase();
    let label = name.trim().replace(/\s+/g, " ");
    if (type === "WeaponGun") label = label.replace(/ Cannon$/, "");
    if (Number.isInteger(size) && size > 0 && !/\bS\d+\b/i.test(label)) label += " · S" + size;
    if (entries.has(key) && entries.get(key) !== label) throw Error("Classe ambiguë " + key);
    entries.set(key, label);
  }
  if (!entries.get("amrs_lasercannon_s2")?.startsWith("Omnisky VI") || entries.size < 198) throw Error("Catalogue incomplet");
  return Object.fromEntries([...entries].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0));
}

const data = { source, armes: catalogue(items) };
await writeFile(new URL("./src/catalogue-armes.json", import.meta.url), JSON.stringify(data, null, 2) + "\n");
