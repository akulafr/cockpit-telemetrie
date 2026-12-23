// Textures des planètes et des lunes, calculées par l'app (aucune image du jeu).
// Ce sont des évocations : couleurs et type de monde inspirés de Star Citizen, relief inventé. Une côte ou un
// cratère dessiné ici ne correspond à rien en jeu ; seuls les lieux affichés par-dessus ont une vraie position.

type Look = {
  type: "rock" | "gas" | "city";
  ramp: string[];        // couleurs du sol, du plus bas au plus haut
  sea?: [number, string]; // part basse du relief couverte (0 à 1) et sa couleur
  caps?: number;         // calotte claire au pôle, taille de 0 à 1
  clouds?: number;       // couverture nuageuse, de 0 à 1
  craters?: number;      // densité de cratères, de 0 à 1
  air?: string;          // couleur de l'atmosphère, sur le bord
};

const LOOKS: Record<string, Look> = {
  // Stanton
  Hurston: { type: "rock", ramp: ["#5a4028", "#8a6238", "#a98450", "#6e5a40", "#b8a078"], sea: [0.3, "#2c4650"], clouds: 0.3, air: "#d8a868" },
  Arial: { type: "rock", ramp: ["#4a2a20", "#7c4630", "#a4684a", "#c49070"], craters: 0.6, air: "#d89070" },
  Aberdeen: { type: "rock", ramp: ["#5c4a1c", "#8c7428", "#b89c3c", "#d8c470"], craters: 0.3, air: "#d8c860" },
  Magda: { type: "rock", ramp: ["#4c4440", "#746860", "#968678", "#b8a898"], craters: 0.6, air: "#b0a8a0" },
  Ita: { type: "rock", ramp: ["#40382e", "#6a5a48", "#8c7a62", "#ac9a80"], craters: 0.7, air: "#a89880" },
  Crusader: { type: "gas", ramp: ["#c88a70", "#e6b48c", "#f0d0b0", "#d8a0a0", "#b4889c", "#f4dcc4"], air: "#ffc8b0" },
  Cellin: { type: "rock", ramp: ["#3c4040", "#606664", "#848a84", "#a8aca2"], craters: 0.8, air: "#a0b0b0" },
  Daymar: { type: "rock", ramp: ["#6a4c30", "#96704a", "#ba9468", "#d4b48a"], craters: 0.5, air: "#d8b080" },
  Yela: { type: "rock", ramp: ["#50626e", "#84979f", "#b4c4ca", "#dce6ea"], craters: 0.5, air: "#a8d0e8" },
  ArcCorp: { type: "city", ramp: ["#48607e", "#6c829e", "#94a0b6", "#bcbccb"], air: "#a8dcff" },
  Lyria: { type: "rock", ramp: ["#4c5460", "#78828e", "#a4aeb8", "#d0d8de"], craters: 0.6, air: "#a0b8d0" },
  Wala: { type: "rock", ramp: ["#3c4c48", "#607870", "#869c90", "#b0c0b0"], craters: 0.6, air: "#90c0a8" },
  microTech: { type: "rock", ramp: ["#4c5c54", "#8498a0", "#c4d2da", "#eef4f8"], sea: [0.32, "#28506e"], caps: 0.6, clouds: 0.45, air: "#90d0ff" },
  Calliope: { type: "rock", ramp: ["#5c6c78", "#92a4b0", "#c4d0d8", "#eaf0f4"], craters: 0.3, air: "#a8d8f8" },
  Clio: { type: "rock", ramp: ["#50646c", "#88a0a4", "#bccccc", "#e8eeee"], sea: [0.35, "#244c60"], air: "#90d0e8" },
  Euterpe: { type: "rock", ramp: ["#54606c", "#8c9aa8", "#bcc8d4", "#e4ecf4"], craters: 0.6, air: "#a0c0f0" },
  // Pyro
  "Pyro I": { type: "rock", ramp: ["#241814", "#48302a", "#6c4a3c", "#8c6450"], craters: 0.7, clouds: 0.2, air: "#ff7838" },
  Monox: { type: "rock", ramp: ["#5a3c20", "#8c6030", "#b48848", "#d0ac70"], craters: 0.3, clouds: 0.15, air: "#e8b060" },
  Bloom: { type: "rock", ramp: ["#44464c", "#747a80", "#a4b0b4", "#d4e0e4"], sea: [0.25, "#34505c"], caps: 0.4, clouds: 0.3, air: "#b0d8e8" },
  "Pyro IV": { type: "rock", ramp: ["#38302c", "#5c5048", "#847264", "#a89484"], craters: 0.9, air: "#c09880" },
  "Pyro V": { type: "gas", ramp: ["#5c7830", "#8ca03c", "#c0c058", "#e0d488", "#74903c", "#a8b04c"], air: "#c8e070" },
  Ignis: { type: "rock", ramp: ["#4c2418", "#80402a", "#a86440", "#c88c60"], craters: 0.5, air: "#ff9858" },
  Vatra: { type: "rock", ramp: ["#443830", "#6c5c4c", "#948068", "#b8a488"], craters: 0.6, air: "#d0b088" },
  Adir: { type: "rock", ramp: ["#585850", "#848478", "#acaca0", "#d0d0c4"], craters: 0.7, air: "#c8c8b0" },
  Fairo: { type: "rock", ramp: ["#4c5460", "#76808c", "#a0aab4", "#ccd4dc"], craters: 0.7, air: "#a8b8d0" },
  Fuego: { type: "rock", ramp: ["#583018", "#8c5428", "#b8803c", "#d8ac64"], craters: 0.5, air: "#f0a850" },
  Vuur: { type: "rock", ramp: ["#401c18", "#6c302a", "#94503e", "#b87c60"], craters: 0.6, air: "#f08060" },
  Terminus: { type: "rock", ramp: ["#3c4438", "#606c54", "#8c9478", "#b8bca0"], craters: 0.4, clouds: 0.25, air: "#a8c890" },
  // Nyx
  "Nyx I": { type: "rock", ramp: ["#40403c", "#68685c", "#8c9078", "#b0b498"], sea: [0.2, "#304850"], clouds: 0.25, air: "#a0c0c8" },
  "Nyx II": { type: "gas", ramp: ["#a08c48", "#c4b064", "#dccc8c", "#b09c58"], air: "#e8dc90" },
  "Nyx III": { type: "gas", ramp: ["#5c88b0", "#84b0cc", "#acd0e0", "#6c98c0"], air: "#a0d8ff" },
};
const DEFAULT: Look = { type: "rock", ramp: ["#404448", "#686e74", "#90969c", "#b8bec4"], craters: 0.5 };

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

