// Icônes des voyants, de l'énergie et de l'IFCS, dessinées pour ce projet (aucune ne vient du jeu ni du SDK ; certaines
// reprennent l'idée de l'écran d'énergie du jeu, jamais son tracé : la licence du SDK l'interdit).
// Trait seul, sur une grille de 24 × 24. Un même système garde la même icône dans les voyants et dans l'énergie.

const SHIELD = "M12 3l8 3v6c0 4.8-3.6 7.8-8 9-4.4-1.2-8-4.2-8-9V6z";
const PATHS = {
  power: "M13.5 2.5L5 14h6l-.8 7.5L19 10h-6z",
  weapon: "M9.8 17.5V7.5c0-2 .8-3.6 2.2-5 1.4 1.4 2.2 3 2.2 5v10zM3.3 19.5v-7c0-1.7.6-3 1.7-4.2 1.1 1.2 1.7 2.5 1.7 4.2v7zM17.3 19.5v-7c0-1.7.6-3 1.7-4.2 1.1 1.2 1.7 2.5 1.7 4.2v7zM9.8 21h4.4",
  thruster: "M3.5 8.5L7 12l-3.5 3.5M8.5 6.5L14 12l-5.5 5.5M13.5 4.5L21 12l-7.5 7.5",
  shield: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 6.5l4.5 1.7v3.5c0 2.8-2 4.6-4.5 5.5-2.5-.9-4.5-2.7-4.5-5.5V8.2z",
  emitter: "M4 20h16M12 16.5v3.5M8 16a4 4 0 0 1 8 0M4.5 16a7.5 7.5 0 0 1 15 0M12 5V3M5.5 7.5L4 6M18.5 7.5L20 6",
  cooler: "M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5c-1-2-.5-4.2 1.5-5M13.5 12c2-1 4.2-.5 5 1.5M12 13.5c1 2 .5 4.2-1.5 5M10.5 12c-2 1-4.2.5-5-1.5",
  quantum: "M12 22A10 3.8 90 1 0 12 2A10 3.8 90 1 0 12 22zM20.66 17A10 3.8 30 1 0 3.34 7A10 3.8 30 1 0 20.66 17zM3.34 17A10 3.8 150 1 0 20.66 7A10 3.8 150 1 0 3.34 17zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z",
  radar: "M6 16.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM5 11a8 8 0 0 1 8 8M5 5a14 14 0 0 1 14 14",
  proximity: "M4 10.5v3M7.5 8a6 6 0 0 1 0 8M11 5a10 10 0 0 1 0 14M20 4v16M20 7l-3 0M20 17l-3 0",
  hit: "M12 2l2.2 6.2L20 5l-3.2 5.8L22 13l-5.5.9L18.5 20l-5-3.3L11 22l-1.5-5.8L4 18.5l2.7-5L2 11.5l5.4-1.3L5 5l5 2.7z",
  missile: "M12 2c2 2 3 4 3 7v9H9V9c0-3 1-5 3-7zM9 12.5l-4 4V20l4-2M15 12.5l4 4V20l-4-2M12 18v4",
  life: "M12 20.5C6 16.5 3 13 3 9a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 4-3 7.5-9 11.5zM6.5 12H9l1.5-3 2.5 5.5 1.5-2.5h3",
  gravity: "M12 3v11.5M7.5 10l4.5 4.5 4.5-4.5M4 20h16",
  antigravity: "M12 15.5V4M7.5 8.5L12 4l4.5 4.5M4 20h16",
  coupled: "M12 5l4 13-4-2.5L8 18zM1.5 12h5M4.3 9.7L6.6 12l-2.3 2.3M22.5 12h-5M19.7 9.7L17.4 12l2.3 2.3",
  cruise: "M5.5 18.5a9 9 0 1 1 13 0M12 13l4.5-4.5M4 12.5h2M12 4.5v2M18 12.5h2",
  gsafe: `${SHIELD}M15 9.7a3.6 3.6 0 1 0 .3 3.3h-2.8`,
  esp: "M12 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 12 3zM12 7.4V15M7.5 15h9l2 5.5h-13zM3 5.2h3.5M17.5 5.2H21",
  limiter: "M3 12h12M10.5 7.5L15 12l-4.5 4.5M20 4v16",
  stability: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 12h6M15.5 12h6M12 4v4.5",
  gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10.3 3h3.4l.5 2.6 2 1.1 2.5-.9 1.7 3-2 1.7v3l2 1.7-1.7 3-2.5-.9-2 1.1-.5 2.6h-3.4l-.5-2.6-2-1.1-2.5.9-1.7-3 2-1.7v-3l-2-1.7 1.7-3 2.5.9 2-1.1z",
} as const;

export type Icon = keyof typeof PATHS;
export const icon = (name: Icon): string =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
