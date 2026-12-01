// Genera i parser dai file di grammatica dichiarativi (PEG).
// I parser NON sono scritti a mano: sono prodotti da peggy.
import peggy from "peggy";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const grammars = [
  ["grammar.pegjs", "grammar.js"],
  ["philosophy-grammar.pegjs", "philosophy-grammar.js"],
];

for (const [grammarName, outName] of grammars) {
  const grammarPath = resolve(root, "packages/core/src", grammarName);
  const outPath = resolve(root, "packages/core/src", outName);
  const source = readFileSync(grammarPath, "utf8");
  const parser = peggy.generate(source, {
    output: "source",
    format: "es",
    grammarSource: grammarName,
    allowedStartRules: ["Document"],
  });

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(
    outPath,
    `// GENERATO da scripts/build-grammar.mjs a partire da ${grammarName} — non modificare a mano.\n` +
      parser,
    "utf8"
  );
  console.log(`${outName} generato (${parser.length} caratteri)`);
}