type Noise = (x: number, y: number, z: number) => number;

/** Bruit lisse 3D entre 0 et 1, stable pour une graine donnée. */
function noise3(seed: number): Noise {
  const perm = new Uint8Array(512), val = new Float32Array(256);
  let s = (seed % 2147483646) + 1; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 256; i++) { perm[i] = i; val[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const x0 = X & 255, y0 = Y & 255, z0 = Z & 255, z1 = (Z + 1) & 255, y1 = (Y + 1) & 255, x1 = (X + 1) & 255;
    const a = perm[perm[x0] + y0], b = perm[perm[x1] + y0], c = perm[perm[x0] + y1], d = perm[perm[x1] + y1];
    const lo = (val[perm[a + z0]] * (1 - u) + val[perm[b + z0]] * u) * (1 - v) + (val[perm[c + z0]] * (1 - u) + val[perm[d + z0]] * u) * v;
    const hi = (val[perm[a + z1]] * (1 - u) + val[perm[b + z1]] * u) * (1 - v) + (val[perm[c + z1]] * (1 - u) + val[perm[d + z1]] * u) * v;
    return lo * (1 - w) + hi * w;
  };
}

/**
 * Ville-planète : le jour, un damier de quartiers gris-bleu et rosés sous des voiles crème ; la nuit, des lumières
 * dorées en grappes, avec des avenues en anneaux et en étoile autour de quelques grands centres.
 */
