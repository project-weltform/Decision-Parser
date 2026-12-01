// Evidenziazione sintattica del linguaggio.
//
// Un tokenizzatore minimale e tollerante: lavora anche su testo non valido, così
// l'editor continua a colorare mentre si scrive. Non sostituisce il parser: non
// dice se il testo è corretto, dice solo come si legge.

import { NATURE } from "./model.js";

export type TokenClass =
  | "parola_chiave"
  | "natura"
  | "grado"
  | "nome"
  | "stringa"
  | "commento"
  | "url"
  | "segno"
  | "numero"
  | "testo";

export interface Token {
  cls: TokenClass;
  text: string;
}

const KEYWORDS = new Set([
  "ragionamento",
  "caso",
  "decisore",
  "interessato",
  "documento",
  "elemento",
  "dice",
  "fonte",
  "dipende",
  "da",
  "sostegno",
  "valuta",
  "scartata",
  "di",
  "adottata",
  "cambiato",
  "allineato",
  "tocca",
  "obietta",
  "risponde",
  "a",
  "replica",
  "tipo",
  "filosofia",
  "ambito",
  "natura",
  "stato",
  "relazione",
  "definisce",
  "presuppone",
  "premessa_di",
  "sostiene",
  "contesta",
  "risponde_a",
  "illustra",
  "mette_alla_prova",
  "collocata_in",
  "produce",
  "variante_di",
  "->",
]);

const NATURES = new Set<string>(NATURE);
const GRADI = new Set(["stimata", "plausibile", "speculativa"]);
const TIPI = new Set(["politica", "regolatoria", "clinica", "tecnica", "etica", "aziendale", "esempio"]);

export function highlight(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const push = (cls: TokenClass, text: string) => {
    if (text) tokens.push({ cls, text });
  };
  while (i < source.length) {
    const ch = source[i];

    if (ch === "#") {
      let j = i;
      while (j < source.length && source[j] !== "\n") j++;
      push("commento", source.slice(i, j));
      i = j;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      let esc = false;
      while (j < source.length) {
        const c = source[j];
        if (esc) { esc = false; j++; continue; }
        if (c === "\\") { esc = true; j++; continue; }
        if (c === '"') { j++; break; }
        if (c === "\n") break;
        j++;
      }
      push("stringa", source.slice(i, j));
      i = j;
      continue;
    }

    if (/[ \t\r\n]/.test(ch)) {
      let j = i;
      while (j < source.length && /[ \t\r\n]/.test(source[j])) j++;
      push("testo", source.slice(i, j));
      i = j;
      continue;
    }

    if (/[a-z]/.test(ch)) {
      let j = i;
      while (j < source.length && /[a-z0-9_]/.test(source[j])) j++;
      const word = source.slice(i, j);
      if (KEYWORDS.has(word)) push("parola_chiave", word);
      else if (NATURES.has(word)) push("natura", word);
      else if (GRADI.has(word)) push("grado", word);
      else if (TIPI.has(word)) push("natura", word);
      else push("nome", word);
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < source.length && /[0-9]/.test(source[j])) j++;
      push("numero", source.slice(i, j));
      i = j;
      continue;
    }

    if (ch === "@") {
      let j = i + 1;
      while (j < source.length && !/[ \t\r\n]/.test(source[j])) j++;
      push("url", source.slice(i, j));
      i = j;
      continue;
    }

    if (ch === ":" || ch === ",") {
      push("segno", ch);
      i++;
      continue;
    }

    push("testo", ch);
    i++;
  }
  return tokens;
}
