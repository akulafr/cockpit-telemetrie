/// <reference types="vite/client" />
// Ajouts de la version 2, par-dessus la 1.4.2. Chacun est indépendant : le retirer de TOUS (ou de VITE_AJOUTS, au build) le fait
// disparaître de l'app sans toucher aux autres.

const TOUS = "alertes,sons,journal,serveur,vol,mode";
export type Ajout = "alertes" | "sons" | "journal" | "serveur" | "vol" | "mode";
const on = new Set((import.meta.env.VITE_AJOUTS ?? TOUS).split(","));
export const has = (a: Ajout): boolean => on.has(a);
