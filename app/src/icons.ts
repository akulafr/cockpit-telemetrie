// Icônes des voyants, de l'énergie et de l'IFCS, dessinées pour ce projet (aucune ne vient du jeu ni du SDK ; certaines
// reprennent l'idée de l'écran d'énergie du jeu, jamais son tracé : la licence du SDK l'interdit).
// Trait seul, sur une grille de 24 × 24. Un même système garde la même icône dans les voyants et dans l'énergie.

const SHIELD = "M12 3l8 3v6c0 4.8-3.6 7.8-8 9-4.4-1.2-8-4.2-8-9V6z";
const PATHS = {
  light: "M13 5.5v13a6.5 6.5 0 0 1 0-13zM16.5 7.5l4.5-1.5M16.5 12H21.5M16.5 16.5l4.5 1.5M6.5 12H3",
  power: "M13.5 2.5L5 14h6l-.8 7.5L19 10h-6z",
  hit: "M12 2l2.2 6.2L20 5l-3.2 5.8L22 13l-5.5.9L18.5 20l-5-3.3L11 22l-1.5-5.8L4 18.5l2.7-5L2 11.5l5.4-1.3L5 5l5 2.7z",
  weapon: "M9.8 17.5V7.5c0-2 .8-3.6 2.2-5 1.4 1.4 2.2 3 2.2 5v10zM3.3 19.5v-7c0-1.7.6-3 1.7-4.2 1.1 1.2 1.7 2.5 1.7 4.2v7zM17.3 19.5v-7c0-1.7.6-3 1.7-4.2 1.1 1.2 1.7 2.5 1.7 4.2v7zM9.8 21h4.4",
  thruster: "M3.5 8.5L7 12l-3.5 3.5M8.5 6.5L14 12l-5.5 5.5M13.5 4.5L21 12l-7.5 7.5",
  shield: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 6.5l4.5 1.7v3.5c0 2.8-2 4.6-4.5 5.5-2.5-.9-4.5-2.7-4.5-5.5V8.2z",
  cooler: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5c-1-2-.5-4.2 1.5-5M13.5 12c2-1 4.2-.5 5 1.5M12 13.5c1 2 .5 4.2-1.5 5M10.5 12c-2 1-4.2.5-5-1.5",
  quantum: "M12 22A10 3.8 90 1 0 12 2A10 3.8 90 1 0 12 22zM20.66 17A10 3.8 30 1 0 3.34 7A10 3.8 30 1 0 20.66 17zM3.34 17A10 3.8 150 1 0 20.66 7A10 3.8 150 1 0 3.34 17zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
  radar: "M6 16.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14",
  proximity: "M4 10.5v3M7.5 8a6 6 0 0 1 0 8M11 5a10 10 0 0 1 0 14M20 4v16M20 7l-3 0M20 17l-3 0",
  life: "M12 20.5C6 16.5 3 13 3 9a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 4-3 7.5-9 11.5zM6.5 12H9l1.5-3 2.5 5.5 1.5-2.5h3",
  antigravity: "M12 15.5V4M7.5 8.5L12 4l4.5 4.5M4 20h16",
  coupled: "M12 5l4 13-4-2.5L8 18zM1.5 12h5M4.3 9.7L6.6 12l-2.3 2.3M22.5 12h-5M19.7 9.7L17.4 12l2.3 2.3",
  cruise: "M5.5 18.5a9 9 0 1 1 13 0M12 13l4.5-4.5M4 12.5h2M12 4.5v2M18 12.5h2",
  gsafe: `${SHIELD}M15 9.7a3.6 3.6 0 1 0 .3 3.3h-2.8`,
  esp: "M12 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 12 3zM12 7.4V15M7.5 15h9l2 5.5h-13zM3 5.2h3.5M17.5 5.2H21",
  limiter: "M3 12h12M10.5 7.5L15 12l-4.5 4.5M20 4v16",
  stability: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 12h6M15.5 12h6M12 4v4.5",
  // Tuyère tournée vers le bas et son jet.
  vtol: "M8 3h8v5l2 4.5H6L8 8zM8 8h8M8 16v3M12 16v5M16 16v3",
  gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10.3 3h3.4l.5 2.6 2 1.1 2.5-.9 1.7 3-2 1.7v3l2 1.7-1.7 3-2.5-.9-2 1.1-.5 2.6h-3.4l-.5-2.6-2-1.1-2.5.9-1.7-3 2-1.7v-3l-2-1.7 1.7-3 2.5.9 2-1.1z",
  log: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3.5",
  // Sas à deux panneaux, choix de Kevin.
  doorClosed: "M7 2.5h10L21.5 7v10L17 21.5H7L2.5 17V7zM12 2.5V8l-2.5 2.5v3L12 16v5.5M12 8l2.5 2.5v3L12 16",
  doorOpen: "M7 2.5h10L21.5 7v10L17 21.5H7L2.5 17V7zM8.5 2.5V8l-2 2.5v3l2 2.5v5.5M15.5 2.5V8l2 2.5v3l-2 2.5v5.5",
  // Port d'arme : le canon entre deux mâchoires, une serrée et une écartée, car le jeu ne donne pas l'état.
  port: "M10 21V8.5L12 3l2 5.5V21zM2.5 8.5h5v3H10M2.5 17.5h5v-3H10M18 8l3.5 3.5V15L18 18.5",
  locked: "M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2.5",
  unlocked: "M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 7.6-1.8M12 15v2.5",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3.2 2",
  star: "M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.8l6-.7z",
  coin: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5l4 4.5-4 4.5-4-4.5z",
  pin: "M12 21.5c4-5 6.5-8.3 6.5-11.5a6.5 6.5 0 0 0-13 0c0 3.2 2.5 6.5 6.5 11.5zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
} as const;

export type Icon = keyof typeof PATHS;
export const icon = (name: Icon): string =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
