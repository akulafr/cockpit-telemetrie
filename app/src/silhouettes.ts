import type { VehicleFlightState } from "./types";

/** Silhouettes de vaisseaux vues de dessus, nez vers le haut. Dessins simplifiés faits à la main pour ce projet :
    ni image, ni modèle, ni tracé repris du jeu ou du SDK (licence, section 3).
    Repère : centre en 0,0, x vers la droite, y vers l'arrière, tout tient dans un rayon de 55.

    Un dessin est une suite de pièces séparées par « | », chacune précédée de son genre :
      c  contour à cheval sur l'axe : seule la moitié droite est écrite, de l'avant à l'arrière, le reste est son miroir
      p  pièce de droite, répétée à gauche
      s  pièce seule, pour les vaisseaux asymétriques
      h  trou à cheval sur l'axe (moitié droite écrite) ; q  trou répété des deux côtés ; t  trou seul
      o  rond : centre, puis rayon (roues) */
const DESSINS: Record<string, string> = {
  // Aegis
  avenger: "c 0,-50 1,-44 6,-38 8,-28 20,-8 30,12 34,24 31,34 10,46 8,50 0,50",
  eclipse: "c 0,-28 5,-21 14,-14 50,10 50,22 44,26 34,20 24,27 0,27|q 15,12 22,5 30,11 22,19",
  gladius: "c 0,-50 1,-40 5,-34 9,-28 17,-27 16,-22 10,-17 11,-8 17,4 36,14 38,4 40,6 41,24 37,24 29,30 25,34 26,48 20,50 10,50 9,44 0,43",
  hammerhead: "c 0,-50 14,-50 18,-44 18,-37 12,-33 12,-18 10,-14 18,-4 18,4 11,10 16,14 16,28 11,38 4,46 0,50|p 16,-44 27,-44 27,-36 16,-36|p 16,-5 28,-5 28,3 16,3",
  idris: "c 0,-50 6,-42 13,-28 13,-20 14,0 18,14 24,28 14,34 5,48 0,50|p 12,-20 18,-22 19,-6 13,-4|p 12,0 20,4 27,10 27,30 22,33 20,20 12,14",
  javelin: "c 0,-28 4,-30 5,-49 8,-50 12,-28 12,-4 11,8 20,16 20,20 12,22 12,50 3,50 3,32 0,32|p 11,24 24,24 24,38 12,40",
  reclaimer: "c 0,-50 6,-48 8,-34 14,-28 12,-24 9,-20 9,8 10,12 10,42 6,48 0,50|p 8,-26 22,-26 22,-28 32,-28 32,-9 22,-9 22,-14 8,-14|p 8,-1 17,-1 17,-6 25,-6 25,8 17,8 17,4 8,4",
  redeemer: "c 0,-50 5,-44 8,-28 11,-16 18,-13 21,-16 24,-12 23,20 19,20 18,-1 11,2 6,12 5,28 14,40 14,50 5,42 0,41",
  retaliator: "c 0,-50 4,-45 9,-38 19,-38 18,-34 11,-31 12,-26 7,-10 8,2 10,-6 16,-6 15,14 28,36 22,41 15,30 18,44 12,48 9,34 5,48 3,38 0,40",
  sabre: "c 0,-49 4,-46 5,-35 7,-43 9,-31 19,-19 17,-16 22,-16 21,-8 33,2 32,7 50,28 45,34 24,18 22,26 14,30 14,36 8,46 4,32 0,30|q 8,-27 14,-20 8,-18",
  firebird: "c 0,-49 5,-46 6,-36 14,-24 42,-3 44,4 30,14 14,38 6,44 4,49 0,50",
  tiburon: "c 0,-50 7,-45 16,-40 14,-34 12,-32 16,-24 15,-10 28,-3 28,4 14,6 10,12 16,14 16,28 10,38 3,46 0,50",
  vanguard: "c 0,-50 1,-38 5,-30 7,-22 12,-25 17,-24 18,-13 46,-2 46,4 19,4 18,22 28,44 18,50 12,26 10,12 5,14 3,30 0,32",
  // Anvil
  arrow: "c 0,-46 5,-44 7,-30 33,28 32,36 17,26 23,48 13,42 11,26 4,23 0,23",
  asgard: "c 0,-50 4,-49 5,-44 16,-36 21,-20 18,-8 32,-8 30,2 20,4 14,8 15,28 14,36 29,36 29,46 12,48 8,42 0,42|p 16,-26 22,-30 28,-30 28,-14 22,-14|p 12,8 26,8 27,2 35,2 35,24 28,24 26,16 14,20",
  carrack: "c 0,-50 4,-50 8,-38 10,-16 12,8 23,13 24,4 27,18 26,30 23,30 23,21 14,22 14,46 8,50 0,46",
  gladiator: "c 0,-41 4,-36 6,-27 11,-25 14,-12 26,-22 46,-6 44,0 26,8 22,20 32,20 34,24 26,27 27,48 17,40 14,24 10,22 4,44 0,45",
  hawk: "c 0,-38 4,-34 5,-27 16,-27 32,-16 48,1 47,5 24,-7 18,-4 22,4 20,37 14,37 11,-6 5,-6 4,32 0,33",
  hornet: "c 0,-50 4,-50 8,-31 20,-29 19,-20 14,-15 47,-6 47,3 32,3 33,8 29,9 16,4 17,50 12,46 11,42 0,42|h 0,30 5,30 7,18 10,18 9,39 0,39|p 41,-13 43,-13 43,-3 41,-3",
  hornetmk2: "c 0,-50 5,-49 7,-28 13,-26 14,-16 45,-2 45,6 22,6 31,14 28,17 14,10 15,26 20,48 12,50 12,44 0,43|h 0,28 5,28 8,18 10,40 0,40|p 35,-13 38,-13 38,0 35,0",
  hurricane: "c 0,-38 4,-34 8,-18 16,6 39,18 38,28 17,32 17,46 8,48 8,36 0,36|p 4,-50 7,-50 9,-16 6,-20",
  liberator: "c 0,-45 15,-45 18,-50 24,-36 25,10 28,12 28,28 22,30 22,50 10,50 10,46 0,46",
  lightning: "c 0,-48 5,-45 6,-49 12,-47 18,-14 30,-2 48,16 44,20 38,18 42,26 32,42 4,47 5,28 0,28|q 22,20 31,18 36,26 29,37 11,40 13,28",
  paladin: "c 0,-50 5,-49 7,-42 17,-28 21,-16 35,2 34,8 22,8 18,14 20,18 27,18 28,28 20,30 21,48 12,50 8,26 3,14 0,14",
  pisces: "c 0,-40 5,-40 7,-42 17,-42 21,-28 25,10 40,24 38,38 10,46 9,50 0,50|p 4,-50 7,-50 7,-38 4,-38",
  terrapin: "c 0,-46 8,-49 17,-42 24,-28 28,2 24,20 23,28 18,48 0,49|p 22,-23 36,-24 36,-12 22,-12|p 20,22 38,20 38,38 20,40",
  valkyrie: "c 0,-50 4,-49 6,-42 12,-42 18,-18 22,-10 35,2 37,-3 38,8 20,14 16,22 16,40 27,42 27,48 14,49 8,44 0,44|p 15,-24 22,-28 30,-28 30,-12 22,-12 17,-18|p 14,12 24,12 24,32 16,32",
  // Argo
  mole: "c 0,-49 7,-49 14,-28 15,-12 16,10 14,30 10,42 0,43|p 10,-36 17,-36 17,-20 12,-20|p 14,-12 25,-12 25,16 14,16|p 12,24 20,20 29,26 29,40 22,48 10,48 10,38",
  moth: "c 0,-44 6,-44 12,-28 14,-12 15,10 12,30 8,46 0,47|p 6,-50 10,-48 11,-34 6,-34|p 10,-32 16,-32 16,-16 12,-16|p 14,-10 24,-10 24,18 14,18|p 10,26 18,22 29,28 29,42 20,48 8,48",
  mpuv: "c 0,-50 9,-48 14,-34 12,-30 7,-28 8,-12 26,22 31,20 30,3 40,3 43,16 40,42 32,44 30,31 26,32 18,48 0,49",
  raft: "c 0,-50 8,-48 13,-36 16,-20 14,-8 21,0 21,22 23,42 14,48 0,46|p 13,-30 28,-30 28,-16 14,-16|p 18,20 29,20 29,34 18,34",
  srv: "c 0,-50 12,-48 13,-34 15,-20 13,-5 22,-6 26,6 26,46 16,46 8,26 5,10 2,44 0,48|p 12,-28 20,-28 20,-18 14,-18|p 24,4 34,4 34,14 24,14|p 24,34 34,34 34,42 24,42",
  // Banu, Consolidated Outland
  defender: "c 0,8 3,10 6,4 10,8 16,12 15,28 10,32 9,48 8,48 6,32 3,24 0,26|p 8,-49 16,-49 22,-20 14,14 11,12 13,-20",
  mustang: "c 0,-49 4,-49 6,-30 9,-14 18,-12 36,-21 39,-18 41,12 38,14 35,-8 18,8 17,24 31,42 28,44 15,34 13,50 8,50 8,34 0,34",
  nomad: "c 0,-52 3,-44 14,-44 27,-28 37,-9 31,10 27,4 18,26 25,50 20,48 13,34 11,43 0,45",
  // Crusader
  ares: "s 0,-42 3,-42 5,-38 7.5,-36.5 18,-24 34.5,-8.5 34.5,1 50,11 50,20 45,26.5 38,36.5 35,37 30.5,41.5 27,41.5 27,28 24,26.5 24,33 21,39 17,39 16.5,45 8,45 8,43 -8,43 -8,45 -16.5,45 -17,39 -21,39 -24,33 -24,26.5 -27,28 -27,41.5 -30.5,41.5 -35,37 -38,36.5 -45,26.5 -50,20 -50,11 -34.5,1 -34.5,-8.5 -18,-24 -7.5,-36.5 -5,-38 -3,-42|s 11.5,-45 12.5,-46 15,-46 16,-45 16,-20 11.5,-20",
  hercules: "c 0,-50 5,-44 14,-18 21,-14 31,-14 31,4 37,6 37,16 28,20 22,26 24,50 12,50 12,36 8,32 0,32",
  intrepid: "s -12,-49 -5,-49 -3,-26 8,-26 8,-41 12,-41 12,-30 15,-28 26,8 43,24 43,42 22,43 22,50 4,50 3,43 -3,43 -4,50 -22,50 -22,43 -43,42 -43,24 -24,8 -18,-20",
  spirit: "c 0,-50 5,-49 8,-30 11,-10 17,-16 22,-12 45,14 46,36 12,38 9,38 7,49 3,49 2,40 0,40",
  starrunner: "s -4,-49 5,-49 17,-42 26,-8 46,8 43,24 36,38 18,50 -16,50 -36,38 -44,24 -46,8 -28,-2 -22,-34 -14,-36 -6,-22",
  // Drake
  buccaneer: "c 0,-46 5,-44 8,-18 14,-6 28,-6 30,2 48,8 48,28 30,28 30,34 16,34 13,28 17,46 7,38 0,38",
  caterpillar: "c 0,-45 5,-45 5,22 7,28 6,50 1,50 0,40|p 3,-50 5,-50 5,-44 3,-44|p 5,29 10,27 15,28 15,42 9,42 5,34|s -16,2 -12,-1 -7,2 -4,6 -4,14 -7,14 -7,24 -16,22|s 4,3 20,14 20,5 21,18 4,17",
  clipper: "s -12,-26 -4,-26 -1,-12 1,-10 9,-10 9,-2 50,-4 50,6 16,14 9,12 9,16 3,16 -2,10 -5,27 -11,27 -14,12 -17,16 -22,16 -22,12 -50,8 -50,-3 -22,0 -22,-7 -17,-7 -14,-2 -14,-10",
  corsair: "s -16,-42 -8,-42 2,-4 8,0 8,5 30,16 50,24 50,29 8,24 1,28 -2,41 -20,41 -22,26 -32,24 -33,20 -48,22 -46,13 -33,8 -33,0 -25,0 -23,-10",
  cutlass: "c 0,-50 5,-44 6,-36 26,-42 26,-48 28,-48 29,-14 26,-14 26,-24 7,-22 13,-16 15,8 24,8 28,6 36,12 36,32 33,44 26,44 24,24 14,24 8,38 3,49 0,50",
  cutter: "c 0,-46 7,-44 14,-26 19,-12 19,10 12,34 18,48 8,42 0,44|p 18,-12 22,-16 30,-12 30,4 26,10 18,6",
  golem: "c 0,-50 8,-48 12,-28 10,-22 14,-10 12,2 8,6 12,20 14,40 8,50 0,50|p 9,14 16,8 24,8 24,30 18,34 11,28",
  golemox: "c 0,-50 8,-48 11,-28 10,-22 13,-10 20,-8 20,10 24,8 33,8 33,28 26,34 18,32 16,46 10,50 0,50|q 10,4 16,4 16,14 12,16",
  herald: "c 0,-49 3,-46 5,-28 12,-8 15,10 27,16 25,21 14,20 12,36 9,50 0,50",
  ironclad: "c 0,-42 10,-42 12,-49 17,-46 19,-34 19,30 18,48 12,50 0,50|s -26,8 -18,6 -18,28 -26,28",
  marauder: "c 0,-49 4,-47 6,-28 10,-6 20,-2 20,4 28,4 44,10 45,34 40,37 30,30 28,44 20,46 19,50 14,50 12,36 4,32 1,40 0,40",
  pitbull: "c 0,-50 7,-49 9,-26 17,-20 17,-42 21,-42 21,-18 24,-14 45,-4 45,12 18,14 18,24 25,26 22,36 14,38 13,50 0,50",
  vulture: "c 0,-6 9,-6 10,-50 20,-49 20,8 16,12 15,22 24,22 24,40 17,42 12,49 0,49",
  // Esperia et vanduul
  blade: "c 0,-32 3,-30 5,-16 14,-12 28,-14 38,-20 45,-42 47,-42 47,-20 36,-4 24,4 14,10 11,26 11,38 4,43 0,43",
  glaive: "c 0,-6 2,-12 4,-4 14,-2 23,-6 22,-46 28,-48 29,-20 31,-50 34,-48 46,-6 46,14 36,8 30,2 26,12 14,16 10,22 10,48 0,48",
  prowler: "c 0,-49 4,-42 5,-33 34,-30 36,-38 40,-32 46,-4 43,4 34,-20 20,-20 12,-10 7,14 5,27 8,38 18,37 19,43 13,48 4,42 1,26 0,26",
  scythe: "s -9,-12 -5,-12 -4,-2 4,2 13,-6 12,-44 18,-46 19,-20 21,-50 26,-44 37,-14 38,28 36,28 34,6 28,10 22,2 16,10 8,14 4,20 4,48 -16,48 -16,20 -26,14 -33,2 -34,-22 -30,-22 -28,-2 -22,6 -10,-2",
  stinger: "c 0,-38 4,-40 6,-30 14,-16 30,-22 41,-46 44,-42 46,-18 38,0 28,8 27,20 24,12 18,16 14,50 8,28 5,30 6,48 3,34 0,27",
  talon: "c 0,-50 4,-44 7,-32 13,-42 20,-38 23,-25 32,0 45,28 28,4 22,22 18,-2 12,-14 5,-4 2,10 0,11|p 8,-16 11,-16 10,50 7,50",
  // Gatac, Aopoa
  hyun: "c 0,-50 10,-50 16,-42 21,-38 31,2 28,8 22,-2 15,-16 8,38 8,48 5,50 0,50",
  khartu: "c 0,-28 3,-22 5,-14 8,-8 8,0 2,4 1.5,28 0,29|p 6,-34 8.5,-34 8.5,-8 6,-8|p 5,-6 10,-3 18.5,32 13,24 3,10|p 9,1 19,-1 28,-1 37,14 49,33 46,34 19,17 12,12 5,8",
  railen: "c 0,-48 4,-46 10,-39 24,-36 47,-21 49,-16 36,-5 27,-8 20,-2 19,30 10,40 7,48 0,48",
  tyilui: "c 0,-50 3,-49 8,-43 21,-41 44,-26 39,-21 33,-22 27,-9 20,-12 24,0 24,22 18,43 12,49 0,49",
  santokyai: "c 0,-48 2,-46 4,-34 12,-20 16,-14 20,-18 30,-18 44,-8 48,0 48,14 38,2 30,0 24,14 15,2 6,12 3,16 1,46 0,49",
  syulen: "c 0,-26 4,-25 7,-21 11,-24 46,-2 49,2 48,6 26,-2 19,0 28,7 14,8 17,12 9,18 9,26 0,27",
  // Grey's Market, Kruger
  basher: "c 0,-32 5,-32 6,-10 16,6 26,7 29,2 36,2 41,12 38,24 35,30 28,30 26,17 18,18 12,28 10,42 4,48 0,48|s -5,-50 -3,-50 -3,-30 -5,-30|s 3,-42 5,-42 5,-30 3,-30",
  shiv: "c 0,-49 4,-47 6,-34 18,-36 20,-28 20,2 12,6 18,22 26,20 37,20 39,30 36,42 28,42 26,31 18,34 12,42 4,44 2,50 0,50",
  merlin: "c 0,-50 4,-44 7,-32 6,-12 11,-6 14,6 32,8 32,16 12,20 5,26 6,30 10,34 7,48 0,49|q 4,-4 8,0 9,6 6,12 4,10",
  stingray: "c 0,-45 4,-42 8,-34 48,-2 48,6 28,8 20,6 8,16 3,18 2,40 0,45",
  wolf: "c 0,-50 3,-42 7,-14 9,0 16,2 16,-10 19,-18 22,-16 24,-2 24,10 9,12 6,16 10,24 10,30 5,34 3,46 0,50",
  // MISC, Mirai
  fortune: "c 0,-49 8,-48 10,-28 18,-28 20,-20 16,-14 8,-14 6,-8 6,8 14,12 15,18 30,16 31,34 20,36 15,34 13,48 0,49",
  freelancer: "c 0,-50 6,-46 8,-36 7,-28 8,-20 16,-20 15,-8 12,-8 12,2 14,0 20,0 21,20 30,28 31,48 24,50 22,40 19,43 12,40 8,48 0,49",
  fury: "c 0,-23 6,-22 8,-12 12,0 14,10 14,22 17,22 24,-36 28,-38 36,-4 34,10 38,46 14,48 13,28 8,40 8,47 0,48|p 33,-50 36,-50 38,-18 33,-14",
  guardian: "c 0,-21 3,-22 5,-14 12,0 14,-10 14,-49 21,-50 24,-14 33,6 33,14 24,34 28,44 22,50 14,48 12,32 4,40 0,40",
  hulla: "c 0,-50 5,-48 9,-43 9,-39 12,-38 12,-26 9,-24 13,-23 13,-14 19.5,-1 20,12 10,21 6,23 6,24 10,24 11,40 8,50 0,50",
  hullb: "c 0,-50 3,-49 11,-36 14.5,-34 14.5,-28 11,-26 11,-14 13,-4 17,6 17,14 15.5,15 17.5,16 17.5,19 16.5,20 16.5,38 12,48 10,50 0,50",
  hullc: "c 0,-49.5 3,-49 6,-46 8,-40 8.5,-10 8,8 10,14 14,18 19,26 19.5,41 16,46 11,46 9,40 7,46 3,50 0,50",
  prospector: "c 0,-49 7,-47 10,-36 12,-26 18,-26 18,-20 10,-16 14,-14 20,-10 20,8 14,11 15,17 30,17 30,34 20,36 14,34 10,49 0,49",
  razor: "c 0,-46 16,-48 17,-43 12,-42 6,-36 5,-27 12,-28 13,-22 10,-18 16,-10 16,10 17,26 34,34 33,38 14,42 14,48 0,49",
  reliant: "c 0,-50 0.8,-50 0.8,-41 5,-40 8,-34 9,-16 14,-8 17,0 17,31 11,48 0,48|p 16,-1 18,-6 27,-7 34,-2 34,4 32,21 19,21 16,10",
  starfarer: "c 0,-49 5,-48 7,-38 12,-44 16,-40 17,-30 22,-28 22,6 16,10 15,14 22,12 23,28 20,34 14,32 10,49 4,49 4,36 0,36",
  starlancer: "c 0,-50 4,-46 6,-38 9,-28 5,-18 10,-8 14,-8 20,-6 21,8 26,6 30,12 30,28 26,40 22,38 21,34 12,34 10,46 0,48",
  starlite: "c 0,-50 5,-48 10,-36 20,-34 23,-24 23,-12 20,10 21,23 26,20 31,26 31,42 26,42 20,36 14,42 10,50 0,50",
  // Origin
  serie100: "c 0,-49 5,-42 8,-30 12,-29 12,-25 10,-20 11,6 17,14 30,22 30,34 10,44 4,48 0,49",
  serie300: "c 0,-50 1,-42 5,-40 9,-22 11,2 30,20 30,28 7,50 0,50|q 11,15 14,15 26,25 13,35 10,28",
  o400i: "c 0,-50 2,-42 5,-20 7,-6 14,4 26,16 26,22 18,30 4,49 0,50",
  o600i: "c 0,-50.5 2.5,-50.5 4.7,-47 9,-37 10.4,-32.7 10.8,-28 15.4,-9.5 17,-4 19,-0.5 28.4,7 27.3,15.5 23.8,30.5 18,44.3 15.3,44.6 14,46.5 11,46.7 11.5,43 8,45.7 3.2,51 0,51",
  o85x: "c 0,-50 5,-48 14,-34 15,-18 10,0 14,8 38,10 36,16 20,26 16,30 22,34 20,40 8,46 4,50 0,50",
  o890: "c 0,-50 3,-44 14,-4 14,8 17,20 15,42 13,50 10,48 0,48",
  m50: "c 0,-50 3,-47 10,-41 10,-38 4,-40 5,-31 13,-26 15,2 46,8 46,10 24,26 16,26 14,44 0,50",
  m60: "c 0,-50 2.5,-49.5 3,-47.5 13,-49.5 12.5,-46.5 4,-43 8.5,-19 12.5,-16 13.5,2 16,12 45,7 42.5,12 39,19 20,31 15.5,30 15,35 11,39 11,50 1.5,50 1.5,44 0,44|p 31.5,0.5 33.5,0.5 33.5,12 31.5,12|p 25.5,3 27.5,3 27.5,12 25.5,12",
  m80: "c 0,-50 3,-42 7,-24 14,-14 20,12 27,26 27,38 18,50 12,50 12,44 7,38 4,44 0,40",
  // RSI
  apollo: "c 0,-49 8,-48 14,-34 22,-20 23,-12 17,12 24,14 29,10 34,15 33,20 42,34 41,35 32,26 30,40 26,50 24,34 15,26 12,50 0,50",
  auroramk1: "c 0,-49 6,-44 8,-32 9,-20 16,-17 15,-10 22,-8 22,10 18,30 19,36 8,38 5,48 2,50 0,42",
  auroramk2: "c 0,-42 4,-42 6,-28 17,-18 20,-6 48,35 46,38 17,8 18,14 15,26 10,37 0,38|q 8,20 12,14 14,20 9,32",
  constellation: "c 0,-49 5,-48 7,-38 14,-38 16,-30 15,-14 9,-12 8,-4 14,0 19,-2 21,4 22,20 20,34 17,48 13,50 10,42 0,42",
  constellationmk5: "c 0,-50 5,-49 9,-40 14,-26 22,-4 20,8 28,20 28,24 20,32 18,42 9,40 14,49 10,49 4,40 0,40",
  galaxy: "c 0,-45 1.2,-45 2.6,-50 6.8,-40 15,-20.5 22.5,2.5 24,8 23.7,16 19,22 14,28.5 13,34 12,42 9,42.5 6,41 0,41|p 21,3.5 25.5,3.5 25.5,8 22,8|p 24,24.5 25,33 20.5,37 18.5,44 17.5,50 16,50 15,47 10,45 10,34 16.5,31 18.5,29.5",
  mantis: "c 0,-50 5,-49 9,-36 26,-26 28,-14 16,6 16,18 26,20 27,30 22,44 17,50 12,30 10,16 8,30 5,34 0,34",
  meteor: "c 0,-49 5,-48 10,-34 17,-31 17,-41 21,-41 21,-29 26,-26 28,-14 20,0 17,12 26,20 27,28 22,40 16,50 14,38 10,14 6,32 0,33",
  perseus: "c 0,-49 3,-44 9,-24 15,-8 15,6 19,14 27,22 26,25 18,26 21,34 19,44 12,46 8,40 6,49 0,49",
  polaris: "c 0,-50 6,-48 10,-34 9,-26 14,-21 12,-18 18,8 22,18 24,30 23,46 14,48 10,46 8,50 0,50",
  salvation: "c 0,-48 5,-48 7,-34 12,-42 19,-42 24,-12 25,6 32,26 32,36 18,50 15,48 8,20 4,22 0,20|p 19,-50 23,-49 28,-24 28,-2 25,0 25,-24 21,-45 19,-45",
  scorpius: "c 0,-30 3,-30 5,-35 15,-12 18,-5 48,21 49,35 45,34 17,19 12,26 8,25 7,28 0,28",
  skylark: "c 0,-38 7,-38 8,-32 12,-50 14,-49 36,8 38,4 39,20 48,38 46,41 36,30 36,34 22,50 0,50",
  zeus: "c 0,-48 6,-48 8,-44 16,-12 20,14 28,20 37,38 36,41 20,36 13,50 8,44 0,45",
  // Motos volantes
  dragonfly: "c 0,-28 3.5,-28 3.5,-3 5,14 5,20 3,22 3,30 5,34 3,40 0,40|p 4,-50 13,-50 13,-21 14.5,-20 14.5,-14 9,-13 8,-8 5,-8 4,-14|p 2,-16 6,-16 6,-10 2,-10|p 3,-2 9.5,-1 9.5,1.5 3,3|p 5.5,26 15.5,26 15.5,50 5.5,50|p 2,30 7,30 7,36 2,36",
  hoverquad: "c 0,-48 3.5,-48 12,-46 15,-30 10,-7 4.5,3 8,4 8,15 14,27 7.5,46 0,46|p 15,-50 26,-34 18.5,-18 13,-26 12,-42|p 18.5,18 25.5,34 15.5,50 11,42 12,25",
  nox: "c 0,-50 2,-50 3.5,-48 8.3,-24 7,-4 8.3,8 12.5,18 12.5,25 5,47 4,45 7,30 4,30 2,48 0,50",
  pulse: "c 0,-50 2.7,-50 2.7,-34 5,-33 7.4,-26 9,-6 8.3,24 7.4,36 4.5,45 1,50 0,50|p 6,-15 13.4,-16 13.4,-13 6,-11|p 6,19 13,18 13,20.5 10,21 9.5,25 6,25",
  x1: "c 0,-50 0.7,-50 0.7,-40 1.5,-38 6.5,-25 5,-42 10.5,-19 12,4 11,26 9,50 7.5,50 3.5,23 0,23",
};

