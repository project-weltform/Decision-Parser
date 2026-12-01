// Genera il parser dal file di grammatica dichiarativo (PEG).
// Il parser NON è scritto a mano: è prodotto da peggy a partire da grammar.pegjs.
import peggy from "peggy";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const grammarPath = resolve(root, "packages/core/src/grammar.pegjs");
const outPath = resolve(root, "packages/core/src/grammar.js");

const source = readFileSync(grammarPath, "utf8");
const parser = peggy.generate(source, {
  output: "source",
  format: "es",
  grammarSource: "grammar.pegjs",
  allowedStartRules: ["Document"],
});

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(
  outPath,
  "// GENERATO da scripts/build-grammar.mjs a partire da grammar.pegjs — non modificare a mano.\n" +
    parser,
  "utf8"
);
console.log("grammar.js generato (" + parser.length + " caratteri)");
