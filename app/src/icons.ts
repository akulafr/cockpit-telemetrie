// Icônes des voyants, de l'énergie et de l'IFCS, dessinées pour ce projet (aucune ne vient du jeu ni du SDK).
// Trait seul, sur une grille de 24 × 24. Un même système garde la même icône dans les voyants et dans l'énergie.

const SHIELD = "M12 3l8 3v6c0 4.8-3.6 7.8-8 9-4.4-1.2-8-4.2-8-9V6z";
const PATHS = {
  power: "M13.5 2.5L5 14h6l-.8 7.5L19 10h-6z",
  weapon: "M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 2v6M12 16v6M2 12h6M16 12h6",
  thruster: "M8.5 3h7l2.5 8H6zM8.5 14c0 3.5 3.5 4 3.5 7.5 0-3.5 3.5-4 3.5-7.5",
  shield: SHIELD,
  emitter: "M12 7l4.2 1.6v3.6c0 2.6-1.8 4.2-4.2 5-2.4-.8-4.2-2.4-4.2-5V8.6zM4.8 6a10.5 10.5 0 0 0 0 12M19.2 6a10.5 10.5 0 0 1 0 12",
  cooler: "M12 2v20M3.34 7l17.32 10M20.66 7L3.34 17M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3.4 10.4l3.4-.9-.9-3.4M20.6 13.6l-3.400.9.9 3.4M20.6 10.4l-3.4-.9.9-3.4M3.4 13.6l3.400.9-.9 3.4",
  quantum: "M12 5l7 7-7 7M6 5l7 7-7 7M2 12h6",
  radar: "M12 3a9 9 0 1 0 9 9M12 7.5a4.5 4.5 0 1 0 4.5 4.5M12 12l7-7",
  proximity: "M4 10.5v3M7.5 8a6 6 0 0 1 0 8M11 5a10 10 0 0 1 0 14M20 4v16M20 7l-3 0M20 17l-3 0",
  hit: "M12 2l2.2 6.2L20 5l-3.2 5.8L22 13l-5.500.9L18.5 20l-5-3.3L11 22l-1.5-5.8L4 18.5l2.7-5L2 11.5l5.4-1.3L5 5l5 2.7z",
  missile: "M12 2c2 2 3 4 3 7v9H9V9c0-3 1-5 3-7zM9 12.5l-4 4V20l4-2M15 12.5l4 4V20l-4-2M12 18v4",
  life: "M12 20.5C6 16.5 3 13 3 9a4.7 4.7 0 0 1 9-2 4.7 4.7 0 0 1 9 2c0 4-3 7.5-9 11.5zM6.5 12H9l1.5-3 2.5 5.5 1.5-2.5h3",
  gravity: "M12 3v11.5M7.5 10l4.5 4.5 4.5-4.5M4 20h16",
  antigravity: "M12 15.5V4M7.5 8.5L12 4l4.5 4.5M4 20h16",
  coupled: "M9.5 14.5l5-5M11 7l2-2a4.24 4.24 0 0 1 6 6l-2 2M13 17l-2 2a4.24 4.24 0 0 1-6-6l2-2",
  cruise: "M5.5 18.5a9 9 0 1 1 13 0M12 13l4.5-4.5M4 12.5h2M12 4.5v2M18 12.5h2",
  gsafe: `${SHIELD}M15 9.7a3.6 3.6 0 1 0 .3 3.3h-2.8`,
  esp: "M12 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 12 3zM12 7.4V15M7.5 15h9l2 5.5h-13zM3 5.2h3.5M17.5 5.2H21",
  limiter: "M3 12h12M10.5 7.5L15 12l-4.5 4.5M20 4v16",
  stability: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2.5 12h6M15.5 12h6M12 4v4.5",
} as const;

export type Icon = keyof typeof PATHS;
export const icon = (name: Icon): string =>
  `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
