/** Silhouettes des véhicules au sol, dessinées à la main pour ce projet (mêmes règles et même écriture que silhouettes.ts).
    De profil, nez à gauche : à la taille affichée, les vues de dessus sont toutes des rectangles à roues. L'ATLS est de face.
    Tout tient dans 100 de large (100 de haut pour l'ATLS), centré sur 0,0. */
import { dessine } from "./silhouettes";

const DESSINS: Record<string, string> = {
  hm6: "s -50,-2 -44,-7 -22,-10 -20,-14 -7,-15 -6,-12 9,-11 11,-12 39,-13 50,-7 50,9 44,10 -8,12 -41,12 -46,7 -46,3|o -31,8 7|o -17,8 7|o 23,8 7|o 36,8 7",
  csv: "s -50,3 -41,2 -38,-20 -42,-24 -38,-23 -1,-23 0,-17 7,-16 7,-11 50,-10 49,5 45,8 45,13 -50,11|o -20,12 12|o 21,12 12",
  mule: "s -45,-4 -46,-23 -48,-26 -26,-28 -25,-31 -6,-33 13,-31 15,-28 48,-28 50,-23 50,12 -43,16 -49,21 -50,18 -45,2|o -29,18 14|o 2,18 14|o 33,18 14",
  mdc: "s -50,-2 -35,-18 -30,-20 10,-19 19,-10 32,-10 27,-15 13,-16 13,-20 27,-21 35,-22 35,-27 40,-27 40,-22 44,-21 43,-14 39,-10 50,-6 50,-2 46,3 42,15 -49,14 -49,4|o -34,15 12|o 30,15 12",
  mtc: "s -50,-3 -35,-17 -31,-21 -23,-22 -23,-25 9,-25 10,-23 45,-23 49,-20 50,-6 47,2 43,14 -49,13 -49,4|o -35,14 12|o 30,14 12",
  ptv: "s -45,3 -38,0 -36,-8 -27,-20 3,-28 5,-26 -20,-14 -26,-6 -17,2 -12,10 10,6 18,-4 17,-15 21,-22 24,-22 39,-8 39,-6 43,-6 43,6 47,15 50,16 45,20 -23,20 -50,17 -45,12|o -36,18 10|o 36,18 10",
  roc: "s -12,3 0,-4 -4,-16 3,-18 26,-18 42,-13 43,-6 38,0 41,6 32,7 24,10 9,13 0,12 -3,7|s -50,-18 -35,-18 -33,-20 -18,-19 -16,-13 -12,-5 -6,-3 -6,3 -15,3 -17,-3 -21,-11 -35,-11 -36,-15 -50,-15|o -11,10 9|o 41,10 9",
  rocds: "s -42,-15 -19,-13 -15,-9 -12,-18 -9,-21 6,-21 8,-24 26,-24 27,-20 38,-18 41,-12 42,-1 32,1 14,4 3,15 -11,18 -28,16 -29,11 -11,4 -14,-3 -23,1 -28,-2 -19,-6 -23,-9 -42,-10|o -39,13 11|o 15,13 11|o 39,13 11",
  stv: "s -43,-3 -40,-7 -18,-9 -1,-23 2,-22 -14,-7 -6,0 -1,7 14,6 18,-7 17,-16 21,-20 23,-16 26,-16 28,-22 32,-24 49,-19 44,-10 50,-5 50,5 47,11 49,18 -42,16 -50,13 -48,10 -42,12 -42,8|o -28,13 11|o 36,13 11",
  utv: "s -50,2 -47,-4 -25,-8 -21,-20 2,-24 4,-28 7,-24 12,-22 13,-12 49,-12 50,-1 46,3 46,16 -25,16 -47,9|o -38,17 11|o 27,17 11|t -19,-6 -17,-17 8,-20 9,-3 -1,4 -11,0",
  lynx: "s -50,-1 -39,-16 1,-20 40,-19 46,-14 50,-9 50,0 47,11 -36,12 -48,6 -46,2|o -28,9 11|o 11,9 11|o 37,9 11",
  ursa: "s -50,-4 -42,-15 -37,-20 -21,-20 -6,-22 39,-21 50,-14 50,-3 48,8 -18,13 -46,10 -46,2 -50,-1|o -31,10 12|o 11,10 12|o 38,10 12",
  cyclone: "s -50,-5 -44,-7 -22,-9 -15,-6 -11,-1 -4,-1 5,-14 -10,-14 -12,-17 -1,-20 23,-20 44,-13 46,-9 40,-7 26,-7 20,4 32,14 2,15 -22,8 -25,2 -50,-2|o -37,8 13|o 37,8 13",
  raptor: "s -41,-20 -39,-24 -30,-27 -30,-30 -22,-30 -20,-27 46,-28 50,-26 50,8 44,19 -31,18 -31,30 -50,30 -42,17|o -10,21 8|o 39,21 8",
  pelican: "s -50,-26 -47,-28 -27,-30 -26,-32 -19,-32 -17,-28 -12,-5 -7,-4 -2,2 50,3 50,6 46,7 46,14 35,27 -26,22 -34,19 -49,18|o -17,24 9|o 35,24 9",
  nova: "s -50,9 -40,8 -10,-3 -22,-7 -41,-7 -41,-11 -22,-11 1,-14 8,-14 14,-18 7,-19 7,-21 23,-21 24,-18 32,-19 43,-15 50,-9 50,-4 46,-2 48,5 35,20 34,21 -43,21 -49,14",
  storm: "s -50,12 -40,0 -23,-7 -8,-10 -7,-13 -34,-13 -34,-16 -11,-18 4,-18 7,-15 -1,-12 7,-8 31,-9 46,2 50,6 44,15 19,17 7,13 -6,13 -23,18 -45,17",
  stormaa: "s -50,12 -43,3 -25,-4 -8,-7 -4,-18 29,-11 33,-6 42,-1 50,8 45,17 20,18 8,14 -5,14 -22,18 -45,17",
  atls: "c 0,-46 8,-46 9,-42 16,-44 16,-49 25,-50 25,-16 31,-14 31,-6 22,-4 18,-9 16,-18 16,-33 11,-30 11,-12 13,-1 16,5 15,23 14,44 16,50 2,50 3,44 3,8 0,4",
};