/** Début du class_name du jeu, une ligne par famille : « ANVL_Hornet » vaut pour toutes ses variantes.
    Du plus précis au plus général quand deux débuts se recouvrent. */
const FAMILLES: [string, string][] = [
  ["AEGS_Avenger", "avenger"], ["AEGS_Eclipse", "eclipse"], ["AEGS_Gladius", "gladius"], ["AEGS_Hammerhead", "hammerhead"],
  ["AEGS_Idris", "idris"], ["AEGS_Javelin", "javelin"], ["AEGS_Reclaimer", "reclaimer"], ["AEGS_Redeemer", "redeemer"],
  ["AEGS_Retaliator", "retaliator"], ["AEGS_Sabre_Comet", "sabre"], ["AEGS_Sabre_Firebird", "firebird"],
  ["AEGS_Sabre_Peregrine", "firebird"], ["AEGS_Sabre_Raven", "firebird"], ["AEGS_Sabre", "sabre"],
  ["AEGS_Tiburon", "tiburon"], ["AEGS_Vanguard", "vanguard"],
  ["ANVL_Arrow", "arrow"], ["ANVL_Asgard", "asgard"], ["ANVL_C8_Pisces", "pisces"], ["ANVL_C8R_Pisces", "pisces"], ["ANVL_C8X_Pisces", "pisces"],
  ["ANVL_Carrack", "carrack"], ["ANVL_Gladiator", "gladiator"], ["ANVL_Hawk", "hawk"], 
  ["ANVL_Hornet_F7_Mk2", "hornetmk2"], ["ANVL_Hornet_F7A_Mk2", "hornetmk2"], ["ANVL_Hornet_F7C_Mk2", "hornetmk2"], ["ANVL_Hornet_F7CM_Mk2", "hornetmk2"], ["ANVL_Hornet_F7CR_Mk2", "hornetmk2"], ["ANVL_Hornet_F7CS_Mk2", "hornetmk2"], ["ANVL_Hornet", "hornet"],
  ["ANVL_Hurricane", "hurricane"], ["ANVL_Liberator", "liberator"], ["ANVL_Lightning", "lightning"], ["ANVL_Paladin", "paladin"],
  ["ANVL_Terrapin", "terrapin"], ["ANVL_Valkyrie", "valkyrie"],
  ["ARGO_MOLE", "mole"], ["ARGO_MOTH", "moth"], ["ARGO_MPUV", "mpuv"], ["ARGO_RAFT", "raft"], ["ARGO_SRV", "srv"],
  ["BANU_Defender", "defender"], ["CNOU_Mustang", "mustang"], ["CNOU_Nomad", "nomad"],
  ["CRUS_Intrepid", "intrepid"], ["CRUS_Spirit", "spirit"], ["CRUS_Star_Runner", "starrunner"], ["CRUS_Starfighter", "ares"], ["CRUS_Starlifter", "hercules"],
  ["DRAK_Buccaneer", "buccaneer"], ["DRAK_Caterpillar", "caterpillar"], ["DRAK_Clipper", "clipper"], ["DRAK_Corsair", "corsair"],
  ["DRAK_Cutlass", "cutlass"], ["DRAK_Cutter", "cutter"], ["DRAK_Golem_OX", "golemox"], ["DRAK_Golem", "golem"], ["DRAK_Herald", "herald"],
  ["DRAK_Ironclad", "ironclad"], ["DRAK_Marauder", "marauder"], ["DRAK_Pitbull", "pitbull"], ["DRAK_Vulture", "vulture"],
  ["ESPR_Prowler", "prowler"], ["ESPR_Talon", "talon"],
  ["GAMA_Hyun", "hyun"], ["GAMA_Railen", "railen"], ["GAMA_Syulen", "syulen"], ["GAMA_Tyilui", "tyilui"],
  ["GLSN_Basher", "basher"], ["GLSN_Shiv", "shiv"],
  ["KRIG_L21_Wolf", "wolf"], ["KRIG_L22_AlphaWolf", "wolf"], ["KRIG_P52", "merlin"], ["KRIG_P72", "merlin"], ["KRIG_S65", "stingray"],
  ["MISC_Fortune", "fortune"], ["MISC_Freelancer", "freelancer"], ["MISC_Fury", "fury"], ["MISC_Hull_A", "hulla"], ["MISC_Hull_B", "hullb"],
  ["MISC_Hull_C", "hullc"], ["MISC_Prospector", "prospector"], ["MISC_Razor", "razor"], ["MISC_Reliant", "reliant"],
  ["MISC_Starfarer", "starfarer"], ["MISC_Starlancer", "starlancer"], ["MISC_Starlite", "starlite"], ["MRAI_Guardian", "guardian"],
  ["ORIG_100i", "serie100"], ["ORIG_125a", "serie100"], ["ORIG_135c", "serie100"], ["ORIG_300i", "serie300"], ["ORIG_315p", "serie300"],
  ["ORIG_325a", "serie300"], ["ORIG_350r", "serie300"], ["ORIG_400i", "o400i"], ["ORIG_600i", "o600i"], ["ORIG_85X", "o85x"],
  ["ORIG_890Jump", "o890"], ["ORIG_m50", "m50"], ["ORIG_m60", "m60"], ["ORIG_m80", "m80"],
  ["RSI_Apollo", "apollo"], ["RSI_Aurora_GS", "auroramk1"], ["RSI_Aurora_Mk2", "auroramk2"], ["RSI_Constellation_Mk5", "constellationmk5"],
  ["RSI_Constellation", "constellation"], ["RSI_Galaxy", "galaxy"], ["RSI_Hermes", "apollo"], ["RSI_Mantis", "mantis"], ["RSI_Meteor", "meteor"],
  ["RSI_Perseus", "perseus"], ["RSI_Polaris", "polaris"], ["RSI_Salvation", "salvation"], ["RSI_Scorpius", "scorpius"],
  ["RSI_Skylark", "skylark"], ["RSI_Zeus", "zeus"],
  ["VNCL_Blade", "blade"], ["VNCL_Glaive", "glaive"], ["VNCL_Scythe", "scythe"], ["VNCL_Stinger", "stinger"],
  ["CNOU_HoverQuad", "hoverquad"], ["DRAK_Dragonfly", "dragonfly"], ["MRAI_Pulse", "pulse"], ["ORIG_X1", "x1"], ["XIAN_Nox", "nox"],
  ["XIAN_Scout", "khartu"], ["XNAA_SanTokYai", "santokyai"],
];

