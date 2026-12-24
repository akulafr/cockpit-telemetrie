/** Silhouettes de vaisseaux vues de dessus, nez vers le haut. Dessins simplifiés faits à la main pour ce projet :
    ni image, ni modèle, ni tracé repris du jeu ou du SDK (licence, section 3).
    Repère : centre en 0,0, x vers la droite, y vers l'arrière, tout tient dans un rayon de 55.
    Seule la moitié droite est écrite, l'autre est son miroir. */
interface Dessin {
  /** Contour de la coque, de l'avant à l'arrière, commencé et fini sur l'axe. */
  coque: string;
  /** Pièces détachées de l'axe (nacelles, bras), dessinées des deux côtés. */
  paires?: string[];
  /** Traits intérieurs : verrière sur l'axe (moitié droite). */
  verriere?: string;
}

const DESSINS: Record<string, Dessin> = {
  avenger: {
    coque: "0,-48 5,-42 9,-26 12,-6 20,4 36,8 45,18 45,32 38,27 25,30 14,34 17,48 8,38 0,40",
    paires: ["10,14 22,16 11,24"], verriere: "0,-26 4,-16 4,-2 0,6",
  },
  hornet: {
    coque: "0,-46 7,-46 8,-26 21,-28 24,-10 46,-8 46,-15 49,-15 49,-1 26,9 17,16 18,46 0,46",
    paires: ["0,28 11,28 12,40 0,40"], verriere: "0,-24 4,-22 5,-8 0,-4",
  },
  mustang: {
    coque: "0,-48 5,-43 10,-18 13,2 40,-28 46,-26 45,-14 26,14 28,30 38,48 23,42 14,42 12,30 5,34 0,36",
    verriere: "0,-34 4,-26 5,-8 0,0",
  },
  khartu: {
    coque: "0,-50 2,-37 5,-28 5,-2 2,10 1.5,47 0,48",
    paires: ["5,-16 16,-24 27,-18 27,-7 41,18 24,8 15,-1 5,-6", "7,2 11,2 21,28 9,14"],
  },
  reliant: {
    coque: "0,-15 7,-14 11,-8 22,-10 50,-3 54,2 36,10 18,13 13,20 0,21",
    verriere: "0,-9 4,-7 4,1 0,3",
  },
  vulture: {
    coque: "0,6 15,7 19,18 36,22 36,36 21,37 17,45 0,46",
    paires: ["26,-46 46,-46 45,-28 33,19 19,16"], verriere: "0,11 8,12 8,20 0,21",
  },
  guardian: {
    coque: "0,-18 6,-15 8,-6 17,0 17,16 11,20 9,34 0,37",
    paires: ["22,-46 36,-46 45,-26 33,42 15,40 18,-4"], verriere: "0,-13 4,-10 4,-3 0,0",
  },
  stinger: {
    coque: "0,-26 4,-19 6,-8 14,-3 26,-9 45,-32 39,-8 24,14 10,24 8,34 4,26 0,27",
    verriere: "0,-14 3,-6 0,2",
  },
  fortune: {
    coque: "0,-46 12,-44 19,-35 22,-14 20,8 14,16 14,36 8,43 0,43",
    paires: ["23,-14 36,-16 39,-4 36,6 22,3", "16,18 40,14 41,30 33,35 16,31"], verriere: "0,-39 9,-37 13,-22 0,-18",
  },
  scorpius: {
    coque: "0,-22 5,-24 9,-46 14,-26 18,-13 48,-6 45,1 24,4 48,32 42,36 18,18 13,16 5,26 0,24",
    verriere: "0,-14 4,-11 4,1 0,5",
  },
};

/** Début du class_name du jeu (« ANVL_Hornet_F7CM_Mk2 »), une ligne par famille : les variantes partagent le dessin. */
const FAMILLES: [string, string][] = [
  ["AEGS_Avenger", "avenger"], ["ANVL_Hornet", "hornet"], ["CNOU_Mustang", "mustang"], ["XIAN_Scout", "khartu"],
  ["MISC_Reliant", "reliant"], ["DRAK_Vulture", "vulture"], ["MRAI_Guardian", "guardian"], ["VNCL_Stinger", "stinger"],
  ["MISC_Fortune", "fortune"], ["RSI_Scorpius", "scorpius"],
];

const points = (s: string): number[][] => s.split(" ").map((p) => p.split(",").map(Number));
const trace = (pts: number[][], c: number): string => "M " + pts.map(([x, y]) => `${c + x} ${c + y}`).join(" L ") + " Z";
const miroir = (pts: number[][]): number[][] => pts.map(([x, y]) => [-x, y]);
/** Forme fermée à cheval sur l'axe : la moitié droite, puis son miroir en remontant. */
const entier = (s: string): number[][] => { const p = points(s); return [...p, ...miroir(p).reverse()]; };

/** Tracé SVG du vaisseau centré sur (c, c), ou null si ce modèle n'a pas encore de dessin. */
export function silhouetteVaisseau(className: string, c: number): string | null {
  const cle = FAMILLES.find(([debut]) => className === debut || className.startsWith(debut + "_"))?.[1];
  const d = cle ? DESSINS[cle] : undefined;
  if (!d) return null;
  const formes = [trace(entier(d.coque), c)];
  for (const p of d.paires ?? []) formes.push(...(p.startsWith("0,") ? [trace(entier(p), c)] : [trace(points(p), c), trace(miroir(points(p)), c)]));
  if (d.verriere) formes.push(trace(entier(d.verriere), c));
  return `<path class="sh-ship" fill-rule="evenodd" d="${formes.join(" ")}"/>`;
}
