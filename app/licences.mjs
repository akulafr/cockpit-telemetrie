// Rassemble les textes de licence dans l'app : l'exe est distribué seul, la licence du SDK doit l'accompagner.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const files = ["LICENSE", "NOTICE", "LICENCES-AJOUTS.txt", "THIRD_PARTY_NOTICES.txt"];
mkdirSync("src/public", { recursive: true });
writeFileSync("src/public/licences.txt", files.map((f) => `######## ${f} ########\n\n${readFileSync(`../${f}`, "utf8")}`).join("\n\n"));
