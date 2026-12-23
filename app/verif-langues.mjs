// Vérifie que chaque texte de index.html a sa traduction anglaise. Les textes du code sont vérifiés par TypeScript (type Key).
import { readFileSync } from "node:fs";
const en = JSON.parse(readFileSync("src/lang-en.json", "utf8"));
const html = readFileSync("src/index.html", "utf8").replace(/<!--[^]*?-->/g, "").replace(/<(script|code)\b[^>]*>[^]*?<\/\1>/g, "<x>");
const entities = { "&gt;": ">", "&lt;": "<", "&amp;": "&", "&nbsp;": " " };
const clean = (s) => s.replace(/&\w+;/g, (e) => entities[e] ?? e).replace(/\s+/g, " ").trim();
const texts = [...html.matchAll(/>([^<]+)</g), ...html.matchAll(/ title="([^"]+)"/g)].map((m) => clean(m[1]));
const missing = [...new Set(texts)].filter((s) => /\p{L}{2}/u.test(s) && !(s in en));
if (missing.length) {
  console.error(`Textes de index.html sans traduction dans src/lang-en.json :\n${missing.map((s) => `  ${JSON.stringify(s)}`).join("\n")}`);
  process.exit(1);
}
