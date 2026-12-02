// Evidenziazione sintattica del linguaggio.
//
// Un tokenizzatore minimale e tollerante: lavora anche su testo non valido, così
// l'editor continua a colorare mentre si scrive. Non sostituisce il parser: non
// dice se il testo è corretto, dice solo come si legge.

import { NATURE } from "./model.js";

export type TokenClass =
  | "parola_chiave"
  | "struttura"
  | "campo"
  | "relazione"
  | "tipo"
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
const TIPI_CASO = new Set(["politica", "regolatoria", "clinica", "tecnica", "etica", "aziendale", "esempio"]);
const TIPI_FILOSOFICI = new Set([
  "descrittiva",
  "normativa",
  "definitoria",
  "metafisica",
  "epistemica",
  "valutativa",
]);
const STRUTTURA = new Set([
  "ragionamento",
  "filosofia",
  "elemento",
  "relazione",
  "caso",
  "decisore",
  "interessato",
  "documento",
]);
const CAMPI = new Set([
  "dice",
  "fonte",
  "esito",
  "forza",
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
  "ambito",
  "natura",
  "stato",
  "statuto",
  "attribuita_a",
  "forma_caso",
  "nota",
  "ancora",
  "citazione",
  "localizzatore",
]);
const RELAZIONI = new Set([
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
  "ricostruzione",
  "attribuita",
  "storico",
  "schematico",
  "esperimento_mentale",
  "esito",
  "forza",
  "aperta",
  "attenuata",
  "superata",
  "non_valutata",
  "forte",
  "debole",
  "contestata",
]);
const TIPI = new Set([
  ...NATURES,
  ...TIPI_FILOSOFICI,
  "contesto",
  "fatto",
  "concetto",
  "argomento",
  "tesi",
  "premessa",
  "obiezione",
  "risposta",
  "conseguenza",
  "caso",
]);

export function highlight(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let dopoTipo = false;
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
      if (dopoTipo && TIPI.has(word)) push("tipo", word);
      else if (STRUTTURA.has(word)) push("struttura", word);
      else if (CAMPI.has(word)) push("campo", word);
      else if (RELAZIONI.has(word)) push("relazione", word);
      else if (NATURES.has(word) || TIPI_FILOSOFICI.has(word)) push("tipo", word);
      else if (KEYWORDS.has(word)) push("parola_chiave", word);
      else if (GRADI.has(word)) push("grado", word);
      else if (TIPI_CASO.has(word)) push("tipo", word);
      else push("nome", word);
      dopoTipo = false;
      i = j;
      continue;
    }

    if (source.startsWith("->", i)) {
      push("relazione", "->");
      i += 2;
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

    if (source.startsWith("::", i)) {
      push("segno", "::");
      dopoTipo = true;
      i += 2;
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