type Pts = number[][];
const miroir = (p: Pts): Pts => p.map(([x, y]) => [-x, y]);
const entier = (p: Pts): Pts => [...p, ...miroir(p).reverse()];
const trace = (p: Pts, c: number): string => "M" + p.map(([x, y]) => `${c + x} ${c + y}`).join("L") + "Z";

/** Vaisseaux dont les ailes se replient, et vaisseaux dont les bras de fret s'ouvrent (série Hull). */
const AILES = new Set("arrow auroramk2 clipper corsair hawk hyun khartu mustang railen reliant santokyai scorpius stingray syulen talon tyilui vanguard".split(" "));
const BRAS = new Set(["hulla", "hullb", "hullc"]);

/** Clé du dessin de ce modèle, ou null s'il n'en a pas. */
export const cleSilhouette = (className: string): string | null =>
  FAMILLES.find(([debut]) => className === debut || className.startsWith(debut + "_"))?.[1] ?? null;

export interface Voyant { piece: "ailes" | "bras"; etat: "ouvert" | "plie" | "mouvement" | "inconnu"; deduit: boolean; }
/** Voyant « ailes pliées », ou null si ce vaisseau ne change pas de forme.
    À vérifier en jeu : l'API ne dit pas quels vaisseaux remplissent « transformation » ; on suppose que « deployed » y veut dire ouvert.
    Quand elle manque, les ailes sont déduites du train (sorti = pliées, confirmé par CIG pour le Clipper seulement). Rien ne permet de déduire les bras. */