function cityPainter(n: Noise, fbm: (x: number, y: number, z: number, o: number) => number, ramp: number[][], air: number[],
  sunX: number, sunY: number, S: number): (x: number, y: number, z: number) => [number, number, number] {
  const hash = (i: number, j: number, k: number) => { let h = (i * 374761393 + j * 668265263 + k * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // Pâtés de maisons : rangées décalées de rectangles, à l'échelle `f`.
  const block = (u: number, v: number, f: number, k: number) => { const j = Math.floor(v * f), w = 0.5 + hash(j, k, 5); return hash(Math.floor(u * f * w + hash(j, k, 9) * 7), j, k); };
  const hubs = [[-0.32, 0.3], [0.38, 0.12], [0.02, -0.42], [0.55, -0.4], [-0.6, -0.25], [0.2, 0.62], [-0.1, 0.02], [0.72, 0.3]];
  const ca = Math.cos(0.62), sa = Math.sin(0.62), fine = S > 200;
  return (x, y, z) => {
    // Projection stéréographique : les quartiers restent carrés jusqu'au bord.
    const px = x / (1 + z), py = y / (1 + z), u = px * ca + py * sa + 9, v = py * ca - px * sa + 9;
    const zone = fbm(x * 3, y * 3, z * 3, 4);
    let t = 0.22 * block(u, v, 26, 1) + 0.36 * block(u, v, 70, 2) + 0.42 * block(v, u, 170, 3);
    t = Math.max(0, Math.min(0.9999, (t - 0.5) * 1.25 + 0.5 + (zone - 0.5) * 0.9)) * (ramp.length - 1);
    const k = Math.floor(t), f = t - k;
    const c = [0, 1, 2].map((i) => ramp[k][i] + (ramp[k + 1][i] - ramp[k][i]) * f) as [number, number, number];
    const mix = (q: number[], a: number) => { for (let i = 0; i < 3; i++) c[i] += (q[i] - c[i]) * a; };
    // Quartiers rosés, regroupés par régions.
    mix([196, 124, 136], smooth(0.42, 0.62, fbm(x * 4 + 8, y * 4, z * 4, 3)) * smooth(0.4, 0.8, 0.45 * block(u, v, 50, 4) + 0.55 * block(v, u, 140, 6)) * 0.7);
    // Voiles crème étirés en tourbillon, déchiquetés par les quartiers.
    const sw = 1.4 * z, cx = x * Math.cos(sw) - y * Math.sin(sw), cy = x * Math.sin(sw) + y * Math.cos(sw);
    const veil = fbm(cx * 2.6 + 20, cy * 4.4, z * 3, 6) * 0.72 + 0.28 * fbm(cx * 26, cy * 48, z * 26, 2) + (block(u, v, 150, 7) - 0.5) * 0.07;
    mix([244, 230, 220], smooth(0.47, 0.66, veil) * 0.8);
    const sun = x * sunX + y * sunY + z * 0.35, day = smooth(-0.12, 0.42, sun), rim = 1 - z;
    mix(air, 0.12 + 0.6 * smooth(0.45, 1, rim)); // brume bleue, plus dense au bord
    for (let i = 0; i < 3; i++) c[i] = c[i] * (0.05 + 1.02 * day) + 5 * (1 - day);
    if (day < 0.75) {
      // Côté nuit
      // Points fins, d'éclats inégaux, serrés au cœur des grappes et rares ailleurs.
      const dense = smooth(0.4, 0.74, fbm(x * 6 + 3, y * 6, z * 6, 5)), spot = block(u, v, fine ? 330 : 40, 8);
      let l = smooth(1 - 0.6 * dense - 0.03, 1.02, spot) * (0.45 + 0.75 * dense) + 0.1 * dense;
      for (const [hx, hy] of hubs) {
        const dx = px - hx, dy = py - hy, d = Math.hypot(dx, dy);
        if (d > 0.17) continue;
        const near = (1 - d / 0.17) ** 1.5, a = Math.atan2(dy, dx), ring = smooth(0.78, 1, Math.cos(d * 330)), ray = smooth(1 - 0.0012 / (d * d + 0.002), 1, Math.cos(a * 8 + hx * 9));
        const lit = smooth(0.15, 0.8, block(u, v, 240, 11)); // tronçons éclairés par endroits seulement
        l = Math.max(l, near * Math.max(ring * 0.75, ray) * lit * 0.9, 0.8 * Math.exp(-d * 60));
      }
      l *= (1 - day / 0.75) * (1 - 0.5 * smooth(0.6, 1, rim));
      c[0] += 250 * l; c[1] += 180 * l; c[2] += 84 * l;
    }
    return c;
  };
}

/** Peint un astre vu de son pôle nord, ligne par ligne : chaque `yield` rend la main pour ne pas figer la carte. */
function* paint(cv: HTMLCanvasElement, name: string, sunX: number, sunY: number): Generator<void> {
  const S = cv.width, ctx = cv.getContext("2d")!, look = LOOKS[name] ?? DEFAULT;
  let seed = 7; for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const n = noise3(seed), oct = S > 200 ? 6 : 3;
  const fbm = (x: number, y: number, z: number, o: number) => {
    let v = 0, a = 0.5, t = 0;
    for (let i = 0; i < o; i++) { v += a * n(x, y, z); t += a; a *= 0.52; x = x * 2.03 + 11.3; y = y * 2.03 + 5.7; z = z * 2.03 + 3.1; }
    return v / t;
  };
  const ramp = look.ramp.map(rgb), sea = look.sea && rgb(look.sea[1]), air = look.air ? rgb(look.air) : null;
  // Cratères : centres sur l'hémisphère visible, avec un fond sombre et un rebord clair.
  let s2 = seed % 2147483646 + 1; const rnd = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
  const craters = Array.from({ length: Math.round((look.craters ?? 0) * 60) }, () => {
    const a = rnd() * 2 * Math.PI, r = Math.sqrt(rnd()) * 0.97;
    return { x: r * Math.cos(a), y: r * Math.sin(a), z: Math.sqrt(1 - r * r), r: 0.012 + 0.09 * rnd() ** 4 };
  });
  const city = look.type === "city" ? cityPainter(n, fbm, ramp, air!, sunX, sunY, S) : null;
  const row = ctx.createImageData(S, 1), px = row.data;
  for (let j = 0; j < S; j++) {
    const y = 1 - (2 * j + 1) / S;
    const near = craters.filter((c) => Math.abs(c.y - y) < c.r * 1.4);
    for (let i = 0; i < S; i++) {
      const x = (2 * i + 1) / S - 1, r2 = x * x + y * y, o = i * 4;
      if (r2 >= 1) { px[o + 3] = 0; continue; }
      const z = Math.sqrt(1 - r2), r = Math.sqrt(r2);
      if (city) {
        const c = city(x, y, z);
        px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255 * Math.min(1, (1 - r) * S / 2);
        continue;
      }
      let R: number, G: number, B: number, shade = 1;
      let h: number;
      if (look.type === "gas") {
        // Vue du pôle, les bandes nuageuses sont des anneaux ondulés.
        const w = fbm(x * 3, y * 3, z * 3, oct) - 0.5;
        h = 0.5 + 0.5 * Math.sin((Math.acos(z) * 9) + w * 2.2); h = h * 0.8 + 0.2 * fbm(x * 9, y * 9, z * 9, 3);
      } else {
        const w = fbm(x * 1.7 + 4, y * 1.7, z * 1.7, 3);
        h = smooth(0.28, 0.72, fbm(x * 2.4 + w * 1.6, y * 2.4 + w * 1.6, z * 2.4, oct));
      }
      const wet = sea && h < look.sea![0];
      if (wet) { [R, G, B] = sea; shade = 0.75 + 0.25 * (h / look.sea![0]); }
      else {
        const p = Math.min(0.9999, Math.max(0, h)) * (ramp.length - 1), k = Math.floor(p), f = p - k, a = ramp[k], b = ramp[k + 1];
        R = a[0] + (b[0] - a[0]) * f; G = a[1] + (b[1] - a[1]) * f; B = a[2] + (b[2] - a[2]) * f;
        for (const c of near) {
          const d = Math.hypot(c.x - x, c.y - y, c.z - z) / c.r;
          if (d < 1.3) shade *= d < 0.85 ? 0.78 : 1 + 0.25 * (1 - Math.abs(d - 1) / 0.3);
        }
      }
      if (look.caps) { const c = smooth(1 - look.caps * 0.45, 1, z + (h - 0.5) * 0.12) * 0.85; R += (240 - R) * c; G += (246 - G) * c; B += (250 - B) * c; }
      if (look.clouds) {
        const c = smooth(1 - look.clouds, 1.25 - look.clouds, 0.25 + fbm(x * 3 + 20, y * 3, z * 5, oct)) * 0.6;
        R += (232 - R) * c; G += (232 - G) * c; B += (232 - B) * c;
      }
      // Lumière venant de l'étoile du système, dans le plan de la carte ; le côté nuit reste lisible.
      const light = 0.3 + 0.8 * smooth(-0.55, 0.9, x * sunX + y * sunY + z * 0.35);
      shade *= light;
      R *= shade; G *= shade; B *= shade;
      if (air) { const e = smooth(0.82, 1, r) * 0.6 * light; R += (air[0] - R) * e; G += (air[1] - G) * e; B += (air[2] - B) * e; }
      px[o] = R; px[o + 1] = G; px[o + 2] = B;
      px[o + 3] = 255 * Math.min(1, (1 - r) * S / 2); // bord adouci
    }
    ctx.putImageData(row, 0, j);
    if ((j & 3) === 3) yield;
  }
}

const SMALL = 96, LARGE = 1024, KEEP = 5; // une grande texture pèse 4 Mo : on ne garde que les dernières vues
const small = new Map<string, HTMLCanvasElement>(), large = new Map<string, HTMLCanvasElement>();
let job: { name: string; cv: HTMLCanvasElement; it: Generator<void> } | null = null;

/** Texture prête pour ce rayon à l'écran (pixels réels). La grande se prépare en tâche de fond, la petite sert d'attente. */
export function bodyTexture(name: string, x: number, y: number, rPx: number): HTMLCanvasElement {
  const d = Math.hypot(x, y) || 1, make = (size: number) => {
    const cv = document.createElement("canvas"); cv.width = cv.height = size;
    return { cv, it: paint(cv, name, -x / d, -y / d) };
  };
  if (rPx > SMALL / 2) {
    const t = large.get(name);
    if (t) { large.delete(name); large.set(name, t); return t; }
    if (!job) job = { name, ...make(LARGE) };
  }
  let s = small.get(name);
  if (!s) { const m = make(SMALL); while (!m.it.next().done); s = m.cv; small.set(name, s); }
  return s;
}

/** Avance la texture en cours pendant `ms` au plus. Renvoie true tant qu'il reste du travail ou qu'une image vient d'être finie. */
export function paintTextures(ms: number): boolean {
  if (!job) return false;
  const end = performance.now() + ms;
  while (performance.now() < end) if (job.it.next().done) {
    large.set(job.name, job.cv); job = null;
    if (large.size > KEEP) large.delete(large.keys().next().value!);
    break;
  }
  return true;
}