/** Identifiant contenu dans le nom du siège, comme dans vehicles.ts. Le plus précis d'abord.
    Le jeu ne distingue pas les HM6 (Ballista, Centurion, Spartan, Auxilia) : même dessin.
    GRIN_MFC et MISC_Raptor sont des noms de modèle : leur siège n'a jamais été relevé en jeu. */
const MODELES: [string, string][] = [
  ["ANVL_Ballista", "hm6"], ["ANVL_Centurion", "hm6"], ["ANVL_Spartan", "hm6"], ["ANVL_Auxilia", "hm6"],
  ["ARGO_ATLS", "atls"], ["ARGO_CSV", "csv"], ["DRAK_Mule", "mule"],
  ["GRIN_ROC_DS", "rocds"], ["GRIN_ROC", "roc"], ["GRIN_STV", "stv"], ["GRIN_UTV", "utv"], ["GRIN_PTV", "ptv"], ["GRIN_Greycat", "ptv"],
  ["GRIN_MDC", "mdc"], ["GRIN_MTC", "mtc"], ["GRIN_MXC", "mtc"], ["GRIN_MFC", "mtc"],
  ["MISC_Raptor_Cargo", "pelican"], ["MISC_Raptor", "raptor"], ["RSI_Lynx", "lynx"], ["RSI_Ursa", "ursa"],
  ["TMBL_Cyclone", "cyclone"], ["TMBL_Nova", "nova"], ["TMBL_Storm_AA", "stormaa"], ["TMBL_Storm", "storm"],
];

/** Silhouette du véhicule dont `siege` est un siège (ou le class_name), avec son viewBox au plus près ; null s'il n'a pas de dessin. */
export function silhouetteVehicule(siege: string): { svg: string; cadre: string } | null {
  const s = `_${siege.toLowerCase()}_`;
  const cle = MODELES.find(([id]) => s.includes(`_${id.toLowerCase()}_`))?.[1];
  if (!cle) return null;
  let x = 0, y = 0;
  for (const piece of DESSINS[cle].split("|")) {
    const [genre, ...p] = piece.split(" "), r = genre === "o" ? Number(p.pop()) : 0;
    for (const xy of p) { const [px, py] = xy.split(",").map(Number); x = Math.max(x, Math.abs(px) + r); y = Math.max(y, Math.abs(py) + r); }
  }
  return { svg: dessine(DESSINS[cle], 0), cadre: `${-x - 3} ${-y - 3} ${2 * x + 6} ${2 * y + 6}` };
}
