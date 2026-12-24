// Véhicules au sol (roues, chenilles, gravlev, exosquelettes) reconnus par le nom du siège occupé.
// Le jeu n'envoie pas toujours l'état du véhicule, mais le siège porte son identifiant : "ANVL_Spartan_SCItem_Seat_Driver_1019…".
// Dans les fichiers du jeu, aucun de ces sièges n'est partagé avec un vaisseau. Les variantes d'un même modèle
// partagent souvent leur siège (Cyclone RN, RC, TR…) : on affiche alors le modèle, sans deviner la variante.
// L'Auxilia envoie le siège du Spartan (relevé en jeu le 24 décembre 2026) : les deux noms sont affichés.

export type GroundKind = "ground" | "gravlev" | "boat";
export interface GroundVehicle { name: string; kind: GroundKind; }

/** Identifiant dans le nom du siège → nom affiché. Le plus précis d'abord (ROC_DS avant ROC). */
const MODELS: [string, string, GroundKind][] = [
  ["ANVL_Ballista", "Anvil Ballista", "ground"], ["ANVL_Centurion", "Anvil Centurion", "ground"], ["ANVL_Spartan", "Anvil Spartan / Auxilia", "ground"],
  ["ARGO_ATLS_GEO", "Argo ATLS GEO", "ground"], ["ARGO_ATLS_IKTI", "Argo ATLS IKTI", "ground"], ["ARGO_ATLS", "Argo ATLS", "ground"],
  ["ARGO_CSV", "Argo CSV", "ground"], ["DRAK_Mule", "Drake Mule", "ground"],
  ["GRIN_ROC_DS", "Greycat ROC-DS", "ground"], ["GRIN_ROC", "Greycat ROC", "ground"], ["GRIN_STV", "Greycat STV", "ground"],
  ["GRIN_UTV", "Greycat UTV", "ground"], ["GRIN_PTV", "Greycat PTV", "ground"], ["GRIN_Greycat", "Greycat PTV", "ground"],
  ["GRIN_MDC", "Greycat MDC", "ground"], ["GRIN_MTC", "Greycat MTC", "ground"], ["GRIN_MXC", "Greycat MTC", "ground"],
  ["RSI_Lynx", "RSI Lynx", "ground"], ["RSI_Ursa", "RSI Ursa", "ground"],
  ["TMBL_Cyclone", "Tumbril Cyclone", "ground"], ["TMBL_Nova", "Tumbril Nova", "ground"],
  ["TMBL_Storm_AA", "Tumbril Storm AA", "ground"], ["TMBL_Storm", "Tumbril Storm", "ground"],
  ["CNOU_HoverQuad", "C.O. HoverQuad", "gravlev"], ["DRAK_Dragonfly", "Drake Dragonfly", "gravlev"], ["MRAI_Pulse", "Mirai Pulse", "gravlev"],
  ["ORIG_X1", "Origin X1", "gravlev"], ["XIAN_Nox", "Aopoa Nox", "gravlev"],
];

/** Véhicule au sol dont `seat` est un siège, ou null (vaisseau, tourelle, siège fixe, debout). */
export function groundSeat(seat: string | null | undefined): GroundVehicle | null {
  if (!seat || !/seat/i.test(seat)) return null;
  const s = `_${seat.toLowerCase()}_`;
  for (const [id, name, kind] of MODELS) if (s.includes(`_${id.toLowerCase()}_`)) return { name, kind };
  // Véhicule sorti après cette liste : seuls les véhicules au sol ont un siège « Driver », les vaisseaux ont « Pilot ».
  const m = /^[A-Z]{3,4}_(.+?)_(?:SCItem_)?Seat(?:Dashboard)?_Driver(?:_|$)/i.exec(seat);
  return m ? { name: m[1].replace(/_/g, " "), kind: "ground" } : null;
}

export const isGroundType = (type: string): type is GroundKind => type === "ground" || type === "gravlev" || type === "boat";