export function voyantAiles(className: string, vol: VehicleFlightState | null | undefined): Voyant | null {
  const cle = cleSilhouette(className) ?? "";
  const piece = AILES.has(cle) ? "ailes" : BRAS.has(cle) ? "bras" : null;
  if (!piece) return null;
  const etat = (s: string | null | undefined, sorti: Voyant["etat"], rentre: Voyant["etat"]): Voyant["etat"] =>
    s === "deployed" ? sorti : s === "retracted" ? rentre : s === "deploying" || s === "retracting" ? "mouvement" : "inconnu";
  const direct = etat(vol?.transformation, "ouvert", "plie");
  if (direct !== "inconnu" || piece === "bras") return { piece, etat: direct, deduit: false };
  return { piece, etat: etat(vol?.gear, "plie", "ouvert"), deduit: true };
}

/** Silhouette SVG centrée sur (c, c), ou null si ce modèle n'a pas de dessin.
    Les contours passent dessous et les remplissages dessus : seul le bord de l'ensemble reste visible, sans couture entre les pièces. */
export function silhouetteVaisseau(className: string, c: number): string | null {
  const dessin = DESSINS[cleSilhouette(className) ?? ""];
  return dessin ? dessine(dessin, c) : null;
}

/** SVG d'un dessin écrit comme dans DESSINS. */
export function dessine(dessin: string, c: number): string {
  const pieces: string[] = [];
  let trous = "";
  for (const morceau of dessin.split("|")) {
    const [genre, ...reste] = morceau.split(" ");
    const p = reste.map((xy) => xy.split(",").map(Number));
    if (genre === "c") pieces.push(trace(entier(p), c));
    else if (genre === "p") pieces.push(trace(p, c), trace(miroir(p), c));
    else if (genre === "s") pieces.push(trace(p, c));
    else if (genre === "o") { const [[x, y], [r]] = p; pieces.push(`M${c + x - r} ${c + y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`); }
    else if (genre === "t") trous += trace(p, c);
    else if (genre === "h") trous += trace(entier(p), c);
    else trous += trace(p, c) + trace(miroir(p), c);
  }
  // Les trous se découpent dans la première pièce, toujours la coque.
  pieces[0] += trous;
  const calque = (classe: string): string => pieces.map((d) => `<path class="${classe}" fill-rule="evenodd" d="${d}"/>`).join("");
  return `<g class="sh-vaisseau">${calque("sh-bord")}${calque("sh-plein")}</g>`;
}
